import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api, inr } from '../api.js';
import { LOCALE } from '../i18n.js';
import { Screen, Bubble, Btn, Sheet, Loading, ErrorBox } from '../ui.jsx';

const CATS = [
  ['food', 'Food', 'coins'],
  ['travel', 'Travel', 'car'],
  ['bills', 'Bills', 'bolt'],
  ['shopping', 'Shopping', 'bag'],
  ['others', 'Others', 'dots'],
];
const CAT_LABEL = { food: 'Food', travel: 'Travel', bills: 'Bills', shopping: 'Shopping', others: 'Others', income: 'Income' };
const ICON_FOR = { food: 'coins', travel: 'car', bills: 'bolt', shopping: 'bag', others: 'dots', income: 'wallet' };

export function AddExpenseSheet({ open, onClose, onSaved }) {
  const t = useT();
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState('food');
  const [note, setNote] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api('/expenses', { method: 'POST', body: { amount: Number(amount), category: cat, note: note || null } });
      setAmount(''); setNote(''); onSaved?.(); onClose();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('Add an expense')}>
      <div className="field-label">{t('How much did you spend?')}</div>
      <div className="input-wrap"><span className="prefix">₹</span><input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} placeholder="0" autoFocus /></div>
      <div className="field-label">{t('On what?')}</div>
      <div className="cat-chips">{CATS.map(([k, l]) => <button key={k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{t(l)}</button>)}</div>
      <div className="field-label">{t('Note (optional)')}</div>
      <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('e.g. Vegetables')} />
      <ErrorBox msg={err} />
      <div style={{ marginTop: 18 }}><Btn onClick={save} disabled={!amount || busy}>{busy ? t('Saving…') : t('Save expense')}</Btn></div>
    </Sheet>
  );
}

export default function Track() {
  const t = useT();
  const { state, refresh, toast, lang } = useApp();
  const tx = useLoad('/transactions?limit=40');
  const [open, setOpen] = useState(false);

  return (
    <Screen nav="track">
      <div className="scroll">
        <h1 className="title" style={{ marginTop: 14 }}>{t('Track')}</h1>
        {!state ? <Loading /> : (
          <>
            <div className="stat-row">
              <div className="stat"><small>{t('Available now')}</small><b>{inr(state.user.balance)}</b></div>
              <div className="stat"><small>{t('Spent this month')}</small><b>{inr(state.monthSpent)}</b></div>
            </div>
            <div className="stack" style={{ marginTop: 12 }}>
              <Link to="/spending/breakdown" className="card feature" style={{ alignItems: 'center' }}>
                <Bubble name="chart" /><div className="grow"><h3>{t('Your spending this month')}</h3><p>{t('See categories and changes')}</p></div><ChevronRight size={20} />
              </Link>
              <Link to="/spending/patterns" className="card feature" style={{ alignItems: 'center' }}>
                <Bubble name="bulb" /><div className="grow"><h3>{t('Your spending patterns')}</h3><p>{t('What Sahaay noticed')}</p></div><ChevronRight size={20} />
              </Link>
            </div>
            <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {t('Recent activity')}
              <button className="link" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 15 }} onClick={() => setOpen(true)}><Plus size={18} /> {t('Add expense')}</button>
            </div>
            {tx.loading && !tx.data ? <Loading /> : (
              <div className="list">
                {(tx.data || []).map((x) => (
                  <div key={x.id} className="row">
                    <Bubble name={ICON_FOR[x.category] || 'dots'} size="sm" />
                    <div className="lbl"><b>{x.note || t(CAT_LABEL[x.category] || 'Others')}</b><small>{new Date(x.occurred_at).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short' })} · {t(CAT_LABEL[x.category] || 'Others')}</small></div>
                    <div className="amt" style={{ color: x.type === 'income' ? 'var(--green)' : undefined }}>{x.type === 'income' ? '+' : '−'}{inr(x.amount)}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <AddExpenseSheet open={open} onClose={() => setOpen(false)} onSaved={() => { tx.reload(); refresh(); toast('Expense added'); }} />
    </Screen>
  );
}
