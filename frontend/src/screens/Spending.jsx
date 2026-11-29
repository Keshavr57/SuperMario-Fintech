// Journey 4 — Understand My Spending
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ChartColumnIncreasing, CalendarDays, Lightbulb, ArrowUp, ArrowDown, ChevronRight, Play } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Loading, ErrorBox, GoalArt } from '../ui.jsx';

const CAT = {
  food: { icon: 'coins', color: '#8fb7f4' },
  travel: { icon: 'car', color: '#c7a6f6' },
  bills: { icon: 'bolt', color: '#f6cd6a' },
  shopping: { icon: 'bag', color: '#f5a5a0' },
  others: { icon: 'dots', color: '#a98af0' },
};

export function Start() {
  const t = useT();
  const nav = useNavigate();
  return (
    <Screen>
      <div className="scroll">
        <AppHeader />
        <div className="hero">
          <Illus name="divya-phone" width={240} />
          <h1>{t('Let’s look at your')}<br />{t('spending this month')}</h1>
          <p>{t('See where your money went, what it means, and how you can manage it better.')}</p>
        </div>
      </div>
      <div className="footer">
        <Btn onClick={() => nav('/spending/breakdown')}><ChartColumnIncreasing size={20} /> {t('Show My Spending')}</Btn>
        <Btn variant="outline" onClick={() => nav('/spending/meaning')}><CalendarDays size={20} /> {t('Monthly Insight')}</Btn>
        <Btn variant="outline" onClick={() => nav('/spending/plan')}><Lightbulb size={20} /> {t('Spending Tips')}</Btn>
      </div>
    </Screen>
  );
}

export function Breakdown() {
  const t = useT();
  const nav = useNavigate();
  const { data, error } = useLoad('/spending/summary');
  let acc = 0;
  const stops = (data?.categories || []).map((c) => {
    const from = acc; acc += data.total ? (c.amount / data.total) * 360 : 0;
    return `${CAT[c.key].color} ${from}deg ${acc}deg`;
  }).join(', ');
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Spending This Month')} back="/spending" />
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <>
            <div className="center">
              <b style={{ fontSize: 17 }}>{t('Total spent')}</b>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center', marginTop: 2 }}>
                <span className="big">{inr(data.total)}</span>
                {data.change !== 0 && <span className={`badge ${data.change > 0 ? 'up' : 'down'}`}>{data.change > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{Math.abs(data.change)}%</span>}
              </div>
              <p className="muted" style={{ fontWeight: 700 }}>{t('vs. last month')} ({inr(data.lastTotal)})</p>
            </div>
            <div className="donut" style={{ background: data.total ? `conic-gradient(${stops})` : '#eee' }}>
              <div className="mid"><span className="big" style={{ fontSize: 28 }}>{inr(data.total)}</span><span style={{ fontWeight: 700, fontSize: 16 }}>{t('Total Spent')}</span></div>
            </div>
            <div className="list">
              {data.categories.map((c) => (
                <div className="row" key={c.key}>
                  <Bubble name={CAT[c.key].icon} size="sm" />
                  <div className="lbl"><b style={{ fontWeight: 700 }}>{c.label}</b></div>
                  <span style={{ fontWeight: 700, width: 44, textAlign: 'right' }}>{c.pct}%</span>
                  <div className="amt" style={{ width: 72 }}>{inr(c.amount)}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="footer"><Btn onClick={() => nav('/spending/patterns')} disabled={!data}>{t('See my patterns')} <ChevronRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Patterns() {
  const t = useT();
  const nav = useNavigate();
  const { data, error } = useLoad('/spending/patterns');
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Spending Patterns')} back="/spending/breakdown" />
        <ErrorBox msg={error} />
        {!data ? <Loading text={t('Looking at your patterns…')} /> : (
          <div className="stack">
            {data.map((p) => <Feature key={p.title} icon={p.icon} tone={p.tone} title={p.title} text={p.text} className="pattern" />)}
          </div>
        )}
      </div>
      <div className="footer"><Btn onClick={() => nav('/spending/meaning')} disabled={!data}>{t('What does this mean?')} <ChevronRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Meaning() {
  const t = useT();
  const nav = useNavigate();
  const { data, error } = useLoad('/spending/meaning');
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('What Does This Mean?')} back="/spending/patterns" />
        <Illus name="scale" width={250} />
        <ErrorBox msg={error} />
        {!data ? <Loading text={t('Thinking…')} /> : (
          <>
            <div className="card tone-purple" style={{ marginTop: 10, fontSize: 17, lineHeight: 1.5, fontWeight: 600, padding: 18 }}>{data.summary}</div>
            <div className="card feature" style={{ marginTop: 12 }}>
              <Bubble name="target" size="sm" tone="white" />
              <div className="grow"><h3 style={{ fontSize: 19 }}>{t('Key takeaway')}</h3><p style={{ fontSize: 15.5 }}>{data.takeaway}</p></div>
            </div>
          </>
        )}
      </div>
      <div className="footer"><Btn onClick={() => nav('/spending/plan')} disabled={!data}>{t('Get my plan')} <ChevronRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Plan() {
  const t = useT();
  const nav = useNavigate();
  const { toast, refresh } = useApp();
  const { data, error } = useLoad('/spending/plan');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const apply = async () => {
    setBusy(true);
    try { await api('/spending/apply', { method: 'POST', body: { limit: data.limit } }); refresh(); toast('Plan applied'); nav('/spending/track'); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your Personalised Plan')} back="/spending/meaning" />
        <ErrorBox msg={error || err} />
        {!data ? <Loading /> : (
          <div className="stack">
            {data.items.map((i) => i.to ? (
              <Link key={i.key} to={i.to} className="card feature" style={{ alignItems: 'center' }}>
                <Bubble name={i.icon} />
                <div className="grow"><h3>{i.title}</h3><span className="tag"><Play size={11} fill="currentColor" /> {i.text}</span></div>
                <ChevronRight size={20} />
              </Link>
            ) : <Feature key={i.key} icon={i.icon} title={i.title} text={i.text} />)}
          </div>
        )}
      </div>
      <div className="footer"><Btn onClick={apply} disabled={!data || busy}>{busy ? t('Applying…') : t('Apply Plan')}</Btn></div>
    </Screen>
  );
}

function LineChart({ months }) {
  const t = useT();
  const W = 260; const H = 130; const pad = 34;
  const max = Math.max(1200, ...months.map((m) => m.shopping));
  const ticks = [max, max * 0.75, max * 0.5, max * 0.25].map((t) => Math.round(t / 100) * 100);
  const x = (i) => pad + (i * (W - pad - 10)) / (months.length - 1);
  const y = (v) => 10 + (1 - v / max) * (H - 20);
  const pts = months.map((m, i) => `${x(i)},${y(m.shopping)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} width="100%">
      <defs><linearGradient id="lf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b48cf5" stopOpacity=".28" /><stop offset="1" stopColor="#b48cf5" stopOpacity="0" /></linearGradient></defs>
      {ticks.map((t) => <g key={t}><text x="0" y={y(t) + 4} fontSize="10" fill="#6b6785" fontWeight="700">₹{t.toLocaleString('en-IN')}</text><line x1={pad} x2={W} y1={y(t)} y2={y(t)} stroke="#f0ebf8" /></g>)}
      <polygon points={`${x(0)},${H - 10} ${pts} ${x(months.length - 1)},${H - 10}`} fill="url(#lf)" />
      <polyline points={pts} fill="none" stroke="#a77ef0" strokeWidth="2.5" />
      {months.map((m, i) => <g key={m.label}><circle cx={x(i)} cy={y(m.shopping)} r="5" fill="#fff" stroke="#9a6bf0" strokeWidth="2.5" /><text x={x(i)} y={H + 18} fontSize="11" fill="#3d3958" fontWeight="700" textAnchor="middle">{m.label}</text></g>)}
    </svg>
  );
}

export function TrackChange() {
  const t = useT();
  const { data, error } = useLoad('/spending/trend');
  const nav = useNavigate();
  const g = data?.goal;
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Track the Change')} back="/spending/plan" />
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <b style={{ fontSize: 17 }}>{t('Shopping spend')}</b>
                <span className={`badge ${data.change > 0 ? 'up' : 'down'}`}>{data.change > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{Math.abs(data.change)}%</span>
              </div>
              <LineChart months={data.months} />
            </div>
            {g && (
              <div className="card">
                <b style={{ fontSize: 17 }}>{t('Your goal progress')}</b>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10 }}>
                  <div style={{ width: 64, height: 56, borderRadius: 14, background: 'var(--pink-bg)', display: 'grid', placeItems: 'center' }}><GoalArt goal={g} size={50} /></div>
                  <div style={{ flex: 1 }}>
                    <b>{g.name}</b>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, margin: '2px 0 6px' }}><span>{inr(g.saved)} / {inr(g.target)}</span><span>{g.pct}%</span></div>
                    <div className="bar"><i style={{ width: `${g.pct}%` }} /></div>
                  </div>
                </div>
              </div>
            )}
            {data.change < 0
              ? <Feature icon="sparkles" tone="green" title={t('Great progress!')} text={t('You’ve reduced shopping by {p}% and are closer to your goal.', { p: Math.abs(data.change) })} />
              : <Feature icon="sparkles" tone="amber" title={data.planApplied ? t('Your plan is active!') : t('Let’s bring this line down')} text={data.limit ? t('Keep shopping under {a} this month and move the rest to your goal. We’ll show the change here.', { a: inr(data.limit) }) : t('Apply your personalised plan to start tracking the change.')} />}
          </>
        )}
      </div>
      <div className="footer"><Btn variant="outline" onClick={() => nav('/')}>{t('Back to Home')}</Btn></div>
    </Screen>
  );
}
