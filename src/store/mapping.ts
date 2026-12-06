/** Converts between app objects (camelCase, '' for empty) and database rows (snake_case, null for empty). */
import type { Col, Goal, Note, Rec, Tx } from '../lib/types';

export const TABLE: Record<Col, string> = { tx: 'transactions', goals: 'goals', notes: 'notes', rec: 'recurring' };
const nz = (v: unknown) => (v === '' || v === undefined ? null : v);
const ts = (n?: number) => new Date(n || Date.now()).toISOString();
const ms = (s: unknown) => (s ? new Date(String(s)).getTime() : undefined);
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

type Row = Record<string, unknown>;
export function toRow(c: Col, v: Tx | Goal | Note | Rec, userId: string): Row {
  const base = { user_id: userId, id: v.id, demo: !!v.demo };
  if (c === 'tx') {
    const t = v as Tx;
    return { ...base, type: t.type, title: t.title || '', amount: t.amount, category: t.category, date: t.date, time: nz(t.time), notes: nz(t.notes), status: t.status,
      method: nz(t.method), recv_date: nz(t.recvDate), remind: nz(t.remind), remind_done: !!t.remindDone, rec_id: nz(t.recId), occ: nz(t.occ),
      created_at: ts(t.createdAt), updated_at: ts(t.updatedAt) };
  }
  if (c === 'rec') {
    const r = v as Rec;
    return { ...base, type: r.type, title: r.title, amount: r.amount, category: r.category, method: nz(r.method), freq: r.freq, every: Math.max(1, Math.floor(Number(r.every) || 1)),
      start_date: r.start, end_date: nz(r.end), active: r.active !== false, skips: r.skips || [], notes: nz(r.notes), created_at: ts(r.createdAt || r.created), updated_at: ts(r.updatedAt) };
  }
  if (c === 'goals') {
    const g = v as Goal;
    return { ...base, name: g.name, target: g.target, saved: g.saved, target_date: nz(g.date), icon: g.icon || 'piggy', color: g.color || '#7c5cff', hist: g.hist || [],
      created_at: ts(g.createdAt || g.created), updated_at: ts(g.updatedAt) };
  }
  const n = v as Note;
  return { ...base, date: n.date, text: n.text, tag: n.tag || 'plan', time: nz(n.time), remind: nz(n.remind), remind_done: !!n.remindDone, done: !!n.done,
    created_at: ts(n.createdAt || n.created), updated_at: ts(n.updatedAt) };
}
export function fromRow(c: Col, r: Row): Tx | Goal | Note | Rec {
  const base = { id: String(r.id), demo: !!r.demo, createdAt: ms(r.created_at), updatedAt: ms(r.updated_at) };
  if (c === 'tx') return { ...base, type: r.type, title: s(r.title), amount: Number(r.amount), category: s(r.category), date: s(r.date), time: s(r.time), notes: s(r.notes),
    status: r.status, method: s(r.method), recvDate: s(r.recv_date), remind: s(r.remind), remindDone: !!r.remind_done, recId: s(r.rec_id) || undefined, occ: s(r.occ) || undefined } as Tx;
  if (c === 'rec') return { ...base, created: base.createdAt, type: r.type, title: s(r.title), amount: Number(r.amount), category: s(r.category), method: s(r.method), freq: r.freq,
    every: Number(r.every) || 1, start: s(r.start_date), end: s(r.end_date), active: r.active !== false, skips: (r.skips as string[]) || [], notes: s(r.notes) } as Rec;
  if (c === 'goals') return { ...base, created: base.createdAt, name: s(r.name), target: Number(r.target), saved: Number(r.saved), date: s(r.target_date), icon: s(r.icon), color: s(r.color),
    hist: (r.hist as Goal['hist']) || [] } as Goal;
  return { ...base, created: base.createdAt, date: s(r.date), text: s(r.text), tag: s(r.tag), time: s(r.time), remind: s(r.remind), remindDone: !!r.remind_done, done: !!r.done } as Note;
}
