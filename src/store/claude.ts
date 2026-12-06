/**
 * Storage when FINORA runs as a Claude artifact: the artifact's own database (the `db` capability).
 * Same document paths as the original artifact, so data saved by the earlier version loads unchanged:
 *   data/users/<id>/finora                (settings)
 *   data/users/<id>/finora/{tx,goals,notes,rec}/<docId>
 * data/users/<id>/ is private to each signed-in viewer, even from the artifact's owner.
 */
import { DEF } from '../lib/constants';
import { COLS } from '../lib/files';
import type { Data, Settings } from '../lib/types';
import { RemoteError, type Op, type Remote } from './store';

/* Minimal shape of the capability we use. */
interface Snap { exists: boolean; id: string; data(): Record<string, unknown> | undefined }
interface DocRef { get(): Promise<Snap>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void>; collection(p: string): ColRef }
interface ColRef { doc(id: string): DocRef; get(): Promise<{ docs: Snap[] }> }
export interface ClaudeDb { doc(p: string): DocRef }
interface ClaudeGlobal { use(n: string): Promise<unknown> }

export const inClaude = () => typeof window !== 'undefined' && !!(window as unknown as { claude?: ClaudeGlobal }).claude?.use;
/** Resolves the db and the viewer id, or null when this view has no database (signed out, preview, …). */
export async function connectClaude(): Promise<{ db: ClaudeDb; id: string } | null> {
  try {
    const c = (window as unknown as { claude: ClaudeGlobal }).claude;
    const [db, user] = await Promise.all([c.use('db') as Promise<ClaudeDb | null>, c.use('user') as Promise<{ id(): Promise<string | null> } | null>]);
    const id = user ? await user.id() : null;
    return db && id ? { db, id } : null;
  } catch { return null; }
}
const clean = (o: unknown) => JSON.parse(JSON.stringify(o)) as Record<string, unknown>;
function toRemote(e: unknown): RemoteError {
  const code = (e as { code?: string })?.code || '';
  if (code === 'invalid_argument' || code === 'transform_error') return new RemoteError('this view cannot save changes', true);
  if (code === 'quota_exceeded') return new RemoteError('storage is full – delete old entries or download a backup', true);
  return new RemoteError((e as { message?: string })?.message || code || 'unavailable', false);
}
export class ClaudeRemote implements Remote {
  private base: DocRef;
  constructor(db: ClaudeDb, id: string) { this.base = db.doc(`data/users/${id}/finora`); }
  async load(): Promise<Data | null> {
    try {
      const [s, ...cols] = await Promise.all([this.base.get(), ...COLS.map((c) => this.base.collection(c).get())]);
      if (!s.exists && cols.every((q) => !q.docs.length)) return null;
      const d: Data = { set: { ...DEF, ...((s.exists ? s.data() : {}) as Partial<Settings>) }, tx: {}, goals: {}, notes: {}, rec: {} };
      COLS.forEach((c, i) => { for (const x of cols[i].docs) { const v = x.data(); if (v) (d[c] as Record<string, unknown>)[x.id] = { ...v, id: x.id }; } });
      return d;
    } catch (e) { throw toRemote(e); }
  }
  async push(ops: Op[]): Promise<void> {
    const run = async (op: Op) => {
      try {
        if (op.k === 'set') await this.base.set(clean(op.v));
        else if (op.k === 'put') await this.base.collection(op.c).doc(op.v.id).set(clean(op.v));
        else await this.base.collection(op.c).doc(op.id).delete();
      } catch (e) { throw toRemote(e); }
    };
    // different documents can be written in parallel; each document gets one write at a time
    const q = ops.slice();
    await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await run(q.shift()!); }));
  }
}
