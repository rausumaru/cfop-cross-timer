import { describe, expect, it } from 'vitest';
import {
  applyAlgorithm,
  combineLeadingU,
  createSolvedCube,
  getOrientationByFrontColor,
  invertAlgorithm,
} from '../src/shared/cube';

const ALL_BASIC_MOVES = [
  'U',
  'R',
  'F',
  'D',
  'L',
  'B',
  'M',
  'E',
  'S',
  'u',
  'd',
  'r',
  'l',
  'f',
  'b',
  'Uw',
  'Dw',
  'Rw',
  'Lw',
  'Fw',
  'Bw',
  'x',
  'y',
  'z',
];

describe('cube simulator', () => {
  it('satisfies order 4 and move*inv === identity for all basic, slice, wide, and rotation moves', () => {
    const solved = createSolvedCube();
    for (const m of ALL_BASIC_MOVES) {
      const x4 = applyAlgorithm(`${m} ${m} ${m} ${m}`);
      expect(x4, `${m}^4`).toEqual(solved);

      const inv = invertAlgorithm(m);
      const cancel = applyAlgorithm(`${m} ${inv}`);
      expect(cancel, `${m} * ${inv}`).toEqual(solved);
    }
  });

  it('matches wide-move and whole-cube rotation identities', () => {
    const pairs: Array<[string, string]> = [
      ['f', 'F S'],
      ['b', "B S'"],
      ['r', "R M'"],
      ['l', 'L M'],
      ['u', "U E'"],
      ['d', 'D E'],
      ['Fw', 'f'],
      ['Bw', 'b'],
      ['Rw', 'r'],
      ['Lw', 'l'],
      ['Uw', 'u'],
      ['Dw', 'd'],
      ['x', "R M' L'"],
      ['y', "U E' D'"],
      ['z', "F S B'"],
    ];

    for (const [a, b] of pairs) {
      expect(applyAlgorithm(a), `${a} === ${b}`).toEqual(applyAlgorithm(b));
    }
  });

  it('produces valid standard chirality for all front colors on yellow and white cross', () => {
    expect(getOrientationByFrontColor('G', 'Y')).toEqual({
      U: 'W',
      R: 'R',
      F: 'G',
      D: 'Y',
      L: 'O',
      B: 'B',
    });
    expect(getOrientationByFrontColor('R', 'Y')).toEqual({
      U: 'W',
      R: 'B',
      F: 'R',
      D: 'Y',
      L: 'G',
      B: 'O',
    });
    expect(getOrientationByFrontColor('B', 'Y')).toEqual({
      U: 'W',
      R: 'O',
      F: 'B',
      D: 'Y',
      L: 'R',
      B: 'G',
    });
    expect(getOrientationByFrontColor('O', 'Y')).toEqual({
      U: 'W',
      R: 'G',
      F: 'O',
      D: 'Y',
      L: 'B',
      B: 'R',
    });

    // White cross flips U/D and L/R
    expect(getOrientationByFrontColor('G', 'W')).toEqual({
      U: 'Y',
      R: 'O',
      F: 'G',
      D: 'W',
      L: 'R',
      B: 'B',
    });
  });

  it('folds leading U pre-AUF cleanly into algorithm starts', () => {
    expect(combineLeadingU('', "R' U R")).toBe("R' U R");
    expect(combineLeadingU('U', "R' U R")).toBe("U R' U R");
    expect(combineLeadingU("U'", "U R' U' R")).toBe("R' U' R");
    expect(combineLeadingU('U', "U R' U' R")).toBe("U2 R' U' R");
    expect(combineLeadingU('U2', "U' R' U' R")).toBe("U R' U' R");
    expect(combineLeadingU('U2', "U2 R' U' R")).toBe("R' U' R");
    expect(combineLeadingU("U'", "U' R' U' R")).toBe("U2 R' U' R");
  });
});
