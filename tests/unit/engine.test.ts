import { describe, expect, it } from 'vitest';
import { DEF } from '../../src/lib/constants';
import { Engine, occDates } from '../../src/lib/engine';
import type { Data, Rec, Tx } from '../../src/lib/types';

const T = '2026-12-06';
const tx = (o: Partial<Tx>): Tx => ({ id: Math.random().toString(36).slice(2), type: 'expense', title: 'x', amount: 100, category: 'Food', date: T, status: 'paid', ...o });
const data = (txs: Tx[] = [], set: Partial<Data['set']> = {}, rec: Rec[] = []): Data => ({
  set: { ...DEF, opening: 37000, openDate: T, rollStart: '2026-12-01', dailyBudget: 450, ...set },
  tx: Object.fromEntries(txs.map((t) => [t.id, t])), goals: {}, notes: {}, rec: Object.fromEntries(rec.map((r) => [r.id, r]))
});

describe('available balance', () => {
  it('matches the spec example: 37,000 − 400 − 100 − 500 = 36,000, then salary +30,000', () => {
    const e = new Engine(data([tx({ amount: 400 }), tx({ amount: 100 }), tx({ amount: 500 })]), T);
    expect(e.balance()).toBe(36000);
    const e2 = new Engine(data([tx({ amount: 400 }), tx({ amount: 100 }), tx({ amount: 500 }), tx({ type: 'income', category: 'Salary', amount: 30000, status: 'received' })]), T);
    expect(e2.balance()).toBe(66000);
  });
  it('ignores planned/pending expenses, expected income and activities', () => {
    const e = new Engine(data([tx({ status: 'planned' }), tx({ status: 'pending' }), tx({ type: 'income', status: 'expected', amount: 5000 }), tx({ type: 'activity', status: 'completed', amount: 800 })]), T);
    expect(e.balance()).toBe(37000);
  });
  it('entries dated before the opening date do not change it', () => {
    expect(new Engine(data([tx({ date: '2026-12-01', amount: 999 })]), T).balance()).toBe(37000);
  });
  it('received income counts on its received date', () => {
    const e = new Engine(data([tx({ type: 'income', status: 'received', date: '2026-11-30', recvDate: T, amount: 1000 })]), T);
    expect(e.balance()).toBe(38000);
  });
  it('keeps paise exact (no float drift)', () => {
    const e = new Engine(data([tx({ amount: 0.1 }), tx({ amount: 0.2 })], { opening: 1 }), T);
    expect(e.balance()).toBe(0.7);
  });
  it('ledger rows chain previous → updated balance', () => {
    const L = new Engine(data([tx({ amount: 400, time: '09:00' }), tx({ amount: 100, time: '13:00' }), tx({ type: 'income', status: 'received', amount: 30000, time: '18:00' })]), T).ledger();
    expect(L.map((x) => [x.prev, x.amt, x.bal])).toEqual([[37000, -400, 36600], [36600, -100, 36500], [36500, 30000, 66500]]);
  });
});

describe('daily rollover', () => {
  it('unspent allowance carries forward: +450 then 900 available', () => {
    const e = new Engine(data([], { rollStart: '2026-12-10' }), '2026-12-11');
    const R = e.roll('2026-12-11');
    expect(R['2026-12-10']).toMatchObject({ b: 450, carry: 0, avail: 450, spent: 0, net: 450 });
    expect(R['2026-12-11']).toMatchObject({ carry: 450, avail: 900 });
  });
  it('overspending reduces tomorrow: spend 600 of 450 → next day 300', () => {
    const e = new Engine(data([tx({ date: '2026-12-10', amount: 600 })], { rollStart: '2026-12-10', openDate: '2026-12-01' }), '2026-12-11');
    const R = e.roll('2026-12-11');
    expect(R['2026-12-10'].net).toBe(-150); expect(R['2026-12-11'].avail).toBe(300);
  });
  it('planned expenses never affect the allowance', () => {
    const e = new Engine(data([tx({ date: '2026-12-10', amount: 300, status: 'planned' })], { rollStart: '2026-12-10' }), '2026-12-10');
    expect(e.roll('2026-12-10')['2026-12-10'].net).toBe(450);
  });
  it('fixed-cost categories (rent) stay outside the daily allowance', () => {
    const e = new Engine(data([tx({ date: '2026-12-02', amount: 5500, category: 'Rent' })]), T);
    expect(e.roll('2026-12-02')['2026-12-02'].spent).toBe(0);
  });
  it('quick-spend categories (Zomato, Weed…) count in the allowance', () => {
    const e = new Engine(data([tx({ date: '2026-12-02', amount: 180, category: 'Zomato' }), tx({ date: '2026-12-02', amount: 300, category: 'Weed' })]), T);
    expect(e.roll('2026-12-02')['2026-12-02'].spent).toBe(480);
  });
  it('month reset vs continue', () => {
    const base = data([], { rollStart: '2026-11-29' });
    expect(new Engine(base, '2026-12-01').roll('2026-12-01')['2026-12-01'].carry).toBe(900);
    expect(new Engine({ ...base, set: { ...base.set, monthReset: true } }, '2026-12-01').roll('2026-12-01')['2026-12-01'].carry).toBe(0);
  });
  it('a per-day budget changes that day and every later day', () => {
    const e = new Engine(data([], { rollStart: '2026-12-01', dayBudgets: { '2026-12-02': 1000 } }), T);
    const R = e.roll('2026-12-03');
    expect(R['2026-12-02'].b).toBe(1000); expect(R['2026-12-03'].avail).toBe(450 + 1000 + 450);
  });
});

describe('recurring payments and rent', () => {
  const rent: Rec = { id: 'rent', type: 'expense', title: 'Rent', amount: 5500, category: 'Rent', freq: 'monthly', start: '2026-12-05', active: true, skips: [] };
  it('monthly dates clamp to short months', () => {
    expect(occDates({ ...rent, start: '2026-01-31' }, '2026-02-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
  });
  it('a paid occurrence hides the planned one (no double counting)', () => {
    const paid = tx({ amount: 5500, category: 'Rent', recId: 'rent', occ: '2026-12-05' });
    const e = new Engine(data([paid], { rentId: 'rent' }, [rent]), T);
    expect(e.virtuals('2026-12-01', '2026-12-31')).toHaveLength(0);
    expect(e.balance()).toBe(31500);
    expect(e.rentStatus()?.paid?.id).toBe(paid.id);
  });
  it('unpaid rent shows as pending and as overdue after its date', () => {
    const e = new Engine(data([], { rentId: 'rent' }, [rent]), T);
    expect(e.rentStatus()).toMatchObject({ due: '2026-12-05', paid: null });
    expect(e.overdue().map((x) => x.title)).toEqual(['Rent']);
    expect(e.balance()).toBe(37000);
  });
  it('skipped occurrences disappear', () => {
    expect(occDates({ ...rent, skips: ['2027-01-05'] }, '2026-12-01', '2027-02-28')).toEqual(['2026-12-05', '2027-02-05']);
  });
});

describe('reports, insights and the no-spend challenge', () => {
  it('breakdown groups quick spends, cigarettes, rent and other', () => {
    const e = new Engine(data([tx({ category: 'Zomato', amount: 180 }), tx({ category: 'Cigarettes', amount: 100 }), tx({ category: 'Cigarettes', amount: 112 }), tx({ category: 'Rent', amount: 5500 }), tx({ category: 'Food', amount: 50 }), tx({ category: 'Food', amount: 99, status: 'planned' })]), T);
    const b = Object.fromEntries(e.breakdown('2026-12').map((r) => [r.n, r.v]));
    expect(b).toMatchObject({ Zomato: 180, Cigarettes: 212, Rent: 5500, 'Other expenses': 50, Zepto: 0 });
  });
  it('insights come only from recorded entries', () => {
    const e = new Engine(data([tx({ date: '2026-12-02', amount: 300, category: 'Weed' }), tx({ date: '2026-12-04', amount: 100, category: 'Zomato' }), tx({ date: '2026-11-02', amount: 200 })], { openDate: '2026-11-01' }), T);
    const m = e.monthStats('2026-12');
    expect(m.spent).toBe(400); expect(m.avg).toBeCloseTo(400 / 6); expect(m.top).toEqual({ n: 'Weed', v: 300 });
    expect(m.hi).toEqual({ d: '2026-12-02', v: 300 }); expect(m.lo).toEqual({ d: '2026-12-04', v: 100 });
    expect(m.weed).toBe(300); expect(m.food).toBe(100); expect(m.prevSame).toBe(200); expect(m.change).toBe(1);
  });
  it('no-spend: planned expenses do not break a streak, actual ones do', () => {
    const e = new Engine(data([tx({ date: '2026-12-03', amount: 50 }), tx({ date: '2026-12-05', amount: 50, status: 'planned' })], { openDate: '2026-12-01' }), T);
    const ns = e.noSpend('2026-12');
    expect(ns.current).toBe(3); // 4th, 5th, 6th
    expect(ns.longest).toBe(3); expect(ns.count).toBe(5);
    expect(ns.days.find((x) => x.d === '2026-12-07')?.free).toBeNull();
  });
  it('alerts at 75% and over 100% of a category limit', () => {
    const near = new Engine(data([tx({ category: 'Weed', amount: 760 })], { catBudgets: { Weed: 1000 } }), T).alerts().find((a) => a.key === 'cWeed');
    const over = new Engine(data([tx({ category: 'Weed', amount: 1200 })], { catBudgets: { Weed: 1000 } }), T).alerts().find((a) => a.key === 'cWeed');
    expect(near?.lvl).toBe(1); expect(over?.lvl).toBe(2);
  });
});

describe('salary card', () => {
  const sal: Rec = { id: 'sal', type: 'income', title: 'Salary', amount: 35000, category: 'Salary', freq: 'monthly', start: '2026-11-01', active: true, skips: [] };
  it('expected salary is not counted until received', () => {
    const e = new Engine(data([tx({ amount: 400, date: '2026-12-03' })], { salaryId: 'sal', openDate: '2026-11-01' }, [sal]), T);
    const s = e.salaryStatus()!;
    expect(s.payday).toBe('2026-12-01'); expect(s.received).toBeNull(); expect(s.next).toBe('2027-01-01'); expect(e.balance()).toBe(37000 - 400);
  });
  it('after receiving: spent since payday and what is left', () => {
    const got = tx({ type: 'income', status: 'received', category: 'Salary', amount: 35000, date: '2026-12-01', recvDate: '2026-12-01', recId: 'sal', occ: '2026-12-01' });
    const e = new Engine(data([got, tx({ amount: 400, date: '2026-12-03' }), tx({ amount: 5500, category: 'Rent', date: '2026-12-02' }), tx({ amount: 99, date: '2026-11-30' })], { salaryId: 'sal', openDate: '2026-11-01' }, [sal]), T);
    const s = e.salaryStatus()!;
    expect(s.received?.id).toBe(got.id); expect(s.spent).toBe(5900); expect(s.left).toBe(29100); expect(s.daysLeft).toBe(26);
    expect(e.balance()).toBe(37000 + 35000 - 400 - 5500 - 99);
    expect(e.virtuals('2026-12-01', '2026-12-01')).toHaveLength(0);
  });
});

describe('credit card bills', () => {
  it('by default a paid card bill is not counted again', () => {
    const e = new Engine(data([tx({ amount: 2000, category: 'Shopping', method: 'Credit card' }), tx({ amount: 2000, category: 'Credit card bill' })]), T);
    expect(e.balance()).toBe(35000); expect(e.monthSpent('2026-12')).toBe(2000);
  });
  it('when only bills are logged, the bill counts', () => {
    const e = new Engine(data([tx({ amount: 2000, category: 'Credit card bill' })], { cardBillCounts: true }), T);
    expect(e.balance()).toBe(35000); expect(e.monthSpent('2026-12')).toBe(2000);
  });
});
