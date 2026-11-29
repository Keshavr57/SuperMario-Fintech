import 'dotenv/config';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Add it to backend/.env');
}

// numeric columns come back as strings by default; money here fits safely in a JS number
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
// keep DATE columns as 'YYYY-MM-DD' strings so timezones never shift them
pg.types.setTypeParser(1082, (v) => v);

// we pass ssl explicitly, so drop URL ssl params that make pg print a deprecation warning
const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete('sslmode');
url.searchParams.delete('channel_binding');

export const pool = new pg.Pool({
  connectionString: url.toString(),
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 20000, // Neon closes idle connections; let ours go first
  keepAlive: true,
});
// a dropped idle connection must not crash the server: log it, the pool opens a new one
pool.on('error', (err) => console.warn('[db] idle connection dropped:', err.code || err.message));

export const q = async (text, params) => (await pool.query(text, params)).rows;
export const one = async (text, params) => (await pool.query(text, params)).rows[0] ?? null;

export const DEMO_USER_ID = 1;
