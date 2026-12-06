import type { Transaction } from './types';
import { payYen, type PayDay } from './payroll';

/**
 * Merge attendance pay days into transactions. One income per work day (id att-YYYY-MM-DD).
 * Entries the user edited by hand are left alone; days removed in 勤務ノート are removed here.
 */
export function mergeAttendance(txs: Transaction[], days: PayDay[], categoryId: string, now = Date.now()) {
  const want = new Map(days.map((d) => [`att-${d.date}`, { date: d.date, amount: payYen(d) }]).filter(([, v]) => (v as { amount: number }).amount > 0) as [string, { date: string; amount: number }][]);
  let added = 0, updated = 0, removed = 0;
  const out: Transaction[] = [];
  for (const t of txs) {
    if (t.source !== 'attendance') { out.push(t); continue; }
    if (t.edited) { out.push(t); want.delete(t.id); continue; }
    const w = want.get(t.id);
    if (!w) { removed++; continue; }
    want.delete(t.id);
    if (w.amount !== t.amount) { updated++; out.push({ ...t, amount: w.amount }); } else out.push(t);
  }
  for (const [id, w] of want) {
    added++;
    out.push({ id, type: 'income', amount: w.amount, date: w.date, categoryId, memo: '勤務ノート（見込み）', method: 'cash', source: 'attendance', estimated: true, createdAt: now });
  }
  return { txs: out, added, updated, removed };
}
