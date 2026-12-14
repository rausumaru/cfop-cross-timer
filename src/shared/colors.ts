import { storageGet, storageSet } from './storage';

export type ColorCode = 'W' | 'Y' | 'G' | 'B' | 'R' | 'O';
export type ColorKey = ColorCode | 'BASE';
export type ColorPalette = Record<ColorKey, string>;

export const COLORS_STORAGE_KEY = 'cfop_cross_timer_colors_v1';

// Neutral gray chosen for clear contrast against both white (#f8fafc) and dark base (#1e293b)
export const MASKED_GRAY_HEX = '#848b94';

export const DEFAULT_COLORS: Readonly<ColorPalette> = {
  W: '#f8fafc',
  Y: '#feec62',
  G: '#1eb355',
  B: '#0a56d1',
  R: '#f65151',
  O: '#ff9d4d',
  BASE: '#1e293b',
};

export const COLOR_META: ReadonlyArray<{ key: ColorKey; label: string }> = [
  { key: 'W', label: 'U (上 / 白)' },
  { key: 'Y', label: 'D (下 / 黄)' },
  { key: 'G', label: 'F (前 / 緑)' },
  { key: 'B', label: 'B (後 / 青)' },
  { key: 'R', label: 'R (右 / 赤)' },
  { key: 'O', label: 'L (左 / 橙)' },
  { key: 'BASE', label: '素体 / 枠' },
];

export const PRESET_COLORS: readonly string[] = [
  '#ffffff',
  '#f8fafc',
  '#fef08a',
  '#eab308',
  '#facc15',
  '#22c55e',
  '#16a34a',
  '#4ade80',
  '#3b82f6',
  '#2563eb',
  '#06b6d4',
  '#ef4444',
  '#dc2626',
  '#f97316',
  '#fb923c',
  '#1e293b',
  '#0f172a',
  '#334155',
  '#000000',
];

export function loadColors(): ColorPalette {
  const palette: ColorPalette = { ...DEFAULT_COLORS };
  try {
    const raw = storageGet(COLORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const m of COLOR_META) {
        const val = parsed[m.key];
        if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val)) {
          palette[m.key] = val.toLowerCase();
        }
      }
    }
  } catch {
    // fall back to defaults
  }
  return palette;
}

export function saveColors(palette: ColorPalette): void {
  storageSet(COLORS_STORAGE_KEY, palette);
}

export function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

export function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number): string => {
    const k = (n + h / 30) % 12;
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
