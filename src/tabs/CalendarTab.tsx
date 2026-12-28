import { useMemo, useRef, useState } from 'react';
import { useApp } from '../state';
import { addMonths, daysInMonth, fmtLong, parse, ymd, yen } from '../lib/dates';
import { IconLeft, IconRight, IconSearch } from '../components/Icons';
import { TxRow } from '../components/TxRow';
import { Sheet } from '../components/Sheet';
import type { Transaction } from '../lib/types';
import { TxForm } from '../components/TxForm';
import { monthIncome } from '../lib/salary';
import { closingDateFor, monthOut, payDateForClosing } from '../lib/billing';
import { fmtMDW } from '../lib/dates';

const WD = ['日', '月', '火', '水', '木', '金', '土'];
const short = (n: number) => n.toLocaleString('ja-JP');

export function CalendarTab() {
  const { data, bills, deposits, todayStr, setTab, focusBill } = useApp();
  const [mode, setMode] = useState<'book' | 'shopify'>('book');
  const t = parse(todayStr);
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const [addDate, setAddDate] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const prefix = `${ym.y}-${String(ym.m).padStart(2, '0')}`;

  const month = useMemo(() => {
    // the calendar shows spending only; income is counted per deposit month in the totals
    const byDate = new Map<string, { exp: number; txs: Transaction[] }>();
    for (const tx of data.transactions) {
      if (!tx.date.startsWith(prefix) || tx.type !== 'expense') continue;
      const d = byDate.get(tx.date) ?? { exp: 0, txs: [] };
      d.exp += tx.amount;
      d.txs.push(tx);
      byDate.set(tx.date, d);
    }
    const inc = monthIncome(deposits, data.transactions, prefix);
    const exp = monthOut(bills, data.cards, data.transactions, prefix);
    const mBills = bills.filter((b) => b.payDate.startsWith(prefix) && b.amount !== 0);
    const maxExp = Math.max(0, ...[...byDate.values()].map((v) => v.exp));
    return { byDate, inc, exp, mBills, maxExp };
  }, [data.transactions, data.cards, bills, deposits, prefix]);

  // Shopify view: pay per work day from 勤務ノート
  const shop = useMemo(() => {
    const job = data.jobs.find((j) => j.auto);
    const days = new Map(data.shopifyDays.filter((d) => d.date.startsWith(prefix)).map((d) => [d.date, d]));
    const total = [...days.values()].reduce((s, d) => s + d.amount, 0);
    const minutes = [...days.values()].reduce((s, d) => s + d.regularMinutes + d.nightMinutes, 0);
    const max = Math.max(0, ...[...days.values()].map((d) => d.amount));
    const payDates = job ? [...new Set([...days.keys()].map((date) => payDateForClosing(job, closingDateFor(job, date))))].sort() : [];
    const deps = payDates.map((p) => deposits.find((d) => d.job.id === job?.id && d.payDate === p)).filter(Boolean);
    return { job, days, total, minutes, max, deps };
  }, [data.jobs, data.shopifyDays, deposits, prefix]);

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
    const s = mode === 'shopify' ? new Set<string>(shop.days.keys()) : new Set<string>([...month.byDate.keys(), ...month.mBills.map((b) => b.payDate)]);
    return [...s].sort().reverse();
  }, [month, shop, mode, selected]);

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
        <div className="segmented glass cal-mode" role="tablist">
          <span className="seg-thumb" style={{ transform: mode === 'shopify' ? 'translateX(100%)' : 'none' }} />
          <button role="tab" aria-selected={mode === 'book'} className={mode === 'book' ? 'on' : ''} onClick={() => { setMode('book'); setSelected(null); }}>家計簿</button>
          <button role="tab" aria-selected={mode === 'shopify'} className={mode === 'shopify' ? 'on' : ''} onClick={() => { setMode('shopify'); setSelected(null); }}>Shopify給料</button>
        </div>
        <section className="calendar glass">
          <div className="cal-head">{WD.map((w, i) => <span key={w} className={i === 0 ? 'sun' : i === 6 ? 'sat' : ''}>{w}</span>)}</div>
          <div className="cal-grid">
            {cells.map((c) => {
              const d = month.byDate.get(c.date);
              const sd = c.out ? undefined : shop.days.get(c.date);
              const cb = c.out || mode === 'shopify' ? [] : month.mBills.filter((b) => b.payDate === c.date);
              const lv = c.out ? '' : mode === 'shopify'
                ? (sd && shop.max > 0 ? `slv${Math.min(4, Math.ceil((sd.amount / shop.max) * 4))}` : '')
                : (d && d.exp > 0 && month.maxExp > 0 ? `lv${Math.min(4, Math.ceil((d.exp / month.maxExp) * 4))}` : '');
              return (
                <button key={c.date} className={`cell ${lv} ${c.out ? 'out' : ''} ${c.date === todayStr ? 'today' : ''} ${selected === c.date ? 'sel' : ''}`}
                  onClick={() => (c.out ? move(c.date < prefix ? -1 : 1) : pick(c.date))}>
                  <span className={`num ${c.wd === 0 ? 'sun' : c.wd === 6 ? 'sat' : ''}`}>{c.day}</span>
                  {cb.length > 0 && (
                    <span className="marks">
                      {cb.map((b) => <i key={b.card.id} className="mark card" style={{ background: b.card.color }} title={`${b.card.name} 引き落とし`} />)}
                    </span>
                  )}
                  {mode === 'book' && !c.out && (d || cb.length > 0) && (
                    <span className="sums">
                      {cb.length > 0 && <span className="bill-sum">{short(cb.reduce((s, b) => s + b.amount, 0))}</span>}
                      {d && <span className="exp">{short(d.exp)}</span>}
                    </span>
                  )}
                  {mode === 'shopify' && sd && <span className="sums"><span className="exp">{short(sd.amount)}</span></span>}
                </button>
              );
            })}
          </div>
        </section>

        {mode === 'book' ? (
          <section className="totals glass">
            <div><small>収入（振込）</small><b className="inc">{yen(month.inc)}</b></div>
            <div><small>支払い</small><b className="exp">{yen(month.exp)}</b></div>
            <div><small>差し引き</small><b className={month.inc - month.exp < 0 ? 'exp' : ''}>{yen(month.inc - month.exp)}</b></div>
          </section>
        ) : (
          <section className="totals glass">
            <div><small>勤務日数</small><b>{shop.days.size}日</b></div>
            <div><small>勤務時間</small><b>{shop.minutes ? `${Math.floor(shop.minutes / 60)}h${String(shop.minutes % 60).padStart(2, '0')}` : '—'}</b></div>
            <div><small>この月の給料</small><b className="inc">{yen(shop.total)}</b></div>
          </section>
        )}
        {mode === 'shopify' && shop.deps.map((dp) => dp && (
          <p key={dp.payDate} className="shop-pay glass">{fmtMDW(dp.payDate)} 振込：<b>{yen(dp.amount)}</b> <small>{dp.confirmed ? '実績' : '見込み'}（{dp.start.slice(5).replace('-', '/')}〜{dp.closing.slice(5).replace('-', '/')}分）</small></p>
        ))}
        {mode === 'shopify' && !data.shopifyDays.length && <p className="empty glass">勤務ノートとの連携（設定）でログインすると、勤務した日ごとの給料が出ます</p>}

        <section className="day-list">
          {mode === 'book' && !selected && listDates.length === 0 && <p className="empty glass">この月の記録はまだありません</p>}
          {mode === 'shopify' && listDates.map((date) => {
            const sd = shop.days.get(date);
            const m = sd ? sd.regularMinutes + sd.nightMinutes : 0;
            return (
              <div key={date} className={`day glass ${selected === date ? 'sel' : ''}`}>
                <h3 className="day-head"><span>{fmtLong(date)}</span></h3>
                {sd ? (
                  <div className="tx-row income">
                    <span className="tx-main"><span className="tx-cat">Shopify</span>{m > 0 && <span className="tx-memo">（{Math.floor(m / 60)}h{String(m % 60).padStart(2, '0')}{sd.nightMinutes ? `・深夜${Math.floor(sd.nightMinutes / 60)}h${String(sd.nightMinutes % 60).padStart(2, '0')}` : ''}）</span>}</span>
                    <span className="tx-amount">{yen(sd.amount)}</span>
                  </div>
                ) : <p className="day-empty">勤務はありません</p>}
              </div>
            );
          })}
          {mode === 'book' && listDates.map((date) => {
            const d = month.byDate.get(date);
            const db = month.mBills.filter((b) => b.payDate === date);
            const txs = (d?.txs ?? []).slice().sort((a, b) => b.createdAt - a.createdAt);
            return (
              <div key={date} id={`day-${date}`} className={`day glass ${selected === date ? 'sel' : ''}`}>
                <h3 className="day-head">
                  <span>{fmtLong(date)}</span>
                  {selected === date && <button className="add-day" onClick={() => setAddDate(date)}>＋ この日に追加</button>}
                </h3>
                {selected === date && !d && db.length === 0 && <p className="day-empty">記録はありません</p>}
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

      <Sheet open={!!addDate} onClose={() => setAddDate(null)} title={addDate ? `${fmtLong(addDate)}に追加` : ''}>
        {addDate && <TxForm key={addDate} defaultDate={addDate} fixedType="expense" onDone={() => setAddDate(null)} />}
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
