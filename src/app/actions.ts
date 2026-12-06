/** Money-changing operations shared by every screen. Each one goes through Store, so validation, device cache and sync apply. */
import { addM, dim, nowLocal, pad, today, uid, ym } from '../lib/dates';
import { makeDemo } from '../lib/demo';
import { COLS } from '../lib/files';
import { isPaid, isRcv, statusPaid, type Engine } from '../lib/engine';
import { money } from '../lib/money';
import { ST_LABEL } from '../lib/constants';
import type { Rec, Tx } from '../lib/types';
import { ValidationError, type Op, type Store } from '../store/store';
import { toast } from './ui';

export function safe(fn: () => void): boolean {
  try { fn(); return true; } catch (e) {
    toast(e instanceof ValidationError ? e.message : 'Something went wrong. Your data was not changed.', 'neg');
    if (!(e instanceof ValidationError)) console.error(e);
    return false;
  }
}

/** Tick on any entry: paid⇄planned, received⇄expected, completed⇄planned. A recurring occurrence becomes a real entry dated today. */
export function toggleTx(store: Store, eng: Engine, id: string) {
  const t = eng.findTx(id);
  if (!t) return;
  const td = today();
  if (t.virtual) {
    const rec: Tx = { id: uid(), type: t.type, title: t.title, amount: t.amount, category: t.category, date: td, time: nowLocal().slice(11), notes: t.notes || '',
      status: t.type === 'income' ? 'received' : 'paid', method: t.method, recvDate: t.type === 'income' ? td : '', recId: t.recId, occ: t.occ, demo: !!t.demo, remind: '' };
    if (safe(() => store.put('tx', rec))) toast(`${t.title} marked ${t.type === 'income' ? 'received' : 'paid'} · ${t.type === 'income' ? '+' : '−'}${money(t.amount)}`, 'pos');
    return;
  }
  const n: Tx = { ...t };
  if (t.type === 'expense') n.status = statusPaid(t) ? 'planned' : 'paid';
  else if (t.type === 'income') { n.status = isRcv(t) ? 'expected' : 'received'; n.recvDate = n.status === 'received' ? (t.date <= td ? t.date : td) : ''; }
  else n.status = t.status === 'completed' ? 'planned' : 'completed';
  if (safe(() => store.put('tx', n)) && n.type !== 'activity')
    toast(`${n.title}: ${ST_LABEL[n.status]}${n.type === 'expense' ? (isPaid(n) ? ` · −${money(n.amount)}` : statusPaid(n) ? ' · not counted again (card purchases already logged)' : statusPaid(t) && isPaid(t) ? ` · ${money(n.amount)} back to balance` : '') : isRcv(n) ? ` · +${money(n.amount)}` : ''}`, 'pos');
}
export function toExpense(store: Store, id: string) {
  const t = store.data.tx[id];
  if (!t) return;
  safe(() => {
    store.put('tx', { ...t, status: 'completed' });
    store.put('tx', { id: uid(), type: 'expense', title: t.title, amount: t.amount, category: t.category, date: t.date <= today() ? t.date : today(), time: t.time || '', notes: t.notes || '', status: 'paid', method: 'UPI', demo: !!t.demo });
    toast(`Recorded ${t.title} as an expense · −${money(t.amount)}`, 'pos');
  });
}
export function skipOcc(store: Store, rid: string, d: string) {
  const r = store.data.rec[rid];
  if (r && safe(() => store.put('rec', { ...r, skips: [...new Set((r.skips || []).concat(d))] }))) toast('Occurrence skipped');
}
/** Two-click spend: records a paid expense for now. Returns the new entry id. */
export function quickSpend(store: Store, name: string, amount: number, category = name, method = 'UPI') {
  const n = nowLocal();
  const t: Tx = { id: uid(), type: 'expense', title: name, amount: Math.round(amount * 100) / 100, category, date: n.slice(0, 10), time: n.slice(11), notes: '', status: 'paid', method };
  if (!safe(() => store.put('tx', t))) return null;
  toast(`${name} · −${money(t.amount)} saved`, 'pos', { action: 'Undo', onAction: () => { store.del('tx', t.id); toast(`${name} removed · ${money(t.amount)} back to balance`); } });
  return t.id;
}
/** Creates (or updates) the rent rule shown on the dashboard rent card. */
export function saveRent(store: Store, eng: Engine, amount: number, dueDay: number) {
  const t = today(), k = ym(t), day = Math.min(Math.max(1, Math.round(dueDay)), 31);
  const old = store.data.rec[store.data.set.rentId];
  const st = eng.rentStatus();
  // If this month is already paid, the new due day starts next month so the paid month never shows as unpaid again.
  const startK = st?.paid ? addM(k, 1) : k;
  const start = `${startK}-${pad(Math.min(day, dim(startK)))}`;
  const rule: Rec = old ? { ...old, amount, start: old.start === start ? old.start : start, active: true }
    : { id: uid(), type: 'expense', title: 'Rent', amount, category: 'Rent', method: 'Bank transfer', freq: 'monthly', every: 1, start, end: '', active: true, skips: [], created: Date.now() };
  return safe(() => { store.put('rec', rule); if (store.data.set.rentId !== rule.id) store.saveSet({ rentId: rule.id }); });
}
export function loadDemo(store: Store) {
  const D = makeDemo();
  const ops: Op[] = [...D.tx.map((v) => ({ k: 'put', c: 'tx', v }) as Op), ...D.rec.map((v) => ({ k: 'put', c: 'rec', v }) as Op), ...D.goals.map((v) => ({ k: 'put', c: 'goals', v }) as Op), ...D.notes.map((v) => ({ k: 'put', c: 'notes', v }) as Op)];
  const r = store.bulk(ops);
  toast(`Demo data loaded (${r.applied} entries). Clear it any time in Settings › Data.`, 'acc');
}
export function demoOps(store: Store): Op[] {
  const ops: Op[] = [];
  for (const c of COLS) for (const v of Object.values(store.data[c]) as { id: string; demo?: boolean }[]) if (v && v.demo) ops.push({ k: 'del', c, id: v.id });
  return ops;
}

/** Creates or updates the salary rule shown on the salary card. Payday changes apply from the next payday if this one is already received. */
export function saveSalary(store: Store, eng: Engine, amount: number, payDay: number) {
  const t = today(), k = ym(t), day = Math.min(Math.max(1, Math.round(payDay)), 31);
  const old = store.data.rec[store.data.set.salaryId];
  const st = eng.salaryStatus();
  const startK = st?.received ? addM(k, 1) : k;
  const start = `${startK}-${pad(Math.min(day, dim(startK)))}`;
  const rule: Rec = old ? { ...old, amount, start: +old.start.slice(8) === day ? old.start : start, active: true }
    : { id: uid(), type: 'income', title: 'Salary', amount, category: 'Salary', method: 'Bank transfer', freq: 'monthly', every: 1, start, end: '', active: true, skips: [], created: Date.now() };
  return safe(() => { store.put('rec', rule); if (store.data.set.salaryId !== rule.id) store.saveSet({ salaryId: rule.id }); });
}

/** "Refresh": clears every entry and setting (keeps only the look of the app), with Undo and a saved copy on this device. */
export function clearEverything(store: Store) {
  const snapshot = JSON.parse(JSON.stringify(store.data)) as typeof store.data;
  try { localStorage.setItem('finora:cleared:' + store.key, JSON.stringify({ at: Date.now(), data: snapshot })); } catch { /* storage full: undo still works this session */ }
  const { theme, mode, accent, reduce, tilt } = store.data.set;
  store.replaceAll(null);
  store.saveSet({ theme, mode, accent, reduce, tilt, bgIntro: true });
  toast('Everything cleared. FINORA is fresh.', 'acc', { ms: 8000, key: 'cleared', action: 'Undo', onAction: () => { restoreCleared(store); } });
}
export function clearedCopy(store: Store): { at: number; data: import('../lib/types').Data } | null {
  try { const r = localStorage.getItem('finora:cleared:' + store.key); return r ? JSON.parse(r) : null; } catch { return null; }
}
export function restoreCleared(store: Store) {
  const c = clearedCopy(store);
  if (!c) { toast('Nothing to bring back.', 'warn'); return; }
  const r = store.replaceAll(c.data);
  try { localStorage.removeItem('finora:cleared:' + store.key); } catch { /* ignore */ }
  toast(`Your data is back${r.skipped ? ` (${r.skipped} invalid entries skipped)` : ''}.`, 'pos');
}
