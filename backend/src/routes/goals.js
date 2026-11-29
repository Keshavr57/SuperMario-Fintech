// Journey 7 — Track Progress & Goals
import { Router } from 'express';
import { q, one } from '../db.js';
import { UID, getContext, goalView, contribute, ceil25, inr, addDays, today, localISO, parseDate, monthRange, spendByCategory, sum } from '../engine.js';
import { askGroqJSON } from '../groq.js';

const r = Router();
const PRIORITIES = ['essential', 'important', 'nice'];

async function monthlySurplus() {
  const [s] = monthRange(-3);
  const [, e] = monthRange(-1);
  const inc = await one(`SELECT COALESCE(SUM(amount),0)::numeric AS t FROM transactions WHERE user_id=$1 AND type='income' AND occurred_at >= $2 AND occurred_at < $3`, [UID, s, e]);
  const spend = sum(await spendByCategory(s, e));
  return Math.round((inc.t - spend) / 3);
}

async function preview({ name, target, months }) {
  const T = Math.round(Number(target));
  const M = Math.max(1, Math.min(36, Number(months) || 2));
  const weeks = M * 4;
  const perWeek = ceil25(T / weeks);
  const ctx = await getContext();
  const surplus = await monthlySurplus();
  const otherGoals = ctx.goals.filter((g) => g.status === 'active').reduce((a, g) => a + g.perWeek * 4, 0);
  const fits = perWeek * 4 + otherGoals <= Math.max(surplus, 0) + ctx.user.balance / 2;
  const fallback = {
    headline: fits ? 'Here’s a plan that fits your current situation.' : 'This goal is a stretch right now.',
    note: fits
      ? 'This plan keeps your essential expenses covered and still helps you reach your goal.'
      : `Saving ${inr(perWeek)} a week may squeeze your essentials. Giving it ${M + 1}–${M + 2} months would feel easier.`,
  };
  const ai = await askGroqJSON({
    task: 'Write the savings plan screen: "headline" (max 10 words) and "note" (max 25 words) saying whether this plan fits and keeps essentials covered. Use only given numbers.',
    data: { goal: name, target: T, months: M, perWeek, perIncomeEvery2Weeks: perWeek * 2, averageMonthlySurplus: surplus, fits },
    fallback,
    maxTokens: 150,
  });
  return { name, target: T, months: M, perWeek, perIncome: perWeek * 2, buffer: Math.max(300, ctx.user.safety_buffer), fits, headline: ai.headline, note: ai.note };
}

function stats(g, contributions) {
  const start = parseDate(g.start_date);
  const end = g.achieved_at ? new Date(g.achieved_at) : new Date();
  const days = Math.max(1, Math.round((end - start) / 86400000));
  const periods = Math.max(1, Math.ceil(days / 14));
  const hit = new Set(contributions.map((c) => Math.floor((new Date(c.created_at) - start) / (14 * 86400000))));
  const consistency = Math.min(100, Math.round((hit.size / periods) * 100));
  const monthsTaken = Math.max(1, Math.round(days / 30));
  return { daysTaken: days, timeTaken: days < 45 ? `${Math.max(1, Math.round(days / 7))} weeks` : `${monthsTaken} months`, consistency };
}

r.get('/', async (_req, res) => {
  const ctx = await getContext();
  res.json(ctx.goals);
});

r.post('/preview', async (req, res) => {
  if (!String(req.body.name || '').trim()) return res.status(400).json({ error: 'Name your goal' });
  if (!(Number(req.body.target) > 0)) return res.status(400).json({ error: 'Enter how much it will cost' });
  res.json(await preview(req.body));
});

r.post('/', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const target = Math.round(Number(req.body.target));
  const months = Math.max(1, Math.min(36, Number(req.body.months) || 2));
  const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'important';
  if (!name || !(target > 0)) return res.status(400).json({ error: 'Name and amount are required' });
  const g = await one(
    `INSERT INTO goals (user_id, name, icon, target, priority, start_date, deadline) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [UID, name, String(req.body.icon || 'other'), target, priority, localISO(today()), localISO(addDays(today(), months * 28))],
  );
  res.json(goalView(g));
});

r.get('/:id', async (req, res) => {
  const g = await one('SELECT * FROM goals WHERE id = $1 AND user_id = $2', [req.params.id, UID]);
  if (!g) return res.status(404).json({ error: 'Goal not found' });
  const contributions = await q('SELECT amount, created_at FROM goal_contributions WHERE goal_id = $1 ORDER BY created_at', [g.id]);
  const ctx = await getContext();
  const view = goalView(g);
  const next = ctx.nextIncome;
  const savedInWeeks = Math.max(1, Math.round((new Date() - parseDate(g.start_date)) / (7 * 86400000)));
  const onTrack = view.saved >= view.expectedNow;
  res.json({
    ...view,
    contributions,
    stats: stats(g, contributions),
    savedInWeeks,
    onTrack,
    upcoming: {
      amount: Math.min(view.perIncome, Math.max(0, view.target - view.saved)),
      in_days: next ? Math.max(0, next.in_days) : null,
    },
    tip: 'Keep this amount in a separate pocket/wallet to avoid spending it by mistake.',
  });
});

r.post('/:id/save', async (req, res) => {
  const amount = Math.round(Number(req.body.amount));
  const u = await one('SELECT balance FROM users WHERE id = $1', [UID]);
  if (!(amount > 0)) return res.status(400).json({ error: 'Enter an amount' });
  if (amount > u.balance) return res.status(400).json({ error: `You only have ${inr(u.balance)} available right now` });
  const g = await contribute(req.params.id, amount);
  if (!g) return res.status(404).json({ error: 'Goal not found' });
  res.json(g);
});

r.delete('/:id', async (req, res) => {
  await q('DELETE FROM goals WHERE id = $1 AND user_id = $2', [req.params.id, UID]);
  res.json({ ok: true });
});

export default r;
