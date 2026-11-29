# SuperMario-Fintech · Sahaay

**Sahaay** is a mobile-first money helper for people with irregular income (tailors, delivery partners, small sellers). It helps them plan money when it arrives, handle delayed income, check purchases, understand spending, learn money basics in 2 minutes, and save towards goals.

- On a **phone**, the app fills the whole screen.
- On a **laptop or tablet**, the app is shown inside a phone frame in the middle of the page.

## AI first: talk to Sahaay

- **AI orb:** tap the glowing circle (centre of the bottom bar, or "Ask Sahaay AI" on Home). The orb reacts to your **real microphone volume**: it swells and its rings burst outward as you speak. It swirls while thinking and pulses while it talks back (text-to-speech).
- **Talk naturally** in English, Hindi or Marathi: "मला तीन हजार मिळाले", "Can I afford a phone for ₹8,000?", "I spent 200 on groceries", "मेरी कमाई 7 दिन देर से आएगी", "Save ₹300 for my goal". Sahaay answers from your real numbers and offers a one-tap action (add income → money plan, add expense, save to goal, check affordability, update plan for a delay). Money only moves after you tap the button.
- **Language switch** (English / हिंदी / मराठी) at the top centre of every screen changes the app instantly:
  - Built-in UI text uses hand-written Hindi and Marathi translations (`frontend/src/i18n.js`).
  - Server text (tips, plans, lessons, explanations) is translated live by Groq. Without a Groq key it stays in English.
  - Voice recognition and the spoken replies use the same language. Marathi speech uses a Hindi voice if the device has no Marathi voice.
- **Without a Groq key**, the assistant still works using built-in rules in all 3 languages, but with simpler answers.

## My Savings

One page for everything she has put aside: bank account, FD, RD, insurance (with cover amount), gold, post office, mutual fund / SIP, cash at home, and self-help group / chit. It also includes the safety buffer and goal money saved inside Sahaay. It shows the total, what is easy to use, insurance cover, the next maturity date, and an AI tip. Savings can be added or edited by hand, or just told to the AI ("I have an LIC policy, ₹500 a month premium").

## First-time tutorial

On first open: choose a language (English / हिंदी / मराठी), then 6 short steps. A **Skip all** button is on every step. You can replay it from Profile → Show tutorial again.

## The 7 journeys

| # | Journey | What happens |
|---|---------|--------------|
| 1 | **When Income Arrives** | Say the amount (Hindi or English voice) or type it → see your current picture → get a personalised allocation (bills, essentials, loan, safety buffer, goal, flexible) → see why → plan set with reminders. |
| 2 | **What If Income Is Delayed?** | Pick the delayed income and how many days → recalculating screen → shortfall with and without changes → choose actions (cut flexible spending, move a loan payment, use buffer, small income) → plan updated. |
| 3 | **Can I Afford This?** | Enter item, price, payment type, need/want → current picture → impact if you buy now vs wait → options (buy now, wait, EMI) → decision saved (expense, reminder or EMI bills). |
| 4 | **Understand My Spending** | Month total with change vs last month, donut by category → detected patterns → what it means → personalised plan (shopping limit, 24-hour rule, auto-save) → track the change over months. |
| 5 | **Learn As You Go** | 6 short lessons (safety buffer, EMI, interest, needs vs wants, overspending after income, saving consistently): explanation → real-life example → quiz → how it helps you → progress. |
| 6 | **Personalised Guidance** | What Sahaay noticed (spending after income, low buffer, goal behind) → why it matters → plan (2-day rule, build buffer, goal top-up) → next income allocation → track the impact. |
| 7 | **Track Progress & Goals** | Create a goal (amount, months, priority) → savings plan (per week / per income) → progress gauge and milestones → stay on track and Save Now → goal achieved summary. |

There's also a **Home** dashboard, a **Track** tab (recent activity, add expense), a **Learn** tab, a **Goals** tab, reminders (bell icon) and a **Profile** screen with "Reset demo data".

## Tech stack

- **Frontend:** React 19 + Vite, React Router, lucide-react icons, plain CSS (Nunito font)
- **Backend:** Node.js + Express 5
- **Database:** PostgreSQL on [Neon](https://neon.tech)
- **AI:** [Groq](https://console.groq.com) (`llama-3.3-70b-versatile`). It understands spoken income in Hindi/Hinglish/English and writes the friendly explanations and tips.

Every number in the app is calculated by the backend from the database. Groq only writes the sentences around those numbers. If no Groq key is set, or a Groq call fails, the app uses built-in text and keeps working.

## Project structure

```
SuperMario-Fintech/
├── backend/
│   ├── .env.example          # copy to .env and fill in
│   └── src/
│       ├── server.js         # Express app, mounts all routes
│       ├── db.js             # Postgres pool (Neon)
│       ├── schema.sql        # tables
│       ├── seed.js           # demo user "Divya" + sample data
│       ├── groq.js           # Groq client with safe fallback
│       ├── engine.js         # money maths: allocation, goals, spending stats
│       └── routes/           # one file per journey
│           ├── core.js       # state, expenses, reminders, reset
│           ├── income.js     # Journey 1
│           ├── delay.js      # Journey 2
│           ├── afford.js     # Journey 3
│           ├── spending.js   # Journey 4
│           ├── learn.js      # Journey 5 (lesson content lives here)
│           ├── guidance.js   # Journey 6
│           └── goals.js      # Journey 7
└── frontend/
    ├── index.html
    ├── vite.config.js        # proxies /api to the backend
    └── src/
        ├── App.jsx           # phone frame + all routes
        ├── ui.jsx            # shared components (headers, icons, buttons, charts)
        ├── store.jsx         # app state + per-journey drafts
        ├── styles.css        # theme
        ├── assets/illustrations/  # artwork
        └── screens/          # one file per journey + Home, Track, Profile
```

## Getting started

You need **Node.js 18+**.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # then edit .env
npm start                 # http://localhost:5050
```

`backend/.env`:

| Variable | What it is |
|----------|------------|
| `PORT` | API port (default `5050`. Port 5000 is used by AirPlay on macOS.) |
| `DATABASE_URL` | Your Neon Postgres connection string |
| `GROQ_API_KEY` | Your Groq key (starts with `gsk_`). Optional, but needed for AI text and voice understanding. |
| `GROQ_MODEL` | Main AI model, default `openai/gpt-oss-120b`. `GROQ_FAST_MODEL` (default `openai/gpt-oss-20b`) is used for live translation. If one model is rate-limited, the app switches to another automatically. |
| `CORS_ORIGIN` | Frontend URL(s), comma-separated |

On first start the server creates the tables and the demo user **Divya** automatically. To wipe and re-create the demo data at any time:

```bash
npm run seed
```

(or tap the profile icon in the app → **Reset demo data**).

### 2. Frontend

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```

Open http://localhost:5173 on your laptop to see the app in a phone frame.

**To open it on your phone:** connect the phone to the same Wi-Fi and open the `Network:` address Vite prints (for example `http://192.168.1.20:5173`).

> Voice input uses the browser's speech recognition. It works in Chrome (desktop and Android) and Safari on iOS. Browsers only allow the microphone on `localhost` or `https`, so on a phone over Wi-Fi use **Enter amount manually** or the example sentences, or serve the site over https.

### Production build

```bash
cd frontend
npm run build             # outputs frontend/dist
```

If the API is on a different domain, build with `VITE_API_URL=https://your-api.example.com npm run build` and add that frontend URL to `CORS_ORIGIN` on the backend.

## API overview

All routes are under `/api`.

| Method & path | Purpose |
|---------------|---------|
| `GET /state` | User, balance, buffer, bills, goals, income sources, reminders, learning progress |
| `POST /income/parse` · `POST /income/add` · `GET /income/plan` · `POST /income/apply` | Journey 1 |
| `POST /delay/calc` · `POST /delay/apply` · `POST /delay/reminder` | Journey 2 |
| `POST /afford/check` · `POST /afford/decide` | Journey 3 |
| `GET /spending/summary` · `/patterns` · `/meaning` · `/plan` · `/trend` · `POST /spending/apply` | Journey 4 |
| `GET /learn/topics` · `GET /learn/:slug` · `POST /learn/:slug/complete` | Journey 5 |
| `GET /guidance` · `POST /guidance/apply` · `GET /guidance/impact` · `POST /guidance/reminder` | Journey 6 |
| `GET /goals` · `POST /goals/preview` · `POST /goals` · `GET /goals/:id` · `POST /goals/:id/save` | Journey 7 |
| `POST /assistant` | AI assistant: `{ message, lang, history }` → `{ reply, action }` |
| `GET /transactions` · `POST /expenses` · `POST /reminders` · `POST /reset` | Shared |

Send the header `x-lang: hi` or `x-lang: mr` with any request to get its text translated.

## Demo data

The app opens as **Divya**, a tailor. Her starting data matches the design:

- ₹600 available, ₹300 safety buffer
- Electricity bill ₹500 due in 3 days, loan repayment ₹1,000
- Income: tailoring work (₹5,000) and stitching orders (₹3,000 every 2 weeks)
- Goal: sewing machine, ₹2,100 of ₹5,000 saved
- 4 months of spending history (this month ₹6,400 vs ₹5,700 last month)

All dates are relative to today, so the demo stays consistent whenever you run it.
