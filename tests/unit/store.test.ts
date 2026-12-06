/** Offline-first store: changes survive failures, reloads and are sent exactly once, in order. */
import { describe, expect, it } from 'vitest';
import { DEF } from '../../src/lib/constants';
import { RemoteError, Store, ValidationError, type Op, type Remote } from '../../src/store/store';
import type { Data, Tx } from '../../src/lib/types';

class Mem implements Storage { m = new Map<string, string>(); get length() { return this.m.size; } clear() { this.m.clear(); } getItem(k: string) { return this.m.get(k) ?? null; } key(i: number) { return [...this.m.keys()][i] ?? null; } removeItem(k: string) { this.m.delete(k); } setItem(k: string, v: string) { this.m.set(k, v); } }
class FakeRemote implements Remote {
  server: Data = { set: { ...DEF, onboarded: true, opening: 1000 }, tx: {}, goals: {}, notes: {}, rec: {} };
  down = false; reject = false; pushes: Op[][] = [];
  async load() { if (this.down) throw new RemoteError('offline', false); return JSON.parse(JSON.stringify(this.server)); }
  async push(ops: Op[]) { if (this.down) throw new RemoteError('offline', false); if (this.reject && ops.some((o) => o.k === 'put' && (o.v as Tx).amount === 13)) throw new RemoteError('check violation', true);
    this.pushes.push(ops); for (const o of ops) { if (o.k === 'set') this.server.set = o.v; else if (o.k === 'put') (this.server[o.c] as Record<string, unknown>)[o.v.id] = o.v; else delete (this.server[o.c] as Record<string, unknown>)[o.id]; } }
}
const t = (id: string, amount = 100): Tx => ({ id, type: 'expense', title: 'Zomato', amount, category: 'Zomato', date: '2026-12-06', status: 'paid' });
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));

describe('Store', () => {
  it('loads the server copy and sends changes', async () => {
    const r = new FakeRemote(), s = new Store('u', r, new Mem()); await s.init();
    expect(s.data.set.opening).toBe(1000);
    s.put('tx', t('a')); await wait();
    expect(r.server.tx.a.amount).toBe(100); expect(s.status.pending).toBe(0);
  });
  it('keeps changes made offline and sends them after a reload', async () => {
    const r = new FakeRemote(), mem = new Mem(), s = new Store('u', r, mem); await s.init();
    r.down = true; s.put('tx', t('b', 250)); await wait();
    expect(s.status.pending).toBe(1); expect(r.server.tx.b).toBeUndefined();
    s.dispose();
    // tab closed; next visit, back online
    r.down = false; const s2 = new Store('u', r, mem); await s2.init(); await wait();
    expect(r.server.tx.b.amount).toBe(250); expect(s2.status.pending).toBe(0); expect(s2.data.tx.b).toBeTruthy();
  });
  it('shows cached data immediately when the server is unreachable', async () => {
    const r = new FakeRemote(), mem = new Mem(), s = new Store('u', r, mem); await s.init(); s.put('tx', t('c')); await wait(); s.dispose();
    r.down = true; const s2 = new Store('u', r, mem); await s2.init();
    expect(s2.status.loaded).toBe(true); expect(s2.data.tx.c).toBeTruthy(); expect(s2.status.offline).toBe(true);
  });
  it('sends each change exactly once, in order, batching same-table puts', async () => {
    const r = new FakeRemote(), s = new Store('u', r, new Mem()); await s.init();
    r.down = true; s.put('tx', t('1')); s.put('tx', t('2')); s.del('tx', '1'); s.saveSet({ dailyBudget: 500 }); await wait();
    r.down = false; await s.flush();
    expect(r.pushes.map((b) => b.map((o) => o.k))).toEqual([['put', 'put'], ['del'], ['set']]);
    expect(Object.keys(r.server.tx)).toEqual(['2']); expect(r.server.set.dailyBudget).toBe(500);
  });
  it('drops only a change the server rejects and keeps the rest', async () => {
    const r = new FakeRemote(), msgs: string[] = [], s = new Store('u', r, new Mem(), (m) => msgs.push(m)); await s.init();
    r.reject = true; s.bulk([{ k: 'put', c: 'tx', v: t('ok1') }, { k: 'put', c: 'tx', v: t('bad', 13) }, { k: 'put', c: 'tx', v: t('ok2') }]); await wait(200);
    expect(Object.keys(r.server.tx).sort()).toEqual(['ok1', 'ok2']); expect(msgs.join()).toMatch(/rejected/); expect(s.status.pending).toBe(0);
  });
  it('validates before saving', async () => {
    const s = new Store('l', null, new Mem()); await s.init();
    expect(() => s.put('tx', t('x', -5))).toThrow(ValidationError);
    expect(() => s.put('tx', { ...t('y'), date: '2026-02-31' })).toThrow(/valid date/);
  });
  it('local mode persists across reloads', async () => {
    const mem = new Mem(), s = new Store('l', null, mem); await s.init(); s.put('tx', t('z')); s.saveSet({ opening: 5 });
    const s2 = new Store('l', null, mem); await s2.init(); expect(s2.data.tx.z).toBeTruthy(); expect(s2.data.set.opening).toBe(5);
  });
});
