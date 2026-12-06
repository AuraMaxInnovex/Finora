import { isDate } from './dates';
import type { Goal, Note, Rec, Tx } from './types';

/** Mirrors the CHECK constraints in supabase/migrations/0001_init.sql so bad data is caught before it is sent. */
export const MAX_AMOUNT = 1e11;
const STATUS: Record<string, string[]> = { expense: ['paid', 'completed', 'planned', 'pending'], income: ['received', 'expected'], activity: ['planned', 'completed'] };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DT_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const okAmount = (a: unknown, allowZero: boolean) => typeof a === 'number' && isFinite(a) && (allowZero ? a >= 0 : a > 0) && a <= MAX_AMOUNT;

export function txError(t: Partial<Tx>): string | null {
  if (!t.id || String(t.id).length > 64) return 'Missing id';
  if (!t.type || !STATUS[t.type]) return 'Unknown entry type';
  if (!okAmount(t.amount, t.type === 'activity')) return t.type === 'activity' ? 'Amount must be zero or more.' : 'Enter an amount greater than zero.';
  if (!isDate(t.date)) return 'Choose a valid date.';
  if (!t.status || !STATUS[t.type].includes(t.status)) return 'That status does not fit this entry type.';
  if (!t.category || String(t.category).length > 60) return 'Choose a category.';
  if (String(t.title || '').length > 120) return 'Title is too long (120 characters max).';
  if (String(t.notes || '').length > 1000) return 'Notes are too long (1000 characters max).';
  if (t.time && !TIME_RE.test(t.time)) return 'Time must look like 09:30.';
  if (t.remind && !DT_RE.test(t.remind)) return 'Choose a valid reminder date and time.';
  if (t.recvDate && !isDate(t.recvDate)) return 'Choose a valid received date.';
  if (t.occ && !isDate(t.occ)) return 'Bad occurrence date';
  return null;
}
export function recError(r: Partial<Rec>): string | null {
  if (!r.id) return 'Missing id';
  if (r.type !== 'expense' && r.type !== 'income') return 'Unknown type';
  if (!String(r.title || '').trim() || String(r.title).length > 120) return 'Add a name (120 characters max).';
  if (!okAmount(r.amount, false)) return 'Enter an amount greater than zero.';
  if (!isDate(r.start)) return 'Choose a valid first date.';
  if (r.end && !isDate(r.end)) return 'Choose a valid end date.';
  if (r.end && r.end < r.start) return 'The end date is before the first date.';
  if (!['daily', 'weekly', 'monthly', 'custom'].includes(String(r.freq))) return 'Choose how often it repeats.';
  if (r.freq === 'custom' && !(Number(r.every) >= 1 && Number(r.every) <= 3660)) return 'Repeat interval must be between 1 and 3660 days.';
  return null;
}
export function goalError(g: Partial<Goal>): string | null {
  if (!g.id) return 'Missing id';
  if (!String(g.name || '').trim() || String(g.name).length > 60) return 'Give the goal a name (60 characters max).';
  if (!okAmount(g.target, false)) return 'Target must be above zero.';
  if (!okAmount(g.saved, true)) return 'Saved amount must be zero or more.';
  if (g.date && !isDate(g.date)) return 'Choose a valid target date.';
  return null;
}
export function noteError(n: Partial<Note>): string | null {
  if (!n.id) return 'Missing id';
  if (!String(n.text || '').trim()) return 'Write something first.';
  if (String(n.text).length > 1000) return 'Note is too long (1000 characters max).';
  if (!isDate(n.date)) return 'Choose a valid date.';
  if (n.time && !TIME_RE.test(n.time)) return 'Time must look like 09:30.';
  if (n.remind && !DT_RE.test(n.remind)) return 'Choose a valid reminder date and time.';
  return null;
}
export const VALIDATORS = { tx: txError, rec: recError, goals: goalError, notes: noteError } as const;
