// Journey 3 — Can I Afford This?
import { Router } from 'express';
import { q } from '../db.js';
import { UID, getContext, inr, r50, addReminder, addDays, today, postIncomeShare, savePlan, localISO, fmtDay } from '../engine.js';
import { askGroqJSON } from '../groq.js';

const r = Router();
const WEEK = 7;

export async function check({ item, price, payment, need }) {
  const ctx = await getContext();
  const { user, activeGoal: goal } = ctx;
  const P = Math.round(Number(price));
  const available = user.balance;
  const essentials = r50(user.daily_essentials * 8);
  const billsSoon = ctx.bills.filter((b) => b.kind === 'bill' && b.in_days <= WEEK);
  const billTotal = billsSoon.reduce((a, b) => a + b.amount, 0);
  const upcoming = essentials + billTotal;
  const goalWeekly = goal ? Math.min(goal.perWeek * 2, goal.target - goal.saved) : 0;
  const share = await postIncomeShare(3);

  // walk the money through priorities after the purchase
  const walk = (cash) => {
    let left = cash;
    const rows = [];
    const ess = Math.min(essentials, Math.max(0, left)); left -= essentials;
    rows.push({ key: 'essentials', icon: 'home', label: 'Essentials (next 8 days)', amount: essentials, status: ess >= essentials ? 'ok' : 'fail' });
    if (billTotal) { const ok = left >= billTotal; left -= billTotal; rows.push({ key: 'bill', icon: 'bolt', label: 'Upcoming bill', amount: billTotal, status: ok ? 'ok' : 'fail' }); }
    let buffer = user.safety_buffer;
    if (left < 0) { buffer = Math.max(0, buffer + left); left = Math.min(0, left + user.safety_buffer); }
    rows.push({ key: 'buffer', icon: 'sprout', label: 'Safety buffer', amount: user.safety_buffer, sub: buffer < user.safety_buffer ? `(will go down to ${inr(buffer)})` : null, status: buffer >= user.safety_buffer ? 'ok' : buffer > 0 ? 'warn' : 'fail' });
    const goalAmt = Math.max(0, Math.min(goalWeekly, left));
    if (goal) rows.push({ key: 'goal', icon: 'sprout', label: 'Savings goal', amount: goalAmt, sub: goalAmt < goalWeekly ? (goalAmt ? `(only ${inr(goalAmt)} of ${inr(goalWeekly)})` : '(no amount this week)') : null, status: goalAmt >= goalWeekly ? 'ok' : goalAmt > 0 ? 'warn' : 'fail' });
    return { remaining: cash, rows, bufferAfter: buffer, shortBy: left < 0 ? -left : 0 };
  };

  const buyNow = walk(available - P);
  const wait = walk(available);
  const worst = buyNow.rows.some((x) => x.status === 'fail') ? 'fail' : buyNow.rows.some((x) => x.status === 'warn') ? 'warn' : 'ok';
  const verdict = worst === 'ok'
    ? 'You can afford this without hurting your plan.'
    : buyNow.shortBy > 0
      ? `This would leave you ${inr(buyNow.shortBy)} short for essentials and bills.`
      : 'It’s possible, but your safety buffer and savings will take a hit.';

  const next = ctx.nextIncome;
  const waitDays = next ? Math.max(1, Math.min(14, next.in_days + 4)) : 7;
  const emiMonths = 3;
  const emi = r50(P / emiMonths) || Math.ceil(P / emiMonths);
  const options = [
    { key: 'buy_now', icon: 'check', tone: 'green', title: 'Buy now', text: worst === 'ok' ? 'You can buy it and your plan stays on track.' : `You can buy it, but you’ll have ${buyNow.bufferAfter < user.safety_buffer ? `less buffer (${inr(buyNow.bufferAfter)})` : 'less room'}${goal && buyNow.rows.find((x) => x.key === 'goal')?.status !== 'ok' ? ' and won’t be able to save this week' : ''}.` },
    { key: 'wait', icon: 'calendar', tone: 'purple', title: `Wait ${waitDays} days`, text: 'Keep your plan intact and reconsider after your next expected income.', days: waitDays },
    { key: 'emi', icon: 'coins', tone: 'amber', title: 'Buy in parts (EMI)', text: `${inr(emi)}/month for ${emiMonths} months. Manageable, but adds to your monthly commitments.`, emi, months: emiMonths },
  ];
  const recommended = worst === 'ok' ? 'buy_now' : need === 'need' ? 'emi' : 'wait';

  const insightFallback = share.nonEssentialShare >= 40
    ? 'Based on your plan, you usually prefer to spend more right after receiving income.'
    : 'You usually keep spending steady through the month.';
  const ai = await askGroqJSON({
    task: `The user is thinking of buying "${item}" for ₹${P} (${need === 'need' ? 'a need for work/study' : 'a personal want'}, payment: ${payment}).
Write: "insight" – one sentence about their spending habit using the given percent; "advice" – one gentle sentence (max 25 words)
explaining the trade-off of the recommended option "${recommended}".`,
    data: { available, price: P, essentialsNext8Days: essentials, billsThisWeek: billTotal, safetyBuffer: user.safety_buffer, goal: goal && { name: goal.name, weekly: goalWeekly }, spendingRightAfterIncomePercent: share.nonEssentialShare, verdict },
    fallback: { insight: insightFallback, advice: options.find((o) => o.key === recommended).text },
  });

  return {
    item, price: P, payment, need,
    picture: {
      available,
      upcoming: { amount: upcoming, label: `(${[...billsSoon.map((b) => b.name.toLowerCase()), 'food', 'travel'].join(', ')})` },
      goal: goal && { name: goal.name, target: goal.target, saved: goal.saved, pct: goal.pct },
    },
    insight: ai.insight,
    impact: { buyNow, wait },
    verdict, severity: worst,
    options, recommended, advice: ai.advice,
  };
}

r.post('/check', async (req, res) => {
  const price = Number(req.body.price);
  if (!String(req.body.item || '').trim()) return res.status(400).json({ error: 'What do you want to buy?' });
  if (!(price > 0)) return res.status(400).json({ error: 'Enter the price' });
  res.json(await check(req.body));
});

r.post('/decide', async (req, res) => {
  const result = await check(req.body);
  const opt = result.options.find((o) => o.key === req.body.option);
  if (!opt) return res.status(400).json({ error: 'Choose an option' });
  const ctx = await getContext();
  const lines = [];
  let title; let message;

  if (opt.key === 'buy_now') {
    await q(`INSERT INTO transactions (user_id, type, amount, category, note) VALUES ($1,'expense',$2,'shopping',$3)`, [UID, result.price, result.item]);
    const fromBalance = Math.min(result.price, Math.max(0, ctx.user.balance));
    const fromBuffer = Math.min(ctx.user.safety_buffer, result.price - fromBalance);
    await q('UPDATE users SET balance = balance - $2, safety_buffer = safety_buffer - $3 WHERE id = $1', [UID, result.price - fromBuffer, fromBuffer]);
    title = 'Purchase added!';
    message = `${result.item} for ${inr(result.price)} is recorded. Your plan has been updated.`;
    lines.push({ icon: 'shield', text: `${inr(result.impact.buyNow.bufferAfter)} safety buffer remains` });
  } else if (opt.key === 'wait') {
    const when = addDays(today(), opt.days);
    await addReminder(`Recheck: can I afford ${result.item} (${inr(result.price)})?`, when);
    title = 'Plan updated!';
    message = `You’ve chosen to wait ${opt.days} days. We’ll remind you then and recheck your affordability.`;
    lines.push({ icon: 'calendar', text: `A reminder on ${fmtDay(localISO(when))}` });
    const goalRow = result.impact.wait.rows.find((x) => x.key === 'goal');
    if (goalRow) lines.push({ icon: 'target', text: `${inr(goalRow.amount)} kept for your savings goal` });
    lines.push({ icon: 'shield', text: `${inr(ctx.user.safety_buffer)} safety buffer remains` });
  } else {
    for (let m = 0; m < opt.months; m++) {
      await q(`INSERT INTO bills (user_id, name, kind, amount, due_date) VALUES ($1,$2,'emi',$3,$4)`, [UID, `${result.item} EMI ${m + 1}/${opt.months}`, opt.emi, localISO(addDays(today(), 30 * (m + 1)))]);
    }
    title = 'Plan updated!';
    message = `${result.item} on EMI: ${inr(opt.emi)}/month for ${opt.months} months is added to your bills.`;
    lines.push({ icon: 'calendar', text: `First EMI on ${fmtDay(localISO(addDays(today(), 30)))}` });
    lines.push({ icon: 'shield', text: `${inr(ctx.user.safety_buffer)} safety buffer remains` });
  }
  await savePlan('afford', { item: result.item, price: result.price, choice: opt.key });
  res.json({ title, message, lines });
});

export default r;
