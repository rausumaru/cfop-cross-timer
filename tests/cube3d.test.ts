import { describe, expect, it } from 'vitest';
import { ALL_96_PATTERNS, buildPatternCubeState, createMaskedStickers } from '../src/f2l-brd/cases';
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

  it('keeps all polygons and B/D label anchors strictly inside the fixed viewBox', () => {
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
      if (q.labelPos) {
        expect(q.labelPos[0]).toBeGreaterThan(minX);
        expect(q.labelPos[0]).toBeLessThan(maxX);
        expect(q.labelPos[1]).toBeGreaterThan(minY);
        expect(q.labelPos[1]).toBeLessThan(maxY);
      }
    }
  });

  it('renders hidden wireframe, U-back strips toggle, and BRD reveal strips accurately', () => {
    const pattern = ALL_96_PATTERNS[0];
    const stickers = createMaskedStickers(buildPatternCubeState(pattern), pattern, 'masked');

    const hiddenSvg = renderCube3dSvg([], DEFAULT_COLORS, {
      showUBackStrips: true,
      showBrdReveal: false,
      hidden: true,
      hiddenPrompt: 'Space で出題開始',
    });
    expect(hiddenSvg).toContain('Space で出題開始');
    expect(hiddenSvg).not.toContain('data-strip=');
    expect(hiddenSvg).not.toContain('data-brd-strip=');

    const runningSvg = renderCube3dSvg(stickers, DEFAULT_COLORS, {
      showUBackStrips: true,
      showBrdReveal: false,
      hidden: false,
    });
    expect((runningSvg.match(/data-strip=/g) || []).length).toBe(6);
    expect(runningSvg).not.toContain('data-brd-strip=');

    const stoppedNoBackSvg = renderCube3dSvg(stickers, DEFAULT_COLORS, {
      showUBackStrips: false,
      showBrdReveal: true,
      hidden: false,
    });
    expect(stoppedNoBackSvg).not.toContain('data-strip=');
    expect((stoppedNoBackSvg.match(/data-brd-strip=/g) || []).length).toBe(2);
    expect(stoppedNoBackSvg).toContain('>B<');
    expect(stoppedNoBackSvg).toContain('>D<');
  });
});
