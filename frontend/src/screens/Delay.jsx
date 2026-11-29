// Journey 2 — What If Income Is Delayed?
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarX2, CalendarDays, ChartColumnIncreasing, ChevronRight, Check, Bell, Wallet } from 'lucide-react';
import { useApp, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Celebrate, Sheet, Loading, ErrorBox } from '../ui.jsx';

const ALLOC_ICON = { essentials: 'home', bills: 'bolt', buffer: 'shield', flexible: 'piggy' };

function CurrentPlanSheet({ open, onClose }) {
  const t = useT();
  const { state } = useApp();
  if (!state) return null;
  return (
    <Sheet open={open} onClose={onClose} title={t('Your current plan')}>
      <div className="list" style={{ marginTop: 12 }}>
        <div className="row"><Bubble name="wallet" size="sm" /><div className="lbl"><b>{t('Money available')}</b></div><div className="amt">{inr(state.user.balance)}</div></div>
        <div className="row"><Bubble name="shield" size="sm" /><div className="lbl"><b>{t('Safety buffer')}</b></div><div className="amt">{inr(state.user.safety_buffer)}</div></div>
        {state.bills.map((b) => <div className="row" key={b.id}><Bubble name={b.kind === 'bill' ? 'bolt' : 'loan'} size="sm" /><div className="lbl"><b>{b.name}</b><small>{t('Due in {n} days', { n: b.in_days })}</small></div><div className="amt">{inr(b.amount)}</div></div>)}
        {state.sources.map((s) => <div className="row" key={s.id}><Bubble name="calendar" size="sm" /><div className="lbl"><b>{s.name}</b><small>{s.in_days <= 0 ? t('Expected today') : t('Expected in {n} days', { n: s.in_days })}{s.delayed_until ? ` (${t('delayed')})` : ''}</small></div><div className="amt">{inr(s.expected_amount)}</div></div>)}
      </div>
    </Sheet>
  );
}

function RescheduleSheet({ open, onClose }) {
  const t = useT();
  const { state, refresh, toast } = useApp();
  const [sourceId, setSourceId] = useState('');
  const [days, setDays] = useState(3);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (state?.sources[0] && !sourceId) setSourceId(String(state.sources[0].id)); }, [state, sourceId]);
  const save = async () => {
    setBusy(true);
    await api('/delay/apply', { method: 'POST', body: { sourceId: Number(sourceId), days, options: [] } });
    await refresh(); setBusy(false); onClose(); toast('Expected date updated');
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('Reschedule expected date')}>
      <div className="field-label">{t('Which income?')}</div>
      <select className="input select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
        {state?.sources.map((s) => <option key={s.id} value={s.id}>{s.name} ({inr(s.expected_amount)})</option>)}
      </select>
      <div className="field-label">{t('Move it by')}</div>
      <div className="seg soft">{[1, 3, 7, 14].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{t(d > 1 ? '{n} days' : '{n} day', { n: d })}</button>)}</div>
      <div style={{ marginTop: 18 }}><Btn onClick={save} disabled={busy}>{busy ? t('Saving…') : t('Save new date')}</Btn></div>
    </Sheet>
  );
}

export function Start() {
  const t = useT();
  const nav = useNavigate();
  const [sheet, setSheet] = useState(null);
  return (
    <Screen>
      <div className="scroll">
        <AppHeader />
        <div className="hero">
          <Illus name="divya-worried" width={250} />
          <h1>{t('Haven’t received')}<br />{t('your income yet?')}</h1>
          <p>{t('No worries. Let’s update your plan')}<br />{t('and see what to do next.')}</p>
        </div>
      </div>
      <div className="footer">
        <Btn onClick={() => nav('/delay/details')}><CalendarX2 size={20} /> {t('Mark income as delayed')}</Btn>
        <Btn variant="outline" onClick={() => setSheet('reschedule')}><CalendarDays size={20} /> {t('Reschedule expected date')}</Btn>
        <Btn variant="outline" onClick={() => setSheet('plan')}><ChartColumnIncreasing size={20} /> {t('Check my current plan')}</Btn>
      </div>
      <CurrentPlanSheet open={sheet === 'plan'} onClose={() => setSheet(null)} />
      <RescheduleSheet open={sheet === 'reschedule'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

export function Details() {
  const t = useT();
  const nav = useNavigate();
  const { state, draft, setDraft } = useApp();
  const d = draft.delay || { days: 7, partial: true };
  const sourceId = d.sourceId ?? state?.sources[0]?.id;
  const set = (patch) => setDraft('delay', { ...d, sourceId, ...patch });
  const DAYS = [[3, t('{n} days', { n: 3 })], [7, t('{n} days', { n: 7 })], [12, t('{n} days', { n: '10+' })]];
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Tell us a few details')} steps={4} step={2} back="/delay" />
        {!state ? <Loading /> : (
          <>
            <div className="field-label" style={{ marginTop: 0 }}>{t('Which income is delayed?')}</div>
            <select className="input select" value={sourceId} onChange={(e) => set({ sourceId: Number(e.target.value) })}>
              {state.sources.map((s) => <option key={s.id} value={s.id}>{s.name} ({inr(s.expected_amount)})</option>)}
            </select>
            <div className="field-label">{t('By how many days do you expect a delay?')}</div>
            {DAYS.map(([v, l]) => (
              <button key={v} className={`radio ${d.days === v ? 'on' : ''}`} onClick={() => set({ days: v })}>
                <span className="dot">{d.days === v && <Check size={14} color="#fff" strokeWidth={3.5} />}</span>{l}
              </button>
            ))}
            <div className="field-label">{t('Do you expect any smaller income in between?')}</div>
            <div className="seg soft">
              <button className={d.partial ? 'on' : ''} onClick={() => set({ partial: true })}>{t('Yes, maybe')}</button>
              <button className={!d.partial ? 'on' : ''} onClick={() => set({ partial: false })}>{t('No')}</button>
            </div>
          </>
        )}
      </div>
      <div className="footer"><Btn disabled={!state} onClick={() => { set({}); nav('/delay/calc'); }}>{t('Update Plan')}</Btn></div>
    </Screen>
  );
}

const CALC_STEPS = ['Checking your current balance', 'Updating upcoming expenses', 'Estimating your cash for next {n} days', 'Finding the best adjustments'];

export function Calc() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft } = useApp();
  const [done, setDone] = useState(0);
  const [err, setErr] = useState(null);
  const days = draft.delay?.days || 7;
  useEffect(() => {
    let alive = true;
    const tick = setInterval(() => setDone((n) => Math.min(n + 1, 3)), 650);
    const minWait = new Promise((r) => setTimeout(r, 2200));
    api('/delay/calc', { method: 'POST', body: draft.delay })
      .then(async (res) => {
        await minWait;
        if (!alive) return;
        setDone(4); setDraft('delayResult', res);
        setTimeout(() => alive && nav('/delay/impact', { replace: true }), 450);
      })
      .catch((e) => alive && setErr(e.message));
    return () => { alive = false; clearInterval(tick); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen dark>
      <div className="scroll">
        <h1 style={{ textAlign: 'center', fontSize: 26, fontWeight: 800, marginTop: 40, lineHeight: 1.3 }}>{t('Recalculating')}<br />{t('your plan…')}</h1>
        <div className="calc-ring">
          <div className="glow" />
          <svg className="ring" viewBox="0 0 210 210"><circle cx="105" cy="105" r="88" stroke="rgba(255,255,255,.12)" strokeWidth="10" fill="none" /><circle cx="105" cy="105" r="88" stroke="#b78cff" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray="300 553" /><circle cx="17" cy="105" r="7" fill="#fff" /></svg>
          <Wallet size={64} strokeWidth={1.6} color="#fff" />
        </div>
        <div className="calc-steps">
          {CALC_STEPS.map((s, i) => (
            <div key={s} className={i < done ? 'done' : ''}><span className="c">{i < done && <Check size={14} strokeWidth={3.5} />}</span>{t(s, { n: days })}</div>
          ))}
        </div>
        {err && <div className="error-box" style={{ margin: 20 }}>{err}</div>}
      </div>
    </Screen>
  );
}

export function Impact() {
  const t = useT();
  const nav = useNavigate();
  const { draft } = useApp();
  const r = draft.delayResult;
  if (!r) return <Screen><div className="scroll"><TopBar back="/delay/details" /><Loading text={t('Enter the delay details first')} /></div></Screen>;
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Here’s the impact')} back="/delay/details" />
        {r.shortfallWithout > 0
          ? <Feature icon="alert" tone="red" title={<span style={{ fontWeight: 700 }}>{t('With a {n}-day delay, you may fall short by', { n: r.days })} <b style={{ color: 'var(--red)' }}>{inr(r.shortfallWithout)}</b>.</span>} />
          : <Feature icon="check" tone="green" title={t('Good news: you can manage a {n}-day delay.', { n: r.days })} text={t('A few small changes will keep you comfortable.')} />}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
          <div className={`card center ${r.shortfallWithout > 0 ? 'tone-red' : 'tone-purple'}`}><b style={{ fontSize: 15 }}>{t('Without changes')}</b><div className="big" style={{ color: r.shortfallWithout > 0 ? 'var(--red)' : 'var(--ink)', fontSize: 28 }}>{inr(r.shortfallWithout)}</div><small style={{ color: r.shortfallWithout > 0 ? 'var(--red)' : 'var(--muted)', fontWeight: 700 }}>{t('shortfall')}</small></div>
          <div className="card tone-green center" style={{ marginTop: 0 }}><b style={{ fontSize: 15 }}>{t('With this plan')}</b><div className="big" style={{ color: 'var(--green)', fontSize: 28 }}>{inr(r.shortfallWith)}</div><small style={{ color: 'var(--green)', fontWeight: 700 }}>{t('shortfall')}</small></div>
        </div>
        <div className="card feature tone-purple" style={{ marginTop: 12, alignItems: 'center' }}><Bubble name="calendar" size="sm" tone="white" /><div className="grow"><p style={{ margin: 0, color: 'var(--ink)' }}>{t('You have {a} to manage for the next {n} days.', { a: inr(r.available), n: r.days })}</p></div></div>
        <div className="section-label">{t('Your revised allocation')}</div>
        <div className="list">
          {r.allocation.map((a) => (
            <div className="row" key={a.key}><Bubble name={ALLOC_ICON[a.key]} /><div className="lbl"><b>{a.label} <small style={{ display: 'inline', fontWeight: 600 }}>{a.key === 'essentials' ? a.sub : ''}</small></b>{a.key !== 'essentials' && a.sub && <small>{a.sub}</small>}</div><div className="amt">{inr(a.amount)}</div></div>
          ))}
        </div>
      </div>
      <div className="footer"><Btn onClick={() => nav('/delay/options')}>{t('See what you can do')} <ChevronRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Options() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft, refresh } = useApp();
  const r = draft.delayResult;
  const [chosen, setChosen] = useState(() => new Set(r?.options.map((o) => o.key)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!r) return <Screen><div className="scroll"><TopBar back="/delay/details" /><Loading text={t('Enter the delay details first')} /></div></Screen>;
  const toggle = (k) => setChosen((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const apply = async () => {
    setBusy(true);
    try {
      const res = await api('/delay/apply', { method: 'POST', body: { ...draft.delay, options: [...chosen] } });
      setDraft('delayDone', res); refresh(); nav('/delay/done');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('What can you do?')} steps={4} step={3} back="/delay/impact" />
        <div className="stack">
          {r.options.map((o) => (
            <Feature key={o.key} icon={o.icon} tone={chosen.has(o.key) && o.key === 'reduce' ? 'green' : undefined} title={o.title} text={o.text} onClick={() => toggle(o.key)}
              right={<span className={`check ${chosen.has(o.key) ? '' : 'off'}`}>{chosen.has(o.key) && <Check size={15} strokeWidth={3.5} />}</span>} />
          ))}
        </div>
        <ErrorBox msg={err} />
      </div>
      <div className="footer"><Btn onClick={apply} disabled={busy || chosen.size === 0}>{busy ? t('Applying…') : t('Apply These Changes')}</Btn></div>
    </Screen>
  );
}

export function Done() {
  const t = useT();
  const nav = useNavigate();
  const { draft, toast, refresh } = useApp();
  const d = draft.delayDone;
  const remind = async () => {
    await api('/delay/reminder', { method: 'POST', body: { days: d?.days || 7 } });
    refresh(); toast(t('Reminder set for {n} days from now', { n: d?.days || 7 }));
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar back="/" />
        <Celebrate />
        <h1 className="success-title">{t('Plan updated!')}</h1>
        <p className="success-text">{t('Your new plan will help you manage for the next {n} days until your income arrives.', { n: d?.days || 7 })}</p>
        <div className="card" style={{ padding: '14px 4px 4px' }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, padding: '0 12px 6px' }}>{t('Next steps for you')}</h3>
          {(d?.steps || []).map((s) => <div key={s.text} className="row"><Bubble name={s.icon} size="sm" /><div className="lbl"><b style={{ fontWeight: 700 }}>{s.text}</b></div></div>)}
        </div>
      </div>
      <div className="footer">
        <Btn variant="outline" onClick={remind}><Bell size={20} /> {t('Set a Reminder')}</Btn>
        <Btn variant="white" className="btn-sm" onClick={() => nav('/')}>{t('Go to Home')}</Btn>
      </div>
    </Screen>
  );
}
