import { useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  House, Zap, ShieldCheck, Sprout, Coins, PiggyBank, ShoppingBag, CalendarDays, Target, Bell, BookOpen, Wallet,
  Utensils, Receipt, ChartColumnIncreasing, Lightbulb, Brain, Check, TriangleAlert, Trophy, Car, Ellipsis, Sparkles,
  Scale, Info, Search, ScrollText, ChevronLeft, User, X, GraduationCap, Smartphone, Package, Flag, Landmark, Lock, Mail, Users, Umbrella, Gem, TrendingUp,
} from 'lucide-react';
import { useApp } from './store.jsx';
import { MiniOrb } from './ai.jsx';
import { inr } from './api.js';

// ---------- illustrations cropped from the design ----------
const files = import.meta.glob('./assets/illustrations/*.png', { eager: true, import: 'default' });
export const ILLUS = Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop().replace('.png', ''), v]));

export function Illus({ name, width = 200, style, className = '' }) {
  return <img className={`illus ${className}`} src={ILLUS[name]} alt="" width={width} style={{ width, ...style }} draggable={false} />;
}

// ---------- icons in the mockup's colour style ----------
const ICON = {
  home: [House, '#f08c00', '#ffcf7a', 'amber'],
  bolt: [Zap, '#f2a000', '#ffd43b', 'amber'],
  shield: [ShieldCheck, '#1f9d55', '#c4f0d3', 'green'],
  sprout: [Sprout, '#22a447', null, 'green'],
  coins: [Coins, '#d99a00', '#ffd65c', 'amber'],
  piggy: [PiggyBank, '#e64d8c', '#ffc6dc', 'pink'],
  bag: [ShoppingBag, '#e64d8c', '#ffbad4', 'pink'],
  calendar: [CalendarDays, '#7c3aed', '#ece2ff', 'purple'],
  target: [Target, '#e5484d', null, 'red'],
  bell: [Bell, '#f2a000', '#ffe08a', 'amber'],
  book: [BookOpen, '#7c3aed', '#efe6ff', 'purple'],
  wallet: [Wallet, '#7c3aed', '#efe6ff', 'purple'],
  food: [Utensils, '#f08c00', null, 'amber'],
  receipt: [Receipt, '#7c3aed', '#efe6ff', 'purple'],
  chart: [ChartColumnIncreasing, '#7c3aed', null, 'purple'],
  bulb: [Lightbulb, '#f2a000', '#ffe27a', 'amber'],
  brain: [Brain, '#e64d8c', '#ffc6dc', 'pink'],
  check: [Check, '#ffffff', null, 'greenSolid'],
  alert: [TriangleAlert, '#e5484d', '#ffd9da', 'red'],
  trophy: [Trophy, '#e9a300', '#ffd65c', 'amber'],
  car: [Car, '#3b82f6', '#cfe0ff', 'blue'],
  dots: [Ellipsis, '#7c3aed', null, 'purple'],
  sparkles: [Sparkles, '#f2a000', '#ffd43b', 'amber'],
  scale: [Scale, '#7c3aed', null, 'purple'],
  info: [Info, '#7c3aed', null, 'purple'],
  search: [Search, '#7c3aed', null, 'purple'],
  loan: [ScrollText, '#7c3aed', '#efe6ff', 'purple'],
  course: [GraduationCap, '#7c3aed', '#efe6ff', 'purple'],
  phone: [Smartphone, '#7c3aed', '#efe6ff', 'purple'],
  other: [Package, '#e64d8c', '#ffc6dc', 'pink'],
  flag: [Flag, '#7c3aed', '#efe6ff', 'purple'],
  bank: [Landmark, '#3b82f6', '#cfe0ff', 'blue'],
  fd: [Lock, '#7c3aed', '#e4d6ff', 'purple'],
  rd: [CalendarDays, '#0f9d8a', '#c9f1e9', 'green'],
  insurance: [Umbrella, '#e64d8c', '#ffc6dc', 'pink'],
  gold: [Gem, '#d99a00', '#ffe08a', 'amber'],
  post_office: [Mail, '#e5484d', '#ffd4d5', 'red'],
  sip: [TrendingUp, '#22a447', null, 'green'],
  cash: [Wallet, '#f08c00', '#ffd79a', 'amber'],
  shg: [Users, '#7c3aed', '#e4d6ff', 'purple'],
  buffer: [ShieldCheck, '#1f9d55', '#c4f0d3', 'green'],
  goal: [Target, '#e5484d', null, 'red'],
};

export function Ico({ name, size = 22, color, stroke = 2.2 }) {
  const [C, c, fill] = ICON[name] || ICON.info;
  return <C size={size} color={color || c} fill={fill || 'none'} strokeWidth={stroke} />;
}

export function Bubble({ name, size = '', tone }) {
  const t = tone || ICON[name]?.[3] || 'purple';
  if (t === 'greenSolid') {
    return <span className={`bubble ${size}`} style={{ background: 'linear-gradient(180deg,#3cc46d,#1f9d55)' }}><Check size={22} color="#fff" strokeWidth={3.2} /></span>;
  }
  return <span className={`bubble ${size} b-${t}`}><Ico name={name} size={size === 'lg' ? 26 : size === 'sm' ? 18 : 22} /></span>;
}

// goal icon: the sewing machine uses the real illustration
export function GoalArt({ goal, size = 56 }) {
  if (goal?.icon === 'sewing') return <Illus name="sewing-machine" width={size} />;
  return <Bubble name={['course', 'phone', 'shield'].includes(goal?.icon) ? goal.icon : 'other'} size={size >= 52 ? 'lg' : ''} />;
}

// ---------- chrome ----------
export function StatusBar({ dark }) {
  return (
    <div className={`statusbar ${dark ? 'dark' : ''}`}>
      <span>9:41</span>
      <span className="sb-icons">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.3-1.4A10.6 10.6 0 0 0 8 .3C5.2.3 2.6 1.4.7 3.2L2 4.6a8.6 8.6 0 0 1 6-2.4Zm0 3.8c1.3 0 2.5.5 3.4 1.3l1.4-1.4A6.8 6.8 0 0 0 8 4c-1.8 0-3.5.7-4.8 1.9l1.4 1.4C5.5 6.5 6.7 6 8 6Zm0 3.7c-.6 0-1.1.2-1.5.6L8 12l1.5-1.7c-.4-.4-.9-.6-1.5-.6Z" /></svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" stroke="currentColor" opacity="0.4" /><rect x="2" y="2" width="20" height="9" rx="2" fill="currentColor" /><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity="0.45" /></svg>
      </span>
    </div>
  );
}

export function LangSwitch() {
  const { lang, setLang } = useApp();
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      {[['en', 'English'], ['hi', 'हिंदी'], ['mr', 'मराठी']].map(([k, l]) => (
        <button key={k} className={lang === k ? 'on' : ''} onClick={() => setLang(k)} aria-pressed={lang === k}>{l}</button>
      ))}
    </div>
  );
}

export function Screen({ children, nav, dark, className = '' }) {
  return (
    <div className={`app ${dark ? 'dark-app' : ''}`}>
      <StatusBar dark={dark} />
      <div className={`langbar ${dark ? 'dark-bar' : ''}`}><LangSwitch /></div>
      <div className={`screen ${dark ? 'dark' : ''} ${className}`} style={dark ? { background: 'none' } : undefined}>{children}</div>
      {nav && <BottomNav active={nav} />}
    </div>
  );
}

export function AppHeader() {
  const { state, setDraft } = useApp();
  const nav = useNavigate();
  const due = state?.reminders?.length || 0;
  return (
    <div className="app-header">
      <Link to="/" className="logo"><LeafLogo /> Sahaay</Link>
      <div className="hdr-actions">
        <button className="icon-btn" aria-label="Reminders / रिमाइंडर" onClick={() => setDraft('sheet', 'reminders')}>
          <Bell size={24} strokeWidth={2.2} />
          {due > 0 && <span className="dot" />}
        </button>
        <button className="avatar" aria-label="Profile" onClick={() => nav('/profile')}><User size={20} fill="currentColor" /></button>
      </div>
    </div>
  );
}

export const LeafLogo = ({ size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32"><path fill="#7c3aed" d="M28 4C14 4 5 10 5 20c0 3 1 5 2 7 1-6 6-12 14-15-6 4-10 9-12 16 2 1 4 1 6 1 10 0 14-10 13-25Z" /></svg>
);

export function TopBar({ title, steps, step, back, onBack }) {
  const nav = useNavigate();
  const { t } = useApp();
  return (
    <>
      <div className="topbar">
        {back !== false && (
          <button className="back" aria-label={t('Back')} onClick={() => (onBack ? onBack() : typeof back === 'string' ? nav(back) : nav(-1))}>
            <ChevronLeft size={28} strokeWidth={2.4} />
          </button>
        )}
        {steps ? <Steps total={steps} current={step} /> : null}
      </div>
      {title && <h1 className="title">{title}</h1>}
    </>
  );
}

export function Steps({ total, current }) {
  return <div className="steps">{Array.from({ length: total }, (_, i) => <span key={i} className={i < current ? 'on' : ''} />)}</div>;
}

export function BottomNav({ active }) {
  const { t } = useApp();
  const items = [
    ['home', '/', House, 'Home'],
    ['track', '/track', ChartColumnIncreasing, 'Track'],
    ['ai', '/assistant', null, 'Ask AI'],
    ['learn', '/learn', BookOpen, 'Learn'],
    ['goals', '/goals', Target, 'Goals'],
  ];
  return (
    <nav className="bottom-nav">
      {items.map(([k, to, Icon, label]) => (k === 'ai' ? (
        <NavLink key={k} to={to} className="ai-tab" aria-label={t('Talk to Sahaay AI')}>
          <MiniOrb size={58} />
          <span className="lbl">{t(label)}</span>
        </NavLink>
      ) : (
        <NavLink key={k} to={to} className={active === k ? 'active' : ''}>
          <Icon size={24} strokeWidth={2.2} fill={active === k && k === 'home' ? 'currentColor' : 'none'} />
          {t(label)}
        </NavLink>
      )))}
    </nav>
  );
}

export function Btn({ children, variant = 'primary', className = '', ...props }) {
  return <button className={`btn btn-${variant} ${className}`} {...props}>{children}</button>;
}

export function Feature({ icon, tone, title, text, right, className = '', onClick, children }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`card feature ${tone ? `tone-${tone}` : ''} ${className}`} onClick={onClick} style={onClick ? { width: '100%', textAlign: 'left' } : undefined}>
      {icon && <Bubble name={icon} />}
      <div className="grow">
        <h3>{title}</h3>
        {text && <p>{text}</p>}
        {children}
      </div>
      {right}
    </Tag>
  );
}

export function Loading({ text = 'Loading…' }) {
  const { t } = useApp();
  return <div className="loading"><div className="spinner" />{t(text)}</div>;
}
export const ErrorBox = ({ msg }) => (msg ? <div className="error-box">{msg}</div> : null);

// rays + green tick used on every "done" screen
export function Celebrate({ colorful = true }) {
  const colors = colorful ? ['#f28b45', '#8b6fd8', '#f5c400', '#e86a6a', '#8b6fd8', '#f28b45', '#8b6fd8'] : Array(7).fill('#f5c400');
  const rays = [-170, -140, -115, -90, -65, -40, -10];
  return (
    <div className="celebrate">
      <svg viewBox="0 0 200 150">
        {rays.map((a, i) => {
          const r1 = 62; const r2 = 78; const rad = (a * Math.PI) / 180;
          return <line key={a} x1={100 + r1 * Math.cos(rad)} y1={95 + r1 * Math.sin(rad)} x2={100 + r2 * Math.cos(rad)} y2={95 + r2 * Math.sin(rad)} stroke={colors[i]} strokeWidth="7" strokeLinecap="round" />;
        })}
        <defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#40c872" /><stop offset="1" stopColor="#1d9a52" /></linearGradient></defs>
        <circle cx="100" cy="95" r="40" fill="url(#gg)" />
        <path d="M82 96l12 12 24-26" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Sheet({ open, onClose, title, children }) {
  const { t } = useApp();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="grab" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{title}</h2>
          <button aria-label={t('Close')} onClick={onClose}><X size={22} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Money({ value, className = '' }) {
  return <span className={className}>{inr(value)}</span>;
}

// semicircle progress gauge for goals
export function Gauge({ pct, children }) {
  const r = 110; const c = Math.PI * r;
  return (
    <div className="gauge">
      <svg viewBox="0 0 270 150" width="270" height="150">
        <path d="M25 140 A110 110 0 0 1 245 140" fill="none" stroke="#ece4fb" strokeWidth="24" strokeLinecap="round" />
        <path d="M25 140 A110 110 0 0 1 245 140" fill="none" stroke="url(#gp)" strokeWidth="24" strokeLinecap="round" strokeDasharray={`${(c * Math.min(pct, 100)) / 100} ${c}`} style={{ transition: 'stroke-dasharray .8s ease' }} />
        <defs><linearGradient id="gp" x1="0" x2="1"><stop offset="0" stopColor="#8f55ee" /><stop offset="1" stopColor="#7c3aed" /></linearGradient></defs>
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 48, display: 'grid', placeItems: 'center' }}>{children}</div>
    </div>
  );
}
