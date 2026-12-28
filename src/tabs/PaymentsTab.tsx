import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state';
import { billKey, closingForPayDate, nextPayDates, type Bill } from '../lib/billing';
import { checkBalance } from '../lib/check';
import type { BillInput, Card } from '../lib/types';
import { diffDays, fmtMD, fmtMDW, yen } from '../lib/dates';
import { Sheet } from '../components/Sheet';
import { TxRow } from '../components/TxRow';
import { IconChevron } from '../components/Icons';
import { BalanceChart } from '../components/BalanceChart';

const digits = (s: string) => s.replace(/[^\d]/g, '');
const shortName = (c: Card) => c.name.replace('カード', '');

/** Money input that keeps "empty" and "0" apart. The ± button is there because the iPhone number pad has no minus key. */
function YenInput({ value, onChange, label, placeholder }: { value: number | undefined; onChange: (v: number | undefined) => void; label: string; placeholder: string }) {
  const [minusFirst, setMinusFirst] = useState(false);   // minus chosen before any digit
  const ref = useRef<HTMLInputElement>(null);
  const blank = !value;
  const neg = blank ? minusFirst : value < 0;
  const type = (text: string) => {
    const v = digits(text), minus = /[-−ー－]/.test(text);
    setMinusFirst(minus);
    onChange(v === '' ? undefined : minus && Number(v) ? -Number(v) : Number(v));
  };
  const flip = () => {
    if (blank) { setMinusFirst(!neg); if (value === 0) onChange(undefined); }
    else { setMinusFirst(!neg); onChange(-value); }
    ref.current?.focus();
  };
  return (
    <span className="yen-input">
      <button type="button" className={`sign-btn ${neg ? 'on' : ''}`} aria-label={`${label}をマイナスにする`} aria-pressed={neg}
        onPointerDown={(e) => e.preventDefault()} onClick={flip}>±</button>
      <input ref={ref} inputMode="numeric" aria-label={label} placeholder={placeholder} className={neg ? 'exp' : ''}
        value={blank && neg ? '-' : value == null ? '' : value.toLocaleString('ja-JP')} onChange={(e) => type(e.target.value)} />
      <b>円</b>
    </span>
  );
}

/** Main screen: type the balance and each card's bill, see how the balance moves. */
export function PaymentsTab() {
  const { data, setData, bills, deposits, todayStr, billFocus, focusBill } = useApp();
  const bank = data.bank;
  const [turn, setTurn] = useState<0 | 1>(0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [emptyBal, setEmptyBal] = useState(false);

  useEffect(() => { if (billFocus) { setOpenKey(billFocus); focusBill(null); } }, [billFocus, focusBill]);

  const setBalance = (v: number | undefined) => {
    setEmptyBal(v == null);          // cleared while retyping: keep the old balance until a digit arrives
    if (v == null) return;
    setData((d) => ({
      ...d,
      bank: { buffer: d.bank?.buffer ?? 10000, balance: v, date: todayStr },
      bankHistory: { ...(d.bank ? { [d.bank.date]: d.bank.balance } : {}), ...d.bankHistory, [todayStr]: v },
    }));
  };
  const setBuffer = (v: number | undefined) => setData((d) => (d.bank ? { ...d, bank: { ...d.bank, buffer: v ?? 0 } } : d));
  const patchBill = (key: string, patch: Partial<BillInput>) => setData((d) => ({ ...d, billInputs: { ...d.billInputs, [key]: { ...d.billInputs?.[key], ...patch } } }));
  const setBill = (key: string, amount: number | undefined) => patchBill(key, { amount, date: amount == null ? undefined : todayStr });

  const byKey = useMemo(() => new Map(bills.map((b) => [billKey(b.card.id, b.payDate), b])), [bills]);
  const slots = useMemo(() => data.cards.map((card) => ({ card, dates: nextPayDates(card, todayStr, 2) })), [data.cards, todayStr]);
  const rows = slots.map(({ card, dates }) => ({ card, payDate: dates[turn] })).sort((a, b) => a.payDate.localeCompare(b.payDate));
  const total = rows.reduce((s, r) => s + (byKey.get(billKey(r.card.id, r.payDate))?.amount ?? 0), 0);
  const missing = slots.filter(({ card, dates }) => !byKey.has(billKey(card.id, dates[0]))).map(({ card }) => shortName(card));

  const r = useMemo(() => (bank ? checkBalance(bank, bills, deposits, data.transactions) : null), [bank, bills, deposits, data.transactions]);
  const stale = bank ? diffDays(bank.date, todayStr) : 0;
  const paidNow = bank ? bills.filter((b) => b.paid && Math.abs(diffDays(b.payDate, bank.date)) <= 5) : [];

  const pastByMonth = useMemo(() => {
    const m = new Map<string, Bill[]>();
    for (const b of bills.filter((x) => x.payDate < todayStr).reverse()) { const k = b.payDate.slice(0, 7); m.set(k, [...(m.get(k) ?? []), b]); }
    return [...m.entries()];
  }, [bills, todayStr]);

  const open = openKey ? byKey.get(openKey) ?? null : null;

  return (
    <div className="page">
      <div className="content no-bar">
        <h1 className="page-title">残高</h1>

        <section className="bank glass">
          <div className="bank-head">
            <h2>今の銀行残高</h2>
            {bank && <small>{stale === 0 ? '今日' : fmtMD(bank.date)}時点</small>}
          </div>
          <div className="big-yen"><YenInput label="今の銀行残高" placeholder="残高を入力" value={emptyBal ? undefined : bank?.balance} onChange={setBalance} /></div>
          {bank && stale >= 1 && (
            <button className="link-btn" onClick={() => setBalance(bank.balance)}>残高は変わっていない（今日の残高にする）</button>
          )}
          {!r && <p className="hint">残高と、下のカードごとの請求額を入れると、これからの残高の動きがわかります。</p>}
          {r && <Verdict r={r} buffer={bank!.buffer} missing={missing} />}
        </section>

        <section className="bank glass">
          <div className="bank-head">
            <h2>カードの請求額</h2>
            <small>合計 <b>{yen(total)}</b></small>
          </div>
          <div className="segmented turn" role="tablist">
            <span className="seg-thumb" style={{ transform: turn ? 'translateX(100%)' : 'none' }} />
            <button role="tab" aria-selected={turn === 0} className={turn === 0 ? 'on' : ''} onClick={() => setTurn(0)}>次の引き落とし</button>
            <button role="tab" aria-selected={turn === 1} className={turn === 1 ? 'on' : ''} onClick={() => setTurn(1)}>その次</button>
          </div>
          <div className="slots">
            {rows.map(({ card, payDate }) => {
              const key = billKey(card.id, payDate);
              const b = byKey.get(key);
              const closing = closingForPayDate(card, payDate);
              const outdated = !!b?.typedOn && b.typedOn <= closing && closing < todayStr;
              const note = outdated ? `${fmtMD(closing)}に締まりました。金額を確認してください`
                : b?.typedOn ? `${b.typedOn === todayStr ? '今日' : fmtMD(b.typedOn)}入力・${b.status === 'confirmed' ? '確定' : `${fmtMD(closing)}締めまで増えるかも`}`
                : b ? `明細の合計（${b.items.length}件）・${b.status === 'confirmed' ? '確定' : '利用中'}`
                : `未入力・${fmtMD(closing)}締め`;
              return (
                <div key={key} className="slot" style={{ ['--card' as string]: card.color }}>
                  <button className="slot-name" onClick={() => b && setOpenKey(key)} disabled={!b}>
                    <b>{shortName(card)}</b><span>{fmtMDW(payDate)}</span>
                  </button>
                  <YenInput label={`${card.name} ${fmtMD(payDate)}の請求額`} placeholder={b && b.typedOn == null ? b.itemsTotal.toLocaleString('ja-JP') : '未入力'}
                    value={data.billInputs?.[key]?.amount} onChange={(v) => setBill(key, v)} />
                  <small className={outdated ? 'warn-text' : ''}>{note}
                    {outdated && <button className="mini-btn" onClick={() => setBill(key, b!.amount)}>この額で確定</button>}
                  </small>
                </div>
              );
            })}
          </div>
          <p className="hint">カード会社のアプリに出ている金額をそのまま入れてください。使っていないカードは 0 を入れます。</p>
        </section>

        {r && bank && (
          <section className="bank glass">
            <div className="bank-head"><h2>残高の動き</h2></div>
            <BalanceChart history={data.bankHistory ?? {}} bank={bank} events={r.events} />
            {r.events.length === 0 && <p className="hint">これからの引き落としと入金の予定はまだありません。</p>}
            {r.events.length > 0 && (
              <div className="flow">
                <div className="flow-row start"><span>{fmtMD(bank.date)}</span><span>今の残高</span><b>{yen(bank.balance)}</b></div>
                {r.events.map((e, i) => (
                  <div key={i} className={`flow-row ${e.after < 0 ? 'neg' : e.after < bank.buffer ? 'low' : ''}`}>
                    <span>{fmtMD(e.date)}</span>
                    <span className="flow-label">{e.color && <i className="dot" style={{ background: e.color }} />}{e.label.replace(' 引き落とし', '').replace('カード', '').replace(' 給料', '')}{e.estimated && <em className="tag est">{e.amount > 0 ? '見込み' : '未確定'}</em>}</span>
                    <span className={`flow-amt ${e.amount < 0 ? 'exp' : 'inc'}`}>{e.amount > 0 ? '+' : ''}{e.amount.toLocaleString('ja-JP')}</span>
                    <b>{yen(e.after)}</b>
                    {e.billKey && e.date <= bank.date && (
                      <button className="mini-btn flow-paid" onClick={() => patchBill(e.billKey!, { paid: true })}>もう引き落とされた（今の残高に反映済み）</button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {paidNow.map((b) => (
              <p key={billKey(b.card.id, b.payDate)} className="hint">{fmtMD(b.payDate)} {shortName(b.card)} は引き落とし済み <button className="mini-btn" onClick={() => patchBill(billKey(b.card.id, b.payDate), { paid: undefined })}>戻す</button></p>
            ))}
            <label className="bank-buffer">
              <span>残しておきたい額</span>
              <input inputMode="numeric" value={bank.buffer.toLocaleString('ja-JP')} onChange={(e) => setBuffer(Number(digits(e.target.value) || 0))} aria-label="残しておきたい額" />
              <span>円</span>
            </label>
            <p className="hint">カードの引き落としと給料の振込が、すべてこの口座で行われる前提です。現金の引き出しなどは含みません。</p>
          </section>
        )}

        {pastByMonth.length > 0 && (
          <>
            <button className="section-title toggle" onClick={() => setShowPast((v) => !v)}>
              過去の引き落とし <span className={showPast ? 'rot' : ''}><IconChevron /></span>
            </button>
            {showPast && pastByMonth.map(([k, list]) => (
              <div key={k} className="past-month">
                <h3>{k.replace('-', '年')}月 <span>{yen(list.reduce((s, b) => s + b.amount, 0))}</span></h3>
                <div className="bill-list">{list.map((b) => <BillRow key={b.card.id + b.payDate} b={b} onOpen={() => setOpenKey(billKey(b.card.id, b.payDate))} />)}</div>
              </div>
            ))}
          </>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpenKey(null)} title={open?.card.name ?? ''}>
        {open && (
          <>
            <div className="bill-detail-head">
              <div><small>支払日</small><b>{fmtMDW(open.payDate)}</b></div>
              <div><small>対象期間</small><b>{fmtMD(open.start)}〜{fmtMD(open.closing)}</b></div>
              <div><small>金額</small><b className="exp">{yen(open.amount)}</b></div>
            </div>
            {open.typedOn && open.items.length > 0 && (
              <p className="hint">入力した請求額を使っています（下の明細の合計は {yen(open.itemsTotal)}）。 <button className="mini-btn" onClick={() => setBill(openKey!, undefined)}>明細の合計に戻す</button></p>
            )}
            {open.typedOn && open.items.length === 0 && <p className="hint">{fmtMD(open.typedOn)}に入力した請求額です。</p>}
            {open.items.length > 0 && <div className="bill-items">{open.items.map((t) => <TxRow key={t.id} t={t} showDate={fmtMD(t.date)} />)}</div>}
          </>
        )}
      </Sheet>
    </div>
  );
}

function Verdict({ r, buffer, missing }: { r: ReturnType<typeof checkBalance>; buffer: number; missing: string[] }) {
  const status = r.status === 'ok' && missing.length ? 'warn' : r.status;
  return (
    <div className={`verdict ${status}`}>
      {r.overdrawn > 0 && (
        <>
          <b>⚠ 今の残高がマイナスです</b>
          <p>0円に戻すには <strong>{yen(r.overdrawn)}</strong> の入金が必要です。</p>
        </>
      )}
      {r.status === 'danger' && r.firstShort && (
        <>
          <b>⚠ {fmtMDW(r.firstShort.date)} に残高が足りません</b>
          <p>{r.firstShort.label}で {yen(-r.firstShort.after)} 不足します。{fmtMD(r.firstShort.date)} までに <strong>{yen(-r.firstShort.after)}</strong> 以上を入金してください。</p>
          {r.needed > -r.firstShort.after && r.lowestDate && <p>その後も足りなくなる日があり、{fmtMD(r.lowestDate)} までに合計 <strong>{yen(r.needed)}</strong> の入金が必要です。</p>}
        </>
      )}
      {r.status === 'warn' && (
        <>
          <b>△ 注意が必要です</b>
          {r.firstBelowBuffer && <p>{fmtMDW(r.firstBelowBuffer.date)} の{r.firstBelowBuffer.label}のあと、残高が {yen(r.firstBelowBuffer.after)} になり、残しておきたい額（{yen(buffer)}）を下回ります。</p>}
          {r.reliesOnEstimate && <p>まだ確定していない給料（見込み）が入る前提で足りています。給料が少ないと足りなくなるおそれがあります。</p>}
        </>
      )}
      {r.status === 'ok' && (missing.length
        ? <b>△ 入力した分は足りています</b>
        : <><b>✓ 引き落としに足りています</b>{r.events.length > 0 && <p>いちばん少なくなるのは {r.lowestDate ? fmtMDW(r.lowestDate) : '今'} の {yen(r.lowest)} です。</p>}</>)}
      {missing.length > 0 && <p>{missing.join('・')}の次の請求額が未入力です。</p>}
    </div>
  );
}

function BillRow({ b, onOpen }: { b: Bill; onOpen: () => void }) {
  return (
    <button className="bill glass past" onClick={onOpen} style={{ ['--card' as string]: b.card.color }}>
      <span className="bill-date"><b>{fmtMD(b.payDate)}</b><small>{fmtMDW(b.payDate).slice(-3)}</small></span>
      <span className="bill-card">{b.card.name}<small>{fmtMD(b.start)}〜{fmtMD(b.closing)}{b.items.length ? `・${b.items.length}件` : ''}</small></span>
      <span className="bill-amt"><b>{yen(b.amount)}</b></span>
    </button>
  );
}
