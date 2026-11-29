// Journey 6 — Personalised Guidance
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Bell, ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Loading, ErrorBox } from '../ui.jsx';

export function Start() {
  const t = useT();
  const nav = useNavigate();
  const { state } = useApp();
  return (
    <Screen nav="home">
      <div className="scroll">
        <AppHeader />
        <div className="hero">
          <Illus name="divya-phone" width={230} />
          <h1 style={{ fontSize: 30 }}>{t('Hi {name}!', { name: state?.user.name || '' })}</h1>
          <p>{t('I’ve noticed a few things about')}<br />{t('your money this month.')}</p>
        </div>
        <div className="card feature tone-pink" style={{ marginTop: 20, alignItems: 'center', padding: 18 }}>
          <Bubble name="sparkles" tone="white" />
          <div className="grow"><h3 style={{ fontSize: 18 }}>{t('Here’s a personalised suggestion for you.')}</h3></div>
        </div>
      </div>
      <div className="footer"><Btn onClick={() => nav('/guidance/noticed')}>{t('See My Guidance')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}

// one fetch shared by the next three screens
function useGuidance() {
  const { draft } = useApp();
  const load = useLoad(draft.guidance ? null : '/guidance');
  return { data: draft.guidance || load.data, error: load.error };
}

export function Noticed() {
  const t = useT();
  const nav = useNavigate();
  const { setDraft } = useApp();
  const { data, error } = useLoad('/guidance');
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('What I Noticed')} steps={4} step={1} back="/guidance" />
        <ErrorBox msg={error} />
        {!data ? <Loading text={t('Looking at your month…')} /> : data.noticed.length === 0
          ? <Feature icon="check" tone="green" title={t('All looks good!')} text={t('Your spending, buffer and goal are on track this month.')} />
          : <div className="stack">{data.noticed.map((n) => <Feature key={n.key} icon={n.icon} title={n.title} text={n.text} />)}</div>}
      </div>
      <div className="footer"><Btn disabled={!data} onClick={() => { setDraft('guidance', data); nav('/guidance/why'); }}>{t('Understand & Plan')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Why() {
  const t = useT();
  const nav = useNavigate();
  const { data, error } = useGuidance();
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Why This Matters')} steps={4} step={2} back="/guidance/noticed" />
        <div className="illus-card" style={{ borderRadius: '50%/40%', padding: 8 }}><Illus name="calendar-coins" width={250} /></div>
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <>
            <p style={{ fontSize: 18, lineHeight: 1.5, fontWeight: 600, margin: '18px 4px' }}>{data.why}</p>
            {data.impacts.length > 0 && (
              <div className="card tone-purple">
                <b style={{ fontSize: 16 }}>{t('In your case, it could mean:')}</b>
                <div style={{ marginTop: 8 }}>
                  {data.impacts.map((i) => <div key={i.text} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderTop: '1px solid #e8defa', fontWeight: 600, fontSize: 15 }}><Bubble name={i.icon} size="sm" tone="white" />{i.text}</div>)}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <div className="footer"><Btn onClick={() => nav('/guidance/plan')} disabled={!data}>{t('Show Me What to Do')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Plan() {
  const t = useT();
  const nav = useNavigate();
  const { setDraft, refresh } = useApp();
  const { data, error } = useGuidance();
  const [off, setOff] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const toggle = (k) => setOff((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const apply = async () => {
    setBusy(true);
    try {
      const actions = data.plan.map((p) => p.key).filter((k) => !off.has(k));
      const res = await api('/guidance/apply', { method: 'POST', body: { actions } });
      setDraft('guidanceApplied', res); refresh(); nav('/guidance/applied');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Personalised Plan')} steps={4} step={3} back="/guidance/why" />
        <ErrorBox msg={error || err} />
        {!data ? <Loading /> : (
          <div className="stack">
            {data.plan.map((p) => (
              <Feature key={p.key} icon={p.icon} title={p.title} text={p.text} onClick={() => toggle(p.key)}
                right={<span className={`check ${off.has(p.key) ? 'off' : ''}`}>{!off.has(p.key) && <Check size={15} strokeWidth={3.5} />}</span>} />
            ))}
          </div>
        )}
      </div>
      <div className="footer"><Btn onClick={apply} disabled={!data || busy || off.size === data?.plan.length}>{busy ? t('Applying…') : <>{t('Apply This Plan')} <Check size={20} /></>}</Btn></div>
    </Screen>
  );
}

const ALLOC_ICON = { essentials: 'home', bills: 'bolt', buffer: 'shield', goal: 'sprout', flexible: 'bag' };

export function Applied() {
  const t = useT();
  const nav = useNavigate();
  const { draft, toast, refresh } = useApp();
  const d = draft.guidanceApplied;
  const remind = async () => {
    const r = await api('/guidance/reminder', { method: 'POST' });
    refresh(); toast(r.in_days ? t('Reminder set for your next income (in {n} days)', { n: r.in_days }) : t('Reminder set for today'));
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Plan in Action')} steps={4} step={4} back="/guidance/plan" />
        <Feature icon="check" tone="green" title={t('Plan applied!')} text={t('Your limits and allocations have been updated.')} />
        {d && (
          <>
            <div className="section-label">{t('Here’s your updated allocation')}<br /><span style={{ fontWeight: 800 }}>({d.income ? t('after next income of {a}', { a: inr(d.income) }) : t('after next income')})</span></div>
            <div className="list">
              {d.allocation.map((a) => (
                <div className="row" key={a.key}>
                  <Bubble name={ALLOC_ICON[a.key]} size="sm" />
                  <div className="lbl"><b style={{ fontWeight: 700 }}>{a.label}</b>{a.key === 'flexible' && a.note && <small>{a.note}</small>}</div>
                  <div className="amt">{inr(a.amount)}{a.key === 'buffer' && a.note && <small>{a.note}</small>}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="footer">
        <Btn variant="outline" onClick={remind}>{t('Set a Reminder')} <Bell size={20} /></Btn>
        <Btn variant="white" className="btn-sm" onClick={() => nav('/guidance/impact')}>{t('Track the impact')} <ChevronRight size={18} /></Btn>
      </div>
    </Screen>
  );
}

export function Impact() {
  const t = useT();
  const nav = useNavigate();
  const { data, error } = useLoad('/guidance/impact');
  const [tab, setTab] = useState('this');
  const s = data?.spending;
  const max = s ? Math.max(s.thisWeek, s.lastWeek, 1) : 1;
  const bmax = data ? Math.max(data.buffer.now, data.buffer.before, 1) : 1;
  const shown = tab === 'this' ? s?.thisWeek : s?.lastWeek;
  const improved = data?.applied && (s.change < 0 || data.buffer.change > 0);
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Track the Impact')} steps={4} step={4} back="/guidance/applied" />
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <>
            <div className="toggle"><button className={tab === 'this' ? 'on' : ''} onClick={() => setTab('this')}>{t('This Week')}</button><button className={tab === 'last' ? 'on' : ''} onClick={() => setTab('last')}>{t('Last Week')}</button></div>
            <div className="card" style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ fontSize: 16 }}>{t('Non-essential spending')}</b>
                {s.lastWeek > 0 && <span className={`badge ${s.change > 0 ? 'up' : 'down'}`}>{s.change > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />} {Math.abs(s.change)}%</span>}
              </div>
              <p style={{ fontWeight: 700, margin: '12px 0 6px' }}>{inr(shown)} ({tab === 'this' ? t('This week') : t('Last week')})</p>
              <div className="bar" style={{ height: 14 }}><i style={{ width: `${(shown / max) * 100}%` }} /></div>
              <p style={{ fontWeight: 700, margin: '12px 0 6px', color: 'var(--muted)' }}>{inr(tab === 'this' ? s.lastWeek : s.thisWeek)} ({tab === 'this' ? t('Last week') : t('This week')})</p>
              <div className="bar grey" style={{ height: 14 }}><i style={{ width: `${((tab === 'this' ? s.lastWeek : s.thisWeek) / max) * 100}%` }} /></div>
            </div>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ fontSize: 16 }}>{t('Safety buffer')}</b>
                {data.buffer.change !== 0 && <span className={`badge ${data.buffer.change > 0 ? 'down' : 'up'}`}>{data.buffer.change > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />} {data.buffer.change > 0 ? '+' : '−'}{inr(Math.abs(data.buffer.change))}</span>}
              </div>
              <p style={{ fontWeight: 700, margin: '12px 0 6px' }}>{inr(data.buffer.now)} ({t('Now')})</p>
              <div className="bar" style={{ height: 14 }}><i style={{ width: `${(data.buffer.now / bmax) * 100}%` }} /></div>
              <p style={{ fontWeight: 700, margin: '12px 0 6px', color: 'var(--muted)' }}>{inr(data.buffer.before)} ({t('Before')})</p>
              <div className="bar grey" style={{ height: 14 }}><i style={{ width: `${(data.buffer.before / bmax) * 100}%` }} /></div>
            </div>
            <Feature icon="trophy" tone={improved ? 'green' : 'amber'} title={improved ? t('Great progress!') : t('Keep going!')}
              text={improved ? t('You stayed within your spending limit and increased your safety buffer. Keep going!') : data.limit ? t('Your plan is set. When your next income arrives, Sahaay will add to your buffer and keep non-essential spending under {a} for 2 days.', { a: inr(data.limit) }) : t('Your plan is set. When your next income arrives, Sahaay will add to your buffer.')} />
          </>
        )}
      </div>
      <div className="footer"><Btn variant="outline" onClick={() => nav('/')}>{t('Back to Home')}</Btn></div>
    </Screen>
  );
}
