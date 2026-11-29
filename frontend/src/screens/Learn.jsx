// Journey 5 — Learn As You Go
import { useState } from 'react';
import { useNavigate, useParams, Link, Navigate } from 'react-router-dom';
import { Play, ArrowRight, Check, ChevronRight, BookOpen } from 'lucide-react';
import { useApp, useLoad, useT } from '../store.jsx';
import { api } from '../api.js';
import { Screen, AppHeader, TopBar, Illus, Btn, Bubble, Feature, Loading, ErrorBox } from '../ui.jsx';

export function Topics() {
  const t = useT();
  const { data, error } = useLoad('/learn/topics');
  return (
    <Screen nav="learn">
      <div className="scroll">
        <h1 className="title" style={{ marginTop: 14 }}>{t('Learn')}</h1>
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <>
            <div className="card">
              <b style={{ fontSize: 16 }}>{t('Your Learning Progress')}</b>
              <div className="bar" style={{ margin: '10px 0 6px' }}><i style={{ width: `${(data.done.length / data.total) * 100}%` }} /></div>
              <div style={{ textAlign: 'right', fontWeight: 700, fontSize: 14 }}>{t('{a} of {b} concepts', { a: data.done.length, b: data.total })}</div>
            </div>
            <div className="section-label">{t('All topics')}</div>
            <div className="stack">
              {data.topics.map((t) => (
                <Link key={t.slug} to={`/learn/${t.slug}`} className="card feature" style={{ alignItems: 'center' }}>
                  <Bubble name={t.done ? 'check' : 'book'} />
                  <div className="grow"><h3>{t.title}</h3><p>{t.blurb}</p></div>
                  <ChevronRight size={20} />
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}

export function Intro() {
  const t = useT();
  const { slug } = useParams();
  const nav = useNavigate();
  const { data, error } = useLoad(`/learn/${slug}`);
  return (
    <Screen>
      <div className="scroll">
        <AppHeader />
        <ErrorBox msg={error} />
        {!data ? <Loading /> : (
          <div className="hero">
            <Illus name="divya-phone" width={240} />
            <h1>{data.trigger}</h1>
            <p>{data.triggerText}</p>
          </div>
        )}
      </div>
      <div className="footer">
        <Btn onClick={() => nav(`/learn/${slug}/1`)} disabled={!data}><Play size={18} fill="#fff" /> {t('Learn in 2 minutes')}</Btn>
        <Btn variant="outline" onClick={() => nav(-1)}>{t('Skip for now')}</Btn>
      </div>
    </Screen>
  );
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function Step() {
  const t = useT();
  const { slug, step } = useParams();
  const n = Number(step);
  const nav = useNavigate();
  const { refresh } = useApp();
  const { data: L, error } = useLoad(`/learn/${slug}`);
  const [picked, setPicked] = useState(null);
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const next = () => nav(`/learn/${slug}/${n + 1}`);
  if (!(n >= 1 && n <= 5)) return <Navigate to={`/learn/${slug}`} replace />;

  const complete = async () => {
    setBusy(true);
    const p = await api(`/learn/${slug}/complete`, { method: 'POST', body: { addToPlan: true } });
    setProgress(p); refresh(); setBusy(false); next();
  };

  let body = null; let footer = null; let title = null;
  if (L) {
    if (n === 1) {
      title = <>{L.title.replace('?', '')}<br /></>;
      body = (
        <>
          <div className="illus-card"><Illus name={L.illustration} width={230} /></div>
          <p style={{ fontSize: 18, lineHeight: 1.5, fontWeight: 600, margin: '22px 8px 0' }}>{L.explain}</p>
        </>
      );
      footer = <Btn onClick={next}>{t('Next')} <ArrowRight size={20} /></Btn>;
    } else if (n === 2) {
      title = <>{t('A Real-Life Example')}<br />{t('(Like Yours)')}</>;
      body = (
        <>
          <div style={{ display: 'flex', gap: 10, alignItems: 'stretch' }}>
            <div className="card" style={{ padding: 6, flex: '0 0 46%', display: 'grid', placeItems: 'center' }}><Illus name="rohit" width={140} /></div>
            <div className="card tone-purple" style={{ marginTop: 0, fontWeight: 600, fontSize: 15.5, lineHeight: 1.45, display: 'flex', alignItems: 'center' }}>{L.example.bubble}</div>
          </div>
          <div className="card tone-purple" style={{ marginTop: 12, fontSize: 17, lineHeight: 1.5, fontWeight: 600, padding: 18 }}>{L.example.text}</div>
        </>
      );
      footer = <Btn onClick={next}>{t('Next')} <ArrowRight size={20} /></Btn>;
    } else if (n === 3) {
      title = t('Let’s Check!');
      const right = picked === L.quiz.answer;
      body = (
        <>
          <p style={{ fontSize: 17, fontWeight: 600, marginBottom: 14 }}>{L.quiz.q}</p>
          {L.quiz.options.map((o, i) => (
            <button key={o} className={`quiz-opt ${picked === i ? (i === L.quiz.answer ? 'picked' : 'wrong') : ''}`} onClick={() => setPicked(i)}>
              <span className="letter">{LETTERS[i]}</span><span style={{ flex: 1 }}>{o}</span>
              {picked === i && i === L.quiz.answer && <span className="check"><Check size={15} strokeWidth={3.5} /></span>}
            </button>
          ))}
          {picked !== null && (
            <div style={{ marginTop: 14 }}>
              <Feature icon={right ? 'check' : 'alert'} tone={right ? 'green' : 'red'} title={right ? t('Correct!') : t('Not quite – try again')} text={right ? L.quiz.why : t('Think about what the money is meant for.')} />
            </div>
          )}
        </>
      );
      footer = <Btn onClick={next} disabled={!right}>{t('Next')} <ArrowRight size={20} /></Btn>;
    } else if (n === 4) {
      title = t('How it helps you');
      body = (
        <div className="stack">
          {L.benefits.map((b) => <Feature key={b.title} icon={b.icon} tone="purple" title={b.title} text={b.text} />)}
          <Feature icon="bulb" tone="amber" title={<span style={{ fontWeight: 600, fontSize: 16 }}>{L.inYourPlan}</span>} />
        </div>
      );
      footer = <Btn onClick={complete} disabled={busy}>{busy ? t('Saving…') : <>{t('Add to My Plan')} <Check size={20} /></>}</Btn>;
    } else {
      const p = progress || L.progress;
      body = (
        <>
          <Illus name="trophy" width={210} />
          <h1 className="success-title" style={{ marginTop: 4 }}>{t('You’re learning')}<br />{t('and taking action! 🎉')}</h1>
          <div className="card" style={{ marginTop: 18 }}>
            <b>{t('Your Learning Progress')}</b>
            <div className="bar" style={{ margin: '10px 0 6px' }}><i style={{ width: `${(p.done.length / p.total) * 100}%` }} /></div>
            <div style={{ textAlign: 'right', fontWeight: 700, fontSize: 14 }}>{t('{a} of {b} concepts', { a: p.done.length, b: p.total })}</div>
          </div>
          {p.next && (
            <>
              <b style={{ display: 'block', margin: '14px 0 8px' }}>{t('Next up (when relevant)')}</b>
              <Link to={`/learn/${p.next.slug}`} className="card feature" style={{ alignItems: 'center' }}><Bubble name="coins" /><div className="grow"><h3>{p.next.title}</h3><p>{p.next.blurb}</p></div><ChevronRight size={20} /></Link>
            </>
          )}
        </>
      );
      footer = <Btn variant="outline" onClick={() => nav('/learn')}><BookOpen size={20} /> {t('Explore All Topics')}</Btn>;
    }
  }

  return (
    <Screen>
      <div className="scroll">
        <TopBar title={title} steps={n <= 4 ? 4 : undefined} step={n} back={n === 1 ? `/learn/${slug}` : `/learn/${slug}/${n - 1}`} />
        <ErrorBox msg={error} />
        {!L ? <Loading /> : body}
      </div>
      {L && <div className="footer">{footer}</div>}
    </Screen>
  );
}
