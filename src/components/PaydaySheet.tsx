import { useEffect, useState } from 'react';
import { useApp } from '../state';
import type { Payday } from '../lib/billing';
import { fmtMD, fmtMDW, yen } from '../lib/dates';
import { Sheet } from './Sheet';

/** Enter the actual deposit for a payday; the difference is stored as one adjustment income. */
export function PaydaySheet({ payday, onClose }: { payday: Payday | null; onClose: () => void }) {
  const { data, upsertTx, deleteTx, toast } = useApp();
  const adj = payday ? data.transactions.find((t) => t.source === 'salary-adjust' && t.date === payday.payDate) : undefined;
  const [actual, setActual] = useState('');
  useEffect(() => { setActual(payday && adj ? String(payday.estimate + adj.amount) : ''); }, [payday, adj]);
  if (!payday) return null;
  const v = Number(actual.replace(/\D/g, ''));
  const diff = actual ? v - payday.estimate : 0;
  const save = () => {
    if (!actual) { if (adj) deleteTx(adj.id); toast('見込みに戻しました'); onClose(); return; }
    if (diff === 0) { if (adj) deleteTx(adj.id); }
    else upsertTx({ id: adj?.id ?? `adj-${payday.payDate}`, type: 'income', amount: diff, date: payday.payDate, categoryId: 'kyuryo-adj', memo: '控除など', method: 'cash', source: 'salary-adjust' });
    toast(`${fmtMDW(payday.payDate)}の給料を${yen(v)}で確定しました`);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Shopify 給料日">
      <div className="bill-detail-head">
        <div><small>給料日</small><b>{fmtMDW(payday.payDate)}</b></div>
        <div><small>対象期間</small><b>{fmtMD(payday.start)}〜{fmtMD(payday.closing)}</b></div>
        <div><small>見込み</small><b className="inc">{yen(payday.estimate)}</b></div>
      </div>
      <p className="hint">勤務ノートの勤務 {payday.items.length}日分の目安（控除前）です。実際の振込額を入れると、差額を「Shopify（差額）」として記録します。</p>
      <label className="amount glass income">
        <span className="yen-mark">¥</span>
        <input inputMode="numeric" placeholder={payday.estimate.toLocaleString('ja-JP')} aria-label="実際の振込額"
          value={actual ? v.toLocaleString('ja-JP') : ''} onChange={(e) => setActual(e.target.value.replace(/\D/g, ''))} />
      </label>
      {actual && <p className={`pay-preview ${diff < 0 ? 'neg' : ''}`}>差額 {diff >= 0 ? '+' : ''}{yen(diff)}</p>}
      <button className="primary-btn" onClick={save}>{actual ? '振込額を保存' : '見込みのままにする'}</button>
    </Sheet>
  );
}
