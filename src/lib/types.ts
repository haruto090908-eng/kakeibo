export type TxType = 'expense' | 'income';
/** 'cash' or a card id */
export type Method = string;

export type Transaction = {
  id: string;
  type: TxType;
  amount: number;          // yen, integer (income adjustments may be negative)
  date: string;            // YYYY-MM-DD (local / JST)
  categoryId: string;
  memo: string;
  method: Method;          // expenses only; income uses 'cash'
  source?: 'attendance' | 'salary-adjust';
  estimated?: boolean;     // attendance pay not yet confirmed
  edited?: boolean;        // user changed an attendance entry: sync must not overwrite
  createdAt: number;
};

export type Card = {
  id: string;
  name: string;
  color: string;
  closingDay: number;      // 1-31; 31 means month end
  payDay: number;          // 1-31; clamped to month length
  payMonthOffset: number;  // months after the closing month (usually 1)
};

export type Category = { id: string; name: string; type: TxType; color: string };

export type PayrollSettings = {
  closingDay: number;      // 31 = month end
  payDay: number;
  payMonthOffset: number;
  categoryId: string;      // income category used for attendance pay
};

export type AttendanceSettings = {
  url: string;
  anonKey: string;
  lastSync?: number;
  lastError?: string;
};

export type AppData = {
  version: 1;
  transactions: Transaction[];
  cards: Card[];
  categories: Category[];
  payroll: PayrollSettings;
  attendance: AttendanceSettings;
  theme?: string;
  bank?: { balance: number; date: string; buffer: number };
  themeChosen?: boolean;
  cardOrderV2?: boolean;
  incomeV2?: boolean;
};
