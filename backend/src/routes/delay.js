// Journey 2 — What If Income Is Delayed?
import { Router } from 'express';
import { q, one } from '../db.js';
import { UID, getContext, r50, inr, savePlan, addReminder, addDays, today, parseDate, localISO, spendByCategory, monthRange } from '../engine.js';
import { askGroqJSON } from '../groq.js';

const r = Router();

export async function calculate({ sourceId, days, partial }) {
  const ctx = await getContext();
  const { user } = ctx;
  const source = ctx.sources.find((s) => s.id === Number(sourceId)) || ctx.sources[0];
  const D = Math.max(1, Math.min(30, Number(days) || 7));
  const available = user.balance;

  // usual flexible spending per day, from the last full month
  const [ps, pe] = monthRange(-1);
  const prev = await spendByCategory(ps, pe);
  const flexPerDay = Math.round((prev.shopping + prev.others) / 30);

  const essentialsFull = Math.round(user.daily_essentials * D);
  const essentialsLean = r50(user.daily_essentials * 0.86 * D);
  const billsIn = ctx.bills.filter((b) => b.kind === 'bill' && b.in_days <= D);
  const loansIn = ctx.bills.filter((b) => (b.kind === 'loan' || b.kind === 'emi') && b.in_days <= D + 7);
  const billTotal = billsIn.reduce((a, b) => a + b.amount, 0);
  const loanInWindow = loansIn.filter((b) => b.in_days <= D).reduce((a, b) => a + b.amount, 0);

  const needWithout = essentialsFull + billTotal + loanInWindow + flexPerDay * D;
  const shortfallWithout = Math.max(0, needWithout - available);

  // revised: lean essentials, bills paid, loan moved, buffer used only if needed
  const mustPay = essentialsLean + billTotal;
  const gap = Math.max(0, mustPay - available);
  const bufferUse = Math.min(user.safety_buffer, gap);
  const shortfallWith = Math.max(0, gap - bufferUse);
  const flexible = Math.max(0, available - mustPay);

  const firstBill = billsIn[0];
  const allocation = [
    { key: 'essentials', label: 'Essentials', sub: '(food, travel)', amount: Math.min(essentialsLean, available + bufferUse) },
    ...(billTotal ? [{ key: 'bills', label: 'Upcoming bill', sub: `(${firstBill.name} – due in ${firstBill.in_days} days)`, amount: billTotal }] : []),
    { key: 'buffer', label: 'Safety buffer', sub: bufferUse ? `(₹${bufferUse} used, rest kept)` : '(keep a small reserve)', amount: user.safety_buffer - bufferUse },
    { key: 'flexible', label: 'Flexible / others', sub: '', amount: flexible },
  ];

  const options = [
    { key: 'reduce', icon: 'check', tone: 'green', title: 'Reduce flexible spending', text: `Keep it around ${inr(Math.max(50, r50(flexible / D) || 50))}/day for the next ${D} days.` },
  ];
  if (loansIn.length) options.push({ key: 'reschedule', icon: 'calendar', tone: 'purple', title: 'Reschedule a payment', text: `You can move your ${loansIn[0].name.toLowerCase()} by ${D} days (ask your lender – usually no penalty for a short delay).`, billId: loansIn[0].id });
  if (user.safety_buffer > 0) options.push({ key: 'buffer', icon: 'coins', tone: 'amber', title: 'Use your safety buffer', text: `You have ${inr(user.safety_buffer)} set aside for situations like this.` });
  options.push({ key: 'income', icon: 'sprout', tone: 'green', title: 'Look for a small income', text: partial ? 'You said some money may come in – follow up on it, or take one quick, short task.' : 'Consider a quick, short task (e.g., one extra small order) if possible.' });

  const ai = await askGroqJSON({
    task: `The user's income is delayed. Write the "Look for a small income" suggestion: one practical idea (max 22 words)
that fits their work, written as advice. Their work is: ${source.name}.`,
    data: { source: source.name, delayDays: D, expectsSmallIncome: Boolean(partial) },
    fallback: { smallIncome: options[options.length - 1].text },
    maxTokens: 120,
  });
  options[options.length - 1].text = ai.smallIncome;

  return {
    source: { id: source.id, name: source.name, amount: source.expected_amount, expected: source.effective_date },
    days: D, available, shortfallWithout, shortfallWith, bufferUse, allocation, options,
    reschedule: loansIn[0] ? { id: loansIn[0].id, name: loansIn[0].name } : null,
    firstBill: firstBill ? { name: firstBill.name, amount: firstBill.amount, in_days: firstBill.in_days, due: firstBill.due_date } : null,
    flexPerDay: Math.max(50, r50(flexible / D) || 50),
  };
}

r.post('/calc', async (req, res) => res.json(await calculate(req.body || {})));

export async function applyDelay(body) {
  const plan = await calculate(body || {});
  const chosen = new Set(Array.isArray(body.options) ? body.options : plan.options.map((o) => o.key));
  const newDate = addDays(parseDate(plan.source.expected), plan.days);
  await q('UPDATE income_sources SET delayed_until = $2 WHERE id = $1 AND user_id = $3', [plan.source.id, localISO(newDate), UID]);
  if (chosen.has('buffer') && plan.bufferUse) {
    await q('UPDATE users SET safety_buffer = safety_buffer - $2, balance = balance + $2 WHERE id = $1', [UID, plan.bufferUse]);
  }
  if (chosen.has('reschedule') && plan.reschedule) {
    await q('UPDATE bills SET due_date = due_date + $2::int WHERE id = $1 AND user_id = $3', [plan.reschedule.id, plan.days, UID]);
  }
  if (chosen.has('reduce')) {
    const u = await one('SELECT limits FROM users WHERE id = $1', [UID]);
    await q('UPDATE users SET limits = $2 WHERE id = $1', [UID, { ...u.limits, flexible_per_day: plan.flexPerDay, flexible_until: localISO(newDate) }]);
  }
  await savePlan('delay', { ...plan, chosen: [...chosen] });

  const steps = [];
  if (chosen.has('reduce')) steps.push({ icon: 'calendar', text: 'Follow the revised spending limit' });
  if (plan.firstBill) {
    steps.push({ icon: 'bell', text: `Pay ${plan.firstBill.name.toLowerCase()} bill on time (${inr(plan.firstBill.amount)}, in ${plan.firstBill.in_days} days)` });
    await addReminder(`Pay ${plan.firstBill.name.toLowerCase()} bill (${inr(plan.firstBill.amount)})`, parseDate(plan.firstBill.due));
  }
  steps.push({ icon: 'sprout', text: 'Check in again if there’s any further delay' });
  return { ok: true, days: plan.days, steps, newDate: localISO(newDate), plan };
}

r.post('/apply', async (req, res) => {
  const { plan, ...out } = await applyDelay(req.body);
  res.json(out);
});

r.post('/reminder', async (req, res) => {
  const days = Math.max(1, Number(req.body.days) || 7);
  res.json(await addReminder('Has your delayed income arrived? Update Sahaay.', addDays(today(), days)));
});

export default r;
