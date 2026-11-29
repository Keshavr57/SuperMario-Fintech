// Creates tables and the demo user "Divya" with data matching the Sahaay mockups.
// Run directly with `npm run seed` to wipe and re-seed. The server calls ensureSeeded() on boot.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, one, DEMO_USER_ID } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Monthly spending per category, oldest month first. The last row is the current month.
const MONTHS = [
  { food: 2350, travel: 1000, bills: 900, shopping: 560, others: 700 },
  { food: 2200, travel: 1100, bills: 950, shopping: 600, others: 800 },
  { food: 2300, travel: 1050, bills: 950, shopping: 610, others: 790 },
  { food: 2430, travel: 1150, bills: 1000, shopping: 770, others: 1050 },
];

// How each category's month total is split across days. Income lands on the 1st and 15th,
// and shopping/others cluster right after it (the pattern the app detects).
const SPLITS = {
  food: [[2, 0.2], [6, 0.15], [10, 0.15], [16, 0.2], [20, 0.15], [25, 0.15]],
  travel: [[3, 0.25], [9, 0.25], [17, 0.25], [24, 0.25]],
  bills: [[5, 0.5], [18, 0.5]],
  shopping: [[1, 0.35], [2, 0.2], [15, 0.3], [16, 0.15]],
  others: [[1, 0.25], [2, 0.2], [12, 0.15], [15, 0.25], [22, 0.15]],
};
const NOTES = { food: 'Groceries', travel: 'Auto / bus', bills: 'Electricity & phone', shopping: 'Shopping', others: 'Misc' };

export async function createSchema() {
  const sql = fs.readFileSync(path.join(here, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

export async function seed() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  await pool.query('DELETE FROM users WHERE id = $1', [DEMO_USER_ID]);
  await pool.query(
    `INSERT INTO users (id, name, balance, safety_buffer, buffer_target, daily_essentials)
     VALUES ($1, 'Divya', 600, 300, 1000, 175)`,
    [DEMO_USER_ID],
  );
  await pool.query(`SELECT setval(pg_get_serial_sequence('users','id'), GREATEST((SELECT MAX(id) FROM users), 1))`);

  await pool.query(
    `INSERT INTO income_sources (user_id, name, expected_amount, every_days, next_expected) VALUES
     ($1, 'Tailoring work', 5000, 30, $2),
     ($1, 'Stitching orders', 3000, 14, $3)`,
    [DEMO_USER_ID, iso(today), iso(addDays(today, 3))],
  );

  await pool.query(
    `INSERT INTO bills (user_id, name, kind, amount, due_date) VALUES
     ($1, 'Electricity', 'bill', 500, $2),
     ($1, 'Loan repayment', 'loan', 1000, $3)`,
    [DEMO_USER_ID, iso(addDays(today, 3)), iso(addDays(today, 10))],
  );

  const start = addDays(today, -12 * 7);
  const goal = await one(
    `INSERT INTO goals (user_id, name, icon, target, saved, priority, start_date, deadline)
     VALUES ($1, 'Sewing machine', 'sewing', 5000, 2100, 'important', $2, $3) RETURNING id`,
    [DEMO_USER_ID, iso(start), iso(addDays(start, 22 * 7))],
  );
  for (const [w, amt] of [[1, 300], [3, 300], [5, 500], [7, 300], [9, 400], [11, 300]]) {
    await pool.query('INSERT INTO goal_contributions (goal_id, amount, created_at) VALUES ($1,$2,$3)', [goal.id, amt, addDays(start, w * 7)]);
  }

  // transactions for the last 4 calendar months
  const rows = [];
  MONTHS.forEach((cats, idx) => {
    const monthOffset = idx - (MONTHS.length - 1);
    const first = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const lastDay = monthOffset === 0 ? today.getDate() : daysInMonth;
    for (const incomeDay of [1, 15]) {
      if (incomeDay <= lastDay) rows.push(['income', 3000, 'income', 'Stitching orders', new Date(first.getFullYear(), first.getMonth(), incomeDay, 10)]);
    }
    for (const [cat, total] of Object.entries(cats)) {
      let given = 0;
      SPLITS[cat].forEach(([day, share], i) => {
        const d = Math.min(day, lastDay);
        // last piece takes the remainder so the month total is exact
        const amt = i === SPLITS[cat].length - 1 ? total - given : Math.round(total * share);
        given += amt;
        rows.push(['expense', amt, cat, NOTES[cat], new Date(first.getFullYear(), first.getMonth(), d, 18)]);
      });
    }
  });
  for (const r of rows) {
    await pool.query(
      'INSERT INTO transactions (user_id, type, amount, category, note, occurred_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [DEMO_USER_ID, ...r],
    );
  }

  await pool.query(
    `INSERT INTO savings (user_id, kind, name, amount, rate, monthly, cover, maturity_date) VALUES
     ($1, 'bank', 'SBI Jan Dhan account', 1200, 2.7, NULL, NULL, NULL),
     ($1, 'fd', 'Post office FD (1 year)', 5000, 6.9, NULL, NULL, $2),
     ($1, 'rd', 'Bank RD', 1800, 6.5, 300, NULL, $3),
     ($1, 'insurance', 'PM Jeevan Jyoti Bima', 0, NULL, 36, 200000, NULL),
     ($1, 'gold', 'Gold earrings', 9000, NULL, NULL, NULL, NULL),
     ($1, 'shg', 'Mahila self-help group', 2400, NULL, 200, NULL, NULL)`,
    [DEMO_USER_ID, iso(addDays(today, 140)), iso(addDays(today, 270))],
  );
  await pool.query(
    `INSERT INTO learning (user_id, topic) VALUES ($1,'needs-vs-wants'), ($1,'interest')`,
    [DEMO_USER_ID],
  );
}

export async function ensureSeeded() {
  await createSchema();
  const u = await one('SELECT id FROM users WHERE id = $1', [DEMO_USER_ID]);
  if (!u) await seed();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  (async () => {
    await createSchema();
    await seed();
    console.log('Seeded demo user Divya.');
    await pool.end();
  })().catch((e) => { console.error(e); process.exit(1); });
}
