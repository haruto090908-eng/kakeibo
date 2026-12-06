import { useMemo, useRef, useState } from 'react';
import { useApp } from '../state';
import { addMonths, daysInMonth, fmtLong, parse, ymd, yen } from '../lib/dates';
import { IconLeft, IconRight, IconSearch } from '../components/Icons';
import { TxRow } from '../components/TxRow';
import { Sheet } from '../components/Sheet';
import { Upcoming } from '../components/Upcoming';
import type { Transaction } from '../lib/types';
import type { Payday } from '../lib/billing';
import { PaydaySheet } from '../components/PaydaySheet';
import { TxForm } from '../components/TxForm';

const WD = ['日', '月', '火', '水', '木', '金', '土'];
const short = (n: number) => n.toLocaleString('ja-JP');

export function CalendarTab() {
  const { data, bills, paydays, todayStr, setTab, focusBill } = useApp();
  const t = parse(todayStr);
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const [payday, setPayday] = useState<Payday | null>(null);
  const [addDate, setAddDate] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const prefix = `${ym.y}-${String(ym.m).padStart(2, '0')}`;

  const month = useMemo(() => {
    const byDate = new Map<string, { inc: number; exp: number; txs: Transaction[] }>();
    let inc = 0, exp = 0;
    for (const tx of data.transactions) {
      if (!tx.date.startsWith(prefix)) continue;
      const d = byDate.get(tx.date) ?? { inc: 0, exp: 0, txs: [] };
      if (tx.type === 'income') { d.inc += tx.amount; inc += tx.amount; } else { d.exp += tx.amount; exp += tx.amount; }
      d.txs.push(tx);
      byDate.set(tx.date, d);
    }
    const mBills = bills.filter((b) => b.payDate.startsWith(prefix));
    const mPays = paydays.filter((p) => p.payDate.startsWith(prefix));
    const maxExp = Math.max(0, ...[...byDate.values()].map((v) => v.exp));
    return { byDate, inc, exp, mBills, mPays, maxExp };
  }, [data.transactions, bills, paydays, prefix]);

  const cells = useMemo(() => {
    const first = new Date(ym.y, ym.m - 1, 1).getDay();
    const dim = daysInMonth(ym.y, ym.m);
    const weeks = Math.ceil((first + dim) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const dt = new Date(ym.y, ym.m - 1, 1 - first + i);
      return { date: ymd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()), day: dt.getDate(), out: dt.getMonth() + 1 !== ym.m, wd: i % 7 };
    });
  }, [ym]);

  const listDates = useMemo(() => {
    if (selected) return [selected];
    const s = new Set<string>([...month.byDate.keys(), ...month.mBills.map((b) => b.payDate), ...month.mPays.map((p) => p.payDate)]);
    return [...s].sort().reverse();
  }, [month, selected]);

  const move = (n: number) => { setYm((v) => addMonths(v.y, v.m, n)); setSelected(null); listRef.current?.scrollTo({ top: 0 }); };
  // tap a day: show only that day below (no scrolling); tap it again: back to the whole month
  const pick = (date: string) => setSelected((cur) => (cur === date ? null : date));

  const results = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return [];
    return data.transactions.filter((tx) => {
      const c = data.categories.find((x) => x.id === tx.categoryId)?.name ?? '';
      const card = data.cards.find((x) => x.id === tx.method)?.name ?? '';
      return `${c} ${tx.memo} ${card} ${tx.amount}`.toLowerCase().includes(k);
    }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200);
  }, [q, data]);

  return (
    <div className="page">
      <header className="topbar glass tint cal-top">
        <span className="cal-side" />
        <div className="month-nav">
          <button className="glass-btn icon ghost" onClick={() => move(-1)} aria-label="前の月"><IconLeft /></button>
          <h1 className="month-title">{ym.y}年{String(ym.m).padStart(2, '0')}月</h1>
          <button className="glass-btn icon ghost" onClick={() => move(1)} aria-label="次の月"><IconRight /></button>
        </div>
        <span className="cal-side"><button className="glass-btn icon search" onClick={() => setSearch(true)} aria-label="検索"><IconSearch /></button></span>
      </header>

      <div className="content cal-content" ref={listRef}>
        <Upcoming days={3} />
        <section className="calendar glass">
          <div className="cal-head">{WD.map((w, i) => <span key={w} className={i === 0 ? 'sun' : i === 6 ? 'sat' : ''}>{w}</span>)}</div>
          <div className="cal-grid">
            {cells.map((c) => {
              const d = month.byDate.get(c.date);
              const cb = c.out ? [] : month.mBills.filter((b) => b.payDate === c.date);
              const pd = c.out ? undefined : month.mPays.find((p) => p.payDate === c.date);
              return (
                <button key={c.date} className={`cell ${!c.out && d && d.exp > 0 && month.maxExp > 0 ? `lv${Math.min(4, Math.ceil((d.exp / month.maxExp) * 4))}` : ''} ${c.out ? 'out' : ''} ${c.date === todayStr ? 'today' : ''} ${selected === c.date ? 'sel' : ''}`}
                  onClick={() => (c.out ? move(c.date < prefix ? -1 : 1) : pick(c.date))}>
                  <span className={`num ${c.wd === 0 ? 'sun' : c.wd === 6 ? 'sat' : ''}`}>{c.day}</span>
                  {!c.out && (cb.length > 0 || pd) && (
                    <span className="marks">
                      {pd && <i className="mark pay" title="給料日">給</i>}
                      {cb.map((b) => <i key={b.card.id} className="mark card" style={{ background: b.card.color }} title={`${b.card.name} 引き落とし`} />)}
                    </span>
                  )}
                  {!c.out && d && (
                    <span className="sums">
                      {d.inc !== 0 && <span className="inc">{short(d.inc)}</span>}
                      {d.exp !== 0 && <span className="exp">{short(d.exp)}</span>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="totals glass">
          <div><small>収入</small><b className="inc">{yen(month.inc)}</b></div>
          <div><small>支出</small><b className="exp">{yen(month.exp)}</b></div>
          <div><small>合計</small><b className={month.inc - month.exp < 0 ? 'exp' : ''}>{yen(month.inc - month.exp)}</b></div>
        </section>

        <section className="day-list">
          {!selected && listDates.length === 0 && <p className="empty glass">この月の記録はまだありません</p>}
          {listDates.map((date) => {
            const d = month.byDate.get(date);
            const db = month.mBills.filter((b) => b.payDate === date);
            const pd = month.mPays.find((p) => p.payDate === date);
            const txs = (d?.txs ?? []).slice().sort((a, b) => (a.type === b.type ? b.createdAt - a.createdAt : a.type === 'income' ? -1 : 1));
            return (
              <div key={date} id={`day-${date}`} className={`day glass ${selected === date ? 'sel' : ''}`}>
                <h3 className="day-head">
                  <span>{fmtLong(date)}</span>
                  {selected === date && <button className="add-day" onClick={() => setAddDate(date)}>＋ この日に追加</button>}
                </h3>
                {selected === date && !d && !pd && db.length === 0 && <p className="day-empty">記録はありません</p>}
                {pd && (
                  <button className="event-row ev-pay" onClick={() => setPayday(pd)}>
                    <i className="mark pay">給</i>
                    <span>Shopify 給料日 <small>{pd.hasAdjust ? '確定' : '見込み・タップで振込額を入力'}</small></span>
                    <b>{yen(pd.estimate + pd.adjust)}</b>
                  </button>
                )}
                {db.map((b) => (
                  <button key={b.card.id} className="event-row ev-bill" onClick={() => { focusBill(`${b.card.id}|${b.payDate}`); setTab('payments'); }}>
                    <i className="mark card" style={{ background: b.card.color }} />
                    <span>{b.card.name} 引き落とし <small>{b.status === 'confirmed' ? '確定' : '利用中'}</small></span>
                    <b>{yen(b.amount)}</b>
                  </button>
                ))}
                {txs.map((tx) => <TxRow key={tx.id} t={tx} />)}
              </div>
            );
          })}
        </section>
      </div>

      <PaydaySheet payday={payday} onClose={() => setPayday(null)} />
      <Sheet open={!!addDate} onClose={() => setAddDate(null)} title={addDate ? `${fmtLong(addDate)}に追加` : ''}>
        {addDate && <TxForm key={addDate} defaultDate={addDate} onDone={() => setAddDate(null)} />}
      </Sheet>
      <Sheet open={search} onClose={() => setSearch(false)} title="検索">
        <input className="search-input" autoFocus placeholder="カテゴリー・メモ・カード・金額" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="search-results">
          {q.trim() && results.length === 0 && <p className="hint">見つかりませんでした</p>}
          {results.map((tx) => <TxRow key={tx.id} t={tx} showDate={tx.date.replace(/-/g, '/')} />)}
        </div>
      </Sheet>
    </div>
  );
}
