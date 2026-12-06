import type { Card, PayrollSettings, Transaction } from './types';
import { addMonths, clampDay, parse, ymd, addDays } from './dates';

type Schedule = { closingDay: number; payDay: number; payMonthOffset: number };

/** Closing date (YYYY-MM-DD) of the billing cycle that contains `date`. */
export function closingDateFor(s: Schedule, date: string): string {
  const { y, m, d } = parse(date);
  const close = clampDay(y, m, s.closingDay);
  if (d <= close) return ymd(y, m, close);
  const n = addMonths(y, m, 1);
  return ymd(n.y, n.m, clampDay(n.y, n.m, s.closingDay));
}

/** Payment date for a cycle that closes on `closing`. Not shifted for weekends/holidays (by design). */
export function payDateForClosing(s: Schedule, closing: string): string {
  const { y, m } = parse(closing);
  const p = addMonths(y, m, s.payMonthOffset);
  return ymd(p.y, p.m, clampDay(p.y, p.m, s.payDay));
}

export const payDateFor = (s: Schedule, date: string) => payDateForClosing(s, closingDateFor(s, date));

/** First day of the cycle that closes on `closing`. */
export function cycleStart(s: Schedule, closing: string): string {
  const { y, m } = parse(closing);
  const prev = addMonths(y, m, -1);
  return addDays(ymd(prev.y, prev.m, clampDay(prev.y, prev.m, s.closingDay)), 1);
}

export type Bill = {
  card: Card;
  payDate: string;
  closing: string;
  start: string;
  amount: number;
  items: Transaction[];
  status: 'confirmed' | 'open'; // confirmed once the closing date has passed
};

/** Group card expenses into bills, one per (card, pay date). */
export function buildBills(cards: Card[], txs: Transaction[], todayStr: string): Bill[] {
  const map = new Map<string, Bill>();
  const byId = new Map(cards.map((c) => [c.id, c]));
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    const card = byId.get(t.method);
    if (!card) continue;
    const closing = closingDateFor(card, t.date);
    const payDate = payDateForClosing(card, closing);
    const key = `${card.id}|${payDate}`;
    let b = map.get(key);
    if (!b) {
      b = { card, payDate, closing, start: cycleStart(card, closing), amount: 0, items: [], status: closing < todayStr ? 'confirmed' : 'open' };
      map.set(key, b);
    }
    b.amount += t.amount;
    b.items.push(t);
  }
  for (const b of map.values()) b.items.sort((a, z) => z.date.localeCompare(a.date) || z.createdAt - a.createdAt);
  return [...map.values()].sort((a, z) => a.payDate.localeCompare(z.payDate) || a.card.name.localeCompare(z.card.name));
}

export type Payday = { payDate: string; start: string; closing: string; estimate: number; adjust: number; hasAdjust: boolean; items: Transaction[] };

/** Group attendance pay (per-work-day income) into paydays. */
export function buildPaydays(p: PayrollSettings, txs: Transaction[]): Payday[] {
  const map = new Map<string, Payday>();
  const get = (payDate: string, closing: string) => {
    let d = map.get(payDate);
    if (!d) { d = { payDate, closing, start: cycleStart(p, closing), estimate: 0, adjust: 0, hasAdjust: false, items: [] }; map.set(payDate, d); }
    return d;
  };
  for (const t of txs) {
    if (t.type !== 'income') continue;
    if (t.source === 'attendance') {
      const closing = closingDateFor(p, t.date);
      const d = get(payDateForClosing(p, closing), closing);
      d.estimate += t.amount;
      d.items.push(t);
    }
  }
  for (const t of txs) {
    if (t.source !== 'salary-adjust') continue;
    const d = map.get(t.date);
    if (d) { d.adjust += t.amount; d.hasAdjust = true; }
  }
  return [...map.values()].sort((a, z) => a.payDate.localeCompare(z.payDate));
}
