import type { BillInput, Card, Transaction } from './types';
import { addMonths, clampDay, parse, ymd, addDays, weekday } from './dates';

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

/** The closing date whose bill / pay lands on payDate. */
export function closingForPayDate(s: Schedule, payDate: string): string {
  const { y, m } = parse(payDate);
  const c = addMonths(y, m, -s.payMonthOffset);
  return ymd(c.y, c.m, clampDay(c.y, c.m, s.closingDay));
}

/** The next n pay dates on or after `todayStr`. */
export function nextPayDates(s: Schedule, todayStr: string, n: number): string[] {
  const { y, m } = parse(todayStr);
  const out: string[] = [];
  for (let i = 0; out.length < n; i++) {
    const p = addMonths(y, m, i);
    const d = ymd(p.y, p.m, clampDay(p.y, p.m, s.payDay));
    if (d >= todayStr) out.push(d);
  }
  return out;
}

export const billKey = (cardId: string, payDate: string) => `${cardId}|${payDate}`;

export type Bill = {
  card: Card;
  payDate: string;
  closing: string;
  start: string;
  amount: number;               // typed amount if there is one, else the itemised total
  items: Transaction[];
  itemsTotal: number;
  typedOn?: string;             // set when the amount was typed
  paid?: boolean;
  status: 'confirmed' | 'open'; // confirmed once closed (and, if typed, typed after closing)
};

/** One bill per (card, pay date), from typed amounts and/or itemised card spending. */
export function buildBills(cards: Card[], txs: Transaction[], todayStr: string, inputs: Record<string, BillInput> = {}): Bill[] {
  const map = new Map<string, Bill>();
  const byId = new Map(cards.map((c) => [c.id, c]));
  const get = (card: Card, payDate: string, closing: string) => {
    const key = billKey(card.id, payDate);
    let b = map.get(key);
    if (!b) {
      b = { card, payDate, closing, start: cycleStart(card, closing), amount: 0, items: [], itemsTotal: 0, status: closing < todayStr ? 'confirmed' : 'open' };
      map.set(key, b);
    }
    return b;
  };
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    const card = byId.get(t.method);
    if (!card) continue;
    const closing = closingDateFor(card, t.date);
    const b = get(card, payDateForClosing(card, closing), closing);
    b.amount += t.amount;
    b.itemsTotal += t.amount;
    b.items.push(t);
  }
  for (const [key, input] of Object.entries(inputs)) {
    const [cardId, payDate] = key.split('|');
    const card = byId.get(cardId);
    if (!card || !payDate || (input.amount == null && !map.has(key))) continue;
    const b = get(card, payDate, closingForPayDate(card, payDate));
    b.paid = input.paid;
    if (input.amount != null) {
      b.amount = input.amount;
      b.typedOn = input.date;
      if (input.date && input.date <= b.closing) b.status = 'open';   // typed before closing: may have grown since
    }
  }
  for (const b of map.values()) b.items.sort((a, z) => z.date.localeCompare(a.date) || z.createdAt - a.createdAt);
  return [...map.values()].sort((a, z) => a.payDate.localeCompare(z.payDate) || a.card.name.localeCompare(z.card.name));
}

/**
 * Last day a debit due on payDate may still be pending: banks move weekend/holiday debits to the next business day.
 * Pay dates are still shown unshifted; this only stops the balance check from dropping a debit too early.
 */
export function settlesBy(payDate: string): string {
  const { m, d } = parse(payDate);
  if (m === 5 && d >= 3 && d <= 5) return addDays(payDate, 9 - d);        // Golden Week
  if (m === 1 && d <= 3) return addDays(payDate, 6 - d);                  // New Year bank holidays
  const w = weekday(payDate);
  return w === 6 ? addDays(payDate, 3) : w === 0 ? addDays(payDate, 2) : payDate;   // through Tuesday, in case Monday is a holiday
}

/** Money leaving in a month: card debits landing in it plus non-card spending. */
export function monthOut(bills: Bill[], cards: Card[], txs: Transaction[], prefix: string): number {
  const ids = new Set(cards.map((c) => c.id));
  let n = 0;
  for (const b of bills) if (b.payDate.startsWith(prefix)) n += b.amount;
  for (const t of txs) if (t.type === 'expense' && !ids.has(t.method) && t.date.startsWith(prefix)) n += t.amount;
  return n;
}
