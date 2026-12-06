import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state';
import type { Bill } from '../lib/billing';
import { addMonths, diffDays, fmtMD, fmtMDW, parse, yen } from '../lib/dates';
import { Sheet } from '../components/Sheet';
import { TxRow } from '../components/TxRow';
import { IconChevron } from '../components/Icons';
import { BankCheck } from '../components/BankCheck';

const keyOf = (b: Bill) => `${b.card.id}|${b.payDate}`;

export function PaymentsTab() {
  const { data, bills, todayStr, billFocus, focusBill } = useApp();
  const [filter, setFilter] = useState<string>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => { if (billFocus) { setOpenKey(billFocus); focusBill(null); } }, [billFocus, focusBill]);

  const shown = bills.filter((b) => filter === 'all' || b.card.id === filter);
  const upcoming = shown.filter((b) => b.payDate >= todayStr);
  const past = shown.filter((b) => b.payDate < todayStr).reverse();
  const next = upcoming[0];
  const nextDay = next ? upcoming.filter((b) => b.payDate === next.payDate) : [];
  const t = parse(todayStr);
  const nm = addMonths(t.y, t.m, 1);
  const nmKey = `${nm.y}-${String(nm.m).padStart(2, '0')}`;
  const thisKey = todayStr.slice(0, 7);
  const sumMonth = (k: string) => shown.filter((b) => b.payDate.startsWith(k)).reduce((s, b) => s + b.amount, 0);
  const remainThisMonth = upcoming.filter((b) => b.payDate.startsWith(thisKey)).reduce((s, b) => s + b.amount, 0);

  const pastByMonth = useMemo(() => {
    const m = new Map<string, Bill[]>();
    for (const b of past) { const k = b.payDate.slice(0, 7); m.set(k, [...(m.get(k) ?? []), b]); }
    return [...m.entries()];
  }, [past]);

  const open = bills.find((b) => keyOf(b) === openKey) ?? null;

  return (
    <div className="page">
      <div className="content no-bar">
        <h1 className="page-title">支払い</h1>
        <div className="chips filter">
          <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>すべて</button>
          {data.cards.map((c) => (
            <button key={c.id} className={`chip ${filter === c.id ? 'on' : ''}`} onClick={() => setFilter(c.id)}>
              <i className="dot" style={{ background: c.color }} />{c.name.replace('カード', '')}
            </button>
          ))}
        </div>

        <section className="hero glass">
          {next ? (
            <>
              <small>次の引き落とし</small>
              <div className="hero-main">
                <span className="hero-date">{fmtMDW(next.payDate)}</span>
                <span className="hero-left">{diffDays(todayStr, next.payDate) === 0 ? '今日' : `あと${diffDays(todayStr, next.payDate)}日`}</span>
              </div>
              <b className="hero-amount">{yen(nextDay.reduce((s, b) => s + b.amount, 0))}</b>
              <p className="hero-cards">{nextDay.map((b) => b.card.name).join('・')}</p>
            </>
          ) : <p className="hint">予定されている引き落としはありません</p>}
          <div className="hero-sub">
            <div><small>今月の残り</small><b>{yen(remainThisMonth)}</b></div>
            <div><small>来月（{nm.m}月）の合計</small><b>{yen(sumMonth(nmKey))}</b></div>
          </div>
        </section>

        <BankCheck />

        <h2 className="section-title">引き落とし予定</h2>
        {upcoming.length === 0 && <p className="empty glass">カードでの支出を入力すると、ここに予定が出ます</p>}
        <div className="bill-list">
          {upcoming.map((b) => <BillRow key={keyOf(b)} b={b} onOpen={() => setOpenKey(keyOf(b))} />)}
        </div>

        {past.length > 0 && (
          <>
            <button className="section-title toggle" onClick={() => setShowPast((v) => !v)}>
              過去の引き落とし <span className={showPast ? 'rot' : ''}><IconChevron /></span>
            </button>
            {showPast && pastByMonth.map(([k, list]) => (
              <div key={k} className="past-month">
                <h3>{k.replace('-', '年')}月 <span>{yen(list.reduce((s, b) => s + b.amount, 0))}</span></h3>
                <div className="bill-list">{list.map((b) => <BillRow key={keyOf(b)} b={b} past onOpen={() => setOpenKey(keyOf(b))} />)}</div>
              </div>
            ))}
          </>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpenKey(null)} title={open ? `${open.card.name}` : ''}>
        {open && (
          <>
            <div className="bill-detail-head">
              <div><small>支払日</small><b>{fmtMDW(open.payDate)}</b></div>
              <div><small>対象期間</small><b>{fmtMD(open.start)}〜{fmtMD(open.closing)}</b></div>
              <div><small>金額</small><b className="exp">{yen(open.amount)}</b></div>
            </div>
            <p className="hint">{open.status === 'confirmed' ? '締め日を過ぎたので金額は確定です。' : `${fmtMD(open.closing)}の締め日までは、使うと金額が増えます。`}</p>
            <div className="bill-items">{open.items.map((t) => <TxRow key={t.id} t={t} showDate={fmtMD(t.date)} />)}</div>
          </>
        )}
      </Sheet>
    </div>
  );
}

function BillRow({ b, onOpen, past }: { b: Bill; onOpen: () => void; past?: boolean }) {
  return (
    <button className={`bill glass ${past ? 'past' : ''}`} onClick={onOpen} style={{ ['--card' as string]: b.card.color }}>
      <span className="bill-date"><b>{fmtMD(b.payDate)}</b><small>{fmtMDW(b.payDate).slice(-3)}</small></span>
      <span className="bill-card"><i className="dot" style={{ background: b.card.color }} />{b.card.name}<small>{fmtMD(b.start)}〜{fmtMD(b.closing)}・{b.items.length}件</small></span>
      <span className="bill-amt"><b>{yen(b.amount)}</b><em className={`tag ${b.status}`}>{past ? '支払済' : b.status === 'confirmed' ? '確定' : '利用中'}</em></span>
    </button>
  );
}
