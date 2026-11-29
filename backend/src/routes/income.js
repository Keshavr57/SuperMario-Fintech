// Journey 1 — When Income Arrives
import { Router } from 'express';
import { q, one } from '../db.js';
import { UID, getContext, allocate, applyAllocation, savePlan, addReminder, addDays, today, inr, postIncomeShare, parseDate } from '../engine.js';
import { askGroqJSON } from '../groq.js';
import { parseAmountRules } from '../amounts.js';

const r = Router();

export { parseAmountRules };

r.post('/parse', async (req, res) => {
  const text = String(req.body.text || '').slice(0, 300);
  if (!text.trim()) return res.status(400).json({ error: 'Say or type how much you received' });
  const ctx = await getContext();
  const ruleAmount = parseAmountRules(text);
  const ai = await askGroqJSON({
    task: `The user spoke or typed a sentence (Hindi, Hinglish or English) about money they received.
The sentence may be in Hindi, Marathi, Hinglish or English, in any script.
Extract the rupee amount as a number (e.g. "teen hazaar" = 3000, "तीन हजार" = 3000) and, if the sentence names where it came from,
pick the matching source name from the list, else null. Also give an English version of what they said.
If no amount is mentioned, amount must be 0.`,
    data: { sentence: text, sources: ctx.sources.map((s) => s.name) },
    fallback: { amount: ruleAmount ?? 0, source: '', english: text },
    maxTokens: 150,
  });
  const amount = Math.round(Number(ai.amount) || ruleAmount || 0);
  if (!amount) return res.status(422).json({ error: "I couldn't catch an amount. Try saying “I received ₹3,000 today”." });
  const source = ctx.sources.find((s) => s.name === ai.source) || ctx.sources.find((s) => s.expected_amount === amount) || null;
  res.json({ amount, sourceId: source?.id ?? null, sourceName: source?.name ?? null, heard: text, english: ai.english || text, via: ai._source });
});

r.post('/add', async (req, res) => {
  const amount = Math.round(Number(req.body.amount));
  if (!(amount > 0) || amount > 10000000) return res.status(400).json({ error: 'Enter a valid amount' });
  const before = await one('SELECT balance FROM users WHERE id = $1', [UID]);
  let sourceName = 'Income';
  if (req.body.sourceId) {
    const s = await one(
      `UPDATE income_sources SET next_expected = GREATEST(next_expected, CURRENT_DATE) + every_days, delayed_until = NULL
       WHERE id = $1 AND user_id = $2 RETURNING name`,
      [req.body.sourceId, UID],
    );
    if (s) sourceName = s.name;
  }
  await q(`INSERT INTO transactions (user_id, type, amount, category, note) VALUES ($1,'income',$2,'income',$3)`, [UID, amount, sourceName]);
  await q('UPDATE users SET balance = balance + $2 WHERE id = $1', [UID, amount]);

  const ctx = await getContext();
  const loan = ctx.bills.find((b) => b.kind === 'loan' || b.kind === 'emi');
  const bill = ctx.bills.find((b) => b.kind === 'bill');
  const { items, days } = allocate({ available: ctx.user.balance, ctx });
  res.json({
    added: amount,
    previous: before.balance,
    total: ctx.user.balance,
    bill: bill && { name: bill.name, amount: bill.amount, in_days: bill.in_days },
    essentials: { amount: items.find((i) => i.key === 'essentials')?.amount || 0, days },
    loan: loan && { amount: loan.amount, due: loan.due_date },
    goal: ctx.activeGoal && { name: ctx.activeGoal.name, icon: ctx.activeGoal.icon },
  });
});

r.get('/plan', async (_req, res) => {
  const ctx = await getContext();
  const available = ctx.user.balance;
  const { items, days } = allocate({ available, ctx });
  const share = await postIncomeShare(2);
  const get = (k) => items.find((i) => i.key === k);
  const goal = ctx.activeGoal;
  const goalAmt = get('goal')?.amount || 0;
  const monthsLeft = goal && goalAmt ? Math.max(1, Math.round((goal.target - goal.saved - goalAmt) / (goalAmt * 2.17))) : null;

  const reasons = [];
  if (get('bills')) reasons.push({ icon: 'target', title: 'Covers what’s urgent', text: `${get('bills').sub.split(' (')[0]} is due soon, so we’ve kept ${inr(get('bills').amount)} aside.` });
  if (get('buffer')) reasons.push({ icon: 'shield', title: 'Keeps you prepared', text: `${inr(get('buffer').amount)} as a safety buffer will help if your next income is delayed.` });
  if (goal && goalAmt) reasons.push({ icon: 'chart', title: 'Moves you closer to your goal', text: `Saving ${inr(goalAmt)} today keeps your ${goal.name.toLowerCase()} goal on track (≈ ${monthsLeft} month${monthsLeft === 1 ? '' : 's'}).` });
  const fallbackTip = share.nonEssentialShare >= 40
    ? 'You tend to spend more soon after receiving money. Setting aside your essentials first can help you stay in control.'
    : 'Paying bills and essentials first, then saving, keeps your month calm.';

  const ai = await askGroqJSON({
    task: `Write the "Why this plan?" screen for this money allocation. For each reason keep the title as given and
rewrite the text in one friendly sentence (max 22 words) using only the given numbers. Then write one short personal tip
(max 30 words) based on their spending pattern.`,
    data: { allocation: items, reasons, spendingRightAfterIncomePercent: share.nonEssentialShare, goal: goal && { name: goal.name, target: goal.target, saved: goal.saved } },
    fallback: { reasons, tip: fallbackTip },
  });
  const finalReasons = Array.isArray(ai.reasons) && ai.reasons.length === reasons.length
    ? reasons.map((rr, i) => ({ ...rr, text: String(ai.reasons[i]?.text || rr.text) }))
    : reasons;
  res.json({ available, items, days, reasons: finalReasons, tip: ai.tip, via: ai._source });
});

r.post('/apply', async (req, res) => {
  const ctx = await getContext();
  const items = Array.isArray(req.body.items) ? req.body.items.map((i) => ({ key: String(i.key), label: String(i.label), amount: Math.max(0, Math.round(Number(i.amount) || 0)) })) : null;
  if (!items) return res.status(400).json({ error: 'Plan is missing' });
  const total = items.reduce((a, b) => a + b.amount, 0);
  if (total > ctx.user.balance + 1) return res.status(400).json({ error: `This plan uses ${inr(total)} but you have ${inr(ctx.user.balance)}.` });
  await applyAllocation(items, ctx.activeGoal?.id);
  // one-time "from your next income" rules from Personalised Guidance are now used up
  const { next_buffer, next_goal, ...limits } = ctx.user.limits || {};
  await q('UPDATE users SET limits = $2 WHERE id = $1', [UID, limits]);
  await savePlan('income', { items, available: ctx.user.balance });

  const next = [];
  const bill = ctx.bills.find((b) => b.kind === 'bill');
  if (bill) {
    await addReminder(`Pay ${bill.name.toLowerCase()} bill (${inr(bill.amount)})`, parseDate(bill.due_date));
    next.push({ icon: 'calendar', text: `Pay ${bill.name.toLowerCase()} bill in ${bill.in_days} day${bill.in_days === 1 ? '' : 's'}`, to: null });
  }
  next.push({ icon: 'coins', text: 'Track your expenses', to: '/track' });
  next.push({ icon: 'book', text: 'Learn: How a safety buffer helps you during uncertain income', to: '/learn/safety-buffer' });
  await addReminder('Check your money plan', addDays(today(), 7));
  res.json({ ok: true, next });
});

export default r;
