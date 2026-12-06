// accent: readable color for text/icons. fill: pastel surface for buttons/bars. onFill: text on fill.
export type Theme = { id: string; name: string; accent: string; accentDark: string; fill: string; onFill: string; b1: string; b2: string; b3: string };

export const THEMES: Theme[] = [
  { id: 'white', name: 'ホワイト', accent: '#5f6b78', accentDark: '#c3ccd6', fill: '#eceff3', onFill: '#2c3440', b1: '#e8eef5', b2: '#f5efe9', b3: '#eeebf6' },
  { id: 'gray', name: 'グレー', accent: '#6a7280', accentDark: '#c0c6cf', fill: '#dde1e7', onFill: '#2b313a', b1: '#dfe3e9', b2: '#e9e6e2', b3: '#e2e5ec' },
  { id: 'blue', name: 'ブルー', accent: '#4a76a8', accentDark: '#9cc0ea', fill: '#d4e5f8', onFill: '#22405f', b1: '#d8e9fb', b2: '#e2f3f6', b3: '#e6e2f8' },
  { id: 'pink', name: 'ピンク', accent: '#b35b7d', accentDark: '#f0a8c4', fill: '#f8dbe6', onFill: '#682a43', b1: '#fbe2eb', b2: '#fdeee0', b3: '#ece4f8' },
  { id: 'mint', name: 'ミント', accent: '#3d8670', accentDark: '#95d8c0', fill: '#d2efe4', onFill: '#1e4d3f', b1: '#d9f2e8', b2: '#eef6dc', b3: '#ddeff4' },
  { id: 'lavender', name: 'ラベンダー', accent: '#7560b3', accentDark: '#bcaef0', fill: '#e5ddf7', onFill: '#3c2f6b', b1: '#e8e1f9', b2: '#f8e3ee', b3: '#dde8f8' },
  { id: 'peach', name: 'ピーチ', accent: '#b0703a', accentDark: '#f2be8f', fill: '#fbe4cf', onFill: '#6a4119', b1: '#fde8d6', b2: '#fdf3d8', b3: '#f8e0e0' },
  { id: 'teal', name: 'ティール', accent: '#3d5f66', accentDark: '#7fb3ba', fill: '#3d5f66', onFill: '#ffffff', b1: '#8fd3c7', b2: '#f2b5a7', b3: '#a9c1f0' },
];

export const themeById = (id: string | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export function applyTheme(id: string | undefined) {
  const t = themeById(id);
  const s = document.documentElement.style;
  const vars: Record<string, string> = { accent: t.accent, 'accent-dark': t.accentDark, fill: t.fill, 'on-fill': t.onFill, b1: t.b1, b2: t.b2, b3: t.b3 };
  for (const [k, v] of Object.entries(vars)) s.setProperty(`--theme-${k}`, v);
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14171b' : '#f7f8fa');
}
