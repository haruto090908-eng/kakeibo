import { useMemo, useState } from 'react';
import { useApp } from '../state';
import { checkBalance } from '../lib/check';
import { diffDays, fmtMD, fmtMDW, yen } from '../lib/dates';

const num = (s: string) => Number(s.replace(/[^\d]/g, '') || 0);

/** Bank balance input + automatic check that upcoming card debits will clear. */
export function BankCheck() {
  const { data, setData, bills, deposits, todayStr } = useApp();
  const bank = data.bank;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(bank ? String(bank.balance) : '');

  const saveBalance = (v: string) => {
    setDraft(v);
    if (!v.trim()) return;
    setData((d) => ({ ...d, bank: { buffer: d.bank?.buffer ?? 10000, balance: num(v), date: todayStr } }));
  };
  const setBuffer = (v: string) => setData((d) => ({ ...d, bank: { balance: d.bank?.balance ?? 0, date: d.bank?.date ?? todayStr, buffer: num(v) } }));

  const r = useMemo(() => (bank ? checkBalance(bank, bills, deposits, data.transactions) : null), [bank, bills, deposits, data.transactions]);
  const stale = bank ? diffDays(bank.date, todayStr) : 0;

  return (
    <section className="bank glass">
      <div className="bank-head">
        <h2>口座残高チェック</h2>
        {bank && <small>{stale === 0 ? '今日' : `${fmtMD(bank.date)}`}時点</small>}
      </div>
      <label className="bank-input">
        <span>今の銀行残高</span>
        <span className="bank-amt">
          <input inputMode="numeric" placeholder="0" aria-label="今の銀行残高" value={draft ? num(draft).toLocaleString('ja-JP') : ''} onChange={(e) => saveBalance(e.target.value)} />
          <b>円</b>
        </span>
      </label>
      {bank && stale >= 3 && <p className="bank-stale">残高が{stale}日前のままです。最新の残高に更新してください。</p>}

      {!r && <p className="hint">残高を入れると、これからの引き落としと給料の振込を日付順にたどって、残高が足りなくなる日がないかを確かめます。</p>}

      {r && (
        <>
          <div className={`verdict ${r.status}`}>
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
                {r.firstBelowBuffer && <p>{fmtMDW(r.firstBelowBuffer.date)} の{r.firstBelowBuffer.label}のあと、残高が {yen(r.firstBelowBuffer.after)} になり、残しておきたい額（{yen(bank!.buffer)}）を下回ります。</p>}
                {r.reliesOnEstimate && <p>まだ確定していない給料（見込み）が入る前提で足りています。給料が少ないと足りなくなるおそれがあります。</p>}
              </>
            )}
            {r.status === 'ok' && (
              <>
                <b>✓ 引き落としに足りています</b>
                <p>{r.events.length ? `いちばん少なくなるのは ${r.lowestDate ? fmtMDW(r.lowestDate) : '今'} の ${yen(r.lowest)} です。` : '予定されている引き落としはありません。'}</p>
              </>
            )}
          </div>

          {r.events.length > 0 && (
            <>
              <button className="link-btn" onClick={() => setOpen((v) => !v)}>残高の動きを{open ? '閉じる' : '見る'}（{r.events.length}件）</button>
              {open && (
                <div className="flow">
                  <div className="flow-row start"><span>{fmtMD(bank!.date)}</span><span>今の残高</span><b>{yen(bank!.balance)}</b></div>
                  {r.events.map((e, i) => (
                    <div key={i} className={`flow-row ${e.after < 0 ? 'neg' : e.after < bank!.buffer ? 'low' : ''}`}>
                      <span>{fmtMD(e.date)}</span>
                      <span className="flow-label">{e.color && <i className="dot" style={{ background: e.color }} />}{e.label.replace(' 引き落とし', '').replace('カード', '').replace(' 給料', '')}{e.estimated && <em className="tag est">{e.amount > 0 ? '見込み' : '利用中'}</em>}</span>
                      <span className={`flow-amt ${e.amount < 0 ? 'exp' : 'inc'}`}>{e.amount > 0 ? '+' : ''}{e.amount.toLocaleString('ja-JP')}</span>
                      <b>{yen(e.after)}</b>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          <label className="bank-buffer">
            <span>残しておきたい額</span>
            <input inputMode="numeric" value={bank!.buffer.toLocaleString('ja-JP')} onChange={(e) => setBuffer(e.target.value)} aria-label="残しておきたい額" />
            <span>円</span>
          </label>
          <p className="hint">カードの引き落としと給料の振込が、すべてこの口座で行われる前提です。「利用中」のカードは締め日までに増えることがあります。</p>
        </>
      )}
    </section>
  );
}
