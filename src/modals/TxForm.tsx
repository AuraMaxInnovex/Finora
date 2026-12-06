import { useState } from 'react';
import { useApp } from '../app/ctx';
import { safe } from '../app/actions';
import { openModal, toast } from '../app/ui';
import { Mh } from '../components/common';
import { Ic } from '../components/Icon';
import { INC_SRC } from '../lib/constants';
import { addD, isDate, r2, today, uid } from '../lib/dates';
import { isPaid, isRcv, statusPaid } from '../lib/engine';
import { CARD_BILL } from '../lib/constants';
import { money, num } from '../lib/money';
import { parseQuick } from '../lib/quick';
import type { Rec, Tx, TxStatus, TxType } from '../lib/types';
import { txError } from '../lib/validate';
import { openCalc } from './Calculator';
import { askDelete, catQuick } from './forms';

export interface TxOpts { type?: TxType; id?: string; date?: string; amount?: number; title?: string; category?: string; status?: TxStatus }
export const openTx = (o: TxOpts = {}) => openModal((close) => <TxForm o={o} close={close} />);

const defSt = (ty: TxType, d: string, t0: string): TxStatus => (ty === 'expense' ? (d <= t0 ? 'paid' : 'planned') : ty === 'income' ? (d <= t0 ? 'received' : 'expected') : 'planned');
type Draft = Omit<Tx, 'amount'> & { amount: string | number; repeat: string; every: string | number; until: string };

function TxForm({ o, close }: { o: TxOpts; close: () => void }) {
  const { store, eng } = useApp();
  const t0 = today();
  const old = o.id ? eng.findTx(o.id) : undefined;
  const [d, setD] = useState<Draft>(() => {
    const type = old ? old.type : o.type || 'expense';
    const base: Tx = old ? { ...old } : { id: '', type, title: o.title || '', amount: o.amount ?? ('' as unknown as number), category: o.category || (type === 'income' ? 'Salary' : 'Food'),
      date: o.date || t0, time: '', notes: '', status: o.status || defSt(type, o.date || t0, t0), method: 'UPI', remind: '', recvDate: '' };
    return { ...base, amount: base.amount ?? '', repeat: 'none', every: 30, until: '' };
  });
  const [err, setErr] = useState('');
  const [quick, setQuick] = useState('');
  if (o.id && !old) return <><Mh title="Not found" close={close} /><p className="mute">That entry no longer exists.</p></>;
  const isNew = !old || !!old.virtual;
  const up = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const ty = d.type, CL = ty === 'income' ? INC_SRC : eng.cats();
  const STS: [TxStatus, string][] = ty === 'expense' ? [['paid', 'Paid'], ['planned', 'Planned'], ['pending', 'Pending']] : ty === 'income' ? [['received', 'Received'], ['expected', 'Expected']] : [['planned', 'Planned'], ['completed', 'Completed']];
  const setType = (v: TxType) => up({ type: v, status: defSt(v, d.date, t0), category: v === 'income' ? (INC_SRC.some((x) => x.n === d.category) ? d.category : 'Salary') : (eng.cats().some((x) => x.n === d.category) ? d.category : 'Food') });
  const onQuick = (v: string) => {
    setQuick(v);
    const p = parseQuick(v, eng.cats(), t0);
    up({ ...(p.amount !== undefined ? { amount: p.amount } : {}), ...(p.title ? { title: p.title } : {}), ...(p.category ? { category: p.category } : {}), ...(p.date ? { date: p.date, status: defSt(d.type, p.date, t0) } : {}) });
  };
  const submit = (again: boolean) => {
    const a = d.amount === '' ? (d.type === 'activity' ? 0 : NaN) : num(d.amount);
    const rec: Tx = {
      id: old && !old.virtual ? old.id : uid(), type: d.type, title: String(d.title || '').trim() || d.category, amount: isNaN(a) ? NaN : r2(a), category: d.category, date: d.date, time: d.time || '',
      notes: String(d.notes || '').trim(), status: d.status, method: d.type === 'activity' ? '' : d.method || '', recvDate: d.type === 'income' && d.status === 'received' ? d.recvDate || d.date : '',
      remind: d.remind || '', remindDone: old && old.remind === d.remind ? !!old.remindDone : false, demo: !!(old && old.demo), createdAt: old && !old.virtual ? old.createdAt : undefined
    };
    if (old?.recId) { rec.recId = old.recId; rec.occ = old.occ; }
    const e = txError(rec);
    if (e) { setErr(e); return; }
    if (d.repeat === 'custom' && !(+d.every >= 1)) { setErr('Repeat interval must be at least 1 day.'); return; }
    const ok = safe(() => {
      if (isNew && d.repeat !== 'none' && d.type !== 'activity' && !(old && old.virtual)) {
        const r: Rec = { id: uid(), type: d.type as 'expense' | 'income', title: rec.title, amount: rec.amount, category: rec.category, method: rec.method, freq: d.repeat as Rec['freq'], every: +d.every || 1,
          start: d.date, end: isDate(d.until) ? d.until : '', active: true, skips: [], created: Date.now() };
        store.put('rec', r); rec.recId = r.id; rec.occ = d.date;
      }
      store.put('tx', rec);
    });
    if (!ok) return;
    toast(`${rec.title} ${old && !old.virtual ? 'updated' : 'saved'}` + (rec.type === 'expense' && isPaid(rec) ? ` · −${money(rec.amount)}` : rec.type === 'income' && isRcv(rec) ? ` · +${money(rec.amount)}` : ''), 'pos');
    if (again) { up({ amount: '', title: '', notes: '', remind: '' }); setErr(''); setQuick(''); } else close();
  };
  const note = ty === 'expense' && d.category === CARD_BILL && !eng.set.cardBillCounts ? 'Card bill: recorded for your history only. The purchases you made on the card were already taken off your balance when you logged them, so this payment isn\'t counted again. (Change this in Settings › Budget & rollover.)'
    : ty === 'expense' ? (statusPaid(d as Tx) ? 'Deducted from your available balance.' : 'Planned: does not touch your balance until you mark it paid.')
    : ty === 'income' ? (d.status === 'received' ? 'Added to your available balance.' : 'Expected: not counted as available money until received.')
    : 'Activities are plans; they never change your balance. Use “Record as expense” once you pay.';
  return (
    <form id="txf" noValidate onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <Mh title={old ? (old.virtual ? 'Confirm bill' : 'Edit entry') : 'Add entry'} close={close} />
      {!(old && old.virtual) && <div className="seg" style={{ marginBottom: 14 }}>{([['expense', 'Expense'], ['income', 'Income'], ['activity', 'Activity']] as [TxType, string][]).map(([v, l]) =>
        <button type="button" key={v} className={ty === v ? 'on' : ''} data-k="type" data-v={v} onClick={() => setType(v)}>{l}</button>)}</div>}
      {!old && ty !== 'activity' && <label className="f" style={{ marginBottom: 12 }}>Quick entry<input className="in" id="qk" placeholder="e.g. Travelling 400 Dec 7" autoComplete="off" value={quick} onChange={(e) => onQuick(e.target.value)} /></label>}
      <div className="fg">
        <label className="f full">Amount{ty === 'activity' ? ' (optional planned cost)' : ''}
          <span className="amtw"><input className={'in amt ' + (err && /amount/i.test(err) ? 'bad' : '')} name="amount" inputMode="decimal" value={String(d.amount)} placeholder="0" autoFocus={!old} onChange={(e) => up({ amount: e.target.value })} />
            <button type="button" className="ib" aria-label="Use calculator" onClick={() => openCalc({ pick: (v) => up({ amount: v }), start: String(num(d.amount) || '') })}><Ic k="calc" /></button></span></label>
        <label className="f full">Title<input className="in" name="title" value={d.title} maxLength={120} placeholder={d.category} onChange={(e) => up({ title: e.target.value })} /></label>
        <div className="full"><div className="mute" style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{ty === 'income' ? 'Income source' : 'Category'}</div>
          <div className="chips">{CL.map((c) => <button type="button" key={c.n} className={'chip ' + (d.category === c.n ? 'on' : '')} data-k="category" data-v={c.n} onClick={() => up({ category: c.n })}><span style={{ color: c.c, display: 'inline-flex' }}><Ic k={c.i} /></span>{c.n}</button>)}
            {ty !== 'income' && <button type="button" className="chip" onClick={() => catQuick((n) => up({ category: n }))}><Ic k="plus" />New</button>}</div></div>
        <label className="f">{ty === 'income' ? 'Expected date' : 'Date'}<input className="in" type="date" name="date" value={d.date} required onChange={(e) => up({ date: e.target.value })} /></label>
        <div className="f"><span className="mute" style={{ fontSize: 13, fontWeight: 600 }}>Quick date</span><div className="chips">{([[0, 'Today'], [1, 'Tomorrow'], [-1, 'Yesterday']] as [number, string][]).map(([n, l]) =>
          <button type="button" key={l} className={'chip ' + (d.date === addD(t0, n) ? 'on' : '')} onClick={() => up({ date: addD(t0, n), ...(d.type !== 'activity' && !old ? { status: defSt(d.type, addD(t0, n), t0) } : {}) })}>{l}</button>)}</div></div>
        <div className="full"><div className="mute" style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Status</div>
          <div className="seg">{STS.map(([v, l]) => <button type="button" key={v} className={d.status === v ? 'on' : ''} data-k="status" data-v={v} onClick={() => up({ status: v })}>{l}</button>)}</div>
          <div className="mute" style={{ fontSize: 12.5, marginTop: 6 }}>{note}</div></div>
        {ty === 'income' && d.status === 'received' && <label className="f">Received date<input className="in" type="date" value={d.recvDate || d.date} onChange={(e) => up({ recvDate: e.target.value })} /></label>}
        {ty !== 'activity' && <div className="full"><div className="mute" style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Payment method</div>
          <div className="chips">{eng.methods().map((x) => <button type="button" key={x} className={'chip ' + (d.method === x ? 'on' : '')} onClick={() => up({ method: x })}>{x}</button>)}</div></div>}
        <label className="f">Time (optional)<input className="in" type="time" value={d.time || ''} onChange={(e) => up({ time: e.target.value })} /></label>
        <label className="f">Reminder (optional)<input className="in" type="datetime-local" value={d.remind || ''} onChange={(e) => up({ remind: e.target.value })} /></label>
        {isNew && ty !== 'activity' && !(old && old.virtual) && <>
          <label className="f">Repeat<select className="in" name="repeat" value={d.repeat} onChange={(e) => up({ repeat: e.target.value })}>
            {[['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['custom', 'Every N days']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {d.repeat === 'custom' && <label className="f">Every how many days<input className="in" inputMode="numeric" value={String(d.every)} onChange={(e) => up({ every: e.target.value })} /></label>}
          {d.repeat !== 'none' && <label className="f">Until (optional)<input className="in" type="date" value={d.until} onChange={(e) => up({ until: e.target.value })} /></label>}
        </>}
        <label className="f full">Notes / description<textarea className="in" maxLength={1000} value={d.notes || ''} onChange={(e) => up({ notes: e.target.value })} /></label>
      </div>
      <div className="err" role="alert">{err}</div>
      <div className="mf">
        {old && !old.virtual && <button type="button" className="btn d" style={{ marginRight: 'auto' }} onClick={() => { close(); askDelete(old.id); }}><Ic k="trash" />Delete</button>}
        <button type="button" className="btn g" onClick={close}>Cancel</button>
        {isNew && <button type="button" className="btn" onClick={() => submit(true)}>Save & add another</button>}
        <button className="btn p" type="submit"><Ic k="check" />Save</button>
      </div>
    </form>
  );
}
