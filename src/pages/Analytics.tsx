import { useApp } from '../app/ctx';
import { toast, ui, useUI } from '../app/ui';
import { barChart, donutChart, lineChart } from '../components/charts';
import { CatList, catTotals, Chart, Head } from '../components/common';
import { Ic } from '../components/Icon';
import { addD, addM, dDiff, dim, fd, isDate, mlabel, monday, pad, sum, ym } from '../lib/dates';
import { isPaid, isRcv, effDate, type Engine } from '../lib/engine';
import { csvOf, downloadText } from '../lib/files';
import { money } from '../lib/money';
import { Breakdown } from './Dashboard';

function range(a: ReturnType<typeof useUI>['an'], t: string): [string, string, string] {
  if (a.p === 'month') return [a.m + '-01', a.m + '-' + pad(dim(a.m)), mlabel(a.m)];
  if (a.p === 'last') { const m = addM(ym(t), -1); return [m + '-01', m + '-' + pad(dim(m)), mlabel(m)]; }
  if (a.p === 'year') return [a.y + '-01-01', a.y + '-12-31', a.y];
  const f = isDate(a.from) ? a.from : addD(t, -29), to = isDate(a.to) ? a.to : t;
  return f <= to ? [f, to, `${fd(f)} – ${fd(to)}`] : [to, f, `${fd(to)} – ${fd(f)}`];
}
function reportRows(eng: Engine, k: string) {
  const m = eng.monthStats(k), p = eng.monthStats(addM(k, -1));
  const rows: (string | number)[][] = [['FINORA monthly report', mlabel(k)], [], ['Item', 'This month', 'Previous month'],
    ['Total income', m.income, p.income], ['Total actual expenses', m.spent, p.spent], ['Savings / net cash flow', m.net, p.net], ['Daily average spending', Math.round(m.avg * 100) / 100, Math.round(p.avg * 100) / 100],
    ['Weed', m.weed, p.weed], ['Alcohol', m.alcohol, p.alcohol], ['Cigarettes', m.cigarettes, p.cigarettes], ['Rent and repeating payments', m.rentRecurring, p.rentRecurring],
    ['Highest spending day', m.hi ? `${m.hi.d} (${m.hi.v})` : '', p.hi ? `${p.hi.d} (${p.hi.v})` : ''], ['Lowest spending day (days with spending)', m.lo ? `${m.lo.d} (${m.lo.v})` : '', p.lo ? `${p.lo.d} (${p.lo.v})` : ''],
    ['No-spend days', m.noSpendDays, p.noSpendDays], [], ['Category', 'This month', 'Previous month']];
  const cats = [...new Set([...Object.keys(m.cats), ...Object.keys(p.cats)])].sort((a, b) => (m.cats[b] || 0) - (m.cats[a] || 0));
  for (const c of cats) rows.push([c, m.cats[c] || 0, p.cats[c] || 0]);
  return rows;
}
export default function Analytics() {
  const { eng, t } = useApp();
  const u = useUI(), A_ = u.an, [a, b, lbl] = range(A_, t), cat = A_.cat;
  const L = eng.inRange(a, b), ex = L.filter((x) => isPaid(x) && (!cat || x.category === cat)), inc = sum(eng.txs().filter((x) => isRcv(x) && effDate(x) >= a && effDate(x) <= b), (x) => x.amount), spend = sum(ex, (x) => x.amount);
  const end = b < t ? b : t, days = Math.max(1, end >= a ? dDiff(a, end) + 1 : 1), ci = catTotals(ex, eng);
  const dayM: Record<string, number> = {}; for (const x of ex) dayM[x.date] = (dayM[x.date] || 0) + +x.amount;
  const top = Object.entries(dayM).sort((x, y) => y[1] - x[1])[0];
  const ms = A_.p === 'year' ? [...Array(12)].map((_, i) => `${A_.y}-${pad(i + 1)}`) : [...Array(6)].map((_, i) => addM(ym(b), i - 5));
  const dl: string[] = []; for (let d = a; d <= b && dl.length < 400; d = addD(d, 1)) dl.push(d);
  const rk = A_.p === 'year' ? (ym(t) < `${A_.y}-12` ? ym(t) : `${A_.y}-12`) : ym(b), pk = addM(rk, -1), m = eng.monthStats(rk), pm = eng.monthStats(pk);
  const yrs = [...new Set(eng.txs().map((x) => x.date.slice(0, 4)).concat(t.slice(0, 4)))].sort();
  const set = (p: Partial<typeof A_>) => ui.set({ an: { ...A_, ...p } });
  const cmp = (cur: number, prev: number, lowerIsGood = true) => { const d = cur - prev; return <span className={d === 0 ? 'mute' : (d > 0) === lowerIsGood ? 'neg' : 'pos'}>{money(d, { sign: true })}</span>; };
  return <>
    <Head title="Analytics" sub={lbl + (cat ? ' · ' + cat : '')} />
    <div className="row" style={{ marginBottom: 14 }}><div className="seg">{([['month', 'Month'], ['last', 'Last month'], ['year', 'Year'], ['custom', 'Custom']] as const).map(([v, l]) => <button key={v} className={A_.p === v ? 'on' : ''} onClick={() => set({ p: v })}>{l}</button>)}</div>
      {A_.p === 'month' && <input className="in" style={{ width: 'auto' }} type="month" value={A_.m} onChange={(e) => e.target.value && set({ m: e.target.value })} aria-label="Month" />}
      {A_.p === 'year' && <select className="in" style={{ width: 'auto' }} value={A_.y} onChange={(e) => set({ y: e.target.value })} aria-label="Year">{yrs.map((y) => <option key={y}>{y}</option>)}</select>}
      {A_.p === 'custom' && <><input className="in" style={{ width: 'auto' }} type="date" value={A_.from} onChange={(e) => set({ from: e.target.value })} aria-label="From" /><input className="in" style={{ width: 'auto' }} type="date" value={A_.to} onChange={(e) => set({ to: e.target.value })} aria-label="To" /></>}
      <select className="in" style={{ width: 'auto' }} value={cat} onChange={(e) => set({ cat: e.target.value })} aria-label="Category"><option value="">All categories</option>{eng.cats().map((c) => <option key={c.n}>{c.n}</option>)}</select></div>
    <div className="grid g3">{([['Total income', money(inc), 'in', 'var(--pos)'], ['Total spending', money(spend), 'out', 'var(--neg)'], ['Savings', <>{money(inc - spend, { sign: true })}{inc > 0 && <small className="mute" style={{ fontSize: 13 }}> {Math.round((inc - spend) / inc * 100)}% of income</small>}</>, 'piggy', 'var(--acc)'],
      ['Most spent on', ci[0] ? <>{ci[0].n} <small className="mute" style={{ fontSize: 13 }}>{money(ci[0].v)}</small></> : '—', 'tag', 'var(--warn)'], ['Highest spending day', top ? <>{fd(top[0], { weekday: 'short', day: 'numeric', month: 'short' })} <small className="mute" style={{ fontSize: 13 }}>{money(top[1])}</small></> : '—', 'cal', 'var(--neg)'], ['Average spending per day', money(spend / days), 'activity', 'var(--info)']] as [string, React.ReactNode, string, string][])
      .map(([k, v, i, c]) => <div className="card kpi tilt" key={k} style={{ ['--c' as string]: c }}><div className="k"><span className="ic"><Ic k={i} /></span>{k}</div><div className="v" style={{ fontSize: 20 }}>{v}</div></div>)}</div>
    <div className="grid g3 mt"><div className="card span2"><h3><Ic k="chart" />Income vs spending by month</h3><Chart label="Income and spending by month" deps={[eng, A_.p, A_.y, b, cat]} draw={(el) => barChart(el, ms.map((x) => mlabel(x, { month: 'short' })), [{ n: 'Income', c: 'var(--pos)', v: ms.map((x) => eng.monthIncome(x)) }, { n: 'Spending', c: 'var(--neg)', v: ms.map((x) => eng.monthSpent(x, cat || undefined)) }])} />
      <div className="legend"><span><i style={{ background: 'var(--pos)' }} />Income</span><span><i style={{ background: 'var(--neg)' }} />Spending{cat ? ` (${cat})` : ''}</span></div></div>
      <div className="card"><h3><Ic k="budget" />Category breakdown</h3><div className="donut"><Chart label="Spending by category" deps={[eng, a, b, cat]} draw={(el) => donutChart(el, ci)} /><div><CatList items={ci} /></div></div></div></div>
    <div className="grid g2 mt"><div className="card"><h3><Ic k="activity" />This week's spending</h3><Chart sm label="Spending per day this week" deps={[eng, t]} draw={(el) => { const w0 = monday(t), wd = [...Array(7)].map((_, i) => addD(w0, i)); barChart(el, wd.map((x) => fd(x, { weekday: 'short' })), [{ n: 'Spent', c: 'var(--acc)', v: wd.map((x) => eng.daySpentAll(x)) }], { line: eng.dayBudget(t), lineLabel: 'daily budget' }); }} /></div>
      <div className="card"><h3><Ic k="up" />Savings trend</h3><Chart sm label="Income minus spending per month" deps={[eng, t]} draw={(el) => { const m6 = [...Array(6)].map((_, i) => addM(ym(t), i - 5)); lineChart(el, m6.map((x) => mlabel(x, { month: 'short' })), m6.map((x) => eng.monthIncome(x) - eng.monthSpent(x)), 's'); }} /><div className="legend"><span>Income received minus spending, per month</span></div></div></div>
    <div className="grid g2 mt"><div className="card"><h3><Ic k="activity" />Daily spending</h3><Chart sm label="Spending per day" deps={[eng, a, b, cat]} draw={(el) => lineChart(el, dl.map((d) => fd(d)), dl.map((d) => dayM[d] || 0), 'd')} /></div>
      <Breakdown k={rk} /></div>
    <div className="card mt report"><h3><Ic k="note" />Monthly report · {mlabel(rk)}<button className="more" onClick={() => { void downloadText(`finora-report-${rk}.csv`, csvOf(reportRows(eng, rk)), 'text/csv').then((ok) => ok && toast('Report saved as CSV', 'pos')); }}><Ic k="download" /> Export CSV</button></h3>
      <div className="scroll"><table className="tbl stack"><thead><tr><th>Item</th><th className="r">{mlabel(rk, { month: 'short', year: 'numeric' })}</th><th className="r">{mlabel(pk, { month: 'short', year: 'numeric' })}</th><th className="r">Change</th></tr></thead><tbody>
        <tr><td data-l="Item">Total income</td><td className="r" data-l="This month">{money(m.income)}</td><td className="r" data-l="Last month">{money(pm.income)}</td><td className="r" data-l="Change">{cmp(m.income, pm.income, false)}</td></tr>
        <tr><td data-l="Item">Total actual expenses</td><td className="r" data-l="This month">{money(m.spent)}</td><td className="r" data-l="Last month">{money(pm.spent)}</td><td className="r" data-l="Change">{cmp(m.spent, pm.spent)}</td></tr>
        <tr><td data-l="Item"><b>Savings / net cash flow</b></td><td className={'r ' + (m.net < 0 ? 'neg' : 'pos')} data-l="This month"><b>{money(m.net, { sign: true })}</b></td><td className="r" data-l="Last month">{money(pm.net, { sign: true })}</td><td className="r" data-l="Change">{cmp(m.net, pm.net, false)}</td></tr>
        <tr><td data-l="Item">Daily average spending</td><td className="r" data-l="This month">{money(m.avg)}</td><td className="r" data-l="Last month">{money(pm.avg)}</td><td className="r" data-l="Change">{cmp(m.avg, pm.avg)}</td></tr>
        {([['Weed', m.weed, pm.weed], ['Alcohol', m.alcohol, pm.alcohol], ['Cigarettes', m.cigarettes, pm.cigarettes], ['Rent and repeating payments', m.rentRecurring, pm.rentRecurring]] as [string, number, number][]).map(([l, x, y]) =>
          <tr key={l}><td data-l="Item">{l}</td><td className="r" data-l="This month">{money(x)}</td><td className="r" data-l="Last month">{money(y)}</td><td className="r" data-l="Change">{cmp(x, y)}</td></tr>)}
        <tr><td data-l="Item">Highest spending day</td><td className="r" data-l="This month">{m.hi ? `${fd(m.hi.d)} · ${money(m.hi.v)}` : '—'}</td><td className="r" data-l="Last month">{pm.hi ? `${fd(pm.hi.d)} · ${money(pm.hi.v)}` : '—'}</td><td /></tr>
        <tr><td data-l="Item">Lowest spending day</td><td className="r" data-l="This month">{m.lo ? `${fd(m.lo.d)} · ${money(m.lo.v)}` : '—'}</td><td className="r" data-l="Last month">{pm.lo ? `${fd(pm.lo.d)} · ${money(pm.lo.v)}` : '—'}</td><td /></tr>
        <tr><td data-l="Item">No-spend days</td><td className="r" data-l="This month">{m.noSpendDays}</td><td className="r" data-l="Last month">{pm.noSpendDays}</td><td /></tr>
      </tbody></table></div>
      <p className="mute" style={{ fontSize: 12.5 }}>Lowest spending day counts only days on which you spent something. Every figure is calculated from your recorded entries.</p></div>
  </>;
}
