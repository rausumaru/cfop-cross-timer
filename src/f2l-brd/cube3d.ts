import { MASKED_GRAY_HEX, type ColorPalette } from '../shared/colors';
import type { FaceIndex, StickerColor } from '../shared/cube';

export type Point2D = readonly [number, number];

export interface ProjectedQuad {
  id: string;
  kind: 'faceBase' | 'sticker' | 'uBackStrip' | 'brdRevealStrip';
  face: FaceIndex;
  index?: number;
  label?: 'B' | 'D';
  labelPos?: Point2D;
  points: [Point2D, Point2D, Point2D, Point2D];
}

export interface Cube3dGeometry {
  faceBases: ProjectedQuad[];
  stickers: ProjectedQuad[];
  uBackStrips: ProjectedQuad[];
  brdRevealStrips: ProjectedQuad[];
}

export const CUBE_3D_VIEWBOX = {
  minX: -124,
  minY: -124,
  width: 252,
  height: 252,
} as const;

const THETA_RAD = (42 * Math.PI) / 180;
const PHI_RAD = (30 * Math.PI) / 180;
const PROJ_SCALE = 42;
const COS_T = Math.cos(THETA_RAD);
const SIN_T = Math.sin(THETA_RAD);
const COS_P = Math.cos(PHI_RAD);
const SIN_P = Math.sin(PHI_RAD);

export function project3d(x: number, y: number, z: number): Point2D {
  const dx = x - 1.5;
  const dy = y - 1.5;
  const dz = z - 1.5;
  const sx = (dx * COS_T - dz * SIN_T) * PROJ_SCALE;
  const sy =
    (-dy * COS_P + (dx * SIN_T + dz * COS_T) * SIN_P) * PROJ_SCALE;
  return [sx, sy];
}

function projQuad(
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number]
): [Point2D, Point2D, Point2D, Point2D] {
  return [
    project3d(p0[0], p0[1], p0[2]),
    project3d(p1[0], p1[1], p1[2]),
    project3d(p2[0], p2[1], p2[2]),
    project3d(p3[0], p3[1], p3[2]),
  ];
}

export function computeCube3dGeometry(): Cube3dGeometry {
  const faceBases: ProjectedQuad[] = [
    {
      id: 'base-U',
      kind: 'faceBase',
      face: 0,
      points: projQuad([0, 3, 0], [3, 3, 0], [3, 3, 3], [0, 3, 3]),
    },
    {
      id: 'base-F',
      kind: 'faceBase',
      face: 2,
      points: projQuad([0, 3, 3], [3, 3, 3], [3, 0, 3], [0, 0, 3]),
    },
    {
      id: 'base-R',
      kind: 'faceBase',
      face: 1,
      points: projQuad([3, 3, 3], [3, 3, 0], [3, 0, 0], [3, 0, 3]),
    },
  ];

  const stickers: ProjectedQuad[] = [];
  const ins = 0.075;

  // U face (y = 3): row r (z = r..r+1), col c (x = c..c+1)
  for (let i = 0; i < 9; i++) {
    const r = Math.floor(i / 3);
    const c = i % 3;
    const x0 = c + ins;
    const x1 = c + 1 - ins;
    const z0 = r + ins;
    const z1 = r + 1 - ins;
    stickers.push({
      id: `U-${i}`,
      kind: 'sticker',
      face: 0,
      index: i,
      points: projQuad([x0, 3, z0], [x1, 3, z0], [x1, 3, z1], [x0, 3, z1]),
    });
  }

  // F face (z = 3): row r (y = 2-r..3-r), col c (x = c..c+1)
  for (let i = 0; i < 9; i++) {
    const r = Math.floor(i / 3);
    const c = i % 3;
    const x0 = c + ins;
    const x1 = c + 1 - ins;
    const y0 = 2 - r + ins;
    const y1 = 3 - r - ins;
    stickers.push({
      id: `F-${i}`,
      kind: 'sticker',
      face: 2,
      index: i,
      points: projQuad([x0, y1, 3], [x1, y1, 3], [x1, y0, 3], [x0, y0, 3]),
    });
  }

  // R face (x = 3): row r (y = 2-r..3-r), col c (z = 2-c..3-c)
  for (let i = 0; i < 9; i++) {
    const r = Math.floor(i / 3);
    const c = i % 3;
    const z0 = 2 - c + ins;
    const z1 = 3 - c - ins;
    const y0 = 2 - r + ins;
    const y1 = 3 - r - ins;
    stickers.push({
      id: `R-${i}`,
      kind: 'sticker',
      face: 1,
      index: i,
      points: projQuad([3, y1, z1], [3, y1, z0], [3, y0, z0], [3, y0, z1]),
    });
  }

  const gap = 0.14;
  const stripW = 0.26;
  const stripIns = 0.09;

  // U-layer back-side thin strips (L[0..2] on x < 0, B[2..0] on z < 0)
  const uBackStrips: ProjectedQuad[] = [
    {
      id: 'strip-L-0',
      kind: 'uBackStrip',
      face: 4,
      index: 0,
      points: projQuad(
        [-gap - stripW, 3, stripIns],
        [-gap, 3, stripIns],
        [-gap, 3, 1 - stripIns],
        [-gap - stripW, 3, 1 - stripIns]
      ),
    },
    {
      id: 'strip-L-1',
      kind: 'uBackStrip',
      face: 4,
      index: 1,
      points: projQuad(
        [-gap - stripW, 3, 1 + stripIns],
        [-gap, 3, 1 + stripIns],
        [-gap, 3, 2 - stripIns],
        [-gap - stripW, 3, 2 - stripIns]
      ),
    },
    {
      id: 'strip-L-2',
      kind: 'uBackStrip',
      face: 4,
      index: 2,
      points: projQuad(
        [-gap - stripW, 3, 2 + stripIns],
        [-gap, 3, 2 + stripIns],
        [-gap, 3, 3 - stripIns],
        [-gap - stripW, 3, 3 - stripIns]
      ),
    },
    {
      id: 'strip-B-2',
      kind: 'uBackStrip',
      face: 5,
      index: 2,
      points: projQuad(
        [stripIns, 3, -gap - stripW],
        [1 - stripIns, 3, -gap - stripW],
        [1 - stripIns, 3, -gap],
        [stripIns, 3, -gap]
      ),
    },
    {
      id: 'strip-B-1',
      kind: 'uBackStrip',
      face: 5,
      index: 1,
      points: projQuad(
        [1 + stripIns, 3, -gap - stripW],
        [2 - stripIns, 3, -gap - stripW],
        [2 - stripIns, 3, -gap],
        [1 + stripIns, 3, -gap]
      ),
    },
    {
      id: 'strip-B-0',
      kind: 'uBackStrip',
      face: 5,
      index: 0,
      points: projQuad(
        [2 + stripIns, 3, -gap - stripW],
        [3 - stripIns, 3, -gap - stripW],
        [3 - stripIns, 3, -gap],
        [2 + stripIns, 3, -gap]
      ),
    },
  ];

  // Answer reveal strips on BRD corner (right-back B[6] and bottom D[8])
  const brdRevealStrips: ProjectedQuad[] = [
    {
      id: 'brd-reveal-B',
      kind: 'brdRevealStrip',
      face: 5,
      index: 6,
      label: 'B',
      labelPos: project3d(3, 0.5, -gap - stripW - 0.25),
      points: projQuad(
        [3, 1 - stripIns, -gap],
        [3, 1 - stripIns, -gap - stripW],
        [3, stripIns, -gap - stripW],
        [3, stripIns, -gap]
      ),
    },
    {
      id: 'brd-reveal-D',
      kind: 'brdRevealStrip',
      face: 3,
      index: 8,
      label: 'D',
      labelPos: project3d(3, -gap - stripW - 0.26, 0.5),
      points: projQuad(
        [3, -gap, stripIns],
        [3, -gap, 1 - stripIns],
        [3, -gap - stripW, 1 - stripIns],
        [3, -gap - stripW, stripIns]
      ),
    },
  ];

  return { faceBases, stickers, uBackStrips, brdRevealStrips };
}

const CACHED_GEOMETRY = computeCube3dGeometry();

export function polygonsIntersectSAT(
  a: ReadonlyArray<Point2D>,
  b: ReadonlyArray<Point2D>
): boolean {
  const eps = 1e-6;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const nx = -(p2[1] - p1[1]);
      const ny = p2[0] - p1[0];

      let minA = Infinity;
      let maxA = -Infinity;
      for (const p of a) {
        const proj = p[0] * nx + p[1] * ny;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }

      let minB = Infinity;
      let maxB = -Infinity;
      for (const p of b) {
        const proj = p[0] * nx + p[1] * ny;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }

      if (maxA <= minB + eps || maxB <= minA + eps) {
        return false;
      }
    }
  }
  return true;
}

function ptsToAttr(pts: ReadonlyArray<Point2D>): string {
  return pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
}

function stickerFill(code: StickerColor, palette: ColorPalette): string {
  if (code === 'X') return MASKED_GRAY_HEX;
  return palette[code] || MASKED_GRAY_HEX;
}

export interface RenderCube3dOptions {
  showUBackStrips: boolean;
  showBrdReveal: boolean;
  hidden?: boolean;
  hiddenPrompt?: string;
}

export function renderCube3dSvg(
  stickers: ReadonlyArray<ReadonlyArray<StickerColor>>,
  palette: ColorPalette,
  options: RenderCube3dOptions
): string {
  const { faceBases, stickers: stickerQuads, uBackStrips, brdRevealStrips } = CACHED_GEOMETRY;

  if (options.hidden) {
    const prompt = options.hiddenPrompt ?? 'Space で出題開始';
    const wireframe = faceBases
      .map(
        (q) =>
          `<polygon points="${ptsToAttr(q.points)}" fill="var(--background)" fill-opacity="0.65" stroke="var(--border)" stroke-width="1.8" stroke-linejoin="round" />`
      )
      .join('');
    // Subtle 3x3 grid lines on the wireframe silhouette
    const innerHints = stickerQuads
      .map(
        (q) =>
          `<polygon points="${ptsToAttr(q.points)}" fill="none" stroke="var(--border)" stroke-opacity="0.32" stroke-width="0.8" />`
      )
      .join('');
    return `
      <g>
        ${wireframe}
        ${innerHints}
        <rect x="-66" y="-15" width="132" height="30" rx="8" fill="var(--card)" fill-opacity="0.92" stroke="var(--border)" stroke-width="1.2" />
        <text x="0" y="4" text-anchor="middle" fill="var(--muted-foreground)" font-size="11" font-weight="600">${prompt}</text>
      </g>
    `;
  }

  const baseColor = palette.BASE || '#1e293b';
  let svg = '';

  // Base cube faces
  for (const fb of faceBases) {
    svg += `<polygon points="${ptsToAttr(fb.points)}" fill="${baseColor}" stroke="${baseColor}" stroke-width="2" stroke-linejoin="round" />`;
  }

  // 27 front-visible stickers
  for (const sq of stickerQuads) {
    const code = stickers[sq.face]?.[sq.index ?? 0] ?? 'X';
    const fill = stickerFill(code, palette);
    const isBrdVisible = options.showBrdReveal && sq.face === 1 && sq.index === 8;
    const stroke = isBrdVisible ? 'var(--primary)' : baseColor;
    const sw = isBrdVisible ? '1.8' : '0.9';
    svg += `<polygon points="${ptsToAttr(sq.points)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />`;
  }

  // Optional U-layer back-side strips (L[0..2], B[2..0])
  if (options.showUBackStrips) {
    for (const st of uBackStrips) {
      const code = stickers[st.face]?.[st.index ?? 0] ?? 'X';
      const fill = stickerFill(code, palette);
      svg += `<polygon data-strip="${st.id}" points="${ptsToAttr(st.points)}" fill="${fill}" stroke="${baseColor}" stroke-width="1.2" stroke-linejoin="round" />`;
    }
  }

  // Answer-reveal hidden BRD sticker strips (B[6] & D[8])
  if (options.showBrdReveal) {
    for (const st of brdRevealStrips) {
      const code = stickers[st.face]?.[st.index ?? 0] ?? 'X';
      const fill = stickerFill(code, palette);
      svg += `<polygon data-brd-strip="${st.id}" points="${ptsToAttr(st.points)}" fill="${fill}" stroke="${baseColor}" stroke-width="1.4" stroke-linejoin="round" />`;
      if (st.label && st.labelPos) {
        svg += `<text x="${st.labelPos[0].toFixed(2)}" y="${(st.labelPos[1] + 3.5).toFixed(2)}" text-anchor="middle" fill="var(--foreground)" font-size="10" font-weight="700">${st.label}</text>`;
      }
    }
  }

  return svg;
}
