// Sahaay AI: the voice-reactive orb, microphone level, speech-to-text and text-to-speech.
import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';

export const SPEECH_LANG = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };

// ---------- microphone loudness → CSS variable --lvl (0..1) on the orb ----------
// Updates the DOM directly every animation frame so React doesn't re-render 60×/s.
export function useMicLevel(targetRef) {
  const stopRef = useRef(null);
  const [micError, setMicError] = useState(null);

  const stop = useCallback(() => { stopRef.current?.(); stopRef.current = null; }, []);

  const start = useCallback(async () => {
    if (stopRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0.6;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let smooth = 0; let raf;
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const target = Math.min(1, Math.max(0, (rms - 0.008) * 9)); // quiet room ≈ 0, normal talking ≈ 0.4–1
        smooth += (target - smooth) * (target > smooth ? 0.55 : 0.12); // fast attack, slow release
        targetRef.current?.style.setProperty('--lvl', smooth.toFixed(3));
        raf = requestAnimationFrame(loop);
      };
      loop();
      setMicError(null);
      stopRef.current = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
        targetRef.current?.style.setProperty('--lvl', '0');
      };
    } catch (e) {
      setMicError(e.name === 'NotAllowedError' ? 'mic-blocked' : 'mic-missing');
    }
  }, [targetRef]);

  useEffect(() => stop, [stop]);
  return { start, stop, micError };
}

// ---------- speech-to-text ----------
export function useSpeechToText(lang) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const recRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const finalRef = useRef('');

  const stop = useCallback(() => { recRef.current?.stop(); }, []);

  const start = useCallback((onFinal) => {
    if (!SR) return false;
    recRef.current?.abort();
    const r = new SR();
    r.lang = SPEECH_LANG[lang] || 'en-IN';
    r.interimResults = true;
    r.continuous = false;
    finalRef.current = '';
    r.onresult = (e) => {
      const text = Array.from(e.results).map((x) => x[0].transcript).join(' ');
      setInterim(text);
      if (e.results[e.results.length - 1].isFinal) finalRef.current = text;
    };
    r.onerror = () => {};
    r.onend = () => {
      setListening(false);
      const text = finalRef.current || '';
      setInterim('');
      onFinal?.(text);
    };
    recRef.current = r;
    try { r.start(); setListening(true); } catch { return false; }
    return true;
  }, [SR, lang]);

  useEffect(() => () => { if (recRef.current) { recRef.current.onend = null; recRef.current.abort(); } }, []);
  return { supported: Boolean(SR), listening, interim, start, stop };
}

// ---------- text-to-speech ----------
export function speak(text, lang, { onStart, onEnd } = {}) {
  if (!('speechSynthesis' in window) || !text) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const want = SPEECH_LANG[lang];
  const voices = window.speechSynthesis.getVoices();
  // Marathi voices are rare: fall back to a Hindi voice, which reads Devanagari well
  const voice = voices.find((v) => v.lang === want) || voices.find((v) => v.lang.startsWith(lang)) || (lang === 'mr' && voices.find((v) => v.lang === 'hi-IN')) || voices.find((v) => v.lang === 'en-IN');
  if (voice) u.voice = voice;
  u.lang = voice?.lang || want;
  u.rate = 1;
  u.onstart = () => onStart?.();
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
}
export const stopSpeaking = () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };

// ---------- the orb ----------
// state: idle | listening | thinking | speaking. Size in px. --lvl drives how big it gets.
export const AiOrb = forwardRef(function AiOrb({ state = 'idle', size = 220, onClick, label }, ref) {
  const inner = useRef(null);
  const el = ref || inner;
  // while speaking, fake a voice level so the orb "talks"
  useEffect(() => {
    if (state !== 'speaking') return undefined;
    let raf; const t0 = performance.now();
    const loop = (t) => {
      const s = (t - t0) / 1000;
      const v = 0.35 + 0.3 * Math.abs(Math.sin(s * 7.3)) * Math.abs(Math.sin(s * 2.1 + 1)) + 0.15 * Math.random();
      el.current?.style.setProperty('--lvl', v.toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); el.current?.style.setProperty('--lvl', '0'); };
  }, [state, el]);

  return (
    <button type="button" ref={el} className={`ai-orb is-${state}`} style={{ '--size': `${size}px` }} onClick={onClick} aria-label={label || 'Sahaay AI'}>
      <span className="orb-glow" />
      <span className="orb-ring r1" />
      <span className="orb-ring r2" />
      <span className="orb-ring r3" />
      <span className="orb-core">
        <span className="orb-swirl" />
        <span className="orb-swirl s2" />
        <span className="orb-shine" />
      </span>
    </button>
  );
});

// tiny static orb for buttons / cards
export function MiniOrb({ size = 44 }) {
  return (
    <span className="ai-orb mini is-idle" style={{ '--size': `${size}px` }} aria-hidden>
      <span className="orb-glow" />
      <span className="orb-core"><span className="orb-swirl" /><span className="orb-swirl s2" /><span className="orb-shine" /></span>
    </span>
  );
}
