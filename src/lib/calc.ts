/** Safe calculator: a small recursive-descent parser (no eval). "a + b%" means a + a×b/100; "a × b%" means a × b/100. */
export function calcEval(src: string): number {
  const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '').trim();
  let i = 0;
  if (!s) throw new Error('empty');
  const ws = () => { while (s[i] === ' ') i++; };
  const number = () => {
    ws();
    const st = i;
    while (/[0-9.]/.test(s[i] || '')) i++;
    if (st === i) throw new Error('number expected');
    const v = Number(s.slice(st, i));
    if (isNaN(v)) throw new Error('bad number');
    return v;
  };
  type F = { v: number; p: boolean };
  const factor = (): F => {
    ws();
    if (s[i] === '-') { i++; const f = factor(); return { v: -f.v, p: f.p }; }
    if (s[i] === '+') { i++; return factor(); }
    let v: number;
    if (s[i] === '(') { i++; v = expr(); ws(); if (s[i] !== ')') throw new Error(') expected'); i++; } else v = number();
    ws();
    let p = false;
    if (s[i] === '%') { i++; p = true; }
    return { v, p };
  };
  const term = (): F => {
    const a = factor();
    ws();
    if (s[i] !== '*' && s[i] !== '/') return a;
    let v = a.p ? a.v / 100 : a.v;
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++], b = factor(), bv = b.p ? b.v / 100 : b.v;
      if (op === '/' && bv === 0) throw new Error('div0');
      v = op === '*' ? v * bv : v / bv;
      ws();
    }
    return { v, p: false };
  };
  function expr(): number {
    const a = term();
    let v = a.p ? a.v / 100 : a.v;
    ws();
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++], b = term(), bv = b.p ? v * b.v / 100 : b.v;
      v = op === '+' ? v + bv : v - bv;
      ws();
    }
    return v;
  }
  const r = expr();
  ws();
  if (i < s.length) throw new Error('unexpected ' + s[i]);
  if (!isFinite(r)) throw new Error('not finite');
  return Math.round(r * 1e8) / 1e8;
}
export const tryEval = (e: string): number | 'div0' | null => {
  try { return calcEval(e); } catch (x) { return (x as Error).message === 'div0' ? 'div0' : null; }
};
export const fmtN = (n: number) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 8 });

export type AdvTab = 'emi' | 'pct' | 'disc' | 'split' | 'sav' | 'bud';
export type AdvState = Record<AdvTab, Record<string, number>>;
export const ADV_DEFAULTS: AdvState = {
  emi: { p: 500000, r: 9.5, n: 36 }, pct: { a: 15, b: 2400, c: 300, d: 1200, e: 1000, f: 1250 }, disc: { p: 2999, d: 20, x: 0 },
  split: { t: 2400, n: 4, tip: 0 }, sav: { m: 5000, r: 7, y: 5 }, bud: { inc: 35000, fix: 11000, sv: 20 }
};
export const ADV: Record<AdvTab, [string, [string, string][]]> = {
  emi: ['EMI', [['p', 'Loan amount'], ['r', 'Interest rate (% a year)'], ['n', 'Months']]],
  pct: ['Percentage', [['a', 'Percent'], ['b', 'Of amount'], ['c', 'Value'], ['d', 'Is what % of'], ['e', 'From'], ['f', 'To']]],
  disc: ['Discount', [['p', 'Price'], ['d', 'Discount %'], ['x', 'Extra flat off']]],
  split: ['Split bill', [['t', 'Bill total'], ['n', 'People'], ['tip', 'Tip %']]],
  sav: ['Savings', [['m', 'Monthly deposit'], ['r', 'Return (% a year)'], ['y', 'Years']]],
  bud: ['Budget', [['inc', 'Monthly income'], ['fix', 'Fixed costs'], ['sv', 'Save % of income']]]
};
export interface AdvResult { main: number; label: string; lines: [string, number, string?][] }
export function advCalc(tab: AdvTab, A: AdvState): AdvResult {
  if (tab === 'emi') {
    const P = +A.emi.p, r = +A.emi.r / 1200, n = Math.max(1, Math.round(+A.emi.n));
    const e = r ? P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : P / n;
    return { main: e, label: 'Monthly EMI', lines: [['Total interest', e * n - P], ['Total payment', e * n]] };
  }
  if (tab === 'pct') {
    const x = A.pct;
    return { main: x.a * x.b / 100, label: `${fmtN(x.a)}% of ${fmtN(x.b)}`, lines: [[`${fmtN(x.c)} is what % of ${fmtN(x.d)}`, x.d ? x.c / x.d * 100 : 0, '%'], [`Change from ${fmtN(x.e)} to ${fmtN(x.f)}`, x.e ? (x.f - x.e) / x.e * 100 : 0, '%']] };
  }
  if (tab === 'disc') { const x = A.disc, f = Math.max(0, x.p * (1 - x.d / 100) - x.x); return { main: f, label: 'Price after discount', lines: [['You save', x.p - f]] }; }
  if (tab === 'split') { const x = A.split, tot = x.t * (1 + x.tip / 100), n = Math.max(1, Math.round(+x.n)); return { main: tot / n, label: 'Each person pays', lines: [['Total with tip', tot]] }; }
  if (tab === 'sav') {
    const x = A.sav, i = x.r / 1200, N = Math.round(x.y * 12), fv = i ? x.m * (Math.pow(1 + i, N) - 1) / i : x.m * N;
    return { main: fv, label: `Value after ${fmtN(x.y)} years`, lines: [['You put in', x.m * N], ['Interest earned', fv - x.m * N]] };
  }
  const x = A.bud, sp = x.inc - x.fix - x.inc * x.sv / 100;
  return { main: sp, label: 'Monthly spending budget', lines: [['Savings', x.inc * x.sv / 100], ['Per week', sp * 7 / 30.4], ['Per day', sp / 30.4]] };
}
/** Applies one calculator key to an expression, with the same guards as the original keypad. */
export function pressKey(e: string, k: string): string {
  const ops = '+−×÷';
  if (k === 'C') return '';
  if (k === '⌫') return e.slice(0, -1);
  if (ops.includes(k)) { if (!e && k !== '−') return e; if (ops.includes(e.slice(-1))) e = e.slice(0, -1); return e + k; }
  if (k === '%') { if (!e || ops.includes(e.slice(-1)) || e.endsWith('%')) return e; return e + '%'; }
  if (k === '.') { const seg = e.split(/[+−×÷()]/).pop() || ''; if (seg.includes('.')) return e; return e + (seg === '' || seg.endsWith('%') ? '0.' : '.'); }
  if (k === '(' || k === ')') return e + k;
  if (e.endsWith('%') || e.length > 60) return e;
  return e + k;
}
