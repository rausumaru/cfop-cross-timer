import {
  isValidUiTheme,
  readInitialThemeFromCrossSettings,
  storageGet,
  storageSet,
} from '../shared/storage';
import { BASE_CASES, DEFAULT_ALGS } from './cases';
import type {
  BaseCaseId,
  BreakdownAxis,
  ChartView,
  CustomAlgsMap,
  F2lBrdSettings,
  F2lBrdSolve,
  PracticeMode,
} from './types';

export const F2L_SOLVES_KEY = 'f2l_brd_solves_v1';
export const F2L_SETTINGS_KEY = 'f2l_brd_settings_v1';
export const F2L_ALGS_KEY = 'f2l_brd_algs_v1';

const VALID_CASE_IDS = new Set<string>(BASE_CASES.map((c) => c.id));
const VALID_EDGES = new Set<string>(['UF', 'UR', 'UB', 'UL']);
const VALID_FRONTS = new Set<string>(['G', 'R', 'B', 'O']);

export function getDefaultSettings(): F2lBrdSettings {
  return {
    uiTheme: readInitialThemeFromCrossSettings(),
    practiceMode: 'timed',
    showUBackStrips: true,
    chartView: 'ao',
    breakdownAxis: 'case',
    hiddenChartSeries: ['ao50'],
  };
}

export function loadSolves(): F2lBrdSolve[] {
  try {
    const raw = storageGet(F2L_SOLVES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item): item is F2lBrdSolve => {
      if (!item || typeof item !== 'object') return false;
      const r = item as Record<string, unknown>;
      return (
        typeof r.id === 'number' &&
        (typeof r.timeMs === 'number' || r.timeMs === null) &&
        (r.penalty === 'OK' || r.penalty === 'DNF') &&
        typeof r.caseId === 'string' &&
        VALID_CASE_IDS.has(r.caseId) &&
        typeof r.edgePos === 'string' &&
        VALID_EDGES.has(r.edgePos) &&
        typeof r.frontColor === 'string' &&
        VALID_FRONTS.has(r.frontColor) &&
        typeof r.algUsed === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function saveSolves(solves: ReadonlyArray<F2lBrdSolve>): void {
  storageSet(F2L_SOLVES_KEY, solves);
}

export function loadSettings(): F2lBrdSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = storageGet(F2L_SETTINGS_KEY);
    if (!raw) return defaults;
    const s = JSON.parse(raw) as Record<string, unknown>;

    const uiTheme = isValidUiTheme(s.uiTheme) ? s.uiTheme : defaults.uiTheme;
    const practiceMode: PracticeMode =
      s.practiceMode === 'timed' || s.practiceMode === 'review'
        ? s.practiceMode
        : defaults.practiceMode;
    const showUBackStrips =
      typeof s.showUBackStrips === 'boolean'
        ? s.showUBackStrips
        : defaults.showUBackStrips;
    const chartView: ChartView =
      s.chartView === 'ao' || s.chartView === 'breakdown' || s.chartView === 'dist'
        ? s.chartView
        : defaults.chartView;
    let breakdownAxis: BreakdownAxis = defaults.breakdownAxis;
    if (
      s.breakdownAxis === 'case' ||
      s.breakdownAxis === 'right' ||
      s.breakdownAxis === 'case_edge'
    ) {
      breakdownAxis = s.breakdownAxis;
    } else if (s.breakdownAxis === 'front') {
      breakdownAxis = 'right';
    } else if (s.breakdownAxis === 'edge') {
      breakdownAxis = 'case_edge';
    }

    let hiddenChartSeries = [...defaults.hiddenChartSeries];
    if (Array.isArray(s.hiddenChartSeries)) {
      hiddenChartSeries = s.hiddenChartSeries.filter(
        (x): x is string => typeof x === 'string'
      );
      const aoKeys = ['ao5', 'ao12', 'ao50'];
      if (aoKeys.every((k) => hiddenChartSeries.includes(k))) {
        hiddenChartSeries = hiddenChartSeries.filter((k) => k !== 'ao5' && k !== 'ao12');
      }
    }

    return {
      uiTheme,
      practiceMode,
      showUBackStrips,
      chartView,
      breakdownAxis,
      hiddenChartSeries,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: F2lBrdSettings): void {
  storageSet(F2L_SETTINGS_KEY, settings);
}

export function loadAlgs(): CustomAlgsMap {
  const algs: CustomAlgsMap = { ...DEFAULT_ALGS };
  try {
    const raw = storageGet(F2L_ALGS_KEY);
    if (!raw) return algs;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const c of BASE_CASES) {
      const val = parsed[c.id as BaseCaseId];
      if (typeof val === 'string' && val.trim().length > 0) {
        algs[c.id] = val.trim();
      }
    }
  } catch {
    // fall back to defaults
  }
  return algs;
}

export function saveAlgs(algs: CustomAlgsMap): void {
  storageSet(F2L_ALGS_KEY, algs);
}
