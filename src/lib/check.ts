import { billKey, settlesBy, type Bill } from './billing';
import type { Deposit } from './salary';
import type { Transaction } from './types';

export type BankSettings = { balance: number; date: string; buffer: number };

export type FlowEvent = {
  date: string;
  kind: 'bill' | 'payday' | 'income';
  label: string;
  amount: number;        // + deposit, - debit
  estimated: boolean;    // amount is not confirmed yet
  color?: string;
  billKey?: string;      // bills only
  after: number;         // balance after this event
};

export type CheckResult = {
  events: FlowEvent[];
  lowest: number;
  lowestDate: string | null;
  firstShort: FlowEvent | null;   // first debit that takes the balance below 0
  firstBelowBuffer: FlowEvent | null;
  overdrawn: number;              // how far below 0 the balance already is
  needed: number;                 // total deposit needed to stay >= 0
  reliesOnEstimate: boolean;      // stays >= 0 only thanks to unconfirmed income
  status: 'ok' | 'warn' | 'danger';
};

/**
 * Walk the bank balance forward through upcoming card debits and salary deposits (one account).
 * Conservative: a debit on the balance date counts (it may not have left yet); a deposit on that date does not.
 * A debit marked as paid is skipped; one due on a weekend/holiday stays until it must have settled.
 * On the same day, debits are applied before deposits.
 */
export function checkBalance(bank: BankSettings, bills: Bill[], deposits: Deposit[], txs: Transaction[]): CheckResult {
  const ev: Omit<FlowEvent, 'after'>[] = [];
  for (const b of bills) {
    if (b.paid || b.amount === 0 || settlesBy(b.payDate) < bank.date) continue;
    ev.push({ date: b.payDate, kind: 'bill', label: `${b.card.name} 引き落とし`, amount: -b.amount, estimated: b.status !== 'confirmed', color: b.card.color, billKey: billKey(b.card.id, b.payDate) });
  }
  for (const p of deposits) {
    if (p.payDate <= bank.date || p.amount === 0) continue;
    ev.push({ date: p.payDate, kind: 'payday', label: `${p.job.name} 給料`, amount: p.amount, estimated: !p.confirmed, color: p.job.color });
  }
  for (const t of txs) {
    if (t.type !== 'income' || t.source || t.date <= bank.date) continue;
    ev.push({ date: t.date, kind: 'income', label: t.memo ? `入金（${t.memo}）` : '入金', amount: t.amount, estimated: !!t.estimated });
  }
  ev.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);

  let bal = bank.balance, confirmedBal = bank.balance;
  const overdrawn = Math.max(0, -bank.balance);
  let lowest = bal, lowestDate: string | null = null, needed = overdrawn, reliesOnEstimate = false;
  let firstShort: FlowEvent | null = null, firstBelowBuffer: FlowEvent | null = null;
  const events: FlowEvent[] = [];
  for (const e of ev) {
    bal += e.amount;
    if (!(e.amount > 0 && e.estimated)) confirmedBal += e.amount;
    const fe = { ...e, after: bal };
    events.push(fe);
    if (bal < lowest) { lowest = bal; lowestDate = e.date; }
    if (e.amount < 0) {
      if (bal < 0 && !firstShort) { firstShort = fe; }
      if (bal < 0) needed = Math.max(needed, -bal);
      if (bal < bank.buffer && !firstBelowBuffer) firstBelowBuffer = fe;
      if (bal >= 0 && confirmedBal < 0) reliesOnEstimate = true;
    }
  }
  const status = firstShort || overdrawn ? 'danger' : firstBelowBuffer || reliesOnEstimate ? 'warn' : 'ok';
  return { events, lowest, lowestDate, firstShort, firstBelowBuffer, overdrawn, needed, reliesOnEstimate, status };
}
