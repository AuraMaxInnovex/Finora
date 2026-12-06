import { useApp } from '../app/ctx';
import { safe, toggleTx } from '../app/actions';
import { useRowActions } from '../app/rows';
import { ui, useUI } from '../app/ui';
import { confirmBox, Empty, Head, TxRow } from '../components/common';
import { Ic } from '../components/Icon';
import { addD, dDiff, fd, monday, sum } from '../lib/dates';
import { isPaid, occDates } from '../lib/engine';
import { money } from '../lib/money';
import type { Rec, Tx } from '../lib/types';
import { askDelete, openRec, openRent } from '../modals/forms';
import { openTx } from '../modals/TxForm';

export const freqLabel = (r: Rec) => (r.freq === 'monthly' ? `Monthly on day ${+r.start.slice(8)}` : r.freq === 'weekly' ? `Weekly on ${fd(r.start, { weekday: 'long' })}` : r.freq === 'daily' ? 'Every day' : `Every ${r.every || 1} days`);
export default function Bills() {
  const { store, eng, t, set } = useApp();
  const u = useUI(), act = useRowActions();
  const od = eng.overdue(), up = eng.upcoming(60), rules = Object.values(store.data.rec).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  const BillRow = ({ b }: { b: Tx }) => { const ci = eng.catInfo(b.category), n = dDiff(t, b.date); return (
    <div className="li"><div className="ic" style={{ ['--c' as string]: ci.c }}><Ic k={ci.i} /></div><div className="t"><b>{b.title}</b><small>{fd(b.date)} › <span className={n <= 0 ? 'neg' : ''}>{n < 0 ? `${-n} days late` : n === 0 ? 'Pay now' : n === 1 ? 'Tomorrow' : n + ' days'}</span>{b.recId && <Ic k="repeat" />}{b.demo && <span className="pill demo">Demo</span>}</small></div>
      <div className="a">{money(b.amount)}</div><div className="acts"><button className="btn s p" onClick={() => toggleTx(store, eng, b.id)}>Pay</button><button className="ib s" onClick={() => openTx({ id: b.id })} aria-label="Edit"><Ic k="edit" /></button>{b.virtual && <button className="ib s" onClick={() => askDelete(b.id)} aria-label="Skip"><Ic k="skip" /></button>}</div></div>); };
  let body: React.ReactNode;
  if (u.billTab === 'upcoming') {
    const wk = monday(t), grp: [string, string, string][] = [['This week', t, addD(wk, 6)], ['Next week', addD(wk, 7), addD(wk, 13)], ['Later', addD(wk, 14), addD(t, 60)]];
    const parts = grp.map(([l, a, b]) => { const L = up.filter((x) => x.date >= a && x.date <= b); return L.length ? <div className="card mt" key={l}><h3>{l}<span className="more" style={{ color: 'var(--ink)' }}>{money(sum(L, (x) => x.amount))}</span></h3>{L.map((x) => <BillRow key={x.id} b={x} />)}</div> : null; }).filter(Boolean);
    body = parts.length ? parts : <div className="card"><Empty icon="checkc">Nothing due in the next 60 days.</Empty></div>;
  } else if (u.billTab === 'overdue') body = <div className="card">{od.length ? od.map((x) => <BillRow key={x.id} b={x} />) : <Empty icon="checkc">No overdue bills. Nice!</Empty>}</div>;
  else if (u.billTab === 'recurring') body = <div className="card">{rules.length ? rules.map((r) => { const ci = eng.catInfo(r.category, r.type), nx = occDates(r, t, addD(t, 400)).find((d) => !eng.matSet().has(r.id + '|' + d)); return (
    <div className="li" key={r.id}><div className="ic" style={{ ['--c' as string]: ci.c }}><Ic k={ci.i} /></div><div className="t"><b>{r.title}{r.id === set.rentId && <span className="pill" style={{ marginLeft: 6 }}>Rent card</span>}</b><small>{freqLabel(r)} · {r.type === 'income' ? 'Income' : 'Payment'} · {r.category}{r.active === false ? <> · <span className="neg">Paused</span></> : nx ? ' · next ' + fd(nx) : ''}{r.demo && <span className="pill demo">Demo</span>}</small></div>
      <div className={'a ' + (r.type === 'income' ? 'pos' : '')}>{money((r.type === 'income' ? 1 : -1) * r.amount, { sign: true })}</div>
      <div className="acts"><button className="ib s" onClick={() => { safe(() => store.put('rec', { ...r, active: r.active === false })); }} aria-label={r.active === false ? 'Resume' : 'Pause'} title={r.active === false ? 'Resume' : 'Pause'}><Ic k={r.active === false ? 'repeat' : 'clock'} /></button>
        <button className="ib s" onClick={() => (r.id === set.rentId ? openRent() : openRec(r.id))} aria-label="Edit"><Ic k="edit" /></button>
        <button className="ib s" onClick={() => confirmBox('Delete this repeating payment?', `${r.title}: future planned ones disappear. Payments already made stay in your history.`, [{ label: 'Delete', cls: 'd', run: () => { store.del('rec', r.id); if (r.id === set.rentId) store.saveSet({ rentId: '' }); } }])} aria-label="Delete"><Ic k="trash" /></button></div></div>); })
    : <Empty icon="repeat">No repeating payments yet.</Empty>}</div>;
  else { const L = eng.txs().filter((x) => isPaid(x) && (x.recId || eng.isFixed(x.category)) && x.date >= addD(t, -90)).sort((a, b) => b.date.localeCompare(a.date)); body = <div className="card">{L.length ? L.map((x) => <TxRow key={x.id} t={x} eng={eng} act={act} date />) : <Empty icon="bills">No bills paid in the last 90 days.</Empty>}</div>; }
  const wkL = up.filter((x) => x.date <= addD(monday(t), 6));
  const perMonth = sum(rules.filter((r) => r.active !== false && r.type === 'expense'), (r) => r.freq === 'monthly' ? r.amount : r.freq === 'weekly' ? r.amount * 52 / 12 : r.freq === 'daily' ? r.amount * 30.4 : r.amount * 30.4 / Math.max(1, +(r.every || 1)));
  return <>
    <Head title="Bills" sub="Repeating payments stay planned until you pay them, so nothing is counted twice." right={<button className="btn p" onClick={() => openRec()}><Ic k="repeat" />New repeating payment</button>} />
    <div className="grid g3"><div className="card kpi" style={{ ['--c' as string]: 'var(--warn)' }}><div className="k"><span className="ic"><Ic k="bills" /></span>Due this week</div><div className="v">{money(sum(wkL, (x) => x.amount))}</div><div className="s">{wkL.length} bills</div></div>
      <div className="card kpi" style={{ ['--c' as string]: 'var(--neg)' }}><div className="k"><span className="ic"><Ic k="warn" /></span>Overdue</div><div className={'v ' + (od.length ? 'neg' : '')}>{money(sum(od, (x) => x.amount))}</div><div className="s">{od.length} bills</div></div>
      <div className="card kpi"><div className="k"><span className="ic"><Ic k="repeat" /></span>Repeating per month</div><div className="v">{money(perMonth)}</div><div className="s">{rules.filter((r) => r.active !== false).length} active</div></div></div>
    <div className="tabs mt"><div className="seg">{([['upcoming', 'Upcoming'], ['overdue', `Overdue${od.length ? ' (' + od.length + ')' : ''}`], ['recurring', 'Repeating'], ['paid', 'Paid']] as const).map(([v, l]) => <button key={v} className={u.billTab === v ? 'on' : ''} onClick={() => ui.set({ billTab: v })}>{l}</button>)}</div></div>
    {body}
  </>;
}
