/**
 * FINORA money engine – pure functions over one immutable snapshot of the data.
 * Ported unchanged from the original artifact. Nothing here touches React, storage or the DOM,
 * so every rule is unit-tested in tests/unit/engine.test.ts.
 *
 * Rules
 *  - Available balance = opening balance + income received − expenses paid,
 *    counting only entries dated on/after the opening date (earlier ones are already inside the opening balance).
 *  - Planned/pending expenses and expected income never change the balance.
 *  - Recurring rules generate "virtual" occurrences; paying one creates a real entry with recId+occ,
 *    which hides the virtual one, so nothing is counted twice.
 *  - Daily rollover: available = daily budget + previous carry; net = available − actual day-to-day spending;
 *    next day's carry = net. Fixed-cost categories are excluded from the daily allowance.
 */
import { CARD_BILL, CIG_CAT, DEF_CATS, FOOD_CATS, INC_SRC, METHODS, TRAVEL_CATS } from './constants';
import { addD, addM, dDiff, dim, isDate, monday, pad, r2, sum, today as todayFn, ym } from './dates';
import type { Cat, Data, Goal, Rec, Tx } from './types';

/** Card-bill handling for the snapshot being worked on (set by each Engine). */
let cardBillCounts = false;
/** Status only: the entry is marked paid (whether or not it counts as spending). */
export const statusPaid = (t: Pick<Tx, 'type' | 'status'>) => t.type === 'expense' && (t.status === 'paid' || t.status === 'completed');
/** A paid expense that counts as spending and comes off the balance. A paid credit card bill does not, by default:
 *  its purchases were already logged one by one, so counting the bill too would take the same money twice. */
export const isPaid = (t: Pick<Tx, 'type' | 'status' | 'category'>) => statusPaid(t) && (cardBillCounts || t.category !== CARD_BILL);
export const isRcv = (t: Pick<Tx, 'type' | 'status'>) => t.type === 'income' && t.status === 'received';
export const isPlannedExp = (t: Pick<Tx, 'type' | 'status'>) => t.type === 'expense' && !statusPaid(t);
export const isDone = (t: Pick<Tx, 'type' | 'status'>) => statusPaid(t) || isRcv(t) || (t.type === 'activity' && t.status === 'completed');
export const isUncountedCardBill = (t: Pick<Tx, 'type' | 'status' | 'category'>) => statusPaid(t) && !isPaid(t);
export const effDate = (t: Tx) => (t.type === 'income' && isRcv(t) ? t.recvDate || t.date : t.date);

export interface DayRoll { b: number; carry: number; avail: number; spent: number; net: number; res: number }
export interface LedgerRow { t: Tx; prev: number; amt: number; bal: number }
export interface Alert { key: string; lvl: 1 | 2; text: string }

export function occDates(r: Rec, from: string, to: string): string[] {
  const out: string[] = [];
  if (!r || r.active === false || !isDate(r.start)) return out;
  const end = r.end && isDate(r.end) && r.end < to ? r.end : to;
  if (end < from || r.start > end) return out;
  if (r.freq === 'monthly') {
    const day = +r.start.slice(8);
    let k = ym(r.start > from ? r.start : from);
    const kE = ym(end);
    while (k <= kE) {
      const d = `${k}-${pad(Math.min(day, dim(k)))}`;
      if (d >= r.start && d >= from && d <= end) out.push(d);
      k = addM(k, 1);
    }
  } else {
    const st = r.freq === 'daily' ? 1 : r.freq === 'weekly' ? 7 : Math.max(1, Math.floor(Number(r.every) || 1));
    let d = r.start;
    if (from > d) d = addD(r.start, Math.ceil(dDiff(r.start, from) / st) * st);
    let guard = 0;
    while (d <= end && guard++ < 2000) { out.push(d); d = addD(d, st); }
  }
  const sk = r.skips || [];
  return out.filter((d) => !sk.includes(d));
}

export function budgetLevel(spent: number, budget: number): 0 | 1 | 2 {
  if (!(budget > 0)) return 0;
  const p = spent / budget;
  return p > 1 ? 2 : p >= 0.75 ? 1 : 0;
}

export class Engine {
  private mc = new Map<string, unknown>();
  constructor(public readonly d: Data, public readonly today: string = todayFn(), private readonly fmt: (n: number) => string = (n) => String(Math.round(n))) { cardBillCounts = !!d.set.cardBillCounts; }
  private mz<T>(k: string, f: () => T): T {
    if (this.mc.has(k)) return this.mc.get(k) as T;
    const v = f();
    this.mc.set(k, v);
    return v;
  }
  get set() { return this.d.set; }
  /** Default categories + one per quick-spend shortcut + Cigarettes/preset categories + the user's own. */
  cats(): Cat[] {
    return this.mz('cats', () => {
      const out: Cat[] = [], seen = new Set<string>();
      const add = (c: Cat) => { if (c && c.n && !seen.has(c.n)) { seen.add(c.n); out.push(c); } };
      DEF_CATS.forEach(add);
      (this.d.set.quickSpends || []).forEach((q) => add({ n: q.name, i: q.icon, c: q.color }));
      if ((this.d.set.presets || []).some((p) => p.category === CIG_CAT.n) || this.txs().some((t) => t.category === CIG_CAT.n)) add(CIG_CAT);
      (this.d.set.presets || []).forEach((p) => add({ n: p.category, i: 'tag', c: '#64748b' }));
      (this.d.set.customCats || []).forEach(add);
      return out;
    });
  }
  /** Monthly report: each quick spend, Cigarettes, Rent, then everything else. */
  breakdown(k: string): { n: string; v: number; c: string; i: string }[] {
    const paid = this.monthTx(k).filter(isPaid);
    const named = (this.d.set.quickSpends || []).map((q) => ({ n: q.name, c: q.color, i: q.icon }));
    named.push({ n: CIG_CAT.n, c: CIG_CAT.c, i: CIG_CAT.i }, { n: 'Rent', c: '#8b5cf6', i: 'home' });
    const names = new Set(named.map((x) => x.n));
    const rows = named.map((x) => ({ ...x, v: sum(paid.filter((t) => t.category === x.n), (t) => t.amount) }));
    rows.push({ n: 'Other expenses', c: '#94a3b8', i: 'shapes', v: sum(paid.filter((t) => !names.has(t.category)), (t) => t.amount) });
    return rows;
  }
  /** The rent card: this month's occurrence of the rent rule and whether it is paid. */
  rentStatus(): null | { rule: Rec; due: string; paid: Tx | null } {
    const r = this.d.rec[this.d.set.rentId];
    if (!r) return null;
    const k = ym(this.today), a = k + '-01', b = k + '-' + pad(dim(k));
    const paid = this.txs().find((t) => t.recId === r.id && t.occ && ym(t.occ) === k) || null;
    const due = paid?.occ || occDates({ ...r, skips: [] }, a, b)[0] || `${k}-${pad(Math.min(+String(r.start).slice(8) || 1, dim(k)))}`;
    return { rule: r, due, paid };
  }
  methods(): string[] { return METHODS.concat(this.d.set.customMethods || []); }
  catInfo(name: string, type?: string): Cat {
    const L = type === 'income' ? INC_SRC : this.cats();
    return L.find((c) => c.n === name) || (type === 'income' ? INC_SRC[4] : { n: name || 'Other', i: 'shapes', c: '#94a3b8' });
  }
  isFixed = (c: string) => (this.d.set.fixedCats || []).includes(c);
  counted = (t: Tx) => (isPaid(t) || isRcv(t)) && effDate(t) >= (this.d.set.openDate || '0000');
  txs(): Tx[] { return this.mz('txs', () => Object.values(this.d.tx).filter((t) => t && t.id && isDate(t.date))); }
  byDate(): Record<string, Tx[]> {
    return this.mz('bd', () => { const m: Record<string, Tx[]> = {}; for (const t of this.txs()) (m[t.date] = m[t.date] || []).push(t); return m; });
  }
  notesBy() {
    return this.mz('nb', () => { const m: Record<string, Data['notes'][string][]> = {}; for (const n of Object.values(this.d.notes)) if (n && isDate(n.date)) (m[n.date] = m[n.date] || []).push(n); return m; });
  }
  /** Single source of truth for the available balance. */
  ledger(): LedgerRow[] {
    return this.mz('ledger', () => {
      const L = this.txs().filter(this.counted).sort((a, b) =>
        effDate(a).localeCompare(effDate(b)) || (a.time || '99').localeCompare(b.time || '99') || (a.createdAt || 0) - (b.createdAt || 0));
      let bal = r2(this.d.set.opening);
      return L.map((t) => { const prev = bal, amt = t.type === 'income' ? +t.amount : -t.amount; bal = r2(bal + amt); return { t, prev, amt, bal }; });
    });
  }
  balance(): number { const L = this.ledger(); return L.length ? L[L.length - 1].bal : r2(this.d.set.opening); }
  matSet(): Set<string> { return this.mz('mat', () => new Set(this.txs().filter((t) => t.recId).map((t) => t.recId + '|' + t.occ))); }
  virtuals(from: string, to: string): Tx[] {
    return this.mz('v' + from + to, () => {
      const M = this.matSet(), out: Tx[] = [];
      for (const r of Object.values(this.d.rec)) for (const d of occDates(r, from, to)) if (!M.has(r.id + '|' + d))
        out.push({ id: 'v~' + r.id + '~' + d, virtual: true, recId: r.id, occ: d, date: d, type: r.type, title: r.title, amount: +r.amount, category: r.category,
          method: r.method || '', status: r.type === 'income' ? 'expected' : 'planned', demo: r.demo, notes: r.notes || '' });
      return out;
    });
  }
  entriesOn(d: string): Tx[] { return (this.byDate()[d] || []).concat(this.virtuals(d, d)); }
  inRange(a: string, b: string): Tx[] { const m = this.byDate(), o: Tx[] = []; for (let d = a; d <= b; d = addD(d, 1)) if (m[d]) o.push(...m[d]); return o; }
  findTx(id: string): Tx | undefined {
    if (String(id).startsWith('v~')) { const [, rid, d] = id.split('~'); return this.virtuals(d, d).find((v) => v.recId === rid); }
    return this.d.tx[id];
  }

  /* ---------- daily allowance & rollover ---------- */
  fixedMonth(k: string): number {
    return this.mz('fx' + k, () => {
      const a = k + '-01', b = k + '-' + pad(dim(k));
      return sum(this.inRange(a, b).filter((t) => t.type === 'expense' && this.isFixed(t.category)), (t) => t.amount)
        + sum(this.virtuals(a, b).filter((t) => t.type === 'expense' && this.isFixed(t.category)), (t) => t.amount);
    });
  }
  autoDaily(k: string): number { return this.mz('ad' + k, () => Math.max(0, Math.floor(((+this.d.set.monthlyBudget || 0) - this.fixedMonth(k)) / dim(k)))); }
  dayBudget(d: string): number {
    const o = (this.d.set.dayBudgets || {})[d];
    if (o !== undefined && o !== null && (o as unknown) !== '') return +o;
    return this.d.set.budgetMode === 'auto' ? this.autoDaily(ym(d)) : (+this.d.set.dailyBudget || 0);
  }
  daySpend(d: string) { return sum((this.byDate()[d] || []).filter((t) => isPaid(t) && !this.isFixed(t.category)), (t) => t.amount); }
  dayFixed(d: string) { return sum((this.byDate()[d] || []).filter((t) => isPaid(t) && this.isFixed(t.category)), (t) => t.amount); }
  dayPlanned(d: string) { return sum(this.entriesOn(d).filter((t) => isPlannedExp(t) || (t.type === 'activity' && t.status !== 'completed')), (t) => t.amount); }
  /** Available = budget + previous carry; Net = available − actual; next carry = net. */
  roll(upto: string): Record<string, DayRoll> {
    return this.mz('roll' + upto, () => {
      const st = this.d.set.rollStart, R: Record<string, DayRoll> = {};
      if (!isDate(st) || upto < st) return R;
      let carry = 0;
      for (let d = st; d <= upto; d = addD(d, 1)) {
        if (this.d.set.monthReset && d.endsWith('-01') && d !== st) carry = 0;
        const b = this.dayBudget(d), spent = this.daySpend(d), avail = r2(b + carry), net = r2(avail - spent);
        R[d] = { b, carry, avail, spent, net, res: r2(b - spent) };
        carry = net;
      }
      return R;
    });
  }
  rollDay(d: string): DayRoll | null { return this.roll(d)[d] || null; }

  /* ---------- aggregates ---------- */
  monthTx(k: string) { return this.inRange(k + '-01', k + '-' + pad(dim(k))); }
  monthSpent(k: string, cat?: string) { return sum(this.monthTx(k).filter((t) => isPaid(t) && (!cat || t.category === cat)), (t) => t.amount); }
  monthIncome(k: string) { return sum(this.txs().filter((t) => isRcv(t) && ym(effDate(t)) === k), (t) => t.amount); }
  spentBetween(a: string, b: string, cat?: string) { return sum(this.inRange(a, b).filter((t) => isPaid(t) && (!cat || t.category === cat)), (t) => t.amount); }
  upcoming(days = 30, from = this.today): Tx[] {
    const to = addD(from, days);
    return this.inRange(from, to).filter((t) => isPlannedExp(t)).concat(this.virtuals(from, to).filter((t) => t.type === 'expense')).sort((a, b) => a.date.localeCompare(b.date));
  }
  overdue(): Tx[] {
    const t = this.today, from = addD(t, -90), y = addD(t, -1);
    return this.inRange(from, y).filter(isPlannedExp).concat(this.virtuals(from, y).filter((v) => v.type === 'expense')).sort((a, b) => a.date.localeCompare(b.date));
  }
  alerts(): Alert[] {
    return this.mz('alerts', () => {
      const t = this.today, k = ym(t), A: Alert[] = [], money = this.fmt;
      const ms = this.monthSpent(k), mb = +this.d.set.monthlyBudget, ml = budgetLevel(ms, mb);
      if (ml) A.push({ key: 'm', lvl: ml, text: ml === 2 ? `Monthly budget exceeded by ${money(ms - mb)}` : `You've used ${Math.round(ms / mb * 100)}% of this month's budget` });
      const wk = monday(t), ws = this.spentBetween(wk, addD(wk, 6)), wb = +this.d.set.weeklyBudget, wl = budgetLevel(ws, wb);
      if (wl) A.push({ key: 'w', lvl: wl, text: wl === 2 ? `Weekly budget exceeded by ${money(ws - wb)}` : `${Math.round(ws / wb * 100)}% of this week's budget used` });
      for (const [c, b] of Object.entries(this.d.set.catBudgets || {})) {
        const s = this.monthSpent(k, c), l = budgetLevel(s, +b);
        if (l) A.push({ key: 'c' + c, lvl: l, text: l === 2 ? `${c} is over budget by ${money(s - b)}` : `${c}: ${Math.round(s / b * 100)}% of budget used` });
      }
      const rd = this.rollDay(t);
      if (rd && rd.net < 0) A.push({ key: 'd', lvl: 2, text: `Today's spending is ${money(-rd.net)} over your available allowance` });
      else if (rd && rd.avail > 0 && rd.spent / rd.avail >= 0.75) A.push({ key: 'd', lvl: 1, text: `${Math.round(rd.spent / rd.avail * 100)}% of today's allowance spent` });
      return A;
    });
  }
  /**
   * Salary card: the current pay cycle runs from the latest payday on or before today to the day before the next payday.
   * "Left from salary" = salary − everything actually spent since that payday.
   */
  salaryStatus(): null | { rule: Rec; payday: string | null; next: string | null; received: Tx | null; spent: number; left: number; daysLeft: number; perDay: number } {
    const r = this.d.rec[this.d.set.salaryId];
    if (!r) return null;
    const t = this.today, raw = { ...r, skips: [] as string[] };
    const past = occDates(raw, addD(t, -62), t), payday = past.length ? past[past.length - 1] : null;
    const next = occDates(raw, addD(t, 1), addD(t, 400))[0] || null;
    const received = payday ? this.txs().find((x) => x.recId === r.id && x.occ && x.occ >= payday) || null : null;
    const from = received ? (received.recvDate || received.date) < payday! ? received.recvDate || received.date : payday! : payday;
    const spent = from ? this.spentBetween(from, t) : 0;
    const amount = received ? +received.amount : +r.amount;
    const daysLeft = next ? Math.max(1, dDiff(t, next)) : 30;
    const left = r2(amount - spent);
    return { rule: r, payday, next, received, spent, left, daysLeft, perDay: Math.max(0, left) / daysLeft };
  }
  /** All actual (paid) spending on a day, every category included. */
  daySpentAll(d: string) { return sum((this.byDate()[d] || []).filter(isPaid), (t) => t.amount); }
  /** First day FINORA has data for: no-spend days are only counted from here. */
  trackStart(): string {
    return this.mz('ts', () => { const ds = this.txs().map((t) => t.date).sort(); const o = this.d.set.openDate; return [ds[0], o].filter(Boolean).sort()[0] || this.today; });
  }
  /** No-Spend Challenge: a day counts only if it has no actual expense recorded. */
  noSpend(k: string) {
    return this.mz('ns' + k, () => {
      const st = this.trackStart(), t = this.today, first = k + '-01', last = k + '-' + pad(dim(k));
      const days: { d: string; free: boolean | null }[] = [];
      for (let d = first; d <= last; d = addD(d, 1)) days.push({ d, free: d > t || d < st ? null : this.daySpentAll(d) === 0 });
      let cur = 0; for (let d = t; d >= st; d = addD(d, -1)) { if (this.daySpentAll(d) === 0) cur++; else break; }
      let best = 0, run = 0; for (let d = st; d <= t; d = addD(d, 1)) { if (this.daySpentAll(d) === 0) { run++; best = Math.max(best, run); } else run = 0; }
      return { days, count: days.filter((x) => x.free).length, current: cur, longest: best, target: +this.d.set.noSpendTarget || 0 };
    });
  }
  /** Facts for "My Spending Insights" and the monthly report, all from recorded entries. */
  monthStats(k: string) {
    return this.mz('ms' + k, () => {
      const t = this.today, first = k + '-01', lastDay = k + '-' + pad(dim(k)), end = lastDay < t ? lastDay : t;
      const paid = this.monthTx(k).filter(isPaid), spent = sum(paid, (x) => x.amount), income = this.monthIncome(k);
      const elapsed = end >= first ? dDiff(first, end) + 1 : 0;
      const perDay: { d: string; v: number }[] = [];
      for (let d = first; d <= end; d = addD(d, 1)) perDay.push({ d, v: this.daySpentAll(d) });
      const withSpend = perDay.filter((x) => x.v > 0);
      const hi = withSpend.reduce<{ d: string; v: number } | null>((a, x) => (!a || x.v > a.v ? x : a), null);
      const lo = withSpend.reduce<{ d: string; v: number } | null>((a, x) => (!a || x.v < a.v ? x : a), null);
      const catSum = (names: string[]) => sum(paid.filter((x) => names.includes(x.category)), (x) => x.amount);
      const cats: Record<string, number> = {};
      for (const x of paid) cats[x.category] = (cats[x.category] || 0) + +x.amount;
      const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
      const pk = addM(k, -1), prevSpent = this.monthSpent(pk);
      const prevSame = this.spentBetween(pk + '-01', pk + '-' + pad(Math.min(elapsed || 1, dim(pk))));
      const R = this.roll(end), dayResults = sum(perDay.filter((x) => R[x.d]), (x) => R[x.d].res);
      return {
        k, spent, income, net: income - spent, elapsed, avg: elapsed ? spent / elapsed : 0, hi, lo, top: top ? { n: top[0], v: top[1] } : null, cats,
        food: catSum(FOOD_CATS), travel: catSum(TRAVEL_CATS), weed: catSum(['Weed']), alcohol: catSum(['Alcohol']), cigarettes: catSum([CIG_CAT.n]),
        rentRecurring: sum(paid.filter((x) => x.recId || x.category === 'Rent'), (x) => x.amount),
        prevSpent, prevSame, change: prevSame ? (spent - prevSame) / prevSame : null, allowanceResult: dayResults, noSpendDays: this.noSpend(k).count
      };
    });
  }
  goalsList(): Goal[] { return Object.values(this.d.goals).filter((g) => g && g.id).sort((a, b) => (a.created || 0) - (b.created || 0)); }
}
