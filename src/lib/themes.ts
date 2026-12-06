import type { Settings } from './types';

export interface Theme { n: string; h: number; s: number; acc: string; acc2: string; m: 'dark' | 'light'; blk?: boolean; photo?: 'sunset' | 'galaxy' | 'blackhole' | 'monolith' | 'earth' }
export const THEMES: Record<string, Theme> = {
  sunset: { n: 'Sunset Forest', h: 28, s: 40, acc: '#f59e0b', acc2: '#c2410c', m: 'dark', photo: 'sunset' },
  galaxy: { n: 'Cosmic Galaxy', h: 225, s: 60, acc: '#8b7bff', acc2: '#22d3ee', m: 'dark', photo: 'galaxy' },
  blackhole: { n: 'Event Horizon', h: 222, s: 35, acc: '#fb923c', acc2: '#b45309', m: 'dark', photo: 'blackhole' },
  monolith: { n: 'Painted Monoliths', h: 232, s: 45, acc: '#f472b6', acc2: '#3b82f6', m: 'dark', photo: 'monolith' },
  earth: { n: 'Blue Horizon', h: 210, s: 55, acc: '#38bdf8', acc2: '#2563eb', m: 'dark', photo: 'earth' },
  midnight: { n: 'Midnight Blue', h: 228, s: 50, acc: '#7c5cff', acc2: '#3b82f6', m: 'dark' },
  neon: { n: 'Neon Purple', h: 272, s: 60, acc: '#b14cff', acc2: '#ec4899', m: 'dark' },
  luxury: { n: 'Luxury White', h: 40, s: 22, acc: '#a67c3d', acc2: '#1f2937', m: 'light' },
  emerald: { n: 'Emerald Dark', h: 162, s: 45, acc: '#10b981', acc2: '#0e7490', m: 'dark' },
  cyber: { n: 'Cyber Blue', h: 205, s: 70, acc: '#06b6d4', acc2: '#3b82f6', m: 'dark' },
  lavender: { n: 'Lavender Dream', h: 265, s: 55, acc: '#8b5cf6', acc2: '#d946ef', m: 'light' },
  gold: { n: 'Black & Gold', h: 42, s: 10, acc: '#d4a017', acc2: '#8a6a12', m: 'dark', blk: true },
  grey: { n: 'Minimal Grey', h: 220, s: 8, acc: '#475569', acc2: '#94a3b8', m: 'light' }
};
const hexL = (h: string) => { const n = parseInt(h.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
const shade = (h: string, p: number) => { const n = parseInt(h.slice(1), 16); const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * (1 - p)))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map((x) => x.toString(16).padStart(2, '0')).join(''); };
type ThemeSet = Pick<Settings, 'theme' | 'mode' | 'accent' | 'reduce'>;
export function themeMode(set: ThemeSet): 'dark' | 'light' {
  const th = THEMES[set.theme] || THEMES.midnight, m = set.mode || 'auto';
  if (m === 'dark' || m === 'light') return m;
  if (m === 'system') return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return th.m;
}
export function palette(key: string, mode: 'dark' | 'light', accent: string) {
  const t = THEMES[key] || THEMES.midnight, h = t.h, s = t.s;
  let acc = accent || t.acc; const acc2 = t.acc2;
  if (mode === 'light' && hexL(acc) > 0.6) acc = shade(acc, 0.3);
  return mode === 'dark'
    ? { bg: `hsl(${h} ${s * .55}% ${t.blk ? 4 : 7}%)`, bg2: `hsl(${h} ${s * .5}% ${t.blk ? 7 : 10}%)`, card: `hsla(${h},${s * .45}%,${t.blk ? 11 : 15}%,.62)`, card2: `hsla(${h},${s * .4}%,${t.blk ? 15 : 20}%,.72)`, solid: `hsl(${h} ${s * .45}% ${t.blk ? 9 : 12}%)`, line: `hsla(${h},40%,80%,.12)`, ink: `hsl(${h} 25% 95%)`, mute: `hsl(${h} 14% 68%)`, acc, acc2, pos: '#34d399', neg: '#fb7185', warn: '#fbbf24', info: '#60a5fa', shadow: '0 18px 50px -18px rgba(0,0,0,.65)' }
    : { bg: `hsl(${h} ${s * .5}% 96.5%)`, bg2: `hsl(${h} ${s * .4}% 99%)`, card: 'rgba(255,255,255,.78)', card2: `hsla(${h},${s * .35}%,94%,.92)`, solid: '#fff', line: `hsla(${h},25%,25%,.11)`, ink: `hsl(${h} 30% 11%)`, mute: `hsl(${h} 10% 40%)`, acc, acc2, pos: '#059669', neg: '#e11d48', warn: '#d97706', info: '#2563eb', shadow: '0 14px 40px -18px rgba(30,30,60,.28)' };
}
export function applyTheme(set: ThemeSet) {
  const mode = themeMode(set), p = palette(set.theme, mode, set.accent), st = document.documentElement.style;
  for (const [k, v] of Object.entries(p)) st.setProperty('--' + k, v);
  st.colorScheme = mode;
  document.body.classList.toggle('light', mode === 'light');
  document.body.classList.toggle('rm', !!set.reduce);
  const ph = (THEMES[set.theme] || THEMES.midnight).photo;
  document.body.classList.toggle('photo', !!ph);
  document.body.dataset.photo = ph || '';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'dark' ? (p.bg as string) : '#ffffff');
  try { localStorage.setItem('finora:theme', JSON.stringify({ theme: set.theme, mode: set.mode, accent: set.accent, reduce: set.reduce })); } catch { /* storage unavailable */ }
}
export const reducedMotion = (set: { reduce?: boolean }) => !!set.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
