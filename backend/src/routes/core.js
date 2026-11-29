import { Router } from 'express';
import { q, one } from '../db.js';
import { UID, getContext, addReminder, addDays, today, monthRange, spendByCategory, sum, clamp } from '../engine.js';
import { groqEnabled } from '../groq.js';
import { seed } from '../seed.js';
import { TOPICS } from './learn.js';

const r = Router();

r.get('/health', (_req, res) => res.json({ ok: true, groq: groqEnabled() }));

r.get('/state', async (_req, res) => {
  const ctx = await getContext();
  const learned = await q('SELECT topic FROM learning WHERE user_id = $1', [UID]);
  const [s, e] = monthRange(0);
  const month = await spendByCategory(s, e);
  res.json({
    ...ctx,
    learning: { done: learned.map((l) => l.topic), total: TOPICS.length },
    monthSpent: sum(month),
    groq: groqEnabled(),
  });
});

r.get('/transactions', async (req, res) => {
  const limit = clamp(Number(req.query.limit) || 30, 1, 200);
  res.json(await q('SELECT * FROM transactions WHERE user_id = $1 ORDER BY occurred_at DESC LIMIT $2', [UID, limit]));
});

r.post('/expenses', async (req, res) => {
  const amount = Number(req.body.amount);
  const category = String(req.body.category || 'others');
  if (!(amount > 0)) return res.status(400).json({ error: 'Enter an amount above ₹0' });
  if (!['food', 'travel', 'bills', 'shopping', 'others'].includes(category)) return res.status(400).json({ error: 'Unknown category' });
  const tx = await one(
    `INSERT INTO transactions (user_id, type, amount, category, note) VALUES ($1,'expense',$2,$3,$4) RETURNING *`,
    [UID, amount, category, req.body.note || null],
  );
  await q('UPDATE users SET balance = balance - $2 WHERE id = $1', [UID, amount]);
  res.json(tx);
});

r.post('/reminders', async (req, res) => {
  const title = String(req.body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Reminder needs a title' });
  const days = clamp(Number(req.body.days) || 1, 0, 365);
  res.json(await addReminder(title, addDays(today(), days)));
});

r.post('/reminders/:id/done', async (req, res) => {
  res.json(await one('UPDATE reminders SET done = true WHERE id = $1 AND user_id = $2 RETURNING *', [req.params.id, UID]));
});

// Resets the demo user back to the mockup data
r.post('/reset', async (_req, res) => {
  await seed();
  res.json({ ok: true });
});

export default r;
