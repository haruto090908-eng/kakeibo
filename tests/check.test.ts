import { describe, it, expect } from 'vitest';
import { checkBalance } from '../src/lib/check';
import type { Bill } from '../src/lib/billing';
import type { Deposit } from '../src/lib/salary';
import { defaultJobs } from '../src/lib/store';
import type { Card, Transaction } from '../src/lib/types';

const card: Card = { id: 'jal', name: 'JALカード', color: '#c00', closingDay: 15, payDay: 10, payMonthOffset: 1 };
const bill = (payDate: string, amount: number, status: Bill['status'] = 'confirmed'): Bill => ({ card, payDate, closing: '', start: '', amount, items: [], itemsTotal: amount, status });
const pay = (payDate: string, amount: number, confirmed = false): Deposit => ({ job: defaultJobs()[0], payDate, start: '', closing: '', auto: amount, autoDays: 1, estimate: amount, amount, confirmed });
const inc = (date: string, amount: number, estimated = false): Transaction => ({ id: date, type: 'income', amount, date, categoryId: 'stem', memo: 'ステム', method: 'cash', createdAt: 0, estimated });

describe('checkBalance', () => {
  it('ok when the balance covers everything', () => {
    const r = checkBalance({ balance: 300000, date: '2026-12-06', buffer: 10000 }, [bill('2026-12-10', 195604), bill('2026-12-27', 23185)], [], []);
    expect(r.status).toBe('ok');
    expect(r.events.map((e) => e.after)).toEqual([104396, 81211]);
  });
  it('danger with the amount needed and the first short date', () => {
    const r = checkBalance({ balance: 150000, date: '2026-12-06', buffer: 0 }, [bill('2026-12-10', 195604), bill('2027-01-04', 83660)], [pay('2026-12-20', 60000)], [inc('2026-12-15', 48380)]);
    expect(r.status).toBe('danger');
    expect(r.firstShort?.date).toBe('2026-12-10');
    expect(r.needed).toBe(45604);
    expect(r.events.map((e) => [e.date, e.after])).toEqual([
      ['2026-12-10', -45604], ['2026-12-15', 2776], ['2026-12-20', 62776], ['2027-01-04', -20884],
    ]);
  });
  it('warns when only estimated income keeps it positive', () => {
    const r = checkBalance({ balance: 10000, date: '2026-12-06', buffer: 0 }, [bill('2027-01-10', 30000)], [pay('2026-12-20', 50000)], []);
    expect(r.status).toBe('warn');
    expect(r.reliesOnEstimate).toBe(true);
  });
  it('same day: debit counted on the balance date, deposit on that date ignored', () => {
    const r = checkBalance({ balance: 1000, date: '2026-12-10', buffer: 0 }, [bill('2026-12-10', 500), bill('2026-12-01', 9999)], [], [inc('2026-12-10', 7000)]);
    expect(r.events.map((e) => e.amount)).toEqual([-500]);
  });
  it('warns below the buffer', () => {
    const r = checkBalance({ balance: 20000, date: '2026-12-06', buffer: 10000 }, [bill('2026-12-10', 15000)], [], []);
    expect(r.status).toBe('warn');
    expect(r.firstBelowBuffer?.after).toBe(5000);
  });
});

describe('negative balance', () => {
  it('is danger even with nothing scheduled', () => {
    const r = checkBalance({ balance: -5000, date: '2026-12-06', buffer: 0 }, [], [], []);
    expect(r).toMatchObject({ status: 'danger', overdrawn: 5000, needed: 5000, lowest: -5000, firstShort: null });
  });
  it('adds later debits on top of the overdraft', () => {
    const r = checkBalance({ balance: -5000, date: '2026-12-06', buffer: 0 }, [bill('2026-12-10', 3000)], [], []);
    expect(r.firstShort?.after).toBe(-8000);
    expect(r.needed).toBe(8000);
  });
});

describe('pending debits', () => {
  it('keeps a Sunday debit until it must have settled, unless marked paid', () => {
    const b = bill('2027-01-10', 5000);   // Sunday; Monday 1/11 is a holiday, debited 1/12
    const at = (date: string, x = b) => checkBalance({ balance: 9000, date, buffer: 0 }, [x], [], []).events.length;
    expect(at('2027-01-12')).toBe(1);
    expect(at('2027-01-13')).toBe(0);
    expect(at('2027-01-11', { ...b, paid: true })).toBe(0);
  });
});
