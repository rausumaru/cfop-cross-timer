import type { BreakdownBarItem, ChartPoint } from '../shared/charts';
import type { ColorPalette } from '../shared/colors';
import {
  calcCurrentAndBestAo,
  calcProvisionalMean,
  calcSuccessSummary,
  calcWcaAverage,
} from '../shared/stats';
import {
  BASE_CASES,
  EDGE_POSITIONS,
  FRONT_COLOR_LABELS,
  RIGHT_COLORS,
  getRightColorForFront,
} from './cases';
import type { BaseCaseId, BreakdownAxis, EdgePosition, F2lBrdSolve } from './types';

export function getSolveEffectiveMs(solve: F2lBrdSolve): number | null {
  if (solve.penalty === 'DNF') return Infinity;
  return typeof solve.timeMs === 'number' ? solve.timeMs : null;
}

export interface F2lBrdSummaryStats {
  ao5: { current: number | null; best: number | null };
  ao12: { current: number | null; best: number | null };
  ao50: { current: number | null; best: number | null };
  total: number;
  ok: number;
  dnf: number;
  successRate: number | null;
}

export function computeF2lBrdSummary(solves: ReadonlyArray<F2lBrdSolve>): F2lBrdSummaryStats {
  const vals = solves.map(getSolveEffectiveMs);
  const ao5 = calcCurrentAndBestAo(vals, 5);
  const ao12 = calcCurrentAndBestAo(vals, 12);
  const ao50 = calcCurrentAndBestAo(vals, 50);
  const summary = calcSuccessSummary(solves.map((s) => s.penalty));
  return {
    ao5,
    ao12,
    ao50,
    total: summary.total,
    ok: summary.ok,
    dnf: summary.dnf,
    successRate: summary.rate,
  };
}

export function computeRowAo12(
  solves: ReadonlyArray<F2lBrdSolve>,
  index: number
): number | null {
  if (index < 11 || index >= solves.length) return null;
  const slice = solves.slice(index - 11, index + 1).map(getSolveEffectiveMs);
  return calcWcaAverage(slice);
}

export function computeAoTrendSeries(solves: ReadonlyArray<F2lBrdSolve>): {
  ao5: ChartPoint[];
  ao12: ChartPoint[];
  ao50: ChartPoint[];
} {
  const vals = solves.map(getSolveEffectiveMs);
  const ao5: ChartPoint[] = [];
  const ao12: ChartPoint[] = [];
  const ao50: ChartPoint[] = [];

  const buildPoint = (idx: number, slice: ReadonlyArray<number | null>): ChartPoint | null => {
    const ao = calcWcaAverage(slice);
    if (ao === null) return null;
    if (ao !== Infinity) {
      return { idx, val: ao, provisional: false };
    }
    const prov = calcProvisionalMean(slice);
    return { idx, val: prov === null ? Infinity : prov, provisional: true };
  };

  for (let i = 4; i < vals.length; i++) {
    const p5 = buildPoint(i, vals.slice(i - 4, i + 1));
    if (p5) ao5.push(p5);
    if (i >= 11) {
      const p12 = buildPoint(i, vals.slice(i - 11, i + 1));
      if (p12) ao12.push(p12);
    }
    if (i >= 49) {
      const p50 = buildPoint(i, vals.slice(i - 49, i + 1));
      if (p50) ao50.push(p50);
    }
  }

  return { ao5, ao12, ao50 };
}

function summarizeBucket(
  bucket: ReadonlyArray<F2lBrdSolve>
): { meanMs: number | null; count: number; dnfCount: number } {
  const count = bucket.length;
  let dnfCount = 0;
  let sumOk = 0;
  let okCount = 0;
  for (const s of bucket) {
    if (s.penalty === 'DNF') {
      dnfCount++;
    } else if (typeof s.timeMs === 'number') {
      sumOk += s.timeMs;
      okCount++;
    }
  }
  return {
    meanMs: okCount > 0 ? sumOk / okCount : null,
    count,
    dnfCount,
  };
}

export function computeBreakdown(
  solves: ReadonlyArray<F2lBrdSolve>,
  axis: Extract<BreakdownAxis, 'case' | 'right'> | BreakdownAxis,
  palette: ColorPalette
): BreakdownBarItem[] {
  if (axis === 'right') {
    return RIGHT_COLORS.map((rc) => {
      const bucket = solves.filter((s) => getRightColorForFront(s.frontColor) === rc);
      const { meanMs, count, dnfCount } = summarizeBucket(bucket);
      return {
        key: rc,
        label: FRONT_COLOR_LABELS[rc],
        swatchHex: palette[rc],
        meanMs,
        count,
        dnfCount,
      };
    });
  }

  return BASE_CASES.map((c) => {
    const bucket = solves.filter((s) => s.caseId === c.id);
    const { meanMs, count, dnfCount } = summarizeBucket(bucket);
    return {
      key: c.id,
      label: c.label,
      shortLabel: c.shortLabel,
      meanMs,
      count,
      dnfCount,
    };
  });
}

export interface CaseEdgeMatrixCell {
  caseId: BaseCaseId;
  edgePos: EdgePosition;
  meanMs: number | null;
  count: number;
  dnfCount: number;
}

export interface CaseEdgeMatrixRow {
  caseId: BaseCaseId;
  label: string;
  shortLabel: string;
  cells: CaseEdgeMatrixCell[];
}

export function computeCaseEdgeMatrix(
  solves: ReadonlyArray<F2lBrdSolve>
): CaseEdgeMatrixRow[] {
  return BASE_CASES.map((c) => ({
    caseId: c.id,
    label: c.label,
    shortLabel: c.shortLabel,
    cells: EDGE_POSITIONS.map((edgePos) => {
      const bucket = solves.filter(
        (s) => s.caseId === c.id && s.edgePos === edgePos
      );
      const { meanMs, count, dnfCount } = summarizeBucket(bucket);
      return {
        caseId: c.id,
        edgePos,
        meanMs,
        count,
        dnfCount,
      };
    }),
  }));
}
