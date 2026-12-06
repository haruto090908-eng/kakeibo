import { useApp } from '../state';
import type { Transaction } from '../lib/types';
import { yen } from '../lib/dates';

export function TxRow({ t, showDate }: { t: Transaction; showDate?: string }) {
  const { data, openEdit } = useApp();
  const cat = data.categories.find((c) => c.id === t.categoryId);
  const card = data.cards.find((c) => c.id === t.method);
  return (
    <button className={`tx-row ${t.type}`} onClick={() => openEdit(t)}>
      <span className="tx-main">
        {showDate && <small className="tx-date">{showDate}</small>}
        <span className="tx-cat">{cat?.name ?? '未分類'}</span>
        {t.memo && <span className="tx-memo">（{t.memo}）</span>}
      </span>
      <span className="tx-tags">
        {t.estimated && <em className="tag est">見込み</em>}
        {card && <em className="tag" style={{ ['--tag' as string]: card.color }}>{card.name.replace('カード', '')}</em>}
      </span>
      <span className="tx-amount">{yen(t.amount)}</span>
    </button>
  );
}
