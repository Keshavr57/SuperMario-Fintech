// Journey 7 — Track Progress & Goals
import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link, Navigate } from 'react-router-dom';
import { ArrowRight, Target, Check, ChevronRight, CalendarDays } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Loading, ErrorBox, GoalArt, Gauge, Sheet, Ico } from '../ui.jsx';

const PRESETS = [
  { name: 'Sewing machine', icon: 'sewing' },
  { name: 'Course fee', icon: 'course' },
  { name: 'Emergency fund', icon: 'shield' },
  { name: 'New phone', icon: 'phone' },
  { name: 'Something else', icon: 'other' },
];

export function Start() {
  const t = useT();
  const nav = useNavigate();
  const { state } = useApp();
  const [showList, setShowList] = useState(false);
  const goals = state?.goals || [];
  return (
    <Screen nav="goals">
      <div className="scroll">
        <AppHeader />
        <div className="hero">
          <Illus name="divya-goal" width={270} />
          <h1>{t('Let’s work towards')}<br />{t('your goal!')}</h1>
          <p>{t('Whether it’s a sewing machine, a course, or an emergency fund — we’ll help you plan, save, and get there.')}</p>
        </div>
        {showList && (
          <div className="stack" style={{ marginTop: 16 }}>
            {goals.length === 0 && <p className="muted center">{t('No goals yet.')}</p>}
            {goals.map((g) => (
              <Link key={g.id} to={g.status === 'achieved' ? `/goals/${g.id}/achieved` : `/goals/${g.id}`} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div style={{ width: 58, height: 50, borderRadius: 14, background: 'var(--pink-bg)', display: 'grid', placeItems: 'center' }}><GoalArt goal={g} size={46} /></div>
                <div style={{ flex: 1 }}>
                  <b>{g.name}</b> {g.status === 'achieved' && <span className="tag">{t('Achieved')}</span>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 14, margin: '2px 0 6px' }}><span>{inr(g.saved)} / {inr(g.target)}</span><span>{g.pct}%</span></div>
                  <div className="bar"><i style={{ width: `${g.pct}%` }} /></div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
      <div className="footer">
        <Btn onClick={() => nav('/goals/new')}>{t('Set a New Goal')} <ArrowRight size={20} /></Btn>
        <Btn variant="outline" onClick={() => setShowList((x) => !x)}><Target size={20} /> {showList ? t('Hide My Goals') : `${t('My Goals')}${goals.length ? ` (${goals.length})` : ''}`}</Btn>
      </div>
    </Screen>
  );
}

export function New() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft } = useApp();
  const d = draft.newGoal || { preset: 0, name: t('Sewing machine'), icon: 'sewing', target: '5000', months: 2, priority: 'important' };
  const set = (patch) => setDraft('newGoal', { ...d, ...patch });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const custom = PRESETS[d.preset]?.icon === 'other';
  const create = async () => {
    setBusy(true); setErr(null);
    try {
      const p = await api('/goals/preview', { method: 'POST', body: { name: d.name, target: Number(d.target), months: d.months } });
      setDraft('goalPreview', { ...p, icon: d.icon, priority: d.priority }); nav('/goals/plan');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('What’s your goal?')} back="/goals" />
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', left: 10, top: 8, width: 44, height: 40, borderRadius: 12, background: 'var(--pink-bg)', display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
            {d.icon === 'sewing' ? <Illus name="sewing-machine" width={38} /> : <Ico name={d.icon === 'shield' ? 'shield' : d.icon} size={22} />}
          </div>
          <select className="input select" style={{ height: 56, paddingLeft: 66 }} value={d.preset} onChange={(e) => { const i = Number(e.target.value); const p = PRESETS[i]; set({ preset: i, icon: p.icon, name: p.icon === 'other' ? '' : p.name }); }}>
            {PRESETS.map((p, i) => <option key={p.name} value={i}>{t(p.name)}</option>)}
          </select>
        </div>
        {custom && <input className="input" style={{ marginTop: 10 }} placeholder={t('What are you saving for?')} value={d.name} onChange={(e) => set({ name: e.target.value })} autoFocus />}
        <div className="field-label">{t('How much will it cost?')}</div>
        <div className="input-wrap"><span className="prefix">₹</span><input className="input" inputMode="numeric" value={Number(d.target || 0) ? Number(d.target).toLocaleString('en-IN') : ''} onChange={(e) => set({ target: e.target.value.replace(/\D/g, '') })} placeholder="5,000" /></div>
        <div className="field-label">{t('By when do you want to buy it?')}</div>
        <div style={{ position: 'relative' }}>
          <CalendarDays size={22} color="var(--purple)" style={{ position: 'absolute', left: 16, top: 15, pointerEvents: 'none' }} />
          <select className="input select" style={{ paddingLeft: 52 }} value={d.months} onChange={(e) => set({ months: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 9, 12].map((m) => <option key={m} value={m}>{t(m > 1 ? 'In {n} months' : 'In {n} month', { n: m })}</option>)}
          </select>
        </div>
        <div className="field-label">{t('How important is this goal?')}</div>
        <div className="seg">
          {[['essential', t('Essential')], ['important', t('Important')], ['nice', t('Nice to have')]].map(([k, l]) => <button key={k} className={d.priority === k ? 'on' : ''} onClick={() => set({ priority: k })}>{l}</button>)}
        </div>
        <ErrorBox msg={err} />
      </div>
      <div className="footer"><Btn onClick={create} disabled={busy || !d.name || !Number(d.target)}>{busy ? t('Planning…') : <>{t('Create My Plan')} <ArrowRight size={20} /></>}</Btn></div>
    </Screen>
  );
}

export function PlanPreview() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft, refresh } = useApp();
  const p = draft.goalPreview;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!p) return <Navigate to="/goals/new" replace />;
  const start = async () => {
    setBusy(true);
    try {
      const g = await api('/goals', { method: 'POST', body: { name: p.name, target: p.target, months: p.months, priority: p.priority, icon: p.icon } });
      setDraft('newGoal', null); refresh(); nav(`/goals/${g.id}`, { replace: true });
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Savings Plan')} back="/goals/new" />
        <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ width: 110, height: 90, borderRadius: 18, background: 'var(--pink-bg)', display: 'grid', placeItems: 'center' }}><GoalArt goal={p} size={96} /></div>
          <div style={{ fontWeight: 700, lineHeight: 1.5 }}><b style={{ fontSize: 17, fontWeight: 900 }}>{p.name}</b><br />{t('Goal')}: {inr(p.target)}<br />{t('Time')}: {t(p.months > 1 ? '{n} months' : '{n} month', { n: p.months })}</div>
        </div>
        <Feature icon="sparkles" tone={p.fits ? 'pink' : 'amber'} title={p.headline} className="" />
        <div className="list" style={{ marginTop: 12 }}>
          <div className="row"><Bubble name="coins" /><div className="lbl"><b style={{ fontWeight: 700 }}>{t('Save per week')}</b></div><div className="amt">{inr(p.perWeek)}</div></div>
          <div className="row"><Bubble name="calendar" /><div className="lbl"><b style={{ fontWeight: 700 }}>{t('Save per income')}</b><small>{t('(every 2 weeks)')}</small></div><div className="amt">{inr(p.perIncome)}</div></div>
          <div className="row"><Bubble name="shield" /><div className="lbl"><b>{t('Keep a safety buffer')}</b><small>{t('(for emergencies)')}</small></div><div className="amt">{inr(p.buffer)}</div></div>
        </div>
        <Feature icon="bulb" tone="amber" title={<span style={{ fontWeight: 600, fontSize: 15 }}>{p.note}</span>} />
        <ErrorBox msg={err} />
      </div>
      <div className="footer"><Btn onClick={start} disabled={busy}>{busy ? t('Saving…') : <>{t('Start Saving')} <ArrowRight size={20} /></>}</Btn></div>
    </Screen>
  );
}

function SaveSheet({ open, onClose, goal, onSaved }) {
  const t = useT();
  const { state } = useApp();
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && goal) { setAmount(String(goal.upcoming?.amount || goal.perWeek)); setErr(null); } }, [open, goal]);
  const save = async () => {
    setBusy(true); setErr(null);
    try { const g = await api(`/goals/${goal.id}/save`, { method: 'POST', body: { amount: Number(amount) } }); onSaved(g); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('Save for your goal')}>
      <p className="muted" style={{ fontWeight: 700 }}>{t('Available now')}: {inr(state?.user.balance)}</p>
      <div className="field-label">{t('How much do you want to save?')}</div>
      <div className="input-wrap"><span className="prefix">₹</span><input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} autoFocus /></div>
      <div className="cat-chips" style={{ marginTop: 10 }}>{[100, 300, 500, goal?.perIncome].filter(Boolean).map((v) => <button key={v} onClick={() => setAmount(String(v))}>{inr(v)}</button>)}</div>
      <ErrorBox msg={err} />
      <div style={{ marginTop: 18 }}><Btn onClick={save} disabled={busy || !Number(amount)}>{busy ? t('Saving…') : t('Save Now')}</Btn></div>
    </Sheet>
  );
}

export function Progress() {
  const t = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const { data: g, error } = useLoad(`/goals/${id}`);
  if (g?.status === 'achieved') return <Navigate to={`/goals/${id}/achieved`} replace />;
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Progress')} back="/goals" />
        <ErrorBox msg={error} />
        {!g ? <Loading /> : (
          <>
            <Gauge pct={g.pct}><GoalArt goal={g} size={90} /></Gauge>
            <div className="center" style={{ marginTop: -4 }}>
              <div className="big"><b>{inr(g.saved)}</b> <span style={{ fontWeight: 700, fontSize: 24 }}>/ {inr(g.target)}</span></div>
              <p style={{ fontWeight: 700, fontSize: 17 }}>{t('{p}% completed', { p: g.pct })}</p>
            </div>
            <div className="milestones">
              {g.milestones.map((m, i) => {
                const lastReached = g.milestones.filter((x) => x.reached).length - 1;
                const cls = m.reached ? (i === lastReached ? 'cur' : 'done') : '';
                return <div key={m.amount} className={`ms ${cls}`}><i>{m.reached && <Check size={16} strokeWidth={3.5} />}</i>{inr(m.amount)}<small>({t('Week {n}', { n: m.week })})</small></div>;
              })}
            </div>
            <div style={{ marginTop: 18 }}>
              {g.saved === 0
                ? <Feature icon="sprout" tone="purple" title={t('Let’s start saving!')} text={t('Save {a} this week to begin. Small steps add up.', { a: inr(g.perWeek) })} />
                : g.onTrack
                ? <Feature icon="sprout" tone="green" title={t('You’re right on track!')} text={t('You’ve saved {a} in {n} weeks.', { a: inr(g.saved), n: g.savedInWeeks })} />
                : <Feature icon="sprout" tone="amber" title={t('A little behind – you can catch up!')} text={t('Save {a} more to get back on track. You’ve saved {b} in {n} weeks.', { a: inr(g.behindBy), b: inr(g.saved), n: g.savedInWeeks })} />}
            </div>
          </>
        )}
      </div>
      <div className="footer"><Btn onClick={() => nav(`/goals/${id}/track`)} disabled={!g}>{t('Stay on Track')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}

export function StayOnTrack() {
  const t = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const { refresh, toast } = useApp();
  const { data: g, error, reload } = useLoad(`/goals/${id}`);
  const [open, setOpen] = useState(false);
  const days = g?.upcoming?.in_days;
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Stay on Track')} back={`/goals/${id}`} />
        <ErrorBox msg={error} />
        {!g ? <Loading /> : (
          <div className="stack">
            <Feature icon="bell" title={t('Upcoming action')} text={days == null ? t('Save {a} after your next income.', { a: inr(g.upcoming.amount) }) : days === 0 ? t('Save {a} after your next income (today).', { a: inr(g.upcoming.amount) }) : t('Save {a} after your next income (in {n} days).', { a: inr(g.upcoming.amount), n: days })} onClick={() => setOpen(true)} right={<ChevronRight size={20} />} />
            <Feature icon="bolt" title={t('Small tip for you')} text={g.tip} />
            <Link to="/learn/saving-consistency" className="card feature" style={{ alignItems: 'center' }}><Bubble name="book" /><div className="grow"><h3>{t('Learn (2 min)')}</h3><p>{t('How to stay consistent with savings?')}</p></div><ChevronRight size={20} /></Link>
            <Illus name="plant-coins" width={260} style={{ marginTop: 6 }} />
          </div>
        )}
      </div>
      <div className="footer"><Btn onClick={() => setOpen(true)} disabled={!g}>{t('Save Now')} <ArrowRight size={20} /></Btn></div>
      <SaveSheet open={open} onClose={() => setOpen(false)} goal={g} onSaved={(ng) => {
        refresh();
        if (ng.status === 'achieved') nav(`/goals/${id}/achieved`);
        else { toast(t('Saved! {p}% of your goal done', { p: ng.pct })); reload(); nav(`/goals/${id}`); }
      }} />
    </Screen>
  );
}

export function Achieved() {
  const t = useT();
  const { id } = useParams();
  const nav = useNavigate();
  const { data: g, error } = useLoad(`/goals/${id}`);
  return (
    <Screen>
      <div className="scroll">
        <TopBar back="/goals" />
        <h1 className="title" style={{ marginTop: -30 }}>{t('Goal Achieved! 🎉')}</h1>
        <ErrorBox msg={error} />
        {!g ? <Loading /> : (
          <>
            {g.icon === 'sewing' ? <Illus name="goal-achieved" width={240} /> : <Illus name="trophy" width={220} />}
            <h2 className="success-title" style={{ marginTop: 8 }}>{t('You did it!')}</h2>
            <p className="success-text" style={{ fontSize: 18 }}>{t('You’ve saved')} <b>{inr(g.saved)}</b> {t('and reached your goal.')}</p>
            <div className="list">
              <div className="row"><Bubble name="calendar" size="sm" /><div className="lbl"><b style={{ fontWeight: 700 }}>{t('Time taken')}</b></div><div className="amt">{g.stats.timeTaken}</div></div>
              <div className="row"><Bubble name="chart" size="sm" /><div className="lbl"><b style={{ fontWeight: 700 }}>{t('Total saved')}</b></div><div className="amt">{inr(g.saved)}</div></div>
              <div className="row"><Bubble name="target" size="sm" /><div className="lbl"><b style={{ fontWeight: 700 }}>{t('Consistency')}</b></div><div className="amt">{g.stats.consistency}%</div></div>
            </div>
          </>
        )}
      </div>
      <div className="footer"><Btn variant="outline" onClick={() => nav('/goals/new')}>{t('Set Another Goal')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}
