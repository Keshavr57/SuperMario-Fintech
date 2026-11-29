// Thin wrapper around Groq's OpenAI-compatible chat API.
// Every call takes a `fallback`: if there's no key, the request fails, or the model returns
// bad JSON, the app still works with the calculated fallback text.
import 'dotenv/config';

const URL = 'https://api.groq.com/openai/v1/chat/completions';

export const groqEnabled = () => Boolean(process.env.GROQ_API_KEY);
export const MAIN_MODEL = () => process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
export const FAST_MODEL = () => process.env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b';
const BACKUP_MODEL = 'qwen/qwen3.8-27b';

// gpt-oss models "think" first; reasoning tokens count against the limit, so give them room
export function modelParams(model, maxTokens) {
  if (/gpt-oss/.test(model)) return { reasoning_effort: 'low', max_completion_tokens: maxTokens + 2000 };
  if (/qwen3/.test(model)) return { reasoning_format: 'hidden', max_completion_tokens: maxTokens + 3000 };
  return { max_tokens: maxTokens };
}

const SAHAAY_VOICE = `You are Sahaay, a warm money coach inside a mobile app for people with irregular
income in India (tailors, delivery partners, small sellers). Use very simple everyday English
(Class 6 reading level), short sentences, no jargon, no judgement. Amounts are in Indian rupees;
write them like ₹1,250. Never invent numbers: only use the numbers given to you.`;

export async function askGroqJSON({ task, data, fallback, maxTokens = 600 }) {
  if (!groqEnabled()) return { ...fallback, _source: 'rules' };
  try {
    const msg = await groqChat([
      { role: 'system', content: `${SAHAAY_VOICE}\nAlways reply with a single JSON object only.` },
      { role: 'user', content: `${task}\n\nUser data (JSON):\n${JSON.stringify(data)}\n\nReturn JSON with exactly these keys, same types as this example:\n${JSON.stringify(fallback)}` },
    ], { json: true, maxTokens, temperature: 0.4, models: [MAIN_MODEL(), FAST_MODEL(), BACKUP_MODEL] });
    const parsed = JSON.parse(msg.content);
    const out = { ...fallback };
    for (const k of Object.keys(fallback)) {
      if (parsed[k] !== undefined && typeof parsed[k] === typeof fallback[k] && Array.isArray(parsed[k]) === Array.isArray(fallback[k])) out[k] = parsed[k];
    }
    return { ...out, _source: 'groq' };
  } catch (err) {
    console.warn('[groq] falling back to rules:', err.message);
    return { ...fallback, _source: 'rules' };
  }
}

// ---------- translation (real-time Hindi / Marathi) ----------
export const LANGS = { en: 'English', hi: 'Hindi', mr: 'Marathi' };
const cache = new Map(); // `${lang}|${text}` -> translated
// translations are also stored in Postgres so each text is translated only once, ever
let db = null;
export async function loadTranslationCache(queryFn) {
  db = queryFn;
  const rows = await db('SELECT lang, src, dst FROM translations');
  rows.forEach((r) => cache.set(`${r.lang}|${r.src}`, r.dst));
  return rows.length;
}

export async function translateStrings(strings, lang) {
  if (lang === 'en' || !LANGS[lang] || !groqEnabled() || strings.length === 0) return strings;
  const todo = [...new Set(strings.filter((s) => !cache.has(`${lang}|${s}`)))];
  for (let i = 0; i < todo.length; i += 40) {
    const chunk = todo.slice(i, i + 40);
    try {
      const msg = await groqChat([
        { role: 'system', content: `Translate every item of a JSON array of mobile-app text from English to simple everyday ${LANGS[lang]} written fully in Devanagari script, the way a friendly Indian money app talks to a tailor or delivery worker.
Rules: translate EVERY English word (e.g. "Sewing machine" → ${lang === 'mr' ? '"शिलाई मशीन"' : '"सिलाई मशीन"'}, "Electricity" → ${lang === 'mr' ? '"वीज"' : '"बिजली"'}, "Loan repayment" → ${lang === 'mr' ? '"कर्जाचा हप्ता"' : '"कर्ज़ की किस्त"'}, "Food & Groceries" → ${lang === 'mr' ? '"जेवण आणि किराणा"' : '"खाना और राशन"'}); loan-words like बफ़र/प्लान/EMI may stay but in Devanagari. Keep ₹ amounts, digits, % and emojis exactly. Names: Divya → दिव्या, Rohit → रोहित, Sahaay → सहाय. Never leave English words.
Reply only with JSON: {"t": [translations in the same order, same count]}.` },
        { role: 'user', content: JSON.stringify(chunk) },
      ], { json: true, maxTokens: 3000, temperature: 0.1, models: [FAST_MODEL(), MAIN_MODEL(), BACKUP_MODEL] });
      const out = JSON.parse(msg.content).t;
      if (Array.isArray(out) && out.length === chunk.length) {
        chunk.forEach((s, k) => cache.set(`${lang}|${s}`, String(out[k])));
        if (db) {
          db('INSERT INTO translations (lang, src, dst) SELECT $1, * FROM unnest($2::text[], $3::text[]) ON CONFLICT DO NOTHING', [lang, chunk, out.map(String)])
            .catch((e) => console.warn('[groq] could not save translations:', e.message));
        }
      }
    } catch (e) {
      console.warn('[groq] translate failed:', e.message);
    }
  }
  return strings.map((s) => cache.get(`${lang}|${s}`) ?? s);
}

// Free Groq tiers have small per-minute token limits per model. On a 429 we try the next model
// (each model has its own limit), and as a last resort wait for the shortest retry time.
const CHAT_MODELS = () => [...new Set([MAIN_MODEL(), FAST_MODEL(), BACKUP_MODEL])];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function groqChat(messages, { json = true, maxTokens = 600, temperature = 0.5, tools, models = CHAT_MODELS() } = {}) {
  let shortestWait = Infinity;
  for (let round = 0; round < 2; round++) {
    for (const model of models) {
      const res = await fetch(URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, temperature, ...modelParams(model, maxTokens),
          ...(json && !tools ? { response_format: { type: 'json_object' } } : {}),
          ...(tools ? { tools, tool_choice: 'auto' } : {}),
          messages,
        }),
      });
      if (res.ok) return (await res.json()).choices[0].message; // { content, tool_calls }
      const text = await res.text();
      if ([400, 404, 413, 429, 498, 503].includes(res.status)) {
        const m = text.match(/try again in ([\d.]+)(ms|s)/);
        if (m) shortestWait = Math.min(shortestWait, Number(m[1]) * (m[2] === 'ms' ? 1 : 1000));
        console.warn(`[groq] ${model} unavailable (${res.status}): ${text.slice(0, 120)}`);
        continue;
      }
      throw new Error(`Groq ${res.status}: ${text.slice(0, 300)}`);
    }
    if (round === 0 && shortestWait <= 12000) { await sleep(shortestWait + 300); continue; }
    break;
  }
  throw new Error('Groq rate limit: all models busy');
}
