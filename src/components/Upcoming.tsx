import { useApp } from '../state';
import { diffDays, fmtMDW, yen } from '../lib/dates';

/** In-app reminder for card payments and paydays within the next `days` days. */
export function Upcoming({ days = 7 }: { days?: number }) {
  const { bills, deposits, todayStr, setTab, focusBill } = useApp();
  const items = [
    ...bills.filter((b) => b.payDate >= todayStr && diffDays(todayStr, b.payDate) <= days)
      .map((b) => ({ key: `${b.card.id}|${b.payDate}`, date: b.payDate, color: b.card.color, label: b.card.name, amount: b.amount, kind: 'bill' as const })),
    ...deposits.filter((p) => p.amount > 0 && p.payDate >= todayStr && diffDays(todayStr, p.payDate) <= days)
      .map((p) => ({ key: `pay|${p.job.id}|${p.payDate}`, date: p.payDate, color: p.job.color, label: `${p.job.name} 給料`, amount: p.amount, kind: 'pay' as const })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  if (!items.length) return null;
  return (
    <div className="upcoming">
      {items.map((i) => {
        const n = diffDays(todayStr, i.date);
        return (
          <button key={i.key} className={`upcoming-item glass ${i.kind}`} onClick={() => { if (i.kind === 'bill') { focusBill(i.key); setTab('payments'); } }}>
            <i className="dot" style={{ background: i.color }} />
            <span className="when">{n === 0 ? '今日' : n === 1 ? '明日' : `あと${n}日`}</span>
            <span className="what">{fmtMDW(i.date)} {i.label}</span>
            <b className={i.kind === 'pay' ? 'inc' : 'exp'}>{yen(i.amount)}</b>
          </button>
        );
      })}
    </div>
  );
}
