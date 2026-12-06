import { DEF } from './constants';
import { uid } from './dates';
import type { Col, Data } from './types';

/** CSV with formula-injection protection (cells starting with = + - @ that are not numbers get a leading '). */
export const csvCell = (c: unknown) => {
  let s = String(c ?? '');
  if (/^[=+\-@]/.test(s) && isNaN(+s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const csvOf = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\n');

/** Saves a file: through the Claude downloads capability inside an artifact, otherwise a normal browser download. */
export async function downloadText(name: string, text: string, mime: string): Promise<boolean> {
  const c = (globalThis as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
  if (c?.use) {
    const dl = (await c.use('downloads').catch(() => null)) as { save(r: { filename: string; data: string }): Promise<unknown> } | null;
    if (dl) { try { await dl.save({ filename: name, data: text }); return true; } catch (e) { if ((e as { code?: string })?.code === 'declined') return false; } }
  }
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export const COLS: Col[] = ['tx', 'goals', 'notes', 'rec'];
/** Same format as the original artifact's "Download backup", so artifact backups restore here. */
export const backupText = (d: Data) =>
  JSON.stringify({ app: 'FINORA', version: 1, exported: new Date().toISOString(), set: d.set, tx: d.tx, rec: d.rec, goals: d.goals, notes: d.notes }, null, 1);

export interface Backup { app: 'FINORA'; version: number; exported?: string; set: Data['set']; tx: Data['tx']; rec?: Data['rec']; goals?: Data['goals']; notes?: Data['notes'] }
const ID_RE = /[^A-Za-z0-9_\-.~:@+]/g;
/** Validates and normalises a parsed backup file. Throws a readable Error if it is not a FINORA backup. */
export function parseBackup(o: unknown): Data {
  const b = o as Backup;
  if (!b || typeof b !== 'object' || b.app !== 'FINORA' || typeof b.set !== 'object' || typeof b.tx !== 'object') throw new Error('That file is not a FINORA backup.');
  const out: Data = { set: { ...DEF, ...b.set, onboarded: true }, tx: {}, goals: {}, notes: {}, rec: {} };
  for (const c of COLS) {
    const src = (b as unknown as Record<string, Record<string, unknown>>)[c] || {};
    for (const [k, v] of Object.entries(src)) {
      if (!v || typeof v !== 'object') continue;
      const id = String((v as { id?: string }).id || k).replace(ID_RE, '').slice(0, 64) || uid();
      (out[c] as Record<string, unknown>)[id] = { ...(v as object), id };
    }
  }
  return out;
}
