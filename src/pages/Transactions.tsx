import { useApp } from '../app/ctx';
import { useRowActions } from '../app/rows';
import { emptyFilters, navigate, toast, ui, useUI } from '../app/ui';
import { Count, Empty, Head, TxRow } from '../components/common';
import { Ic } from '../components/Icon';
import { INC_SRC } from '../lib/constants';
import { fd, sum, today } from '../lib/dates';
import { effDate, isDone, isPaid, isRcv, type Engine } from '../lib/engine';
import { csvOf, downloadText } from '../lib/files';
import { money } from '../lib/money';
import type { Tx } from '../lib/types';
import { openTx } from '../modals/TxForm';

export function filteredTx(eng: Engine, f: ReturnType<typeof useUI>['f']): Tx[] {
  const q = f.q.trim().toLowerCase();
  return eng.txs().filter((t) => (!q || [t.title, t.category, t.notes, t.method, String(t.amount)].join(' ').toLowerCase().includes(q)) && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to)
    && (!f.type || t.type === f.type) && (!f.cat || t.category === f.cat) && (!f.method || t.method === f.method)
    && (!f.status || (f.status === 'done' ? isDone(t) : f.status === 'open' ? !isDone(t) : t.status === f.status)))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || (b.createdAt || 0) - (a.createdAt || 0));
}
export function exportCSV(eng: Engine, what: 'tx' | 'all' | 'history', f = ui.get().f) {
  const t = today();
  let rows: unknown[][];
  if (what === 'history') { rows = [['Date', 'Description', 'Category', 'Previous balance', 'Change', 'Updated balance'], [eng.set.openDate, 'Opening balance', '', '', '', eng.set.opening], ...eng.ledger().map((x) => [effDate(x.t), x.t.title, x.t.category, x.prev, x.amt, x.bal])]; }
  else {
    const L = what === 'tx' ? filteredTx(eng, f) : eng.txs().slice().sort((a, b) => a.date.localeCompare(b.date));
    rows = [['Date', 'Type', 'Title', 'Category', 'Amount', 'Status', 'Payment method', 'Received date', 'Time', 'Notes', 'Repeating', 'Demo'], ...L.map((x) => [x.date, x.type, x.title, x.category, x.amount, x.status, x.method || '', x.recvDate || '', x.time || '', x.notes || '', x.recId ? 'yes' : '', x.demo ? 'yes' : ''])];
  }
  void downloadText(`finora-${what === 'history' ? 'balance-history' : 'transactions'}-${t}.csv`, csvOf(rows), 'text/csv').then((ok) => ok && toast('CSV saved', 'pos'));
}
export default function Transactions({ history }: { history?: boolean }) {
  const { eng, set } = useApp();
  const u = useUI(), act = useRowActions(), f = u.f;
  const tabs = <div className="tabs"><div className="seg">{([['/transactions', 'All transactions', false], ['/history', 'Balance history', true]] as const).map(([p, l, h]) => <button key={p} className={!!history === h ? 'on' : ''} onClick={() => navigate(p)}>{l}</button>)}</div></div>;
  if (history) {
    const L = eng.ledger().slice().reverse(), pre = eng.txs().filter((t) => (isPaid(t) || isRcv(t)) && effDate(t) < (set.openDate || ''));
    return <>
      <Head title="Balance history" sub="Every confirmed transaction, applied in date order to your opening balance." right={<button className="btn" onClick={() => exportCSV(eng, 'history')}><Ic k="download" />Export CSV</button>} />{tabs}
      <div className="grid g3"><div className="card kpi"><div className="k"><span className="ic"><Ic k="wallet" /></span>Available balance</div><div className="v"><Count k="bh" v={eng.balance()} dec mask={u.hide} /></div></div>
        <div className="card kpi" style={{ ['--c' as string]: 'var(--pos)' }}><div className="k"><span className="ic"><Ic k="in" /></span>Total added</div><div className="v pos">{money(sum(L.filter((x) => x.amt > 0), (x) => x.amt))}</div></div>
        <div className="card kpi" style={{ ['--c' as string]: 'var(--neg)' }}><div className="k"><span className="ic"><Ic k="out" /></span>Total taken out</div><div className="v neg">{money(sum(L.filter((x) => x.amt < 0), (x) => -x.amt))}</div></div></div>
      <div className="card mt scroll"><table className="tbl stack"><thead><tr><th>Date</th><th>Description</th><th className="r">Before</th><th className="r">Added / taken out</th><th className="r">After</th></tr></thead><tbody>
        {L.map((x) => <tr key={x.t.id}><td className="nowrap" data-l="Date">{fd(effDate(x.t), { day: 'numeric', month: 'short', year: 'numeric' })}</td><td data-l="Description">{x.t.title || x.t.category} <span className="mute">· {x.t.category}</span>{x.t.demo && <> <span className="pill demo">Demo</span></>}</td>
          <td className="r" data-l="Before">{money(x.prev, { dec: true })}</td><td className={'r ' + (x.amt < 0 ? 'neg' : 'pos')} data-l="Change">{money(x.amt, { sign: true, dec: true })}</td><td className="r" data-l="After"><b>{money(x.bal, { dec: true })}</b></td></tr>)}
        <tr><td className="nowrap" data-l="Date">{fd(set.openDate || today(), { day: 'numeric', month: 'short', year: 'numeric' })}</td><td data-l="Description"><b>Opening balance</b></td><td className="r" data-l="Before">—</td><td className="r" data-l="Change">—</td><td className="r" data-l="After"><b>{money(set.opening, { dec: true })}</b></td></tr></tbody></table>
        {pre.length > 0 && <p className="mute" style={{ fontSize: 13 }}>{pre.length} paid or received entries are dated before your opening date ({fd(set.openDate)}). They show in charts and the calendar but don't change the balance, because your opening balance already includes them. You can change the opening date in Settings.</p>}</div>
    </>;
  }
  const L = filteredTx(eng, f);
  const groups: { d: string; items: Tx[] }[] = [];
  for (const t of L) { const g = groups[groups.length - 1]; if (g && g.d === t.date) g.items.push(t); else groups.push({ d: t.date, items: [t] }); }
  const setF = (p: Partial<typeof f>) => ui.set({ f: { ...f, ...p } });
  const opt = (v: string, l: string) => <option key={v + l} value={v}>{l}</option>;
  return <>
    <Head title="Transactions" sub={`${L.length} of ${eng.txs().length} entries`} right={<><button className="btn" onClick={() => exportCSV(eng, 'tx')}><Ic k="download" />Export CSV</button><button className="btn p" onClick={() => openTx({ type: 'expense' })}><Ic k="plus" />Add</button></>} />{tabs}
    <div className="filters">
      <input className="in" type="search" id="fq" placeholder="Search title, notes, amount" value={f.q} onChange={(e) => setF({ q: e.target.value })} aria-label="Search" />
      <input className="in" type="date" value={f.from} onChange={(e) => setF({ from: e.target.value })} aria-label="From date" /><input className="in" type="date" value={f.to} onChange={(e) => setF({ to: e.target.value })} aria-label="To date" />
      <select className="in" value={f.type} onChange={(e) => setF({ type: e.target.value })} aria-label="Type">{opt('', 'All types')}{opt('expense', 'Expenses')}{opt('income', 'Income')}{opt('activity', 'Activities')}</select>
      <select className="in" value={f.cat} onChange={(e) => setF({ cat: e.target.value })} aria-label="Category">{opt('', 'All categories')}{eng.cats().map((c) => opt(c.n, c.n))}{INC_SRC.map((c) => opt(c.n, c.n))}</select>
      <select className="in" value={f.method} onChange={(e) => setF({ method: e.target.value })} aria-label="Payment method">{opt('', 'All methods')}{eng.methods().map((m) => opt(m, m))}</select>
      <select className="in" value={f.status} onChange={(e) => setF({ status: e.target.value })} aria-label="Status">{opt('', 'Any status')}{opt('paid', 'Paid')}{opt('pending', 'Pending')}{opt('planned', 'Planned')}{opt('completed', 'Completed')}{opt('received', 'Received')}{opt('expected', 'Expected')}{opt('done', 'All done')}{opt('open', 'All not done')}</select>
      <button className="btn" onClick={() => ui.set({ f: emptyFilters() })}><Ic k="undo" />Clear filters</button>
    </div>
    <div className="card">{groups.length ? groups.map((g) => <div key={g.d}><div className="dayh"><span>{fd(g.d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span><span>{money(sum(g.items.filter(isRcv), (x) => x.amount) - sum(g.items.filter(isPaid), (x) => x.amount), { sign: true })}</span></div>
      {g.items.map((t) => <TxRow key={t.id} t={t} eng={eng} act={act} />)}</div>) : <Empty icon="search">{eng.txs().length ? 'No transactions match these filters.' : 'No transactions yet. Tap + to add your first one.'}</Empty>}</div>
  </>;
}
