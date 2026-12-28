import { useRef, useState } from 'react';
import type { FlowEvent } from '../lib/check';
import { addDays, diffDays, fmtMD, fmtMDW, yen } from '../lib/dates';

type Pt = { date: string; bal: number; label: string; future: boolean };
const W = 320, H = 170, L = 38, R = 10, T = 18, B = 22;
const man = (n: number) => (n === 0 ? '0' : Math.abs(n) >= 10000 ? `${Math.round(n / 1000) / 10}万` : n.toLocaleString('ja-JP'));

/** One series: typed balances so far (solid), then the projected balance after each debit / deposit (dashed). */
export function BalanceChart({ history, bank, events }: { history: Record<string, number>; bank: { balance: number; date: string }; events: FlowEvent[] }) {
  const [sel, setSel] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);

  const past: Pt[] = Object.entries({ ...history, [bank.date]: bank.balance })
    .filter(([d]) => d <= bank.date && diffDays(d, bank.date) <= 60).sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bal]) => ({ date, bal, label: date === bank.date ? '今の残高' : '入力した残高', future: false }));
  // one point per day: the balance at the end of that day
  const byDay = new Map<string, Pt>();
  for (const e of events) {
    const date = e.date < bank.date ? bank.date : e.date;
    const prev = byDay.get(date);
    byDay.set(date, { date, bal: e.after, label: prev ? `${prev.label}・${e.label}` : e.label, future: true });
  }
  const pts = [...past, ...byDay.values()];
  if (pts.length < 2) return null;

  const d0 = pts[0].date, last = pts[pts.length - 1].date;
  const span = Math.max(1, diffDays(d0, last));
  const lo = Math.min(0, ...pts.map((p) => p.bal), ...events.map((e) => e.after)), hi = Math.max(1, ...pts.map((p) => p.bal));
  const x = (d: string) => L + (diffDays(d0, d) / span) * (W - L - R);
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const step = (list: Pt[]) => list.map((p, i) => (i === 0 ? `M${x(p.date)},${y(p.bal)}` : `H${x(p.date)}V${y(p.bal)}`)).join('');
  const fut = pts.slice(past.length - 1);
  const lowI = pts.reduce((m, p, i) => (p.bal < pts[m].bal ? i : m), 0);
  const cur = pts[Math.min(sel ?? lowI, pts.length - 1)];

  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    setSel(pts.reduce((m, p, i) => (Math.abs(x(p.date) - px) < Math.abs(x(pts[m].date) - px) ? i : m), 0));
  };
  const mid = addDays(d0, Math.round(span / 2));

  return (
    <div className="bal-chart">
      <p className="bal-read" aria-live="polite">
        <span>{fmtMDW(cur.date)}{sel == null && cur.bal === pts[lowI].bal ? ' いちばん少ない日' : ''}</span>
        <b className={cur.bal < 0 ? 'exp' : ''}>{yen(cur.bal)}</b>
        <small>{cur.label}</small>
      </p>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`残高の動き。いちばん少ないのは${fmtMDW(pts[lowI].date)}の${yen(pts[lowI].bal)}`}
        onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX)}>
        {lo < 0 && <rect x={L} y={y(0)} width={W - L - R} height={H - B - y(0)} className="bal-neg" />}
        {[hi, ...(lo < 0 ? [lo] : [])].map((v) => <line key={v} x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="bal-grid" />)}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="bal-zero" />
        {y(0) - y(hi) > 10 && <text x={L - 5} y={y(hi) + 3} textAnchor="end">{man(hi)}</text>}
        {(lo === 0 || y(lo) - y(0) > 10) && <text x={L - 5} y={y(0) + 3} textAnchor="end">0</text>}
        {lo < 0 && <text x={L - 5} y={y(lo) + 3} textAnchor="end">{man(lo)}</text>}
        <text x={L} y={H - 6}>{fmtMD(d0)}</text>
        {span >= 14 && <text x={x(mid)} y={H - 6} textAnchor="middle">{fmtMD(mid)}</text>}
        <text x={W - R} y={H - 6} textAnchor="end">{fmtMD(last)}</text>
        {past.length > 1 && <path d={step(past)} className="bal-line" />}
        {fut.length > 1 && <path d={step(fut)} className="bal-line dash" />}
        {pts.map((p, i) => <circle key={i} cx={x(p.date)} cy={y(p.bal)} r={p === cur ? 5.5 : 4} className={`bal-dot ${p.bal < 0 ? 'neg' : ''} ${p === cur ? 'on' : ''}`} />)}
      </svg>
      <p className="bal-key"><span><i />入力した残高</span><span><i className="dash" />これからの予定</span></p>
    </div>
  );
}
