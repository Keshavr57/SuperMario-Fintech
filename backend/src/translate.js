// Express middleware: when the app asks for Hindi or Marathi (x-lang header), every human-readable
// string in the JSON response is translated by Groq before it is sent.
import { translateStrings, LANGS } from './groq.js';

const TEXT_KEYS = new Set([
  'title', 'text', 'sub', 'label', 'summary', 'takeaway', 'tip', 'why', 'note', 'headline', 'advice', 'insight',
  'verdict', 'message', 'explain', 'bubble', 'trigger', 'triggerText', 'blurb', 'q', 'options', 'name', 'error',
  'english', 'short', 'timeTaken', 'item', 'inYourPlan', 'why', 'headline', 'kindLabel',
]);
const SKIP_PARENTS = new Set([]);

function collect(node, out, key, parent) {
  if (typeof node === 'string') {
    if (TEXT_KEYS.has(key) && !SKIP_PARENTS.has(parent) && /[a-z]{2}/i.test(node)) out.push(node);
    return;
  }
  if (Array.isArray(node)) { node.forEach((v) => collect(v, out, key, parent)); return; }
  if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) collect(v, out, k, key);
}

function replace(node, map, key, parent) {
  if (typeof node === 'string') return TEXT_KEYS.has(key) && !SKIP_PARENTS.has(parent) && map.has(node) ? map.get(node) : node;
  if (Array.isArray(node)) return node.map((v) => replace(v, map, key, parent));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, replace(v, map, k, key)]));
  return node;
}

export function translateResponses(req, res, next) {
  const lang = String(req.headers['x-lang'] || 'en');
  if (lang === 'en' || !LANGS[lang]) return next();
  const send = res.json.bind(res);
  res.json = (body) => {
    if (res.locals.noTranslate) return send(body);
    body = JSON.parse(JSON.stringify(body)); // turn Dates etc. into plain JSON first
    const strings = [];
    collect(body, strings, null, null);
    if (!strings.length) return send(body);
    translateStrings(strings, lang)
      .then((tr) => send(replace(body, new Map(strings.map((s, i) => [s, tr[i]])), null, null)))
      .catch(() => send(body));
    return res;
  };
  next();
}
