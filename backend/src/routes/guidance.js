// Journey 6 — Personalised Guidance
import { Router } from 'express';
import { q } from '../db.js';
import { UID, getContext, addDays, today, r50, inr, savePlan, latestPlan, weekNonEssential, NON_ESSENTIAL } from '../engine.js';
import { askGroqJSON } from '../groq.js';

const r = Router();

// how much more per day is spent in the 2 days after income vs. other days (last 60 days)
async function postIncomeLift() {
  const since = addDays(today(), -60);
  const tx = await q('SELECT type, amount, category, occurred_at FROM transactions WHERE user_id = $1 AND occurred_at >= $2', [UID, since]);
  const incomes = tx.filter((t) => t.type === 'income').map((t) => new Date(t.occurred_at));
  const dayKey = (d) => new Date(d).toDateString();
  const postDays = new Set();
  incomes.forEach((i) => { for (let k = 0; k < 2; k++) postDays.add(dayKey(addDays(i, k))); });
  let post = 0; let other = 0; let nonEssPost = 0;
  for (const t of tx) {
    if (t.type !== 'expense') continue;
    if (postDays.has(dayKey(t.occurred_at))) { post += t.amount; if (NON_ESSENTIAL.includes(t.category)) nonEssPost += t.amount; } else other += t.amount;
  }
  const postPerDay = post / Math.max(1, postDays.size);
  const otherPerDay = other / Math.max(1, 60 - postDays.size);
  const lift = otherPerDay ? Math.round(((postPerDay - otherPerDay) / otherPerDay) * 100) : 0;
  const nonEssPerWindow = nonEssPost / Math.max(1, incomes.length);
  return { lift, nonEssPerWindow };
}

async function build() {
  const ctx = await getContext();
  const { user, activeGoal: goal } = ctx;
  const { lift, nonEssPerWindow } = await postIncomeLift();
  const noticed = [];
  if (lift >= 15) noticed.push({ key: 'post_income', icon: 'bag', tone: 'pink', title: 'Higher spending after income', text: `You tend to spend ${lift >= 100 ? `about ${(1 + lift / 100).toFixed(1)}× as much` : `${lift}% more`} per day in the first 2 days after receiving money.` });
  if (user.safety_buffer < 500) noticed.push({ key: 'buffer', icon: 'shield', tone: 'green', title: 'Low safety buffer', text: `Your buffer is only ${inr(user.safety_buffer)}, which may be risky if income is delayed.` });
  if (goal && goal.weeksBehind >= 1) noticed.push({ key: 'goal', icon: 'sprout', tone: 'green', title: 'Goal is slowing down', text: `Your ${goal.name.toLowerCase()} goal is ${goal.weeksBehind} week${goal.weeksBehind === 1 ? '' : 's'} behind the planned progress.` });

  const impacts = [];
  if (noticed.some((n) => n.key === 'post_income')) impacts.push({ icon: 'calendar', text: 'Less money for essentials later in the month' });
  if (noticed.some((n) => n.key === 'buffer')) impacts.push({ icon: 'alert', text: 'Higher risk if income is delayed' });
  if (goal && noticed.some((n) => n.key === 'goal')) impacts.push({ icon: 'target', text: `It may take ${Math.max(1, Math.round(goal.weeksBehind / 4)) }–${Math.max(2, Math.round(goal.weeksBehind / 4) + 1)} months longer to buy your ${goal.name.toLowerCase()}` });

  const twoDayLimit = Math.max(200, r50(nonEssPerWindow * 0.6)) || 400;
  const bufferAdd = Math.min(500, Math.max(100, r50(user.buffer_target / 5)));
  const goalAdd = goal ? Math.max(100, Math.min(goal.target - goal.saved, r50(goal.behindBy / 2) || goal.perWeek)) : 0;
  const plan = [];
  if (noticed.some((n) => n.key === 'post_income')) plan.push({ key: 'two_day', icon: 'coins', tone: 'amber', title: 'Try a 2-day rule', text: `For the next 2 days after receiving income, keep non-essential spending under ${inr(twoDayLimit)}.`, amount: twoDayLimit });
  if (user.safety_buffer < user.buffer_target) plan.push({ key: 'buffer', icon: 'shield', tone: 'green', title: 'Build your buffer', text: `Set aside ${inr(bufferAdd)} from your next income to take your safety buffer to ${inr(user.safety_buffer + bufferAdd)}.`, amount: bufferAdd });
  if (goal) plan.push({ key: 'goal', icon: 'sprout', tone: 'green', title: 'Stay on track with your goal', text: `Add ${inr(goalAdd)} this week for your ${goal.name.toLowerCase()} goal.`, amount: goalAdd });

  const whyFallback = { why: 'Spending more right after income can make it harder to cover your upcoming bills and slow down your goal.' };
  const ai = await askGroqJSON({
    task: 'Write "why" (max 28 words): explain kindly why these patterns matter for this user, no judgement.',
    data: { noticed: noticed.map((n) => n.text), buffer: user.safety_buffer, goal: goal && goal.name },
    fallback: whyFallback,
  });
  return { ctx, noticed, impacts, plan, why: ai.why, via: ai._source };
}

r.get('/', async (_req, res) => {
  const { ctx, ...rest } = await build();
  res.json({ name: ctx.user.name, ...rest });
});

r.post('/apply', async (req, res) => {
  const { ctx, plan } = await build();
  const chosen = plan.filter((p) => !Array.isArray(req.body.actions) || req.body.actions.includes(p.key));
  const { user, activeGoal: goal, bills, nextIncome } = ctx;
  const get = (k) => chosen.find((p) => p.key === k);

  const limits = { ...user.limits };
  if (get('two_day')) limits.post_income_2day = get('two_day').amount;
  if (get('buffer')) limits.next_buffer = get('buffer').amount;
  if (get('goal')) limits.next_goal = get('goal').amount;
  await q('UPDATE users SET limits = $2 WHERE id = $1', [UID, limits]);

  const snapshot = { buffer_before: user.safety_buffer, nonEss_lastWeek: await weekNonEssential(0), applied_at: new Date().toISOString() };
  await savePlan('guidance', { chosen: chosen.map((c) => c.key), snapshot });

  // what the next income will look like with these rules
  const income = nextIncome?.expected_amount || 3000;
  let left = income;
  const take = (key, label, amount, extra) => { const a = Math.max(0, Math.min(left, amount)); left -= a; return { key, label, amount: a, ...extra }; };
  const dueBills = bills.filter((b) => b.kind === 'bill' && b.in_days <= 14).reduce((a, b) => a + b.amount, 0);
  const allocation = [
    take('essentials', 'Essentials', r50(user.daily_essentials * 8)),
    take('bills', 'Upcoming bills', dueBills),
    take('buffer', 'Safety buffer', user.safety_buffer + (get('buffer')?.amount || 0), { note: get('buffer') ? `(+${inr(get('buffer').amount)})` : null, display: user.safety_buffer + (get('buffer')?.amount || 0), real: get('buffer')?.amount || 0 }),
  ];
  // buffer row shows the new total; only the added part comes out of income
  left += allocation[2].amount - (allocation[2].real || 0);
  allocation[2].amount = allocation[2].display;
  if (goal) allocation.push(take('goal', `${goal.name} goal`, get('goal')?.amount || goal.perWeek));
  allocation.push(take('flexible', 'Flexible spending', get('two_day')?.amount || left, { note: get('two_day') ? '(limited for 2 days)' : null }));
  res.json({ ok: true, income, allocation, nextIncome: nextIncome && { name: nextIncome.name, in_days: nextIncome.in_days } });
});

r.get('/impact', async (_req, res) => {
  const ctx = await getContext();
  const plan = await latestPlan('guidance');
  const thisWeek = await weekNonEssential(0);
  const lastWeek = await weekNonEssential(1);
  const before = plan?.data?.snapshot?.buffer_before ?? ctx.user.safety_buffer;
  const now = ctx.user.safety_buffer;
  res.json({
    spending: { thisWeek, lastWeek, change: lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : 0 },
    buffer: { now, before, change: now - before },
    limit: ctx.user.limits?.post_income_2day ?? null,
    applied: Boolean(plan),
  });
});

r.post('/reminder', async (_req, res) => {
  const ctx = await getContext();
  const days = Math.max(0, ctx.nextIncome?.in_days ?? 3);
  await q('INSERT INTO reminders (user_id, title, remind_at) VALUES ($1,$2,$3)', [UID, 'Follow your 2-day rule after income', addDays(today(), days)]);
  res.json({ ok: true, in_days: days });
});

export default r;
