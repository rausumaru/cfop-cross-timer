import { describe, expect, it } from 'vitest';
import {
  computeBreakdown,
  computeCaseEdgeMatrix,
  computeF2lBrdSummary,
  computeRowAo12,
} from '../src/f2l-brd/stats';
import type { F2lBrdSolve } from '../src/f2l-brd/types';
import { DEFAULT_COLORS } from '../src/shared/colors';
import { calcWcaAverage, formatTime } from '../src/shared/stats';

function makeSolve(
  idx: number,
  timeMs: number,
  overrides: Partial<F2lBrdSolve> = {}
): F2lBrdSolve {
  return {
    id: idx + 1,
    timeMs,
    penalty: 'OK',
    caseId: 'D_good',
    edgePos: 'UR',
    frontColor: 'G',
    algUsed: "R' U R U R' U R U' R' U' R",
    createdAt: 1000 + idx,
    ...overrides,
  };
}

describe('F2L BRD statistics', () => {
  it('formats times consistently across sub-second, seconds, minutes, and DNF', () => {
    expect(formatTime(0)).toBe('0.00');
    expect(formatTime(1234)).toBe('1.23');
    expect(formatTime(65432)).toBe('1:05.43');
    expect(formatTime(Infinity)).toBe('DNF');
    expect(formatTime(null)).toBe('DNF');
  });

  it('computes WCA trimmed averages with DNF rules', () => {
    expect(calcWcaAverage([1000, 1200])).toBeNull();
    expect(calcWcaAverage([1000, 1200, 1400, 1600, 2000])).toBe(1400);
    expect(calcWcaAverage([1000, 1200, 1400, 1600, Infinity])).toBe(1400);
    expect(calcWcaAverage([1000, 1200, 1400, Infinity, Infinity])).toBe(Infinity);

    // 21 solves -> trim = Math.ceil(21 * 0.05) = 2, so 2 DNFs still yield a finite average
    const list21 = Array.from({ length: 19 }, () => 1000).concat([Infinity, Infinity]);
    expect(calcWcaAverage(list21)).toBe(1000);
  });

  it('computes Ao5, Ao12, Ao50, Best Ao, and success rate summary', () => {
    const solves: F2lBrdSolve[] = [
      makeSolve(0, 1000),
      makeSolve(1, 1000),
      makeSolve(2, 1000),
      makeSolve(3, 1000),
      makeSolve(4, 1000), // Ao5 = 1000 (best)
      makeSolve(5, 2000),
      makeSolve(6, 2000),
      makeSolve(7, 2000),
      makeSolve(8, 2000),
      makeSolve(9, 2000), // Ao5 = 2000
      makeSolve(10, 2000),
      makeSolve(11, 2000, { penalty: 'DNF' }), // Ao12 has 1 DNF trimmed: 5x1000 + 6x2000 -> (4*1000 + 6*2000)/10 = 1600
    ];

    const summary = computeF2lBrdSummary(solves);
    expect(summary.total).toBe(12);
    expect(summary.ok).toBe(11);
    expect(summary.dnf).toBe(1);
    expect(summary.successRate).toBeCloseTo((11 / 12) * 100, 6);
    expect(summary.ao5.best).toBe(1000);
    expect(summary.ao5.current).toBe(2000);
    expect(summary.ao12.current).toBe(1600);
    expect(summary.ao12.best).toBe(1600);
    expect(summary.ao50.current).toBeNull();
    expect(computeRowAo12(solves, 10)).toBeNull();
    expect(computeRowAo12(solves, 11)).toBe(1600);
  });

  it('computes breakdown by case and R-face color, plus 6x4 case-by-edge matrix', () => {
    const solves: F2lBrdSolve[] = [
      makeSolve(0, 1000, { caseId: 'D_good', frontColor: 'G', edgePos: 'UR' }), // R-face = R
      makeSolve(1, 1500, { caseId: 'D_good', frontColor: 'R', edgePos: 'UF' }), // R-face = B
      makeSolve(2, 2000, { caseId: 'B_bad', frontColor: 'G', edgePos: 'UR', penalty: 'DNF' }), // R-face = R
    ];

    const byCase = computeBreakdown(solves, 'case', DEFAULT_COLORS);
    expect(byCase).toHaveLength(6);
    expect(byCase[0]).toMatchObject({
      key: 'D_good',
      label: '黄色面D向き・EO good',
      shortLabel: 'D・good',
      count: 2,
      dnfCount: 0,
      meanMs: 1250,
    });
    expect(byCase[5]).toMatchObject({
      key: 'B_bad',
      label: '黄色面B向き・EO bad',
      shortLabel: 'B・bad',
      count: 1,
      dnfCount: 1,
      meanMs: null,
    });

    const byRight = computeBreakdown(solves, 'right', DEFAULT_COLORS);
    expect(byRight).toHaveLength(4);
    expect(byRight[0]).toMatchObject({
      key: 'R',
      label: '赤',
      swatchHex: DEFAULT_COLORS.R,
      count: 2,
      dnfCount: 1,
      meanMs: 1000,
    });
    expect(byRight[1]).toMatchObject({
      key: 'B',
      label: '青',
      swatchHex: DEFAULT_COLORS.B,
      count: 1,
      dnfCount: 0,
      meanMs: 1500,
    });

    const matrix = computeCaseEdgeMatrix(solves);
    expect(matrix).toHaveLength(6);
    expect(matrix[0].cells).toHaveLength(4);
    expect(matrix[0].cells[0]).toMatchObject({ edgePos: 'UF', count: 1, dnfCount: 0, meanMs: 1500 });
    expect(matrix[0].cells[1]).toMatchObject({ edgePos: 'UR', count: 1, dnfCount: 0, meanMs: 1000 });
    expect(matrix[0].cells[2]).toMatchObject({ edgePos: 'UB', count: 0, dnfCount: 0, meanMs: null });
    expect(matrix[5].cells[1]).toMatchObject({ edgePos: 'UR', count: 1, dnfCount: 1, meanMs: null });
  });
});
