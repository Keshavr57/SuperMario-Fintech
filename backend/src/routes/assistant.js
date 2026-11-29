// The Sahaay AI agent: chat or talk in English, Hindi or Marathi.
// Groq (gpt-oss-120b) answers from the user's real data and calls tools that actually do the work
// (add income, apply a money plan, log expenses, save to a goal, pay a bill, set reminders, ...).
// Every change returns an "undo" token so the user can reverse it with one tap.
import { Router } from 'express';
import { q, one } from '../db.js';
import {
  UID, getContext, monthRange, spendByCategory, sum, inr, postIncomeShare, allocate, applyAllocation, contribute,
  savePlan, addReminder, addDays, today, localISO, goalView, CATEGORY_LABEL,
} from '../engine.js';
import { groqChat, groqEnabled, LANGS } from '../groq.js';
import { parseAmountRules, normalise } from '../amounts.js';
import { check as checkAfford } from './afford.js';
import { calculate as calcDelay, applyDelay } from './delay.js';
import { TOPICS } from './learn.js';
import { savingsSummary, KINDS } from './savings.js';

const r = Router();
const ACTIONS = ['none', 'add_income', 'add_expense', 'save_goal', 'check_afford', 'income_delay', 'open'];
const SCREENS = ['savings', 'home', 'income', 'delay', 'afford', 'spending', 'learn', 'guidance', 'goals', 'track'];
const SCREEN_ROUTE = { savings: '/savings', home: '/', income: '/income', delay: '/delay', afford: '/afford', spending: '/spending/breakdown', learn: '/learn', guidance: '/guidance', goals: '/goals', track: '/track' };
const CATS = ['food', 'travel', 'bills', 'shopping', 'others'];

async function snapshot() {
  const ctx = await getContext();
  const [s, e] = monthRange(0);
  const month = await spendByCategory(s, e);
  const [ls, le] = monthRange(-1);
  const last = sum(await spendByCategory(ls, le));
  const share = await postIncomeShare(3);
  const learned = (await q('SELECT topic FROM learning WHERE user_id = $1', [UID])).map((x) => x.topic);
  const recent = (await q(`SELECT type, amount, category, note, to_char(occurred_at, 'DD Mon') AS day FROM transactions WHERE user_id = $1 ORDER BY occurred_at DESC LIMIT 6`, [UID])).map((x) => `${x.day} ${x.type === 'income' ? '+' : '-'}${x.amount} ${x.note || x.category}`);
  return {
    name: ctx.user.name,
    moneyAvailableNow: ctx.user.balance,
    safetyBuffer: ctx.user.safety_buffer,
    safetyBufferTarget: ctx.user.buffer_target,
    dailyEssentials: ctx.user.daily_essentials,
    limits: ctx.user.limits,
    bills: ctx.bills.map((b) => ({ name: b.name, amount: b.amount, dueInDays: b.in_days, kind: b.kind })),
    incomeSources: ctx.sources.map((x) => ({ name: x.name, amount: x.expected_amount, expectedInDays: x.in_days, delayed: Boolean(x.delayed_until) })),
    goals: ctx.goals.map((g) => ({ name: g.name, target: g.target, saved: g.saved, percent: g.pct, perWeek: g.perWeek, weeksBehind: g.weeksBehind, status: g.status })),
    spendingThisMonth: { total: sum(month), byCategory: month, lastMonthTotal: last },
    spendingRightAfterIncomePercent: share.totalShare,
    lessonsCompleted: learned,
    reminders: ctx.reminders.map((x) => ({ title: x.title, date: x.remind_at })),
    recentTransactions: recent,
    today: localISO(),
  };
}


const SYSTEM = (lang, data) => `You are Sahaay (सहाय), a warm and caring personal money coach inside a mobile app for ${data.name}${data.name === 'Divya' ? ' (in Devanagari: दिव्या)' : ''}, who has irregular income in India (her work: ${data.incomeSources.map((s) => s.name).join(', ') || 'small jobs'}).
You know her real money situation (below) and you DO things for her using tools – you are not just a chatbot.

LANGUAGE: Reply ONLY in ${LANGS[lang]}${lang === 'en' ? '' : ' written in Devanagari script (no English sentences)'}. She may speak English, Hindi, Marathi or Hinglish – understand all of them.
STYLE: speak to her by name sometimes, like a kind elder sister. 1–3 short sentences (max 55 words), simple everyday words, no markdown, no bullet lists, no emojis overload – it will be read aloud. Write money like ₹1,250.
NUMBERS: write amounts as ₹ then digits with Indian commas, e.g. ₹2,500 (never 2500₹). Only use numbers from her data or tool results – never make up totals.
PERSONAL: always connect advice to HER numbers – her balance, buffer, bills due, her ${data.goals.find((g) => g.status === 'active')?.name || 'goal'} goal, her spending habit (she spends ~${data.spendingRightAfterIncomePercent}% of money in the first 3 days after income). Never invent numbers; use tools to get fresh numbers after changes.

ACTING:
- When she says she received/earned money → call add_income. Then call apply_money_plan only if she agrees or asks you to plan/allocate it; otherwise tell her the suggested split from the tool result and ask "Shall I set this plan?".
- Spent money → add_expense. Wants to save/put money in goal → save_to_goal. Paid a bill → pay_bill.
- "Can I buy/afford X" → check_affordability, then give a clear yes/no/wait answer with the reason in her numbers.
- Income late/delayed → plan_income_delay (apply=true only if she asks you to update her plan).
- Savings, FD, bank, insurance, gold questions → get_savings; she tells you about an FD/policy/gold she has → add_saving.
- New goal → create_goal. "Remind me" → set_reminder. Questions about spending → get_spending_insights. Money concepts (EMI, interest, buffer, needs vs wants, saving) → get_lesson then explain simply with her numbers.
- If something is unclear (e.g. amount missing), ask one short question instead of guessing.
- After doing something, say exactly what you did and the new balance/progress.

HER DATA (fresh, today ${data.today}): ${JSON.stringify(data)}`.replace(/\n+/g, '\n');

const TOOLS = [
  fn('add_income', 'Record money she received. Returns new balance and a suggested allocation plan.', { amount: num('rupees received'), source: str('where it came from, e.g. Tailoring work, Stitching orders (optional)') }, ['amount']),
  fn('apply_money_plan', 'Apply the suggested allocation of her current money: sets aside safety buffer and goal savings, keeps bills and essentials. Use only when she agrees.', {}, []),
  fn('add_expense', 'Record money she spent.', { amount: num('rupees spent'), category: { type: 'string', enum: CATS }, note: str('short description, e.g. vegetables') }, ['amount', 'category']),
  fn('save_to_goal', 'Move money from her balance into a savings goal.', { amount: num('rupees to save'), goal_name: str('goal name, default the active goal') }, ['amount']),
  fn('pay_bill', 'Mark a bill/loan as paid and deduct it from her balance.', { bill_name: str('bill name, e.g. Electricity, Loan repayment') }, ['bill_name']),
  fn('check_affordability', 'Check if she can afford a purchase now, with impact on essentials, bills, buffer and goal, and options (buy now / wait / EMI).', { item: str('what she wants to buy'), price: num('price in rupees'), need: { type: 'string', enum: ['need', 'want'] } }, ['item', 'price']),
  fn('plan_income_delay', 'Work out the impact of a delayed income and suggestions; with apply=true also updates her plan (moves expected date, uses buffer if needed, reschedules loan).', { days: num('days of delay'), source_name: str('which income, optional'), apply: { type: 'boolean' } }, ['days']),
  fn('create_goal', 'Create a new savings goal and get the weekly saving plan.', { name: str('goal name'), target: num('cost in rupees'), months: num('months to reach it'), priority: { type: 'string', enum: ['essential', 'important', 'nice'] } }, ['name', 'target', 'months']),
  fn('set_reminder', 'Set a reminder for her.', { title: str('what to remind'), days_from_now: num('in how many days (0 = today)') }, ['title', 'days_from_now']),
  fn('get_spending_insights', 'Get this month spending by category, change vs last month and habits.', {}, []),
  fn('get_lesson', 'Get a simple lesson to explain a money concept.', { topic: { type: 'string', enum: TOPICS.map((t) => t.slug) } }, ['topic']),
  fn('get_savings', 'Get all her savings: bank, FD, RD, insurance, gold, post office, SIP, cash, SHG, plus buffer and goals.', {}, []),
  fn('add_saving', 'Record a saving she has outside the app (FD, bank, insurance policy, gold, RD, SIP, cash, SHG).', { kind: { type: 'string', enum: Object.keys(KINDS) }, name: str('e.g. SBI FD, LIC policy'), amount: num('current value in rupees'), rate: num('interest % per year, optional'), monthly: num('monthly deposit or premium, optional'), cover: num('insurance cover, optional') }, ['kind', 'amount']),
  fn('open_screen', 'Suggest a screen of the app for her to open (shown as a button).', { screen: { type: 'string', enum: SCREENS } }, ['screen']),
];
function fn(name, description, properties, required) {
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } };
}
function num(d) { return { type: 'number', description: d }; }
function str(d) { return { type: 'string', description: d }; }

const pick = (list, name, key = 'name') => {
  if (!list.length) return null;
  if (!name) return list[0];
  const n = String(name).toLowerCase();
  return list.find((x) => x[key].toLowerCase() === n) || list.find((x) => x[key].toLowerCase().includes(n) || n.includes(x[key].toLowerCase())) || list[0];
};

// Runs one tool. Returns { result } for the model and optional { ui } buttons for the app.
async function runTool(name, args) {
  const ctx = await getContext();
  switch (name) {
    case 'add_income': {
      const amount = Math.round(Number(args.amount));
      if (!(amount > 0)) return { result: { error: 'amount missing' } };
      const source = args.source ? pick(ctx.sources, args.source) : ctx.sources.find((s) => s.expected_amount === amount) || null;
      let prevSource = null;
      if (source) {
        prevSource = { id: source.id, next_expected: source.next_expected, delayed_until: source.delayed_until };
        await q(`UPDATE income_sources SET next_expected = GREATEST(next_expected, CURRENT_DATE) + every_days, delayed_until = NULL WHERE id = $1`, [source.id]);
      }
      const tx = await one(`INSERT INTO transactions (user_id, type, amount, category, note) VALUES ($1,'income',$2,'income',$3) RETURNING id`, [UID, amount, source?.name || 'Income']);
      await q('UPDATE users SET balance = balance + $2 WHERE id = $1', [UID, amount]);
      const after = await getContext();
      const { items, days } = allocate({ available: after.user.balance, ctx: after });
      const bill = after.bills.find((b) => b.kind === 'bill');
      const loan = after.bills.find((b) => b.kind === 'loan' || b.kind === 'emi');
      const draft = {
        added: amount, previous: ctx.user.balance, total: after.user.balance,
        bill: bill && { name: bill.name, amount: bill.amount, in_days: bill.in_days },
        essentials: { amount: items.find((i) => i.key === 'essentials')?.amount || 0, days },
        loan: loan && { amount: loan.amount, due: loan.due_date },
        goal: after.activeGoal && { name: after.activeGoal.name, icon: after.activeGoal.icon },
      };
      return {
        result: { done: true, amount, newBalance: after.user.balance, suggestedPlan: items.map((i) => ({ part: i.label, amount: i.amount })) },
        ui: [
          { kind: 'view', label: 'See money plan', to: '/income/confirm', draft: { key: 'income', value: draft } },
          { kind: 'undo', undo: { type: 'income', txId: tx.id, amount, prevSource } },
        ],
      };
    }
    case 'apply_money_plan': {
      const { items } = allocate({ available: ctx.user.balance, ctx });
      await applyAllocation(items, ctx.activeGoal?.id);
      const { next_buffer, next_goal, ...limits } = ctx.user.limits || {};
      await q('UPDATE users SET limits = $2 WHERE id = $1', [UID, limits]);
      await savePlan('income', { items, available: ctx.user.balance, via: 'assistant' });
      const bill = ctx.bills.find((b) => b.kind === 'bill');
      if (bill) await addReminder(`Pay ${bill.name.toLowerCase()} bill (${inr(bill.amount)})`, addDays(today(), Math.max(0, bill.in_days)));
      const after = await getContext();
      return { result: { done: true, plan: items.map((i) => ({ part: i.label, amount: i.amount })), balanceToSpend: after.user.balance, safetyBuffer: after.user.safety_buffer, goal: after.activeGoal && { name: after.activeGoal.name, saved: after.activeGoal.saved, percent: after.activeGoal.pct } }, ui: [{ kind: 'view', label: 'Open home', to: '/' }] };
    }
    case 'add_expense': {
      const amount = Math.round(Number(args.amount));
      if (!(amount > 0)) return { result: { error: 'amount missing' } };
      const category = CATS.includes(args.category) ? args.category : 'others';
      const tx = await one(`INSERT INTO transactions (user_id, type, amount, category, note) VALUES ($1,'expense',$2,$3,$4) RETURNING id`, [UID, amount, category, args.note || CATEGORY_LABEL[category]]);
      await q('UPDATE users SET balance = balance - $2 WHERE id = $1', [UID, amount]);
      const [s, e] = monthRange(0);
      const month = await spendByCategory(s, e);
      const limit = ctx.user.limits?.shopping_month;
      return {
        result: { done: true, amount, category, newBalance: ctx.user.balance - amount, spentThisMonthInCategory: month[category], monthTotal: sum(month), shoppingLimit: limit ?? null },
        ui: [{ kind: 'view', label: 'See spending', to: '/track' }, { kind: 'undo', undo: { type: 'expense', txId: tx.id, amount } }],
      };
    }
    case 'save_to_goal': {
      const amount = Math.round(Number(args.amount));
      const goal = pick(ctx.goals.filter((g) => g.status === 'active'), args.goal_name);
      if (!goal) return { result: { error: 'no active goal – offer to create one' } };
      if (!(amount > 0)) return { result: { error: 'amount missing' } };
      if (amount > ctx.user.balance) return { result: { error: `only ${ctx.user.balance} available` } };
      const g = await contribute(goal.id, amount);
      const c = await one('SELECT id FROM goal_contributions WHERE goal_id = $1 ORDER BY id DESC LIMIT 1', [goal.id]);
      return {
        result: { done: true, goal: g.name, saved: g.saved, target: g.target, percent: g.pct, achieved: g.status === 'achieved', newBalance: ctx.user.balance - amount },
        ui: [{ kind: 'view', label: 'See goal', to: g.status === 'achieved' ? `/goals/${g.id}/achieved` : `/goals/${g.id}` }, { kind: 'undo', undo: { type: 'goal_save', contribId: c.id, goalId: g.id, amount } }],
      };
    }
    case 'pay_bill': {
      const bill = pick(ctx.bills, args.bill_name);
      if (!bill) return { result: { error: 'no unpaid bills' } };
      await q('UPDATE bills SET paid = true WHERE id = $1', [bill.id]);
      const tx = await one(`INSERT INTO transactions (user_id, type, amount, category, note) VALUES ($1,'expense',$2,'bills',$3) RETURNING id`, [UID, bill.amount, bill.name]);
      await q('UPDATE users SET balance = balance - $2 WHERE id = $1', [UID, bill.amount]);
      return { result: { done: true, bill: bill.name, amount: bill.amount, newBalance: ctx.user.balance - bill.amount }, ui: [{ kind: 'undo', undo: { type: 'bill', billId: bill.id, txId: tx.id, amount: bill.amount } }] };
    }
    case 'check_affordability': {
      const body = { item: String(args.item || 'item'), price: Math.round(Number(args.price)), payment: 'full', need: args.need === 'need' ? 'need' : 'want' };
      if (!(body.price > 0)) return { result: { error: 'price missing' } };
      const res = await checkAfford(body);
      return {
        result: { verdict: res.verdict, severity: res.severity, moneyNow: res.picture.available, afterBuying: res.impact.buyNow.remaining, rows: res.impact.buyNow.rows.map((x) => ({ part: x.label, amount: x.amount, status: x.status, note: x.sub })), options: res.options.map((o) => ({ key: o.key, title: o.title, text: o.text })), recommended: res.recommended },
        ui: [{ kind: 'view', label: 'See full check', to: '/afford/picture', draft: { key: 'affordResult', value: res }, draft2: { key: 'afford', value: { ...body, price: String(body.price) } } }],
      };
    }
    case 'plan_income_delay': {
      const source = pick(ctx.sources, args.source_name);
      const body = { sourceId: source?.id, days: Math.round(Number(args.days) || 7), partial: false };
      if (args.apply) {
        const out = await applyDelay(body);
        return { result: { applied: true, days: out.days, newExpectedDate: out.newDate, shortfallBefore: out.plan.shortfallWithout, shortfallAfter: out.plan.shortfallWith, steps: out.steps.map((x) => x.text) }, ui: [{ kind: 'view', label: 'Open home', to: '/' }] };
      }
      const plan = await calcDelay(body);
      return {
        result: { applied: false, source: plan.source.name, days: plan.days, moneyNow: plan.available, shortfallWithoutChanges: plan.shortfallWithout, shortfallWithPlan: plan.shortfallWith, revisedAllocation: plan.allocation.map((a) => ({ part: a.label, amount: a.amount })), suggestions: plan.options.map((o) => o.title + ': ' + o.text) },
        ui: [{ kind: 'view', label: 'See delay plan', to: '/delay/impact', draft: { key: 'delayResult', value: plan }, draft2: { key: 'delay', value: body } }],
      };
    }
    case 'create_goal': {
      const target = Math.round(Number(args.target)); const months = Math.max(1, Math.min(36, Math.round(Number(args.months) || 3)));
      if (!args.name || !(target > 0)) return { result: { error: 'name and amount needed' } };
      const g = goalView(await one(
        `INSERT INTO goals (user_id, name, icon, target, priority, start_date, deadline) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [UID, String(args.name).slice(0, 60), /sew|silai|सिलाई|शिलाई/i.test(args.name) ? 'sewing' : 'other', target, ['essential', 'important', 'nice'].includes(args.priority) ? args.priority : 'important', localISO(today()), localISO(addDays(today(), months * 28))],
      ));
      return { result: { done: true, goal: g.name, target, months, savePerWeek: g.perWeek, savePerIncome: g.perIncome }, ui: [{ kind: 'view', label: 'See goal', to: `/goals/${g.id}` }, { kind: 'undo', undo: { type: 'goal_create', goalId: g.id } }] };
    }
    case 'set_reminder': {
      const days = Math.max(0, Math.min(365, Math.round(Number(args.days_from_now) || 0)));
      const rem = await addReminder(String(args.title || 'Reminder').slice(0, 120), addDays(today(), days));
      return { result: { done: true, title: rem.title, date: rem.remind_at }, ui: [{ kind: 'undo', undo: { type: 'reminder', id: rem.id } }] };
    }
    case 'get_spending_insights': {
      const [s0, e0] = monthRange(0); const [s1, e1] = monthRange(-1); const [s3] = monthRange(-3);
      const now = await spendByCategory(s0, e0); const last = await spendByCategory(s1, e1); const prev3 = await spendByCategory(s3, s0);
      const share = await postIncomeShare(3);
      return {
        result: { thisMonth: now, thisMonthTotal: sum(now), lastMonthTotal: sum(last), threeMonthAverage: Object.fromEntries(Object.entries(prev3).map(([k, v]) => [k, Math.round(v / 3)])), percentSpentInFirst3DaysAfterIncome: share.totalShare, limits: ctx.user.limits },
        ui: [{ kind: 'view', label: 'See spending', to: '/spending/breakdown' }],
      };
    }
    case 'get_lesson': {
      const t = TOPICS.find((x) => x.slug === args.topic) || TOPICS[0];
      return { result: { title: t.title, explain: t.explain, example: t.example.text, benefits: t.benefits.map((b) => b.text) }, ui: [{ kind: 'view', label: 'Learn in 2 minutes', to: `/learn/${t.slug}` }] };
    }
    case 'get_savings': {
      const sv = await savingsSummary();
      return { result: { total: sv.total, items: sv.items.map((x) => ({ type: x.kindLabel, name: x.name, amount: x.amount, rate: x.rate, monthly: x.monthly, cover: x.cover, maturesInDays: x.maturesInDays })), inApp: sv.inSahaay, insuranceCover: sv.insuranceCover }, ui: [{ kind: 'view', label: 'See savings', to: '/savings' }] };
    }
    case 'add_saving': {
      const kind = Object.keys(KINDS).includes(args.kind) ? args.kind : 'cash';
      const row = await one('INSERT INTO savings (user_id, kind, name, amount, rate, monthly, cover) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [UID, kind, String(args.name || KINDS[kind]).slice(0, 80), Math.max(0, Number(args.amount) || 0), args.rate ?? null, args.monthly ?? null, args.cover ?? null]);
      return { result: { done: true, kind: KINDS[kind], amount: args.amount }, ui: [{ kind: 'view', label: 'See savings', to: '/savings' }, { kind: 'undo', undo: { type: 'saving', id: row.id } }] };
    }
    case 'open_screen':
      return { result: { shown: true }, ui: [{ kind: 'view', label: 'Open', to: SCREEN_ROUTE[args.screen] || '/' }] };
    default:
      return { result: { error: `unknown tool ${name}` } };
  }
}

const UI_LABELS = {
  hi: { 'See savings': 'बचत देखें', 'See money plan': 'मनी प्लान देखें', 'Open home': 'होम खोलें', 'See spending': 'खर्च देखें', 'See goal': 'लक्ष्य देखें', 'See full check': 'पूरी जाँच देखें', 'See delay plan': 'देरी का प्लान देखें', 'Learn in 2 minutes': '2 मिनट में सीखें', Open: 'खोलें' },
  mr: { 'See savings': 'बचत पहा', 'See money plan': 'पैशांचा प्लॅन पहा', 'Open home': 'होम उघडा', 'See spending': 'खर्च पहा', 'See goal': 'ध्येय पहा', 'See full check': 'पूर्ण तपासणी पहा', 'See delay plan': 'उशिराचा प्लॅन पहा', 'Learn in 2 minutes': '2 मिनिटांत शिका', Open: 'उघडा' },
};

// ---------- rule-based fallback (no Groq key) ----------
const T = {
  en: {
    income: (a) => `Great! You received ${inr(a)}. Shall I add it and make a plan?`,
    expense: (a, c) => `Got it, ${inr(a)} spent on ${c}. Shall I add it?`,
    save: (a) => `Nice! Shall I put ${inr(a)} into your goal?`,
    afford: (i, p) => `Let me check if the ${i} for ${inr(p)} fits your plan.`,
    delay: (d) => `No worries. Let’s update your plan for a ${d}-day delay.`,
    balance: (d) => `You have ${inr(d.moneyAvailableNow)} available now and ${inr(d.safetyBuffer)} in your safety buffer.`,
    spent: (d) => `This month you spent ${inr(d.spendingThisMonth.total)}. Last month it was ${inr(d.spendingThisMonth.lastMonthTotal)}.`,
    goal: (g) => g ? `Your ${g.name.toLowerCase()} goal is ${g.percent}% done: ${inr(g.saved)} of ${inr(g.target)}.` : 'You don’t have a goal yet. Want to set one?',
    help: 'You can tell me when you get money, what you spent, or ask “Can I afford a phone for ₹8,000?”. I’m here to help!',
  },
  hi: {
    income: (a) => `बहुत बढ़िया! आपको ${inr(a)} मिले। क्या मैं इसे जोड़कर प्लान बना दूँ?`,
    expense: (a, c) => `ठीक है, ${inr(a)} ${c} पर खर्च हुए। क्या मैं इसे जोड़ दूँ?`,
    save: (a) => `बढ़िया! क्या मैं ${inr(a)} आपके लक्ष्य में डाल दूँ?`,
    afford: (i, p) => `चलिए देखते हैं कि ${inr(p)} का ${i} आपके प्लान में आता है या नहीं।`,
    delay: (d) => `चिंता मत कीजिए। ${d} दिन की देरी के लिए आपका प्लान बदलते हैं।`,
    balance: (d) => `अभी आपके पास ${inr(d.moneyAvailableNow)} हैं और सेफ्टी बफ़र में ${inr(d.safetyBuffer)} हैं।`,
    spent: (d) => `इस महीने आपने ${inr(d.spendingThisMonth.total)} खर्च किए। पिछले महीने ${inr(d.spendingThisMonth.lastMonthTotal)} थे।`,
    goal: (g) => g ? `आपका लक्ष्य ${g.percent}% पूरा है: ${inr(g.target)} में से ${inr(g.saved)}।` : 'अभी कोई लक्ष्य नहीं है। क्या एक बनाएँ?',
    help: 'आप मुझे बता सकते हैं कि पैसे कब मिले, क्या खर्च किया, या पूछें "क्या मैं ₹8,000 का फ़ोन ले सकती हूँ?"',
  },
  mr: {
    income: (a) => `छान! तुम्हाला ${inr(a)} मिळाले. मी ते जोडून प्लॅन बनवू का?`,
    expense: (a, c) => `ठीक आहे, ${inr(a)} ${c} खर्च झाले. मी ते जोडू का?`,
    save: (a) => `छान! मी ${inr(a)} तुमच्या ध्येयात टाकू का?`,
    afford: (i, p) => `${inr(p)} चे ${i} तुमच्या प्लॅनमध्ये बसते का ते पाहूया.`,
    delay: (d) => `काळजी करू नका. ${d} दिवसांच्या उशिरासाठी तुमचा प्लॅन बदलूया.`,
    balance: (d) => `आत्ता तुमच्याकडे ${inr(d.moneyAvailableNow)} आहेत आणि सेफ्टी बफरमध्ये ${inr(d.safetyBuffer)} आहेत.`,
    spent: (d) => `या महिन्यात तुम्ही ${inr(d.spendingThisMonth.total)} खर्च केले. मागच्या महिन्यात ${inr(d.spendingThisMonth.lastMonthTotal)} होते.`,
    goal: (g) => g ? `तुमचे ध्येय ${g.percent}% पूर्ण आहे: ${inr(g.target)} पैकी ${inr(g.saved)}.` : 'अजून कोणतेही ध्येय नाही. एक बनवूया का?',
    help: 'पैसे कधी मिळाले, काय खर्च केले ते मला सांगा, किंवा विचारा "मी ₹8,000 चा फोन घेऊ शकते का?"',
  },
};

const ITEMS = [
  [/head ?phone|earphone|हेडफ़ोन|हेडफोन/, { en: 'headphones', hi: 'हेडफ़ोन', mr: 'हेडफोन' }],
  [/phone|mobile|फ़ोन|फोन|मोबाइल/, { en: 'phone', hi: 'फ़ोन', mr: 'फोन' }],
  [/sewing|silai|सिलाई|शिलाई/, { en: 'sewing machine', hi: 'सिलाई मशीन', mr: 'शिलाई मशीन' }],
  [/shoe|chappal|जूते|चप्पल|बूट/, { en: 'shoes', hi: 'जूते', mr: 'बूट' }],
  [/cloth|dress|saree|kapde|कपड़े|कपडे|साड़ी|साडी/, { en: 'clothes', hi: 'कपड़े', mr: 'कपडे' }],
  [/cycle|bicycle|साइकिल|सायकल/, { en: 'cycle', hi: 'साइकिल', mr: 'सायकल' }],
  [/tv|television|टीवी/, { en: 'TV', hi: 'टीवी', mr: 'टीव्ही' }],
  [/fridge|फ्रिज/, { en: 'fridge', hi: 'फ्रिज', mr: 'फ्रिज' }],
];
function guessItem(t, lang) {
  const hit = ITEMS.find(([re]) => re.test(t));
  return hit ? hit[1][lang] || hit[1].en : { en: 'this item', hi: 'यह सामान', mr: 'ही वस्तू' }[lang] || 'this item';
}

function rules(message, data, lang) {
  const t = normalise(message);
  const L = T[lang] || T.en;
  const amount = parseAmountRules(message);
  const has = (re) => re.test(t);
  if (has(/receiv|got|earn|mile|mila|मिल|मिळा|आए|aaye|aaya|जमा/) && amount) return { reply: L.income(amount), action: { type: 'add_income', amount } };
  if (has(/afford|buy|kharid|khareed|खरीद|घेऊ|घ्याय|विकत|ले सकती|ले सकता/) && amount) {
    const item = guessItem(t, lang);
    return { reply: L.afford(item, amount), action: { type: 'check_afford', item, price: amount } };
  }
  if (has(/spent|spend|kharch|खर्च/) && amount) {
    const category = has(/food|grocer|sabzi|सब्ज|खाना|जेवण|किराणा/) ? 'food' : has(/auto|bus|travel|rickshaw|रिक्शा|प्रवास|किराया/) ? 'travel' : has(/bill|light|बिजली|वीज|recharge/) ? 'bills' : has(/shop|cloth|कपड|खरेदी/) ? 'shopping' : 'others';
    const catName = { en: category, hi: { food: 'खाने', travel: 'आने-जाने', bills: 'बिल', shopping: 'शॉपिंग', others: 'दूसरी चीज़ों' }[category], mr: { food: 'जेवणावर', travel: 'प्रवासावर', bills: 'बिलावर', shopping: 'खरेदीवर', others: 'इतर गोष्टींवर' }[category] }[lang] || category;
    return { reply: L.expense(amount, catName), action: { type: 'add_expense', amount, category, note: message.slice(0, 40) } };
  }
  if (has(/delay|late|der |देर|उशीर|नहीं आया|नाही आले/)) {
    const days = amount && amount < 60 ? amount : 7;
    return { reply: L.delay(days), action: { type: 'income_delay', days } };
  }
  if (has(/save|bacha|बचा|बचत|goal me|ध्येय|लक्ष्य/) && amount) return { reply: L.save(amount), action: { type: 'save_goal', amount } };
  if (has(/goal|lakshya|लक्ष्य|ध्येय|machine|मशीन/)) return { reply: L.goal(data.goals.find((g) => g.status === 'active')), action: { type: 'open', screen: 'goals' } };
  if (has(/spent|spending|kharch|खर्च/)) return { reply: L.spent(data), action: { type: 'open', screen: 'spending' } };
  if (has(/balance|how much|kitna|kitne|कितना|कितने|किती|पैसे|paise|money/)) return { reply: L.balance(data), action: { type: 'none' } };
  return { reply: L.help, action: { type: 'none' } };
}

function clean(action) {
  const a = action && typeof action === 'object' ? action : {};
  const type = ACTIONS.includes(a.type) ? a.type : 'none';
  const out = { type };
  if (['add_income', 'add_expense', 'save_goal'].includes(type)) {
    out.amount = Math.round(Number(a.amount));
    if (!(out.amount > 0)) return { type: 'none' };
  }
  if (type === 'add_expense') { out.category = CATS.includes(a.category) ? a.category : 'others'; out.note = String(a.note || '').slice(0, 60); }
  if (type === 'check_afford') { out.item = String(a.item || 'Item').slice(0, 40); out.price = Math.round(Number(a.price)); if (!(out.price > 0)) return { type: 'none' }; }
  if (type === 'income_delay') out.days = Math.max(1, Math.min(30, Math.round(Number(a.days) || 7)));
  if (type === 'open') { out.screen = SCREENS.includes(a.screen) ? a.screen : 'home'; }
  return out;
}

r.post('/', async (req, res) => {
  res.locals.noTranslate = true; // the reply is already written in the chosen language
  const message = String(req.body.message || '').trim().slice(0, 600);
  const lang = LANGS[req.body.lang] ? req.body.lang : 'en';
  if (!message) return res.status(400).json({ error: 'Say something to Sahaay' });
  const history = Array.isArray(req.body.history) ? req.body.history.slice(-12) : [];

  if (!groqEnabled()) {
    const data = await snapshot();
    const fb = rules(message, data, lang);
    return res.json({ reply: fb.reply, action: fb.action, ui: [], via: 'rules' });
  }

  const data = await snapshot();
  const messages = [
    { role: 'system', content: SYSTEM(lang, data) },
    ...history.map((h) => ({ role: h.role === 'user' ? 'user' : 'assistant', content: String(h.text || '').slice(0, 600) })),
    { role: 'user', content: message },
  ];
  const ui = []; const done = [];
  try {
    for (let step = 0; step < 5; step++) {
      const msg = await groqChat(messages, { tools: TOOLS, maxTokens: 700, temperature: 0.4 });
      if (!msg.tool_calls?.length) {
        const reply = String(msg.content || '').trim();
        const labels = UI_LABELS[lang] || {};
        const seen = new Set();
        const buttons = ui.filter((b) => { const k = b.kind + (b.to || ''); if (seen.has(k)) return false; seen.add(k); return true; })
          .map((b) => ({ ...b, label: b.label ? labels[b.label] || b.label : undefined }));
        return res.json({ reply: reply || (lang === 'hi' ? 'हो गया!' : lang === 'mr' ? 'झाले!' : 'Done!'), ui: buttons, done, via: 'groq' });
      }
      messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
      for (const call of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(call.function.arguments || '{}'); } catch { /* keep {} */ }
        let out;
        try { out = await runTool(call.function.name, args); } catch (e) { console.error('[assistant tool]', call.function.name, e); out = { result: { error: 'failed: ' + e.message } }; }
        if (out.ui) ui.push(...out.ui);
        if (out.result?.done || out.result?.applied) done.push(call.function.name);
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(out.result) });
      }
    }
    res.json({ reply: lang === 'hi' ? 'हो गया!' : lang === 'mr' ? 'झाले!' : 'Done!', ui, done, via: 'groq' });
  } catch (e) {
    console.warn('[assistant] falling back to rules:', e.message);
    const fb = rules(message, data, lang);
    res.json({ reply: fb.reply, action: fb.action, ui, done, via: 'rules' });
  }
});

// one-tap undo for anything the assistant changed
r.post('/undo', async (req, res) => {
  const u = req.body.undo || {};
  if (u.type === 'income') {
    await q('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [u.txId, UID]);
    await q('UPDATE users SET balance = balance - $2 WHERE id = $1', [UID, u.amount]);
    if (u.prevSource) await q('UPDATE income_sources SET next_expected = $2, delayed_until = $3 WHERE id = $1', [u.prevSource.id, u.prevSource.next_expected, u.prevSource.delayed_until]);
  } else if (u.type === 'expense') {
    await q('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [u.txId, UID]);
    await q('UPDATE users SET balance = balance + $2 WHERE id = $1', [UID, u.amount]);
  } else if (u.type === 'goal_save') {
    await q('DELETE FROM goal_contributions WHERE id = $1', [u.contribId]);
    await q(`UPDATE goals SET saved = saved - $2, status = CASE WHEN saved - $2 < target THEN 'active' ELSE status END, achieved_at = CASE WHEN saved - $2 < target THEN NULL ELSE achieved_at END WHERE id = $1 AND user_id = $3`, [u.goalId, u.amount, UID]);
    await q('UPDATE users SET balance = balance + $2 WHERE id = $1', [UID, u.amount]);
  } else if (u.type === 'bill') {
    await q('UPDATE bills SET paid = false WHERE id = $1 AND user_id = $2', [u.billId, UID]);
    await q('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [u.txId, UID]);
    await q('UPDATE users SET balance = balance + $2 WHERE id = $1', [UID, u.amount]);
  } else if (u.type === 'goal_create') {
    await q('DELETE FROM goals WHERE id = $1 AND user_id = $2', [u.goalId, UID]);
  } else if (u.type === 'saving') {
    await q('DELETE FROM savings WHERE id = $1 AND user_id = $2', [u.id, UID]);
  } else if (u.type === 'reminder') {
    await q('DELETE FROM reminders WHERE id = $1 AND user_id = $2', [u.id, UID]);
  } else return res.status(400).json({ error: 'Nothing to undo' });
  res.json({ ok: true });
});

export default r;
