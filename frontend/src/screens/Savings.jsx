// My Savings: bank, FD, RD, insurance, gold, post office, SIP, cash, self-help group – all in one place.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ChevronRight, Trash2, Sparkles } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen, TopBar, Bubble, Btn, Sheet, Loading, ErrorBox } from '../ui.jsx';
import { LOCALE } from '../i18n.js';

const KINDS = ['bank', 'fd', 'rd', 'insurance', 'gold', 'post_office', 'sip', 'cash', 'shg'];
const KIND_LABEL = {
  bank: 'Bank account', fd: 'Fixed deposit (FD)', rd: 'Recurring deposit (RD)', insurance: 'Insurance', gold: 'Gold',
  post_office: 'Post office savings', sip: 'Mutual fund / SIP', cash: 'Cash at home', shg: 'Self-help group / chit',
};
const SHORT = { bank: 'Bank', fd: 'FD', rd: 'RD', insurance: 'Insurance', gold: 'Gold', post_office: 'Post office', sip: 'SIP', cash: 'Cash', shg: 'SHG / chit' };
// which extra fields make sense for each kind
const FIELDS = {
  bank: ['rate'], fd: ['rate', 'maturity_date'], rd: ['rate', 'monthly', 'maturity_date'], insurance: ['monthly', 'cover', 'maturity_date'],
  gold: [], post_office: ['rate', 'maturity_date'], sip: ['monthly'], cash: [], shg: ['monthly'],
};
const COLORS = { bank: '#7fb0f5', fd: '#a98af0', rd: '#5fd0bd', insurance: '#f59ac0', gold: '#f6c64f', post_office: '#f39a9c', sip: '#6fd18a', cash: '#f8b66a', shg: '#c3a6f7', sahaay: '#7c3aed' };

function SavingSheet({ open, onClose, item, onSaved }) {
  const t = useT();
  const [f, setF] = useState(item || { kind: 'fd', name: '', amount: '', rate: '', monthly: '', cover: '', maturity_date: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const numIn = (k) => <input className="input" inputMode="decimal" value={f[k] ?? ''} onChange={(e) => set(k, e.target.value.replace(/[^\d.]/g, ''))} />;
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = { ...f, name: f.name || t(KIND_LABEL[f.kind]) };
      if (item?.id) await api(`/savings/${item.id}`, { method: 'PUT', body }); else await api('/savings', { method: 'POST', body });
      onSaved(); onClose();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => { await api(`/savings/${item.id}`, { method: 'DELETE' }); onSaved(); onClose(); };
  const fields = FIELDS[f.kind] || [];
  return (
    <Sheet open={open} onClose={onClose} title={item?.id ? t('Edit saving') : t('Add a saving')}>
      <div className="field-label">{t('What type?')}</div>
      <div className="kind-grid">
        {KINDS.map((k) => (
          <button key={k} className={f.kind === k ? 'on' : ''} onClick={() => set('kind', k)}>
            <Bubble name={k} size="sm" /><span>{t(SHORT[k])}</span>
          </button>
        ))}
      </div>
      <div className="field-label">{t('Name')}</div>
      <input className="input" value={f.name} placeholder={t(KIND_LABEL[f.kind])} onChange={(e) => set('name', e.target.value)} />
      <div className="field-label">{f.kind === 'insurance' ? t('Money paid in so far (optional)') : t('How much is in it now?')}</div>
      <div className="input-wrap"><span className="prefix">₹</span>{numIn('amount')}</div>
      {fields.includes('rate') && <><div className="field-label">{t('Interest % per year')}</div>{numIn('rate')}</>}
      {fields.includes('monthly') && <><div className="field-label">{f.kind === 'insurance' ? t('Premium per month') : t('Monthly deposit')}</div><div className="input-wrap"><span className="prefix">₹</span>{numIn('monthly')}</div></>}
      {fields.includes('cover') && <><div className="field-label">{t('Cover amount')}</div><div className="input-wrap"><span className="prefix">₹</span>{numIn('cover')}</div></>}
      {fields.includes('maturity_date') && <><div className="field-label">{t('Matures on')}</div><input className="input" type="date" value={f.maturity_date || ''} onChange={(e) => set('maturity_date', e.target.value)} /></>}
      <ErrorBox msg={err} />
      <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
        {item?.id && <Btn variant="outline" style={{ width: 64 }} onClick={remove} aria-label={t('Delete')}><Trash2 size={20} /></Btn>}
        <Btn onClick={save} disabled={busy}>{busy ? t('Saving…') : t('Save')}</Btn>
      </div>
    </Sheet>
  );
}

export default function Savings() {
  const t = useT();
  const { lang, refresh } = useApp();
  const { data, error, reload } = useLoad('/savings');
  const [edit, setEdit] = useState(null);
  const fmtDate = (d) => new Date(d + 'T00:00').toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short', year: 'numeric' });

  const parts = data ? [
    ...Object.entries(data.byKind).map(([k, v]) => ({ k, v, label: t(SHORT[k]) })),
    { k: 'sahaay', v: data.inSahaay.reduce((a, b) => a + b.amount, 0), label: t('In Sahaay') },
  ].filter((p) => p.v > 0) : [];
  const sumParts = parts.reduce((a, b) => a + b.v, 0) || 1;

  return (
    <Screen>
      <div className="scroll">
        <TopBar title={t('My Savings')} back="/" />
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <>
            <div className="hero-card">
              <small>{t('Total savings')}</small>
              <div className="big" style={{ color: '#fff', fontSize: 36 }}>{inr(data.total)}</div>
              <div className="stackbar">{parts.map((p) => <i key={p.k} style={{ width: `${(p.v / sumParts) * 100}%`, background: COLORS[p.k] }} />)}</div>
              <div className="legend">{parts.map((p) => <span key={p.k}><i style={{ background: COLORS[p.k] }} />{p.label} {inr(p.v)}</span>)}</div>
            </div>

            <div className="stat-row" style={{ marginTop: 12 }}>
              <div className="stat"><small>{t('Easy to use')}</small><b>{inr(data.liquid)}</b></div>
              <div className="stat"><small>{t('Insurance cover')}</small><b style={{ color: data.insuranceCover ? 'var(--pink)' : 'var(--muted)' }}>{data.insuranceCover ? inr(data.insuranceCover) : t('None')}</b></div>
            </div>

            <div className="card feature tone-purple" style={{ marginTop: 12 }}>
              <span className="bubble b-white"><Sparkles size={20} color="#7c3aed" /></span>
              <div className="grow"><h3>{t('Sahaay AI tip')}</h3><p>{data.tip}</p></div>
            </div>

            {data.nextMaturity && (
              <div className="card feature tone-amber" style={{ marginTop: 12, alignItems: 'center' }}>
                <Bubble name="calendar" tone="white" />
                <div className="grow"><h3>{data.nextMaturity.name}</h3><p>{t('Matures in {n} days', { n: data.nextMaturity.maturesInDays })} · {inr(data.nextMaturity.amount)}</p></div>
              </div>
            )}

            <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {t('Your savings')}
              <button className="link" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 15 }} onClick={() => setEdit({})}><Plus size={18} /> {t('Add')}</button>
            </div>
            <div className="list">
              {data.items.length === 0 && <div className="row"><div className="lbl"><small>{t('No savings added yet.')}</small></div></div>}
              {data.items.map((s) => (
                <button key={s.id} className="row clickable" style={{ width: '100%', textAlign: 'left' }} onClick={() => setEdit({ ...s, maturity_date: s.maturity_date || '' })}>
                  <Bubble name={s.kind} />
                  <div className="lbl">
                    <b>{s.name}</b>
                    <small>
                      {s.kindLabel}
                      {s.rate ? ` · ${s.rate}%` : ''}
                      {s.monthly ? ` · ${inr(s.monthly)}/${t('month')}` : ''}
                      {s.cover ? ` · ${t('cover')} ${inr(s.cover)}` : ''}
                      {s.maturity_date ? ` · ${t('till')} ${fmtDate(s.maturity_date)}` : ''}
                    </small>
                  </div>
                  <div className="amt">{s.kind === 'insurance' && !s.amount ? '—' : inr(s.amount)}{s.yearlyInterest ? <small>+{inr(s.yearlyInterest)}/{t('yr')}</small> : null}</div>
                </button>
              ))}
            </div>

            <div className="section-label">{t('Saved inside Sahaay')}</div>
            <div className="list">
              {data.inSahaay.map((s) => {
                const row = <><Bubble name={s.kind} /><div className="lbl"><b>{s.name}</b></div><div className="amt">{inr(s.amount)}</div>{s.goalId && <ChevronRight size={18} />}</>;
                return s.goalId ? <Link key={s.name} to={`/goals/${s.goalId}`} className="row clickable">{row}</Link> : <div key={s.name} className="row">{row}</div>;
              })}
            </div>
            {data.monthlyCommit > 0 && <p className="muted center" style={{ fontWeight: 700, margin: '14px 0 4px' }}>{t('You put {a} every month into deposits, SHG and insurance.', { a: inr(data.monthlyCommit) })}</p>}
          </>
        )}
      </div>
      <div className="footer"><Btn onClick={() => setEdit({})}><Plus size={20} /> {t('Add a saving')}</Btn></div>
      {edit && <SavingSheet open item={edit.kind ? edit : null} onClose={() => setEdit(null)} onSaved={() => { reload(); refresh(); }} />}
    </Screen>
  );
}
