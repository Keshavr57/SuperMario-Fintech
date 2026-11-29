// Journey 5 — Learn As You Go
import { Router } from 'express';
import { q } from '../db.js';
import { UID, getContext, inr, savePlan } from '../engine.js';

const r = Router();

export const TOPICS = [
  {
    slug: 'safety-buffer',
    title: 'What is a Safety Buffer?',
    short: 'Safety buffer',
    blurb: 'Money kept aside for delays and surprises.',
    trigger: 'You’re setting aside a safety buffer!',
    triggerText: 'Since your income can be uncertain, this is a great step. Want to quickly understand why it matters?',
    illustration: 'jar-shield',
    explain: 'It’s a small amount of money you keep aside for times when income is delayed or an unexpected expense comes up.',
    example: { who: 'Rohit', bubble: 'Rohit is a delivery partner. Some weeks he earns ₹6,000, other weeks only ₹3,000.', text: 'He keeps ₹500–1,000 as a safety buffer. So when his income is low, he can still manage food, travel and bills without borrowing money.' },
    quiz: { q: 'Which of these is a good use of a safety buffer?', options: ['Buying a new phone', 'Covering expenses when income is delayed', 'Going on a weekend trip', 'Paying for regular shopping'], answer: 1, why: 'A safety buffer helps you handle necessary expenses during uncertain times.' },
    benefits: [
      { icon: 'calendar', title: 'Less stress', text: 'You’re prepared even if income is delayed.' },
      { icon: 'shield', title: 'More control', text: 'You don’t have to borrow in a hurry.' },
      { icon: 'target', title: 'Closer to your goals', text: 'You can keep saving consistently.' },
    ],
  },
  {
    slug: 'emi',
    title: 'What is EMI?',
    short: 'EMI',
    blurb: 'Understand how monthly payments work.',
    trigger: 'You’re thinking of paying in parts!',
    triggerText: 'EMIs make big buys feel small, but they stay with you every month. Want to understand how they work?',
    illustration: 'calendar-coins',
    explain: 'EMI means Equated Monthly Instalment: you pay for something in equal parts every month, sometimes with extra interest on top.',
    example: { who: 'Rohit', bubble: 'Rohit wanted a ₹9,000 phone but had only ₹3,000.', text: 'He chose an EMI of ₹3,200 for 3 months. He got the phone now, but paid ₹600 extra and had less money each month for 3 months.' },
    quiz: { q: 'What should you check before taking an EMI?', options: ['Only the phone colour', 'If the monthly amount fits even in a low-income month', 'How many friends have one', 'Nothing, EMI is always free'], answer: 1, why: 'An EMI must fit even when your income is low, or it becomes stress.' },
    benefits: [
      { icon: 'calendar', title: 'Plan ahead', text: 'You know exactly what is due each month.' },
      { icon: 'shield', title: 'Avoid traps', text: 'You spot hidden interest and fees.' },
      { icon: 'target', title: 'Protect your goals', text: 'Fewer surprise payments eating your savings.' },
    ],
  },
  {
    slug: 'interest',
    title: 'What is Interest?',
    short: 'Interest',
    blurb: 'The cost of borrowing, the reward of saving.',
    trigger: 'Let’s talk about interest!',
    triggerText: 'Interest can work for you or against you. Want a 2-minute explanation?',
    illustration: 'plant-coins',
    explain: 'Interest is extra money: you pay it when you borrow, and you earn it when you save in a bank or deposit.',
    example: { who: 'Rohit', bubble: 'Rohit borrowed ₹2,000 from a lender at 5% a month.', text: 'After 3 months he owed ₹2,300. When he later saved ₹2,000 in a deposit, it slowly earned money for him instead.' },
    quiz: { q: 'When does interest help you?', options: ['When you borrow from a lender', 'When you save money in a bank deposit', 'When you pay late', 'Never'], answer: 1, why: 'Saving earns interest for you; borrowing costs you interest.' },
    benefits: [
      { icon: 'calendar', title: 'Borrow wisely', text: 'Compare the real cost before you borrow.' },
      { icon: 'shield', title: 'Avoid high-cost loans', text: 'Spot lenders that charge too much.' },
      { icon: 'target', title: 'Grow savings', text: 'Let your money earn a little extra.' },
    ],
  },
  {
    slug: 'needs-vs-wants',
    title: 'Needs vs Wants',
    short: 'Needs vs wants',
    blurb: 'Tell essentials apart from nice-to-haves.',
    trigger: 'Thinking of a purchase?',
    triggerText: 'Knowing if something is a need or a want makes money decisions easier. Want to learn the trick?',
    illustration: 'scale',
    explain: 'Needs are things you must have to live and work (food, rent, travel to work). Wants are nice to have but can wait.',
    example: { who: 'Rohit', bubble: 'Rohit’s bike broke and he also wanted new headphones.', text: 'He fixed the bike first because he needs it for deliveries. He bought the headphones a month later from his extra earnings.' },
    quiz: { q: 'Which one is a need for a delivery partner?', options: ['New headphones', 'Bike repair', 'Movie tickets', 'A second phone cover'], answer: 1, why: 'The bike is needed to earn money, so it comes first.' },
    benefits: [
      { icon: 'calendar', title: 'Clear choices', text: 'You know what to pay for first.' },
      { icon: 'shield', title: 'Less regret', text: 'Fewer purchases you wish you hadn’t made.' },
      { icon: 'target', title: 'More for goals', text: 'Money saved on wants goes to your goals.' },
    ],
  },
  {
    slug: 'overspend-after-income',
    title: 'Why do we overspend after income?',
    short: 'Spending after income',
    blurb: 'The “payday feeling” and how to handle it.',
    trigger: 'Money just came in!',
    triggerText: 'Most people spend more right after getting paid. Want to know why, and a simple fix?',
    illustration: 'scale',
    explain: 'When money arrives we feel rich for a few days, so small buys add up fast. Later in the month, money feels tight.',
    example: { who: 'Rohit', bubble: 'Rohit got ₹6,000 and spent ₹2,000 in two days on small things.', text: 'Now he follows a 2-day rule: for 2 days after income he only pays bills and essentials. His month feels calmer.' },
    quiz: { q: 'What is a good habit right after you get paid?', options: ['Buy everything you wanted', 'Pay bills and set aside essentials first', 'Lend it all to friends', 'Keep it all in your pocket'], answer: 1, why: 'Setting aside essentials first protects you from running short later.' },
    benefits: [
      { icon: 'calendar', title: 'Calmer month', text: 'Money lasts till the next income.' },
      { icon: 'shield', title: 'Bills covered', text: 'Important payments never get missed.' },
      { icon: 'target', title: 'Steady savings', text: 'Your goal gets money every time.' },
    ],
  },
  {
    slug: 'saving-consistency',
    title: 'How to stay consistent with savings?',
    short: 'Saving consistently',
    blurb: 'Small, regular amounts beat big, rare ones.',
    trigger: 'You’re saving for a goal!',
    triggerText: 'The secret to reaching goals is consistency, not big amounts. Want to see how?',
    illustration: 'plant-coins',
    explain: 'Saving a small, fixed amount every time you get money is easier and works better than saving big amounts once in a while.',
    example: { who: 'Rohit', bubble: 'Rohit saves ₹200 every time he gets paid, even in slow weeks.', text: 'In 6 months he saved ₹5,000 for a course. He kept the money in a separate wallet so he didn’t spend it by mistake.' },
    quiz: { q: 'Which habit helps you save consistently?', options: ['Save only when there is extra', 'Save a small fixed amount every income', 'Save everything once a year', 'Don’t track savings'], answer: 1, why: 'Small regular amounts build a habit and grow steadily.' },
    benefits: [
      { icon: 'calendar', title: 'Habit, not effort', text: 'Saving becomes automatic.' },
      { icon: 'shield', title: 'Steady progress', text: 'Your goal grows every week.' },
      { icon: 'target', title: 'Reach goals faster', text: 'No more stopping and restarting.' },
    ],
  },
];

async function progress() {
  const done = (await q('SELECT topic FROM learning WHERE user_id = $1', [UID])).map((x) => x.topic);
  const next = TOPICS.find((t) => !done.includes(t.slug)) || null;
  return { done, total: TOPICS.length, next: next && { slug: next.slug, title: next.title, blurb: next.blurb } };
}

r.get('/topics', async (_req, res) => {
  const p = await progress();
  res.json({ ...p, topics: TOPICS.map((t) => ({ slug: t.slug, title: t.title, blurb: t.blurb, done: p.done.includes(t.slug) })) });
});

r.get('/:slug', async (req, res) => {
  const t = TOPICS.find((x) => x.slug === req.params.slug);
  if (!t) return res.status(404).json({ error: 'Topic not found' });
  const ctx = await getContext();
  const { user, activeGoal } = ctx;
  const planLines = {
    'safety-buffer': `In your plan, you have ${inr(user.safety_buffer)} set aside as a safety buffer.`,
    emi: `You have ${ctx.bills.filter((b) => b.kind === 'emi').length} EMI payments in your plan right now.`,
    interest: 'Your loan repayment is in your plan, so interest won’t pile up.',
    'needs-vs-wants': 'Sahaay keeps your needs (essentials, bills) first in every plan.',
    'overspend-after-income': 'Your plan sets aside essentials first, every time money comes in.',
    'saving-consistency': activeGoal ? `Your plan saves for your ${activeGoal.name.toLowerCase()} every time you get paid.` : 'Set a goal and Sahaay will save a little every time you get paid.',
  };
  res.json({ ...t, inYourPlan: planLines[t.slug], progress: await progress() });
});

r.post('/:slug/complete', async (req, res) => {
  const t = TOPICS.find((x) => x.slug === req.params.slug);
  if (!t) return res.status(404).json({ error: 'Topic not found' });
  await q('INSERT INTO learning (user_id, topic) VALUES ($1,$2) ON CONFLICT DO NOTHING', [UID, t.slug]);
  if (req.body?.addToPlan) await savePlan('learn', { topic: t.slug });
  res.json(await progress());
});

export default r;
