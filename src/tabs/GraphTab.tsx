import { useMemo, useState } from 'react';
import { useApp } from '../state';
import { addMonths, parse, yen } from '../lib/dates';
import { IconLeft, IconRight } from '../components/Icons';
import { monthIncome } from '../lib/salary';
import { monthOut } from '../lib/billing';

const mk = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

export function GraphTab() {
  const { data, bills, deposits, todayStr } = useApp();
  const t = parse(todayStr);
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const key = mk(ym.y, ym.m);

  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const tx of data.transactions) if (tx.type === 'expense' && tx.date.startsWith(key)) m.set(tx.categoryId, (m.get(tx.categoryId) ?? 0) + tx.amount);
    return [...m.entries()].map(([id, v]) => {
      const c = data.categories.find((x) => x.id === id);
      return { id, name: c?.name ?? '未分類', color: c?.color ?? '#999', v };
    }).sort((a, b) => b.v - a.v);
  }, [data, key]);
  const total = byCat.reduce((s, c) => s + c.v, 0);

  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const p = addMonths(ym.y, ym.m, i - 5); const k = mk(p.y, p.m);
    const inc = monthIncome(deposits, data.transactions, k);
    const exp = monthOut(bills, data.cards, data.transactions, k);
    return { k, label: `${p.m}月`, inc, exp };
  }), [data.transactions, data.cards, bills, deposits, ym]);
  const maxM = Math.max(1, ...months.flatMap((m) => [m.inc, m.exp]));

  const cardBills = useMemo(() => data.cards.map((c) => ({
    c, v: bills.filter((b) => b.card.id === c.id && b.payDate.startsWith(key)).reduce((s, b) => s + b.amount, 0),
  })), [data.cards, bills, key]);
  const maxC = Math.max(1, ...cardBills.map((x) => x.v));

  // donut
  const R = 70, C = 2 * Math.PI * R;
  let acc = 0;

  return (
    <div className="page">
      <header className="topbar glass tint cal-top">
        <span className="cal-side" />
        <div className="month-nav">
        <button className="glass-btn icon ghost" onClick={() => setYm((v) => addMonths(v.y, v.m, -1))} aria-label="前の月"><IconLeft /></button>
        <h1 className="month-title">{ym.y}年{String(ym.m).padStart(2, '0')}月</h1>
        <button className="glass-btn icon ghost" onClick={() => setYm((v) => addMonths(v.y, v.m, 1))} aria-label="次の月"><IconRight /></button>
        </div>
        <span className="cal-side" />
      </header>
      <div className="content">
        <section className="chart glass">
          <h2>カテゴリー別の支出</h2>
          {total === 0 ? <p className="hint">この月の支出はまだありません</p> : (
            <div className="donut-wrap">
              <svg viewBox="0 0 200 200" className="donut" role="img" aria-label={`支出合計 ${yen(total)}`}>
                <circle cx="100" cy="100" r={R} fill="none" stroke="var(--track)" strokeWidth="26" />
                {byCat.map((c) => {
                  const len = (c.v / total) * C; const gap = byCat.length > 1 ? 2 : 0;
                  const el = <circle key={c.id} cx="100" cy="100" r={R} fill="none" stroke={c.color} strokeWidth="26"
                    strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 100 100)"><title>{`${c.name} ${yen(c.v)}`}</title></circle>;
                  acc += len; return el;
                })}
                <text x="100" y="94" textAnchor="middle" className="donut-label">支出</text>
                <text x="100" y="118" textAnchor="middle" className="donut-total">{total.toLocaleString('ja-JP')}</text>
              </svg>
              <ul className="legend">
                {byCat.map((c) => (
                  <li key={c.id}><i style={{ background: c.color }} /><span>{c.name}</span><b>{yen(c.v)}</b><small>{Math.round((c.v / total) * 100)}%</small></li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="chart glass">
          <h2>収支の推移 <small className="legend-inline"><i className="inc-bg" />収入 <i className="exp-bg" />支払い</small></h2>
          <div className="bars">
            {months.map((m) => (
              <div key={m.k} className={`bar-col ${m.k === key ? 'cur' : ''}`}>
                <div className="bar-pair">
                  <span className="bar inc-bg" style={{ height: `${(m.inc / maxM) * 100}%` }} title={`収入 ${yen(m.inc)}`} />
                  <span className="bar exp-bg" style={{ height: `${(m.exp / maxM) * 100}%` }} title={`支払い ${yen(m.exp)}`} />
                </div>
                <small>{m.label}</small>
                <small className={m.inc - m.exp < 0 ? 'exp' : 'inc'}>{(m.inc - m.exp).toLocaleString('ja-JP')}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="chart glass">
          <h2>カード別の引き落とし（{ym.m}月）</h2>
          <div className="hbars">
            {cardBills.map(({ c, v }) => (
              <div key={c.id} className="hbar">
                <span className="hbar-name">{c.name}</span>
                <span className="hbar-track"><span style={{ width: `${(v / maxC) * 100}%`, background: c.color }} /></span>
                <b>{yen(v)}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
