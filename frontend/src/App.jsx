import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { useApp } from './store.jsx';
import { LeafLogo, Sheet, Bubble } from './ui.jsx';
import { api } from './api.js';
import Home from './screens/Home.jsx';
import Track from './screens/Track.jsx';
import Profile from './screens/Profile.jsx';
import Assistant from './screens/Assistant.jsx';
import Savings from './screens/Savings.jsx';
import Onboarding, { ONBOARD_KEY } from './screens/Onboarding.jsx';
import * as Income from './screens/Income.jsx';
import * as Delay from './screens/Delay.jsx';
import * as Afford from './screens/Afford.jsx';
import * as Spending from './screens/Spending.jsx';
import * as Learn from './screens/Learn.jsx';
import * as Guidance from './screens/Guidance.jsx';
import * as Goals from './screens/Goals.jsx';

function RemindersSheet() {
  const { draft, setDraft, state, refresh, t, lang } = useApp();
  const close = () => setDraft('sheet', null);
  const list = state?.reminders || [];
  return (
    <Sheet open={draft.sheet === 'reminders'} onClose={close} title={t('Reminders')}>
      {list.length === 0 && <p className="muted" style={{ padding: '16px 0' }}>{t('No reminders yet. Plans you apply will add them here.')}</p>}
      <div className="stack" style={{ marginTop: 12 }}>
        {list.map((r) => (
          <div key={r.id} className="card feature">
            <Bubble name="calendar" size="sm" />
            <div className="grow">
              <h3 style={{ fontSize: 15 }}>{r.title}</h3>
              <p>{new Date(r.remind_at + 'T00:00').toLocaleDateString({ en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' }[lang], { weekday: 'short', day: 'numeric', month: 'short' })}</p>
            </div>
            <button className="link" onClick={async () => { await api(`/reminders/${r.id}/done`, { method: 'POST' }); refresh(); }}>{t('Done')}</button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function ScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => { document.querySelectorAll('.scroll').forEach((el) => { el.scrollTop = 0; }); }, [pathname]);
  return null;
}

export default function App() {
  const { toastMsg, error, state, t } = useApp();
  const { pathname } = useLocation();
  const [onboard, setOnboard] = useState(() => !localStorage.getItem(ONBOARD_KEY));
  useEffect(() => { const h = () => setOnboard(true); window.addEventListener('sahaay-tutorial', h); return () => window.removeEventListener('sahaay-tutorial', h); }, []);
  return (
    <div className="stage">
      <div className="stage-intro">
        <div className="brand"><LeafLogo size={40} /> Sahaay</div>
        <h2>{t('Your AI money helper for irregular income.')}</h2>
        <p>{t('Just talk to Sahaay in English, Hindi or Marathi. Plan money the moment it arrives, handle delays, check purchases, understand spending, learn in 2 minutes and reach your goals.')}</p>
        <div className="hint"><Smartphone size={18} /> {t('Open this page on your phone for the full-screen app.')}</div>
      </div>
      <div className="device">
        <div className="screen-wrap">
          <div className="island" />
          <ScrollReset />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/track" element={<Track />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/assistant" element={<Assistant />} />
            <Route path="/savings" element={<Savings />} />

            <Route path="/income" element={<Income.Start />} />
            <Route path="/income/listen" element={<Income.Listen />} />
            <Route path="/income/confirm" element={<Income.Confirm />} />
            <Route path="/income/plan" element={<Income.Plan />} />
            <Route path="/income/why" element={<Income.Why />} />
            <Route path="/income/done" element={<Income.Done />} />

            <Route path="/delay" element={<Delay.Start />} />
            <Route path="/delay/details" element={<Delay.Details />} />
            <Route path="/delay/calc" element={<Delay.Calc />} />
            <Route path="/delay/impact" element={<Delay.Impact />} />
            <Route path="/delay/options" element={<Delay.Options />} />
            <Route path="/delay/done" element={<Delay.Done />} />

            <Route path="/afford" element={<Afford.Start />} />
            <Route path="/afford/details" element={<Afford.Details />} />
            <Route path="/afford/picture" element={<Afford.Picture />} />
            <Route path="/afford/impact" element={<Afford.Impact />} />
            <Route path="/afford/options" element={<Afford.Options />} />
            <Route path="/afford/done" element={<Afford.Done />} />

            <Route path="/spending" element={<Spending.Start />} />
            <Route path="/spending/breakdown" element={<Spending.Breakdown />} />
            <Route path="/spending/patterns" element={<Spending.Patterns />} />
            <Route path="/spending/meaning" element={<Spending.Meaning />} />
            <Route path="/spending/plan" element={<Spending.Plan />} />
            <Route path="/spending/track" element={<Spending.TrackChange />} />

            <Route path="/learn" element={<Learn.Topics />} />
            <Route path="/learn/:slug" element={<Learn.Intro />} />
            <Route path="/learn/:slug/:step" element={<Learn.Step />} />

            <Route path="/guidance" element={<Guidance.Start />} />
            <Route path="/guidance/noticed" element={<Guidance.Noticed />} />
            <Route path="/guidance/why" element={<Guidance.Why />} />
            <Route path="/guidance/plan" element={<Guidance.Plan />} />
            <Route path="/guidance/applied" element={<Guidance.Applied />} />
            <Route path="/guidance/impact" element={<Guidance.Impact />} />

            <Route path="/goals" element={<Goals.Start />} />
            <Route path="/goals/new" element={<Goals.New />} />
            <Route path="/goals/plan" element={<Goals.PlanPreview />} />
            <Route path="/goals/:id" element={<Goals.Progress />} />
            <Route path="/goals/:id/track" element={<Goals.StayOnTrack />} />
            <Route path="/goals/:id/achieved" element={<Goals.Achieved />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <RemindersSheet />
          {onboard && <Onboarding onDone={() => setOnboard(false)} />}
          {error && !state && pathname && <div className="toast" style={{ background: '#a3282c' }}>{error}</div>}
          {toastMsg && <div className="toast">{toastMsg}</div>}
        </div>
      </div>
    </div>
  );
}
