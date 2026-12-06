import { useEffect, useRef, useState } from 'react';
import { A } from '../components/common';
import { Background } from '../components/Background';
import { Ic } from '../components/Icon';
import { today } from '../lib/dates';
import { applyTheme, reducedMotion, THEMES } from '../lib/themes';
import { openCalc } from '../modals/Calculator';
import { openBalance, openNote, openSavings, openSpend, Onboarding } from '../modals/forms';
import { openTx } from '../modals/TxForm';
import { reminders } from '../pages/Dashboard';
import Analytics from '../pages/Analytics';
import Bills from '../pages/Bills';
import Budgets from '../pages/Budgets';
import Calendar from '../pages/Calendar';
import Dashboard from '../pages/Dashboard';
import Goals from '../pages/Goals';
import Settings from '../pages/Settings';
import Transactions from '../pages/Transactions';
import { safe } from './actions';
import { useApp } from './ctx';
import { closeToast, closeTopModal, closeModal, navigate, openModal, toast, ui, useModals, useRoute, useToasts, useUI } from './ui';

const PAGES: [string, string, string][] = [['/', 'Dashboard', 'dash'], ['/calendar', 'Calendar', 'cal'], ['/transactions', 'Transactions', 'tx'], ['/bills', 'Bills', 'bills'], ['/budgets', 'Budgets', 'budget'], ['/goals', 'Savings Goals', 'goal'], ['/analytics', 'Analytics', 'chart'], ['/settings', 'Settings', 'gear']];

function Page({ path }: { path: string }) {
  switch (path) {
    case '/calendar': return <Calendar />;
    case '/transactions': return <Transactions />;
    case '/history': return <Transactions history />;
    case '/bills': return <Bills />;
    case '/budgets': return <Budgets />;
    case '/goals': return <Goals />;
    case '/analytics': return <Analytics />;
    case '/settings': case '/settings/appearance': return <Settings />;
    default: return <Dashboard />;
  }
}
function ModalHost() {
  const list = useModals();
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeTopModal(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <>{list.map((m) => <div key={m.id} className="ov" onPointerDown={(e) => { if (e.target === e.currentTarget && !m.locked) closeModal(m.id); }}>
    <div className={'modal ' + (m.wide ? 'wide' : '')} role="dialog" aria-modal="true">{m.node(() => closeModal(m.id))}</div></div>)}</>;
}
function Toasts() {
  const list = useToasts();
  const col: Record<string, string> = { acc: 'var(--acc)', pos: 'var(--pos)', neg: 'var(--neg)', warn: 'var(--warn)' };
  return <div className="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} className={'toast ' + (t.kind === 'neg' || t.kind === 'warn' ? 'shake' : '')} style={{ ['--c' as string]: col[t.kind] }}>
    <span className="tm">{t.msg}</span>{t.action && <button onClick={() => { t.onAction?.(); closeToast(t.id); }}>{t.action}</button>}<button className="tx" onClick={() => closeToast(t.id)} aria-label="Dismiss message"><Ic k="x" /></button></div>)}</div>;
}
function Fab() {
  const u = useUI();
  const path = useRoute();
  const d = path === '/calendar' ? u.sel : today();
  const close = () => ui.set({ fab: false });
  const items: [string, string, string, () => void][] = [
    ['Add expense', 'out', 'var(--neg)', () => openTx({ type: 'expense', date: d })], ['Add income', 'in', 'var(--pos)', () => openTx({ type: 'income', date: d })],
    ['Add daily plan', 'note', 'var(--info)', () => openNote({ date: d })], ['Add weed spending', 'leaf', '#22c55e', () => openSpend('Weed')], ['Add alcohol spending', 'wine', '#be123c', () => openSpend('Alcohol')],
    ['Add savings', 'piggy', 'var(--pos)', () => openSavings()], ['Open calculator', 'calc', 'var(--acc)', () => openCalc()], ['Check balance', 'wallet', 'var(--acc2)', () => openBalance()]];
  useEffect(() => { if (!u.fab) return; const h = (e: PointerEvent) => { const el = e.target as HTMLElement; if (!el.closest('#fmenu') && !el.closest('#fab') && !el.closest('.navfab')) close(); }; addEventListener('pointerdown', h); return () => removeEventListener('pointerdown', h); }, [u.fab]);
  return <>
    {u.fab && <div id="fmenu" className="fmenu">{items.slice().reverse().map(([l, i, c, f], n) => <button key={l} style={{ ['--c' as string]: c, animationDelay: n * 25 + 'ms' }} onClick={() => { close(); f(); }}><span className="ic"><Ic k={i} /></span>{l}</button>)}</div>}
    <button className="ib calcfab" onClick={() => openCalc()} aria-label="Open calculator" title="Calculator"><Ic k="calc" /></button>
    <button className={'fab ' + (u.fab ? 'on' : '')} id="fab" onClick={() => ui.set({ fab: !u.fab })} aria-label="Quick add" aria-expanded={u.fab}><Ic k="plus" /></button>
  </>;
}
function More({ close }: { close: () => void }) {
  return <><div className="mh"><h2>More</h2><button className="ib" onClick={close} aria-label="Close"><Ic k="x" /></button></div>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>{([['/goals', 'Savings goals', 'goal'], ['/transactions', 'Transactions', 'tx'], ['/budgets', 'Budgets & limits', 'budget'], ['/analytics', 'Analytics & report', 'chart'], ['/settings', 'Settings', 'gear'], ['/settings/appearance', 'Themes', 'palette'], ['/history', 'Balance history', 'history']] as [string, string, string][])
      .map(([p, l, i]) => <A key={p} to={p} className="btn" style={{ justifyContent: 'flex-start', minHeight: 56 }} onClick={close}><Ic k={i} />{l}</A>)}</div></>;
}
export default function Shell() {
  const { store, eng, set, status, d } = useApp();
  const path = useRoute();
  const [fresh, setFresh] = useState(0);
  const prev = useRef(path);
  useEffect(() => { if (prev.current !== path) { prev.current = path; setFresh((n) => n + 1); } }, [path]);
  useEffect(() => { applyTheme(set); }, [set.theme, set.mode, set.accent, set.reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const mq = matchMedia('(prefers-color-scheme: dark)'); const f = () => { if (set.mode === 'system') applyTheme(set); }; mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, [set]);
  /* first run */
  const onb = useRef<null | (() => void)>(null);
  useEffect(() => {
    if (status.loaded && !set.onboarded && !onb.current) { const c = openModal((close) => <Onboarding close={() => { close(); onb.current = null; }} />, { locked: true }); onb.current = c; }
    if (set.onboarded && onb.current) { onb.current(); onb.current = null; }
  }, [status.loaded, set.onboarded]);
  /* accounts made before photo backgrounds existed: switch to a photo theme once */
  useEffect(() => { if (status.loaded && set.onboarded && !set.bgIntro) store.saveSet({ bgIntro: true, ...(THEMES[set.theme]?.photo ? {} : { theme: 'sunset', mode: 'auto', accent: '' }) }); }, [status.loaded, set.onboarded, set.bgIntro]); // eslint-disable-line react-hooks/exhaustive-deps
  /* PWA shortcut ?add=expense */
  useEffect(() => { const q = new URLSearchParams(location.search); if (q.get('add') === 'expense' && status.loaded && set.onboarded) { history.replaceState(null, '', location.pathname); openTx({ type: 'expense' }); } }, [status.loaded, set.onboarded]);
  /* budget alerts when a change pushes a budget over a threshold */
  // pop up a budget warning only when one new spend crosses a limit, not after setup, demo data or a restore
  const lastA = useRef<{ m: Map<string, number>; n: number } | null>(null);
  useEffect(() => { const A_ = eng.alerts(), n = Object.keys(d.tx).length; const m = new Map(A_.map((a) => [a.key, a.lvl as number]));
    if (lastA.current && Math.abs(n - lastA.current.n) <= 1 && set.onboarded) for (const a of A_) { const p = lastA.current.m.get(a.key) || 0; if (a.lvl > p) toast(a.text, a.lvl === 2 ? 'neg' : 'warn', { ms: 5000, key: 'alert-' + a.key }); }
    lastA.current = { m, n }; }, [eng]); // eslint-disable-line react-hooks/exhaustive-deps
  /* reminders while the app is open */
  const notified = useRef(new Set<string>());
  useEffect(() => { const tick = () => { for (const r of reminders(eng, d.notes, 0)) if (r.due && !notified.current.has(r.k + r.id + r.when)) { notified.current.add(r.k + r.id + r.when);
      toast(`Reminder: ${r.title}`, 'warn', { sticky: true, action: 'Done', onAction: () => { const o = (store.data[r.k] as Record<string, object>)[r.id]; if (o) safe(() => store.put(r.k, { ...(o as object), remindDone: true } as never)); } }); } };
    tick(); const i = setInterval(tick, 30000); return () => clearInterval(i); }, [eng, d.notes, store]);
  /* 3D tilt + chart tooltips */
  useEffect(() => {
    const fine = matchMedia('(hover:hover) and (pointer:fine)'); let tc: HTMLElement | null = null; const tip = document.getElementById('tip')!;
    const mv = (e: PointerEvent) => { const el = e.target as HTMLElement; const t = el.closest?.('[data-tip]') as HTMLElement | null;
      if (t) { tip.textContent = t.dataset.tip || ''; tip.style.opacity = '1'; tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + 'px'; tip.style.top = e.clientY - 36 + 'px'; } else tip.style.opacity = '0';
      if (!fine.matches || reducedMotion(store.data.set) || store.data.set.tilt === false) return;
      const c = el.closest?.('.tilt') as HTMLElement | null; if (tc && tc !== c) { tc.style.removeProperty('--rx'); tc.style.removeProperty('--ry'); } tc = c; if (!c) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.setProperty('--ry', (x * 5).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg'); };
    addEventListener('pointermove', mv, { passive: true }); return () => removeEventListener('pointermove', mv);
  }, [store]);
  const od = eng.overdue().length;
  const main = [['/', 'Home', 'dash'], ['/calendar', 'Calendar', 'cal'], ['/bills', 'Bills', 'bills']];
  const inMain = main.some((x) => x[0] === path);
  const u = useUI();
  const sync = status.mode === 'cloud' ? (status.pending ? <span className={'sync ' + (status.syncing ? 'busy' : '')}><Ic k={status.offline ? 'cloudoff' : 'sync'} />{status.offline ? `Offline · ${status.pending} change${status.pending > 1 ? 's' : ''} saved on this device` : 'Syncing…'}</span> : <span className="sync"><Ic k="cloud" />All changes saved</span>) : null;
  return <>
    <Background theme={set.theme} reduce={reducedMotion(set)} />
    <div className="app">
      <aside className="side" aria-label="Main navigation">
        <div className="brand"><div className="logo">F</div><div><b>FINORA</b><small>Your Money, Your Plans</small></div></div>
        <nav>{PAGES.map(([p, l, i]) => <A key={p} to={p} className={'nav ' + (path === p || (p === '/settings' && path.startsWith('/settings')) || (p === '/transactions' && path === '/history') ? 'on' : '')}><Ic k={i} /><span>{l}</span>{p === '/bills' && od > 0 && <span className="badge">{od}</span>}</A>)}</nav>
        <div className="grow" />
        <div className="store">{status.mode === 'cloud' ? <Ic k="cloud" /> : <Ic k="db" />}<span>{status.mode === 'cloud' ? <>Saved to your account and this device.<br />{sync}</> : 'Saved on this device. Back up from Settings › Data.'}</span></div>
      </aside>
      <main id="main"><div key={fresh} className="page"><Page path={path} /></div></main>
    </div>
    <nav className="bnav" aria-label="Bottom navigation">{main.slice(0, 2).map(([p, l, i]) => <A key={p} to={p} className={path === p ? 'on' : ''}><Ic k={i} /><span>{l}</span></A>)}
      <button className={'navfab ' + (u.fab ? 'on' : '')} onClick={() => ui.set({ fab: !u.fab })} aria-label="Quick add" aria-expanded={u.fab}><Ic k="plus" /></button>
      {main.slice(2).map(([p, l, i]) => <A key={p} to={p} className={path === p ? 'on' : ''}><Ic k={i} /><span>{l}</span></A>)}
      <button className={inMain ? '' : 'on'} onClick={() => openModal((close) => <More close={close} />)}><Ic k="menu" /><span>More</span></button></nav>
    <Fab /><Toasts /><ModalHost /><div className="tip" id="tip" />
    {status.mode === 'cloud' && status.pending > 0 && <div className="syncpill" onClick={() => navigate('/settings')}>{sync}</div>}
  </>;
}
