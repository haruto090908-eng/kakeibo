export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`; // m: 1-12
export const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate(); // m: 1-12
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
export const today = () => { const t = new Date(); return ymd(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
/** Add months to a (year, month) pair. */
export const addMonths = (y: number, m: number, n: number) => { const i = y * 12 + (m - 1) + n; return { y: Math.floor(i / 12), m: (i % 12) + 1 }; };
export const monthKey = (s: string) => s.slice(0, 7);
export const clampDay = (y: number, m: number, d: number) => Math.min(d, daysInMonth(y, m));
export const addDays = (s: string, n: number) => { const { y, m, d } = parse(s); const t = new Date(y, m - 1, d + n); return ymd(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
export const diffDays = (a: string, b: string) => { const p = parse(a), q = parse(b); return Math.round((Date.UTC(q.y, q.m - 1, q.d) - Date.UTC(p.y, p.m - 1, p.d)) / 86400000); };
const WD = ['日', '月', '火', '水', '木', '金', '土'];
export const weekday = (s: string) => { const { y, m, d } = parse(s); return new Date(y, m - 1, d).getDay(); };
export const fmtMD = (s: string) => { const { m, d } = parse(s); return `${m}/${d}`; };
export const fmtLong = (s: string) => { const { m, d } = parse(s); return `${pad(m)}月${pad(d)}日(${WD[weekday(s)]})`; };
export const fmtMDW = (s: string) => `${fmtMD(s)}(${WD[weekday(s)]})`;
export const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
