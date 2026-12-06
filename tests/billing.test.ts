import { describe, it, expect } from 'vitest';
import { payDateFor, closingDateFor, cycleStart, buildBills, buildPaydays } from '../src/lib/billing';
import { defaultData } from '../src/lib/store';
import type { Transaction } from '../src/lib/types';

const d = defaultData();
const card = (id: string) => d.cards.find((c) => c.id === id)!;
const tx = (p: Partial<Transaction>): Transaction => ({ id: Math.random().toString(), type: 'expense', amount: 1000, date: '2026-12-06', categoryId: 'asobi', memo: '', method: 'cash', createdAt: 0, ...p });

describe('card pay dates', () => {
  it('JAL: 15日締め翌月10日', () => {
    expect(payDateFor(card('jal'), '2026-12-06')).toBe('2027-01-10');
    expect(payDateFor(card('jal'), '2026-12-15')).toBe('2027-01-10');
    expect(payDateFor(card('jal'), '2026-12-16')).toBe('2027-02-10');
  });
  it('楽天/PayPay: 月末締め翌月27日', () => {
    expect(payDateFor(card('rakuten'), '2026-12-06')).toBe('2027-01-27');
    expect(payDateFor(card('paypay'), '2026-12-31')).toBe('2027-01-27');
    expect(payDateFor(card('rakuten'), '2027-01-01')).toBe('2027-02-27');
    expect(closingDateFor(card('rakuten'), '2027-02-10')).toBe('2027-02-28');
    expect(closingDateFor(card('rakuten'), '2028-02-10')).toBe('2028-02-29');
  });
  it('ルミネ: 5日締め翌月4日', () => {
    expect(payDateFor(card('lumine'), '2026-12-03')).toBe('2027-01-04');
    expect(payDateFor(card('lumine'), '2026-12-05')).toBe('2027-01-04');
    expect(payDateFor(card('lumine'), '2026-12-06')).toBe('2027-02-04');
  });
  it('does not shift weekends (2027-01-10 is a Sunday)', () => {
    expect(new Date(2027, 0, 10).getDay()).toBe(0);
    expect(payDateFor(card('jal'), '2026-12-01')).toBe('2027-01-10');
  });
  it('cycle start', () => {
    expect(cycleStart(card('jal'), '2026-12-15')).toBe('2026-11-16');
    expect(cycleStart(card('rakuten'), '2026-12-31')).toBe('2026-12-01');
    expect(cycleStart(card('lumine'), '2027-01-05')).toBe('2026-12-06');
    expect(cycleStart(card('rakuten'), '2027-03-31')).toBe('2027-03-01');
  });
  it('clamps pay day to short months', () => {
    expect(payDateFor({ closingDay: 31, payDay: 31, payMonthOffset: 1 }, '2027-01-10')).toBe('2027-02-28');
  });
});

describe('bills', () => {
  it('groups card expenses and ignores cash/income', () => {
    const txs = [
      tx({ method: 'jal', amount: 500, date: '2026-12-01' }),
      tx({ method: 'jal', amount: 700, date: '2026-12-15' }),
      tx({ method: 'jal', amount: 900, date: '2026-12-16' }),
      tx({ method: 'cash', amount: 100 }),
      tx({ method: 'jal', type: 'income', amount: 5 }),
    ];
    const bills = buildBills(d.cards, txs, '2026-12-16');
    expect(bills.map((b) => [b.payDate, b.amount, b.status])).toEqual([
      ['2027-01-10', 1200, 'confirmed'],
      ['2027-02-10', 900, 'open'],
    ]);
  });
});

describe('paydays', () => {
  it('月末締め翌月20日 with an adjustment', () => {
    const txs = [
      tx({ type: 'income', source: 'attendance', amount: 6000, date: '2026-11-30' }),
      tx({ type: 'income', source: 'attendance', amount: 4000, date: '2026-11-02' }),
      tx({ type: 'income', source: 'attendance', amount: 3000, date: '2026-12-01' }),
      tx({ type: 'income', source: 'salary-adjust', amount: -800, date: '2026-12-20' }),
    ];
    const p = buildPaydays(d.payroll, txs);
    expect(p.map((x) => [x.payDate, x.estimate, x.adjust])).toEqual([
      ['2026-12-20', 10000, -800],
      ['2027-01-20', 3000, 0],
    ]);
  });
});
