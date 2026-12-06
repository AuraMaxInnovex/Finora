import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../app/ctx';
import { hrefFor, navigate, openModal } from '../app/ui';
import { NOTE_TAGS, ST_COL, ST_LABEL } from '../lib/constants';
import { fd, rel, sum } from '../lib/dates';
import { isDone, isRcv, isUncountedCardBill, type Engine } from '../lib/engine';
import { CURSYM, money, type MoneyOpts } from '../lib/money';
import { reducedMotion } from '../lib/themes';
import type { Note, Tx } from '../lib/types';
import { Ic } from './Icon';

/** Internal link with client-side navigation. */
export function A({ to, children, className, style, onClick }: { to: string; children: ReactNode; className?: string; style?: React.CSSProperties; onClick?: () => void }) {
  return <a href={hrefFor(to)} className={className} style={style} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); onClick?.(); navigate(to); }}>{children}</a>;
}
/** Chart wrapper: redraws at real pixel size whenever it resizes or its data changes. */
export function Chart({ draw, deps, sm, label }: { draw: (el: HTMLElement) => void; deps: unknown[]; sm?: boolean; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const fn = useRef(draw); fn.current = draw;
  useEffect(() => {
    const el = ref.current; if (!el) return;
    fn.current(el);
    const ro = new ResizeObserver(() => fn.current(el)); ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return <div className={'fig' + (sm ? ' sm' : '')} ref={ref} aria-label={label} role="img" />;
}
const last = new Map<string, number>();
/** Animated money counter (respects reduced motion). */
export function Count({ k, v, mask, ...o }: { k: string; v: number; mask?: boolean } & MoneyOpts) {
  const { set } = useApp();
  const [shown, setShown] = useState(() => (last.has(k) ? last.get(k)! : v));
  useEffect(() => {
    const from = last.has(k) ? last.get(k)! : v; last.set(k, v);
    if (reducedMotion(set) || from === v) { setShown(v); return; }
    let raf = 0; const t0 = performance.now();
    const step = (n: number) => { const p = Math.min(1, (n - t0) / 900), e = 1 - Math.pow(1 - p, 3); setShown(from + (v - from) * e); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [k, v, set]);
  return <span>{mask ? CURSYM + ' ••••••' : money(shown, o)}</span>;
}
export const Head = ({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) => (
  <div className="top"><h1>{title}{sub ? <span className="sub">{sub}</span> : null}</h1>{right}</div>
);
export const Empty = ({ icon, children }: { icon: string; children: ReactNode }) => <div className="empty"><Ic k={icon} />{children}</div>;
export const Bar = ({ p, cls = '', color, h }: { p: number; cls?: string; color?: string; h?: number }) => (
  <div className={'bar ' + cls} style={h ? { height: h } : undefined}><i style={{ ['--w' as string]: Math.max(0, Math.min(100, p * 100)) + '%', background: color }} /></div>
);
export const lvl = (x: number) => (x > 1 ? 'o' : x >= 0.75 ? 'w' : '');
export function Mh({ title, close }: { title: ReactNode; close: () => void }) {
  return <div className="mh"><h2>{title}</h2><button className="ib" type="button" onClick={close} aria-label="Close"><Ic k="x" /></button></div>;
}
export function catTotals(list: Tx[], eng: Engine) {
  const m: Record<string, number> = {};
  for (const t of list) m[t.category] = (m[t.category] || 0) + +t.amount;
  return Object.entries(m).map(([n, v]) => ({ n, v, c: eng.catInfo(n).c })).sort((a, b) => b.v - a.v);
}
export function CatList({ items }: { items: { n: string; v: number; c: string }[] }) {
  const tot = sum(items, (x) => x.v);
  if (!items.length) return <div className="mute">No spending in this period.</div>;
  return <>{items.slice(0, 7).map((x) => <div className="cl" key={x.n}><i style={{ background: x.c }} /><span>{x.n}</span><b>{money(x.v)}</b><small className="mute nowrap">{Math.round(x.v / tot * 100)}%</small></div>)}</>;
}

/* ---------- entry rows ---------- */
export interface RowActions { toggle: (id: string) => void; edit: (id: string) => void; remove: (id: string) => void; toExp?: (id: string) => void }
export function Amount({ t }: { t: Tx }) {
  const s = t.type === 'income' ? 1 : t.type === 'expense' ? -1 : 0, done = isDone(t);
  if (t.type === 'activity' && !+t.amount) return <div className="a" />;
  if (isUncountedCardBill(t)) return <div className="a mute">{money(t.amount)}</div>;
  return <div className={'a ' + (t.type === 'income' && done ? 'pos' : !done ? 'mute' : '')}>{money(s * t.amount, { sign: s !== 0 })}</div>;
}
export function TxRow({ t, eng, act, date, tick = true, acts = true }: { t: Tx; eng: Engine; act: RowActions; date?: boolean; tick?: boolean; acts?: boolean }) {
  const ci = eng.catInfo(t.category, t.type), done = isDone(t);
  const verb = t.type === 'income' ? 'received' : t.type === 'expense' ? 'paid' : 'completed';
  const r = rel(t.date, eng.today);
  const meta = [date ? (r === 'Today' || r === 'Tomorrow' ? r : fd(t.date)) : '', t.time || '', (t.title || t.category) !== t.category ? t.category : '', t.method && t.type !== 'activity' && acts ? t.method : ''].filter(Boolean).join(' · ');
  return (
    <div className={`li ${tick ? 'tk' : ''} ${t.type === 'activity' && done ? 'done' : ''}`}>
      {tick && <button className={'tick ' + (done ? 'on' : '')} onClick={() => act.toggle(t.id)} aria-label={done ? 'Mark as not ' + verb : 'Mark as ' + verb} title={done ? 'Undo' : 'Mark as ' + verb}><Ic k="check" /></button>}
      <div className="ic" style={{ ['--c' as string]: ci.c }}><Ic k={ci.i} /></div>
      <div className="t"><b>{t.title || t.category}</b>
        <small>{meta} <span className="pill" style={{ ['--c' as string]: ST_COL[t.status] || 'var(--mute)' }}>{ST_LABEL[t.status] || t.status}</span>
          {isUncountedCardBill(t) && <span className="pill" title="Your card purchases were already logged one by one, so this payment isn't counted again">Not counted again</span>}
          {t.recId && <Ic k="repeat" />}{t.remind && !t.remindDone && <Ic k="bell" />}{t.demo && <span className="pill demo">Demo</span>}
          {t.type === 'income' && isRcv(t) && t.recvDate && t.recvDate !== t.date && <span>received {fd(t.recvDate)}</span>}</small></div>
      <Amount t={t} />
      {acts && <div className="acts">
        {t.type === 'activity' && +t.amount > 0 && !done && act.toExp && <button className="ib s" onClick={() => act.toExp!(t.id)} title="Record as expense" aria-label="Record as expense"><Ic k="wallet" /></button>}
        <button className="ib s" onClick={() => act.edit(t.id)} aria-label="Edit"><Ic k="edit" /></button>
        <button className="ib s" onClick={() => act.remove(t.id)} aria-label={t.virtual ? 'Skip this occurrence' : 'Delete'}><Ic k={t.virtual ? 'skip' : 'trash'} /></button>
      </div>}
    </div>
  );
}
export function NoteRow({ n, onDone, onEdit, onDel }: { n: Note; onDone: () => void; onEdit: () => void; onDel: () => void }) {
  const tg = NOTE_TAGS.find((x) => x[0] === n.tag) || NOTE_TAGS[4];
  return (
    <div className={'li ' + (n.done ? 'done' : '')}>
      <button className={'tick ' + (n.done ? 'on' : '')} onClick={onDone} aria-label="Mark note done"><Ic k="check" /></button>
      <div className="ic" style={{ ['--c' as string]: tg[3] }}><Ic k={tg[2]} /></div>
      <div className="t"><b style={{ whiteSpace: 'normal' }}>{n.text}</b><small>{n.time ? n.time + ' · ' : ''}{tg[1]}{n.remind && !n.remindDone && <> · <Ic k="bell" /> {n.remind.replace('T', ' ')}</>}{n.demo && <span className="pill demo">Demo</span>}</small></div>
      <div className="acts"><button className="ib s" onClick={onEdit} aria-label="Edit note"><Ic k="edit" /></button><button className="ib s" onClick={onDel} aria-label="Delete note"><Ic k="trash" /></button></div>
    </div>
  );
}
export function Banners() {
  const { eng, status } = useApp();
  const [open, setOpen] = useState(false);
  const od = eng.overdue();
  const items: { key: string; lvl: number; text: string; to?: string }[] = [];
  if (od.length) items.push({ key: 'od', lvl: 2, text: `${od.length} bill${od.length > 1 ? 's' : ''} overdue · ${money(sum(od, (x) => x.amount))}`, to: '/bills' });
  for (const a of eng.alerts()) items.push(a);
  if (status.mode === 'local') items.push({ key: 'local', lvl: 0, text: 'Saving on this device only. Connect Supabase (see README) to sync, and back up from Settings › Data.' });
  if (!items.length) return null;
  items.sort((x, y) => y.lvl - x.lvl);
  const col = (l: number) => (l === 2 ? 'var(--neg)' : l === 1 ? 'var(--warn)' : 'var(--info)');
  const one = (it: typeof items[number], extra?: React.ReactNode) => <div key={it.key} className="banner" style={{ ['--c' as string]: col(it.lvl) }}><Ic k={it.lvl ? 'warn' : 'info'} /><span>{it.text}</span>
    {it.to && <A to={it.to} className="btn s g" style={{ marginLeft: 'auto' }}>Review</A>}{extra}</div>;
  if (items.length === 1) return one(items[0]);
  if (!open) return one(items[0], <button className="btn s g" style={{ marginLeft: items[0].to ? 0 : 'auto' }} onClick={() => setOpen(true)} aria-expanded={false}>+{items.length - 1} more</button>);
  return <>{items.map((it, i) => one(it, i === 0 ? <button className="btn s g" style={{ marginLeft: it.to ? 0 : 'auto' }} onClick={() => setOpen(false)} aria-expanded>Show less</button> : undefined))}</>;
}
/** Generic confirm dialog. */
export function confirmBox(title: string, text: string, btns: { label: string; cls?: string; run: () => void }[], typed?: string) {
  openModal((close) => <Confirm title={title} text={text} btns={btns} typed={typed} close={close} />);
}
function Confirm({ title, text, btns, typed, close }: { title: string; text: string; btns: { label: string; cls?: string; run: () => void }[]; typed?: string; close: () => void }) {
  const [v, setV] = useState(''), [bad, setBad] = useState(false);
  return <>
    <Mh title={title} close={close} />
    <p className="mute" style={{ margin: 0 }}>{text}</p>
    {typed && <label className="f mt">Type {typed} to confirm<input className={'in ' + (bad ? 'bad' : '')} value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" autoFocus /></label>}
    <div className="mf"><button className="btn g" onClick={close}>Cancel</button>
      {btns.map((b) => <button key={b.label} className={'btn ' + (b.cls || 'p')} onClick={() => { if (typed && v.trim() !== typed) { setBad(true); return; } close(); b.run(); }}>{b.label}</button>)}</div>
  </>;
}
