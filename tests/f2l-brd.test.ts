import { afterEach, describe, expect, it } from 'vitest';
import {
  ALL_96_PATTERNS,
  BASE_CASES,
  BASE_CASE_MAP,
  DEFAULT_ALGS,
  buildPatternCubeState,
  createIdleCubeStickers,
  createMaskedStickers,
  getRightColorForFront,
  isF2lSolved,
  isF2lSolvedForOrientation,
  pickNextPattern,
  splitLeadingAuf,
  synthesizeSolutionAlg,
  verifyCustomAlgForCase,
} from '../src/f2l-brd/cases';
import { F2L_SETTINGS_KEY, loadSettings, saveAlgs, saveSettings, saveSolves } from '../src/f2l-brd/storage';
import { applyAlgorithm, getOrientationByFrontColor } from '../src/shared/cube';

const originalWindow = globalThis.window;

afterEach(() => {
  if (originalWindow === undefined) {
    // @ts-expect-error restore missing window in node env
    delete globalThis.window;
  } else {
    globalThis.window = originalWindow;
  }
});

describe('F2L BRD 96-pattern domain', () => {
  it('generates exactly 96 unique patterns (6 cases x 4 edge positions x 4 front colors)', () => {
    expect(ALL_96_PATTERNS).toHaveLength(96);
    const ids = new Set(ALL_96_PATTERNS.map((p) => p.patternId));
    expect(ids.size).toBe(96);
  });

  it('builds valid F2L-ready states, keeps D-cross masked stickers, and solves F2L cleanly for all 96 patterns', () => {
    const uEdgeCoords = {
      UF: [7, 2, 1],
      UR: [5, 1, 1],
      UB: [1, 5, 1],
      UL: [3, 4, 1],
    } as const;

    for (const pattern of ALL_96_PATTERNS) {
      const cube = buildPatternCubeState(pattern);
      const fc = getOrientationByFrontColor(pattern.frontColor, pattern.crossColor);
      const baseCase = BASE_CASE_MAP[pattern.caseId];

      // 1. Centers intact
      expect(cube.map((f) => f[4])).toEqual([fc.U, fc.R, fc.F, fc.D, fc.L, fc.B]);

      // 2. Cross intact
      expect(cube[3][1]).toBe(fc.D);
      expect(cube[2][7]).toBe(fc.F);
      expect(cube[3][5]).toBe(fc.D);
      expect(cube[1][7]).toBe(fc.R);
      expect(cube[3][7]).toBe(fc.D);
      expect(cube[5][7]).toBe(fc.B);
      expect(cube[3][3]).toBe(fc.D);
      expect(cube[4][7]).toBe(fc.L);

      // 3. Other 3 F2L slots intact (FRD, FLD, BLD)
      expect([cube[3][2], cube[2][8], cube[1][6], cube[2][5], cube[1][3]]).toEqual([
        fc.D,
        fc.F,
        fc.R,
        fc.F,
        fc.R,
      ]);
      expect([cube[3][0], cube[2][6], cube[4][8], cube[2][3], cube[4][5]]).toEqual([
        fc.D,
        fc.F,
        fc.L,
        fc.F,
        fc.L,
      ]);
      expect([cube[3][6], cube[5][8], cube[4][6], cube[5][5], cube[4][3]]).toEqual([
        fc.D,
        fc.B,
        fc.L,
        fc.B,
        fc.L,
      ]);

      // 4. BRD corner orientation matches case
      if (baseCase.orientation === 'D') {
        expect([cube[3][8], cube[1][8], cube[5][6]]).toEqual([fc.D, fc.R, fc.B]);
      } else if (baseCase.orientation === 'R') {
        expect([cube[3][8], cube[1][8], cube[5][6]]).toEqual([fc.B, fc.D, fc.R]);
      } else {
        expect([cube[3][8], cube[1][8], cube[5][6]]).toEqual([fc.R, fc.B, fc.D]);
      }

      // 5. BR edge is at pattern.edgePos with expected EO
      const [uIdx, sideFace, sideIdx] = uEdgeCoords[pattern.edgePos];
      if (baseCase.eo === 'good') {
        expect(cube[0][uIdx]).toBe(fc.B);
        expect(cube[sideFace][sideIdx]).toBe(fc.R);
      } else {
        expect(cube[0][uIdx]).toBe(fc.R);
        expect(cube[sideFace][sideIdx]).toBe(fc.B);
      }

      // 6. Masked stickers retain D-cross edges on visible faces
      const masked = createMaskedStickers(cube, pattern, 'masked');
      expect(masked[2][7]).toBe(fc.F);
      expect(masked[1][7]).toBe(fc.R);
      expect(masked[5][7]).toBe(fc.B);
      expect(masked[4][7]).toBe(fc.L);
      expect([masked[3][1], masked[3][3], masked[3][5], masked[3][7]]).toEqual([
        fc.D,
        fc.D,
        fc.D,
        fc.D,
      ]);

      // 7. Synthesized solution solves all 4 F2L slots + cross + centers
      const { fullAlg } = synthesizeSolutionAlg(pattern, DEFAULT_ALGS);
      const solvedAfter = applyAlgorithm(fullAlg, cube);
      expect(
        isF2lSolved(solvedAfter, pattern.frontColor, pattern.crossColor),
        `${pattern.patternId} solved by "${fullAlg}"`
      ).toBe(true);
    }
  });

  it('masks non-relevant stickers to X for both active and idle cubes', () => {
    const pattern = ALL_96_PATTERNS[0];
    const cube = buildPatternCubeState(pattern);
    const masked = createMaskedStickers(cube, pattern, 'masked');

    const nonMaskedCount = masked.flat().filter((c) => c !== 'X').length;
    // 6 centers + 8 cross edge stickers + 3 BRD corner stickers + 2 BR edge stickers = 19
    expect(nonMaskedCount).toBe(19);
    expect(masked[3][8]).toBe(cube[3][8]);
    expect(masked[1][8]).toBe(cube[1][8]);
    expect(masked[5][6]).toBe(cube[5][6]);

    const idle = createIdleCubeStickers();
    const idleFlat = idle.flat();
    // 6 centers + 8 cross edge stickers = 14 non-masked, 40 'X'
    expect(idleFlat.filter((c) => c !== 'X')).toHaveLength(14);
    expect(idleFlat.filter((c) => c === 'X')).toHaveLength(40);
    expect(idle[2][7]).toBe('G');
    expect(idle[1][7]).toBe('R');

    const full = createMaskedStickers(cube, pattern, 'full');
    expect(full.flat().filter((c) => c === 'X')).toHaveLength(0);
  });

  it('uses good/bad EO labels, maps F->R face colors, and splits leading AUF cleanly', () => {
    expect(BASE_CASE_MAP.D_good.label).toBe('黄色面D向き・EO good');
    expect(BASE_CASE_MAP.D_good.shortLabel).toBe('D・good');
    expect(BASE_CASE_MAP.B_bad.label).toBe('黄色面B向き・EO bad');
    expect(BASE_CASE_MAP.B_bad.shortLabel).toBe('B・bad');

    expect(getRightColorForFront('G')).toBe('R');
    expect(getRightColorForFront('R')).toBe('B');
    expect(getRightColorForFront('B')).toBe('O');
    expect(getRightColorForFront('O')).toBe('G');

    expect(splitLeadingAuf("U' R' U R")).toEqual({
      preAuf: "U'",
      bodyAlg: "R' U R",
    });
    expect(splitLeadingAuf("R' U R")).toEqual({
      preAuf: '',
      bodyAlg: "R' U R",
    });
  });

  it('verifies default and custom leading-U algorithms and rejects invalid ones', () => {
    for (const c of BASE_CASES) {
      const res = verifyCustomAlgForCase(c.id, DEFAULT_ALGS[c.id]);
      expect(res.valid).toBe(true);
      expect(res.detectedBaseEdge).toBe(c.defaultBaseEdge);
    }

    // Custom alg with leading U moves the base edge from UR to UB
    const custom = "U R' U' R U R' U' R";
    const check = verifyCustomAlgForCase('R_good', custom);
    expect(check.valid).toBe(true);
    expect(check.detectedBaseEdge).toBe('UB');

    // For pattern at UR, preAuf = U' folds with U into ""
    const urPattern = ALL_96_PATTERNS.find(
      (p) => p.caseId === 'R_good' && p.edgePos === 'UR' && p.frontColor === 'G'
    )!;
    const synth = synthesizeSolutionAlg(urPattern, {
      ...DEFAULT_ALGS,
      R_good: custom,
    });
    expect(synth.fullAlg).toBe("R' U' R U R' U' R");
    const after = applyAlgorithm(synth.fullAlg, buildPatternCubeState(urPattern));
    expect(isF2lSolved(after, 'G', 'Y')).toBe(true);

    // Rejects broken/mismatched algs
    expect(verifyCustomAlgForCase('D_good', '').valid).toBe(false);
    expect(verifyCustomAlgForCase('D_good', 'Q2').valid).toBe(false);
    expect(verifyCustomAlgForCase('D_good', "R U R'").valid).toBe(false);
    expect(verifyCustomAlgForCase('D_good', DEFAULT_ALGS.D_bad).valid).toBe(false);
    expect(verifyCustomAlgForCase('D_good', 'M2').valid).toBe(false);
  });

  it('accepts custom algorithms with whole-cube rotations (y, y\', x) when F2L is solved in the rotated orientation', () => {
    const rotAlgs: Array<{ caseId: 'D_good' | 'D_bad' | 'R_good'; alg: string }> = [
      { caseId: 'D_good', alg: "y F' U F U F' U F U' F' U' F" },
      { caseId: 'D_bad', alg: "y F' U F U l F' l'" },
      { caseId: 'D_bad', alg: "y' B' U B U r B' r'" },
      { caseId: 'R_good', alg: "y2 L' U' L U L' U' L" },
      { caseId: 'R_good', alg: "y F' U' F U F' U' F" },
      { caseId: 'R_good', alg: "y' B' U' B U B' U' B" },
      { caseId: 'R_good', alg: "y F' U' F U F' U' F x" },
    ];

    for (const { caseId, alg } of rotAlgs) {
      const check = verifyCustomAlgForCase(caseId, alg);
      expect(check.valid, `${caseId} / "${alg}": ${check.reason ?? ''}`).toBe(true);
      expect(check.detectedBaseEdge).not.toBeNull();

      const pattern = ALL_96_PATTERNS.find(
        (p) => p.caseId === caseId && p.edgePos === 'UF' && p.frontColor === 'G'
      )!;
      const synth = synthesizeSolutionAlg(pattern, {
        ...DEFAULT_ALGS,
        [caseId]: alg,
      });
      const after = applyAlgorithm(synth.fullAlg, buildPatternCubeState(pattern));
      expect(
        isF2lSolvedForOrientation(after, {
          U: after[0][4],
          R: after[1][4],
          F: after[2][4],
          D: after[3][4],
          L: after[4][4],
          B: after[5][4],
        })
      ).toBe(true);
    }

    // Wrong slot/case even with rotation must still be rejected
    expect(verifyCustomAlgForCase('D_good', "y' R' U R").valid).toBe(false);
  });

  it('reads initial uiTheme read-only, enables Ao5 by default, and migrates legacy breakdownAxis values', () => {
    const store = new Map<string, string>([
      ['cfop_cross_timer_settings_v1', JSON.stringify({ uiTheme: 'cstimer-dark', inspectionMode: 'wca' })],
      ['cfop_cross_timer_solves_v2', JSON.stringify({ 'standard|free|with': [{ id: 1 }] })],
    ]);

    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    // @ts-expect-error minimal window mock for storage test
    globalThis.window = { localStorage: mockStorage, name: '' };

    const loaded = loadSettings();
    expect(loaded.uiTheme).toBe('cstimer-dark');
    expect(loaded.hiddenChartSeries).toEqual(['ao50']);

    store.set(F2L_SETTINGS_KEY, JSON.stringify({ breakdownAxis: 'front' }));
    expect(loadSettings().breakdownAxis).toBe('right');

    store.set(
      F2L_SETTINGS_KEY,
      JSON.stringify({ breakdownAxis: 'edge', hiddenChartSeries: ['ao5', 'ao12', 'ao50'] })
    );
    const migrated = loadSettings();
    expect(migrated.breakdownAxis).toBe('case_edge');
    expect(migrated.hiddenChartSeries).toEqual(['ao50']);

    saveSettings({ ...loaded, uiTheme: 'cstimer-warm' });
    saveSolves([]);
    saveAlgs(DEFAULT_ALGS);

    expect(store.get('cfop_cross_timer_settings_v1')).toBe(
      JSON.stringify({ uiTheme: 'cstimer-dark', inspectionMode: 'wca' })
    );
    expect(store.get('cfop_cross_timer_solves_v2')).toBe(
      JSON.stringify({ 'standard|free|with': [{ id: 1 }] })
    );
  });

  it('excludes the same caseId from consecutive patterns in pickNextPattern', () => {
    // When prev is null, all 96 patterns are eligible
    const first = pickNextPattern(null, () => 0);
    const last = pickNextPattern(null, () => 0.999999);
    expect(first.patternId).toBe(ALL_96_PATTERNS[0].patternId);
    expect(last.patternId).toBe(ALL_96_PATTERNS[ALL_96_PATTERNS.length - 1].patternId);

    // For every case, none of the 80 eligible candidates share prev.caseId
    for (const c of BASE_CASES) {
      const prev = ALL_96_PATTERNS.find((p) => p.caseId === c.id)!;
      const seen = new Set<string>();
      for (let i = 0; i < 80; i++) {
        const next = pickNextPattern(prev, () => i / 80);
        expect(next.caseId).not.toBe(prev.caseId);
        seen.add(next.patternId);
      }
      expect(seen.size).toBe(80);

      // Edge rng values (0 and 1) also clamp safely without repeating caseId
      expect(pickNextPattern(prev, () => 0).caseId).not.toBe(prev.caseId);
      expect(pickNextPattern(prev, () => 1).caseId).not.toBe(prev.caseId);
    }

    // Consecutive draws with deterministic LCG never repeat the same caseId
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    let current = pickNextPattern(null, rng);
    for (let i = 0; i < 200; i++) {
      const next = pickNextPattern(current, rng);
      expect(next.caseId).not.toBe(current.caseId);
      current = next;
    }
  });
});
