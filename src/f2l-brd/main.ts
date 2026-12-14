import '../shared/theme.css';

import {
  drawCaseEdgeMatrixSvg,
  drawHorizontalBarBreakdownSvg,
  drawStackedHistogramSvg,
  drawTrendSeriesSvg,
} from '../shared/charts';
import {
  COLOR_META,
  DEFAULT_COLORS,
  PRESET_COLORS,
  hexToHsl,
  hslToHex,
  loadColors,
  saveColors,
  type ColorKey,
  type ColorPalette,
} from '../shared/colors';
import { parseAlgorithm } from '../shared/cube';
import { formatTime } from '../shared/stats';
import { applyUiTheme, type UiTheme } from '../shared/storage';
import {
  ALL_96_PATTERNS,
  BASE_CASES,
  BASE_CASE_MAP,
  DEFAULT_ALGS,
  SIDE_COLOR_LABELS,
  buildPatternCubeState,
  createIdleCubeStickers,
  createMaskedStickers,
  getRightColorForFront,
  pickNextPattern,
  splitLeadingAuf,
  synthesizeSolutionAlg,
  verifyCustomAlgForCase,
} from './cases';
import { renderCube3dSvg } from './cube3d';
import {
  computeAoTrendSeries,
  computeBreakdown,
  computeCaseEdgeMatrix,
  computeF2lBrdSummary,
  computeRowAo12,
} from './stats';
import {
  loadAlgs,
  loadSettings,
  loadSolves,
  saveAlgs,
  saveSettings,
  saveSolves,
} from './storage';
import type {
  BaseCaseId,
  BreakdownAxis,
  ChartView,
  CustomAlgsMap,
  DrillPattern,
  F2lBrdSettings,
  F2lBrdSolve,
  PracticeMode,
  SettingsTab,
} from './types';

type TimerState = 'IDLE' | 'HOLDING' | 'RUNNING' | 'STOPPED';

const SAMPLE_PREVIEW_PATTERN: DrillPattern = ALL_96_PATTERNS[0]; // D_good, UF, Green

const THEME_OPTIONS: ReadonlyArray<{
  id: UiTheme;
  label: string;
  c1: string;
  c2: string;
}> = [
  { id: 'cstimer-blue', label: 'ブルー', c1: '#1e40af', c2: '#dbe8f6' },
  { id: 'cstimer-warm', label: 'クリーム', c1: '#92400e', c2: '#eee3ce' },
  { id: 'cstimer-dark', label: 'ダーク', c1: '#0f172a', c2: '#38bdf8' },
];

let settings: F2lBrdSettings = loadSettings();
let palette: ColorPalette = loadColors();
let algs: CustomAlgsMap = loadAlgs();
let solves: F2lBrdSolve[] = loadSolves();

let timerState: TimerState = 'IDLE';
let holdingFromState: 'IDLE' | 'STOPPED' = 'IDLE';
let currentPattern: DrillPattern | null = null;
let reviewAnswerShown = false;
let solveStart = 0;
let rafId: number | null = null;
let justStopped = false;
let pointerActive = false;
let expandedSolveIndex: number | null = null;
let lastRenderedTimerText = '';
let activeColorKey: ColorKey = 'W';
let activeSettingsTab: SettingsTab = 'theme';
let clearConfirmTimer: number | null = null;

const hiddenChartSeries = new Set<string>(settings.hiddenChartSeries);

// Header Elements
const practiceModeToggleEl = document.getElementById('practiceModeToggle') as HTMLDivElement;
const uBackToggleEl = document.getElementById('uBackToggle') as HTMLButtonElement;
const settingsModalToggleEl = document.getElementById('settingsModalToggle') as HTMLButtonElement;

// Left Sidebar Elements
const statsGridEl = document.getElementById('statsGrid') as HTMLDivElement;
const historyBodyEl = document.getElementById('historyBody') as HTMLTableSectionElement;
const clearHistoryBtnEl = document.getElementById('clearHistoryBtn') as HTMLButtonElement;

// Drill Stage Elements
const drillStageEl = document.getElementById('drillStage') as HTMLElement;
const cube3dSvgEl = document.getElementById('cube3dSvg') as unknown as SVGSVGElement;
const timedReadoutEl = document.getElementById('timedReadout') as HTMLDivElement;
const timerDisplayEl = document.getElementById('timerDisplay') as HTMLDivElement;
const quickActionsEl = document.getElementById('quickActions') as HTMLDivElement;
const btnDnfEl = document.getElementById('btnDnf') as HTMLButtonElement;
const btnDeleteLastEl = document.getElementById('btnDeleteLast') as HTMLButtonElement;
const reviewControlsEl = document.getElementById('reviewControls') as HTMLDivElement;
const reviewRevealBtnEl = document.getElementById('reviewRevealBtn') as HTMLButtonElement;
const reviewNextBtnEl = document.getElementById('reviewNextBtn') as HTMLButtonElement;
const answerBoxEl = document.getElementById('answerBox') as HTMLDivElement;
const idlePromptEl = document.getElementById('idlePrompt') as HTMLDivElement;

// Chart Elements
const chartViewTabsEl = document.getElementById('chartViewTabs') as HTMLDivElement;
const breakdownAxisTabsEl = document.getElementById('breakdownAxisTabs') as HTMLDivElement;
const chartLegendEl = document.getElementById('chartLegend') as HTMLSpanElement;
const trendChartEl = document.getElementById('trendChart') as unknown as SVGSVGElement;

// Unified Settings Modal Elements
const settingsModalEl = document.getElementById('settingsModal') as HTMLDivElement;
const closeSettingsBtnEl = document.getElementById('closeSettingsBtn') as HTMLButtonElement;
const settingsTabsEl = document.getElementById('settingsTabs') as HTMLDivElement;
const settingsPaneThemeEl = document.getElementById('settingsPaneTheme') as HTMLDivElement;
const settingsPaneAlgsEl = document.getElementById('settingsPaneAlgs') as HTMLDivElement;
const settingsPaneColorsEl = document.getElementById('settingsPaneColors') as HTMLDivElement;
const settingsFooterEl = document.getElementById('settingsFooter') as HTMLDivElement;
const settingsFooterAlgsEl = document.getElementById('settingsFooterAlgs') as HTMLDivElement;
const settingsFooterColorsEl = document.getElementById('settingsFooterColors') as HTMLDivElement;

const themeCardsGridEl = document.getElementById('themeCardsGrid') as HTMLDivElement;
const algEditorListEl = document.getElementById('algEditorList') as HTMLDivElement;
const algEditorErrorEl = document.getElementById('algEditorError') as HTMLDivElement;
const resetAllAlgsBtnEl = document.getElementById('resetAllAlgsBtn') as HTMLButtonElement;
const saveAlgsBtnEl = document.getElementById('saveAlgsBtn') as HTMLButtonElement;

const colorInputsGridEl = document.getElementById('colorInputsGrid') as HTMLDivElement;
const resetColorsBtnEl = document.getElementById('resetColorsBtn') as HTMLButtonElement;
const hslHEl = document.getElementById('hslH') as HTMLInputElement;
const hslSEl = document.getElementById('hslS') as HTMLInputElement;
const hslLEl = document.getElementById('hslL') as HTMLInputElement;
const hslHValEl = document.getElementById('hslHVal') as HTMLSpanElement;
const hslSValEl = document.getElementById('hslSVal') as HTMLSpanElement;
const hslLValEl = document.getElementById('hslLVal') as HTMLSpanElement;
const activeSwatchEl = document.getElementById('activeColorSwatch') as HTMLSpanElement;
const activeLabelEl = document.getElementById('activeColorLabel') as HTMLSpanElement;
const activeHexBadgeEl = document.getElementById('activeColorHexBadge') as HTMLSpanElement;
const presetSwatchesEl = document.getElementById('presetSwatches') as HTMLDivElement;
const sampleCube3dSvgEl = document.getElementById('sampleCube3dSvg') as unknown as SVGSVGElement;

function persistSettings(): void {
  settings = {
    ...settings,
    hiddenChartSeries: [...hiddenChartSeries],
  };
  saveSettings(settings);
}

function isModalOpen(): boolean {
  return !settingsModalEl.classList.contains('hidden');
}

function setTimerTextIfChanged(text: string): void {
  if (lastRenderedTimerText !== text) {
    lastRenderedTimerText = text;
    timerDisplayEl.textContent = text;
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPracticeModeToggle(): void {
  practiceModeToggleEl
    .querySelectorAll<HTMLButtonElement>('button[data-practice-mode]')
    .forEach((btn) => {
      const active = btn.dataset.practiceMode === settings.practiceMode;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.className = active
        ? 'px-2.5 py-0.5 rounded-md font-semibold transition cursor-pointer bg-white text-[var(--header-bg)]'
        : 'px-2.5 py-0.5 rounded-md font-medium transition cursor-pointer text-white/90 hover:text-white';
    });
}

function renderUBackToggle(): void {
  const on = settings.showUBackStrips;
  uBackToggleEl.textContent = on ? 'U奥帯: ON' : 'U奥帯: OFF';
  uBackToggleEl.setAttribute('aria-pressed', on ? 'true' : 'false');
  uBackToggleEl.className = `px-2.5 py-0.5 rounded-lg font-medium transition cursor-pointer border whitespace-nowrap ${
    on
      ? 'border-white/30 bg-white/20 text-white hover:bg-white/30'
      : 'border-white/15 bg-transparent text-white/70 hover:text-white'
  }`;
}

function isHoldingFromStopped(): boolean {
  return timerState === 'HOLDING' && holdingFromState === 'STOPPED' && currentPattern !== null;
}

function renderCubeDisplay(): void {
  const isReview = settings.practiceMode === 'review';
  const holdingStopped = !isReview && isHoldingFromStopped();
  const showIdleCube =
    (!isReview && (timerState === 'IDLE' || (timerState === 'HOLDING' && !holdingStopped))) ||
    !currentPattern;
  const showBrdReveal = isReview
    ? reviewAnswerShown && currentPattern !== null
    : (timerState === 'STOPPED' || holdingStopped) && currentPattern !== null;

  if (showIdleCube || !currentPattern) {
    cube3dSvgEl.innerHTML = renderCube3dSvg(createIdleCubeStickers(), palette, {
      showUBackStrips: settings.showUBackStrips,
      showBrdReveal: false,
    });
  } else {
    const cube = buildPatternCubeState(currentPattern);
    const stickers = createMaskedStickers(cube, currentPattern, 'masked');
    cube3dSvgEl.innerHTML = renderCube3dSvg(stickers, palette, {
      showUBackStrips: settings.showUBackStrips,
      showBrdReveal,
      revealEdgePos: currentPattern.edgePos,
    });
  }

  // Also refresh sample preview when color settings tab is visible
  if (isModalOpen() && activeSettingsTab === 'colors') {
    const sampleCube = buildPatternCubeState(SAMPLE_PREVIEW_PATTERN);
    const sampleStickers = createMaskedStickers(sampleCube, SAMPLE_PREVIEW_PATTERN, 'masked');
    sampleCube3dSvgEl.innerHTML = renderCube3dSvg(sampleStickers, palette, {
      showUBackStrips: settings.showUBackStrips,
      showBrdReveal: true,
      revealEdgePos: SAMPLE_PREVIEW_PATTERN.edgePos,
    });
  }
}

function renderAlgWithAufBadge(alg: string): string {
  const { preAuf, bodyAlg } = splitLeadingAuf(alg);
  const preAufHtml = preAuf
    ? `<span class="px-1.5 py-0.5 rounded bg-[var(--primary)]/15 text-[var(--primary)] font-bold mr-1">${escapeHtml(preAuf)}</span>`
    : '';
  return `${preAufHtml}<span>${escapeHtml(bodyAlg)}</span>`;
}

function renderAnswerBox(): void {
  const isReview = settings.practiceMode === 'review';
  const showAnswer =
    currentPattern !== null &&
    (isReview ? reviewAnswerShown : timerState === 'STOPPED' || isHoldingFromStopped());

  if (!showAnswer || !currentPattern) {
    answerBoxEl.classList.add('hidden');
    answerBoxEl.innerHTML = '';
    return;
  }

  const baseCase = BASE_CASE_MAP[currentPattern.caseId];
  const { fullAlg } = synthesizeSolutionAlg(currentPattern, algs);

  answerBoxEl.classList.remove('hidden');
  answerBoxEl.innerHTML = `
    <div class="flex items-center gap-2">
      <span class="text-xs font-bold px-2.5 py-0.5 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)]">
        ${escapeHtml(baseCase.label)}
      </span>
    </div>
    <div class="font-mono text-base font-semibold tracking-wide break-words leading-snug">
      ${renderAlgWithAufBadge(fullAlg)}
    </div>
  `;
}

function renderStageControls(): void {
  const isReview = settings.practiceMode === 'review';
  timedReadoutEl.classList.toggle('hidden', isReview);
  reviewControlsEl.classList.toggle('hidden', !isReview);
  idlePromptEl.classList.toggle('hidden', isReview || timerState !== 'IDLE');

  timerDisplayEl.className =
    'font-mono tabular-nums text-5xl font-bold tracking-tight leading-none';

  if (isReview) {
    reviewRevealBtnEl.classList.toggle('hidden', reviewAnswerShown);
    renderCubeDisplay();
    renderAnswerBox();
    return;
  }

  if (timerState === 'IDLE') {
    setTimerTextIfChanged('0.00');
    quickActionsEl.classList.add('hidden');
  } else if (timerState === 'HOLDING') {
    timerDisplayEl.classList.add('text-[var(--success)]');
    lastRenderedTimerText = '';
    setTimerTextIfChanged('0.00');
    quickActionsEl.classList.add('hidden');
  } else if (timerState === 'RUNNING') {
    quickActionsEl.classList.add('hidden');
  } else {
    const latest = solves[solves.length - 1];
    if (latest) {
      if (latest.penalty === 'DNF') {
        timerDisplayEl.classList.add('text-[var(--error)]');
        setTimerTextIfChanged('DNF');
        btnDnfEl.classList.add('bg-[var(--secondary)]', 'font-bold');
      } else {
        setTimerTextIfChanged(formatTime(latest.timeMs));
        btnDnfEl.classList.remove('bg-[var(--secondary)]', 'font-bold');
      }
    }
    quickActionsEl.classList.remove('hidden');
  }

  renderCubeDisplay();
  renderAnswerBox();
}

function statCardHtml(
  label: string,
  value: string,
  sub: string,
  borderAccent = '',
  valColor = '',
  titleAttr = ''
): string {
  const titleHtml = titleAttr ? ` title="${escapeHtml(titleAttr)}"` : '';
  return `
    <div class="bg-[var(--background)]/70 border border-[var(--border)] rounded-lg py-1 px-1.5 border-t-2 ${borderAccent}"${titleHtml}>
      <div class="text-xs text-[var(--muted-foreground)] leading-tight truncate">${escapeHtml(label)}</div>
      <div class="font-mono tabular-nums text-base font-bold leading-tight mt-0.5 ${valColor}">${escapeHtml(value)}</div>
      <div class="font-mono tabular-nums text-xs text-[var(--muted-foreground)] leading-tight truncate">${escapeHtml(sub)}</div>
    </div>
  `;
}

function renderStatsAndHistory(): void {
  const isEmpty = solves.length === 0;
  clearHistoryBtnEl.disabled = isEmpty;
  clearHistoryBtnEl.classList.toggle('opacity-40', isEmpty);
  clearHistoryBtnEl.classList.toggle('pointer-events-none', isEmpty);

  const summary = computeF2lBrdSummary(solves);
  const ao5Str = summary.ao5.current === null ? '-' : formatTime(summary.ao5.current);
  const ao5BestStr = summary.ao5.best === null ? '-' : formatTime(summary.ao5.best);
  const ao12Str = summary.ao12.current === null ? '-' : formatTime(summary.ao12.current);
  const ao12BestStr = summary.ao12.best === null ? '-' : formatTime(summary.ao12.best);
  const ao50Str = summary.ao50.current === null ? '-' : formatTime(summary.ao50.current);
  const ao50BestStr = summary.ao50.best === null ? '-' : formatTime(summary.ao50.best);

  let trialSubText = '成功 -・DNF 0';
  if (summary.total > 0) {
    const pct =
      summary.dnf === 0
        ? 100
        : Math.min(99, Math.round(summary.successRate ?? 0));
    trialSubText = `成功 ${pct}%・DNF ${summary.dnf}`;
  }

  statsGridEl.innerHTML = [
    statCardHtml(
      'Ao5',
      ao5Str,
      `Best ${ao5BestStr}`,
      'border-t-[var(--chart-1)]',
      '',
      '直近5回のWCA平均 / 下段はセッションBest'
    ),
    statCardHtml(
      'Ao12',
      ao12Str,
      `Best ${ao12BestStr}`,
      'border-t-[var(--primary)]',
      'text-[var(--primary)]',
      '直近12回のWCA平均 / 下段はセッションBest'
    ),
    statCardHtml(
      'Ao50',
      ao50Str,
      `Best ${ao50BestStr}`,
      'border-t-[var(--chart-2)]',
      '',
      '直近50回のWCA平均 / 下段はセッションBest'
    ),
    statCardHtml(
      '試行',
      `${summary.total}`,
      trialSubText,
      'border-t-[var(--success)]',
      'text-[var(--success)]',
      '総試行回数 / 下段は成功率とDNF数'
    ),
  ].join('');

  if (solves.length === 0) {
    historyBodyEl.innerHTML =
      '<tr><td colspan="5" class="py-6 text-center text-[var(--muted-foreground)]">記録なし</td></tr>';
  } else {
    const rows: string[] = [];
    for (let i = solves.length - 1; i >= 0; i--) {
      const s = solves[i];
      const isDnf = s.penalty === 'DNF';
      const isOpen = expandedSolveIndex === i;
      const ao12Val = computeRowAo12(solves, i);
      const ao12Cell = ao12Val === null ? '-' : formatTime(ao12Val);
      const timeCell = isDnf ? 'DNF' : formatTime(s.timeMs);
      const caseDef = BASE_CASE_MAP[s.caseId];
      const rightColor = getRightColorForFront(s.frontColor);
      const rightHex = palette[rightColor];
      const rightName = SIDE_COLOR_LABELS[rightColor];
      const penClass = isDnf ? 'text-[var(--error)]' : '';

      rows.push(`
        <tr data-row-index="${i}" class="hover:bg-[var(--background)]/60 cursor-pointer ${isOpen ? 'bg-[var(--background)]/60' : ''}">
          <td class="py-1 px-2 text-[var(--muted-foreground)] font-mono">${i + 1}</td>
          <td class="py-1 px-1.5 font-mono font-semibold tabular-nums ${penClass}">${escapeHtml(timeCell)}</td>
          <td class="py-1 px-1.5 font-mono tabular-nums text-[var(--muted-foreground)]">${escapeHtml(ao12Cell)}</td>
          <td class="py-1 px-1.5 whitespace-nowrap">
            <span class="inline-flex items-center gap-1" title="R面: ${escapeHtml(rightName)}">
              <span class="w-2 h-2 rounded-full border border-[var(--border)] shrink-0" style="background-color:${escapeHtml(rightHex)};"></span>
              <span>${escapeHtml(caseDef.shortLabel)}</span>
            </span>
          </td>
          <td class="py-1 px-1.5 text-right whitespace-nowrap space-x-0.5">
            <button data-action="dnf" data-index="${i}" type="button" class="px-1.5 py-0.5 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer ${isDnf ? 'bg-[var(--secondary)] font-bold' : ''}" title="DNF切替">DNF</button>
            <button data-action="delete" data-index="${i}" type="button" class="px-1 py-0.5 rounded text-[var(--error)] hover:bg-[var(--secondary)] cursor-pointer" title="削除">×</button>
          </td>
        </tr>
      `);

      if (isOpen) {
        rows.push(`
          <tr class="bg-[var(--background)]/90">
            <td colspan="5" class="px-2.5 py-1.5 text-xs space-y-1">
              <div class="flex flex-wrap items-center gap-1.5 text-[var(--muted-foreground)]">
                <span class="font-semibold text-[var(--foreground)]">${escapeHtml(caseDef.label)}</span>
                <span>・</span>
                <span class="inline-flex items-center gap-1">
                  R面:
                  <span class="w-2.5 h-2.5 rounded-sm border border-[var(--border)] inline-block" style="background-color:${escapeHtml(rightHex)};"></span>
                  <strong class="text-[var(--foreground)]">${escapeHtml(rightName)}</strong>
                </span>
                <span>・</span>
                <span>エッジ: <strong class="font-mono text-[var(--foreground)]">${escapeHtml(s.edgePos)}</strong></span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-xs text-[var(--foreground)] select-all break-words">${renderAlgWithAufBadge(s.algUsed)}</span>
                <button data-action="copy" data-index="${i}" type="button" class="shrink-0 text-xs px-1.5 py-0.5 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer">コピー</button>
              </div>
            </td>
          </tr>
        `);
      }
    }
    historyBodyEl.innerHTML = rows.join('');
  }

  renderChart();
}

function legendBtnHtml(key: string, colorClass: string, label: string): string {
  const off = hiddenChartSeries.has(key);
  const stateCls = off
    ? 'opacity-40 border-transparent hover:opacity-75 hover:border-[var(--border)]'
    : 'bg-[var(--background)] border-[var(--border)] font-semibold';
  return `<button type="button" data-series-key="${key}" aria-pressed="${!off}" class="${colorClass} px-1.5 py-0.5 rounded border text-xs leading-none cursor-pointer transition ${stateCls}" title="クリックで表示切替">${label}</button>`;
}

function updateChartHeader(): void {
  const activeView = settings.chartView;

  chartViewTabsEl.querySelectorAll<HTMLButtonElement>('button[data-chart-view]').forEach((btn) => {
    const active = btn.dataset.chartView === activeView;
    btn.classList.toggle('bg-[var(--primary)]', active);
    btn.classList.toggle('text-[var(--primary-foreground)]', active);
    btn.classList.toggle('text-[var(--muted-foreground)]', !active);
    btn.classList.toggle('hover:bg-[var(--secondary)]', !active);
  });

  breakdownAxisTabsEl.classList.toggle('hidden', activeView !== 'breakdown');
  breakdownAxisTabsEl
    .querySelectorAll<HTMLButtonElement>('button[data-breakdown-axis]')
    .forEach((btn) => {
      const active = btn.dataset.breakdownAxis === settings.breakdownAxis;
      btn.classList.toggle('bg-[var(--primary)]', active);
      btn.classList.toggle('text-[var(--primary-foreground)]', active);
      btn.classList.toggle('text-[var(--muted-foreground)]', !active);
      btn.classList.toggle('hover:bg-[var(--secondary)]', !active);
    });

  if (activeView === 'ao') {
    chartLegendEl.innerHTML =
      legendBtnHtml('ao5', 'text-[var(--chart-1)]', '― Ao5') +
      legendBtnHtml('ao12', 'text-[var(--chart-2)]', '― Ao12') +
      legendBtnHtml('ao50', 'text-[var(--success)]', '― Ao50');
  } else if (activeView === 'breakdown') {
    chartLegendEl.innerHTML = '';
  } else {
    chartLegendEl.innerHTML =
      '<span class="text-[var(--chart-1)]">■ 成功</span><span class="text-[var(--error)]">■ DNF</span>';
  }
}

function renderChart(): void {
  updateChartHeader();

  if (settings.chartView === 'ao') {
    const { ao5, ao12, ao50 } = computeAoTrendSeries(solves);
    let emptyText = '6回以上記録すると Ao 推移が表示されます';
    if (hiddenChartSeries.has('ao5') && !hiddenChartSeries.has('ao12') && ao12.length < 2) {
      emptyText = '13回以上記録すると Ao12 推移が表示されます（凡例の Ao5 を押すと6回から表示可）';
    } else if (
      hiddenChartSeries.has('ao5') &&
      hiddenChartSeries.has('ao12') &&
      !hiddenChartSeries.has('ao50') &&
      ao50.length < 2
    ) {
      emptyText = '51回以上記録すると Ao50 推移が表示されます';
    }
    drawTrendSeriesSvg(
      trendChartEl,
      [
        { key: 'ao5', pts: ao5, color: 'var(--chart-1)', strokeWidth: 2 },
        { key: 'ao12', anchor: true, pts: ao12, color: 'var(--chart-2)', strokeWidth: 2.8 },
        { key: 'ao50', anchor: true, pts: ao50, color: 'var(--success)', strokeWidth: 2.5 },
      ],
      hiddenChartSeries,
      { robustScale: true, emptyText }
    );
  } else if (settings.chartView === 'breakdown') {
    if (settings.breakdownAxis === 'case_edge') {
      const matrixRows = computeCaseEdgeMatrix(solves);
      drawCaseEdgeMatrixSvg(trendChartEl, matrixRows, {
        emptyText: '記録が増えると内訳が表示されます',
      });
    } else {
      const items = computeBreakdown(solves, settings.breakdownAxis, palette);
      drawHorizontalBarBreakdownSvg(trendChartEl, items, {
        emptyText: '記録が増えると内訳が表示されます',
      });
    }
  } else {
    const pts = solves
      .map((s) => ({
        val: typeof s.timeMs === 'number' ? s.timeMs : NaN,
        isDnf: s.penalty === 'DNF',
      }))
      .filter((p) => Number.isFinite(p.val));
    drawStackedHistogramSvg(trendChartEl, pts, {
      emptyText: '2回以上記録するとタイム分布が表示されます',
    });
  }
}

// Timer & Practice Actions
function enterHolding(): void {
  holdingFromState = timerState === 'STOPPED' ? 'STOPPED' : 'IDLE';
  timerState = 'HOLDING';
  renderStageControls();
}

function startRun(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  currentPattern = pickNextPattern(currentPattern);
  holdingFromState = 'IDLE';
  timerState = 'RUNNING';
  solveStart = performance.now();
  renderStageControls();

  const tick = () => {
    if (timerState !== 'RUNNING') return;
    setTimerTextIfChanged(formatTime(performance.now() - solveStart));
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

function stopRun(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  const elapsedMs = Math.max(10, Math.round(performance.now() - solveStart));
  holdingFromState = 'IDLE';
  timerState = 'STOPPED';

  if (currentPattern) {
    const { fullAlg } = synthesizeSolutionAlg(currentPattern, algs);
    const solve: F2lBrdSolve = {
      id: Date.now(),
      timeMs: elapsedMs,
      penalty: 'OK',
      caseId: currentPattern.caseId,
      edgePos: currentPattern.edgePos,
      frontColor: currentPattern.frontColor,
      algUsed: fullAlg,
      createdAt: Date.now(),
    };
    solves.push(solve);
    saveSolves(solves);
  }

  renderStageControls();
  renderStatsAndHistory();
}

function cancelHolding(): void {
  if (timerState !== 'HOLDING') return;
  timerState =
    holdingFromState === 'STOPPED' && solves.length > 0 && currentPattern !== null
      ? 'STOPPED'
      : 'IDLE';
  holdingFromState = 'IDLE';
  if (settings.practiceMode === 'timed') {
    renderStageControls();
  }
}

function cancelTimer(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  holdingFromState = 'IDLE';
  timerState = 'IDLE';
  if (settings.practiceMode === 'timed') {
    renderStageControls();
  }
}

function advanceReviewPattern(): void {
  currentPattern = pickNextPattern(currentPattern);
  reviewAnswerShown = false;
  renderStageControls();
}

function revealReviewAnswer(): void {
  if (!currentPattern) {
    currentPattern = pickNextPattern(null);
  }
  if (!reviewAnswerShown) {
    reviewAnswerShown = true;
    renderStageControls();
  }
}

function toggleSolveDnf(index: number): void {
  const s = solves[index];
  if (!s) return;
  s.penalty = s.penalty === 'DNF' ? 'OK' : 'DNF';
  saveSolves(solves);
  renderStatsAndHistory();
  if (timerState === 'STOPPED' && index === solves.length - 1) {
    renderStageControls();
  }
}

function deleteSolveAt(index: number): void {
  if (index < 0 || index >= solves.length) return;
  const wasLatest = index === solves.length - 1;
  solves.splice(index, 1);
  if (expandedSolveIndex === index) expandedSolveIndex = null;
  else if (expandedSolveIndex !== null && expandedSolveIndex > index) expandedSolveIndex--;
  saveSolves(solves);
  if (solves.length === 0) {
    resetClearBtnState();
  }
  if ((solves.length === 0 || wasLatest) && timerState === 'STOPPED') {
    cancelTimer();
  }
  renderStatsAndHistory();
}

// History table event delegation
historyBodyEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const actionBtn = target.closest<HTMLButtonElement>('button[data-action]');
  if (actionBtn) {
    e.stopPropagation();
    actionBtn.blur();
    const idx = Number(actionBtn.dataset.index);
    const action = actionBtn.dataset.action;
    if (action === 'dnf') {
      toggleSolveDnf(idx);
    } else if (action === 'delete') {
      deleteSolveAt(idx);
    } else if (action === 'copy') {
      const s = solves[idx];
      if (s && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(s.algUsed)
          .then(() => {
            actionBtn.textContent = 'OK!';
            window.setTimeout(() => {
              actionBtn.textContent = 'コピー';
            }, 1000);
          })
          .catch(() => {});
      }
    }
    return;
  }

  const row = target.closest<HTMLTableRowElement>('tr[data-row-index]');
  if (row) {
    const idx = Number(row.dataset.rowIndex);
    expandedSolveIndex = expandedSolveIndex === idx ? null : idx;
    renderStatsAndHistory();
  }
});

// Quick actions for latest solve
btnDnfEl.addEventListener('click', (e) => {
  e.stopPropagation();
  (e.currentTarget as HTMLButtonElement).blur();
  if (solves.length > 0) toggleSolveDnf(solves.length - 1);
});

btnDeleteLastEl.addEventListener('click', (e) => {
  e.stopPropagation();
  (e.currentTarget as HTMLButtonElement).blur();
  if (solves.length > 0) deleteSolveAt(solves.length - 1);
});

// Review buttons
reviewRevealBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  (e.currentTarget as HTMLButtonElement).blur();
  revealReviewAnswer();
});

reviewNextBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  (e.currentTarget as HTMLButtonElement).blur();
  advanceReviewPattern();
});

// Keyboard events
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (isModalOpen()) {
    if (e.code === 'Escape') {
      closeSettingsModal();
    }
    return;
  }

  const targetEl = e.target as HTMLElement | null;
  if (
    targetEl &&
    (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA')
  ) {
    return;
  }

  if (e.repeat) return;

  if (settings.practiceMode === 'review') {
    if (e.code === 'KeyA' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      if (targetEl && targetEl.tagName === 'BUTTON') targetEl.blur();
      revealReviewAnswer();
      return;
    }
    if (
      e.code === 'Space' ||
      e.code === 'Enter' ||
      e.code === 'KeyN' ||
      e.key === 'n' ||
      e.key === 'N'
    ) {
      if (e.code === 'Enter' && targetEl && targetEl.tagName === 'A') {
        return;
      }
      e.preventDefault();
      if (targetEl && targetEl.tagName === 'BUTTON') targetEl.blur();
      advanceReviewPattern();
      return;
    }
    return;
  }

  if (e.code === 'Space') e.preventDefault();

  if (e.code === 'Escape') {
    if (timerState === 'HOLDING') {
      cancelHolding();
    } else if (timerState === 'RUNNING') {
      cancelTimer();
    }
    return;
  }

  if (timerState === 'RUNNING') {
    if (
      e.key === 'Shift' ||
      e.key === 'Control' ||
      e.key === 'Alt' ||
      e.key === 'Meta'
    ) {
      return;
    }
    justStopped = true;
    stopRun();
    return;
  }

  if (timerState === 'STOPPED' && solves.length > 0) {
    if (e.code === 'KeyD' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      toggleSolveDnf(solves.length - 1);
      return;
    }
    if (e.code === 'Backspace' || e.code === 'Delete') {
      e.preventDefault();
      deleteSolveAt(solves.length - 1);
      return;
    }
  }

  if (e.code === 'Space') {
    if (justStopped) return;
    if (targetEl && targetEl.tagName === 'BUTTON') targetEl.blur();
    if (timerState === 'IDLE' || timerState === 'STOPPED') {
      enterHolding();
    }
  }
});

document.addEventListener('keyup', (e) => {
  if (settings.practiceMode === 'review' || isModalOpen()) return;
  if (justStopped) {
    justStopped = false;
    return;
  }
  if (e.code === 'Space' && timerState === 'HOLDING') {
    startRun();
  }
});

// Pointer / Click support on Drill Stage
drillStageEl.addEventListener('pointerdown', (e) => {
  if (settings.practiceMode === 'review' || isModalOpen()) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const targetEl = e.target as HTMLElement;
  if (targetEl.closest('button, a, select, input, #answerBox')) return;
  pointerActive = true;
  if (timerState === 'RUNNING') {
    justStopped = true;
    stopRun();
  } else if (timerState === 'IDLE' || timerState === 'STOPPED') {
    enterHolding();
  }
});

drillStageEl.addEventListener('click', (e) => {
  if (settings.practiceMode !== 'review' || isModalOpen()) return;
  const targetEl = e.target as HTMLElement;
  if (targetEl.closest('button, a, select, input, #answerBox')) return;
  const sel = window.getSelection?.();
  if (sel && sel.toString().length > 0) return;
  advanceReviewPattern();
});

window.addEventListener('pointerup', () => {
  if (!pointerActive || settings.practiceMode === 'review') return;
  pointerActive = false;
  if (justStopped) {
    justStopped = false;
    return;
  }
  if (timerState === 'HOLDING') {
    startRun();
  }
});

window.addEventListener('pointercancel', () => {
  if (!pointerActive) return;
  pointerActive = false;
  if (timerState === 'HOLDING') {
    cancelHolding();
  }
});

window.addEventListener('blur', () => {
  justStopped = false;
  pointerActive = false;
  if (timerState === 'HOLDING') {
    cancelHolding();
  }
});

// Header Controls
function setPracticeMode(nextMode: PracticeMode): void {
  if (settings.practiceMode === nextMode) return;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  settings.practiceMode = nextMode;
  persistSettings();
  holdingFromState = 'IDLE';
  timerState = 'IDLE';
  if (nextMode === 'review') {
    currentPattern = pickNextPattern(currentPattern);
    reviewAnswerShown = false;
  } else {
    reviewAnswerShown = false;
  }
  renderPracticeModeToggle();
  renderStageControls();
}

practiceModeToggleEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-practice-mode]');
  if (!btn) return;
  btn.blur();
  const nextMode: PracticeMode = btn.dataset.practiceMode === 'review' ? 'review' : 'timed';
  setPracticeMode(nextMode);
});

uBackToggleEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  settings.showUBackStrips = !settings.showUBackStrips;
  renderUBackToggle();
  persistSettings();
  renderCubeDisplay();
});

// Chart Tabs & Legend
chartViewTabsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-chart-view]');
  if (!btn) return;
  btn.blur();
  const view = btn.dataset.chartView as ChartView | undefined;
  if (!view) return;
  settings.chartView = view;
  persistSettings();
  renderChart();
});

breakdownAxisTabsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(
    'button[data-breakdown-axis]'
  );
  if (!btn) return;
  btn.blur();
  const axis = btn.dataset.breakdownAxis as BreakdownAxis | undefined;
  if (!axis) return;
  settings.breakdownAxis = axis;
  persistSettings();
  renderChart();
});

chartLegendEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-series-key]');
  if (!btn) return;
  btn.blur();
  const key = btn.dataset.seriesKey;
  if (!key) return;
  const allKeys = [...chartLegendEl.querySelectorAll<HTMLButtonElement>('button[data-series-key]')].map(
    (b) => b.dataset.seriesKey as string
  );
  if (hiddenChartSeries.has(key)) {
    hiddenChartSeries.delete(key);
  } else {
    const remaining = allKeys.filter((k) => !hiddenChartSeries.has(k) && k !== key);
    if (remaining.length === 0) return;
    hiddenChartSeries.add(key);
  }
  persistSettings();
  renderChart();
});

// Two-stage History Reset
function resetClearBtnState(): void {
  if (clearConfirmTimer !== null) {
    window.clearTimeout(clearConfirmTimer);
    clearConfirmTimer = null;
  }
  clearHistoryBtnEl.dataset.confirming = 'false';
  clearHistoryBtnEl.textContent = 'リセット';
  clearHistoryBtnEl.classList.remove(
    'bg-[var(--error)]',
    'text-white',
    'border-[var(--error)]',
    'hover:opacity-90'
  );
  clearHistoryBtnEl.classList.add(
    'text-[var(--error)]',
    'border-[var(--border)]',
    'hover:bg-[var(--secondary)]'
  );
}

clearHistoryBtnEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  if (solves.length === 0) return;

  if (clearHistoryBtnEl.dataset.confirming !== 'true') {
    clearHistoryBtnEl.dataset.confirming = 'true';
    clearHistoryBtnEl.textContent = '本当に削除?';
    clearHistoryBtnEl.classList.remove(
      'text-[var(--error)]',
      'border-[var(--border)]',
      'hover:bg-[var(--secondary)]'
    );
    clearHistoryBtnEl.classList.add(
      'bg-[var(--error)]',
      'text-white',
      'border-[var(--error)]',
      'hover:opacity-90'
    );
    clearConfirmTimer = window.setTimeout(resetClearBtnState, 3000);
    return;
  }

  resetClearBtnState();
  solves = [];
  expandedSolveIndex = null;
  saveSolves(solves);
  if (settings.practiceMode === 'timed') {
    cancelTimer();
  }
  renderStatsAndHistory();
});

// Unified Settings Modal (aligned to mock)
function renderThemeCards(): void {
  themeCardsGridEl.innerHTML = THEME_OPTIONS.map((t) => {
    const active = t.id === settings.uiTheme;
    return `
      <button type="button" data-theme-id="${t.id}" aria-pressed="${active}" class="p-3 rounded-xl border text-left space-y-2 cursor-pointer transition ${
        active
          ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/35 bg-[var(--secondary)]/60'
          : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]'
      }">
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="w-4 h-4 rounded-full inline-block border border-black/15" style="background:${t.c1};"></span>
            <span class="w-4 h-4 rounded-full inline-block border border-black/15" style="background:${t.c2};"></span>
          </div>
          ${active ? '<span class="text-xs font-bold text-[var(--primary)] whitespace-nowrap">✓ 選択中</span>' : ''}
        </div>
        <div class="text-xs font-semibold">${escapeHtml(t.label)}</div>
      </button>
    `;
  }).join('');
}

themeCardsGridEl.addEventListener('click', (e) => {
  const cardBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-theme-id]');
  if (!cardBtn) return;
  cardBtn.blur();
  const nextTheme = cardBtn.dataset.themeId as UiTheme | undefined;
  if (!nextTheme) return;
  settings.uiTheme = nextTheme;
  applyUiTheme(nextTheme);
  persistSettings();
  renderThemeCards();
});

function updateAlgRowStatus(caseId: BaseCaseId, algValue: string, statusEl: HTMLElement): void {
  const check = verifyCustomAlgForCase(caseId, algValue);
  if (check.valid && check.detectedBaseEdge) {
    statusEl.className = 'text-xs font-medium text-[var(--success)]';
    statusEl.textContent = `✓ OK (${check.detectedBaseEdge})`;
  } else {
    statusEl.className = 'text-xs font-medium text-[var(--warning)]';
    statusEl.textContent = `⚠ ${check.reason || 'ケース条件を確認してください'}`;
  }
}

function renderAlgEditorRows(): void {
  algEditorErrorEl.classList.add('hidden');
  algEditorErrorEl.textContent = '';
  algEditorListEl.innerHTML = '';

  for (const c of BASE_CASES) {
    const row = document.createElement('div');
    row.className =
      'bg-[var(--background)] border border-[var(--border)] rounded-lg p-2 space-y-1';
    row.innerHTML = `
      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="font-bold">${escapeHtml(c.label)}</span>
        <span data-status-for="${c.id}" class="text-xs"></span>
      </div>
      <div class="flex items-center gap-1.5">
        <input type="text" data-alg-input="${c.id}" value="${escapeHtml(algs[c.id])}" spellcheck="false" class="flex-1 font-mono text-xs bg-[var(--card)] border border-[var(--border)] rounded-md px-2 py-1 focus:outline-none focus:border-[var(--primary)]" />
        <button type="button" data-alg-reset="${c.id}" class="shrink-0 text-xs px-2 py-1 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer">
          初期値
        </button>
      </div>
    `;

    const inputEl = row.querySelector<HTMLInputElement>(`input[data-alg-input="${c.id}"]`)!;
    const statusEl = row.querySelector<HTMLElement>(`[data-status-for="${c.id}"]`)!;
    const resetBtn = row.querySelector<HTMLButtonElement>(
      `button[data-alg-reset="${c.id}"]`
    )!;

    updateAlgRowStatus(c.id, inputEl.value, statusEl);

    inputEl.addEventListener('input', () => {
      algEditorErrorEl.classList.add('hidden');
      algEditorErrorEl.textContent = '';
      updateAlgRowStatus(c.id, inputEl.value, statusEl);
    });

    resetBtn.addEventListener('click', () => {
      resetBtn.blur();
      algEditorErrorEl.classList.add('hidden');
      algEditorErrorEl.textContent = '';
      inputEl.value = c.defaultAlg;
      updateAlgRowStatus(c.id, inputEl.value, statusEl);
    });

    algEditorListEl.appendChild(row);
  }
}

function switchSettingsTab(tab: SettingsTab): void {
  activeSettingsTab = tab;
  settingsTabsEl.querySelectorAll<HTMLButtonElement>('button[data-settings-tab]').forEach((btn) => {
    const active = btn.dataset.settingsTab === tab;
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.classList.toggle('bg-[var(--primary)]', active);
    btn.classList.toggle('text-[var(--primary-foreground)]', active);
    btn.classList.toggle('text-[var(--muted-foreground)]', !active);
  });

  settingsPaneThemeEl.classList.toggle('hidden', tab !== 'theme');
  settingsPaneAlgsEl.classList.toggle('hidden', tab !== 'algs');
  settingsPaneColorsEl.classList.toggle('hidden', tab !== 'colors');

  settingsFooterEl.classList.toggle('hidden', tab === 'theme');
  settingsFooterAlgsEl.classList.toggle('hidden', tab !== 'algs');
  settingsFooterColorsEl.classList.toggle('hidden', tab !== 'colors');

  if (tab === 'colors') {
    renderColorInputs();
    renderCubeDisplay();
  }
}

function openSettingsModal(tab: SettingsTab = activeSettingsTab): void {
  if (timerState === 'RUNNING' || timerState === 'HOLDING') return;
  renderThemeCards();
  renderAlgEditorRows();
  renderColorInputs();
  settingsModalEl.classList.remove('hidden');
  switchSettingsTab(tab);
  const activeTabBtn = settingsTabsEl.querySelector<HTMLButtonElement>(
    `button[data-settings-tab="${tab}"]`
  );
  activeTabBtn?.focus();
}

function closeSettingsModal(): void {
  const activeEl = document.activeElement as HTMLElement | null;
  if (activeEl && settingsModalEl.contains(activeEl)) {
    activeEl.blur();
  }
  settingsModalEl.classList.add('hidden');
}

settingsModalToggleEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  openSettingsModal();
});

closeSettingsBtnEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  closeSettingsModal();
});

settingsModalEl.addEventListener('click', (e) => {
  if (e.target === settingsModalEl) {
    closeSettingsModal();
  }
});

settingsTabsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-settings-tab]');
  if (!btn) return;
  btn.blur();
  const tab = btn.dataset.settingsTab as SettingsTab | undefined;
  if (!tab) return;
  switchSettingsTab(tab);
});

resetAllAlgsBtnEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  algEditorErrorEl.classList.add('hidden');
  algEditorErrorEl.textContent = '';
  for (const c of BASE_CASES) {
    const inputEl = algEditorListEl.querySelector<HTMLInputElement>(
      `input[data-alg-input="${c.id}"]`
    );
    const statusEl = algEditorListEl.querySelector<HTMLElement>(
      `[data-status-for="${c.id}"]`
    );
    if (inputEl && statusEl) {
      inputEl.value = DEFAULT_ALGS[c.id];
      updateAlgRowStatus(c.id, inputEl.value, statusEl);
    }
  }
});

saveAlgsBtnEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  const nextAlgs: CustomAlgsMap = { ...algs };
  for (const c of BASE_CASES) {
    const inputEl = algEditorListEl.querySelector<HTMLInputElement>(
      `input[data-alg-input="${c.id}"]`
    );
    if (!inputEl) continue;
    const raw = inputEl.value.trim();
    try {
      const tokens = parseAlgorithm(raw);
      if (tokens.length === 0) {
        algEditorErrorEl.textContent = `${c.label}: 手順が空です`;
        algEditorErrorEl.classList.remove('hidden');
        inputEl.focus();
        return;
      }
      const normalized = tokens.join(' ');
      const check = verifyCustomAlgForCase(c.id, normalized);
      if (!check.valid) {
        algEditorErrorEl.textContent = `${c.label}: ${
          check.reason || 'ケース条件と一致しません'
        }`;
        algEditorErrorEl.classList.remove('hidden');
        inputEl.focus();
        return;
      }
      nextAlgs[c.id] = normalized;
    } catch (err) {
      algEditorErrorEl.textContent = `${c.label}: ${
        err instanceof Error ? err.message : '手順の記法が不正です'
      }`;
      algEditorErrorEl.classList.remove('hidden');
      inputEl.focus();
      return;
    }
  }

  algEditorErrorEl.classList.add('hidden');
  algEditorErrorEl.textContent = '';
  algs = nextAlgs;
  saveAlgs(algs);
  closeSettingsModal();
  renderAnswerBox();
});

// Color Palette Customizer (inside Settings Modal)
function syncPickerToActive(): void {
  const hex = palette[activeColorKey];
  const meta = COLOR_META.find((m) => m.key === activeColorKey);
  const [h, s, l] = hexToHsl(hex);
  hslHEl.value = String(h);
  hslSEl.value = String(s);
  hslLEl.value = String(l);
  hslHValEl.textContent = `${h}°`;
  hslSValEl.textContent = `${s}%`;
  hslLValEl.textContent = `${l}%`;
  activeSwatchEl.style.backgroundColor = hex;
  activeLabelEl.textContent = meta ? meta.label : activeColorKey;
  activeHexBadgeEl.textContent = hex;

  colorInputsGridEl.querySelectorAll<HTMLElement>('[data-card-key]').forEach((el) => {
    const isActive = el.dataset.cardKey === activeColorKey;
    el.classList.toggle('border-[var(--primary)]', isActive);
    el.classList.toggle('ring-1', isActive);
    el.classList.toggle('ring-[var(--primary)]', isActive);
  });
}

function applyActiveColor(newHex: string): void {
  const norm = newHex.toLowerCase();
  palette[activeColorKey] = norm;
  const swatch = colorInputsGridEl.querySelector<HTMLElement>(
    `[data-swatch-key="${activeColorKey}"]`
  );
  const input = colorInputsGridEl.querySelector<HTMLInputElement>(
    `input[data-key="${activeColorKey}"]`
  );
  if (swatch) swatch.style.backgroundColor = norm;
  if (input && document.activeElement !== input) input.value = norm;
  syncPickerToActive();
  saveColors(palette);
  renderCubeDisplay();
  renderAnswerBox();
  renderStatsAndHistory();
}

function onHslInput(): void {
  const h = parseInt(hslHEl.value, 10);
  const s = parseInt(hslSEl.value, 10);
  const l = parseInt(hslLEl.value, 10);
  hslHValEl.textContent = `${h}°`;
  hslSValEl.textContent = `${s}%`;
  hslLValEl.textContent = `${l}%`;
  applyActiveColor(hslToHex(h, s, l));
}

hslHEl.addEventListener('input', onHslInput);
hslSEl.addEventListener('input', onHslInput);
hslLEl.addEventListener('input', onHslInput);

function renderPresetSwatches(): void {
  presetSwatchesEl.innerHTML = '';
  for (const hex of PRESET_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'w-[18px] h-[18px] rounded border border-[var(--border)] cursor-pointer hover:scale-110 transition-transform';
    btn.style.backgroundColor = hex;
    btn.title = hex;
    btn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      applyActiveColor(hex);
    });
    presetSwatchesEl.appendChild(btn);
  }
}

function renderColorInputs(): void {
  colorInputsGridEl.innerHTML = '';
  for (const m of COLOR_META) {
    const val = palette[m.key];
    const card = document.createElement('div');
    card.dataset.cardKey = m.key;
    card.className =
      'bg-[var(--background)] border border-[var(--border)] rounded-lg p-1.5 flex flex-col gap-1 cursor-pointer transition';
    card.innerHTML = `
      <span class="text-[11px] font-medium text-[var(--muted-foreground)] leading-tight">${escapeHtml(m.label)}</span>
      <div class="flex items-center gap-1.5">
        <span data-swatch-key="${m.key}" class="w-4 h-4 rounded border border-[var(--border)] shrink-0" style="background-color: ${val};"></span>
        <input type="text" data-key="${m.key}" value="${val}" maxlength="7" spellcheck="false" class="w-full min-w-0 font-mono text-xs bg-[var(--card)] border border-[var(--border)] rounded px-1.5 py-0.5 focus:outline-none focus:border-[var(--primary)]" />
      </div>
    `;
    const hexInput = card.querySelector<HTMLInputElement>('input[type="text"]')!;

    card.addEventListener('click', () => {
      activeColorKey = m.key;
      syncPickerToActive();
    });
    hexInput.addEventListener('focus', () => {
      activeColorKey = m.key;
      syncPickerToActive();
    });
    hexInput.addEventListener('input', () => {
      let v = hexInput.value.trim();
      if (v && !v.startsWith('#')) v = `#${v}`;
      if (/^#[0-9a-fA-F]{6}$/.test(v)) {
        activeColorKey = m.key;
        applyActiveColor(v);
      }
    });
    hexInput.addEventListener('blur', () => {
      hexInput.value = palette[m.key];
    });

    colorInputsGridEl.appendChild(card);
  }
  syncPickerToActive();
}

resetColorsBtnEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  palette = { ...DEFAULT_COLORS };
  saveColors(palette);
  renderColorInputs();
  renderCubeDisplay();
  renderAnswerBox();
  renderStatsAndHistory();
});

// ResizeObserver for crisp chart sizing
let lastChartSvgW = 0;
let lastChartSvgH = 0;
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    const w = Math.round(trendChartEl.clientWidth);
    const h = Math.round(trendChartEl.clientHeight);
    if (
      w > 0 &&
      h > 0 &&
      (Math.abs(w - lastChartSvgW) >= 4 || Math.abs(h - lastChartSvgH) >= 4)
    ) {
      lastChartSvgW = w;
      lastChartSvgH = h;
      renderChart();
    }
  }).observe(trendChartEl);
}

// Init
applyUiTheme(settings.uiTheme);
renderPracticeModeToggle();
renderUBackToggle();

if (settings.practiceMode === 'review') {
  currentPattern = pickNextPattern(null);
}

renderPresetSwatches();
renderColorInputs();
renderStageControls();
renderStatsAndHistory();
