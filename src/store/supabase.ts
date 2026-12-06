import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEF } from '../lib/constants';
import { COLS } from '../lib/files';
import type { Col, Data, Settings } from '../lib/types';
import { fromRow, TABLE, toRow } from './mapping';
import { RemoteError, type Op, type Remote } from './store';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabaseConfigured = !!(url && key && /^https?:\/\//.test(url));
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

interface PgErr { message: string; code?: string; status?: number; details?: string; hint?: string }
/** Constraint/validation failures will never succeed on retry; network, auth refresh and server hiccups will. */
export function classify(e: PgErr | null | undefined, status?: number): RemoteError {
  const code = e?.code || '', msg = e?.message || 'Unknown error';
  const st = status ?? e?.status ?? 0;
  if (/^(22|23)/.test(code) || code === 'PGRST204' || code === 'PGRST102' || st === 400 || st === 409 || st === 413 || st === 422)
    return new RemoteError(friendly(code, msg), true);
  if (code === '42501' || st === 401 || st === 403 || /JWT/i.test(msg)) return new RemoteError('Your session expired. Sign in again to sync.', false, true);
  return new RemoteError(msg, false);
}
const friendly = (code: string, msg: string) =>
  code === '23505' ? 'this was already saved from another device' : code === '23514' ? 'a value is outside the allowed range' : code === '22P02' || code === '22007' || code === '22008' ? 'a date or number is not valid' : msg;

export class SupabaseRemote implements Remote {
  constructor(private db: SupabaseClient, private userId: string) {}
  private async all(table: string): Promise<Record<string, unknown>[]> {
    const out: Record<string, unknown>[] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const { data, error, status } = await this.db.from(table).select('*').eq('user_id', this.userId).order('id').range(from, from + page - 1);
      if (error) throw classify(error, status);
      out.push(...(data || []));
      if (!data || data.length < page) break;
    }
    return out;
  }
  async load(): Promise<Data | null> {
    try {
      const { data: srow, error, status } = await this.db.from('user_settings').select('data').eq('user_id', this.userId).maybeSingle();
      if (error) throw classify(error, status);
      const rows = await Promise.all(COLS.map((c) => this.all(TABLE[c])));
      if (!srow && rows.every((r) => !r.length)) return null;
      const d: Data = { set: { ...DEF, ...((srow?.data as Settings) || {}) }, tx: {}, goals: {}, notes: {}, rec: {} };
      COLS.forEach((c, i) => { for (const r of rows[i]) (d[c] as Record<string, unknown>)[String(r.id)] = fromRow(c, r); });
      return d;
    } catch (e) {
      if (e instanceof RemoteError) throw e;
      throw new RemoteError(e instanceof Error ? e.message : String(e), false);
    }
  }
  async push(ops: Op[]): Promise<void> {
    try {
      const first = ops[0];
      if (!first) return;
      if (first.k === 'set') {
        const { error, status } = await this.db.from('user_settings').upsert({ user_id: this.userId, data: first.v, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error) throw classify(error, status);
        return;
      }
      const table = TABLE[first.c as Col];
      if (first.k === 'put') {
        const rows = ops.map((o) => toRow((o as Extract<Op, { k: 'put' }>).c, (o as Extract<Op, { k: 'put' }>).v, this.userId));
        const { error, status } = await this.db.from(table).upsert(rows, { onConflict: 'user_id,id' });
        if (error) throw classify(error, status);
      } else {
        const ids = ops.map((o) => (o as Extract<Op, { k: 'del' }>).id);
        const { error, status } = await this.db.from(table).delete().eq('user_id', this.userId).in('id', ids);
        if (error) throw classify(error, status);
      }
    } catch (e) {
      if (e instanceof RemoteError) throw e;
      throw new RemoteError(e instanceof Error ? e.message : String(e), false);
    }
  }
}
