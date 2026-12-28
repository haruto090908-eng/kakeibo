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

/** A part-time job. Pay for a cycle (closing day) is deposited on payDay, payMonthOffset months after closing. */
export type Job = {
  id: string;
  name: string;
  color: string;
  closingDay: number;      // 31 = month end
  payDay: number;
  payMonthOffset: number;  // 0 = same month as closing
  auto?: boolean;          // estimate comes from 勤務ノート (Shopify)
};

/** Pay for one job on one pay date. actual wins over estimate. */
export type SalaryRecord = { estimate?: number; actual?: number };

/** Shopify pay per work day, from 勤務ノート. Not income by itself: it is summed into the payday. */
export type ShopifyDay = { date: string; regularMinutes: number; nightMinutes: number; amount: number };

/** Liquid glass look: opacity 0-1, blur px, shine 0-1, wash (background colour strength) 0-2 */
export type GlassSettings = { opacity: number; blur: number; shine: number; wash: number };

/** What the user typed for one card bill. amount wins over the itemised total. */
export type BillInput = { amount?: number; date?: string; paid?: boolean };   // date = when the amount was typed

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
  payroll: PayrollSettings;           // legacy (moved into jobs)
  jobs: Job[];
  salaries: Record<string, SalaryRecord>;   // key: `${jobId}|${payDate}`
  shopifyDays: ShopifyDay[];
  attendance: AttendanceSettings;
  theme?: string;
  glass?: GlassSettings;
  bank?: { balance: number; date: string; buffer: number };
  bankHistory?: Record<string, number>;       // date -> balance typed that day
  billInputs?: Record<string, BillInput>;     // key: `${cardId}|${payDate}`
  themeChosen?: boolean;
  cardOrderV2?: boolean;
  takashimayaV1?: boolean;
  incomeV2?: boolean;
  salaryV3?: boolean;
};
