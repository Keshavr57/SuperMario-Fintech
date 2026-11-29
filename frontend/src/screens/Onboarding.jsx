// First-time tutorial: pick a language, then a few short steps. "Skip all" is always visible.
import { useState } from 'react';
import { ArrowRight, ChevronLeft, Check } from 'lucide-react';
import { useApp, useT } from '../store.jsx';
import { Illus, LeafLogo } from '../ui.jsx';
import { MiniOrb } from '../ai.jsx';

export const ONBOARD_KEY = 'sahaay-onboarded';

const STEPS = [
  { art: 'orb', title: 'Talk to Sahaay AI', text: 'Tap the glowing circle and just speak – in English, Hindi or Marathi. Tell it what you earned or spent, or ask anything.' },
  { art: 'divya-phone', title: 'Plan money when it arrives', text: 'Say “I got ₹3,000”. Sahaay splits it for bills, food, safety buffer and your goal.' },
  { art: 'divya-worried', title: 'Income late? Don’t worry', text: 'Mark it delayed. Sahaay recalculates and shows what to cut, move or use.' },
  { art: 'divya-headphones', title: 'Check before you buy', text: 'Ask “Can I afford this?” and see the real impact – buy now, wait, or pay in parts.' },
  { art: 'jar-shield', title: 'All your savings in one place', text: 'Bank, FD, RD, insurance, gold, post office, SHG – see your total and what is easy to use.' },
  { art: 'goal-achieved', title: 'Reach your goals', text: 'Save step by step for a sewing machine, a course or an emergency fund – and learn money tips in 2 minutes.' },
];

const LANGS = [
  ['en', 'English', 'Hello! I’m Sahaay'],
  ['hi', 'हिंदी', 'नमस्ते! मैं सहाय हूँ'],
  ['mr', 'मराठी', 'नमस्कार! मी सहाय आहे'],
];

export default function Onboarding({ onDone }) {
  const t = useT();
  const { lang, setLang } = useApp();
  const [step, setStep] = useState(-1); // -1 = language choice
  const finish = () => { localStorage.setItem(ONBOARD_KEY, '1'); onDone(); };
  const s = STEPS[step];

  return (
    <div className="onboard" role="dialog" aria-label={t('Welcome to Sahaay')}>
      <div className="onboard-top">
        {step >= 0 ? <button className="ob-back" aria-label={t('Back')} onClick={() => setStep((x) => x - 1)}><ChevronLeft size={24} /></button> : <span style={{ width: 40 }} />}
        <div className="ob-dots">{[-1, ...STEPS.map((_, i) => i)].map((i) => <i key={i} className={i === step ? 'on' : i < step ? 'done' : ''} />)}</div>
        <button className="ob-skip" onClick={finish}>{t('Skip all')}</button>
      </div>

      {step === -1 ? (
        <div className="ob-body" key="lang">
          <div className="ob-logo"><LeafLogo size={46} /><span>Sahaay</span></div>
          <MiniOrb size={110} />
          <h1>{t('Choose your language')}</h1>
          <p>{t('You can change it any time from the top of the screen.')}</p>
          <div className="ob-langs">
            {LANGS.map(([k, name, hello]) => (
              <button key={k} className={lang === k ? 'on' : ''} onClick={() => setLang(k)}>
                <span><b>{name}</b><small>{hello}</small></span>
                <span className={`check ${lang === k ? '' : 'off'}`}>{lang === k && <Check size={15} strokeWidth={3.5} />}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="ob-body" key={step}>
          <div className="ob-art">
            {s.art === 'orb' ? <MiniOrb size={170} /> : <Illus name={s.art} width={250} />}
          </div>
          <span className="ob-count">{t('Step {a} of {b}', { a: step + 1, b: STEPS.length })}</span>
          <h1>{t(s.title)}</h1>
          <p>{t(s.text)}</p>
        </div>
      )}

      <div className="ob-foot">
        {step < STEPS.length - 1
          ? <button className="btn btn-primary" onClick={() => setStep((x) => x + 1)}>{step === -1 ? t('Continue') : t('Next')} <ArrowRight size={20} /></button>
          : <button className="btn btn-primary" onClick={finish}>{t('Start using Sahaay')} <ArrowRight size={20} /></button>}
      </div>
    </div>
  );
}
