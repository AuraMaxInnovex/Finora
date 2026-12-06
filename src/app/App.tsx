import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Background } from '../components/Background';
import { Ic } from '../components/Icon';
import { DEF } from '../lib/constants';
import { applyTheme } from '../lib/themes';
import { ClaudeRemote, connectClaude, inClaude } from '../store/claude';
import { Store } from '../store/store';
import { supabase, supabaseConfigured, SupabaseRemote } from '../store/supabase';
import { AuthScreen } from './Auth';
import { SessionCtx, StoreCtx } from './ctx';
import Shell from './Shell';
import { toast } from './ui';

/** Theme from the last visit, applied before data loads so there is no flash. */
let BOOT = { theme: DEF.theme, reduce: false };
function bootTheme() {
  let th: Partial<typeof DEF> = {};
  try { th = JSON.parse(localStorage.getItem('finora:theme') || '{}'); } catch { /* ignore */ }
  const s = { theme: th.theme || DEF.theme, mode: th.mode || DEF.mode, accent: th.accent || '', reduce: !!th.reduce };
  applyTheme(s);
  BOOT = s;
  return s;
}
const notify = (m: string, k: 'neg' | 'warn' | 'pos' | 'acc') => toast(m, k, { ms: 6000 });

function Loading({ msg, retry }: { msg: string; retry?: () => void }) {
  return <><Background theme={BOOT.theme} reduce={BOOT.reduce} /><div className="loading" style={{ position: 'relative', zIndex: 1, minHeight: '100vh' }}><div className="logo">F</div><div>{msg}</div>{retry && <button className="btn p" onClick={retry}><Ic k="sync" />Try again</button>}</div></>;
}
function Run({ store, session }: { store: Store; session: { email: string | null; signOut: (() => Promise<void>) | null } }) {
  const [, force] = useState(0);
  useEffect(() => store.subscribe(() => force((n) => n + 1)), [store]);
  if (!store.status.loaded) return <Loading msg={store.status.error || 'Loading your money…'} retry={store.status.error ? () => void store.refresh() : undefined} />;
  return <SessionCtx.Provider value={session}><StoreCtx.Provider value={store}><Shell /></StoreCtx.Provider></SessionCtx.Provider>;
}

/** Website with Supabase: sign in, then an offline-first store bound to that user. */
function SupabaseApp() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  const [store, setStore] = useState<Store | null>(null);
  useEffect(() => {
    void supabase!.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase!.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') setRecovery(true); setSession(s); });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) { setStore(null); return; }
    const s = new Store('sb:' + uid, new SupabaseRemote(supabase!, uid), localStorage, notify);
    setStore(s); void s.init();
    return () => s.dispose();
  }, [uid]);
  if (session === undefined) return <Loading msg="Opening FINORA…" />;
  if (!session || recovery) return <AuthScreen recovery={recovery} onDone={() => setRecovery(false)} />;
  if (!store) return <Loading msg="Loading your money…" />;
  const signOut = async () => {
    const pending = store.status.pending;
    if (pending && !confirm(`${pending} change(s) haven't reached the server yet. They stay saved on this device and will sync next time you sign in here. Sign out anyway?`)) return;
    if (!pending) store.clearDevice();
    await supabase!.auth.signOut();
  };
  return <Run store={store} session={{ email: session.user.email || null, signOut }} />;
}
/** Inside a Claude artifact: the artifact's private per-user database, else this browser. */
function ClaudeApp() {
  const [store, setStore] = useState<Store | null>(null);
  useEffect(() => {
    let s: Store | null = null, dead = false;
    void connectClaude().then((c) => {
      if (dead) return;
      s = c ? new Store('claude:' + c.id, new ClaudeRemote(c.db, c.id), safeStorage(), notify) : new Store('local', null, safeStorage(), notify);
      setStore(s); void s.init();
    });
    return () => { dead = true; s?.dispose(); };
  }, []);
  if (!store) return <Loading msg="Connecting to your saved data…" />;
  return <Run store={store} session={{ email: null, signOut: null }} />;
}
/** No backend configured: everything stays in this browser. */
function LocalApp() {
  const [store] = useState(() => new Store('local', null, safeStorage(), notify));
  useEffect(() => { void store.init(); }, [store]);
  return <Run store={store} session={{ email: null, signOut: null }} />;
}
/** localStorage can throw in some sandboxed frames; fall back to memory so the app still works. */
function safeStorage(): Storage {
  try { const k = '__finora_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } } as Storage;
  }
}
export const bootInfo = () => BOOT;
export default function App() {
  useState(bootTheme);
  const mode = inClaude() ? 'claude' : supabaseConfigured ? 'supabase' : 'local';
  return mode === 'claude' ? <ClaudeApp /> : mode === 'supabase' ? <SupabaseApp /> : <LocalApp />;
}
