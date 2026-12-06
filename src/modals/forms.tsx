import { useState } from 'react';
import { useApp } from '../app/ctx';
import { loadDemo, quickSpend, safe, saveRent, saveSalary, skipOcc } from '../app/actions';
import { navigate, openModal, toast } from '../app/ui';
import { confirmBox, Mh } from '../components/common';
import { Ic } from '../components/Icon';
import { GOAL_ICONS, INC_SRC, NOTE_TAGS } from '../lib/constants';
import { addM, fd, isDate, r2, today, uid, ym } from '../lib/dates';
import { effDate, isPaid, isRcv } from '../lib/engine';
import { CUR, money, num } from '../lib/money';
import type { Goal, Note, Rec } from '../lib/types';
import { goalError, noteError, recError } from '../lib/validate';
import { openCalc } from './Calculator';

/* ---------------- delete with clear consequences ---------------- */
export function askDelete(id: string) { openModal((close) => <DeleteAsk id={id} close={close} />); }
function DeleteAsk({ id, close }: { id: string; close: () => void }) {
  const { store, eng } = useApp();
  const t = eng.findTx(id);
  if (!t) return <><Mh title="Not found" close={close} /><p className="mute">That entry no longer exists.</p></>;
  if (t.virtual) return <><Mh title="Skip this occurrence?" close={close} /><p className="mute" style={{ margin: 0 }}>{t.title} on {fd(t.date, { day: 'numeric', month: 'long' })} will be skipped. The rest of the series stays.</p>
    <div className="mf"><button className="btn g" onClick={close}>Cancel</button><button className="btn d" onClick={() => { close(); skipOcc(store, t.recId!, t.occ!); }}>Skip</button></div></>;
  const effect = isPaid(t) && eng.counted(t) ? ` ${money(t.amount)} will be returned to your balance.` : isRcv(t) && eng.counted(t) ? ` ${money(t.amount)} will be removed from your balance.` : '';
  const doDel = () => { store.del('tx', t.id); toast('Entry deleted', 'acc', { action: 'Undo', onAction: () => safe(() => store.put('tx', t)) }); };
  return <>
    <Mh title="Delete this entry?" close={close} />
    <p className="mute" style={{ margin: 0 }}>{t.title} · {money(t.amount)} on {fd(t.date, { day: 'numeric', month: 'long' })}.{effect}{t.recId ? ' It belongs to a repeating payment: deleting it alone puts the bill back as unpaid.' : ''}</p>
    <div className="mf"><button className="btn g" onClick={close}>Cancel</button>
      {t.recId && store.data.rec[t.recId] && <button className="btn d" onClick={() => { close(); store.del('tx', t.id); skipOcc(store, t.recId!, t.occ!); }}>Delete & skip this bill</button>}
      <button className="btn d" onClick={() => { close(); doDel(); }}>Delete</button></div>
  </>;
}
export function catQuick(done?: (n: string) => void) { openModal((close) => <CatQuick close={close} done={done} />); }
function CatQuick({ close, done }: { close: () => void; done?: (n: string) => void }) {
  const { store, eng } = useApp();
  const [n, setN] = useState(''), [c, setC] = useState('#14b8a6'), [err, setErr] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); const name = n.trim();
    if (!name || name.length > 28 || eng.cats().some((x) => x.n.toLowerCase() === name.toLowerCase())) { setErr(name ? 'That category already exists (or is longer than 28 letters).' : 'Enter a name.'); return; }
    store.saveSet({ customCats: (store.data.set.customCats || []).concat({ n: name, i: 'tag', c }) }); close(); done?.(name); }}>
    <Mh title="New category" close={close} />
    <div className="fg"><label className="f full">Name<input className="in" value={n} onChange={(e) => setN(e.target.value)} maxLength={28} autoFocus /></label>
      <label className="f">Colour<input className="in" type="color" value={c} onChange={(e) => setC(e.target.value)} style={{ padding: 4 }} /></label></div>
    <div className="err">{err}</div><div className="mf"><button className="btn p" type="submit">Add</button></div></form>;
}

/* ---------------- two-click spend popup ---------------- */
export function openSpend(name: string, category = name) { openModal((close) => <SpendPopup name={name} category={category} close={close} />); }
function SpendPopup({ name, category, close }: { name: string; category: string; close: () => void }) {
  const { store, eng } = useApp();
  const ci = eng.catInfo(category);
  const [a, setA] = useState(''), [err, setErr] = useState('');
  const save = (v = a) => { const n = num(v); if (!(n > 0) || n > 1e11) { setErr('Enter how much you spent.'); return; } if (quickSpend(store, name, n, category)) close(); };
  return <form className="spend" onSubmit={(e) => { e.preventDefault(); save(); }}>
    <div className="spendh"><span className="qi" style={{ ['--c' as string]: ci.c }}><Ic k={ci.i} /></span><div><h2>{name}</h2><small className="mute">Paid now · {new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · today</small></div>
      <button className="ib" type="button" onClick={close} aria-label="Close" style={{ marginLeft: 'auto' }}><Ic k="x" /></button></div>
    <label className="f">How much did you spend?<span className="amtw"><input className={'in amt ' + (err ? 'bad' : '')} inputMode="decimal" value={a} onChange={(e) => { setA(e.target.value); setErr(''); }} placeholder={'0'} autoFocus aria-label={`Amount spent on ${name}`} />
      <button type="button" className="ib" aria-label="Use calculator" onClick={() => openCalc({ pick: (v) => setA(String(v)) })}><Ic k="calc" /></button></span></label>
    <div className="chips" style={{ marginTop: 10 }}>{[50, 100, 200, 500].map((v) => <button type="button" key={v} className="chip" onClick={() => setA(String(v))}>{money(v)}</button>)}</div>
    <div className="err" role="alert">{err}</div>
    <button className="btn p big" type="submit" style={{ width: '100%', marginTop: 14 }}><Ic k="check" />Save {num(a) > 0 ? money(num(a)) : ''}</button>
  </form>;
}

/* ---------------- rent ---------------- */
export function openRent() { openModal((close) => <RentForm close={close} />); }
function RentForm({ close }: { close: () => void }) {
  const { store, eng } = useApp();
  const st = eng.rentStatus();
  const [a, setA] = useState(String(st?.rule.amount ?? 5500)), [day, setDay] = useState(String(+(st?.due || st?.rule.start || '0000-00-01').slice(8) || 1)), [err, setErr] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); const n = num(a), dd = Math.round(num(day));
    if (!(n > 0)) { setErr('Enter the monthly rent.'); return; } if (!(dd >= 1 && dd <= 31)) { setErr('Due date must be a day between 1 and 31.'); return; }
    if (saveRent(store, eng, r2(n), dd)) { toast(`Rent set to ${money(n)}, due on day ${dd} each month`, 'pos'); close(); } }}>
    <Mh title="Monthly rent" close={close} />
    <div className="fg"><label className="f">Rent amount<input className="in amt" inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} autoFocus /></label>
      <label className="f">Due on day of the month<input className="in amt" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} /></label></div>
    <p className="mute" style={{ fontSize: 13 }}>Rent shows as Pending until you mark it paid. Each month can only be paid once, so it is never deducted twice. A new amount applies to months not yet paid.</p>
    <div className="err">{err}</div>
    <div className="mf">{st && <button type="button" className="btn d" style={{ marginRight: 'auto' }} onClick={() => { close(); confirmBox('Remove the rent card?', 'Future rent will no longer be planned. Rent you already paid stays in your history.', [{ label: 'Remove', cls: 'd', run: () => { store.del('rec', st.rule.id); store.saveSet({ rentId: '' }); } }]); }}>Remove rent</button>}
      <button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save</button></div>
  </form>;
}

/* ---------------- salary ---------------- */
export function openSalary() { openModal((close) => <SalaryForm close={close} />); }
function SalaryForm({ close }: { close: () => void }) {
  const { store, eng } = useApp();
  const st = eng.salaryStatus();
  const [a, setA] = useState(st ? String(st.rule.amount) : ''), [day, setDay] = useState(String(+(st?.rule.start || '0000-00-01').slice(8) || 1)), [err, setErr] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); const n = num(a), dd = Math.round(num(day));
    if (!(n > 0)) { setErr('Enter your monthly salary.'); return; } if (!(dd >= 1 && dd <= 31)) { setErr('Payday must be a day between 1 and 31.'); return; }
    if (saveSalary(store, eng, r2(n), dd)) { toast(`Salary ${money(n)} on day ${dd} each month`, 'pos'); close(); } }}>
    <Mh title="Monthly salary" close={close} />
    <div className="fg"><label className="f">Salary amount<input className="in amt" inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} autoFocus placeholder="0" /></label>
      <label className="f">Payday (day of the month)<input className="in amt" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} /></label></div>
    <p className="mute" style={{ fontSize: 13 }}>Salary is added to your balance only when you tap <b>Salary received</b>, so expected money is never counted early. The card then shows what you've spent since payday and what's left until the next one.</p>
    <div className="err">{err}</div>
    <div className="mf">{st && <button type="button" className="btn d" style={{ marginRight: 'auto' }} onClick={() => { close(); confirmBox('Remove the salary card?', 'Future salary will no longer be expected. Salary you already received stays in your history.', [{ label: 'Remove', cls: 'd', run: () => { store.del('rec', st.rule.id); store.saveSet({ salaryId: '' }); } }]); }}>Remove</button>}
      <button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save</button></div>
  </form>;
}

/* ---------------- notes & plans ---------------- */
export function openNote(o: { id?: string; date?: string; reminder?: boolean } = {}) { openModal((close) => <NoteForm o={o} close={close} />); }
function NoteForm({ o, close }: { o: { id?: string; date?: string; reminder?: boolean }; close: () => void }) {
  const { store } = useApp();
  const old = o.id ? store.data.notes[o.id] : undefined;
  const [d, setD] = useState<Note>(old ? { ...old } : { id: uid(), date: o.date || today(), text: '', tag: o.reminder ? 'reminder' : 'plan', time: '', remind: o.reminder ? (o.date || today()) + 'T09:00' : '' });
  const [err, setErr] = useState('');
  const up = (p: Partial<Note>) => setD((x) => ({ ...x, ...p }));
  return <form onSubmit={(e) => { e.preventDefault(); const n: Note = { ...d, text: d.text.trim(), remindDone: old && old.remind === d.remind ? !!old.remindDone : false, created: old ? old.created : Date.now(), done: old ? !!old.done : false };
    if (o.reminder && !n.remind) { setErr('Choose when to be reminded.'); return; } const er = noteError(n); if (er) { setErr(er); return; }
    if (safe(() => store.put('notes', n))) { toast(o.reminder ? 'Reminder set' : 'Saved', 'pos'); close(); } }}>
    <Mh title={old ? 'Edit note' : o.reminder ? 'Add reminder' : 'Add daily plan / note'} close={close} />
    <div className="fg"><label className="f full">{o.reminder ? 'Remind me to…' : 'What is the plan?'}<textarea className="in" maxLength={1000} value={d.text} onChange={(e) => up({ text: e.target.value })} autoFocus placeholder="What you plan to do, where to travel, what to buy…" /></label>
      <div className="full chips">{NOTE_TAGS.map(([k, l, i, c]) => <button type="button" key={k} className={'chip ' + (d.tag === k ? 'on' : '')} onClick={() => up({ tag: k })}><span style={{ color: c, display: 'inline-flex' }}><Ic k={i} /></span>{l}</button>)}</div>
      <label className="f">Date<input className="in" type="date" value={d.date} onChange={(e) => up({ date: e.target.value })} /></label>
      <label className="f">Time (optional)<input className="in" type="time" value={d.time || ''} onChange={(e) => up({ time: e.target.value })} /></label>
      <label className="f full">Reminder {o.reminder ? '' : '(optional)'}<input className="in" type="datetime-local" value={d.remind || ''} onChange={(e) => up({ remind: e.target.value })} /></label></div>
    <div className="err">{err}</div><div className="mf"><button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save</button></div>
  </form>;
}

/* ---------------- goals ---------------- */
export function openGoal(id?: string) { openModal((close) => <GoalForm id={id} close={close} />); }
function GoalForm({ id, close }: { id?: string; close: () => void }) {
  const { store } = useApp();
  const old = id ? store.data.goals[id] : undefined;
  const [d, setD] = useState({ name: old?.name || '', target: String(old?.target ?? ''), saved: String(old?.saved ?? 0), date: old?.date ?? addM(ym(today()), 6) + '-28', icon: old?.icon || 'shield', color: old?.color || '#22c55e' });
  const [err, setErr] = useState('');
  return <form onSubmit={(e) => { e.preventDefault();
    const g: Goal = { ...(old || {}), id: old ? old.id : uid(), name: d.name.trim(), target: r2(num(d.target)), saved: r2(num(d.saved || 0)), date: d.date, icon: d.icon, color: d.color, created: old ? old.created : Date.now(), hist: old ? old.hist || [] : [{ d: today(), a: r2(num(d.saved || 0)) }] };
    const er = goalError(g); if (er) { setErr(er); return; }
    if (!safe(() => store.put('goals', g))) return; close();
    if ((!old || old.saved < old.target) && g.saved >= g.target) celebrate(g.name); else toast('Goal saved', 'pos'); }}>
    <Mh title={old ? 'Edit goal' : 'New savings goal'} close={close} />
    <div className="fg"><label className="f full">Goal name<input className="in" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={60} placeholder="Emergency fund, new phone, travel…" autoFocus /></label>
      <label className="f">Target amount<input className="in" inputMode="decimal" value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })} /></label>
      <label className="f">{old ? 'Saved so far' : 'Already saved'}<input className="in" inputMode="decimal" value={d.saved} onChange={(e) => setD({ ...d, saved: e.target.value })} /></label>
      <label className="f full">Target date<input className="in" type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></label>
      <div className="full chips">{GOAL_ICONS.map(([i, c]) => <button type="button" key={i} aria-label={i} className={'chip ' + (d.icon === i ? 'on' : '')} onClick={() => setD({ ...d, icon: i, color: c })}><span style={{ color: c, display: 'inline-flex' }}><Ic k={i} /></span></button>)}</div></div>
    <div className="err">{err}</div><div className="mf"><button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save goal</button></div>
  </form>;
}
export function openGoalMoney(id: string, sign = 1, preset = '') { openModal((close) => <GoalMoney id={id} sign={sign} preset={preset} close={close} />); }
function GoalMoney({ id, sign, preset, close }: { id: string; sign: number; preset: string; close: () => void }) {
  const { store } = useApp();
  const g = store.data.goals[id];
  const [a, setA] = useState(preset), [err, setErr] = useState('');
  if (!g) return <><Mh title="Not found" close={close} /></>;
  return <form onSubmit={(e) => { e.preventDefault(); const n = num(a);
    if (!(n > 0)) { setErr('Enter an amount above zero.'); return; } if (sign < 0 && n > g.saved) { setErr(`You can withdraw up to ${money(g.saved)}.`); return; }
    const ng = { ...g, saved: r2(g.saved + sign * n), hist: (g.hist || []).concat({ d: today(), a: sign * n }).slice(-100) };
    if (!safe(() => store.put('goals', ng))) return; close();
    if (g.saved < g.target && ng.saved >= g.target) celebrate(g.name); else toast(`${sign > 0 ? 'Added' : 'Withdrew'} ${money(n)} ${sign > 0 ? 'to' : 'from'} ${g.name}`, 'pos'); }}>
    <Mh title={(sign > 0 ? 'Add to ' : 'Withdraw from ') + g.name} close={close} />
    <label className="f">Amount<span className="amtw"><input className="in amt" inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} autoFocus />
      <button type="button" className="ib" aria-label="Use calculator" onClick={() => openCalc({ pick: (v) => setA(String(v)) })}><Ic k="calc" /></button></span></label>
    <p className="mute" style={{ fontSize: 13 }}>Saved now: {money(g.saved)} of {money(g.target)}. Goal money is tracked separately and does not change your available balance.</p>
    <div className="err">{err}</div><div className="mf"><button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit">{sign > 0 ? 'Add money' : 'Withdraw'}</button></div>
  </form>;
}
/** "Add Savings" from Quick Add: pick a goal, or create one. */
export function openSavings(preset = '') { openModal((close) => <PickGoal preset={preset} close={close} />); }
function PickGoal({ preset, close }: { preset: string; close: () => void }) {
  const { eng } = useApp();
  const G = eng.goalsList();
  return <>
    <Mh title={preset ? `Add ${money(num(preset))} to which goal?` : 'Add savings to which goal?'} close={close} />
    {G.map((g) => <button key={g.id} className="li" style={{ width: '100%', background: 'none', border: 0, borderBottom: '1px solid var(--line)', textAlign: 'left' }} onClick={() => { close(); openGoalMoney(g.id, 1, preset); }}>
      <div className="ic" style={{ ['--c' as string]: g.color }}><Ic k={g.icon} /></div><div className="t"><b>{g.name}</b><small>{money(g.saved)} of {money(g.target)}</small></div><Ic k="right" /></button>)}
    <div className="mf"><button className="btn p" onClick={() => { close(); openGoal(); }}><Ic k="plus" />New goal</button></div>
  </>;
}
export function celebrate(name: string) {
  toast(`Goal reached: ${name}!`, 'pos', { ms: 5000 });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('rm')) return;
  const c = document.createElement('div'); c.className = 'confetti';
  const cols = ['var(--acc)', 'var(--acc2)', 'var(--pos)', 'var(--warn)', '#f472b6'];
  for (let i = 0; i < 40; i++) { const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.background = cols[i % 5]; s.style.setProperty('--x', (Math.random() - 0.5) * 200 + 'px'); s.style.animationDelay = Math.random() * 0.4 + 's'; c.appendChild(s); }
  document.body.appendChild(c); setTimeout(() => c.remove(), 2600);
}

/* ---------------- repeating payments ---------------- */
export function openRec(id?: string) { openModal((close) => <RecForm id={id} close={close} />); }
function RecForm({ id, close }: { id?: string; close: () => void }) {
  const { store, eng } = useApp();
  const old = id ? store.data.rec[id] : undefined;
  const [d, setD] = useState<Rec & { amountS: string }>(() => ({ ...(old || { id: uid(), type: 'expense', title: '', amount: 0, category: 'Rent', method: 'Bank transfer', freq: 'monthly', every: 30, start: today(), end: '', active: true, skips: [] }), amountS: old ? String(old.amount) : '' }));
  const [err, setErr] = useState('');
  const up = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }));
  const CL = d.type === 'income' ? INC_SRC : eng.cats();
  return <form onSubmit={(e) => { e.preventDefault(); const { amountS, ...rest } = d; const r: Rec = { ...rest, title: d.title.trim(), amount: r2(num(amountS)), every: +(d.every || 1), created: old?.created || Date.now() };
    const er = recError(r); if (er) { setErr(er); return; } if (safe(() => store.put('rec', r))) { toast('Repeating payment saved', 'pos'); close(); } }}>
    <Mh title={old ? 'Edit repeating payment' : 'New repeating payment'} close={close} />
    <div className="seg" style={{ marginBottom: 14 }}>{([['expense', 'Payment'], ['income', 'Income']] as const).map(([v, l]) => <button type="button" key={v} className={d.type === v ? 'on' : ''} onClick={() => up({ type: v, category: v === 'income' ? 'Salary' : 'Rent' })}>{l}</button>)}</div>
    <div className="fg"><label className="f full">Name<input className="in" value={d.title} onChange={(e) => up({ title: e.target.value })} placeholder="Rent, phone bill, salary…" maxLength={120} autoFocus /></label>
      <label className="f">Amount<input className="in" inputMode="decimal" value={d.amountS} onChange={(e) => up({ amountS: e.target.value })} /></label>
      <label className="f">Category<select className="in" value={d.category} onChange={(e) => up({ category: e.target.value })}>{CL.map((c) => <option key={c.n}>{c.n}</option>)}</select></label>
      <label className="f">Repeats<select className="in" value={d.freq} onChange={(e) => up({ freq: e.target.value as Rec['freq'] })}>{[['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['custom', 'Every N days']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      {d.freq === 'custom' ? <label className="f">Every how many days<input className="in" inputMode="numeric" value={String(d.every)} onChange={(e) => up({ every: +e.target.value })} /></label>
        : <label className="f">Payment method<select className="in" value={d.method} onChange={(e) => up({ method: e.target.value })}>{eng.methods().map((x) => <option key={x}>{x}</option>)}</select></label>}
      <label className="f">First date<input className="in" type="date" value={d.start} onChange={(e) => up({ start: e.target.value })} /></label>
      <label className="f">End date (optional)<input className="in" type="date" value={d.end || ''} onChange={(e) => up({ end: e.target.value })} /></label>
      <label className="check full"><input type="checkbox" checked={d.active !== false} onChange={(e) => up({ active: e.target.checked })} />Active</label>
      <p className="mute full" style={{ fontSize: 12.5, margin: 0 }}>Each one shows as planned on the calendar and in Bills. It only changes your balance when you tap Pay.</p></div>
    <div className="err">{err}</div><div className="mf"><button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save</button></div>
  </form>;
}

/* ---------------- budgets ---------------- */
export function openDayBudget(date: string, add = 0) { openModal((close) => <DayBudget date={date} add={add} close={close} />); }
function DayBudget({ date, add, close }: { date: string; add: number; close: () => void }) {
  const { store, eng } = useApp();
  const cur = eng.dayBudget(date), hasO = (store.data.set.dayBudgets || {})[date] !== undefined;
  const [dt, setDt] = useState(date), [b, setB] = useState(String(r2(cur + (add || 0)))), [err, setErr] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); const n = num(b); if (isNaN(n) || n < 0 || !isDate(dt)) { setErr('Enter a budget of zero or more and a valid date.'); return; }
    store.saveSet({ dayBudgets: { ...store.data.set.dayBudgets, [dt]: r2(n) } }); close(); toast(`Budget for ${fd(dt)} set to ${money(n)}`, 'pos'); }}>
    <Mh title={`Budget for ${fd(date, { day: 'numeric', month: 'long' })}`} close={close} />
    <label className="f">Date<input className="in" type="date" value={dt} onChange={(e) => setDt(e.target.value)} /></label>
    <label className="f mt">Daily budget for this day<input className="in amt" inputMode="decimal" value={b} onChange={(e) => setB(e.target.value)} autoFocus /></label>
    {add > 0 && <p className="mute" style={{ fontSize: 13 }}>{money(cur)} + {money(add)} from the calculator</p>}
    <p className="mute" style={{ fontSize: 13 }}>Default is {store.data.set.budgetMode === 'auto' ? 'set automatically from your monthly budget' : money(store.data.set.dailyBudget) + ' a day'}. Changing one day recalculates every day after it.</p>
    <div className="err">{err}</div>
    <div className="mf">{hasO && <button type="button" className="btn" style={{ marginRight: 'auto' }} onClick={() => { const o = { ...store.data.set.dayBudgets }; delete o[date]; store.saveSet({ dayBudgets: o }); close(); toast('Day budget reset to default'); }}>Use default</button>}
      <button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save</button></div>
  </form>;
}
export function openBudgets() { openModal((close) => <Budgets close={close} />, { wide: true }); }
function Budgets({ close }: { close: () => void }) {
  const { store, eng, set } = useApp();
  const [v, setV] = useState({ monthlyBudget: String(set.monthlyBudget), weeklyBudget: String(set.weeklyBudget), dailyBudget: String(set.dailyBudget) });
  const [cb, setCb] = useState<Record<string, string>>(() => Object.fromEntries(eng.cats().map((c) => [c.n, set.catBudgets?.[c.n] ? String(set.catBudgets[c.n]) : ''])));
  const [err, setErr] = useState('');
  return <form className="fg" onSubmit={(e) => { e.preventDefault(); const out: Record<string, number> = {};
    for (const [k, x] of Object.entries(v)) { const n = num(x); if (isNaN(n) || n < 0) { setErr('Budgets must be zero or more.'); return; } out[k] = r2(n); }
    const c: Record<string, number> = {}; for (const [k, x] of Object.entries(cb)) { if (!x.trim()) continue; const n = num(x); if (isNaN(n) || n < 0) { setErr(`Check the limit for ${k}.`); return; } if (n > 0) c[k] = r2(n); }
    store.saveSet({ ...out, catBudgets: c }); close(); toast('Limits saved', 'pos'); }}>
    <div className="full"><Mh title="Budgets & spending limits" close={close} /></div>
    <label className="f">Monthly budget<input className="in" inputMode="decimal" value={v.monthlyBudget} onChange={(e) => setV({ ...v, monthlyBudget: e.target.value })} /></label>
    <label className="f">Weekly budget<input className="in" inputMode="decimal" value={v.weeklyBudget} onChange={(e) => setV({ ...v, weeklyBudget: e.target.value })} /></label>
    <label className="f">Daily spending allowance<input className="in" inputMode="decimal" value={v.dailyBudget} onChange={(e) => setV({ ...v, dailyBudget: e.target.value })} /></label><div />
    <div className="full sec" style={{ margin: '4px 0 0' }}>Monthly limit per category (empty = no limit). You get a warning at 75% and an alert when you go over.</div>
    {eng.cats().map((c) => <label className="f" key={c.n}><span><span style={{ color: c.c, display: 'inline-flex', verticalAlign: '-4px', marginRight: 6 }}><Ic k={c.i} /></span>{c.n}</span><input className="in" inputMode="decimal" value={cb[c.n] || ''} onChange={(e) => setCb({ ...cb, [c.n]: e.target.value })} /></label>)}
    <div className="err full">{err}</div>
    <div className="mf full"><button type="button" className="btn g" onClick={close}>Cancel</button><button className="btn p" type="submit"><Ic k="check" />Save limits</button></div>
  </form>;
}

/* ---------------- sheets ---------------- */
export function openBalance() { openModal((close) => <BalanceSheet close={close} />); }
function BalanceSheet({ close }: { close: () => void }) {
  const { eng, t } = useApp();
  const L = eng.ledger().slice(-5).reverse(), k = ym(t);
  return <>
    <Mh title="Available balance" close={close} />
    <div className="card hero" style={{ boxShadow: 'none' }}><div className="lbl">AVAILABLE BALANCE</div><div className="bal">{money(eng.balance(), { dec: true })}</div>
      <div className="hstats"><div><small>Income this month</small><b>{money(eng.monthIncome(k))}</b></div><div><small>Spent this month</small><b>{money(eng.monthSpent(k))}</b></div><div><small>Planned (30 days)</small><b>{money(eng.upcoming(30).reduce((s, x) => s + x.amount, 0))}</b></div></div></div>
    <div className="sec">Latest changes</div>
    {L.length ? L.map((x) => <div className="li" key={x.t.id}><div className="t"><b>{x.t.title}</b><small>{fd(effDate(x.t))} · {money(x.prev, { dec: true })} → {money(x.bal, { dec: true })}</small></div><div className={'a ' + (x.amt < 0 ? 'neg' : 'pos')}>{money(x.amt, { sign: true })}</div></div>) : <div className="mute">No confirmed transactions yet.</div>}
    <div className="mf"><button className="btn p" onClick={() => { close(); navigate('/history'); }}><Ic k="history" />Full balance history</button></div>
  </>;
}

/* ---------------- first run ---------------- */
export function Onboarding({ close }: { close: () => void }) {
  const { store, eng } = useApp();
  const [f, setF] = useState({ opening: '', name: '', currency: 'INR', daily: '450', monthly: '25000', rent: '5500', due: '1', salary: '', payday: '1', demo: false });
  const [err, setErr] = useState('');
  const skip = () => {
    const t = today();
    store.saveSet({ onboarded: true, opening: 0, openDate: t, rollStart: t });
    close(); toast('Started with ₹0. Set your real starting balance any time in Settings › General.', 'acc', { ms: 6000 });
  };
  const money_ = (k: 'opening' | 'daily' | 'monthly' | 'rent' | 'salary' | 'due' | 'payday') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value.replace(k === 'due' || k === 'payday' ? /[^0-9]/g : /[^0-9.,]/g, '');
    setF((x) => ({ ...x, [k]: v })); setErr('');
  };
  return <form className="fg" onSubmit={(e) => { e.preventDefault(); const op = num(f.opening), dl = num(f.daily), mo = num(f.monthly), rent = f.rent.trim() ? num(f.rent) : 0, due = Math.round(num(f.due));
    if (isNaN(op)) { setErr('Enter your starting balance (it can be 0).'); return; }
    if (isNaN(dl) || dl < 0 || isNaN(mo) || mo < 0) { setErr('Budgets must be zero or more.'); return; }
    if (rent && (!(rent > 0) || !(due >= 1 && due <= 31))) { setErr('Check the rent amount and its due day (1–31).'); return; }
    const sal = f.salary.trim() ? num(f.salary) : 0, pday = Math.round(num(f.payday));
    if (sal && (!(sal > 0) || !(pday >= 1 && pday <= 31))) { setErr('Check the salary amount and payday (1–31).'); return; }
    const t = today();
    store.saveSet({ onboarded: true, opening: r2(op), openDate: t, name: f.name.trim(), currency: f.currency, dailyBudget: dl, monthlyBudget: mo, weeklyBudget: Math.round(mo / 31 * 7), rollStart: f.demo ? ym(t) + '-01' : t });
    if (rent > 0) saveRent(store, eng, r2(rent), due);
    if (sal > 0) saveSalary(store, eng, r2(sal), pday);
    if (f.demo) loadDemo(store);
    close(); toast(`Starting balance ${money(op)} saved`, 'pos'); }}>
    <div className="full"><div className="mh"><h2>Welcome to FINORA</h2><button type="button" className="ib" onClick={skip} aria-label="Close and start with ₹0" title="Close – start with ₹0, change it later in Settings"><Ic k="x" /></button></div><p className="mute" style={{ marginTop: -6 }}>Your money, your plans. Start with what you have right now.</p></div>
    <label className="f full">Starting available balance<input className="in amt" inputMode="decimal" placeholder="37,000" value={f.opening} onChange={money_('opening')} autoFocus name="opening" /></label>
    <label className="f">Your name (optional)<input className="in" maxLength={40} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
    <label className="f">Currency<select className="in" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{Object.entries(CUR).map(([c, [n]]) => <option key={c} value={c}>{c} · {n}</option>)}</select></label>
    <label className="f">Daily spending allowance<input className="in" inputMode="decimal" value={f.daily} onChange={money_('daily')} /></label>
    <label className="f">Monthly budget<input className="in" inputMode="decimal" value={f.monthly} onChange={money_('monthly')} /></label>
    <label className="f">Monthly rent (leave empty if none)<input className="in" inputMode="decimal" value={f.rent} onChange={money_('rent')} /></label>
    <label className="f">Rent due on day<input className="in" inputMode="numeric" value={f.due} onChange={money_('due')} /></label>
    <label className="f">Monthly salary (optional)<input className="in" inputMode="decimal" value={f.salary} onChange={money_('salary')} placeholder="Leave empty to add later" /></label>
    <label className="f">Payday<input className="in" inputMode="numeric" value={f.payday} onChange={money_('payday')} /></label>
    <label className="check full"><input type="checkbox" name="demo" checked={f.demo} onChange={(e) => setF({ ...f, demo: e.target.checked })} />Add demo data to explore (marked “Demo”, remove any time)</label>
    <div className="err full">{err}</div>
    <div className="full"><button className="btn p big" style={{ width: '100%' }} type="submit"><Ic k="arrowr" />Start using FINORA</button></div>
  </form>;
}
