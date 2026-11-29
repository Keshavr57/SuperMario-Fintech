// Journey 4 — Understand My Spending
import { Router } from 'express';
import { q } from '../db.js';
import { UID, getContext, monthRange, spendByCategory, sum, CATEGORY_LABEL, postIncomeShare, r50, inr, savePlan, latestPlan } from '../engine.js';
import { askGroqJSON } from '../groq.js';

const r = Router();
const monthName = (d) => d.toLocaleDateString('en-US', { month: 'short' });

async function analyse() {
  const [s0, e0] = monthRange(0);
  const [s1, e1] = monthRange(-1);
  const [sA] = monthRange(-3);
  const now = await spendByCategory(s0, e0);
  const last = await spendByCategory(s1, e1);
  const prev3 = await spendByCategory(sA, s0);
  const avg = Object.fromEntries(Object.entries(prev3).map(([k, v]) => [k, Math.round(v / 3)]));
  const total = sum(now);
  const lastTotal = sum(last);
  const share = await postIncomeShare(3);
  return { now, last, avg, total, lastTotal, share };
}

r.get('/summary', async (_req, res) => {
  const { now, total, lastTotal } = await analyse();
  const categories = Object.entries(now)
    .map(([key, amount]) => ({ key, label: CATEGORY_LABEL[key], amount, pct: total ? Math.round((amount / total) * 100) : 0 }))
    .sort((a, b) => b.amount - a.amount);
  // keep "others" last like the mockup
  categories.sort((a, b) => (a.key === 'others') - (b.key === 'others'));
  res.json({ total, lastTotal, change: lastTotal ? Math.round(((total - lastTotal) / lastTotal) * 100) : 0, categories });
});

function patterns({ now, avg, share }) {
  const out = [];
  if (share.totalShare >= 30) out.push({ tone: 'pink', icon: 'bolt', title: 'You tend to spend more right after receiving income.', text: `Around ${share.totalShare}% of your spending happens in the first 3 days after income.` });
  // shopping first (the most controllable), then others
  const topExtra = ['shopping', 'others'].map((k) => ({ k, diff: avg[k] ? Math.round(((now[k] - avg[k]) / avg[k]) * 100) : 0 })).find((x) => x.diff >= 15);
  if (topExtra && topExtra.diff >= 15) {
    out.push({ tone: 'amber', icon: 'bag', title: `${topExtra.k === 'others' ? 'Other spending' : CATEGORY_LABEL[topExtra.k]} is higher than usual.`, text: `You spent ${inr(now[topExtra.k])} this month, which is ${topExtra.diff}% more than your average (${inr(avg[topExtra.k])}).`, category: topExtra.k });
  }
  const essOk = ['food', 'travel', 'bills'].every((k) => !avg[k] || now[k] <= avg[k] * 1.15);
  out.push(essOk
    ? { tone: 'green', icon: 'calendar', title: 'You manage essentials well.', text: 'Your food, travel and bills are within your usual range.' }
    : { tone: 'amber', icon: 'calendar', title: 'Essentials are a bit higher.', text: 'Food, travel or bills went above your usual range this month.' });
  return out;
}

r.get('/patterns', async (_req, res) => res.json(patterns(await analyse())));

r.get('/meaning', async (_req, res) => {
  const a = await analyse();
  const ctx = await getContext();
  const p = patterns(a);
  const over = p.find((x) => x.category);
  const cat = over?.category || 'shopping';
  const cut = Math.max(100, a.now[cat] - a.avg[cat]);
  const lo = r50(cut * 0.75) || 100; const hi = Math.max(lo + 100, r50(cut * 1.1));
  const goal = ctx.activeGoal;
  const fallback = {
    summary: 'Your spending is not out of control, but a few changes can give you more flexibility and help you reach your goal faster.',
    takeaway: `If you reduce ${CATEGORY_LABEL[cat].toLowerCase()} by ${inr(lo)}–${inr(hi)} this month, you can add the same amount to your ${goal ? goal.name.toLowerCase() + ' goal' : 'savings'}.`,
  };
  const ai = await askGroqJSON({
    task: 'Explain what these spending patterns mean in 1–2 calm sentences (summary, max 30 words), then one key takeaway sentence (max 30 words) that uses the exact rupee range given.',
    data: { patterns: p.map((x) => x.text), monthTotal: a.total, lastMonthTotal: a.lastTotal, cutRange: [lo, hi], category: CATEGORY_LABEL[cat], goal: goal?.name },
    fallback,
  });
  res.json({ summary: ai.summary, takeaway: ai.takeaway, range: [lo, hi], via: ai._source });
});

r.get('/plan', async (_req, res) => {
  const a = await analyse();
  const limit = r50(Math.min(a.avg.shopping, a.now.shopping) * 0.85) || 500;
  res.json({
    limit,
    items: [
      { key: 'limit', icon: 'check', tone: 'green', title: 'Set a spending limit', text: `Keep shopping under ${inr(limit)} this month.` },
      { key: 'wait24', icon: 'calendar', tone: 'purple', title: 'Space out non-urgent purchases', text: 'Wait at least 24 hours before buying.' },
      { key: 'autosave', icon: 'coins', tone: 'amber', title: 'Move extra money to your goal', text: 'Auto-save ₹300 after your next income.' },
      { key: 'learn', icon: 'book', tone: 'purple', title: 'Learn: Why do we overspend after income?', text: '2-min read', to: '/learn/overspend-after-income' },
    ],
  });
});

r.post('/apply', async (req, res) => {
  const limit = Math.max(0, Math.round(Number(req.body.limit) || 0));
  const u = (await q('SELECT limits FROM users WHERE id = $1', [UID]))[0];
  const limits = { ...u.limits, shopping_month: limit, wait_24h: true, autosave_next_income: 300 };
  await q('UPDATE users SET limits = $2 WHERE id = $1', [UID, limits]);
  await savePlan('spending', { limits });
  res.json({ ok: true, limits });
});

r.get('/trend', async (_req, res) => {
  const months = [];
  for (const off of [-3, -2, -1, 0]) {
    const [s, e] = monthRange(off);
    const c = await spendByCategory(s, e);
    months.push({ label: monthName(s), shopping: c.shopping });
  }
  const first = months[0].shopping || 1;
  const lastM = months[months.length - 1].shopping;
  const ctx = await getContext();
  const plan = await latestPlan('spending');
  res.json({
    months,
    change: Math.round(((lastM - first) / first) * 100),
    goal: ctx.activeGoal,
    planApplied: Boolean(plan),
    limit: ctx.user.limits?.shopping_month ?? null,
  });
});

export default r;
