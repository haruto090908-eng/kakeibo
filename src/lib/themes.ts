// accent: text/icon color. cta: main button color (white text). b1/b2: the two colors of the background wash.
export type Theme = { id: string; name: string; accent: string; cta: string; b1: string; b2: string };

export const THEMES: Theme[] = [
  { id: 'white', name: 'ホワイト', accent: '#ff6b57', cta: '#ff6b57', b1: '#ff7a59', b2: '#3b9eff' },
  { id: 'gray', name: 'グレー', accent: '#5f6670', cta: '#7d8590', b1: '#aeb7c4', b2: '#d6cdc2' },
  { id: 'blue', name: 'ブルー', accent: '#2f86e6', cta: '#4a9cf5', b1: '#3b9eff', b2: '#8fd0ff' },
  { id: 'pink', name: 'ピンク', accent: '#e0588a', cta: '#f27aa3', b1: '#ff8fb5', b2: '#b9a6ff' },
  { id: 'mint', name: 'ミント', accent: '#1f9a74', cta: '#34b88f', b1: '#5fd6b0', b2: '#8fd0ff' },
  { id: 'lavender', name: 'ラベンダー', accent: '#7a62d6', cta: '#9580ea', b1: '#b39cff', b2: '#ff9ec4' },
  { id: 'peach', name: 'ピーチ', accent: '#e07a3a', cta: '#f59a5b', b1: '#ffb07a', b2: '#ffd56b' },
  { id: 'teal', name: 'ティール', accent: '#3d5f66', cta: '#3d5f66', b1: '#8fd3c7', b2: '#f2b5a7' },
];

export const themeById = (id: string | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export function applyTheme(id: string | undefined) {
  const t = themeById(id);
  const s = document.documentElement.style;
  for (const [k, v] of Object.entries({ accent: t.accent, cta: t.cta, b1: t.b1, b2: t.b2 })) s.setProperty(`--theme-${k}`, v);
}
