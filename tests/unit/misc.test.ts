import { describe, expect, it } from 'vitest';
import { calcEval, pressKey, advCalc, ADV_DEFAULTS } from '../../src/lib/calc';
import { parseQuick } from '../../src/lib/quick';
import { csvCell, parseBackup } from '../../src/lib/files';
import { money } from '../../src/lib/money';
import { fromRow, toRow } from '../../src/store/mapping';
import type { Tx } from '../../src/lib/types';

describe('calculator', () => {
  it('basic and percentage maths', () => {
    expect(calcEval('300+150')).toBe(450); expect(calcEval('450+10%')).toBe(495); expect(calcEval('200×15%')).toBe(30);
    expect(calcEval('(2+3)×4')).toBe(20); expect(calcEval('0.1+0.2')).toBe(0.3); expect(() => calcEval('5÷0')).toThrow('div0'); expect(() => calcEval('2+')).toThrow();
  });
  it('keypad guards', () => { expect(pressKey('5+', '×')).toBe('5×'); expect(pressKey('1.5', '.')).toBe('1.5'); expect(pressKey('', '.')).toBe('0.'); });
  it('EMI formula', () => { expect(advCalc('emi', ADV_DEFAULTS).main).toBeCloseTo(16016.47, 1); });
});
describe('quick entry', () => {
  it('parses title, amount, date and category', () => {
    expect(parseQuick('Travelling 400 Dec 7', undefined, '2026-12-06')).toMatchObject({ amount: 400, date: '2026-12-07', category: 'Travelling' });
    expect(parseQuick('food 120 tomorrow', undefined, '2026-12-06')).toMatchObject({ amount: 120, date: '2026-12-07', category: 'Food' });
    expect(parseQuick('7th dec rent ₹5,000', undefined, '2026-12-06')).toMatchObject({ amount: 5000, date: '2026-12-07', category: 'Rent' });
  });
});
describe('files', () => {
  it('CSV escapes quotes and blocks formula injection', () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""'); expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"'); expect(csvCell(-400)).toBe('-400');
  });
  it('restores artifact backups and rejects other files', () => {
    const d = parseBackup({ app: 'FINORA', version: 1, set: { opening: 5 }, tx: { abc: { id: 'abc', type: 'expense', amount: 1 } }, goals: {}, notes: {}, rec: {} });
    expect(d.set.opening).toBe(5); expect(d.set.onboarded).toBe(true); expect(d.tx.abc.amount).toBe(1); expect(d.set.quickSpends.length).toBeGreaterThan(4);
    expect(() => parseBackup({ hello: 1 })).toThrow(/not a FINORA backup/);
  });
});
describe('money format', () => {
  it('uses Indian grouping', () => { expect(money(135000)).toBe('₹1,35,000'); expect(money(-150, { sign: true })).toBe('−₹150'); expect(money(36000, { dec: true })).toBe('₹36,000.00'); });
});
describe('database mapping', () => {
  it('round-trips a transaction', () => {
    const t: Tx = { id: 'a', type: 'income', title: 'Salary', amount: 35000, category: 'Salary', date: '2026-12-01', status: 'received', recvDate: '2026-12-02', method: 'UPI', time: '', notes: '', remind: '', remindDone: false, demo: false, createdAt: 1, updatedAt: 2 };
    const r = toRow('tx', t, 'u1');
    expect(r).toMatchObject({ user_id: 'u1', recv_date: '2026-12-02', time: null, notes: null });
    expect(fromRow('tx', { ...r, amount: '35000.00' })).toMatchObject({ id: 'a', amount: 35000, recvDate: '2026-12-02', time: '' });
  });
});
