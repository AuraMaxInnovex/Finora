import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { today } from '../lib/dates';
import { Engine } from '../lib/engine';
import { money, setCur } from '../lib/money';
import type { Store } from '../store/store';

export const StoreCtx = createContext<Store | null>(null);
export const SessionCtx = createContext<{ email: string | null; signOut: (() => Promise<void>) | null }>({ email: null, signOut: null });

/** Re-renders at local midnight so "today" stays correct in a long-open tab. */
export function useToday() {
  const [t, setT] = useState(today());
  useEffect(() => { const i = setInterval(() => { const n = today(); setT((o) => (o === n ? o : n)); }, 30000); return () => clearInterval(i); }, []);
  return t;
}
export function useApp() {
  const store = useContext(StoreCtx);
  if (!store) throw new Error('StoreCtx missing');
  useSyncExternalStore(store.subscribe, store.getSnapshot);
  const t = useToday();
  const d = store.data;
  const eng = useMemo(() => { setCur(d.set.currency); return new Engine(d, t, (n) => money(n)); }, [d, t]);
  return { store, d, set: d.set, eng, status: store.status, t };
}
