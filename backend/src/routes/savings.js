// My Savings: everything she has put aside, in one place – bank, FD, RD, insurance, gold, post office, SIP, cash, SHG.
import { Router } from 'express';
import { q, one } from '../db.js';
import { UID, getContext, inr, localISO, daysUntil } from '../engine.js';
import { askGroqJSON } from '../groq.js';

const r = Router();
export const KINDS = {
  bank: 'Bank account', fd: 'Fixed deposit (FD)', rd: 'Recurring deposit (RD)', insurance: 'Insurance', gold: 'Gold',
  post_office: 'Post office savings', sip: 'Mutual fund / SIP', cash: 'Cash at home', shg: 'Self-help group / chit',
};

const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

export async function savingsSummary() {
  const ctx = await getContext();
  const rows = (await q('SELECT * FROM savings WHERE user_id = $1 ORDER BY amount DESC, id', [UID])).map((s) => ({
    ...s,
    kindLabel: KINDS[s.kind] || 'Other',
    maturesInDays: s.maturity_date ? daysUntil(s.maturity_date) : null,
    yearlyInterest: s.rate ? Math.round((s.amount * s.rate) / 100) : null,
  }));
  const inSahaay = [
    { kind: 'buffer', name: 'Safety buffer (Sahaay)', amount: ctx.user.safety_buffer },
    ...ctx.goals.filter((g) => g.saved > 0).map((g) => ({ kind: 'goal', name: `${g.name} goal`, amount: g.saved, goalId: g.id })),
  ];
  const total = rows.reduce((a, b) => a + b.amount, 0) + inSahaay.reduce((a, b) => a + b.amount, 0);
  const byKind = {};
  rows.forEach((s) => { byKind[s.kind] = (byKind[s.kind] || 0) + s.amount; });
  const insurance = rows.filter((s) => s.kind === 'insurance');
  const monthlyCommit = rows.reduce((a, b) => a + (b.monthly || 0), 0);
  const nextMaturity = rows.filter((s) => s.maturesInDays !== null && s.maturesInDays >= 0).sort((a, b) => a.maturesInDays - b.maturesInDays)[0] || null;
  return { total, items: rows, inSahaay, byKind, insuranceCover: insurance.reduce((a, b) => a + (b.cover || 0), 0), monthlyCommit, nextMaturity, user: ctx.user };
}

r.get('/', async (_req, res) => {
  const s = await savingsSummary();
  const liquid = (s.byKind.bank || 0) + (s.byKind.cash || 0) + s.user.safety_buffer;
  const fallback = {
    tip: s.insuranceCover === 0
      ? 'You have no insurance yet. A ₹436/year government life cover (PMJJBY) can protect your family.'
      : liquid < s.user.daily_essentials * 30
        ? `Money you can use quickly is ${inr(liquid)} – less than a month of essentials. Keep building your safety buffer before locking more in FDs.`
        : 'Good mix! Keep some money easy to use (bank, buffer) and grow the rest in FD or RD.',
  };
  const ai = await askGroqJSON({
    task: 'Give one short, kind savings tip (max 30 words) for this user based on her savings mix, insurance and easy-to-use money. Use only given numbers.',
    data: { total: s.total, byKind: s.byKind, insuranceCover: s.insuranceCover, easyToUseMoney: liquid, monthlyEssentials: s.user.daily_essentials * 30, nextMaturity: s.nextMaturity && { name: s.nextMaturity.name, inDays: s.nextMaturity.maturesInDays } },
    fallback,
    maxTokens: 120,
  });
  const { user, ...out } = s;
  res.json({ ...out, liquid, tip: ai.tip, kinds: KINDS });
});

function clean(b) {
  const kind = Object.keys(KINDS).includes(b.kind) ? b.kind : 'cash';
  const name = String(b.name || KINDS[kind]).trim().slice(0, 80);
  return [kind, name, Math.max(0, num(b.amount) ?? 0), num(b.rate), num(b.monthly), num(b.cover), b.maturity_date ? localISO(new Date(b.maturity_date)) : null];
}

r.post('/', async (req, res) => {
  const row = await one(
    `INSERT INTO savings (user_id, kind, name, amount, rate, monthly, cover, maturity_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [UID, ...clean(req.body)],
  );
  res.json(row);
});

r.put('/:id', async (req, res) => {
  const row = await one(
    `UPDATE savings SET kind=$3, name=$4, amount=$5, rate=$6, monthly=$7, cover=$8, maturity_date=$9 WHERE id=$1 AND user_id=$2 RETURNING *`,
    [req.params.id, UID, ...clean(req.body)],
  );
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

r.delete('/:id', async (req, res) => {
  await q('DELETE FROM savings WHERE id = $1 AND user_id = $2', [req.params.id, UID]);
  res.json({ ok: true });
});

export default r;
