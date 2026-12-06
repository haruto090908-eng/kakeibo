import { useState } from 'react';
import { TxForm } from '../components/TxForm';
import { IncomeForm } from '../components/IncomeForm';

export function InputTab() {
  const [type, setType] = useState<'expense' | 'income'>('expense');
  return (
    <div className="page">
      <div className="content no-bar">
        <div className="form">
          <div className="segmented glass" role="tablist">
            <span className="seg-thumb" style={{ transform: type === 'income' ? 'translateX(100%)' : 'none' }} />
            <button role="tab" aria-selected={type === 'expense'} className={type === 'expense' ? 'on' : ''} onClick={() => setType('expense')}>支出</button>
            <button role="tab" aria-selected={type === 'income'} className={type === 'income' ? 'on' : ''} onClick={() => setType('income')}>収入</button>
          </div>
          {type === 'expense' ? <TxForm fixedType="expense" /> : <IncomeForm />}
        </div>
      </div>
    </div>
  );
}
