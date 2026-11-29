// Sahaay AI assistant — talk (or type) in English, Hindi or Marathi.
// The orb grows with your voice while you speak, swirls while thinking and pulses while it talks back.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Mic, Send, Volume2, VolumeX, Square, Undo2, ArrowRight, Trash2 } from 'lucide-react';
import { useApp } from '../store.jsx';
import { api, inr } from '../api.js';
import { Screen } from '../ui.jsx';
import { AiOrb, useMicLevel, useSpeechToText, speak, stopSpeaking } from '../ai.jsx';

const SUGGESTIONS = {
  en: ['I received ₹3,000 today', 'Can I afford headphones for ₹1,500?', 'How much did I spend this month?', 'My income is late by 7 days', 'Save ₹300 for my goal', 'What is a safety buffer?'],
  hi: ['आज मुझे ₹3,000 मिले', 'क्या मैं ₹1,500 के हेडफ़ोन ले सकती हूँ?', 'इस महीने मैंने कितना खर्च किया?', 'मेरी कमाई 7 दिन देर से आएगी', 'मेरे लक्ष्य के लिए ₹300 बचाओ', 'सेफ्टी बफ़र क्या है?'],
  mr: ['आज मला ₹3,000 मिळाले', 'मी ₹1,500 चे हेडफोन घेऊ शकते का?', 'या महिन्यात मी किती खर्च केला?', 'माझे पैसे 7 दिवस उशिरा येणार आहेत', 'माझ्या ध्येयासाठी ₹300 बाजूला ठेव', 'सेफ्टी बफर म्हणजे काय?'],
};
const SCREEN_ROUTE = { home: '/', income: '/income', delay: '/delay', afford: '/afford', spending: '/spending', learn: '/learn', guidance: '/guidance', goals: '/goals', track: '/track' };

export default function Assistant() {
  const nav = useNavigate();
  const { t, lang, state, refresh, setDraft } = useApp();
  const orbRef = useRef(null);
  const chatRef = useRef(null);
  const mic = useMicLevel(orbRef);
  const stt = useSpeechToText(lang);
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [messages, setMessagesState] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('sahaay-chat')) || []; } catch { return []; }
  });
  // keep the conversation while moving around the app (this tab only)
  const setMessages = (fnOrList) => setMessagesState((xs) => {
    const next = typeof fnOrList === 'function' ? fnOrList(xs) : fnOrList;
    sessionStorage.setItem('sahaay-chat', JSON.stringify(next.slice(-40)));
    return next;
  });
  const [text, setText] = useState('');
  const [voiceOn, setVoiceOn] = useState(true);
  const [err, setErr] = useState(null);

  useEffect(() => { chatRef.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); }, [messages, phase]);
  useEffect(() => () => stopSpeaking(), []);
  // greet once per language
  useEffect(() => {
    const hello = { en: `Hi ${state?.user.name || ''}! I’m Sahaay. Tap the circle and talk to me.`, hi: `नमस्ते ${state?.user.name || ''}! मैं सहाय हूँ। गोले को दबाइए और मुझसे बात कीजिए।`, mr: `नमस्कार ${state?.user.name || ''}! मी सहाय आहे. वर्तुळावर टॅप करा आणि माझ्याशी बोला.` }[lang];
    setMessages((xs) => (xs.some((x) => !x.greet) ? xs : [{ role: 'ai', text: hello, greet: true }]));
  }, [lang, state?.user.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (msg) => {
    const m = msg.trim();
    if (!m) { setPhase('idle'); return; }
    setErr(null);
    const history = messages.filter((x) => !x.greet).map((x) => ({ role: x.role === 'user' ? 'user' : 'assistant', text: x.text }));
    setMessages((xs) => [...xs, { role: 'user', text: m }]);
    setText('');
    setPhase('thinking');
    try {
      const res = await api('/assistant', { method: 'POST', body: { message: m, lang, history } });
      setMessages((xs) => [...xs, { role: 'ai', text: res.reply, action: res.action && res.action.type !== 'none' ? res.action : null, ui: res.ui || [] }]);
      if (res.done?.length) refresh(); // the AI changed money: update home, goals, etc.
      if (voiceOn) speak(res.reply, lang, { onStart: () => setPhase('speaking'), onEnd: () => setPhase('idle') });
      else setPhase('idle');
    } catch (e) {
      setErr(e.message); setPhase('idle');
    }
  };

  const listen = async () => {
    if (phase === 'listening') { stt.stop(); return; }
    stopSpeaking();
    if (!stt.supported) { setErr(t('Voice is not supported in this browser. Please type instead.')); return; }
    setErr(null);
    await mic.start();
    setPhase('listening');
    stt.start((finalText) => { mic.stop(); send(finalText); });
  };

  const runUi = async (b, i) => {
    if (b.kind === 'view') {
      if (b.draft) setDraft(b.draft.key, b.draft.value);
      if (b.draft2) setDraft(b.draft2.key, b.draft2.value);
      stopSpeaking(); nav(b.to);
    } else if (b.kind === 'undo') {
      try {
        await api('/assistant/undo', { method: 'POST', body: { undo: b.undo } });
        refresh();
        setMessages((xs) => xs.map((x, k) => (k === i ? { ...x, ui: (x.ui || []).filter((y) => y.kind !== 'undo'), done: `↩ ${t('Undone')}` } : x)));
      } catch (e) { setErr(e.message); }
    }
  };
  const clearChat = () => { stopSpeaking(); sessionStorage.removeItem('sahaay-chat'); setMessagesState([]); setTimeout(() => setMessages([{ role: 'ai', text: t('Hi! How can I help with your money today?'), greet: true }]), 0); };

  const markDone = (i, note) => setMessages((xs) => xs.map((x, k) => (k === i ? { ...x, action: null, done: note } : x)));

  const runAction = async (a, i) => {
    try {
      if (a.type === 'add_income') {
        const added = await api('/income/add', { method: 'POST', body: { amount: a.amount } });
        setDraft('income', { ...added, heard: null }); refresh(); nav('/income/confirm');
      } else if (a.type === 'add_expense') {
        await api('/expenses', { method: 'POST', body: { amount: a.amount, category: a.category, note: a.note || null } });
        refresh(); markDone(i, `✓ ${t('Expense added')}: ${inr(a.amount)}`);
      } else if (a.type === 'save_goal') {
        const goal = state?.activeGoal;
        if (!goal) { nav('/goals/new'); return; }
        const g = await api(`/goals/${goal.id}/save`, { method: 'POST', body: { amount: a.amount } });
        refresh(); markDone(i, `✓ ${t('Saved')} ${inr(a.amount)} · ${g.pct}%`);
      } else if (a.type === 'check_afford') {
        const body = { item: a.item, price: a.price, payment: 'full', need: 'want' };
        const res = await api('/afford/check', { method: 'POST', body });
        setDraft('afford', { ...body, price: String(a.price) }); setDraft('affordResult', res); nav('/afford/picture');
      } else if (a.type === 'income_delay') {
        setDraft('delay', { sourceId: state?.sources[0]?.id, days: a.days, partial: false }); nav('/delay/calc');
      } else if (a.type === 'open') {
        nav(SCREEN_ROUTE[a.screen] || '/');
      }
    } catch (e) { markDone(i, `⚠ ${e.message}`); }
  };

  const actionLabel = (a) => ({
    add_income: `${t('Add income')} ${inr(a.amount)}`,
    add_expense: `${t('Add expense')} ${inr(a.amount)}`,
    save_goal: `${t('Save')} ${inr(a.amount)}`,
    check_afford: t('Check affordability'),
    income_delay: t('Update my plan'),
    open: t('Open'),
  }[a.type]);

  const status = {
    idle: t('Tap the circle and speak'),
    listening: t('Listening…'),
    thinking: t('Thinking…'),
    speaking: t('Speaking…'),
  }[phase];
  const hasChat = messages.length > 1;

  return (
    <Screen dark>
      <div className={`assist ${hasChat ? 'has-chat' : ''}`}>
        <div className="assist-top">
          <button aria-label={t('Back')} onClick={() => { stopSpeaking(); nav(-1); }}><ChevronLeft size={26} /></button>
          <b style={{ fontSize: 17, display: 'flex', alignItems: 'center', gap: 10 }}>Sahaay AI {hasChat && <button style={{ width: 30, height: 30 }} aria-label={t('Clear chat')} onClick={clearChat}><Trash2 size={16} /></button>}</b>
          <button aria-label={voiceOn ? t('Mute voice') : t('Turn voice on')} onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn((v) => !v); }}>{voiceOn ? <Volume2 size={22} /> : <VolumeX size={22} />}</button>
        </div>
        <div className="assist-orb-wrap">
          <AiOrb ref={orbRef} state={phase} size={hasChat ? 150 : 230} onClick={listen} label={status} />
        </div>
        <div className="assist-status">{status}</div>
        <div className="assist-interim">{phase === 'listening' && stt.interim ? `“${stt.interim}”` : ''}</div>

        <div className="chat" ref={chatRef}>
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.text}
              {m.action && (
                <div className="act">
                  <button onClick={() => runAction(m.action, i)}>{actionLabel(m.action)}</button>
                  <button className="ghost" onClick={() => markDone(i, null)}>{t('Not now')}</button>
                </div>
              )}
              {m.ui?.length > 0 && (
                <div className="act">
                  {m.ui.map((b, k) => (b.kind === 'undo'
                    ? <button key={k} className="ghost" onClick={() => runUi(b, i)}><Undo2 size={14} style={{ verticalAlign: -2 }} /> {t('Undo')}</button>
                    : <button key={k} onClick={() => runUi(b, i)}>{b.label} <ArrowRight size={14} style={{ verticalAlign: -2 }} /></button>))}
                </div>
              )}
              {m.done && <div className="done">{m.done}</div>}
            </div>
          ))}
          {phase === 'thinking' && <div className="msg ai" style={{ opacity: 0.7 }}>• • •</div>}
          {!hasChat && (
            <div className="suggest">
              {SUGGESTIONS[lang].map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
            </div>
          )}
          {err && <div className="error-box">{err}</div>}
          {mic.micError === 'mic-blocked' && <div className="error-box">{t('Please allow microphone access, or type below.')}</div>}
        </div>

        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Type a message…')} aria-label={t('Type a message…')} />
          {text.trim()
            ? <button type="submit" className="cbtn mic" aria-label={t('Send')}><Send size={20} /></button>
            : <button type="button" className={`cbtn mic ${phase === 'listening' ? 'on' : ''}`} onClick={listen} aria-label={t('Speak')}>{phase === 'listening' ? <Square size={18} fill="#fff" /> : <Mic size={22} />}</button>}
        </form>
      </div>
    </Screen>
  );
}
