import { useMemo, useState } from 'react';
import { useApp } from '../state';
import type { Transaction, TxType } from '../lib/types';
import { payDateFor } from '../lib/billing';
import { fmtMDW, today, yen } from '../lib/dates';
import { Sheet } from './Sheet';
import { CAT_COLORS, uid } from '../lib/store';
import { IconChevron } from './Icons';

export function TxForm({ initial, onDone, defaultDate }: { initial?: Transaction | null; onDone?: () => void; defaultDate?: string }) {
  const { data, setData, upsertTx, deleteTx, toast, setTab } = useApp();
  const [type, setType] = useState<TxType>(initial?.type ?? 'expense');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [date, setDate] = useState(initial?.date ?? defaultDate ?? today());
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const firstCat = (t: TxType) => (data.categories.find((c) => c.type === t && c.id !== 'kyuryo-adj' && c.id !== data.payroll.categoryId) ?? data.categories.find((c) => c.type === t))?.id ?? '';
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? firstCat('expense'));
  const [method, setMethod] = useState(initial?.method ?? 'cash');
  const [picker, setPicker] = useState(false);
  const [newCat, setNewCat] = useState('');

  const cats = data.categories.filter((c) => c.type === type && (c.id !== 'kyuryo-adj' || categoryId === 'kyuryo-adj'));
  const cat = data.categories.find((c) => c.id === categoryId);
  const card = data.cards.find((c) => c.id === method);
  const payDate = type === 'expense' && card && date ? payDateFor(card, date) : null;
  const isAttendance = initial?.source === 'attendance';
  const value = Number(amount.replace(/[^\d-]/g, ''));
  const valid = Number.isFinite(value) && value !== 0 && (value > 0 || initial?.source === 'salary-adjust' || (initial?.amount ?? 0) < 0) && !!date && !!cat;

  const switchType = (t: TxType) => { setType(t); if (cat?.type !== t) setCategoryId(firstCat(t)); };

  const submit = () => {
    if (!valid) return;
    const saved = upsertTx({
      id: initial?.id, type, amount: value, date, categoryId, memo: memo.trim(),
      method: type === 'expense' ? method : 'cash',
      source: initial?.source, estimated: isAttendance && initial?.amount === value ? initial?.estimated : isAttendance ? false : undefined,
      edited: isAttendance && (initial?.amount !== value || initial?.date !== date) ? true : initial?.edited,
    });
    if (payDate && card) toast(`${card.name}：${fmtMDW(payDate)}に引き落とし`);
    else toast(initial ? '変更しました' : `${type === 'income' ? '収入' : '支出'} ${yen(saved.amount)} を保存しました`);
    if (!initial) { setAmount(''); setMemo(''); }
    onDone?.();
  };

  const addCategory = () => {
    const name = newCat.trim();
    if (!name) return;
    const id = uid();
    setData((d) => ({ ...d, categories: [...d.categories, { id, name, type, color: CAT_COLORS[d.categories.length % CAT_COLORS.length] }] }));
    setCategoryId(id); setNewCat(''); setPicker(false);
  };

  const preview = useMemo(() => {
    if (type !== 'expense') return null;
    if (!card) return '現金・その他：引き落としなし';
    return payDate ? `${card.name}は ${fmtMDW(payDate)} に引き落とし` : null;
  }, [type, card, payDate]);

  return (
    <div className="form">
      <div className="segmented glass" role="tablist">
        <span className="seg-thumb" style={{ transform: type === 'income' ? 'translateX(100%)' : 'none' }} />
        <button role="tab" aria-selected={type === 'expense'} className={type === 'expense' ? 'on' : ''} onClick={() => switchType('expense')}>支出</button>
        <button role="tab" aria-selected={type === 'income'} className={type === 'income' ? 'on' : ''} onClick={() => switchType('income')}>収入</button>
      </div>

      <label className={`amount glass ${type}`}>
        <span className="yen-mark">¥</span>
        <input inputMode="numeric" placeholder="0" aria-label="金額" value={amount ? Number(amount.replace(/[^\d-]/g, '') || 0).toLocaleString('ja-JP') : ''}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d-]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      </label>
      {isAttendance && <p className="hint">勤務ノートから登録した給料です。金額を変えると、以後の自動更新では上書きされません。</p>}

      <div className="group glass">
        <button className="row" onClick={() => setPicker(true)}>
          <span className="row-label">カテゴリー</span>
          <span className="row-value"><i className="dot" style={{ background: cat?.color }} />{cat?.name ?? '選択'}</span>
          <IconChevron />
        </button>
        <label className="row">
          <span className="row-label">メモ</span>
          <input className="row-input" placeholder="品目やお店" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </label>
        <label className="row">
          <span className="row-label">日付</span>
          <input className="row-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      {type === 'expense' && (
        <div className="group glass methods">
          <span className="group-title">支払方法</span>
          <div className="chips">
            <button className={`chip ${method === 'cash' ? 'on' : ''}`} onClick={() => setMethod('cash')}>現金</button>
            {data.cards.map((c) => (
              <button key={c.id} className={`chip ${method === c.id ? 'on' : ''}`} style={{ ['--chip' as string]: c.color }} onClick={() => setMethod(c.id)}>
                <i className="dot" style={{ background: c.color }} />{c.name.replace('カード', '')}
              </button>
            ))}
          </div>
          {preview && <p className={`pay-preview ${card ? 'card' : ''}`} style={card ? { color: card.color } : undefined}>{preview}</p>}
        </div>
      )}

      <button className="primary-btn" disabled={!valid} onClick={submit} style={type === 'expense' && card ? { ['--btn' as string]: card.color } : undefined}>{initial ? '変更を保存' : '保存'}</button>
      {initial && (
        <button className="danger-btn" onClick={() => {
          if (!confirm('この記録を削除しますか？')) return;
          deleteTx(initial.id); toast('削除しました'); onDone?.();
        }}>削除</button>
      )}

      <Sheet open={picker} onClose={() => setPicker(false)} title="カテゴリー"
        actions={<button className="glass-btn" onClick={() => { setPicker(false); onDone?.(); setTab('settings'); }}>編集</button>}>
        <div className="cat-grid">
          {cats.map((c) => (
            <button key={c.id} className={`cat ${c.id === categoryId ? 'on' : ''}`} onClick={() => { setCategoryId(c.id); setPicker(false); }}>
              <i style={{ background: c.color }}>{c.name.slice(0, 1)}</i>{c.name}
            </button>
          ))}
        </div>
        <div className="add-row">
          <input placeholder="新しいカテゴリー" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCategory()} />
          <button className="glass-btn" disabled={!newCat.trim()} onClick={addCategory}>追加</button>
        </div>
      </Sheet>
    </div>
  );
}
