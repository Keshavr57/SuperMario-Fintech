import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { ensureSeeded } from './seed.js';
import core from './routes/core.js';
import income from './routes/income.js';
import delay from './routes/delay.js';
import afford from './routes/afford.js';
import spending from './routes/spending.js';
import learn from './routes/learn.js';
import guidance from './routes/guidance.js';
import goals from './routes/goals.js';
import assistant from './routes/assistant.js';
import savings from './routes/savings.js';
import { translateResponses } from './translate.js';
import { groqEnabled, loadTranslationCache } from './groq.js';
import { q } from './db.js';

const app = express();
app.use(cors({ origin: (process.env.CORS_ORIGIN || '*').split(','), allowedHeaders: ['Content-Type', 'x-lang'] }));
app.use(express.json({ limit: '100kb' }));
// Express 5 leaves req.body undefined when no JSON is sent; routes expect an object
app.use((req, _res, next) => { if (!req.body) req.body = {}; next(); });

app.use('/api', translateResponses);
app.use('/api', core);
app.use('/api/assistant', assistant);
app.use('/api/savings', savings);
app.use('/api/income', income);
app.use('/api/delay', delay);
app.use('/api/afford', afford);
app.use('/api/spending', spending);
app.use('/api/learn', learn);
app.use('/api/guidance', guidance);
app.use('/api/goals', goals);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Express 5 forwards async errors here
app.use((err, _req, res, _next) => {
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Bad request' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const port = Number(process.env.PORT) || 5050;
ensureSeeded()
  .then(() => loadTranslationCache(q))
  .then((n) => { if (n) console.log(`Loaded ${n} saved translations`); })
  .then(() => app.listen(port, () => {
    console.log(`Sahaay API on http://localhost:${port}`);
    if (!groqEnabled()) console.log('GROQ_API_KEY not set: using rule-based text (add it to backend/.env for AI).');
  }))
  .catch((e) => { console.error('Database setup failed:', e.message); process.exit(1); });
