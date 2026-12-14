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
  shortLabel?: string;
  swatchHex?: string;
  meanMs: number | null;
  count: number;
  dnfCount: number;
}

export interface CaseEdgeMatrixCellInput {
  edgePos: string;
  meanMs: number | null;
  count: number;
  dnfCount: number;
}

export interface CaseEdgeMatrixRowInput {
  label: string;
  shortLabel: string;
  cells: ReadonlyArray<CaseEdgeMatrixCellInput>;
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
  const ch = svg.clientHeight ? Math.round(svg.clientHeight) : 168;
  return { W: Math.max(340, cw), H: Math.max(140, ch) };
}

export function setChartMessage(svg: SVGSVGElement, msg: string): void {
  const { W, H } = getChartSize(svg);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<text x="${(W / 2).toFixed(1)}" y="${(H / 2 + 4).toFixed(1)}" text-anchor="middle" fill="var(--muted-foreground)" font-size="12">${escapeXml(msg)}</text>`;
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
  const padL = 44;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const tickFontSize = W < 460 ? 10.5 : 12;
  const monoFont = 'ui-monospace, SFMono-Regular, Menlo, monospace';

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
    const desiredTicks = H >= 165 ? 4 : 3;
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
    html += `<text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--muted-foreground)" font-size="${tickFontSize}" font-family="${monoFont}">${label}</text>`;
  }

  if (Array.isArray(options.targetLines)) {
    for (const tl of options.targetLines) {
      if (tl.val >= yMin && tl.val <= yMax) {
        const y = yOf(tl.val);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${tl.color}" stroke-dasharray="5 3" stroke-width="1.2" opacity="0.65" />`;
      }
    }
  }

  const axisY = padT + plotH;
  const minGapPx = tickFontSize > 11 ? 46 : 40;
  html += `<line x1="${padL}" y1="${axisY.toFixed(1)}" x2="${W - padR}" y2="${axisY.toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;
  html += `<line x1="${padL}" y1="${axisY.toFixed(1)}" x2="${padL}" y2="${(axisY + 4).toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;
  html += `<text x="${padL}" y="${(axisY + 17).toFixed(1)}" text-anchor="start" fill="var(--muted-foreground)" font-size="${tickFontSize}" font-family="${monoFont}">#${minIdx + 1}</text>`;
  if (idxSpan >= 2) {
    const maxInteriorTicks = plotW >= 540 ? 5 : plotW >= 380 ? 4 : 3;
    const xStepCandidates = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
    const targetXStep = idxSpan / (maxInteriorTicks + 1);
    const xStep =
      xStepCandidates.find((c) => c >= targetXStep) ??
      Math.ceil(targetXStep / 500) * 500;
    const minNum = minIdx + 1;
    const maxNum = maxIdx + 1;
    const firstTickNum = Math.ceil((minNum + 1) / xStep) * xStep;
    let lastPlacedX = padL;
    for (let num = firstTickNum; num < maxNum; num += xStep) {
      const tx = xOf(num - 1);
      if (tx - lastPlacedX >= minGapPx && W - padR - tx >= minGapPx) {
        lastPlacedX = tx;
        html += `<line x1="${tx.toFixed(1)}" y1="${axisY.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(axisY + 4).toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;
        html += `<text x="${tx.toFixed(1)}" y="${(axisY + 17).toFixed(1)}" text-anchor="middle" fill="var(--muted-foreground)" font-size="${tickFontSize}" font-family="${monoFont}">#${num}</text>`;
      }
    }
  }
  if (maxIdx > minIdx) {
    html += `<line x1="${W - padR}" y1="${axisY.toFixed(1)}" x2="${W - padR}" y2="${(axisY + 4).toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;
    html += `<text x="${W - padR}" y="${(axisY + 17).toFixed(1)}" text-anchor="end" fill="var(--muted-foreground)" font-size="${tickFontSize}" font-family="${monoFont}">#${maxIdx + 1}</text>`;
  }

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
        peakLabelsHtml += `<g><title>#${runPeak.idx + 1}: ${tipStr}</title><text x="${clampedX.toFixed(1)}" y="${(padT - 3).toFixed(1)}" text-anchor="middle" fill="${color}" stroke="var(--card)" stroke-width="3" paint-order="stroke" font-size="9.5" font-weight="600">▲${valStr}</text></g>`;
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

  const { W, H } = getChartSize(svg);
  const isNarrow = W < 460;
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
  const maxNormalBins = isNarrow
    ? hasPotentialOutlier
      ? 6
      : 7
    : hasPotentialOutlier
      ? 10
      : 11;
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
  const padL = 36;
  const padR = 14;
  const padT = 18;
  const padB = 24;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const monoFont = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  const axisFont = isNarrow ? 10.5 : 11.5;

  let html = '';
  html += `<line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1" />`;
  html += `<line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1" />`;
  html += `<text x="${padL - 6}" y="${padT + 4}" text-anchor="end" fill="var(--muted-foreground)" font-size="${axisFont}" font-family="${monoFont}">${maxCount}</text>`;
  html += `<text x="${padL - 6}" y="${padT + plotH + 4}" text-anchor="end" fill="var(--muted-foreground)" font-size="${axisFont}" font-family="${monoFont}">0</text>`;

  const slotW = plotW / numBins;
  const barW = Math.min(56, slotW * 0.64);
  const labelFontSize = slotW < 36 ? 9.5 : isNarrow ? 10.5 : 11.5;
  const fmtSec = (ms: number): string =>
    binStep < 1000
      ? Number((ms / 1000).toFixed(2)).toString()
      : String(Math.round(ms / 1000));

  let lastLabelCx = -Infinity;
  const minLabelGap = isNarrow ? 38 : 34;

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
        html += `<rect x="${bx.toFixed(1)}" y="${yOk.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOk.toFixed(1)}" rx="4" fill="var(--chart-1)" />`;
      }
      if (cDnf > 0) {
        html += `<rect x="${bx.toFixed(1)}" y="${yDnf.toFixed(1)}" width="${barW.toFixed(1)}" height="${hDnf.toFixed(1)}" rx="4" fill="var(--error)" />`;
      }
      html += `<text x="${cx.toFixed(1)}" y="${(yDnf - 4).toFixed(1)}" text-anchor="middle" fill="var(--muted-foreground)" font-size="10.5" font-family="${monoFont}">${cTot}</text></g>`;
    }

    const lastCx = padL + (numBins - 0.5) * slotW;
    const isEdge = b === 0 || b === numBins - 1;
    const fitsFromPrev = cx - lastLabelCx >= minLabelGap;
    const clearsLast = b === numBins - 1 || lastCx - cx >= minLabelGap;
    if (isEdge || (fitsFromPrev && clearsLast)) {
      lastLabelCx = cx;
      html += `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="var(--muted-foreground)" font-size="${labelFontSize}">${rangeLabel}</text>`;
    }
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
    setChartMessage(svg, options.emptyText || '記録が増えると内訳が表示されます');
    return;
  }

  const { W, H } = getChartSize(svg);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const finiteMeans = items
    .map((item) => item.meanMs)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const maxMean = finiteMeans.length > 0 ? Math.max(...finiteMeans, 100) : 1000;

  const hasSwatch = items.some((i) => Boolean(i.swatchHex));
  const useShortLabel = W < 460;
  const labelX = hasSwatch
    ? useShortLabel
      ? 52
      : 112
    : useShortLabel
      ? 64
      : 160;
  const barX = labelX + 8;

  const prepared = items.map((item) => {
    const hasMean = typeof item.meanMs === 'number' && Number.isFinite(item.meanMs);
    const meanText = hasMean
      ? `${formatTime(item.meanMs)}s`
      : item.dnfCount > 0
        ? 'DNF'
        : '-';
    const countPart =
      item.dnfCount > 0 ? `${item.count} / DNF ${item.dnfCount}` : `${item.count}`;
    const valueLabel = `${meanText} (${countPart})`;
    return { item, hasMean, meanText, valueLabel };
  });

  const maxValChars = prepared.reduce((m, p) => Math.max(m, p.valueLabel.length), 0);
  const charPx = useShortLabel ? 6.8 : 7.6;
  const rightMetaW = Math.max(
    useShortLabel ? 84 : 114,
    Math.ceil(maxValChars * charPx) + 14
  );
  const maxBarW = Math.max(40, W - barX - rightMetaW - 8);
  const topOffset = items.length <= 4 ? 10 : 6;
  const botPad = 6;
  const rowH = (H - topOffset - botPad) / items.length;
  const barH =
    items.length <= 4
      ? Math.max(12, Math.min(20, rowH * 0.56))
      : Math.max(10, Math.min(15, rowH * 0.6));
  const labelFontSize = useShortLabel ? 11 : 12;
  const valueFontSize = useShortLabel ? 10.5 : 12;
  const monoFont = 'ui-monospace, SFMono-Regular, Menlo, monospace';

  let html = '';
  prepared.forEach(({ item, hasMean, meanText, valueLabel }, idx) => {
    const cy = topOffset + (idx + 0.5) * rowH;
    const by = cy - barH / 2;
    const bw = hasMean ? Math.max(4, ((item.meanMs as number) / maxMean) * maxBarW) : 0;
    const isSlowest = hasMean && finiteMeans.length > 1 && item.meanMs === maxMean;
    const col = isSlowest ? 'var(--warning)' : 'var(--chart-1)';
    const displayLabel = useShortLabel && item.shortLabel ? item.shortLabel : item.label;
    const tip = `${item.label}: 平均 ${meanText} (${item.count}回 / DNF ${item.dnfCount})`;

    html += `<g><title>${escapeXml(tip)}</title>`;

    if (item.swatchHex) {
      const swatchX = labelX - (useShortLabel ? 34 : 38);
      html += `<rect x="${swatchX}" y="${(cy - 6).toFixed(1)}" width="12" height="12" rx="3" fill="${escapeXml(item.swatchHex)}" stroke="var(--border)" stroke-width="1" />`;
    }

    html += `<text x="${labelX}" y="${(cy + 4).toFixed(1)}" text-anchor="end" fill="var(--foreground)" font-size="${labelFontSize}" font-weight="500">${escapeXml(displayLabel)}</text>`;

    if (bw > 0) {
      html += `<rect x="${barX}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${col}" />`;
    }

    const valX = barX + (bw > 0 ? bw + 8 : 4);
    html += `<text x="${valX.toFixed(1)}" y="${(cy + 4).toFixed(1)}" fill="var(--muted-foreground)" font-size="${valueFontSize}" font-family="${monoFont}">${escapeXml(valueLabel)}</text>`;
    html += '</g>';
  });

  svg.innerHTML = html;
}

export function drawCaseEdgeMatrixSvg(
  svg: SVGSVGElement,
  rows: ReadonlyArray<CaseEdgeMatrixRowInput>,
  options: { emptyText?: string } = {}
): void {
  const totalCount = rows.reduce(
    (sum, r) => sum + r.cells.reduce((s, c) => s + c.count, 0),
    0
  );
  if (rows.length === 0 || totalCount === 0) {
    setChartMessage(svg, options.emptyText || '記録が増えると内訳が表示されます');
    return;
  }

  const { W, H } = getChartSize(svg);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const useShort = W < 460;
  const edges = rows[0]?.cells.map((c) => c.edgePos) ?? ['UF', 'UR', 'UB', 'UL'];
  const baseColX = useShort ? 62 : 164;
  const padR = 8;
  const rawColW = (W - baseColX - padR) / Math.max(1, edges.length);
  const colW = useShort ? rawColW : Math.min(132, rawColW);
  const totalGridW = baseColX + colW * edges.length;
  const shiftX = useShort ? 0 : Math.max(0, Math.round((W - padR - totalGridW) / 2));
  const colX = baseColX + shiftX;
  const rowY = 24;
  const rowH = Math.max(18, (H - rowY - 4) / rows.length);
  const monoFont = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  const headerFont = useShort ? 11 : 12;
  const rowLabelFont = useShort ? 10.5 : 12;
  const cellFont = useShort ? (colW < 70 ? 9.5 : 10) : 11.5;

  const validAvgs = rows
    .flatMap((r) => r.cells.map((c) => c.meanMs))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const minA = validAvgs.length > 0 ? Math.min(...validAvgs) : 1000;
  const maxA = validAvgs.length > 0 ? Math.max(...validAvgs) : 2000;

  let html = '';

  edges.forEach((ep, ci) => {
    const cx = colX + ci * colW + colW / 2;
    html += `<text x="${cx.toFixed(1)}" y="15" text-anchor="middle" fill="var(--muted-foreground)" font-size="${headerFont}" font-weight="600" font-family="${monoFont}">${escapeXml(ep)}</text>`;
  });

  rows.forEach((row, ri) => {
    const ry = rowY + ri * rowH;
    const h = Math.max(14, rowH - 3);
    const labelText = useShort ? row.shortLabel : row.label;
    html += `<text x="${colX - 8}" y="${(ry + h / 2 + 4).toFixed(1)}" text-anchor="end" fill="var(--foreground)" font-size="${rowLabelFont}">${escapeXml(labelText)}</text>`;

    row.cells.forEach((cell, ci) => {
      const x = colX + ci * colW + 2;
      const y = ry + 1;
      const w = Math.max(20, colW - 4);
      let fill = 'var(--background)';
      let fillOp = '0.7';
      let textCol = 'var(--muted-foreground)';
      let cellLabel = '-';

      if (cell.count > 0) {
        if (cell.meanMs !== null && Number.isFinite(cell.meanMs)) {
          const t = maxA > minA ? (cell.meanMs - minA) / (maxA - minA) : 0.5;
          if (t >= 0.65) {
            fill = 'var(--warning)';
            fillOp = (0.18 + t * 0.25).toFixed(2);
          } else {
            fill = 'var(--chart-1)';
            fillOp = (0.12 + (1 - t) * 0.22).toFixed(2);
          }
          textCol = 'var(--foreground)';
          const timePart = useShort ? formatTime(cell.meanMs) : `${formatTime(cell.meanMs)}s`;
          cellLabel = `${timePart} (${cell.count})`;
        } else {
          fill = 'var(--error)';
          fillOp = '0.16';
          textCol = 'var(--error)';
          cellLabel = `DNF (${cell.count})`;
        }
      }

      const meanDesc =
        cell.meanMs !== null && Number.isFinite(cell.meanMs)
          ? `平均 ${formatTime(cell.meanMs)}s`
          : cell.count > 0
            ? '有効タイムなし'
            : '記録なし';
      const dnfPart = cell.dnfCount > 0 ? ` / DNF ${cell.dnfCount}` : '';
      const tip = `${row.label} (${cell.edgePos}): ${meanDesc} (${cell.count}回${dnfPart})`;

      html += `<g><title>${escapeXml(tip)}</title>`;
      html += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${fill}" fill-opacity="${fillOp}" stroke="var(--border)" stroke-width="0.8" />`;
      html += `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + 4).toFixed(1)}" text-anchor="middle" fill="${textCol}" font-size="${cellFont}" font-family="${monoFont}">${escapeXml(cellLabel)}</text>`;
      html += '</g>';
    });
  });

  svg.innerHTML = html;
}
