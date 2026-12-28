import { describe, it, expect } from 'vitest';
import { payDateFor, closingDateFor, cycleStart, buildBills, monthOut, nextPayDates } from '../src/lib/billing';
import { addTakashimaya, defaultData } from '../src/lib/store';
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
  it('高島屋: 10日締め翌月4日', () => {
    expect(payDateFor(card('takashimaya'), '2026-12-10')).toBe('2027-01-04');
    expect(payDateFor(card('takashimaya'), '2026-12-23')).toBe('2027-02-04');
    expect(cycleStart(card('takashimaya'), '2027-01-10')).toBe('2026-12-11');
  });
  it('adds 高島屋 to saved data once and never re-adds it', () => {
    const old = { ...d, takashimayaV1: undefined, cards: d.cards.filter((c) => c.id !== 'takashimaya') };
    const up = addTakashimaya(old);
    expect(up.cards.map((c) => c.id)).toEqual(['jal', 'rakuten', 'lumine', 'paypay', 'takashimaya']);
    expect(addTakashimaya({ ...up, cards: old.cards }).cards).toHaveLength(4);
    const own = { ...old, cards: [...old.cards, { ...card('jal'), id: 'x', name: 'タカシマヤカード' }] };
    expect(addTakashimaya(own).cards).toHaveLength(5);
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

describe('typed bill amounts', () => {
  it('works with no itemised spending at all', () => {
    const bills = buildBills(d.cards, [], '2026-12-29', { 'jal|2027-01-10': { amount: 42000, date: '2026-12-29' }, 'rakuten|2027-01-27': { amount: 8000, date: '2026-12-29' } });
    expect(bills.map((b) => [b.card.id, b.amount, b.closing, b.status])).toEqual([['jal', 42000, '2026-12-15', 'confirmed'], ['rakuten', 8000, '2026-12-31', 'open']]);
  });
  it('wins over the itemised total; stays open if typed before closing', () => {
    const txs = [tx({ method: 'jal', amount: 500, date: '2026-12-01' })];
    const [b] = buildBills(d.cards, txs, '2026-12-29', { 'jal|2027-01-10': { amount: 3000, date: '2026-12-10' } });
    expect([b.amount, b.itemsTotal, b.status]).toEqual([3000, 500, 'open']);
  });
  it('typed 0 counts as entered', () => {
    expect(buildBills(d.cards, [], '2026-12-29', { 'jal|2027-01-10': { amount: 0, date: '2026-12-29' } })).toHaveLength(1);
  });
  it('next pay dates include today', () => {
    expect(nextPayDates(card('jal'), '2027-01-10', 2)).toEqual(['2027-01-10', '2027-02-10']);
    expect(nextPayDates(card('lumine'), '2026-12-29', 2)).toEqual(['2027-01-04', '2027-02-04']);
  });
  it('monthly outflow = debits + cash, no double counting of card items', () => {
    const txs = [tx({ method: 'jal', amount: 500, date: '2026-12-01' }), tx({ method: 'cash', amount: 700, date: '2027-01-02' })];
    const bills = buildBills(d.cards, txs, '2026-12-29', { 'jal|2027-01-10': { amount: 3000, date: '2026-12-29' } });
    expect(monthOut(bills, d.cards, txs, '2027-01')).toBe(3700);
  });
});
