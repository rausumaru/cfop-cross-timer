import { describe, expect, it } from 'vitest';
import {
  ALL_96_PATTERNS,
  buildPatternCubeState,
  createIdleCubeStickers,
  createMaskedStickers,
} from '../src/f2l-brd/cases';
import {
  CUBE_3D_VIEWBOX,
  computeCube3dGeometry,
  polygonsIntersectSAT,
  renderCube3dSvg,
} from '../src/f2l-brd/cube3d';
import { DEFAULT_COLORS } from '../src/shared/colors';

describe('3D SVG cube geometry', () => {
  it('places U-back strips and BRD reveal strips with zero polygon intersection against faces, stickers, or each other', () => {
    const geom = computeCube3dGeometry();

    expect(geom.faceBases).toHaveLength(3);
    expect(geom.stickers).toHaveLength(27);
    expect(geom.uBackStrips).toHaveLength(6);
    expect(geom.brdRevealStrips).toHaveLength(2);

    const strips = [...geom.uBackStrips, ...geom.brdRevealStrips];
    const foreground = [...geom.faceBases, ...geom.stickers];

    for (const s of strips) {
      for (const fg of foreground) {
        expect(
          polygonsIntersectSAT(s.points, fg.points),
          `${s.id} should not intersect ${fg.id}`
        ).toBe(false);
      }
    }

    for (let i = 0; i < strips.length; i++) {
      for (let j = i + 1; j < strips.length; j++) {
        expect(
          polygonsIntersectSAT(strips[i].points, strips[j].points),
          `${strips[i].id} should not intersect ${strips[j].id}`
        ).toBe(false);
      }
    }
  });

  it('keeps all polygons strictly inside the fixed viewBox', () => {
    const geom = computeCube3dGeometry();
    const minX = CUBE_3D_VIEWBOX.minX;
    const maxX = CUBE_3D_VIEWBOX.minX + CUBE_3D_VIEWBOX.width;
    const minY = CUBE_3D_VIEWBOX.minY;
    const maxY = CUBE_3D_VIEWBOX.minY + CUBE_3D_VIEWBOX.height;

    const allQuads = [
      ...geom.faceBases,
      ...geom.stickers,
      ...geom.uBackStrips,
      ...geom.brdRevealStrips,
    ];

    for (const q of allQuads) {
      for (const [x, y] of q.points) {
        expect(x).toBeGreaterThan(minX);
        expect(x).toBeLessThan(maxX);
        expect(y).toBeGreaterThan(minY);
        expect(y).toBeLessThan(maxY);
      }
    }
  });

  it('renders idle cube, U-back strips toggle, BRD reveal without B/D labels, and back-edge reveal when U-back is OFF', () => {
    const idleSvgOn = renderCube3dSvg(createIdleCubeStickers(), DEFAULT_COLORS, {
      showUBackStrips: true,
      showBrdReveal: false,
    });
    expect(idleSvgOn).not.toContain('Space で出題開始');
    expect(idleSvgOn).not.toContain('<text');
    expect((idleSvgOn.match(/data-strip=/g) || []).length).toBe(6);
    expect(idleSvgOn).not.toContain('data-brd-strip=');

    const idleSvgOff = renderCube3dSvg(createIdleCubeStickers(), DEFAULT_COLORS, {
      showUBackStrips: false,
      showBrdReveal: false,
    });
    expect(idleSvgOff).not.toContain('data-strip=');

    const ufPattern = ALL_96_PATTERNS.find(
      (p) => p.caseId === 'D_good' && p.edgePos === 'UF' && p.frontColor === 'G'
    )!;
    const ufStickers = createMaskedStickers(buildPatternCubeState(ufPattern), ufPattern, 'masked');

    const stoppedUfOff = renderCube3dSvg(ufStickers, DEFAULT_COLORS, {
      showUBackStrips: false,
      showBrdReveal: true,
      revealEdgePos: 'UF',
    });
    expect(stoppedUfOff).not.toContain('data-strip=');
    expect((stoppedUfOff.match(/data-brd-strip=/g) || []).length).toBe(2);
    expect(stoppedUfOff).not.toContain('>B<');
    expect(stoppedUfOff).not.toContain('>D<');
    expect(stoppedUfOff).not.toContain('<text');

    const stoppedUrOff = renderCube3dSvg(ufStickers, DEFAULT_COLORS, {
      showUBackStrips: false,
      showBrdReveal: true,
      revealEdgePos: 'UR',
    });
    expect(stoppedUrOff).not.toContain('data-strip=');

    const ubPattern = ALL_96_PATTERNS.find(
      (p) => p.caseId === 'D_good' && p.edgePos === 'UB' && p.frontColor === 'G'
    )!;
    const ubStickers = createMaskedStickers(buildPatternCubeState(ubPattern), ubPattern, 'masked');
    const stoppedUbOff = renderCube3dSvg(ubStickers, DEFAULT_COLORS, {
      showUBackStrips: false,
      showBrdReveal: true,
      revealEdgePos: 'UB',
    });
    expect((stoppedUbOff.match(/data-strip=/g) || []).length).toBe(1);
    expect(stoppedUbOff).toContain('data-strip="strip-B-1"');
    expect((stoppedUbOff.match(/data-brd-strip=/g) || []).length).toBe(2);

    const ulPattern = ALL_96_PATTERNS.find(
      (p) => p.caseId === 'D_good' && p.edgePos === 'UL' && p.frontColor === 'G'
    )!;
    const ulStickers = createMaskedStickers(buildPatternCubeState(ulPattern), ulPattern, 'masked');
    const stoppedUlOff = renderCube3dSvg(ulStickers, DEFAULT_COLORS, {
      showUBackStrips: false,
      showBrdReveal: true,
      revealEdgePos: 'UL',
    });
    expect((stoppedUlOff.match(/data-strip=/g) || []).length).toBe(1);
    expect(stoppedUlOff).toContain('data-strip="strip-L-1"');
    expect((stoppedUlOff.match(/data-brd-strip=/g) || []).length).toBe(2);
  });
});
