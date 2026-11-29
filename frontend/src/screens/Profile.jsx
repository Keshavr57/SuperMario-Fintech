import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, TopBar, Illus, Bubble, Btn, Loading } from '../ui.jsx';

export default function Profile() {
  const t = useT();
  const { state, refresh, toast } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const reset = async () => {
    if (!window.confirm(t('Reset all of Divya’s data back to the starting demo?'))) return;
    setBusy(true);
    await api('/reset', { method: 'POST' });
    sessionStorage.clear();
    await refresh();
    setBusy(false);
    toast('Demo data reset');
    nav('/');
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Profile')} />
        {!state ? <Loading /> : (
          <>
            <div className="center"><Illus name="divya-phone" width={140} /><h2 style={{ fontSize: 24, fontWeight: 900 }}>{state.user.name}</h2></div>
            <div className="section-label">{t('Income sources')}</div>
            <div className="list">
              {state.sources.map((s) => (
                <div className="row" key={s.id}>
                  <Bubble name="wallet" size="sm" />
                  <div className="lbl"><b>{s.name}</b><small>{t('About {a} every {n} days', { a: inr(s.expected_amount), n: s.every_days })} · {t('next')} {s.effective_date}{s.delayed_until ? ` (${t('delayed')})` : ''}</small></div>
                </div>
              ))}
            </div>
            <div className="section-label">{t('Bills & loans')}</div>
            <div className="list">
              {state.bills.map((b) => (
                <div className="row" key={b.id}>
                  <Bubble name={b.kind === 'bill' ? 'bolt' : 'loan'} size="sm" />
                  <div className="lbl"><b>{b.name}</b><small>{t('Due')} {b.due_date}</small></div>
                  <div className="amt">{inr(b.amount)}</div>
                </div>
              ))}
            </div>
            <div className="card" style={{ marginTop: 16 }}>
              <b>{t('AI assistant')}</b>
              <p className="muted" style={{ fontWeight: 600, marginTop: 4 }}>{state.groq ? t('Groq AI is on: tips and explanations are written for you.') : t('Groq key not set: Sahaay uses built-in rules for tips.')}</p>
            </div>
            <div style={{ marginTop: 16 }}><Btn variant="outline" onClick={() => window.dispatchEvent(new Event('sahaay-tutorial'))}>{t('Show tutorial again')}</Btn></div>
            <div style={{ marginTop: 10 }}><Btn variant="outline" onClick={reset} disabled={busy}>{busy ? t('Resetting…') : t('Reset demo data')}</Btn></div>
          </>
        )}
      </div>
    </Screen>
  );
}
