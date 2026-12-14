import { formatTime, quantileSorted } from './stats';

export interface ChartPoint {
  idx: number;
  val: number;
  provisional?: boolean;
}

export interface TrendSeriesSpec {
  key?: string;
  anchor?: boolean;
  pts: ChartPoint[];
  color: string;
  strokeWidth: number;
}

export interface TrendChartOptions {
  emptyText?: string;
  yUnit?: '%';
  robustScale?: boolean;
  fixedRange?: { yMin: number; yMax: number; step: number };
  targetLines?: Array<{ val: number; color: string }>;
}

export interface BreakdownBarItem {
  key: string;
  label: string;
  swatchHex?: string;
  meanMs: number | null;
  count: number;
  dnfCount: number;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getChartSize(svg: SVGSVGElement): { W: number; H: number } {
  const cw = svg.clientWidth ? Math.round(svg.clientWidth) : 640;
  const ch = svg.clientHeight ? Math.round(svg.clientHeight) : 190;
  return { W: Math.max(360, cw), H: Math.max(140, ch) };
}

export function setChartMessage(svg: SVGSVGElement, msg: string): void {
  const { W, H } = getChartSize(svg);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<text x="${(W / 2).toFixed(1)}" y="${(H / 2 + 4).toFixed(1)}" text-anchor="middle" fill="var(--muted-foreground)" font-size="11">${escapeXml(msg)}</text>`;
}

export function drawTrendSeriesSvg(
  svg: SVGSVGElement,
  seriesSpecs: TrendSeriesSpec[],
  hiddenKeys: ReadonlySet<string>,
  options: TrendChartOptions = {}
): void {
  const visibleSpecs = seriesSpecs.filter((s) => !s.key || !hiddenKeys.has(s.key));
  const allPts = visibleSpecs.flatMap((s) => s.pts);
  const finiteVals = allPts.map((p) => p.val).filter((v) => v !== Infinity && Number.isFinite(v));

  if (allPts.length < 2 || finiteVals.length === 0) {
    setChartMessage(svg, options.emptyText || '有効なデータがないため推移を表示できません');
    return;
  }

  const { W, H } = getChartSize(svg);
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 18;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let yMin: number;
  let yMax: number;
  let step: number;
  if (options.fixedRange) {
    ({ yMin, yMax, step } = options.fixedRange);
  } else {
    const sortedVals = [...finiteVals].sort((a, b) => a - b);
    const minV = sortedVals[0];
    const maxV = sortedVals[sortedVals.length - 1];
    let scaleMax = maxV;

    if (options.robustScale && sortedVals.length >= 10) {
      const p92 = quantileSorted(sortedVals, 0.92);
      const anchorVals = visibleSpecs
        .filter((s) => s.anchor)
        .flatMap((s) => s.pts.map((p) => p.val))
        .filter((v) => v !== Infinity && Number.isFinite(v));
      const anchorMax = anchorVals.length > 0 ? Math.max(...anchorVals) : 0;
      const robustCap = Math.max(p92 * 1.12, anchorMax * 1.15);
      if (robustCap > minV && maxV > robustCap * 1.18) {
        scaleMax = robustCap;
      }
    }

    const stepCandidates = [100, 200, 500, 1000, 2000, 5000, 10000, 15000, 20000, 30000, 60000];
    const desiredTicks = H >= 170 ? 4 : 3;
    const rawSpan = Math.max(200, scaleMax - minV);
    const targetStep = rawSpan / desiredTicks;
    step =
      stepCandidates.find((c) => c >= targetStep) ??
      Math.ceil(targetStep / 60000) * 60000;
    yMin = Math.max(0, Math.floor(minV / step) * step);
    yMax = Math.ceil(scaleMax / step) * step;
    if (yMax <= yMin) yMax = yMin + step;
  }

  const minIdx = Math.min(...allPts.map((p) => p.idx));
  const maxIdx = Math.max(...allPts.map((p) => p.idx));
  const idxSpan = Math.max(1, maxIdx - minIdx);
  const xOf = (i: number): number => padL + ((i - minIdx) / idxSpan) * plotW;
  const yOf = (v: number): number => padT + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

  let html = `<defs><clipPath id="trendPlotClip"><rect x="${padL - 2}" y="${padT - 2}" width="${plotW + 4}" height="${plotH + 4}" /></clipPath></defs>`;
  for (let v = yMin; v <= yMax + 1e-6; v += step) {
    const y = yOf(v);
    const label =
      options.yUnit === '%'
        ? `${Math.round(v)}%`
        : step < 1000
          ? `${(v / 1000).toFixed(1)}s`
          : `${Math.round(v / 1000)}s`;
    html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1" />`;
    html += `<text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted-foreground)" font-size="10">${label}</text>`;
  }

  if (Array.isArray(options.targetLines)) {
    for (const tl of options.targetLines) {
      if (tl.val >= yMin && tl.val <= yMax) {
        const y = yOf(tl.val);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${tl.color}" stroke-dasharray="5 3" stroke-width="1.2" opacity="0.65" />`;
      }
    }
  }

  html += `<text x="${padL}" y="${H - 3}" text-anchor="start" fill="var(--muted-foreground)" font-size="10">#${minIdx + 1}</text>`;
  if (idxSpan >= 20) {
    const midTickCount = plotW >= 600 ? 3 : 2;
    for (let t = 1; t <= midTickCount; t++) {
      const tickIdx = Math.round(minIdx + (idxSpan * t) / (midTickCount + 1));
      const tx = xOf(tickIdx);
      if (tx - padL > 38 && W - padR - tx > 38) {
        html += `<text x="${tx.toFixed(1)}" y="${H - 3}" text-anchor="middle" fill="var(--muted-foreground)" font-size="10">#${tickIdx + 1}</text>`;
      }
    }
  }
  html += `<text x="${W - padR}" y="${H - 3}" text-anchor="end" fill="var(--muted-foreground)" font-size="10">#${maxIdx + 1}</text>`;

  let seriesHtml = '';
  let peakLabelsHtml = '';
  const placedPeakXs: number[] = [];

  for (const spec of visibleSpecs) {
    const { pts, color, strokeWidth } = spec;
    if (pts.length === 0) continue;

    const blocks: ChartPoint[][] = [];
    let curr: ChartPoint[] = [];
    for (const p of pts) {
      if (p.val === Infinity) {
        if (curr.length > 0) {
          blocks.push(curr);
          curr = [];
        }
      } else {
        curr.push(p);
      }
    }
    if (curr.length > 0) blocks.push(curr);

    for (let b = 0; b < blocks.length - 1; b++) {
      const prev = blocks[b][blocks[b].length - 1];
      const next = blocks[b + 1][0];
      seriesHtml += `<line x1="${xOf(prev.idx).toFixed(1)}" y1="${yOf(prev.val).toFixed(1)}" x2="${xOf(next.idx).toFixed(1)}" y2="${yOf(next.val).toFixed(1)}" stroke="${color}" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.35" />`;
    }

    if (blocks.length > 0 && pts[pts.length - 1].val === Infinity) {
      const lastBlock = blocks[blocks.length - 1];
      const lastFinite = lastBlock[lastBlock.length - 1];
      const endIdx = pts[pts.length - 1].idx;
      if (endIdx > lastFinite.idx) {
        const y = yOf(lastFinite.val).toFixed(1);
        seriesHtml += `<line x1="${xOf(lastFinite.idx).toFixed(1)}" y1="${y}" x2="${xOf(endIdx).toFixed(1)}" y2="${y}" stroke="${color}" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.35" />`;
      }
    }

    for (const block of blocks) {
      if (block.length === 1) {
        const p = block[0];
        if (p.provisional) {
          seriesHtml += `<circle cx="${xOf(p.idx).toFixed(1)}" cy="${yOf(p.val).toFixed(1)}" r="${Math.max(1.5, strokeWidth / 2).toFixed(1)}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.65" />`;
        } else {
          seriesHtml += `<circle cx="${xOf(p.idx).toFixed(1)}" cy="${yOf(p.val).toFixed(1)}" r="${(strokeWidth / 2).toFixed(1)}" fill="${color}" />`;
        }
        continue;
      }

      let runPts: ChartPoint[] = [block[0]];
      let runDashed: boolean | null = null;
      const flushRun = () => {
        if (runPts.length < 2) return;
        const path = runPts
          .map((p, k) => `${k === 0 ? 'M' : 'L'} ${xOf(p.idx).toFixed(1)} ${yOf(p.val).toFixed(1)}`)
          .join(' ');
        if (runDashed) {
          seriesHtml += `<path d="${path}" fill="none" stroke="${color}" stroke-width="${Math.max(1.5, strokeWidth - 0.5)}" stroke-dasharray="3 3" opacity="0.65" stroke-linecap="round" stroke-linejoin="round" />`;
        } else {
          seriesHtml += `<path d="${path}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" />`;
        }
      };

      for (let k = 1; k < block.length; k++) {
        const prev = block[k - 1];
        const next = block[k];
        const isDashed = Boolean(prev.provisional || next.provisional);
        if (runDashed === null) {
          runDashed = isDashed;
          runPts.push(next);
        } else if (runDashed === isDashed) {
          runPts.push(next);
        } else {
          flushRun();
          runPts = [prev, next];
          runDashed = isDashed;
        }
      }
      flushRun();
    }

    let runPeak: ChartPoint | null = null;
    const flushPeak = () => {
      if (!runPeak) return;
      const px = xOf(runPeak.idx);
      const clampedX = Math.max(padL + 22, Math.min(W - padR - 22, px));
      const valStr =
        options.yUnit === '%' ? `${Math.round(runPeak.val)}%` : `${formatTime(runPeak.val)}s`;
      const tipStr =
        options.yUnit === '%'
          ? `${Math.round(runPeak.val)}%`
          : `${(runPeak.val / 1000).toFixed(2)}s`;
      if (placedPeakXs.every((ox) => Math.abs(ox - clampedX) > 42)) {
        placedPeakXs.push(clampedX);
        peakLabelsHtml += `<g><title>#${runPeak.idx + 1}: ${tipStr}</title><text x="${clampedX.toFixed(1)}" y="${(padT - 4).toFixed(1)}" text-anchor="middle" fill="${color}" stroke="var(--card)" stroke-width="3" paint-order="stroke" font-size="9" font-weight="600">▲${valStr}</text></g>`;
      }
      runPeak = null;
    };

    for (const p of pts) {
      if (p.val !== Infinity && p.val > yMax) {
        if (!runPeak || p.val > runPeak.val) runPeak = p;
      } else {
        flushPeak();
      }
    }
    flushPeak();
  }

  html += `<g clip-path="url(#trendPlotClip)">${seriesHtml}</g>${peakLabelsHtml}`;
  svg.innerHTML = html;
}

export function drawStackedHistogramSvg(
  svg: SVGSVGElement,
  points: ReadonlyArray<{ val: number; isDnf: boolean }>,
  options: { emptyText?: string } = {}
): void {
  if (points.length < 2) {
    setChartMessage(svg, options.emptyText || '2回以上記録するとタイム分布が表示されます');
    return;
  }

  const sortedVals = points.map((p) => p.val).sort((a, b) => a - b);
  const minV = sortedVals[0];
  const maxV = sortedVals[sortedVals.length - 1];

  let inlierMax = maxV;
  if (sortedVals.length >= 4) {
    const q1 = quantileSorted(sortedVals, 0.25);
    const q3 = quantileSorted(sortedVals, 0.75);
    const iqr = q3 - q1;
    const upperFence = q3 + 1.0 * iqr;
    const inliers = sortedVals.filter((v) => v <= upperFence);
    if (inliers.length > 0) {
      inlierMax = inliers[inliers.length - 1];
    }
  }

  const hasPotentialOutlier = maxV > inlierMax;
  const maxNormalBins = hasPotentialOutlier ? 10 : 11;
  const binSteps = [100, 200, 250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000];
  const binStep =
    binSteps.find((s) => {
      const lo = Math.floor(minV / s) * s;
      const hi = Math.floor(inlierMax / s) * s + s;
      return (hi - lo) / s <= maxNormalBins;
    }) ?? Math.max(60000, Math.ceil((inlierMax - minV + 1) / maxNormalBins / 60000) * 60000);

  const loBound = Math.floor(minV / binStep) * binStep;
  const hiBound = Math.floor(inlierMax / binStep) * binStep + binStep;
  const numNormalBins = Math.max(
    hasPotentialOutlier ? 1 : 2,
    Math.min(maxNormalBins, Math.round((hiBound - loBound) / binStep))
  );
  const effectiveHiBound = loBound + numNormalBins * binStep;
  const hasOverflow = maxV >= effectiveHiBound;
  const numBins = numNormalBins + (hasOverflow ? 1 : 0);

  const okCounts = Array<number>(numBins).fill(0);
  const dnfCounts = Array<number>(numBins).fill(0);

  for (const p of points) {
    let b: number;
    if (hasOverflow && p.val >= effectiveHiBound) {
      b = numNormalBins;
    } else {
      b = Math.floor((p.val - loBound) / binStep);
      if (b < 0) b = 0;
      if (b >= numNormalBins) b = numNormalBins - 1;
    }
    if (p.isDnf) dnfCounts[b]++;
    else okCounts[b]++;
  }

  const totals = okCounts.map((c, idx) => c + dnfCounts[idx]);
  const maxCount = Math.max(1, ...totals);
  const { W, H } = getChartSize(svg);
  const padL = 32;
  const padR = 12;
  const padT = 18;
  const padB = 20;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let html = '';
  html += `<line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1" />`;
  html += `<line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1" />`;
  html += `<text x="${padL - 5}" y="${padT + 3}" text-anchor="end" fill="var(--muted-foreground)" font-size="10">${maxCount}</text>`;
  html += `<text x="${padL - 5}" y="${padT + plotH + 3}" text-anchor="end" fill="var(--muted-foreground)" font-size="10">0</text>`;

  const slotW = plotW / numBins;
  const barW = Math.min(48, slotW * 0.64);
  const labelFontSize = slotW < 34 ? 9 : 10;
  const fmtSec = (ms: number): string =>
    binStep < 1000
      ? Number((ms / 1000).toFixed(2)).toString()
      : String(Math.round(ms / 1000));

  for (let b = 0; b < numBins; b++) {
    const cx = padL + (b + 0.5) * slotW;
    const bx = cx - barW / 2;
    const cOk = okCounts[b];
    const cDnf = dnfCounts[b];
    const cTot = cOk + cDnf;

    const isOv = hasOverflow && b === numNormalBins;
    const rangeLabel = isOv
      ? `${fmtSec(effectiveHiBound)}s+`
      : `&lt;${fmtSec(loBound + (b + 1) * binStep)}s`;
    const rangeDesc = isOv
      ? `${fmtSec(effectiveHiBound)}s以上`
      : `${fmtSec(loBound + b * binStep)}s〜${fmtSec(loBound + (b + 1) * binStep)}s`;

    if (cTot > 0) {
      const hOk = (cOk / maxCount) * plotH;
      const hDnf = (cDnf / maxCount) * plotH;
      const yOk = padT + plotH - hOk;
      const yDnf = yOk - hDnf;
      const pct = Math.round((cOk / cTot) * 100);
      const tip = `${rangeDesc}: 成功 ${cOk} / DNF ${cDnf} (成功率 ${pct}%)`;
      html += `<g><title>${escapeXml(tip)}</title>`;
      if (cOk > 0) {
        html += `<rect x="${bx.toFixed(1)}" y="${yOk.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOk.toFixed(1)}" rx="1.5" fill="var(--chart-1)" opacity="0.82" />`;
      }
      if (cDnf > 0) {
        html += `<rect x="${bx.toFixed(1)}" y="${yDnf.toFixed(1)}" width="${barW.toFixed(1)}" height="${hDnf.toFixed(1)}" rx="1.5" fill="var(--error)" opacity="0.88" />`;
      }
      html += `<text x="${cx.toFixed(1)}" y="${(yDnf - 4).toFixed(1)}" text-anchor="middle" fill="var(--muted-foreground)" font-size="10">${cTot}</text></g>`;
    }

    html += `<text x="${cx.toFixed(1)}" y="${H - 4}" text-anchor="middle" fill="var(--muted-foreground)" font-size="${labelFontSize}">${rangeLabel}</text>`;
  }

  svg.innerHTML = html;
}

export function drawHorizontalBarBreakdownSvg(
  svg: SVGSVGElement,
  items: ReadonlyArray<BreakdownBarItem>,
  options: { emptyText?: string } = {}
): void {
  const totalCount = items.reduce((acc, item) => acc + item.count, 0);
  if (items.length === 0 || totalCount === 0) {
    setChartMessage(svg, options.emptyText || '記録が増えると内訳分析が表示されます');
    return;
  }

  const { W, H } = getChartSize(svg);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const finiteMeans = items
    .map((item) => item.meanMs)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const maxMean = finiteMeans.length > 0 ? Math.max(...finiteMeans, 100) : 1000;

  const hasSwatch = items.some((i) => Boolean(i.swatchHex));
  const labelW = hasSwatch ? 72 : 84;
  const rightMetaW = 124;
  const padL = 10;
  const padR = 10;
  const padT = 8;
  const padB = 8;
  const barAreaX = padL + labelW;
  const barAreaW = Math.max(80, W - barAreaX - rightMetaW - padR);
  const rowH = (H - padT - padB) / items.length;
  const barH = Math.max(10, Math.min(20, rowH * 0.56));
  const fontSize = rowH < 24 ? 10 : 11;

  let html = '';
  items.forEach((item, idx) => {
    const cy = padT + (idx + 0.5) * rowH;
    const by = cy - barH / 2;
    const hasMean = typeof item.meanMs === 'number' && Number.isFinite(item.meanMs);
    const ratio = hasMean ? Math.max(0.03, (item.meanMs as number) / maxMean) : 0;
    const bw = ratio * barAreaW;
    const isSlowest = hasMean && finiteMeans.length > 1 && item.meanMs === maxMean;
    const fill = isSlowest ? 'var(--warning)' : 'var(--chart-1)';
    const meanText = hasMean ? `${formatTime(item.meanMs)}s` : '-';
    const countText = `${item.count}回 / DNF ${item.dnfCount}`;
    const tip = `${item.label}: 平均 ${meanText} (${countText})`;

    html += `<g><title>${escapeXml(tip)}</title>`;

    if (item.swatchHex) {
      html += `<circle cx="${padL + 8}" cy="${cy.toFixed(1)}" r="5" fill="${escapeXml(item.swatchHex)}" stroke="var(--border)" stroke-width="1" />`;
      html += `<text x="${padL + 19}" y="${(cy + 3.5).toFixed(1)}" fill="var(--foreground)" font-size="${fontSize}" font-weight="600">${escapeXml(item.label)}</text>`;
    } else {
      html += `<text x="${padL}" y="${(cy + 3.5).toFixed(1)}" fill="var(--foreground)" font-size="${fontSize}" font-weight="600">${escapeXml(item.label)}</text>`;
    }

    html += `<rect x="${barAreaX}" y="${by.toFixed(1)}" width="${barAreaW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="var(--background)" stroke="var(--border)" stroke-width="1" />`;

    if (bw > 0) {
      html += `<rect x="${barAreaX}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${fill}" opacity="0.88" />`;
    }

    const metaX = barAreaX + barAreaW + 8;
    html += `<text x="${metaX.toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" fill="var(--foreground)" font-size="${fontSize}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">`;
    html += `<tspan font-weight="700">${escapeXml(meanText)}</tspan>`;
    html += `<tspan fill="var(--muted-foreground)" font-size="10"> (${escapeXml(countText)})</tspan>`;
    html += `</text>`;
    html += `</g>`;
  });

  svg.innerHTML = html;
}
