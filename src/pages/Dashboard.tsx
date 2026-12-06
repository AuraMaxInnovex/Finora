import { useState } from 'react';
import { useApp } from '../app/ctx';
import { clearEverything, quickSpend, safe, toggleTx } from '../app/actions';
import { useRowActions } from '../app/rows';
import { navigate, openModal, toast, ui, useUI } from '../app/ui';
import { A, Bar, Banners, confirmBox, Count, Empty, Head, lvl, Mh, TxRow } from '../components/common';
import { Ic } from '../components/Icon';
import { addD, addM, dDiff, fd, fdl, mlabel, monday, rel, sum, uid, ym } from '../lib/dates';
import { isPaid } from '../lib/engine';
import { money, num } from '../lib/money';
import { openCalc } from '../modals/Calculator';
import { openBalance, openRent, openSalary, openSpend } from '../modals/forms';
import { openTx } from '../modals/TxForm';
import { openBgPicker } from '../modals/BgPicker';

export function reminders(eng: ReturnType<typeof useApp>['eng'], notes: ReturnType<typeof useApp>['d']['notes'], days: number) {
  const now = new Date(), pad = (n: number) => String(n).padStart(2, '0');
  const nowS = `${eng.today}T${pad(now.getHours())}:${pad(now.getMinutes())}`, lim = addD(eng.today, days) + 'T23:59';
  const L: { k: 'tx' | 'notes'; id: string; when: string; title: string; sub: string; due: boolean }[] = [];
  for (const t of eng.txs()) if (t.remind && !t.remindDone && t.remind <= lim) L.push({ k: 'tx', id: t.id, when: t.remind, title: t.title || t.category, sub: (+t.amount ? money(t.amount) : ''), due: t.remind <= nowS });
  for (const n of Object.values(notes)) if (n && n.remind && !n.remindDone && n.remind <= lim) L.push({ k: 'notes', id: n.id, when: n.remind, title: n.text, sub: 'Note', due: n.remind <= nowS });
  return L.sort((a, b) => a.when.localeCompare(b.when));
}

/* ---------------- MY DAILY SPENDS ---------------- */
function DailySpends() {
  const { store, set, eng, t } = useApp();
  const todayPaid = (eng.byDate()[t] || []).filter(isPaid);
  const spentOn = (cat: string) => sum(todayPaid.filter((x) => x.category === cat), (x) => x.amount);
  return <div className="card span2 qcard o2">
    <h3><Ic k="zap" />MY DAILY SPENDS<A to="/settings" className="more" onClick={() => ui.set({})}>Edit buttons</A></h3>
    <p className="mute qhint">Type an amount and press Enter, or tap a button. It's taken off your balance straight away.</p>
    <QuickBar />
    <div className="qgrid">{(set.quickSpends || []).map((q) => { const s = spentOn(q.name); return (
      <button key={q.id} className="qbtn" style={{ ['--c' as string]: q.color }} onClick={() => openSpend(q.name)} aria-label={`Add ${q.name} spending`}>
        <span className="qi"><Ic k={q.icon} /></span><b>{q.name}</b><small>{s ? `${money(s)} today` : 'Tap to add'}</small></button>); })}</div>
    {(set.presets || []).length > 0 && <>
      <div className="sec"><span>One tap · {[...new Set(set.presets.map((p) => p.category))].join(', ')}</span><span>{money(sum(todayPaid.filter((x) => set.presets.some((p) => p.category === x.category)), (x) => x.amount))} today</span></div>
      <div className="presets">{set.presets.map((p) => <button key={p.id} className="pbtn" onClick={() => quickSpend(store, p.name, p.price, p.category, 'Cash')} aria-label={`Record ${p.name} ${money(p.price)}`}>
        <Ic k={p.category === 'Cigarettes' ? 'cig' : 'tag'} /><b>{p.name}</b><span>{money(p.price)}</span></button>)}</div></>}
  </div>;
}
function QuickBar() {
  const { store, eng } = useApp();
  const [a, setA] = useState(''), [err, setErr] = useState(false);
  const [cat, setCat] = useState(() => {
    // start on what you log most this month (day-to-day spends only), then on what you used last, then Food
    const counts: Record<string, number> = {};
    for (const x of eng.monthTx(eng.today.slice(0, 7))) if (isPaid(x) && !eng.isFixed(x.category)) counts[x.category] = (counts[x.category] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    let last = ''; try { last = localStorage.getItem('finora:lastcat') || ''; } catch { /* ignore */ }
    const ok = (c: string) => !!c && eng.cats().some((x) => x.n === c);
    return ok(top || '') ? top! : ok(last) ? last : 'Food';
  });
  const save = () => { const n = num(a); if (!(n > 0)) { setErr(true); return; }
    if (quickSpend(store, cat, n, cat)) { setA(''); setErr(false); try { localStorage.setItem('finora:lastcat', cat); } catch { /* ignore */ } } };
  return <form className="qadd" onSubmit={(e) => { e.preventDefault(); save(); }}>
    <input className={'in amt ' + (err ? 'bad' : '')} inputMode="decimal" placeholder="₹ amount" value={a} onChange={(e) => { setA(e.target.value); setErr(false); }} aria-label="Amount spent" />
    <select className="in" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Spent on">{eng.cats().map((c) => <option key={c.n}>{c.n}</option>)}</select>
    <button className="btn p big" type="submit"><Ic k="check" />Save spend</button>
  </form>;
}
function SalaryCard() {
  const { store, eng, t } = useApp();
  const st = eng.salaryStatus();
  if (!st) return <div className="card sal o5"><h3><Ic k="brief" />Salary</h3><Empty icon="brief">Add your salary to see how much of it you've spent and what's left until next payday.</Empty><button className="btn p" style={{ width: '100%' }} onClick={openSalary}><Ic k="plus" />Set up salary</button></div>;
  const rec = st.received, late = st.payday && !rec ? dDiff(st.payday, t) : 0;
  const receiveNow = () => { if (!st.payday) return; const v = eng.virtuals(st.payday, st.payday).find((x) => x.recId === st.rule.id); if (v) toggleTx(store, eng, v.id); };
  const before = !rec && st.payday && st.payday < (store.data.set.openDate || '');
  const receivedBefore = () => { if (safe(() => store.put('tx', { id: uid(), type: 'income', title: st.rule.title, amount: st.rule.amount, category: 'Salary', date: st.payday!, recvDate: st.payday!, time: '', notes: 'Received before using FINORA', status: 'received', method: st.rule.method, recId: st.rule.id, occ: st.payday! }))) toast('Marked as received before you started. Your balance is unchanged.', 'pos'); };
  const used = rec ? st.spent / Math.max(1, rec.amount) : 0;
  return <div className={'card sal o5 ' + (rec ? 'paid' : '')}>
    <h3><Ic k="brief" />Salary<button className="more" onClick={openSalary}>Edit</button></h3>
    <div className="rentv">{money(rec ? rec.amount : st.rule.amount)}</div>
    <div className={'status ' + (rec ? 's' : late > 0 ? 'o' : 'n')}>{rec ? <><Ic k="checkc" />RECEIVED · {fd(rec.recvDate || rec.date)}</> : st.payday ? <><Ic k="clock" />EXPECTED {late > 0 ? `· ${late} DAY${late > 1 ? 'S' : ''} LATE` : 'TODAY'}</> : <><Ic k="clock" />FIRST PAYDAY {st.next ? fd(st.next).toUpperCase() : ''}</>}</div>
    {rec ? <><div className="rb"><div className="r"><span>Spent since payday</span><b>{money(st.spent)}</b></div><div className="r tot"><span>Left from salary</span><b className={st.left < 0 ? 'neg' : 'pos'}>{money(st.left)}</b></div>
      <div className="r"><span>Next payday</span><b>{st.next ? `${fd(st.next)} · ${st.daysLeft} days` : '—'}</b></div><div className="r"><span>Safe to spend per day</span><b>{money(st.perDay)}</b></div></div>
      <Bar p={used} cls={lvl(used)} /></>
      : st.payday && <><button className="btn p big mt" style={{ width: '100%' }} onClick={receiveNow}><Ic k="in" />Salary received</button>
        {before && <button className="btn g s mt" style={{ width: '100%' }} onClick={receivedBefore}>Received before I started (don't add)</button>}</>}
  </div>;
}
function RentCard() {
  const { store, eng, t } = useApp();
  const st = eng.rentStatus();
  if (!st) return <div className="card rent o4"><h3><Ic k="home" />Monthly rent</h3><Empty icon="home">No rent set up.</Empty><button className="btn p" style={{ width: '100%' }} onClick={openRent}><Ic k="plus" />Set up rent</button></div>;
  const n = dDiff(t, st.due), notYet = !st.paid && st.rule.start > st.due;
  const payNow = () => { const v = eng.virtuals(st.due, st.due).find((x) => x.recId === st.rule.id); if (v) toggleTx(store, eng, v.id); else toast('This month has no rent due.', 'warn'); };
  const before = !st.paid && !notYet && st.due < (store.data.set.openDate || '');
  const paidBefore = () => { if (safe(() => store.put('tx', { id: uid(), type: 'expense', title: st.rule.title, amount: st.rule.amount, category: st.rule.category, date: st.due, time: '', notes: 'Paid before using FINORA', status: 'paid', method: st.rule.method, recId: st.rule.id, occ: st.due }))) toast('Marked as paid before you started. Your balance is unchanged.', 'pos'); };
  return <div className={'card rent o4 ' + (st.paid ? 'paid' : n < 0 ? 'late' : '')}>
    <h3><Ic k="home" />Monthly rent<button className="more" onClick={openRent}>Edit</button></h3>
    <div className="rentv">{money(st.paid ? st.paid.amount : st.rule.amount)}</div>
    <div className={'status ' + (st.paid ? 's' : n < 0 ? 'o' : 'n')}>{st.paid ? <><Ic k="checkc" />PAID · {fd(st.paid.date)}</> : notYet ? <><Ic k="clock" />STARTS {fd(st.rule.start).toUpperCase()}</> : n < 0 ? <><Ic k="warn" />PENDING · {-n} DAYS LATE</> : <><Ic k="clock" />PENDING · DUE {n === 0 ? 'TODAY' : rel(st.due, t).toUpperCase()}</>}</div>
    <p className="mute" style={{ fontSize: 13 }}>Due on day {+st.due.slice(8)} every month · {mlabel(ym(t), { month: 'long' })}</p>
    {st.paid ? <button className="btn" style={{ width: '100%' }} onClick={() => { store.del('tx', st.paid!.id); toast(`Rent marked unpaid · ${money(st.paid!.amount)} back to balance`); }}><Ic k="undo" />Undo paid</button>
      : !notYet && <><button className="btn p big" style={{ width: '100%' }} onClick={payNow}><Ic k="check" />Mark rent as paid</button>
        {before && <button className="btn g s mt" style={{ width: '100%' }} onClick={paidBefore}>Already paid before I started (don't deduct)</button>}</>}
  </div>;
}
/* ---------------- Daily expense history ---------------- */
function DayHistory() {
  const { eng, t } = useApp();
  const u = useUI(), act = useRowActions();
  const d = u.histDay > t ? t : u.histDay;
  const L = (eng.byDate()[d] || []).filter(isPaid).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const planned = eng.dayPlanned(d);
  return <div className="card">
    <h3><Ic k="list" />Spends by day</h3>
    <div className="daynav"><button className="ib" onClick={() => ui.set({ histDay: addD(d, -1) })} aria-label="Previous day"><Ic k="left" /></button>
      <b>{d === t ? 'Today' : d === addD(t, -1) ? 'Yesterday' : fd(d, { weekday: 'short', day: 'numeric', month: 'long' })}</b>
      <button className="ib" onClick={() => ui.set({ histDay: addD(d, 1) })} disabled={d >= t} aria-label="Next day"><Ic k="right" /></button>
      {d !== t && <button className="btn s" onClick={() => ui.set({ histDay: t })}>Today</button>}</div>
    {L.length ? L.map((x) => <TxRow key={x.id} t={x} eng={eng} act={act} tick={false} />) : <Empty icon="checkc">No spending recorded{d === t ? ' yet today' : ''}.</Empty>}
    <div className="daytot"><span>Total spent</span><b>{money(sum(L, (x) => x.amount))}</b></div>
    {planned > 0 && <div className="mute" style={{ fontSize: 13, textAlign: 'right' }}>Planned, not yet spent: {money(planned)}</div>}
    <button className="btn s mt" onClick={() => openTx({ type: 'expense', date: d })}><Ic k="plus" />Add another expense for this day</button>
  </div>;
}
/* ---------------- Where my money went ---------------- */
export function Breakdown({ k, onMonth }: { k: string; onMonth?: (k: string) => void }) {
  const { eng } = useApp();
  const rows = eng.breakdown(k), tot = sum(rows, (x) => x.v);
  return <div className="card">
    <h3><Ic k="budget" />Where my money went</h3>
    {onMonth && <div className="daynav"><button className="ib" onClick={() => onMonth(addM(k, -1))} aria-label="Previous month"><Ic k="left" /></button><b>{mlabel(k)}</b><button className="ib" onClick={() => onMonth(addM(k, 1))} aria-label="Next month"><Ic k="right" /></button></div>}
    {tot === 0 && <Empty icon="checkc">No spending recorded in {mlabel(k, { month: 'long' })}.</Empty>}
    <div className="brk">{rows.filter((r) => r.v > 0).map((r) => <div key={r.n} className="brow"><span className="qi s" style={{ ['--c' as string]: r.c }}><Ic k={r.i} /></span><div className="bt"><div className="row" style={{ justifyContent: 'space-between' }}><b>{r.n}</b><span><b>{money(r.v)}</b> <small className="mute">{tot ? Math.round(r.v / tot * 100) : 0}%</small></span></div>
      <Bar p={tot ? r.v / tot : 0} color={r.c} /></div></div>)}</div>
    {tot > 0 && rows.some((r) => r.v === 0) && <p className="mute" style={{ fontSize: 12.5, margin: '10px 0 0' }}>Nothing spent on: {rows.filter((r) => r.v === 0).map((r) => r.n).join(', ')}</p>}
    {tot > 0 && <div className="daytot"><span>Total spent in {mlabel(k, { month: 'long' })}</span><b>{money(tot)}</b></div>}
  </div>;
}
/* ---------------- My spending insights ---------------- */
function Insights() {
  const { eng, t } = useApp();
  const k = ym(t), m = eng.monthStats(k), pk = addM(k, -1);
  if (!m.spent) return <div className="card span3"><h3><Ic k="bulb" />MY SPENDING INSIGHTS</h3><Empty icon="bulb">Insights appear once you record spending this month. Everything here is worked out from your own entries.</Empty></div>;
  const tile = (icon: string, c: string, label: string, value: React.ReactNode, sub: React.ReactNode) =>
    <div className="ins tilt" style={{ ['--c' as string]: c }}><span className="qi s"><Ic k={icon} /></span><small>{label}</small><b>{value}</b><span className="mute">{sub}</span></div>;
  const ch = m.change;
  const mx = Math.max(m.food, m.travel, m.weed, m.alcohol, m.cigarettes, 1);
  return <div className="card span3">
    <h3><Ic k="bulb" />MY SPENDING INSIGHTS · {mlabel(k, { month: 'long' })}<A to="/analytics" className="more">Full report</A></h3>
    <div className="insg">
      {tile('trophy', 'var(--warn)', 'You spend most on', m.top?.n || '—', m.top ? `${money(m.top.v)} · ${Math.round(m.top.v / m.spent * 100)}% of spending` : '')}
      {tile('activity', 'var(--info)', 'Average per day', money(m.avg), `over ${m.elapsed} day${m.elapsed === 1 ? '' : 's'}`)}
      {tile('up', 'var(--neg)', 'Highest spending day', m.hi ? money(m.hi.v) : '—', m.hi ? fd(m.hi.d, { weekday: 'short', day: 'numeric', month: 'short' }) : '')}
      {tile('checkc', 'var(--pos)', 'Lowest spending day', m.lo ? money(m.lo.v) : '—', m.lo ? fd(m.lo.d, { weekday: 'short', day: 'numeric', month: 'short' }) + ' (days with spending)' : '')}
      {tile(ch !== null && ch > 0 ? 'up' : 'checkc', ch !== null && ch > 0 ? 'var(--neg)' : 'var(--pos)', 'Compared with last month', ch === null ? 'No data for last month' : `${ch > 0 ? '+' : ''}${Math.round(ch * 100)}%`,
        ch === null ? '' : `${money(m.spent)} vs ${money(m.prevSame)} by day ${m.elapsed} of ${mlabel(pk, { month: 'short' })}`)}
      {tile(m.net >= 0 ? 'piggy' : 'warn', m.net >= 0 ? 'var(--pos)' : 'var(--neg)', m.net >= 0 ? 'Saved this month' : 'Overspent this month', money(Math.abs(m.net)), `income ${money(m.income)} − spending ${money(m.spent)}`)}
    </div>
    <div className="sec"><span>Food, travel and habits this month</span></div>
    <div className="brk">{([['Food (incl. Zomato, HungerBox, tea)', m.food, '#f97316', 'food'], ['Travel (incl. Rapido)', m.travel, '#3b82f6', 'bike'], ['Weed', m.weed, '#22c55e', 'leaf'], ['Alcohol', m.alcohol, '#be123c', 'wine'], ['Cigarettes', m.cigarettes, '#78716c', 'cig']] as [string, number, string, string][])
      .map(([l, v, c, i]) => <div key={l} className="brow"><span className="qi s" style={{ ['--c' as string]: c }}><Ic k={i} /></span><div className="bt"><div className="row" style={{ justifyContent: 'space-between' }}><span>{l}</span><b>{money(v)}</b></div><Bar p={v / mx} color={c} /></div></div>)}</div>
  </div>;
}
/* ---------------- No-spend challenge ---------------- */
function NoSpend() {
  const { store, eng, t } = useApp();
  const k = ym(t), ns = eng.noSpend(k), first = monday(k + '-01');
  const pad = (dDiff(first, k + '-01') + 7) % 7;
  const setTarget = () => openModal((close) => <TargetForm close={close} cur={ns.target} save={(n) => store.saveSet({ noSpendTarget: n })} />);
  return <div className="card">
    <h3><Ic k="flame" />NO-SPEND CHALLENGE<button className="more" onClick={setTarget}>Target</button></h3>
    <div className="nsrow"><div><b className="pos">{ns.current}</b><small>day{ns.current === 1 ? '' : 's'} current streak</small></div><div><b>{ns.longest}</b><small>longest streak</small></div><div><b>{ns.count}<span className="mute">/{ns.target}</span></b><small>no-spend days in {mlabel(k, { month: 'short' })}</small></div></div>
    <Bar p={ns.target ? ns.count / ns.target : 0} />
    <div className="nscal" aria-label="This month's no-spend days">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={'h' + i} className="mute">{x}</span>)}
      {Array.from({ length: pad }).map((_, i) => <span key={'p' + i} />)}
      {ns.days.map((x) => <span key={x.d} className={x.free === null ? 'nf' : x.free ? 'ny' : 'nn'} title={`${fd(x.d)}: ${x.free === null ? 'not counted' : x.free ? 'no spending' : 'spent'}`}>{+x.d.slice(8)}</span>)}</div>
    <p className="mute" style={{ fontSize: 12.5, margin: '8px 0 0' }}>A day counts only when no actual expense is recorded. Planned expenses don't count.</p>
  </div>;
}
function TargetForm({ close, cur, save }: { close: () => void; cur: number; save: (n: number) => void }) {
  const [v, setV] = useState(String(cur)), [err, setErr] = useState('');
  return <form onSubmit={(e) => { e.preventDefault(); const n = Math.round(num(v)); if (!(n >= 0 && n <= 31)) { setErr('Choose between 0 and 31 days.'); return; } save(n); close(); toast(`No-spend target: ${n} days a month`, 'pos'); }}>
    <Mh title="Monthly no-spend target" close={close} /><label className="f">Days with no spending each month<input className="in amt" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} autoFocus /></label>
    <div className="err">{err}</div><div className="mf"><button className="btn p" type="submit">Save</button></div></form>;
}

/* ---------------- page ---------------- */
export function askRefresh(store: ReturnType<typeof useApp>['store']) {
  confirmBox('Clear everything and start fresh?', 'All entries, daily spends, salary, rent, bills, goals, notes and settings will be cleared and you will start again from the welcome screen. Your background stays. You can undo this right after.',
    [{ label: 'Clear everything', cls: 'd', run: () => clearEverything(store) }]);
}
export default function Dashboard() {
  const { eng, set, d, t } = useApp();
  const u = useUI(), act = useRowActions();
  const k = ym(t), t1 = addD(t, 1), bal = eng.balance(), inc = eng.monthIncome(k), sp = eng.monthSpent(k), up = eng.upcoming(30), R = eng.roll(t1), rt = R[t], rt1 = R[t1];
  const goals = eng.goalsList(), gs = sum(goals, (g) => g.saved), gt = sum(goals, (g) => g.target);
  const bills = eng.overdue().concat(eng.upcoming(14)).slice(0, 4), tomPlanned = eng.dayPlanned(t1);
  const h = new Date().getHours(), hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const rem7 = reminders(eng, d.notes, 7);
  const hide = u.hide;
  const openDay = (day: string) => { ui.set({ sel: day, calM: ym(day) }); navigate('/calendar'); };
  return <>
    <Head title={`${hello}${set.name ? ', ' + set.name : ''}`} sub={fdl(t)} right={<><button className="btn" onClick={openBgPicker} aria-label="Change background"><Ic k="palette" /><span className="bl">Background</span></button><button className="btn" onClick={() => openCalc()} aria-label="Calculator"><Ic k="calc" /><span className="bl">Calculator</span></button><button className="btn p hm" onClick={() => openTx({ type: 'expense' })} aria-label="Add expense"><Ic k="plus" /><span className="bl">Add expense</span></button></>} />
    <Banners />
    <div className="grid g3">
      <div className="card hero tilt span2 o1">
        <div className="lbl">AVAILABLE BALANCE <button className="eyeb" onClick={() => { ui.set({ hide: !hide }); try { localStorage.setItem('finora:hide', hide ? '0' : '1'); } catch { /* ignore */ } }} aria-label={hide ? 'Show amounts' : 'Hide amounts'}><Ic k={hide ? 'eye' : 'eyeoff'} /></button></div>
        <div className="bal" onClick={openBalance} role="button" tabIndex={0} title="See latest changes"><Count k="bal" v={bal} dec mask={hide} /></div>
        <div className="open">Opening {hide ? '••••' : money(set.opening)} on {fd(set.openDate || t, { day: 'numeric', month: 'short', year: 'numeric' })} · {eng.ledger().length} confirmed transactions</div>
        <div className="hstats"><div><small>Income this month</small><b><Count k="hi" v={inc} mask={hide} /></b></div><div><small>Spent this month</small><b><Count k="he" v={sp} mask={hide} /></b></div><div><small>Planned (30 days)</small><b><Count k="hu" v={sum(up, (x) => x.amount)} mask={hide} /></b></div></div>
        <div className="hact"><button onClick={() => openTx({ type: 'expense' })}><Ic k="out" />Expense</button><button onClick={() => openTx({ type: 'income' })}><Ic k="in" />Income</button><button onClick={() => navigate('/history')}><Ic k="history" />Balance history</button></div>
      </div>
      <div className="card tilt click o3" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) openDay(t); }}>
        <h3><Ic k="cal" />Today's allowance<button className="more" onClick={() => openDay(t)}>Open day</button></h3>
        {rt ? <>
          <div className="kpi"><div className={'v ' + (rt.net < 0 ? 'neg' : 'pos')}><Count k="tn" v={rt.net} sign mask={hide} /></div><div className="s">{rt.net < 0 ? 'over your available allowance' : 'left to spend today'}</div></div>
          <Bar p={rt.avail > 0 ? rt.spent / rt.avail : rt.spent > 0 ? 1 : 0} cls={lvl(rt.avail > 0 ? rt.spent / rt.avail : 0)} />
          <div className="rb mt"><div className="r"><span>Daily budget</span><b>{money(rt.b)}</b></div><div className="r"><span>Carried forward</span><b className={rt.carry < 0 ? 'neg' : rt.carry > 0 ? 'pos' : ''}>{money(rt.carry, { sign: true })}</b></div>
            <div className="r"><span>Available today</span><b>{money(rt.avail)}</b></div><div className="r"><span>Spent today</span><b>{money(rt.spent)}</b></div><div className="r tot"><span>Tomorrow's allowance</span><b>{rt1 ? money(rt1.avail) : '—'}</b></div>
            {tomPlanned > 0 && <div className="r"><span className="mute">Planned for tomorrow</span><b>{money(tomPlanned)}</b></div>}</div>
        </> : <p className="mute">Daily rollover starts on {fd(set.rollStart || t)}.</p>}
      </div>
      <DailySpends /><div className="stack2 o4"><SalaryCard /><RentCard /></div>
    </div>
    <div className="grid g2 mt"><DayHistory /><Breakdown k={u.repM} onMonth={(m) => ui.set({ repM: m })} /></div>
    <div className="grid g3 mt"><Insights /></div>
    <div className="grid g3 mt">
      <div className="card"><h3><Ic k="bills" />Upcoming payments<A to="/bills" className="more">All bills</A></h3>{bills.length ? bills.map((x) => <TxRow key={x.id} t={x} eng={eng} act={act} date acts={false} />) : <Empty icon="checkc">No bills due in the next 2 weeks</Empty>}</div>
      <NoSpend />
      <button className="card kpi tilt click" style={{ ['--c' as string]: 'var(--pos)' }} onClick={() => navigate('/goals')}>
        <div className="k"><span className="ic"><Ic k="piggy" /></span>Savings goals</div><div className="v">{gt ? Math.round(gs / gt * 100) : 0}%</div><div className="s">{money(gs)} of {money(gt)} saved</div><Bar p={gt ? gs / gt : 0} />
        {goals.slice(0, 3).map((g) => <div key={g.id} className="gmini"><span>{g.name}</span><b>{g.target ? Math.round(g.saved / g.target * 100) : 0}%</b><Bar p={g.target ? g.saved / g.target : 0} color={g.color} /></div>)}
        {!goals.length && <div className="s mt">Tap to add your first goal</div>}
      </button>
    </div>
    {rem7.length > 0 && <div className="grid g3 mt"><div className="card"><h3><Ic k="bell" />Reminders</h3>{rem7.map((r) => <RemRow key={r.k + r.id} r={r} />)}</div></div>}
    <p className="mute morelink">Charts, the monthly report and every transaction are in <A to="/analytics">Analytics</A> and <A to="/transactions">Transactions</A>.</p>
  </>;
}
function RemRow({ r }: { r: ReturnType<typeof reminders>[number] }) {
  const { store, eng } = useApp();
  return <div className="li"><div className="ic" style={{ ['--c' as string]: r.due ? 'var(--neg)' : 'var(--warn)' }}><Ic k="bell" /></div><div className="t"><b>{r.title}</b><small className={r.due ? 'neg' : ''}>{rel(r.when.slice(0, 10), eng.today)} · {r.when.slice(11)}{r.sub ? ' · ' + r.sub : ''}</small></div>
    <button className="btn s" onClick={() => { const o = (store.data[r.k] as Record<string, { remindDone?: boolean }>)[r.id]; if (o) safe(() => store.put(r.k, { ...(o as object), remindDone: true } as never)); }}>Done</button></div>;
}
