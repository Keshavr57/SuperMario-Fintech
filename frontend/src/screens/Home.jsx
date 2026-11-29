import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useApp, useT } from '../store.jsx';
import { inr } from '../api.js';
import { Screen, AppHeader, Illus, Bubble, GoalArt, Loading } from '../ui.jsx';
import { MiniOrb } from '../ai.jsx';

const TILES = [
  { to: '/income', icon: 'wallet', title: 'Got some money?', text: 'Plan it the moment it arrives' },
  { to: '/delay', icon: 'calendar', title: 'Income delayed?', text: 'Update your plan and stay in control' },
  { to: '/afford', icon: 'bag', title: 'Can I afford this?', text: 'See the real impact before buying' },
  { to: '/spending', icon: 'chart', title: 'My spending', text: 'Where your money went this month' },
  { to: '/learn', icon: 'book', title: 'Learn in 2 min', text: 'Money ideas in simple words' },
  { to: '/goals', icon: 'target', title: 'My goals', text: 'Save step by step' },
];

export default function Home() {
  const t = useT();
  const { state, refresh } = useApp();
  useEffect(() => { refresh(); }, [refresh]);
  const goal = state?.activeGoal;

  return (
    <Screen nav="home">
      <div className="scroll">
        <AppHeader />
        {!state ? <Loading /> : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Illus name="divya-phone" width={150} />
              <div>
                <h1 style={{ fontSize: 28, fontWeight: 900 }}>{t('Hi {name}!', { name: state.user.name })}</h1>
                <p className="muted" style={{ fontWeight: 700, marginTop: 4, lineHeight: 1.35 }}>{t('Here’s your money today.')}</p>
              </div>
            </div>

            <Link to="/assistant" className="ai-card" style={{ marginTop: 6 }}>
              <MiniOrb size={58} />
              <div style={{ flex: 1 }}><b>{t('Ask Sahaay AI')}</b><small>{t('Talk in English, Hindi or Marathi. Tell me what you earned or spent, or ask anything.')}</small></div>
              <ChevronRight size={22} />
            </Link>

            <div className="stat-row" style={{ marginTop: 12 }}>
              <div className="stat"><small>{t('Money available')}</small><b>{inr(state.user.balance)}</b></div>
              <div className="stat"><small>{t('Safety buffer')}</small><b style={{ color: 'var(--green)' }}>{inr(state.user.safety_buffer)}</b></div>
            </div>

            <Link to="/guidance" className="card feature tone-pink" style={{ marginTop: 12, alignItems: 'center' }}>
              <Bubble name="sparkles" tone="white" />
              <div className="grow"><h3>{t('Here’s a personalised suggestion for you.')}</h3></div>
              <ChevronRight size={20} />
            </Link>

            {goal && (
              <Link to={`/goals/${goal.id}`} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
                <div style={{ width: 62, height: 54, borderRadius: 14, background: 'var(--pink-bg)', display: 'grid', placeItems: 'center' }}><GoalArt goal={goal} size={54} /></div>
                <div style={{ flex: 1 }}>
                  <b style={{ fontSize: 15, fontWeight: 800 }}>{goal.name}</b>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, margin: '2px 0 6px' }}>
                    <span>{inr(goal.saved)} / {inr(goal.target)}</span><span>{goal.pct}%</span>
                  </div>
                  <div className="bar"><i style={{ width: `${goal.pct}%` }} /></div>
                </div>
              </Link>
            )}

            <Link to="/savings" className="card savings-tile">
              <Bubble name="bank" size="lg" />
              <div style={{ flex: 1 }}><b>{t('My Savings')}</b><small>{t('Bank, FD, RD, insurance, gold & more')}</small></div>
              <ChevronRight size={20} />
            </Link>

            <div className="section-label">{t('What do you want to do?')}</div>
            <div className="home-tiles">
              {TILES.map((x) => (
                <Link key={x.to} to={x.to} className="tile">
                  <Bubble name={x.icon} />
                  <div><b>{t(x.title)}</b><br /><small>{t(x.text)}</small></div>
                </Link>
              ))}
            </div>

            {state.bills.length > 0 && (
              <>
                <div className="section-label">{t('Coming up')}</div>
                <div className="list">
                  {state.bills.slice(0, 4).map((b) => (
                    <div key={b.id} className="row">
                      <Bubble name={b.kind === 'bill' ? 'bolt' : 'loan'} size="sm" />
                      <div className="lbl"><b>{b.name}</b><small>{b.in_days < 0 ? t('{n} days overdue', { n: -b.in_days }) : b.in_days === 0 ? t('Due today') : t(b.in_days === 1 ? 'Due in {n} day' : 'Due in {n} days', { n: b.in_days })}</small></div>
                      <div className="amt">{inr(b.amount)}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}
