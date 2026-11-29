import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, setApiLang } from './api.js';
import { translate } from './i18n.js';

const Ctx = createContext(null);
const DRAFT_KEY = 'sahaay-draft';

export function AppProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const l = localStorage.getItem('sahaay-lang');
    return ['en', 'hi', 'mr'].includes(l) ? l : 'en';
  });
  setApiLang(lang);
  const setLang = useCallback((l) => {
    setApiLang(l); localStorage.setItem('sahaay-lang', l); setLangState(l);
    document.documentElement.lang = l;
  }, []);
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [draft, setDraftState] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || {}; } catch { return {}; }
  });
  const timer = useRef();

  const refresh = useCallback(async () => {
    try { setState(await api('/state')); setError(null); } catch (e) { setError(e.message); }
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { refresh(); }, [refresh]);

  // per-journey scratch data, kept across reloads in this tab
  const setDraft = useCallback((key, value) => {
    setDraftState((d) => {
      const next = { ...d, [key]: typeof value === 'function' ? value(d[key]) : value };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  return (
    <Ctx.Provider value={{ state, error, refresh, draft, setDraft, toast, toastMsg, lang, setLang, t }}>
      {children}
    </Ctx.Provider>
  );
}

export const useApp = () => useContext(Ctx);

// small data-loading hook: const { data, error, loading, reload } = useLoad('/path')
export const useT = () => useContext(Ctx).t;

export function useLoad(path, deps = []) {
  const { lang } = useContext(Ctx);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(Boolean(path));
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try { setData(await api(path)); setError(null); } catch (e) { setError(e.message); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, lang, ...deps]);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load, setData };
}
