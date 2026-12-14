import {
  applyAlgorithm,
  combineLeadingU,
  createSolvedCube,
  getOrientationByFrontColor,
  invertAlgorithm,
  parseAlgorithm,
  type CrossColor,
  type CubeState,
  type FaceColors,
  type FaceIndex,
  type FrontColor,
  type StickerColor,
} from '../shared/cube';
import type {
  BaseCaseId,
  CustomAlgsMap,
  DrillPattern,
  EdgePosition,
  F2lBrdCaseDef,
  MaskMode,
} from './types';

export const BASE_CASES: readonly F2lBrdCaseDef[] = [
  {
    id: 'D_good',
    label: '黄色面D向き・EO good',
    shortLabel: 'D・good',
    orientation: 'D',
    eo: 'good',
    defaultBaseEdge: 'UR',
    defaultAlg: "R' U R U R' U R U' R' U' R",
  },
  {
    id: 'D_bad',
    label: '黄色面D向き・EO bad',
    shortLabel: 'D・bad',
    orientation: 'D',
    eo: 'bad',
    defaultBaseEdge: 'UL',
    defaultAlg: "R' U R U f R' f'",
  },
  {
    id: 'R_good',
    label: '黄色面R向き・EO good',
    shortLabel: 'R・good',
    orientation: 'R',
    eo: 'good',
    defaultBaseEdge: 'UR',
    defaultAlg: "R' U' R U R' U' R",
  },
  {
    id: 'R_bad',
    label: '黄色面R向き・EO bad',
    shortLabel: 'R・bad',
    orientation: 'R',
    eo: 'bad',
    defaultBaseEdge: 'UB',
    defaultAlg: "R' U2 R' F R F' R",
  },
  {
    id: 'B_good',
    label: '黄色面B向き・EO good',
    shortLabel: 'B・good',
    orientation: 'B',
    eo: 'good',
    defaultBaseEdge: 'UR',
    defaultAlg: "R' U R U' R' U R",
  },
  {
    id: 'B_bad',
    label: '黄色面B向き・EO bad',
    shortLabel: 'B・bad',
    orientation: 'B',
    eo: 'bad',
    defaultBaseEdge: 'UF',
    defaultAlg: "R' U R f R f'",
  },
] as const;

export const BASE_CASE_MAP: Readonly<Record<BaseCaseId, F2lBrdCaseDef>> = {
  D_good: BASE_CASES[0],
  D_bad: BASE_CASES[1],
  R_good: BASE_CASES[2],
  R_bad: BASE_CASES[3],
  B_good: BASE_CASES[4],
  B_bad: BASE_CASES[5],
};

export const DEFAULT_ALGS: CustomAlgsMap = {
  D_good: BASE_CASES[0].defaultAlg,
  D_bad: BASE_CASES[1].defaultAlg,
  R_good: BASE_CASES[2].defaultAlg,
  R_bad: BASE_CASES[3].defaultAlg,
  B_good: BASE_CASES[4].defaultAlg,
  B_bad: BASE_CASES[5].defaultAlg,
};

export const EDGE_POSITIONS: readonly EdgePosition[] = ['UF', 'UR', 'UB', 'UL'] as const;

// Looking down at U face, clockwise order: UB -> UR -> UF -> UL -> UB
export const U_EDGE_CLOCKWISE_RING: readonly EdgePosition[] = ['UB', 'UR', 'UF', 'UL'] as const;

export const FRONT_COLORS: readonly FrontColor[] = ['G', 'R', 'B', 'O'] as const;
export const RIGHT_COLORS: readonly FrontColor[] = ['R', 'B', 'O', 'G'] as const;

export const FRONT_COLOR_LABELS: Readonly<Record<FrontColor, string>> = {
  G: '緑',
  R: '赤',
  B: '青',
  O: '橙',
};

export const SIDE_COLOR_LABELS = FRONT_COLOR_LABELS;

export function getRightColorForFront(
  frontColor: FrontColor,
  crossColor: CrossColor = 'Y'
): FrontColor {
  return getOrientationByFrontColor(frontColor, crossColor).R as FrontColor;
}

export const ALL_96_PATTERNS: readonly DrillPattern[] = (() => {
  const list: DrillPattern[] = [];
  for (const c of BASE_CASES) {
    for (const edgePos of EDGE_POSITIONS) {
      for (const frontColor of FRONT_COLORS) {
        list.push({
          patternId: `${c.id}|${edgePos}|${frontColor}`,
          caseId: c.id,
          edgePos,
          frontColor,
          crossColor: 'Y',
          cornerSource: 'native',
        });
      }
    }
  }
  return list;
})();

export type PreAufMove = '' | 'U' | "U'" | 'U2';

export function getPreAufMove(fromEdge: EdgePosition, toEdge: EdgePosition): PreAufMove {
  const fromIdx = U_EDGE_CLOCKWISE_RING.indexOf(fromEdge);
  const toIdx = U_EDGE_CLOCKWISE_RING.indexOf(toEdge);
  const diff = (toIdx - fromIdx + 4) % 4;
  if (diff === 1) return 'U';
  if (diff === 2) return 'U2';
  if (diff === 3) return "U'";
  return '';
}

export function buildPatternCubeState(pattern: DrillPattern): CubeState {
  const baseCase = BASE_CASE_MAP[pattern.caseId];
  const faceColors = getOrientationByFrontColor(pattern.frontColor, pattern.crossColor);
  const solved = createSolvedCube(faceColors);
  const setupAlg = invertAlgorithm(baseCase.defaultAlg);
  const preAuf = getPreAufMove(baseCase.defaultBaseEdge, pattern.edgePos);
  const cube = applyAlgorithm(setupAlg, solved);
  return preAuf ? applyAlgorithm(preAuf, cube) : cube;
}

const U_EDGE_SLOTS: Readonly<
  Record<EdgePosition, { uIdx: number; sideFace: FaceIndex; sideIdx: number }>
> = {
  UF: { uIdx: 7, sideFace: 2, sideIdx: 1 },
  UR: { uIdx: 5, sideFace: 1, sideIdx: 1 },
  UB: { uIdx: 1, sideFace: 5, sideIdx: 1 },
  UL: { uIdx: 3, sideFace: 4, sideIdx: 1 },
};

export function isF2lSolved(
  cube: CubeState,
  frontColor: FrontColor,
  crossColor: CrossColor = 'Y'
): boolean {
  return isF2lSolvedForOrientation(cube, getOrientationByFrontColor(frontColor, crossColor));
}

export function isF2lSolvedForOrientation(cube: CubeState, fc: FaceColors): boolean {

  // Centers
  if (
    cube[0][4] !== fc.U ||
    cube[1][4] !== fc.R ||
    cube[2][4] !== fc.F ||
    cube[3][4] !== fc.D ||
    cube[4][4] !== fc.L ||
    cube[5][4] !== fc.B
  ) {
    return false;
  }

  // Cross edges (DF, DR, DB, DL)
  if (
    cube[3][1] !== fc.D ||
    cube[2][7] !== fc.F ||
    cube[3][5] !== fc.D ||
    cube[1][7] !== fc.R ||
    cube[3][7] !== fc.D ||
    cube[5][7] !== fc.B ||
    cube[3][3] !== fc.D ||
    cube[4][7] !== fc.L
  ) {
    return false;
  }

  // FRD slot
  if (
    cube[3][2] !== fc.D ||
    cube[2][8] !== fc.F ||
    cube[1][6] !== fc.R ||
    cube[2][5] !== fc.F ||
    cube[1][3] !== fc.R
  ) {
    return false;
  }

  // FLD slot
  if (
    cube[3][0] !== fc.D ||
    cube[2][6] !== fc.F ||
    cube[4][8] !== fc.L ||
    cube[2][3] !== fc.F ||
    cube[4][5] !== fc.L
  ) {
    return false;
  }

  // BLD slot
  if (
    cube[3][6] !== fc.D ||
    cube[5][8] !== fc.B ||
    cube[4][6] !== fc.L ||
    cube[5][5] !== fc.B ||
    cube[4][3] !== fc.L
  ) {
    return false;
  }

  // BRD slot
  if (
    cube[3][8] !== fc.D ||
    cube[1][8] !== fc.R ||
    cube[5][6] !== fc.B ||
    cube[1][5] !== fc.R ||
    cube[5][3] !== fc.B
  ) {
    return false;
  }

  return true;
}

export interface AlgVerificationResult {
  valid: boolean;
  detectedBaseEdge: EdgePosition | null;
  reason?: string;
}

export function verifyCustomAlgForCase(
  caseId: BaseCaseId,
  alg: string
): AlgVerificationResult {
  const baseCase = BASE_CASE_MAP[caseId];
  let tokens: string[];
  try {
    tokens = parseAlgorithm(alg);
  } catch (err) {
    return {
      valid: false,
      detectedBaseEdge: null,
      reason: err instanceof Error ? err.message : '手順の記法が不正です',
    };
  }
  if (tokens.length === 0) {
    return { valid: false, detectedBaseEdge: null, reason: '手順が空です' };
  }

  const fc = getOrientationByFrontColor('G', 'Y');
  const solved = createSolvedCube(fc);
  const normalizedAlg = tokens.join(' ');
  const afterSample = applyAlgorithm(normalizedAlg, solved);
  const afterFc: FaceColors = {
    U: afterSample[0][4],
    R: afterSample[1][4],
    F: afterSample[2][4],
    D: afterSample[3][4],
    L: afterSample[4][4],
    B: afterSample[5][4],
  };
  const solvedAfter = createSolvedCube(afterFc);
  const inv = invertAlgorithm(normalizedAlg);
  const c = applyAlgorithm(inv, solvedAfter);

  // Check centers, cross, and the other 3 F2L slots
  const centersOk =
    c[0][4] === fc.U &&
    c[1][4] === fc.R &&
    c[2][4] === fc.F &&
    c[3][4] === fc.D &&
    c[4][4] === fc.L &&
    c[5][4] === fc.B;
  if (!centersOk) {
    return { valid: false, detectedBaseEdge: null, reason: 'センター位置が維持されません' };
  }

  const crossOk =
    c[3][1] === fc.D &&
    c[2][7] === fc.F &&
    c[3][5] === fc.D &&
    c[1][7] === fc.R &&
    c[3][7] === fc.D &&
    c[5][7] === fc.B &&
    c[3][3] === fc.D &&
    c[4][7] === fc.L;
  if (!crossOk) {
    return { valid: false, detectedBaseEdge: null, reason: 'クロスが崩れます' };
  }

  const otherSlotsOk =
    // FRD
    c[3][2] === fc.D &&
    c[2][8] === fc.F &&
    c[1][6] === fc.R &&
    c[2][5] === fc.F &&
    c[1][3] === fc.R &&
    // FLD
    c[3][0] === fc.D &&
    c[2][6] === fc.F &&
    c[4][8] === fc.L &&
    c[2][3] === fc.F &&
    c[4][5] === fc.L &&
    // BLD
    c[3][6] === fc.D &&
    c[5][8] === fc.B &&
    c[4][6] === fc.L &&
    c[5][5] === fc.B &&
    c[4][3] === fc.L;
  if (!otherSlotsOk) {
    return { valid: false, detectedBaseEdge: null, reason: '他のF2Lスロットが崩れます' };
  }

  // Check BRD corner orientation
  const dCol = c[3][8];
  const rCol = c[1][8];
  const bCol = c[5][6];
  const expectedCorner =
    baseCase.orientation === 'D'
      ? dCol === fc.D && rCol === fc.R && bCol === fc.B
      : baseCase.orientation === 'R'
        ? dCol === fc.B && rCol === fc.D && bCol === fc.R
        : dCol === fc.R && rCol === fc.B && bCol === fc.D;
  if (!expectedCorner) {
    return {
      valid: false,
      detectedBaseEdge: null,
      reason: `BRDコーナーの向き（${baseCase.label}）と一致しません`,
    };
  }

  // Locate BR edge on U layer and verify EO
  for (const pos of EDGE_POSITIONS) {
    const slot = U_EDGE_SLOTS[pos];
    const uSticker = c[0][slot.uIdx];
    const sSticker = c[slot.sideFace][slot.sideIdx];
    const hasBrColors =
      (uSticker === fc.R && sSticker === fc.B) ||
      (uSticker === fc.B && sSticker === fc.R);
    if (!hasBrColors) continue;

    const isGoodEo = uSticker === fc.B && sSticker === fc.R;
    const expectedGood = baseCase.eo === 'good';
    if (isGoodEo !== expectedGood) {
      return {
        valid: false,
        detectedBaseEdge: pos,
        reason: `エッジEO（${expectedGood ? 'good' : 'bad'}）が一致しません`,
      };
    }

    // Confirm applying the algorithm completes F2L (allowing whole-cube rotation)
    const after = applyAlgorithm(normalizedAlg, c);
    if (!isF2lSolvedForOrientation(after, afterFc)) {
      return { valid: false, detectedBaseEdge: null, reason: 'F2Lが完成しません' };
    }
    return { valid: true, detectedBaseEdge: pos };
  }

  return {
    valid: false,
    detectedBaseEdge: null,
    reason: 'BRエッジがU層に見つかりません',
  };
}

export function splitLeadingAuf(alg: string): { preAuf: PreAufMove; bodyAlg: string } {
  const parts = alg.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? '';
  if (first === 'U' || first === "U'" || first === 'U2') {
    return {
      preAuf: first,
      bodyAlg: parts.slice(1).join(' '),
    };
  }
  return {
    preAuf: '',
    bodyAlg: parts.join(' '),
  };
}

export function synthesizeSolutionAlg(
  pattern: DrillPattern,
  algs: CustomAlgsMap
): { fullAlg: string; preAuf: PreAufMove; bodyAlg: string } {
  const baseCase = BASE_CASE_MAP[pattern.caseId];
  const rawAlg = (algs[pattern.caseId] || baseCase.defaultAlg).trim();
  const check = verifyCustomAlgForCase(pattern.caseId, rawAlg);
  const baseEdge =
    check.valid && check.detectedBaseEdge
      ? check.detectedBaseEdge
      : baseCase.defaultBaseEdge;

  const preAuf = getPreAufMove(pattern.edgePos, baseEdge);
  let fullAlg: string;
  try {
    fullAlg = combineLeadingU(preAuf, rawAlg);
  } catch {
    fullAlg = preAuf ? `${preAuf} ${rawAlg}` : rawAlg;
  }

  const split = splitLeadingAuf(fullAlg);
  return {
    fullAlg,
    preAuf: split.preAuf,
    bodyAlg: split.bodyAlg,
  };
}

const CROSS_EDGE_COORDS: ReadonlyArray<[FaceIndex, number]> = [
  [3, 1],
  [2, 7],
  [3, 5],
  [1, 7],
  [3, 7],
  [5, 7],
  [3, 3],
  [4, 7],
];

export function createIdleCubeStickers(
  frontColor: FrontColor = 'G',
  crossColor: CrossColor = 'Y'
): StickerColor[][] {
  const solved = createSolvedCube(getOrientationByFrontColor(frontColor, crossColor));
  const masked: StickerColor[][] = Array.from({ length: 6 }, () =>
    Array<StickerColor>(9).fill('X')
  );

  for (let f = 0; f < 6; f++) {
    masked[f][4] = solved[f][4];
  }
  for (const [f, idx] of CROSS_EDGE_COORDS) {
    masked[f][idx] = solved[f][idx];
  }
  return masked;
}

export function createMaskedStickers(
  cube: CubeState,
  pattern: DrillPattern,
  maskMode: MaskMode = 'masked'
): StickerColor[][] {
  if (maskMode === 'full') {
    return cube.map((face) => [...face]);
  }

  const masked: StickerColor[][] = Array.from({ length: 6 }, () =>
    Array<StickerColor>(9).fill('X')
  );

  // 6 centers
  for (let f = 0; f < 6; f++) {
    masked[f][4] = cube[f][4];
  }

  // 4 cross edges (DF, DR, DB, DL)
  for (const [f, idx] of CROSS_EDGE_COORDS) {
    masked[f][idx] = cube[f][idx];
  }

  // BRD corner (D[8], R[8], B[6])
  masked[3][8] = cube[3][8];
  masked[1][8] = cube[1][8];
  masked[5][6] = cube[5][6];

  // BR edge at its U-layer position
  const slot = U_EDGE_SLOTS[pattern.edgePos];
  masked[0][slot.uIdx] = cube[0][slot.uIdx];
  masked[slot.sideFace][slot.sideIdx] = cube[slot.sideFace][slot.sideIdx];

  return masked;
}

export function pickNextPattern(
  prev: DrillPattern | null,
  rng: () => number = Math.random
): DrillPattern {
  const candidates = prev
    ? ALL_96_PATTERNS.filter((p) => p.patternId !== prev.patternId)
    : ALL_96_PATTERNS;
  const idx = Math.floor(rng() * candidates.length);
  return candidates[Math.min(candidates.length - 1, Math.max(0, idx))];
}
