import type { ColorCode } from './colors';

export type FaceIndex = 0 | 1 | 2 | 3 | 4 | 5; // 0:U, 1:R, 2:F, 3:D, 4:L, 5:B
export type StickerColor = ColorCode | 'X';
export type CubeState = [
  ColorCode[],
  ColorCode[],
  ColorCode[],
  ColorCode[],
  ColorCode[],
  ColorCode[],
];
export type FrontColor = 'G' | 'R' | 'B' | 'O';
export type CrossColor = 'Y' | 'W';

export interface FaceColors {
  U: ColorCode;
  R: ColorCode;
  F: ColorCode;
  D: ColorCode;
  L: ColorCode;
  B: ColorCode;
}

export const FACE_INDEX = {
  U: 0,
  R: 1,
  F: 2,
  D: 3,
  L: 4,
  B: 5,
} as const satisfies Record<keyof FaceColors, FaceIndex>;

const DEFAULT_FACE_COLORS: FaceColors = {
  U: 'W',
  R: 'R',
  F: 'G',
  D: 'Y',
  L: 'O',
  B: 'B',
};

const YELLOW_CROSS_ORIENTATIONS: Record<FrontColor, FaceColors> = {
  G: { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' },
  R: { U: 'W', R: 'B', F: 'R', D: 'Y', L: 'G', B: 'O' },
  B: { U: 'W', R: 'O', F: 'B', D: 'Y', L: 'R', B: 'G' },
  O: { U: 'W', R: 'G', F: 'O', D: 'Y', L: 'B', B: 'R' },
};

const WHITE_CROSS_ORIENTATIONS: Record<FrontColor, FaceColors> = {
  G: { U: 'Y', R: 'O', F: 'G', D: 'W', L: 'R', B: 'B' },
  O: { U: 'Y', R: 'B', F: 'O', D: 'W', L: 'G', B: 'R' },
  B: { U: 'Y', R: 'R', F: 'B', D: 'W', L: 'O', B: 'G' },
  R: { U: 'Y', R: 'G', F: 'R', D: 'W', L: 'B', B: 'O' },
};

export function getOrientationByFrontColor(
  frontColor: FrontColor,
  crossColor: CrossColor = 'Y'
): FaceColors {
  return crossColor === 'Y'
    ? YELLOW_CROSS_ORIENTATIONS[frontColor]
    : WHITE_CROSS_ORIENTATIONS[frontColor];
}

export function createSolvedCube(colors: FaceColors = DEFAULT_FACE_COLORS): CubeState {
  return [
    Array<ColorCode>(9).fill(colors.U),
    Array<ColorCode>(9).fill(colors.R),
    Array<ColorCode>(9).fill(colors.F),
    Array<ColorCode>(9).fill(colors.D),
    Array<ColorCode>(9).fill(colors.L),
    Array<ColorCode>(9).fill(colors.B),
  ];
}

export function cloneCube(cube: CubeState): CubeState {
  return [
    [...cube[0]],
    [...cube[1]],
    [...cube[2]],
    [...cube[3]],
    [...cube[4]],
    [...cube[5]],
  ];
}

function rotateFaceCW(f: ColorCode[]): ColorCode[] {
  return [f[6], f[3], f[0], f[7], f[4], f[1], f[8], f[5], f[2]];
}

type CycleTuple = [FaceIndex, number, number, number];

function cycle4(
  c: CubeState,
  a: CycleTuple,
  b: CycleTuple,
  d: CycleTuple,
  e: CycleTuple
): void {
  const tmp: [ColorCode, ColorCode, ColorCode] = [
    c[e[0]][e[1]],
    c[e[0]][e[2]],
    c[e[0]][e[3]],
  ];
  c[e[0]][e[1]] = c[d[0]][d[1]];
  c[e[0]][e[2]] = c[d[0]][d[2]];
  c[e[0]][e[3]] = c[d[0]][d[3]];

  c[d[0]][d[1]] = c[b[0]][b[1]];
  c[d[0]][d[2]] = c[b[0]][b[2]];
  c[d[0]][d[3]] = c[b[0]][b[3]];

  c[b[0]][b[1]] = c[a[0]][a[1]];
  c[b[0]][b[2]] = c[a[0]][a[2]];
  c[b[0]][b[3]] = c[a[0]][a[3]];

  c[a[0]][a[1]] = tmp[0];
  c[a[0]][a[2]] = tmp[1];
  c[a[0]][a[3]] = tmp[2];
}

function moveFaceCW(c: CubeState, face: FaceIndex): void {
  c[face] = rotateFaceCW(c[face]);
  if (face === 0) {
    cycle4(c, [2, 0, 1, 2], [4, 0, 1, 2], [5, 0, 1, 2], [1, 0, 1, 2]);
  } else if (face === 3) {
    cycle4(c, [2, 6, 7, 8], [1, 6, 7, 8], [5, 6, 7, 8], [4, 6, 7, 8]);
  } else if (face === 2) {
    cycle4(c, [0, 6, 7, 8], [1, 0, 3, 6], [3, 2, 1, 0], [4, 8, 5, 2]);
  } else if (face === 5) {
    cycle4(c, [0, 2, 1, 0], [4, 0, 3, 6], [3, 6, 7, 8], [1, 8, 5, 2]);
  } else if (face === 1) {
    cycle4(c, [0, 8, 5, 2], [5, 0, 3, 6], [3, 8, 5, 2], [2, 8, 5, 2]);
  } else {
    cycle4(c, [0, 0, 3, 6], [2, 0, 3, 6], [3, 0, 3, 6], [5, 8, 5, 2]);
  }
}

function moveMCW(c: CubeState): void {
  // M follows L
  cycle4(c, [0, 1, 4, 7], [2, 1, 4, 7], [3, 1, 4, 7], [5, 7, 4, 1]);
}

function moveECW(c: CubeState): void {
  // E follows D
  cycle4(c, [2, 3, 4, 5], [1, 3, 4, 5], [5, 3, 4, 5], [4, 3, 4, 5]);
}

function moveSCW(c: CubeState): void {
  // S follows F
  cycle4(c, [0, 3, 4, 5], [1, 1, 4, 7], [3, 5, 4, 3], [4, 7, 4, 1]);
}

function repeat3(fn: (c: CubeState) => void, c: CubeState): void {
  fn(c);
  fn(c);
  fn(c);
}

function moveBaseOnce(c: CubeState, base: string): void {
  switch (base) {
    case 'U':
      moveFaceCW(c, 0);
      return;
    case 'R':
      moveFaceCW(c, 1);
      return;
    case 'F':
      moveFaceCW(c, 2);
      return;
    case 'D':
      moveFaceCW(c, 3);
      return;
    case 'L':
      moveFaceCW(c, 4);
      return;
    case 'B':
      moveFaceCW(c, 5);
      return;
    case 'M':
      moveMCW(c);
      return;
    case 'E':
      moveECW(c);
      return;
    case 'S':
      moveSCW(c);
      return;
    case 'u':
    case 'Uw':
      moveFaceCW(c, 0);
      repeat3(moveECW, c);
      return;
    case 'd':
    case 'Dw':
      moveFaceCW(c, 3);
      moveECW(c);
      return;
    case 'r':
    case 'Rw':
      moveFaceCW(c, 1);
      repeat3(moveMCW, c);
      return;
    case 'l':
    case 'Lw':
      moveFaceCW(c, 4);
      moveMCW(c);
      return;
    case 'f':
    case 'Fw':
      moveFaceCW(c, 2);
      moveSCW(c);
      return;
    case 'b':
    case 'Bw':
      moveFaceCW(c, 5);
      repeat3(moveSCW, c);
      return;
    case 'x':
      moveFaceCW(c, 1);
      repeat3(moveMCW, c);
      for (let i = 0; i < 3; i++) moveFaceCW(c, 4);
      return;
    case 'y':
      moveFaceCW(c, 0);
      repeat3(moveECW, c);
      for (let i = 0; i < 3; i++) moveFaceCW(c, 3);
      return;
    case 'z':
      moveFaceCW(c, 2);
      moveSCW(c);
      for (let i = 0; i < 3; i++) moveFaceCW(c, 5);
      return;
    default:
      throw new Error(`Unsupported cube move base: "${base}"`);
  }
}

const TOKEN_RE = /^([URFDLB]|[urfdlb]|[URFDLB]w|[MES]|[xyz])(2'|'|2)?$/;

export function parseAlgorithm(alg: string): string[] {
  const cleaned = alg
    .replace(/[’′]/g, "'")
    .replace(/[()]/g, ' ')
    .trim();
  if (!cleaned) return [];

  const tokens = cleaned.split(/\s+/);
  return tokens.map((tok) => {
    const match = TOKEN_RE.exec(tok);
    if (!match) {
      throw new Error(`Invalid move token: "${tok}"`);
    }
    const base = match[1];
    const mod = match[2] === "2'" ? '2' : (match[2] ?? '');
    return `${base}${mod}`;
  });
}

export function applyMove(cube: CubeState, token: string): void {
  const match = TOKEN_RE.exec(token);
  if (!match) {
    throw new Error(`Invalid move token: "${token}"`);
  }
  const base = match[1];
  const mod = match[2] ?? '';
  const turns = mod === '2' || mod === "2'" ? 2 : mod === "'" ? 3 : 1;
  for (let i = 0; i < turns; i++) {
    moveBaseOnce(cube, base);
  }
}

export function applyAlgorithm(alg: string, initialCube?: CubeState): CubeState {
  const cube = initialCube ? cloneCube(initialCube) : createSolvedCube();
  const tokens = parseAlgorithm(alg);
  for (const tok of tokens) {
    applyMove(cube, tok);
  }
  return cube;
}

export function invertMove(token: string): string {
  const match = TOKEN_RE.exec(token);
  if (!match) {
    throw new Error(`Invalid move token: "${token}"`);
  }
  const base = match[1];
  const mod = match[2] ?? '';
  if (mod === '2' || mod === "2'") return `${base}2`;
  if (mod === "'") return base;
  return `${base}'`;
}

export function invertAlgorithm(alg: string): string {
  const tokens = parseAlgorithm(alg);
  return tokens.reverse().map(invertMove).join(' ');
}

function uTokenToTurns(tok: string): number {
  if (tok === 'U') return 1;
  if (tok === 'U2') return 2;
  if (tok === "U'") return 3;
  return 0;
}

function turnsToUToken(turns: number): '' | 'U' | 'U2' | "U'" {
  const m = ((turns % 4) + 4) % 4;
  if (m === 1) return 'U';
  if (m === 2) return 'U2';
  if (m === 3) return "U'";
  return '';
}

export function combineLeadingU(preAuf: '' | 'U' | "U'" | 'U2', alg: string): string {
  const tokens = parseAlgorithm(alg);
  if (!preAuf) return tokens.join(' ');
  const preTurns = uTokenToTurns(preAuf);
  if (tokens.length === 0) return preAuf;

  const first = tokens[0];
  if (first === 'U' || first === "U'" || first === 'U2') {
    const merged = turnsToUToken(preTurns + uTokenToTurns(first));
    const rest = tokens.slice(1);
    return merged ? [merged, ...rest].join(' ') : rest.join(' ');
  }
  return [preAuf, ...tokens].join(' ');
}
