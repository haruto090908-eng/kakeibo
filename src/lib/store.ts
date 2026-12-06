import type { AppData } from './types';

const KEY = 'kakeibo:data:v1';

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export const CARD_COLORS = ['#c8102e', '#bf0000', '#ff0033', '#1f7a6d', '#3b6fd8', '#8a5cd6', '#d98c1f', '#4c4c4c'];
export const CAT_COLORS = ['#e07a5f', '#f2a541', '#81b29a', '#5c8ae6', '#b07cd8', '#6c8a91', '#e5739f', '#4fb3bf', '#a3a847', '#9a8478'];

export function defaultData(): AppData {
  return {
    version: 1,
    transactions: [],
    cards: [
      { id: 'jal', name: 'JALカード', color: '#c8102e', closingDay: 15, payDay: 10, payMonthOffset: 1 },
      { id: 'rakuten', name: '楽天カード', color: '#bf3a2b', closingDay: 31, payDay: 27, payMonthOffset: 1 },
      { id: 'lumine', name: 'ルミネカード', color: '#3b6fd8', closingDay: 5, payDay: 4, payMonthOffset: 1 },
      { id: 'paypay', name: 'PayPayカード', color: '#e8384f', closingDay: 31, payDay: 27, payMonthOffset: 1 },
    ],
    categories: [
      { id: 'asobi', name: '遊び', type: 'expense', color: '#e07a5f' },
      { id: 'gaishoku', name: '外食費', type: 'expense', color: '#f2a541' },
      { id: 'circle', name: 'サークル', type: 'expense', color: '#81b29a' },
      { id: 'kaimono', name: '買い物', type: 'expense', color: '#5c8ae6' },
      { id: 'kotsu', name: '交通費', type: 'expense', color: '#b07cd8' },
      { id: 'sonota', name: 'その他', type: 'expense', color: '#9a8478' },
      { id: 'kyuryo', name: 'Shopify', type: 'income', color: '#4fb3bf' },
      { id: 'kyuryo-adj', name: 'Shopify（差額）', type: 'income', color: '#6c8a91' },
      { id: 'stem', name: 'ステム', type: 'income', color: '#5c8ae6' },
      { id: 'cafe', name: 'カフェ', type: 'income', color: '#c08a5a' },
      { id: 'income-other', name: 'その他収入', type: 'income', color: '#a3a847' },
    ],
    theme: 'white',
    payroll: { closingDay: 31, payDay: 20, payMonthOffset: 1, categoryId: 'kyuryo' },
    attendance: { url: import.meta.env.VITE_SUPABASE_URL ?? '', anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '' },
  };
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
      return { ...base, ...d, payroll: { ...base.payroll, ...d.payroll }, attendance: { ...base.attendance, ...d.attendance, url: d.attendance?.url || base.attendance.url, anonKey: d.attendance?.anonKey || base.attendance.anonKey } };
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
