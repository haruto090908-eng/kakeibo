import type { Job, SalaryRecord, ShopifyDay, Transaction } from './types';
import { closingDateFor, cycleStart, payDateForClosing } from './billing';
import { addMonths, clampDay, parse, ymd } from './dates';

export const salaryKey = (jobId: string, payDate: string) => `${jobId}|${payDate}`;

export type Deposit = {
  job: Job;
  payDate: string;
  start: string;
  closing: string;
  auto: number;            // from 勤務ノート (auto jobs only)
  autoDays: number;
  estimate?: number;       // what the estimate is: manual estimate, else auto
  actual?: number;
  amount: number;          // actual ?? estimate ?? 0
  confirmed: boolean;
};

/** The closing date whose pay lands on payDate. */
export function closingForPayDate(job: Job, payDate: string): string {
  const { y, m } = parse(payDate);
  const c = addMonths(y, m, -job.payMonthOffset);
  return ymd(c.y, c.m, clampDay(c.y, c.m, job.closingDay));
}

/** All deposits that have data: auto jobs from work days, every job from saved records. */
export function buildDeposits(jobs: Job[], salaries: Record<string, SalaryRecord>, days: ShopifyDay[]): Deposit[] {
  const map = new Map<string, Deposit>();
  const get = (job: Job, payDate: string) => {
    const k = salaryKey(job.id, payDate);
    let d = map.get(k);
    if (!d) {
      const closing = closingForPayDate(job, payDate);
      d = { job, payDate, closing, start: cycleStart(job, closing), auto: 0, autoDays: 0, amount: 0, confirmed: false };
      map.set(k, d);
    }
    return d;
  };
  for (const job of jobs) {
    if (!job.auto) continue;
    for (const day of days) {
      const d = get(job, payDateForClosing(job, closingDateFor(job, day.date)));
      d.auto += day.amount;
      if (day.amount) d.autoDays++;
    }
  }
  const byId = new Map(jobs.map((j) => [j.id, j]));
  for (const [k, rec] of Object.entries(salaries)) {
    const [jobId, payDate] = k.split('|');
    const job = byId.get(jobId);
    if (!job || !payDate) continue;
    const d = get(job, payDate);
    d.actual = rec.actual;
    if (rec.estimate != null) d.estimate = rec.estimate;
  }
  for (const d of map.values()) {
    if (d.estimate == null && d.job.auto) d.estimate = d.auto;
    d.confirmed = d.actual != null;
    d.amount = d.actual ?? d.estimate ?? 0;
  }
  return [...map.values()].filter((d) => d.amount !== 0 || d.confirmed).sort((a, b) => a.payDate.localeCompare(b.payDate) || a.job.name.localeCompare(b.job.name));
}

/** Pay dates of a job around today, for picking which deposit to enter. */
export function paydaysAround(job: Job, today: string, before = 3, after = 2): { payDate: string; start: string; closing: string }[] {
  const { y, m } = parse(today);
  const out = new Map<string, { payDate: string; start: string; closing: string }>();
  for (let i = -before - 1; i <= after + 1; i++) {
    const p = addMonths(y, m, i);
    const payDate = ymd(p.y, p.m, clampDay(p.y, p.m, job.payDay));
    const closing = closingForPayDate(job, payDate);
    out.set(payDate, { payDate, closing, start: cycleStart(job, closing) });
  }
  const list = [...out.values()].sort((a, b) => a.payDate.localeCompare(b.payDate));
  const idx = list.findIndex((x) => x.payDate >= today);
  const from = Math.max(0, (idx < 0 ? list.length : idx) - before);
  return list.slice(from, from + before + after);
}

/** Income of a month: salary deposits landing in it, plus other one-off income. */
export function monthIncome(deposits: Deposit[], txs: Transaction[], prefix: string) {
  let n = 0;
  for (const d of deposits) if (d.payDate.startsWith(prefix)) n += d.amount;
  for (const t of txs) if (t.type === 'income' && !t.source && t.date.startsWith(prefix)) n += t.amount;
  return n;
}
