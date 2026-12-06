/** Tiny global stores for UI-only state: view state, toasts, modals and routing. */
import { useSyncExternalStore, type ReactNode } from 'react';
import { today, ym } from '../lib/dates';

function createStore<T extends object>(init: T) {
  let s = init; const ls = new Set<() => void>();
  return {
    get: () => s,
    set: (p: Partial<T>) => { s = { ...s, ...p }; ls.forEach((l) => l()); },
    sub: (l: () => void) => { ls.add(l); return () => { ls.delete(l); }; }
  };
}

/* ---------- view state ---------- */
export interface Filters { q: string; from: string; to: string; type: string; cat: string; method: string; status: string }
export const emptyFilters = (): Filters => ({ q: '', from: '', to: '', type: '', cat: '', method: '', status: '' });
let hide = false;
try { hide = localStorage.getItem('finora:hide') === '1'; } catch { /* ignore */ }
const t0 = today();
export const ui = createStore({
  calM: ym(t0), calView: 'month' as 'month' | 'week' | 'day', sel: t0, txTab: 'all' as 'all' | 'history', f: emptyFilters(), billTab: 'upcoming',
  budM: ym(t0), an: { p: 'month', m: ym(t0), y: t0.slice(0, 4), from: '', to: '', cat: '' }, hide, fab: false, histDay: t0, repM: ym(t0)
});
export const useUI = () => useSyncExternalStore(ui.sub, ui.get);

/* ---------- toasts ---------- */
export type Kind = 'acc' | 'pos' | 'neg' | 'warn';
export interface Toast { id: number; msg: string; kind: Kind; action?: string; onAction?: () => void; sticky?: boolean; key?: string }
const toasts = createStore({ list: [] as Toast[] });
let tid = 0;
export function toast(msg: string, kind: Kind = 'acc', o: { action?: string; onAction?: () => void; sticky?: boolean; ms?: number; key?: string } = {}) {
  const id = ++tid;
  // the same kind of message replaces the old one instead of stacking (key = an explicit key, or the text itself)
  const key = o.key || msg;
  toasts.set({ list: [...toasts.get().list.filter((t) => (t.key || t.msg) !== key), { id, msg, kind, ...o, key }].slice(-3) });
  const close = () => toasts.set({ list: toasts.get().list.filter((t) => t.id !== id) });
  if (!o.sticky) setTimeout(close, o.ms || 3600);
  return { close, set: (m: string) => toasts.set({ list: toasts.get().list.map((t) => (t.id === id ? { ...t, msg: m } : t)) }) };
}
export const useToasts = () => useSyncExternalStore(toasts.sub, toasts.get).list;
export const closeToast = (id: number) => toasts.set({ list: toasts.get().list.filter((t) => t.id !== id) });

/* ---------- modals ---------- */
export interface ModalEntry { id: number; node: (close: () => void) => ReactNode; wide?: boolean; locked?: boolean; onClose?: () => void }
const modals = createStore({ list: [] as ModalEntry[] });
let mid = 0;
export function openModal(node: ModalEntry['node'], o: { wide?: boolean; locked?: boolean; onClose?: () => void } = {}) {
  const id = ++mid;
  modals.set({ list: [...modals.get().list, { id, node, ...o }] });
  return () => closeModal(id);
}
export function closeModal(id: number) {
  const m = modals.get().list.find((x) => x.id === id);
  modals.set({ list: modals.get().list.filter((x) => x.id !== id) });
  m?.onClose?.();
}
export const closeTopModal = () => { const l = modals.get().list; const top = l[l.length - 1]; if (top && !top.locked) closeModal(top.id); };
export const useModals = () => useSyncExternalStore(modals.sub, modals.get).list;

/* ---------- routing ----------
 * Website: clean URLs (/calendar), rewritten to index.html by vercel.json.
 * Claude artifact build (VITE_ROUTER=hash): #calendar style, because artifacts only pass a plain #name. */
export const HASH = import.meta.env.VITE_ROUTER === 'hash';
const H2P: Record<string, string> = { '': '/', dashboard: '/', preferences: '/settings', appearance: '/settings/appearance' };
const P2H: Record<string, string> = { '/': 'dashboard', '/settings': 'preferences', '/settings/appearance': 'appearance' };
const readPath = () => {
  if (typeof location === 'undefined') return '/';
  if (!HASH) return location.pathname;
  const h = location.hash.slice(1);
  return H2P[h] ?? '/' + h;
};
const route = createStore({ path: readPath() });
if (typeof window !== 'undefined') window.addEventListener(HASH ? 'hashchange' : 'popstate', () => route.set({ path: readPath() }));
const urlFor = (p: string) => (HASH ? '#' + (P2H[p] ?? p.replace(/^\//, '')) : p);
export function navigate(p: string) {
  if (readPath() !== p) { if (HASH) location.hash = urlFor(p).slice(1); else history.pushState(null, '', p); }
  route.set({ path: p });
  window.scrollTo(0, 0);
}
/** Changes the address without adding a history entry (e.g. switching settings tabs). */
export function replaceRoute(p: string) {
  try { history.replaceState(null, '', HASH ? urlFor(p) : p); } catch { /* sandboxed frames may refuse */ }
  route.set({ path: p });
}
export const hrefFor = urlFor;
export const useRoute = () => useSyncExternalStore(route.sub, route.get).path;
