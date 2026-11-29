// Journey 3 — Can I Afford This?
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Scale, CalendarDays, ArrowRight, Pencil, Check, X, TriangleAlert, ChevronRight } from 'lucide-react';
import { useApp, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Celebrate, Loading, ErrorBox } from '../ui.jsx';

const isHeadphones = (s) => /head ?phone|earphone|earbud/i.test(s || '');

export function Start() {
  const t = useT();
  const nav = useNavigate();
  return (
    <Screen>
      <div className="scroll">
        <AppHeader />
        <div className="hero">
          <Illus name="divya-headphones" width={260} />
          <h1>{t('Thinking of a purchase?')}</h1>
          <p>{t('Let’s check if it fits in your current plan and how it will affect your other needs.')}</p>
        </div>
      </div>
      <div className="footer">
        <Btn onClick={() => nav('/afford/details')}><Search size={20} /> {t('Check affordability')}</Btn>
        <Btn variant="outline" onClick={() => nav('/afford/details?compare=1')}><Scale size={20} /> {t('Compare options')}</Btn>
        <Btn variant="outline" onClick={() => nav('/goals/new')}><CalendarDays size={20} /> {t('Plan for later')}</Btn>
      </div>
    </Screen>
  );
}

export function Details() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft } = useApp();
  const d = draft.afford || { item: t('Headphones'), price: '1500', payment: 'full', need: 'want' };
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (patch) => setDraft('afford', { ...d, ...patch });
  const PAY = [['full', t('Pay now (full amount)')], ['emi', t('EMI / Pay in parts')], ['unsure', t('Not sure')]];
  const check = async () => {
    setBusy(true); setErr(null);
    try {
      const res = await api('/afford/check', { method: 'POST', body: { ...d, price: Number(d.price) } });
      setDraft('affordResult', res); nav('/afford/picture');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Tell us about it')} back="/afford" />
        <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ width: 84, height: 76, borderRadius: 16, background: 'var(--lav)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            {isHeadphones(d.item) ? <Illus name="headphones" width={60} /> : <Bubble name="bag" size="lg" />}
          </div>
          {editing ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input className="input" style={{ height: 42 }} value={d.item} onChange={(e) => set({ item: e.target.value })} placeholder={t('What is it?')} autoFocus />
              <div className="input-wrap"><span className="prefix">₹</span><input className="input" style={{ height: 42 }} inputMode="numeric" value={d.price} onChange={(e) => set({ price: e.target.value.replace(/\D/g, '') })} placeholder={t('Price')} /></div>
            </div>
          ) : (
            <div style={{ flex: 1 }}><b style={{ fontSize: 17 }}>{d.item || 'Item'}</b><div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>{inr(d.price)}</div></div>
          )}
          <button aria-label={t('Edit')} onClick={() => setEditing((x) => !x)}>{editing ? <Check size={22} color="var(--green)" /> : <Pencil size={20} />}</button>
        </div>
        <div className="field-label">{t('How do you want to pay?')}</div>
        {PAY.map(([k, l]) => (
          <button key={k} className={`radio ${d.payment === k ? 'on' : ''}`} onClick={() => set({ payment: k })}>
            <span className="dot">{d.payment === k && <Check size={14} color="#fff" strokeWidth={3.5} />}</span>{l}
          </button>
        ))}
        <div className="field-label" style={{ textAlign: 'center', fontSize: 18 }}>{t('Is it a need or a want?')}</div>
        <div className="seg soft">
          <button className={d.need === 'need' ? 'on' : ''} onClick={() => set({ need: 'need' })}><b>{t('Need')}</b><small>{t('(Work / study)')}</small></button>
          <button className={d.need === 'want' ? 'on' : ''} onClick={() => set({ need: 'want' })}><b>{t('Want')}</b><small>{t('(Personal use)')}</small></button>
        </div>
        <ErrorBox msg={err} />
      </div>
      <div className="footer"><Btn onClick={check} disabled={busy || !d.item || !d.price}>{busy ? t('Checking…') : <>{t('Check for me')} <ArrowRight size={20} /></>}</Btn></div>
    </Screen>
  );
}

export function Picture() {
  const t = useT();
  const nav = useNavigate();
  const { draft } = useApp();
  const r = draft.affordResult;
  if (!r) return <Screen><div className="scroll"><TopBar back="/afford/details" /><Loading text={t('Tell us about the purchase first')} /></div></Screen>;
  const p = r.picture;
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your current picture')} back="/afford/details" />
        <div className="stack">
          <div className="card feature" style={{ alignItems: 'center' }}><Bubble name="wallet" size="lg" /><div className="grow"><p style={{ margin: 0 }}>{t('Money available now')}</p><div className="big" style={{ fontSize: 26 }}>{inr(p.available)}</div></div></div>
          <div className="card feature" style={{ alignItems: 'center' }}><Bubble name="calendar" size="lg" /><div className="grow"><p style={{ margin: 0 }}>{t('Upcoming expenses')}</p><div className="big" style={{ fontSize: 26 }}>{inr(p.upcoming.amount)}</div><p style={{ marginTop: 0, textTransform: 'none' }}>{p.upcoming.label}</p></div></div>
          {p.goal && (
            <div className="card feature" style={{ alignItems: 'center' }}><Bubble name="sprout" size="lg" />
              <div className="grow"><p style={{ margin: 0 }}>{t('Your goals')}</p><div className="big" style={{ fontSize: 26 }}>{inr(p.goal.target)}</div><p style={{ marginTop: 0 }}>({p.goal.name})</p>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 }}><div className="bar green" style={{ flex: 1 }}><i style={{ width: `${p.goal.pct}%` }} /></div><small style={{ fontWeight: 800 }}>{p.goal.pct}%</small></div>
              </div>
            </div>
          )}
          <Feature icon="info" tone="blue" title={<span style={{ fontWeight: 600, fontSize: 15 }}>{r.insight}</span>} />
        </div>
      </div>
      <div className="footer"><Btn onClick={() => nav('/afford/impact')}>{t('See the impact')} <ArrowRight size={20} /></Btn></div>
    </Screen>
  );
}

const STATUS = {
  ok: <Check size={22} color="var(--green)" strokeWidth={3} />,
  warn: <TriangleAlert size={20} color="#f2a000" fill="#ffd98a" />,
  fail: <X size={22} color="var(--red)" strokeWidth={3} />,
};

export function Impact() {
  const t = useT();
  const nav = useNavigate();
  const { draft } = useApp();
  const r = draft.affordResult;
  const [tab, setTab] = useState('buyNow');
  if (!r) return <Screen><div className="scroll"><TopBar back="/afford/details" /><Loading text={t('Tell us about the purchase first')} /></div></Screen>;
  const v = r.impact[tab];
  const pctLeft = Math.max(0, Math.min(100, (v.remaining / r.picture.available) * 100));
  const tone = tab === 'wait' ? 'green' : r.severity === 'ok' ? 'green' : r.severity === 'warn' ? 'red' : 'red';
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Here’s the impact')} back="/afford/picture" />
        <div className="toggle"><button className={tab === 'buyNow' ? 'on' : ''} onClick={() => setTab('buyNow')}>{t('If you buy now')}</button><button className={tab === 'wait' ? 'on' : ''} onClick={() => setTab('wait')}>{t('If you wait')}</button></div>
        <h3 style={{ fontSize: 19, fontWeight: 900, margin: '18px 0 10px' }}>{tab === 'buyNow' ? t('After buying for {a}', { a: inr(r.price) }) : t('If you wait and keep your plan')}</h3>
        <div className="bar green" style={{ height: 22, borderRadius: 12 }}><i style={{ width: `${pctLeft}%`, borderRadius: 12 }} /></div>
        <p style={{ fontWeight: 700, margin: '8px 0 12px' }}>{t('Remaining money:')} <b>{inr(v.remaining)}</b></p>
        <div className="list">
          {v.rows.map((x) => (
            <div className="row" key={x.key}><Bubble name={x.icon} /><div className="lbl"><b>{x.label}</b>{x.sub && <small>{x.sub}</small>}</div><div className="amt" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{inr(x.amount)} {STATUS[x.status]}</div></div>
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          <Feature icon={tone === 'green' ? 'check' : 'alert'} tone={tone} title={<span style={{ fontWeight: 600, fontSize: 15 }}>{tab === 'wait' ? t('Waiting keeps your essentials, buffer and savings safe.') : r.verdict}</span>} />
        </div>
      </div>
      <div className="footer"><Btn onClick={() => nav('/afford/options')}>{t('See your options')} <ChevronRight size={20} /></Btn></div>
    </Screen>
  );
}

export function Options() {
  const t = useT();
  const nav = useNavigate();
  const { draft, setDraft, refresh } = useApp();
  const r = draft.affordResult;
  const [pick, setPick] = useState(r?.recommended);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!r) return <Screen><div className="scroll"><TopBar back="/afford/details" /><Loading text={t('Tell us about the purchase first')} /></div></Screen>;
  const choose = async () => {
    setBusy(true);
    try {
      const res = await api('/afford/decide', { method: 'POST', body: { item: r.item, price: r.price, payment: r.payment, need: r.need, option: pick } });
      setDraft('affordDone', res); refresh(); nav('/afford/done');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const toneFor = { buy_now: 'green', wait: 'purple', emi: undefined };
  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('Your options')} back="/afford/impact" />
        <div className="stack">
          {r.options.map((o) => (
            <Feature key={o.key} icon={o.icon} tone={toneFor[o.key]} title={<>{o.title}{o.key === r.recommended && <span className="tag" style={{ marginLeft: 8, marginTop: 0 }}>{t('Suggested')}</span>}</>} text={o.text} onClick={() => setPick(o.key)}
              className={pick === o.key ? '' : ''}
              right={<span className={`check ${pick === o.key ? '' : 'off'}`}>{pick === o.key && <Check size={15} strokeWidth={3.5} />}</span>} />
          ))}
        </div>
        {r.advice && <p className="muted" style={{ fontWeight: 700, marginTop: 14, textAlign: 'center' }}>{r.advice}</p>}
        <ErrorBox msg={err} />
      </div>
      <div className="footer"><Btn onClick={choose} disabled={!pick || busy}>{busy ? t('Saving…') : <>{t('Choose an option')} <ArrowRight size={20} /></>}</Btn></div>
    </Screen>
  );
}

export function Done() {
  const t = useT();
  const nav = useNavigate();
  const { draft, toast } = useApp();
  const d = draft.affordDone;
  return (
    <Screen>
      <div className="scroll">
        <TopBar back="/" />
        <Celebrate />
        <h1 className="success-title">{d?.title || 'Plan updated!'}</h1>
        <p className="success-text">{d?.message}</p>
        <div className="card" style={{ padding: '14px 4px 4px' }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, padding: '0 12px 6px' }}>{t('What happens now?')}</h3>
          {(d?.lines || []).map((l) => <div key={l.text} className="row"><Bubble name={l.icon} size="sm" /><div className="lbl"><b style={{ fontWeight: 700 }}>{l.text}</b></div></div>)}
        </div>
      </div>
      <div className="footer"><Btn variant="outline" onClick={() => { toast('Added to your plan'); nav('/'); }}><CalendarDays size={20} /> {t('Add to my plan')}</Btn></div>
    </Screen>
  );
}
