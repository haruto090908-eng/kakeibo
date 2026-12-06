// Mirrors 勤務ノート lib/payroll.ts: 1,500円/h regular, 1,875円/h for 22:00-5:00 JST.
// Money is accumulated in quarter-yen integers (25 yen/min and 31.25 yen/min).
export type Session = { id: string; started_at: string; ended_at: string | null; deleted?: boolean };
export type PayDay = { date: string; regularMinutes: number; nightMinutes: number };

export const dayKey = (d: Date) => new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10);
export const payYen = (p: { regularMinutes: number; nightMinutes: number }) => Math.floor((p.regularMinutes * 100 + p.nightMinutes * 125 + 2) / 4);

function splitPay(start: number, end: number) {
  let nightMinutes = 0;
  for (let cursor = start; cursor < end;) {
    const date = dayKey(new Date(cursor * 60000));
    const mid = Date.parse(date + 'T00:00:00+09:00') / 60000;
    const stop = Math.min(end, mid + 1440);
    nightMinutes += Math.max(0, Math.min(stop, mid + 300) - cursor) + Math.max(0, stop - Math.max(cursor, mid + 1320));
    cursor = stop;
  }
  return { regularMinutes: end - start - nightMinutes, nightMinutes };
}

/** Per-JST-day minutes for finished, non-deleted sessions. */
export function payrollDays(rows: Session[]): PayDay[] {
  const map = new Map<string, PayDay>();
  for (const row of rows) {
    if (row.deleted || !row.ended_at) continue;
    let cursor = Math.floor(Date.parse(row.started_at) / 60000);
    const end = Math.floor(Date.parse(row.ended_at) / 60000);
    if (!Number.isFinite(cursor) || !Number.isFinite(end) || end < cursor) continue;
    while (cursor < end) {
      const date = dayKey(new Date(cursor * 60000));
      const stop = Math.min(end, Date.parse(date + 'T00:00:00+09:00') / 60000 + 1440);
      const p = splitPay(cursor, stop);
      const d = map.get(date) ?? { date, regularMinutes: 0, nightMinutes: 0 };
      d.regularMinutes += p.regularMinutes;
      d.nightMinutes += p.nightMinutes;
      map.set(date, d);
      cursor = stop;
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
