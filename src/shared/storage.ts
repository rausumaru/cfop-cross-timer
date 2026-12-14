export const CROSS_SETTINGS_KEY = 'cfop_cross_timer_settings_v1';

export const UI_THEMES = ['cstimer-blue', 'cstimer-warm', 'cstimer-dark'] as const;
export type UiTheme = (typeof UI_THEMES)[number];

const WINDOW_NAME_PREFIX = 'CFOP_CROSS_STORE:';

function readWindowNameStore(): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  try {
    if (window.name && window.name.startsWith(WINDOW_NAME_PREFIX)) {
      const parsed: unknown = JSON.parse(window.name.slice(WINDOW_NAME_PREFIX.length));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    }
  } catch {
    // ignore malformed window.name
  }
  return {};
}

function writeWindowNameStore(store: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    window.name = WINDOW_NAME_PREFIX + JSON.stringify(store);
  } catch {
    // ignore storage errors
  }
}

export function storageGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // fall back to window.name
  }
  const store = readWindowNameStore();
  return key in store ? JSON.stringify(store[key]) : null;
}

export function storageSet(key: string, obj: unknown): void {
  if (typeof window === 'undefined') return;
  const json = JSON.stringify(obj);
  try {
    window.localStorage.setItem(key, json);
    return;
  } catch {
    // fall back to window.name
  }
  const store = readWindowNameStore();
  store[key] = obj;
  writeWindowNameStore(store);
}

export function storageGetJson<T>(key: string, fallback: T): T {
  const raw = storageGet(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isValidUiTheme(v: unknown): v is UiTheme {
  return typeof v === 'string' && (UI_THEMES as readonly string[]).includes(v);
}

/**
 * Reads initial UI theme from Cross Timer settings read-only (never writes back).
 */
export function readInitialThemeFromCrossSettings(): UiTheme {
  const parsed = storageGetJson<Record<string, unknown>>(CROSS_SETTINGS_KEY, {});
  if (parsed && isValidUiTheme(parsed.uiTheme)) {
    return parsed.uiTheme;
  }
  return 'cstimer-blue';
}

export function applyUiTheme(theme: UiTheme): void {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.setAttribute('data-ui-theme', theme);
}
