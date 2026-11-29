// Journey 1 — When Income Arrives
import { useEffect, useRef, useState } from 'react';
import { AiOrb, useMicLevel, useSpeechToText } from '../ai.jsx';
import { LOCALE } from '../i18n.js';
import { useNavigate, Link } from 'react-router-dom';
import { Mic, Keyboard, X, Square, ArrowRight, SlidersHorizontal, ChevronRight } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Celebrate, Sheet, Loading, ErrorBox, GoalArt, ILLUS } from '../ui.jsx';

const ITEM_ICON = { bills: 'receipt', essentials: 'home', loan: 'coins', buffer: 'shield', goal: 'sprout', flexible: 'bag' };

function useAddIncome() {
  const { setDraft, refresh } = useApp();
  const nav = useNavigate();
  return async ({ text, amount, sourceId }) => {
    let parsed = { amount, sourceId, heard: null };
    if (text) parsed = await api('/income/parse', { method: 'POST', body: { text } });
    const added = await api('/income/add', { method: 'POST', body: { amount: parsed.amount, sourceId: parsed.sourceId } });
    setDraft('income', { ...added, heard: parsed.heard });
    refresh();
    nav('/income/confirm');
  };
}

export function ManualIncomeSheet({ open, onClose }) {
  const t = useT();
  const { state } = useApp();
  const add = useAddIncome();
  const [amount, setAmount] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr(null);
    try { await add({ amount: Number(amount), sourceId: sourceId ? Number(sourceId) : null }); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('Enter amount')}>
      <div className="field-label">{t('How much did you receive?')}</div>
      <div className="input-wrap"><span className="prefix">₹</span><input className="input" inputMode="numeric" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} placeholder="3,000" /></div>
      <div className="field-label">{t('From where?')}</div>
      <select className="input select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
        <option value="">{t('Other / not sure')}</option>
        {state?.sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <ErrorBox msg={err} />
      <div style={{ marginTop: 18 }}><Btn onClick={go} disabled={!amount || busy}>{busy ? t('Adding…') : <>{t('Add income')} <ArrowRight size={20} /></>}</Btn></div>
    </Sheet>
  );
}

export function Start() {
  const t = useT();
  const nav = useNavigate();
  const add = useAddIncome();
  const [manual, setManual] = useState(false);
  const [err, setErr] = useState(null);
  const { lang } = useApp();
  const examples = {
    en: ['“I received ₹3,000 today”', '“Got 3 thousand from stitching”'],
    hi: ['“आज मुझे ₹3,000 मिले”', '“सिलाई से तीन हजार मिले”'],
    mr: ['“आज मला ₹3,000 मिळाले”', '“शिलाईचे तीन हजार मिळाले”'],
  }[lang];
  return (
    <Screen>
      <div className="scroll">
        <AppHeader />
        <div className="hero">
          <Illus name="divya-phone" width={230} />
          <h1>{t('Got some money?')}</h1>
          <p>{t('Tell me how much you received,')}<br />{t('and I’ll help you plan it.')}</p>
        </div>
        <ErrorBox msg={err} />
      </div>
      <div className="footer">
        <Btn onClick={() => nav('/income/listen')}><Mic size={20} /> {t('Say it (in Hindi or English)')}</Btn>
        <Btn variant="outline" onClick={() => setManual(true)}><Keyboard size={20} /> {t('Enter amount manually')}</Btn>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 4 }}>
          {examples.map((ex) => (
            <button key={ex} className="chip-btn" onClick={() => add({ text: ex.replace(/[“”]/g, '') }).catch((e) => setErr(e.message))}>{ex}</button>
          ))}
        </div>
      </div>
      <ManualIncomeSheet open={manual} onClose={() => setManual(false)} />
    </Screen>
  );
}

export function Listen() {
  const t = useT();
  const nav = useNavigate();
  const add = useAddIncome();
  const { lang } = useApp();
  const orbRef = useRef(null);
  const mic = useMicLevel(orbRef);
  const stt = useSpeechToText(lang);
  const [err, setErr] = useState(stt.supported ? null : t('Voice isn’t supported in this browser. Try Chrome, or type it below.'));
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [heard, setHeard] = useState('');

  const submit = async (sentence) => {
    if (!sentence.trim()) { setErr(t('I didn’t catch anything yet. Try again.')); return; }
    setBusy(true); setErr(null); setHeard(sentence);
    try { await add({ text: sentence }); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const begin = async () => {
    if (!stt.supported) return;
    setErr(null); setHeard('');
    await mic.start();
    stt.start((final) => { mic.stop(); if (final) submit(final); else setErr(t('I couldn’t hear that. Tap the mic and try again.')); });
  };
  // start listening as soon as the screen opens
  useEffect(() => { begin(); return () => mic.stop(); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const phase = busy ? 'thinking' : stt.listening ? 'listening' : 'idle';
  const shown = stt.interim || heard;
  return (
    <Screen dark>
      <div className="scroll" style={{ padding: '0 0 10px' }}>
        <h1 style={{ textAlign: 'center', fontSize: 22, fontWeight: 800, marginTop: 14 }}>{busy ? t('Got it! Planning…') : stt.listening ? t('Sahaay is listening…') : t('Tap the mic to speak')}</h1>
        <div style={{ display: 'grid', placeItems: 'center', padding: '26px 0 6px' }}>
          <AiOrb ref={orbRef} state={phase} size={240} onClick={() => (stt.listening ? stt.stop() : begin())} />
        </div>
        <div className="speech" style={{ marginTop: 18 }}>{shown ? `“${shown}”` : <span style={{ opacity: 0.6 }}>{t('“I received ₹3,000 today.”')}</span>}</div>
        {err && <div className="error-box" style={{ margin: '14px 24px 0' }}>{err}</div>}
        {mic.micError === 'mic-blocked' && <div className="error-box" style={{ margin: '14px 24px 0' }}>{t('Please allow microphone access, or type below.')}</div>}
        {(!stt.supported || err || mic.micError) && (
          <div style={{ display: 'flex', gap: 8, margin: '14px 24px 0' }}>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('Type: I got 3000 today')} style={{ color: 'var(--ink)' }} />
            <button className="btn btn-primary" style={{ width: 80 }} onClick={() => submit(typed)} disabled={busy}>{t('Go')}</button>
          </div>
        )}
      </div>
      <div className="listen-controls">
        <button className="round" aria-label={t('Cancel')} onClick={() => { stt.stop(); mic.stop(); nav('/income'); }}><X size={26} /></button>
        <button className="round stop" aria-label={stt.listening ? t('Stop') : t('Speak')} onClick={() => (stt.listening ? stt.stop() : begin())} disabled={busy}>
          {stt.listening ? <Square size={24} fill="#fff" /> : <Mic size={28} />}
        </button>
        <span style={{ width: 62 }} />
      </div>
    </Screen>
  );
}

export function Confirm() {
  const t = useT();
  const { draft, lang } = useApp();
  const nav = useNavigate();
  const d = draft.income;
  if (!d) return <Screen><div className="scroll"><TopBar back="/income" /><Loading text={t('Add your income first')} /></div></Screen>;
  const loanDue = d.loan && new Date(d.loan.due + 'T00:00');
  const sameMonth = loanDue && loanDue.getMonth() === new Date().getMonth();
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Confirm & Update')} back="/income" />
        <Feature icon="check" tone="green" title={t('Income added!')} text={t('{a} received today', { a: inr(d.added) })} />
        <div className="section-label">{t('Here’s your current picture:')}</div>
        <div className="list">
          <div className="row"><Bubble name="wallet" /><div className="lbl"><b>{t('Total available')}</b><small>({t('{a} existing + {b} new', { a: inr(d.previous), b: inr(d.added) })})</small></div><div className="amt">{inr(d.total)}</div></div>
          {d.bill && <div className="row"><Bubble name="calendar" /><div className="lbl"><b>{t('Upcoming bill')}</b><small>{d.bill.name} • {t('due in {n} days', { n: d.bill.in_days })}</small></div><div className="amt">{inr(d.bill.amount)}</div></div>}
          <div className="row"><Bubble name="food" /><div className="lbl"><b>{t('Essential needs')}</b><small>{t('Food, travel • next {n} days', { n: d.essentials.days })}</small></div><div className="amt">~{inr(d.essentials.amount)}</div></div>
          {d.loan && <div className="row"><Bubble name="loan" /><div className="lbl"><b>{t('Loan repayment')}</b><small>{sameMonth ? t('This month') : `${t('Due')} ${loanDue.toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short' })}`}</small></div><div className="amt">{inr(d.loan.amount)}</div></div>}
          {d.goal && <div className="row"><Bubble name="target" /><div className="lbl"><b>{t('Your goal')}</b><small>{d.goal.name}</small></div><div style={{ width: 52, height: 40, borderRadius: 12, background: 'var(--pink-bg)', display: 'grid', placeItems: 'center' }}><GoalArt goal={d.goal} size={42} /></div></div>}
        </div>
      </div>
      <div className="footer"><Btn onClick={() => nav('/income/plan')}>{t('Create my plan')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}

function AdjustSheet({ open, onClose, plan, onSave }) {
  const t = useT();
  const [items, setItems] = useState(plan?.items || []);
  useEffect(() => { if (open) setItems(plan.items); }, [open, plan]);
  if (!plan) return null;
  const used = items.reduce((a, b) => a + b.amount, 0);
  const left = plan.available - used;
  const set = (k, v) => setItems((xs) => xs.map((x) => (x.key === k ? { ...x, amount: Math.max(0, v) } : x)));
  return (
    <Sheet open={open} onClose={onClose} title={t('Adjust allocation')}>
      <p className="muted" style={{ fontWeight: 700 }}>{t('Total')} {inr(plan.available)} · <span style={{ color: left < 0 ? 'var(--red)' : left > 0 ? 'var(--amber)' : 'var(--green)' }}>{left === 0 ? t('All money planned') : left > 0 ? t('{a} not planned yet', { a: inr(left) }) : t('{a} over', { a: inr(-left) })}</span></p>
      <div className="list" style={{ marginTop: 12 }}>
        {items.map((i) => (
          <div className="row" key={i.key}>
            <Bubble name={ITEM_ICON[i.key] || 'coins'} size="sm" />
            <div className="lbl"><b>{i.label}</b></div>
            <div className="stepper">
              <button onClick={() => set(i.key, i.amount - 50)}>−</button>
              <input inputMode="numeric" value={i.amount} onChange={(e) => set(i.key, Number(e.target.value.replace(/\D/g, '')) || 0)} />
              <button onClick={() => set(i.key, i.amount + 50)}>+</button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 16 }}><Btn disabled={left < 0} onClick={() => { onSave(items); onClose(); }}>{t('Save changes')}</Btn></div>
    </Sheet>
  );
}

export function Plan() {
  const t = useT();
  const nav = useNavigate();
  const { setDraft } = useApp();
  const { data, error, loading, setData } = useLoad('/income/plan');
  const [adjust, setAdjust] = useState(false);
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Money Plan')} back="/income/confirm" />
        <ErrorBox msg={error} />
        {loading || !data ? <Loading text={t('Making your plan…')} /> : (
          <>
            <p className="subtitle">{t('Here’s a suggested allocation')}<br />{t('for your')} <b>{inr(data.available)}</b>.</p>
            <div className="list">
              {data.items.map((i) => (
                <div className="row" key={i.key} style={i.key === 'essentials' ? { background: '#fff8ef' } : undefined}>
                  <Bubble name={ITEM_ICON[i.key] || 'coins'} />
                  <div className="lbl"><b>{i.label}</b><small>{i.sub}</small></div>
                  <div className="amt">{inr(i.amount)}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="footer">
        <Btn disabled={!data} onClick={() => { setDraft('incomePlan', data); nav('/income/why'); }}>{t('Looks good, use this plan')}</Btn>
        <Btn variant="outline" disabled={!data} onClick={() => setAdjust(true)}><SlidersHorizontal size={20} /> {t('Adjust allocation')}</Btn>
      </div>
      <AdjustSheet open={adjust} onClose={() => setAdjust(false)} plan={data} onSave={(items) => setData({ ...data, items })} />
    </Screen>
  );
}

export function Why() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft, refresh } = useApp();
  const plan = draft.incomePlan;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!plan) return <Screen><div className="scroll"><TopBar back="/income/plan" /><Loading text={t('Open your plan first')} /></div></Screen>;
  const apply = async () => {
    setBusy(true);
    try {
      const res = await api('/income/apply', { method: 'POST', body: { items: plan.items } });
      setDraft('incomeDone', res); refresh(); nav('/income/done');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Why this plan?')} back="/income/plan" />
        <div className="stack">
          {plan.reasons.map((r) => <Feature key={r.title} icon={r.icon} title={r.title} text={r.text} />)}
          <div className="card feature tone-pink" style={{ padding: 16 }}>
            <Bubble name="brain" tone="white" />
            <div className="grow"><h3>{t('A small tip for you ✨')}</h3><p style={{ fontSize: 15 }}>{plan.tip}</p></div>
          </div>
        </div>
        <ErrorBox msg={err} />
      </div>
      <div className="footer"><Btn onClick={apply} disabled={busy}>{busy ? t('Saving…') : <>{t('Confirm my plan')} <ArrowRight size={20} /></>}</Btn></div>
    </Screen>
  );
}

export function Done() {
  const t = useT();
  const nav = useNavigate();
  const { draft } = useApp();
  const next = draft.incomeDone?.next || [];
  return (
    <Screen>
      <div className="scroll">
        <TopBar back="/" />
        <Celebrate />
        <h1 className="success-title">{t('Plan set!')}</h1>
        <p className="success-text">{t('Your money has been allocated. We’ll remind you about upcoming payments and keep your plan updated as things change.')}</p>
        <div className="card" style={{ padding: '14px 4px 4px' }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, padding: '0 12px 6px' }}>{t('What’s next?')}</h3>
          {next.map((n) => {
            const inner = <><Bubble name={n.icon} size="sm" /><div className="lbl"><b style={{ fontWeight: 700 }}>{n.text}</b></div>{n.to && <ChevronRight size={18} />}</>;
            return n.to ? <Link key={n.text} to={n.to} className="row clickable">{inner}</Link> : <div key={n.text} className="row">{inner}</div>;
          })}
        </div>
      </div>
      <div className="footer"><Btn onClick={() => nav('/')}>{t('Go to Home')}</Btn></div>
    </Screen>
  );
}
