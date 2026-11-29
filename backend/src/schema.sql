CREATE TABLE IF NOT EXISTS users (
  id              SERIAL PRIMARY KEY,
  name            TEXT NOT NULL,
  language        TEXT NOT NULL DEFAULT 'en',
  balance         NUMERIC NOT NULL DEFAULT 0,       -- money available right now
  safety_buffer   NUMERIC NOT NULL DEFAULT 0,       -- money set aside for emergencies
  buffer_target   NUMERIC NOT NULL DEFAULT 1000,
  daily_essentials NUMERIC NOT NULL DEFAULT 175,    -- food + travel per day
  limits          JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. {"shopping_month":500,"post_income_2day":400}
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS income_sources (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  expected_amount NUMERIC NOT NULL,
  every_days      INT NOT NULL DEFAULT 14,
  next_expected   DATE NOT NULL,
  delayed_until   DATE
);

CREATE TABLE IF NOT EXISTS transactions (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('income','expense')),
  amount      NUMERIC NOT NULL,
  category    TEXT NOT NULL,          -- food | travel | bills | shopping | others | income
  note        TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tx_user_time ON transactions(user_id, occurred_at);

CREATE TABLE IF NOT EXISTS bills (
  id        SERIAL PRIMARY KEY,
  user_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  kind      TEXT NOT NULL DEFAULT 'bill' CHECK (kind IN ('bill','loan','emi','rent')),
  amount    NUMERIC NOT NULL,
  due_date  DATE NOT NULL,
  paid      BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS goals (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT 'sewing',
  target      NUMERIC NOT NULL,
  saved       NUMERIC NOT NULL DEFAULT 0,
  priority    TEXT NOT NULL DEFAULT 'important',
  start_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  deadline    DATE NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','achieved')),
  achieved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS goal_contributions (
  id         SERIAL PRIMARY KEY,
  goal_id    INT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  amount     NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plans (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,           -- income | delay | afford | spending | guidance | learn
  data       JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reminders (
  id        SERIAL PRIMARY KEY,
  user_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title     TEXT NOT NULL,
  remind_at DATE NOT NULL,
  done      BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS translations (
  lang TEXT NOT NULL,
  src  TEXT NOT NULL,
  dst  TEXT NOT NULL,
  PRIMARY KEY (lang, src)
);

CREATE TABLE IF NOT EXISTS learning (
  user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic        TEXT NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic)
);

CREATE TABLE IF NOT EXISTS savings (
  id            SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,      -- bank | fd | rd | insurance | gold | post_office | sip | cash | shg
  name          TEXT NOT NULL,      -- e.g. "SBI Jan Dhan account", "LIC Jeevan Anand"
  amount        NUMERIC NOT NULL DEFAULT 0,   -- current value / balance
  rate          NUMERIC,            -- interest % per year (FD, RD, bank, post office)
  monthly       NUMERIC,            -- monthly deposit (RD, SIP) or premium per month (insurance)
  cover         NUMERIC,            -- insurance cover amount
  maturity_date DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
