// Shared data access + money calculations. Every number shown in the app is computed here
// from the database; Groq only writes the friendly sentences around these numbers.
import { q, one, DEMO_USER_ID } from './db.js';

export const UID = DEMO_USER_ID;

// ---------- dates ----------
export const localISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
export const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysUntil = (s) => Math.round((parseDate(s) - today()) / 86400000);
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const fmtDay = (s) => parseDate(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// ---------- money ----------
export const r50 = (n) => Math.max(0, Math.round(n / 50) * 50);
export const ceil25 = (n) => Math.max(0, Math.ceil(n / 25) * 25);
export const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// ---------- reads ----------
export const getUser = () => one('SELECT * FROM users WHERE id = $1', [UID]);

export async function getContext() {
  const [user, bills, goals, sources, reminders] = await Promise.all([
    getUser(),
    q('SELECT * FROM bills WHERE user_id = $1 AND NOT paid ORDER BY due_date', [UID]),
    q(`SELECT * FROM goals WHERE user_id = $1 ORDER BY status, id`, [UID]),
    q('SELECT * FROM income_sources WHERE user_id = $1 ORDER BY next_expected', [UID]),
    q('SELECT * FROM reminders WHERE user_id = $1 AND NOT done ORDER BY remind_at', [UID]),
  ]);
  const withDue = bills.map((b) => ({ ...b, in_days: daysUntil(b.due_date) }));
  const srcs = sources.map((s) => {
    const eff = s.delayed_until || s.next_expected;
    return { ...s, effective_date: eff, in_days: daysUntil(eff) };
  });
  const next = [...srcs].filter((s) => s.in_days >= 0).sort((a, b) => a.in_days - b.in_days)[0] || srcs[0] || null;
  const activeGoal = goals.find((g) => g.status === 'active') || null;
  return { user, bills: withDue, goals: goals.map(goalView), activeGoal: activeGoal && goalView(activeGoal), sources: srcs, nextIncome: next, reminders };
}

// goal progress + schedule maths used by journeys 6 and 7
export function goalView(g) {
  const start = parseDate(g.start_date);
  const end = parseDate(g.deadline);
  const totalWeeks = Math.max(1, Math.round((end - start) / (7 * 86400000)));
  const weeksGone = clamp((today() - start) / (7 * 86400000), 0, totalWeeks);
  const perWeek = ceil25(g.target / totalWeeks);
  const expectedNow = Math.min(g.target, Math.round((g.target / totalWeeks) * weeksGone));
  const behindBy = Math.max(0, expectedNow - g.saved);
  const weeksBehind = Math.round(behindBy / (g.target / totalWeeks));
  const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
  const months = Math.max(1, Math.round(totalWeeks / 4.345));
  // 4 milestones, like the mockup (week 2/4/6/8 for a 2-month goal)
  const milestones = [1, 2, 3, 4].map((i) => ({
    amount: Math.round((g.target * i) / 4),
    week: Math.round((totalWeeks * i) / 4),
    reached: g.saved >= Math.round((g.target * i) / 4),
  }));
  return { ...g, totalWeeks, weeksGone: Math.round(weeksGone), perWeek, perIncome: perWeek * 2, expectedNow, behindBy, weeksBehind, pct, months, milestones };
}

// ---------- transactions / spending ----------
export const ESSENTIAL = ['food', 'travel', 'bills'];
export const NON_ESSENTIAL = ['shopping', 'others'];
export const CATEGORY_LABEL = { food: 'Food & Groceries', travel: 'Travel', bills: 'Bills (Electricity, etc.)', shopping: 'Shopping', others: 'Others' };

export function monthRange(offset = 0) {
  const t = today();
  const s = new Date(t.getFullYear(), t.getMonth() + offset, 1);
  const e = new Date(t.getFullYear(), t.getMonth() + offset + 1, 1);
  return [s, e];
}

export async function spendByCategory(start, end) {
  const rows = await q(
    `SELECT category, SUM(amount)::numeric AS total FROM transactions
     WHERE user_id = $1 AND type = 'expense' AND occurred_at >= $2 AND occurred_at < $3 GROUP BY category`,
    [UID, start, end],
  );
  const out = { food: 0, travel: 0, bills: 0, shopping: 0, others: 0 };
  for (const r of rows) out[r.category] = (out[r.category] || 0) + r.total;
  return out;
}

export const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

// share of non-essential spending that happens within `days` after an income
export async function postIncomeShare(days = 3, lookbackDays = 90) {
  const since = addDays(today(), -lookbackDays);
  const tx = await q(
    `SELECT type, amount, category, occurred_at FROM transactions WHERE user_id = $1 AND occurred_at >= $2 ORDER BY occurred_at`,
    [UID, since],
  );
  const incomes = tx.filter((t) => t.type === 'income').map((t) => new Date(t.occurred_at));
  let inWindow = 0; let all = 0; let allSpend = 0; let allSpendWindow = 0;
  for (const t of tx) {
    if (t.type !== 'expense') continue;
    const when = new Date(t.occurred_at);
    const near = incomes.some((i) => when >= i && when - i < days * 86400000);
    allSpend += t.amount; if (near) allSpendWindow += t.amount;
    if (!NON_ESSENTIAL.includes(t.category)) continue;
    all += t.amount; if (near) inWindow += t.amount;
  }
  return {
    nonEssentialShare: all ? Math.round((inWindow / all) * 100) : 0,
    totalShare: allSpend ? Math.round((allSpendWindow / allSpend) * 100) : 0,
  };
}

export async function weekNonEssential(weeksAgo = 0) {
  const end = addDays(today(), 1 - 7 * weeksAgo);
  const start = addDays(end, -7);
  const r = await one(
    `SELECT COALESCE(SUM(amount),0)::numeric AS total FROM transactions
     WHERE user_id = $1 AND type='expense' AND category = ANY($2) AND occurred_at >= $3 AND occurred_at < $4`,
    [UID, NON_ESSENTIAL, start, end],
  );
  return r.total;
}

// ---------- the core allocation used by journeys 1, 2 and 6 ----------
// Priority order: bills due soon → essentials until next income → loan → safety buffer → goal → flexible.
export function allocate({ available, ctx, essentialsDays }) {
  const { user, bills, activeGoal, nextIncome } = ctx;
  // cover essentials until the next expected income, at least 8 days, at most 2 weeks
  const days = essentialsDays ?? clamp(nextIncome ? nextIncome.in_days : 8, 8, 14);
  let left = available;
  const items = [];
  const take = (key, label, sub, want) => {
    const amt = Math.max(0, Math.min(left, Math.round(want)));
    left -= amt;
    items.push({ key, label, sub, amount: amt });
    return amt;
  };

  const dueBills = bills.filter((b) => b.kind !== 'loan' && b.in_days <= 10);
  const billTotal = dueBills.reduce((a, b) => a + b.amount, 0);
  if (billTotal) {
    const b0 = dueBills[0];
    take('bills', 'Upcoming bills', `${dueBills.map((b) => b.name).join(', ')} (due in ${b0.in_days} day${b0.in_days === 1 ? '' : 's'})`, billTotal);
  }

  take('essentials', 'Essentials', 'Food, travel, daily needs', r50(user.daily_essentials * days));

  const loan = bills.find((b) => b.kind === 'loan' || b.kind === 'emi');
  if (loan) {
    const comfortable = left >= loan.amount + 800;
    take('loan', 'Loan repayment', `Towards your ${inr(loan.amount)} loan`, comfortable ? loan.amount : r50(loan.amount / 2));
  }

  const bufferRoom = Math.max(0, user.buffer_target - user.safety_buffer);
  const rules = user.limits || {}; // set by Personalised Guidance
  if (bufferRoom > 0) take('buffer', 'Safety buffer', 'For unexpected needs or delayed income', Math.max(rules.next_buffer || 0, Math.min(500, bufferRoom, r50(left * 0.45))));

  if (activeGoal) {
    const remaining = activeGoal.target - activeGoal.saved;
    take('goal', 'Savings goal', `For your ${activeGoal.name.toLowerCase()}`, Math.min(remaining, Math.max(rules.next_goal || 0, Math.min(r50(left * 0.45), activeGoal.perIncome))));
  }

  if (left > 0) items.push({ key: 'flexible', label: 'Flexible spending', sub: 'Small wants, treats, extras', amount: left });
  return { items: items.filter((i) => i.amount > 0 || i.key === 'goal'), days };
}

// Moves money for an applied allocation: buffer and goal leave the balance, the rest stays to spend.
export async function applyAllocation(items, goalId) {
  const buffer = items.find((i) => i.key === 'buffer')?.amount || 0;
  const goal = items.find((i) => i.key === 'goal')?.amount || 0;
  await q('UPDATE users SET balance = balance - $2, safety_buffer = safety_buffer + $3 WHERE id = $1', [UID, buffer + goal, buffer]);
  if (goal && goalId) await contribute(goalId, goal, { fromBalance: false });
}

export async function contribute(goalId, amount, { fromBalance = true } = {}) {
  if (fromBalance) await q('UPDATE users SET balance = balance - $2 WHERE id = $1', [UID, amount]);
  await q('INSERT INTO goal_contributions (goal_id, amount) VALUES ($1,$2)', [goalId, amount]);
  const g = await one(
    `UPDATE goals SET saved = saved + $2,
       status = CASE WHEN saved + $2 >= target THEN 'achieved' ELSE status END,
       achieved_at = CASE WHEN saved + $2 >= target AND achieved_at IS NULL THEN now() ELSE achieved_at END
     WHERE id = $1 AND user_id = $3 RETURNING *`,
    [goalId, amount, UID],
  );
  return g && goalView(g);
}

export async function savePlan(kind, data) {
  return one('INSERT INTO plans (user_id, kind, data) VALUES ($1,$2,$3) RETURNING *', [UID, kind, data]);
}
export const latestPlan = (kind) => one('SELECT * FROM plans WHERE user_id = $1 AND kind = $2 ORDER BY id DESC LIMIT 1', [UID, kind]);

export async function addReminder(title, date) {
  return one('INSERT INTO reminders (user_id, title, remind_at) VALUES ($1,$2,$3) RETURNING *', [UID, title, localISO(date)]);
}
