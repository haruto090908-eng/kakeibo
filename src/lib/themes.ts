export type Theme = { id: string; name: string; accent: string; accentDark: string; b1: string; b2: string; b3: string };

export const THEMES: Theme[] = [
  { id: 'teal', name: 'ティール', accent: '#3d5f66', accentDark: '#7fb3ba', b1: '#8fd3c7', b2: '#f2b5a7', b3: '#a9c1f0' },
  { id: 'ocean', name: 'オーシャン', accent: '#2563b8', accentDark: '#7aa9f0', b1: '#8cc8f5', b2: '#a8e6e0', b3: '#c3b5f2' },
  { id: 'lavender', name: 'ラベンダー', accent: '#6b4fb8', accentDark: '#b39cf2', b1: '#c7b5f5', b2: '#f5b5d6', b3: '#a9c8f0' },
  { id: 'sakura', name: 'サクラ', accent: '#c2457a', accentDark: '#f29cc0', b1: '#f7b8cf', b2: '#ffd6b0', b3: '#d0c0f5' },
  { id: 'sunset', name: 'サンセット', accent: '#c4562a', accentDark: '#f5a27a', b1: '#ffc49a', b2: '#f5a3a3', b3: '#ffe39a' },
  { id: 'forest', name: 'フォレスト', accent: '#2f7a4f', accentDark: '#86cfa1', b1: '#a8dcb5', b2: '#e6e29a', b3: '#9fd6d0' },
  { id: 'mono', name: 'モノクロ', accent: '#3a3f45', accentDark: '#c9ced4', b1: '#cfd4da', b2: '#e8e2da', b3: '#bfc8d2' },
];

export const themeById = (id: string | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export function applyTheme(id: string | undefined) {
  const t = themeById(id);
  const s = document.documentElement.style;
  s.setProperty('--theme-accent', t.accent);
  s.setProperty('--theme-accent-dark', t.accentDark);
  s.setProperty('--theme-b1', t.b1);
  s.setProperty('--theme-b2', t.b2);
  s.setProperty('--theme-b3', t.b3);
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1a1d' : t.accent);
}
