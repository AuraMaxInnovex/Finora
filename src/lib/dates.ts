/** Local-calendar date helpers. All dates are YYYY-MM-DD strings in the user's time zone (never toISOString). */
export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const pd = (s: string) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addD = (s: string, n: number) => {
  const d = pd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const today = () => ymd(new Date());
export const ym = (s: string) => String(s).slice(0, 7);
/** Days in month for a YYYY-MM key */
export const dim = (k: string) => {
  const [y, m] = k.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
export const addM = (k: string, n: number) => {
  const [y, m] = k.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
/** Monday of the week containing s */
export const monday = (s: string) => {
  const d = pd(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
};
export const dDiff = (a: string, b: string) => Math.round((pd(b).getTime() - pd(a).getTime()) / 864e5);
export const isDate = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = pd(s);
  return !isNaN(d.getTime()) && ymd(d) === s;
};
export const fd = (s: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => pd(s).toLocaleDateString('en-IN', o);
export const fdl = (s: string) => fd(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const mlabel = (k: string, o: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' }) => pd(k + '-01').toLocaleDateString('en-IN', o);
export const nowLocal = () => {
  const d = new Date();
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const rel = (d: string, t = today()) => {
  const n = dDiff(t, d);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 1 ? `In ${n} days` : `${-n} days ago`;
};
export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
