import { describe, it, expect } from 'vitest';
import { payrollDays, payYen } from '../src/lib/payroll';

const s = (start: string, end: string | null, deleted = false) => ({ id: start, started_at: start, ended_at: end, deleted });

describe('payroll', () => {
  it('regular 4h = 6,000円', () => {
    const [d] = payrollDays([s('2026-12-01T10:00:00+09:00', '2026-12-01T14:00:00+09:00')]);
    expect(d).toEqual({ date: '2026-12-01', regularMinutes: 240, nightMinutes: 0 });
    expect(payYen(d)).toBe(6000);
  });
  it('splits night work across midnight JST', () => {
    const days = payrollDays([s('2026-12-01T20:00:00+09:00', '2026-12-02T02:00:00+09:00')]);
    expect(days).toEqual([
      { date: '2026-12-01', regularMinutes: 120, nightMinutes: 120 },
      { date: '2026-12-02', regularMinutes: 0, nightMinutes: 120 },
    ]);
    expect(payYen(days[0])).toBe(3000 + 3750);
  });
  it('skips open and deleted sessions', () => {
    expect(payrollDays([s('2026-12-01T10:00:00+09:00', null), s('2026-12-02T10:00:00+09:00', '2026-12-02T11:00:00+09:00', true)])).toEqual([]);
  });
});
