import { useEffect, useRef } from 'react';
import { useApp } from '../app/ctx';
import { safe } from '../app/actions';
import { useRowActions } from '../app/rows';
import { ui, useUI } from '../app/ui';
import { confirmBox, Empty, Head, NoteRow, TxRow } from '../components/common';
import { Ic } from '../components/Icon';
import { addD, addM, dDiff, dim, fd, fdl, mlabel, monday, pad, rel, sum, ym } from '../lib/dates';
import { isPaid, isPlannedExp, type DayRoll } from '../lib/engine';
import { money } from '../lib/money';
import type { Tx } from '../lib/types';
import { openCalc } from '../modals/Calculator';
import { openDayBudget, openNote } from '../modals/forms';
import { openTx } from '../modals/TxForm';

const cellVal = (r: DayRoll, show: string) => (show === 'day' ? r.res : r.net);

export default function Calendar() {
  const { eng, set, t } = useApp();
  const u = useUI();
  const k = u.calM, first = k + '-01', last = k + '-' + pad(dim(k)), g0 = monday(first), weeks = Math.ceil((dDiff(g0, last) + 1) / 7), gEnd = addD(g0, weeks * 7 - 1);
  const R = eng.roll(gEnd > t ? gEnd : t), N = eng.notesBy(), bd = eng.byDate(), V = eng.virtuals(g0, gEnd);
  const vm: Record<string, Tx[]> = {}; for (const v of V) (vm[v.date] = vm[v.date] || []).push(v);
  const a = [first, set.rollStart || first].sort()[1], b = last < t ? last : t;
  const sm = { b: 0, s: 0, sv: 0, ov: 0 }; let acc: number | null = null;
  if (a <= b) for (let d = a; d <= b; d = addD(d, 1)) { const r = R[d]; if (!r) continue; sm.b += r.b; sm.s += r.spent; if (r.res >= 0) sm.sv += r.res; else sm.ov += r.res; acc = r.net; }
  const tom = eng.roll(addD(t, 1))[addD(t, 1)];
  const panelRef = useRef<HTMLDivElement>(null);
  const pick = (d: string) => { ui.set({ sel: d, ...(u.calView === 'month' && ym(d) !== u.calM ? { calM: ym(d) } : {}) }); if (innerWidth <= 1200) setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
  const nav = (n: number) => { if (u.calView === 'month') { const m = addM(u.calM, n); ui.set({ calM: m, sel: m === ym(t) ? t : m + '-01' }); } else { const s = addD(u.sel, u.calView === 'week' ? 7 * n : n); ui.set({ sel: s, calM: ym(s) }); } };
  const { store } = useApp();
  let body: React.ReactNode;
  if (u.calView === 'month') {
    const cells = [];
    for (let i = 0; i < weeks * 7; i++) {
      const d = addD(g0, i), r = R[d], E = (bd[d] || []).concat(vm[d] || []), n = N[d] || [];
      const dots: string[] = [];
      if (E.some((x) => x.type === 'income')) dots.push('di'); if (E.some(isPaid)) dots.push('de'); if (E.some(isPlannedExp)) dots.push('db'); if (E.some((x) => x.type === 'activity')) dots.push('da'); if (n.length) dots.push('dn');
      const spentAll = d <= t ? eng.daySpentAll(d) : 0;
      let heat = '';
      let style: React.CSSProperties | undefined;
      if (r && d <= t && spentAll > 0) { const x = Math.min(1, Math.abs(r.res) / Math.max(r.b, 1)); heat = r.res >= 0 ? 'hp' : 'hn'; style = { ['--h' as string]: Math.round(10 + 30 * x) + '%' }; }
      const v = r && d <= t ? cellVal(r, set.calShow) : null;
      const planned = d > t ? eng.dayPlanned(d) : 0;
      cells.push(<button key={d} className={`d ${ym(d) !== k ? 'out' : ''} ${d === t ? 'today' : ''} ${d === u.sel ? 'sel' : ''} ${heat}`} style={style} data-d={d} onClick={() => pick(d)}
        aria-label={fdl(d) + (v !== null ? ', ' + money(v, { sign: true }) : '') + (spentAll ? `, spent ${money(spentAll)}` : '')}>
        <span className="n">{+d.slice(8)}</span>
        {v !== null ? <span className={'net ' + (v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : 'z')}>{money(v, { sign: true, short: true })}</span> : planned ? <span className="net pl">{money(planned, { short: true })}</span> : <span className="net z">&nbsp;</span>}
        {spentAll > 0 && <span className="spt">{money(spentAll, { short: true })} spent</span>}
        <span className="dots">{dots.slice(0, 4).map((c) => <i key={c} className={c} />)}</span></button>);
    }
    body = <div className="card cal"><div className="wk">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => <span key={x}>{x}</span>)}</div><div className="days">{cells}</div>
      <div className="calkey"><span><i className="di" />Income</span><span><i className="de" />Spent</span><span><i className="db" />Planned / bill</span><span><i className="da" />Activity</span><span><i className="dn" />Note</span>
        <span><i className="hk hp" />Money left</span><span><i className="hk hn" />Overspent</span><span><b className="pos">+</b> saved · <b className="neg">−</b> overspent ({set.calShow === 'day' ? 'each day on its own' : 'including carry-forward'})</span></div></div>;
  } else if (u.calView === 'week') {
    const w0 = monday(u.sel);
    body = <div className="card"><div className="week">{[...Array(7)].map((_, i) => { const d = addD(w0, i), r = eng.roll(d > t ? d : t)[d], E = eng.entriesOn(d).slice().sort((x, y) => (x.time || '99').localeCompare(y.time || '99')), n = N[d] || []; const v = r && d <= t ? cellVal(r, set.calShow) : null;
      return <div key={d} className={'wcol ' + (d === t ? 'today' : '')} onClick={() => pick(d)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') pick(d); }}>
        <h4><span>{fd(d, { weekday: 'short', day: 'numeric' })}</span>{v !== null && <span className={v < 0 ? 'neg' : 'pos'} style={{ fontSize: 12 }}>{money(v, { sign: true, short: true })}</span>}</h4>
        {E.map((x) => <div key={x.id} className="went" style={{ ['--c' as string]: x.type === 'income' ? 'var(--pos)' : x.type === 'activity' ? 'var(--info)' : isPaid(x) ? 'var(--neg)' : 'var(--warn)' }}><b>{x.title || x.category}</b>{+x.amount > 0 && <span className="mute">{money(x.amount)}</span>}</div>)}
        {n.map((x) => <div key={x.id} className="went" style={{ ['--c' as string]: 'var(--mute)' }}><b>{x.text}</b></div>)}
        {!E.length && !n.length && <div className="mute" style={{ fontSize: 12 }}>Free day</div>}</div>; })}</div></div>;
  } else body = <div className="card"><Timeline d={u.sel} big /></div>;
  const title = u.calView === 'month' ? mlabel(k) : u.calView === 'week' ? `Week of ${fd(monday(u.sel), { day: 'numeric', month: 'short' })}` : fd(u.sel, { weekday: 'short', day: 'numeric', month: 'long' });
  return <>
    <Head title="Calendar" sub="Your daily allowance rolls forward: unspent money adds to tomorrow, overspending comes out of it." />
    <div className="calbar">
      <button className="ib" data-act="calnav" data-n="-1" onClick={() => nav(-1)} aria-label="Previous"><Ic k="left" /></button><h2>{title}</h2><button className="ib" data-act="calnav" data-n="1" onClick={() => nav(1)} aria-label="Next"><Ic k="right" /></button>
      <button className="btn s" data-act="caltoday" onClick={() => ui.set({ sel: t, calM: ym(t) })}>Today</button>
      <div className="seg" role="tablist" aria-label="Calendar view">{(['month', 'week', 'day'] as const).map((v) => <button key={v} className={u.calView === v ? 'on' : ''} data-v={v} onClick={() => ui.set({ calView: v, calM: ym(u.sel) })}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div>
      <div className="seg" aria-label="Amount shown under each date">{([['net', 'With carry'], ['day', 'Day only']] as const).map(([v, l]) => <button key={v} className={set.calShow === v ? 'on' : ''} onClick={() => store.saveSet({ calShow: v })}>{l}</button>)}</div>
      <span style={{ flex: 1 }} /><button className="ib" onClick={() => openCalc()} aria-label="Calculator" title="Calculator"><Ic k="calc" /></button><button className="btn p s" onClick={() => openTx({ type: 'expense', date: u.sel })}><Ic k="plus" />Add</button>
    </div>
    <div className="calsum"><div><small>Allowed so far</small><b>{a <= b ? money(sm.b) : '—'}</b></div><div><small>Actually spent</small><b>{a <= b ? money(sm.s) : '—'}</b></div><div><small>Saved (days under)</small><b className="pos">{a <= b ? money(sm.sv, { sign: true }) : '—'}</b></div>
      <div><small>Overspent (days over)</small><b className="neg">{a <= b ? money(sm.ov, { sign: true }) : '—'}</b></div><div><small>Accumulated allowance</small><b className={acc !== null && acc < 0 ? 'neg' : 'pos'}>{acc !== null ? money(acc, { sign: true }) : '—'}</b></div><div><small>Available tomorrow</small><b>{tom ? money(tom.avail) : '—'}</b></div></div>
    <div className="calwrap"><div>{body}</div><div className="card panel" id="daypanel" ref={panelRef}><DayPanel d={u.sel} /></div></div>
  </>;
}
function DayPanel({ d }: { d: string }) {
  const { store, eng, set, t } = useApp();
  const act = useRowActions();
  const r = eng.roll(d > t ? d : t)[d], E = eng.entriesOn(d), planned = E.filter(isPlannedExp), actual = E.filter(isPaid), inc = E.filter((x) => x.type === 'income'), acts = E.filter((x) => x.type === 'activity');
  const notes = (eng.notesBy()[d] || []).slice().sort((x, y) => (x.time || '99').localeCompare(y.time || '99')), fx = eng.dayFixed(d);
  useEffect(() => { /* keep selection valid */ }, [d]);
  let st: React.ReactNode;
  if (!r) st = <span className="status n">ROLLOVER STARTS {fd(set.rollStart || t).toUpperCase()}</span>;
  else if (d > t) st = <span className="status n"><Ic k="clock" />UPCOMING · PROJECTED</span>;
  else if (r.net < 0) st = <span className="status o"><Ic k="warn" />OVER BUDGET</span>;
  else if (d === t) st = <span className="status s"><Ic k="checkc" />{r.spent ? 'ON TRACK TODAY' : 'NOTHING SPENT YET'}</span>;
  else st = r.res >= 0 ? <span className="status s"><Ic k="checkc" />SAVED TODAY</span> : <span className="status s" style={{ color: 'var(--warn)', background: 'color-mix(in srgb,var(--warn) 16%,transparent)' }}><Ic k="info" />OVER DAY BUDGET · COVERED BY CARRY</span>;
  const sec = (lbl: string, list: Tx[], empty: string) => <><div className="sec"><span>{lbl}</span><span>{list.length ? money(sum(list, (x) => x.amount)) : ''}</span></div>
    {list.length ? list.map((x) => <TxRow key={x.id} t={x} eng={eng} act={act} />) : <div className="mute" style={{ fontSize: 13, padding: 4 }}>{empty}</div>}</>;
  return <>
    <div className="row" style={{ justifyContent: 'space-between' }}><div><div className="mute" style={{ fontSize: 12.5, fontWeight: 700 }}>{rel(d, t)}</div><h2 style={{ margin: 0, font: '600 22px/1.2 var(--fs)' }}>{fd(d, { day: 'numeric', month: 'long', year: 'numeric' })}</h2></div>
      <button className="btn s" data-act="daybudget" onClick={() => openDayBudget(d)}><Ic k="edit" />Budget</button></div>
    {r && <div className="rb mt"><div className="r"><span>Daily budget{(set.dayBudgets || {})[d] !== undefined ? ' (custom)' : ''}</span><b>{money(r.b)}</b></div><div className="r"><span>Previous carry-forward</span><b className={r.carry < 0 ? 'neg' : r.carry > 0 ? 'pos' : ''}>{money(r.carry, { sign: true })}</b></div>
      <div className="r"><span>Total available allowance</span><b>{money(r.avail)}</b></div><div className="r"><span>Actual spending</span><b>{money(r.spent)}</b></div>
      <div className="r tot"><span>{r.net < 0 ? 'Overspending' : 'Unspent allowance'}</span><b className={r.net < 0 ? 'neg' : 'pos'}>{money(r.net, { sign: true })}</b></div>
      {d <= t && <div className="r"><span className="mute">This day alone (budget − spent)</span><b className={r.res < 0 ? 'neg' : 'pos'}>{money(r.res, { sign: true })}</b></div>}
      {fx > 0 && <div className="r"><span className="mute">Fixed costs paid (outside daily budget)</span><b>{money(fx)}</b></div>}</div>}
    {st}
    <div className="sec" style={{ marginTop: 12 }}><span>Daily planned expense</span><span>{money(eng.dayPlanned(d))}</span></div>
    <div className="chips" style={{ margin: '8px 0' }}>
      <button className="chip" onClick={() => openTx({ type: 'expense', date: d })}><Ic k="out" />Expense</button><button className="chip" onClick={() => openTx({ type: 'income', date: d })}><Ic k="in" />Income</button>
      <button className="chip" onClick={() => openTx({ type: 'activity', date: d })}><Ic k="activity" />Activity</button><button className="chip" onClick={() => openNote({ date: d })}><Ic k="note" />Plan / note</button><button className="chip" onClick={() => openNote({ date: d, reminder: true })}><Ic k="bell" />Reminder</button></div>
    {sec('Planned expenses', planned, 'None planned')}{sec('Actual expenses', actual, 'None')}{inc.length > 0 && sec('Income', inc, '')}{sec('Activities', acts, 'No activities')}
    <div className="sec"><span>Notes & plans</span><span /></div>
    {notes.length ? notes.map((n) => <NoteRow key={n.id} n={n} onDone={() => safe(() => store.put('notes', { ...n, done: !n.done }))} onEdit={() => openNote({ id: n.id })}
      onDel={() => confirmBox('Delete this note?', n.text, [{ label: 'Delete', cls: 'd', run: () => store.del('notes', n.id) }])} />) : <div className="mute" style={{ fontSize: 13, padding: 4 }}>No notes yet</div>}
    <div className="sec"><span>Timeline</span></div><Timeline d={d} />
  </>;
}
export function Timeline({ d, big }: { d: string; big?: boolean }) {
  const { eng } = useApp();
  const E = eng.entriesOn(d).map((x) => ({ k: x.id, time: x.time, title: x.title || x.category, sub: (+x.amount ? money(x.amount) + ' · ' : '') + (x.status ? x.status[0].toUpperCase() + x.status.slice(1) : ''), c: x.type === 'income' ? 'var(--pos)' : x.type === 'activity' ? 'var(--info)' : isPaid(x) ? 'var(--neg)' : 'var(--warn)' }))
    .concat((eng.notesBy()[d] || []).map((n) => ({ k: n.id, time: n.time, title: n.text, sub: 'Note', c: 'var(--mute)' }))).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  if (!E.length) return big ? <Empty icon="cal">Nothing on this day yet. Add an expense, activity or plan.</Empty> : <div className="mute" style={{ fontSize: 13 }}>Empty day</div>;
  return <>{big && <h3><Ic k="clock" />{fdl(d)}</h3>}<div className="tl">{E.map((e) => <div key={e.k} className="te" style={{ ['--c' as string]: e.c }}><small>{e.time || 'Any time'}</small><b>{e.title}</b> <span className="mute">{e.sub}</span></div>)}</div></>;
}
