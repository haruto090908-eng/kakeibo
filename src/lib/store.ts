import type { AppData, Card, Job, SalaryRecord, ShopifyDay } from './types';
import { closingDateFor, payDateForClosing } from './billing';
import { salaryKey } from './salary';

const KEY = 'kakeibo:data:v1';

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export const CARD_COLORS = ['#c8102e', '#bf0000', '#ff0033', '#1f7a6d', '#3b6fd8', '#8a5cd6', '#d98c1f', '#4c4c4c'];
export const CAT_COLORS = ['#e07a5f', '#f2a541', '#81b29a', '#5c8ae6', '#b07cd8', '#6c8a91', '#e5739f', '#4fb3bf', '#a3a847', '#9a8478'];

const TAKASHIMAYA: Card = { id: 'takashimaya', name: '高島屋カード', color: '#8a5cd6', closingDay: 10, payDay: 4, payMonthOffset: 1 };

/** Adds the 高島屋 card to saved data once; if the user deletes it later it stays deleted. */
export function addTakashimaya(d: AppData): AppData {
  if (d.takashimayaV1) return d;
  const has = d.cards.some((c) => c.id === TAKASHIMAYA.id || /高島屋|タカシマヤ/.test(c.name));
  return { ...d, cards: has ? d.cards : [...d.cards, TAKASHIMAYA], takashimayaV1: true };
}

export function defaultData(): AppData {
  return {
    version: 1,
    transactions: [],
    cards: [
      { id: 'jal', name: 'JALカード', color: '#c8102e', closingDay: 15, payDay: 10, payMonthOffset: 1 },
      { id: 'rakuten', name: '楽天カード', color: '#bf3a2b', closingDay: 31, payDay: 27, payMonthOffset: 1 },
      { id: 'lumine', name: 'ルミネカード', color: '#3b6fd8', closingDay: 5, payDay: 4, payMonthOffset: 1 },
      { id: 'paypay', name: 'PayPayカード', color: '#e8384f', closingDay: 31, payDay: 27, payMonthOffset: 1 },
      { ...TAKASHIMAYA },
    ],
    takashimayaV1: true,
    categories: [
      { id: 'asobi', name: '遊び', type: 'expense', color: '#e07a5f' },
      { id: 'gaishoku', name: '外食費', type: 'expense', color: '#f2a541' },
      { id: 'circle', name: 'サークル', type: 'expense', color: '#81b29a' },
      { id: 'kaimono', name: '買い物', type: 'expense', color: '#5c8ae6' },
      { id: 'kotsu', name: '交通費', type: 'expense', color: '#b07cd8' },
      { id: 'sonota', name: 'その他', type: 'expense', color: '#9a8478' },
      { id: 'income-other', name: 'その他収入', type: 'income', color: '#a3a847' },
    ],
    theme: 'white',
    payroll: { closingDay: 31, payDay: 20, payMonthOffset: 1, categoryId: 'kyuryo' },
    jobs: defaultJobs(),
    salaries: {},
    shopifyDays: [],
    salaryV3: true,
    attendance: { url: import.meta.env.VITE_SUPABASE_URL ?? '', anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '' },
  };
}

export function defaultJobs(shopify?: Partial<Job>): Job[] {
  return [
    { id: 'shopify', name: 'Shopify', color: '#4fb3bf', closingDay: 31, payDay: 20, payMonthOffset: 1, auto: true, ...shopify },
    { id: 'stem', name: 'ステム', color: '#5c8ae6', closingDay: 31, payDay: 15, payMonthOffset: 1 },
    { id: 'cafe', name: 'カフェ', color: '#c08a5a', closingDay: 15, payDay: 25, payMonthOffset: 0 },
  ];
}

/**
 * v3: salary is entered per job and pay date (estimate / actual) and counts in the month it is deposited.
 * Moves old per-work-day Shopify income, Shopify adjustments and ステム/カフェ deposits out of transactions.
 */
export function migrateSalary(d: AppData): AppData {
  if (d.salaryV3) return d;
  const p = d.payroll ?? { closingDay: 31, payDay: 20, payMonthOffset: 1, categoryId: 'kyuryo' };
  const jobs = d.jobs?.length ? d.jobs : defaultJobs({ closingDay: p.closingDay, payDay: p.payDay, payMonthOffset: p.payMonthOffset });
  const shop = jobs.find((j) => j.auto)!;
  const days: ShopifyDay[] = [...(d.shopifyDays ?? [])];
  const salaries: Record<string, SalaryRecord> = { ...(d.salaries ?? {}) };
  const keep = [];
  for (const t of d.transactions) {
    if (t.source === 'attendance') days.push({ date: t.date, regularMinutes: 0, nightMinutes: 0, amount: t.amount });
    else if (t.type === 'income' && (t.categoryId === 'stem' || t.categoryId === 'cafe')) {
      salaries[salaryKey(t.categoryId, t.date)] = t.estimated ? { estimate: t.amount } : { actual: t.amount };
    } else if (t.source !== 'salary-adjust') keep.push(t);
  }
  for (const t of d.transactions) {
    if (t.source !== 'salary-adjust') continue;
    const auto = days.filter((x) => payDateForClosing(shop, closingDateFor(shop, x.date)) === t.date).reduce((s, x) => s + x.amount, 0);
    salaries[salaryKey(shop.id, t.date)] = { actual: auto + t.amount };
  }
  const used = new Set(keep.map((t) => t.categoryId));
  const categories = d.categories.filter((c) => !['kyuryo', 'kyuryo-adj', 'stem', 'cafe'].includes(c.id) || used.has(c.id));
  if (!categories.some((c) => c.type === 'income')) categories.push({ id: 'income-other', name: 'その他収入', type: 'income', color: '#a3a847' });
  return { ...d, jobs, salaries, shopifyDays: days, transactions: keep, categories, salaryV3: true };
}

export function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as AppData;
      const base = defaultData();
      // earlier builds saved 'teal' as the default; move those to the new white default
      if (!d.cardOrderV2 && Array.isArray(d.cards)) {
        const pi = d.cards.findIndex((c) => c.id === 'paypay'), li = d.cards.findIndex((c) => c.id === 'lumine');
        if (pi >= 0 && li > pi) { const [l] = d.cards.splice(li, 1); d.cards.splice(pi, 0, l); }
        d.cardOrderV2 = true;
      }
      if (!d.incomeV2 && Array.isArray(d.categories)) {
        for (const c of d.categories) {
          if (c.id === 'kyuryo' && c.name === '給料') c.name = 'Shopify';
          if (c.id === 'kyuryo-adj' && c.name === '給料（差額）') c.name = 'Shopify（差額）';
        }
        const at = d.categories.findIndex((c) => c.id === 'income-other');
        const add = [{ id: 'stem', name: 'ステム', type: 'income' as const, color: '#5c8ae6' }, { id: 'cafe', name: 'カフェ', type: 'income' as const, color: '#c08a5a' }].filter((c) => !d.categories.some((x) => x.id === c.id));
        d.categories.splice(at >= 0 ? at : d.categories.length, 0, ...add);
        d.incomeV2 = true;
      }
      if (!d.themeChosen && (!d.theme || d.theme === 'teal')) d.theme = 'white';
      return migrateSalary({ ...base, ...addTakashimaya(d), salaryV3: d.salaryV3, jobs: d.jobs ?? [], salaries: d.salaries ?? {}, shopifyDays: d.shopifyDays ?? [], payroll: { ...base.payroll, ...d.payroll }, attendance: { ...base.attendance, ...d.attendance, url: d.attendance?.url || base.attendance.url, anonKey: d.attendance?.anonKey || base.attendance.anonKey } });
    }
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return defaultData();
}

export function save(d: AppData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; }
}

export function isAppData(x: unknown): x is AppData {
  const d = x as AppData;
  return !!d && d.version === 1 && Array.isArray(d.transactions) && Array.isArray(d.cards) && Array.isArray(d.categories);
}
