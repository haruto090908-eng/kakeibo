import { describe, it, expect } from 'vitest';
import { buildDeposits, closingForPayDate, monthIncome, paydaysAround } from '../src/lib/salary';
import { defaultJobs, migrateSalary, defaultData } from '../src/lib/store';
import type { AppData, Transaction } from '../src/lib/types';

const jobs = defaultJobs();
const [shopify, stem, cafe] = jobs;
const day = (date: string, amount: number) => ({ date, regularMinutes: 0, nightMinutes: 0, amount });

describe('job schedules', () => {
  it('ステム: 月末締め・翌月15日 / カフェ: 15日締め・当月25日 / Shopify: 月末締め・翌月20日', () => {
    expect(closingForPayDate(stem, '2026-12-15')).toBe('2026-11-30');
    expect(closingForPayDate(cafe, '2026-12-25')).toBe('2026-12-15');
    expect(closingForPayDate(shopify, '2026-12-20')).toBe('2026-11-30');
  });
  it('lists pay dates around today with their work period', () => {
    const list = paydaysAround(cafe, '2026-12-06', 2, 2);
    expect(list.map((x) => [x.payDate, x.start, x.closing])).toEqual([
      ['2026-10-25', '2026-09-16', '2026-10-15'],
      ['2026-11-25', '2026-10-16', '2026-11-15'],
      ['2026-12-25', '2026-11-16', '2026-12-15'],
      ['2027-01-25', '2026-12-16', '2027-01-15'],
    ]);
  });
});

describe('deposits', () => {
  it('Shopify work days roll into the payday; actual wins over estimate', () => {
    const deps = buildDeposits(jobs, { 'shopify|2026-12-20': { actual: 55000 }, 'cafe|2026-12-25': { estimate: 20000 }, 'stem|2026-12-15': { estimate: 40000, actual: 48380 } },
      [day('2026-11-02', 30000), day('2026-11-30', 28585), day('2026-12-01', 6000)]);
    expect(deps.map((d) => [d.job.id, d.payDate, d.auto, d.amount, d.confirmed])).toEqual([
      ['stem', '2026-12-15', 0, 48380, true],
      ['shopify', '2026-12-20', 58585, 55000, true],
      ['cafe', '2026-12-25', 0, 20000, false],
      ['shopify', '2027-01-20', 6000, 6000, false],
    ]);
    expect(monthIncome(deps, [], '2026-12')).toBe(48380 + 55000 + 20000);
  });
  it('one-off income counts in its month', () => {
    const t = { id: 'x', type: 'income', amount: 3000, date: '2026-12-03', categoryId: 'income-other', memo: '', method: 'cash', createdAt: 0 } as Transaction;
    expect(monthIncome([], [t], '2026-12')).toBe(3000);
  });
});

describe('migration to v3', () => {
  it('moves old income records into jobs', () => {
    const base = defaultData();
    const old = { ...base, salaryV3: undefined, jobs: [], salaries: {}, shopifyDays: [], transactions: [
      { id: 'att-2026-11-02', type: 'income', amount: 30000, date: '2026-11-02', categoryId: 'kyuryo', memo: '', method: 'cash', source: 'attendance', estimated: true, createdAt: 0 },
      { id: 'adj', type: 'income', amount: -2000, date: '2026-12-20', categoryId: 'kyuryo-adj', memo: '', method: 'cash', source: 'salary-adjust', createdAt: 0 },
      { id: 'i1', type: 'income', amount: 48380, date: '2026-12-15', categoryId: 'stem', memo: '', method: 'cash', createdAt: 0 },
      { id: 'i2', type: 'income', amount: 18272, date: '2027-01-25', categoryId: 'cafe', memo: '', method: 'cash', estimated: true, createdAt: 0 },
      { id: 'e', type: 'expense', amount: 500, date: '2026-12-01', categoryId: 'asobi', memo: '', method: 'cash', createdAt: 0 },
    ] } as unknown as AppData;
    const m = migrateSalary(old);
    expect(m.transactions.map((t) => t.id)).toEqual(['e']);
    expect(m.shopifyDays).toEqual([{ date: '2026-11-02', regularMinutes: 0, nightMinutes: 0, amount: 30000 }]);
    expect(m.salaries).toEqual({ 'stem|2026-12-15': { actual: 48380 }, 'cafe|2027-01-25': { estimate: 18272 }, 'shopify|2026-12-20': { actual: 28000 } });
    expect(m.jobs.map((j) => j.id)).toEqual(['shopify', 'stem', 'cafe']);
  });
});
