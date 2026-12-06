/**
 * Offline-first store.
 *  - Every change is applied in memory, written to this device's cache (localStorage) and – when Supabase is configured –
 *    appended to a persisted outbox. The outbox is flushed to the database in order; if the tab closes, the browser goes
 *    offline or the server fails, the queued changes stay on the device and are replayed on the next load.
 *  - On load, cached data shows instantly, then the server copy replaces it with any unsent changes re-applied on top.
 *  - Without Supabase (local mode) the device cache is the storage.
 */
import { DEF } from '../lib/constants';
import { COLS } from '../lib/files';
import type { Col, ColItem, Data, Settings } from '../lib/types';
import { VALIDATORS } from '../lib/validate';

export type Op =
  | { k: 'put'; c: Col; v: ColItem[Col] }
  | { k: 'del'; c: Col; id: string }
  | { k: 'set'; v: Settings };

export class RemoteError extends Error {
  constructor(message: string, public permanent: boolean, public auth = false) { super(message); }
}
export interface Remote {
  /** Returns null when the account has no FINORA data yet. Throws RemoteError on failure. */
  load(): Promise<Data | null>;
  /** Applies ops in order. All ops in one call share the same kind and collection. Throws RemoteError. */
  push(ops: Op[]): Promise<void>;
}
export interface Status {
  mode: 'local' | 'cloud';
  loaded: boolean;
  first: boolean;
  pending: number;
  syncing: boolean;
  offline: boolean;
  error: string | null;
  lastSync: number | null;
}
export class ValidationError extends Error {}

export const emptyData = (): Data => ({ set: { ...DEF }, tx: {}, goals: {}, notes: {}, rec: {} });
export function applyOp(d: Data, op: Op): Data {
  if (op.k === 'set') return { ...d, set: { ...DEF, ...op.v } };
  if (op.k === 'put') return { ...d, [op.c]: { ...d[op.c], [op.v.id]: op.v } };
  const m = { ...d[op.c] } as Record<string, unknown>;
  delete m[op.id];
  return { ...d, [op.c]: m } as Data;
}
type Notify = (msg: string, kind: 'neg' | 'warn' | 'pos' | 'acc') => void;

export class Store {
  data: Data = emptyData();
  status: Status;
  private version = 0;
  private listeners = new Set<() => void>();
  private outbox: Op[] = [];
  private flushing = false;
  private retryT: ReturnType<typeof setTimeout> | null = null;
  private backoff = 0;
  private singleStep = false;
  private disposed = false;
  private cleanup: (() => void)[] = [];

  constructor(public readonly key: string, private remote: Remote | null, private storage: Storage = localStorage, private notify: Notify = () => {}) {
    this.status = { mode: remote ? 'cloud' : 'local', loaded: false, first: false, pending: 0, syncing: false, offline: false, error: null, lastSync: null };
  }
  /* ---------- subscription (useSyncExternalStore) ---------- */
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getSnapshot = () => this.version;
  private emit() { this.version++; this.status = { ...this.status, pending: this.outbox.length }; this.listeners.forEach((l) => l()); }

  /* ---------- persistence on this device ---------- */
  private get cacheKey() { return `finora:cache:${this.key}`; }
  private get outboxKey() { return `finora:outbox:${this.key}`; }
  private read<T>(k: string): T | null { try { const r = this.storage.getItem(k); return r ? (JSON.parse(r) as T) : null; } catch { return null; } }
  private write(k: string, v: unknown) {
    try { this.storage.setItem(k, JSON.stringify(v)); return true; } catch {
      this.notify('This device is out of storage space. Download a backup from Settings › Data.', 'neg'); return false;
    }
  }
  private saveCache() { this.write(this.cacheKey, this.data); }
  private saveOutbox() { this.write(this.outboxKey, this.outbox); }
  clearDevice() { try { this.storage.removeItem(this.cacheKey); this.storage.removeItem(this.outboxKey); } catch { /* ignore */ } }

  /* ---------- lifecycle ---------- */
  async init() {
    const cache = this.read<Data>(this.cacheKey);
    this.outbox = this.read<Op[]>(this.outboxKey) || [];
    if (cache && cache.set) {
      this.data = { ...emptyData(), ...cache, set: { ...DEF, ...cache.set } };
      this.status = { ...this.status, loaded: true, first: !this.data.set.onboarded };
    }
    if (!this.remote) { this.status = { ...this.status, loaded: true, first: !this.data.set.onboarded }; this.emit(); return; }
    this.emit();
    if (typeof window !== 'undefined') {
      const on = () => { this.status.offline = false; void this.flush(); };
      const vis = () => { if (document.visibilityState === 'visible') void this.refresh(); };
      window.addEventListener('online', on);
      document.addEventListener('visibilitychange', vis);
      this.cleanup.push(() => window.removeEventListener('online', on), () => document.removeEventListener('visibilitychange', vis));
    }
    await this.refresh();
  }
  dispose() { this.disposed = true; if (this.retryT) clearTimeout(this.retryT); this.cleanup.forEach((f) => f()); this.listeners.clear(); }

  /** Pulls the server copy and re-applies unsent changes on top of it. */
  async refresh() {
    if (!this.remote || this.disposed) return;
    if (this.outbox.length) { await this.flush(); if (this.outbox.length) return; }
    try {
      const r = await this.remote.load();
      let d = r ?? emptyData();
      for (const op of this.outbox) d = applyOp(d, op);
      this.data = d;
      this.status = { ...this.status, loaded: true, first: !d.set.onboarded, offline: false, error: null, lastSync: Date.now() };
      this.saveCache();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.status = { ...this.status, offline: true, error: this.status.loaded ? null : `Could not reach your data: ${msg}` };
    }
    this.emit();
  }

  /* ---------- changes ---------- */
  private commit(op: Op) {
    this.data = applyOp(this.data, op);
    if (this.remote) {
      if (op.k === 'set') this.outbox = this.outbox.filter((o) => o.k !== 'set');
      this.outbox.push(op);
      this.saveOutbox();
    }
    this.saveCache();
    this.emit();
    this.scheduleFlush(30);
  }
  put<C extends Col>(c: C, v: ColItem[C]) {
    const now = Date.now();
    const item = { ...v, updatedAt: now, createdAt: (v as { createdAt?: number }).createdAt || now } as ColItem[C];
    delete (item as { virtual?: boolean }).virtual;
    const err = (VALIDATORS[c] as (x: unknown) => string | null)(item);
    if (err) throw new ValidationError(err);
    this.commit({ k: 'put', c, v: item });
  }
  del(c: Col, id: string) { this.commit({ k: 'del', c, id }); }
  saveSet(patch: Partial<Settings>) { this.commit({ k: 'set', v: { ...this.data.set, ...patch } }); }
  /** Many changes at once (demo data, restore, clear). Invalid items are skipped and counted. */
  bulk(ops: Op[]): { applied: number; skipped: number } {
    let skipped = 0; const ok: Op[] = [];
    for (const op of ops) {
      if (op.k === 'put') { const err = (VALIDATORS[op.c] as (x: unknown) => string | null)(op.v); if (err) { skipped++; continue; } }
      ok.push(op);
    }
    let d = this.data;
    for (const op of ok) d = applyOp(d, op);
    this.data = d;
    if (this.remote) {
      if (ok.some((o) => o.k === 'set')) this.outbox = this.outbox.filter((o) => o.k !== 'set');
      this.outbox.push(...ok); this.saveOutbox();
    }
    this.saveCache(); this.emit(); this.scheduleFlush(30);
    return { applied: ok.length, skipped };
  }
  /** Replaces everything (restore / reset). */
  replaceAll(next: Data | null) {
    const ops: Op[] = [];
    for (const c of COLS) for (const id of Object.keys(this.data[c])) if (!next || !(id in next[c])) ops.push({ k: 'del', c, id });
    if (next) for (const c of COLS) for (const v of Object.values(next[c])) ops.push({ k: 'put', c, v } as Op);
    ops.push({ k: 'set', v: next ? next.set : { ...DEF } });
    return this.bulk(ops);
  }

  /* ---------- sync ---------- */
  private scheduleFlush(ms: number) {
    if (!this.remote || this.disposed) return;
    if (this.retryT) clearTimeout(this.retryT);
    this.retryT = setTimeout(() => { this.retryT = null; void this.flush(); }, ms);
  }
  private nextBatch(): Op[] {
    const first = this.outbox[0];
    if (!first) return [];
    if (this.singleStep || first.k === 'set') return [first];
    const b: Op[] = [first];
    for (let i = 1; i < this.outbox.length && b.length < 200; i++) {
      const o = this.outbox[i];
      if (o.k !== first.k || o.c !== first.c) break;
      b.push(o);
    }
    return b;
  }
  /** Sends queued changes in order. Resolves when the queue is empty or sending must wait. */
  async flush(): Promise<void> {
    if (!this.remote || this.flushing || this.disposed) return;
    this.flushing = true; this.status.syncing = true; this.emit();
    try {
      while (this.outbox.length && !this.disposed) {
        const batch = this.nextBatch();
        try {
          await this.remote.push(batch);
          this.outbox.splice(0, batch.length); this.saveOutbox();
          this.backoff = 0; this.singleStep = false;
          this.status = { ...this.status, offline: false, lastSync: Date.now() };
        } catch (e) {
          const re = e instanceof RemoteError ? e : new RemoteError(String(e), false);
          if (re.permanent) {
            if (batch.length > 1) { this.singleStep = true; continue; }
            this.outbox.splice(0, 1); this.saveOutbox();
            this.notify(`A change was rejected by the server and was not saved: ${re.message}`, 'neg');
            setTimeout(() => void this.refresh(), 50);
            continue;
          }
          this.status.offline = true;
          this.backoff = Math.min(60000, this.backoff ? this.backoff * 2 : 2000);
          this.scheduleFlush(this.backoff);
          break;
        }
      }
    } finally {
      this.flushing = false; this.status.syncing = false; this.emit();
    }
  }
}
