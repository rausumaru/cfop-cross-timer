import '../shared/theme.css';

import {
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
import { applyUiTheme, isValidUiTheme } from '../shared/storage';
import {
  ALL_96_PATTERNS,
  BASE_CASES,
  BASE_CASE_MAP,
  DEFAULT_ALGS,
  FRONT_COLOR_LABELS,
  ORIENTATION_LABELS,
  buildPatternCubeState,
  createMaskedStickers,
  pickNextPattern,
  synthesizeSolutionAlg,
  verifyCustomAlgForCase,
} from './cases';
import { renderCube3dSvg } from './cube3d';
import {
  computeAoTrendSeries,
  computeBreakdown,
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
} from './types';

type TimerState = 'IDLE' | 'HOLDING' | 'RUNNING' | 'STOPPED';

const SAMPLE_PREVIEW_PATTERN: DrillPattern = ALL_96_PATTERNS[0]; // D_good, UF, Green

let settings: F2lBrdSettings = loadSettings();
let palette: ColorPalette = loadColors();
let algs: CustomAlgsMap = loadAlgs();
let solves: F2lBrdSolve[] = loadSolves();

let timerState: TimerState = 'IDLE';
let currentPattern: DrillPattern | null = null;
let reviewAnswerShown = false;
let solveStart = 0;
let rafId: number | null = null;
let justStopped = false;
let pointerActive = false;
let expandedSolveIndex: number | null = null;
let lastRenderedTimerText = '';
let activeColorKey: ColorKey = 'W';
let clearConfirmTimer: number | null = null;

const hiddenChartSeries = new Set<string>(settings.hiddenChartSeries);

// DOM Elements
const uiThemeSelectEl = document.getElementById('uiThemeSelect') as HTMLSelectElement;
const practiceModeSelectEl = document.getElementById('practiceModeSelect') as HTMLSelectElement;
const uBackToggleEl = document.getElementById('uBackToggle') as HTMLButtonElement;
const algEditorToggleEl = document.getElementById('algEditorToggle') as HTMLButtonElement;
const colorSettingsToggleEl = document.getElementById('colorSettingsToggle') as HTMLButtonElement;

const statsGridEl = document.getElementById('statsGrid') as HTMLDivElement;
const historyBodyEl = document.getElementById('historyBody') as HTMLTableSectionElement;
const clearHistoryBtnEl = document.getElementById('clearHistoryBtn') as HTMLButtonElement;

const drillStageEl = document.getElementById('drillStage') as HTMLElement;
const cube3dSvgEl = document.getElementById('cube3dSvg') as unknown as SVGSVGElement;
const stateLabelEl = document.getElementById('stateLabel') as HTMLSpanElement;
const patternContextBadgeEl = document.getElementById('patternContextBadge') as HTMLSpanElement;
const timedReadoutEl = document.getElementById('timedReadout') as HTMLDivElement;
const timerDisplayEl = document.getElementById('timerDisplay') as HTMLDivElement;
const quickActionsEl = document.getElementById('quickActions') as HTMLDivElement;
const btnDnfEl = document.getElementById('btnDnf') as HTMLButtonElement;
const btnDeleteLastEl = document.getElementById('btnDeleteLast') as HTMLButtonElement;
const reviewControlsEl = document.getElementById('reviewControls') as HTMLDivElement;
const reviewRevealBtnEl = document.getElementById('reviewRevealBtn') as HTMLButtonElement;
const reviewNextBtnEl = document.getElementById('reviewNextBtn') as HTMLButtonElement;
const answerBoxEl = document.getElementById('answerBox') as HTMLDivElement;
const drillHintEl = document.getElementById('drillHint') as HTMLParagraphElement;

const chartViewTabsEl = document.getElementById('chartViewTabs') as HTMLDivElement;
const breakdownAxisTabsEl = document.getElementById('breakdownAxisTabs') as HTMLDivElement;
const chartLegendEl = document.getElementById('chartLegend') as HTMLSpanElement;
const trendChartEl = document.getElementById('trendChart') as unknown as SVGSVGElement;

// Modals
const algEditorModalEl = document.getElementById('algEditorModal') as HTMLDivElement;
const algEditorListEl = document.getElementById('algEditorList') as HTMLDivElement;
const algEditorErrorEl = document.getElementById('algEditorError') as HTMLDivElement;
const closeAlgEditorBtnEl = document.getElementById('closeAlgEditorBtn') as HTMLButtonElement;
const cancelAlgsBtnEl = document.getElementById('cancelAlgsBtn') as HTMLButtonElement;
const resetAllAlgsBtnEl = document.getElementById('resetAllAlgsBtn') as HTMLButtonElement;
const saveAlgsBtnEl = document.getElementById('saveAlgsBtn') as HTMLButtonElement;

const colorPanelEl = document.getElementById('colorSettingsPanel') as HTMLDivElement;
const colorInputsGridEl = document.getElementById('colorInputsGrid') as HTMLDivElement;
const closeColorsBtnEl = document.getElementById('closeColorsBtn') as HTMLButtonElement;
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
  return (
    !algEditorModalEl.classList.contains('hidden') ||
    !colorPanelEl.classList.contains('hidden')
  );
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

function renderCubeDisplay(): void {
  const isReview = settings.practiceMode === 'review';
  const hidden = !isReview && (timerState === 'IDLE' || timerState === 'HOLDING');
  const showBrdReveal = isReview
    ? reviewAnswerShown && currentPattern !== null
    : timerState === 'STOPPED' && currentPattern !== null;

  if (hidden || !currentPattern) {
    cube3dSvgEl.innerHTML = renderCube3dSvg([], palette, {
      showUBackStrips: settings.showUBackStrips,
      showBrdReveal: false,
      hidden: true,
      hiddenPrompt: timerState === 'HOLDING' ? '離すと出題開始！' : 'Space で出題開始',
    });
  } else {
    const cube = buildPatternCubeState(currentPattern);
    const stickers = createMaskedStickers(cube, currentPattern, 'masked');
    cube3dSvgEl.innerHTML = renderCube3dSvg(stickers, palette, {
      showUBackStrips: settings.showUBackStrips,
      showBrdReveal,
      hidden: false,
    });
  }

  // Also refresh sample preview if color modal is open
  if (!colorPanelEl.classList.contains('hidden')) {
    const sampleCube = buildPatternCubeState(SAMPLE_PREVIEW_PATTERN);
    const sampleStickers = createMaskedStickers(sampleCube, SAMPLE_PREVIEW_PATTERN, 'masked');
    sampleCube3dSvgEl.innerHTML = renderCube3dSvg(sampleStickers, palette, {
      showUBackStrips: settings.showUBackStrips,
      showBrdReveal: true,
      hidden: false,
    });
  }
}

function renderAnswerBox(): void {
  const isReview = settings.practiceMode === 'review';
  const showAnswer =
    currentPattern !== null &&
    (isReview ? reviewAnswerShown : timerState === 'STOPPED');

  if (!showAnswer || !currentPattern) {
    const msg = isReview
      ? '局面を確認し、A / Space で答え合わせを表示します'
      : timerState === 'RUNNING'
        ? '手順を回し終えたら任意のキーで停止 → 答え合わせを表示'
        : '計測停止後に向き・正面色・エッジ位置・先頭AUF付き手順を表示します';
    answerBoxEl.innerHTML = `
      <div class="text-xs text-[var(--muted-foreground)] text-center py-4">
        ${escapeHtml(msg)}
      </div>
    `;
    return;
  }

  const baseCase = BASE_CASE_MAP[currentPattern.caseId];
  const cube = buildPatternCubeState(currentPattern);
  const dSticker = cube[3][8];
  const bSticker = cube[5][6];
  const rSticker = cube[1][8];
  const frontHex = palette[currentPattern.frontColor];
  const frontName = FRONT_COLOR_LABELS[currentPattern.frontColor];
  const { fullAlg, preAuf, bodyAlg } = synthesizeSolutionAlg(currentPattern, algs);

  const preAufHtml = preAuf
    ? `<span class="px-1.5 py-0.5 rounded bg-[var(--primary)]/15 text-[var(--primary)] font-bold">${escapeHtml(preAuf)}</span> `
    : '';

  answerBoxEl.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-1.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)]">
          ${escapeHtml(baseCase.label)}
        </span>
        <span class="text-[11px] px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] inline-flex items-center gap-1">
          <span class="w-2.5 h-2.5 rounded-sm border border-[var(--border)] inline-block" style="background-color: ${escapeHtml(frontHex)};"></span>
          正面: <strong>${escapeHtml(frontName)}</strong>
        </span>
        <span class="text-[11px] px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)]">
          エッジ: <strong class="font-mono">${escapeHtml(currentPattern.edgePos)}</strong>
        </span>
      </div>
      <span class="text-[10px] text-[var(--muted-foreground)]">
        ${escapeHtml(ORIENTATION_LABELS[baseCase.orientation])}
      </span>
    </div>

    <div class="flex items-center justify-between gap-2 bg-[var(--card)] border border-[var(--border)] rounded-lg px-2.5 py-1.5">
      <div class="font-mono text-sm sm:text-base font-semibold tracking-wide break-words select-all leading-snug">
        ${preAufHtml}<span>${escapeHtml(bodyAlg)}</span>
      </div>
      <button id="copyAnswerAlgBtn" type="button" class="shrink-0 text-[10px] px-2 py-0.5 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer">
        コピー
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted-foreground)]">
      <span>BRDコーナー色:</span>
      <span class="inline-flex items-center gap-1">
        R(表) <span class="w-3 h-3 rounded-sm border border-[var(--border)] inline-block" style="background-color:${escapeHtml(palette[rSticker])};"></span>
      </span>
      <span class="inline-flex items-center gap-1 font-medium text-[var(--foreground)]">
        B(奥帯) <span class="w-3 h-3 rounded-sm border border-[var(--border)] inline-block" style="background-color:${escapeHtml(palette[bSticker])};"></span>
      </span>
      <span class="inline-flex items-center gap-1 font-medium text-[var(--foreground)]">
        D(下帯) <span class="w-3 h-3 rounded-sm border border-[var(--border)] inline-block" style="background-color:${escapeHtml(palette[dSticker])};"></span>
      </span>
    </div>
  `;

  const copyBtn = document.getElementById('copyAnswerAlgBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLButtonElement).blur();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(fullAlg)
          .then(() => {
            copyBtn.textContent = 'OK!';
            window.setTimeout(() => {
              copyBtn.textContent = 'コピー';
            }, 1000);
          })
          .catch(() => {});
      }
    });
  }
}

function renderStageControls(): void {
  const isReview = settings.practiceMode === 'review';
  timedReadoutEl.classList.toggle('hidden', isReview);
  reviewControlsEl.classList.toggle('hidden', !isReview);

  timerDisplayEl.className =
    'font-mono tabular-nums text-4xl sm:text-5xl font-bold tracking-tight leading-none';

  if (isReview) {
    stateLabelEl.textContent = reviewAnswerShown ? '答え表示中' : '確認練習';
    patternContextBadgeEl.textContent = currentPattern
      ? `正面: ${FRONT_COLOR_LABELS[currentPattern.frontColor]} / エッジ: ${currentPattern.edgePos}`
      : '全96パターン';
    reviewRevealBtnEl.textContent = reviewAnswerShown
      ? '答えを隠す (A)'
      : '答えを表示 (A / Space)';
    drillHintEl.textContent = 'A / Space: 答え表示切替 ・ Enter / N: 次の局面（記録は残りません）';
    renderCubeDisplay();
    renderAnswerBox();
    return;
  }

  if (timerState === 'IDLE') {
    stateLabelEl.textContent = '待機中';
    patternContextBadgeEl.textContent = '全96パターン';
    setTimerTextIfChanged('0.00');
    quickActionsEl.classList.add('opacity-0', 'pointer-events-none');
    drillHintEl.textContent = 'Space を押して離すと出題・計測開始（画面タップも可）';
  } else if (timerState === 'HOLDING') {
    stateLabelEl.textContent = '準備OK';
    patternContextBadgeEl.textContent = '離すとスタート';
    timerDisplayEl.classList.add('text-[var(--success)]');
    lastRenderedTimerText = '';
    setTimerTextIfChanged('0.00');
    quickActionsEl.classList.add('opacity-0', 'pointer-events-none');
    drillHintEl.textContent = 'Space を離すと出題と計測を同時に開始します（Escでキャンセル）';
  } else if (timerState === 'RUNNING') {
    stateLabelEl.textContent = '計測中';
    patternContextBadgeEl.textContent = currentPattern
      ? `正面: ${FRONT_COLOR_LABELS[currentPattern.frontColor]}`
      : '計測中';
    quickActionsEl.classList.add('opacity-0', 'pointer-events-none');
    drillHintEl.textContent = '任意のキー（または画面タップ）で停止＆答え合わせ';
  } else {
    stateLabelEl.textContent = '計測完了';
    const latest = solves[solves.length - 1];
    patternContextBadgeEl.textContent = currentPattern
      ? `正面: ${FRONT_COLOR_LABELS[currentPattern.frontColor]} / ${currentPattern.edgePos}`
      : '計測完了';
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
    quickActionsEl.classList.remove('opacity-0', 'pointer-events-none');
    drillHintEl.textContent = 'Space で次の問題へ / D: DNF切替 / Backspace・Del: 削除';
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
    <div class="bg-[var(--background)]/70 border border-[var(--border)] rounded-lg py-1.5 px-1.5 ${borderAccent}"${titleHtml}>
      <div class="text-[10px] text-[var(--muted-foreground)] leading-tight truncate">${escapeHtml(label)}</div>
      <div class="font-mono tabular-nums text-base font-bold leading-tight mt-0.5 ${valColor}">${escapeHtml(value)}</div>
      <div class="font-mono tabular-nums text-[10px] text-[var(--muted-foreground)] leading-tight mt-0.5 truncate">${escapeHtml(sub)}</div>
    </div>
  `;
}

function renderStatsAndHistory(): void {
  const summary = computeF2lBrdSummary(solves);
  const ao5Str = summary.ao5.current === null ? '-' : formatTime(summary.ao5.current);
  const ao5BestStr = summary.ao5.best === null ? '-' : formatTime(summary.ao5.best);
  const ao12Str = summary.ao12.current === null ? '-' : formatTime(summary.ao12.current);
  const ao12BestStr = summary.ao12.best === null ? '-' : formatTime(summary.ao12.best);
  const ao50Str = summary.ao50.current === null ? '-' : formatTime(summary.ao50.current);
  const ao50BestStr = summary.ao50.best === null ? '-' : formatTime(summary.ao50.best);
  const rateStr = summary.successRate === null ? '-' : `${summary.successRate.toFixed(1)}%`;

  statsGridEl.innerHTML = [
    statCardHtml(
      'Ao5',
      ao5Str,
      `Best ${ao5BestStr}`,
      'border-t-2 border-t-[var(--chart-1)]',
      '',
      '直近5回のWCA平均 / 下段はセッションBest'
    ),
    statCardHtml(
      'Ao12',
      ao12Str,
      `Best ${ao12BestStr}`,
      'border-t-2 border-t-[var(--primary)]',
      'text-[var(--primary)]',
      '直近12回のWCA平均 / 下段はセッションBest'
    ),
    statCardHtml(
      'Ao50',
      ao50Str,
      `Best ${ao50BestStr}`,
      'border-t-2 border-t-[var(--chart-2)]',
      '',
      '直近50回のWCA平均 / 下段はセッションBest'
    ),
    statCardHtml(
      '総試行回数',
      `${summary.total}`,
      `DNF ${summary.dnf} / ${rateStr}`,
      'border-t-2 border-t-[var(--success)]',
      'text-[var(--success)]',
      '総試行回数 / 下段はDNF数と成功率'
    ),
  ].join('');

  if (solves.length === 0) {
    historyBodyEl.innerHTML =
      '<tr><td colspan="5" class="py-6 text-center text-[var(--muted-foreground)]">まだ記録がありません</td></tr>';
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
      const frontHex = palette[s.frontColor];
      const penClass = isDnf ? 'text-[var(--error)]' : '';

      rows.push(`
        <tr data-row-index="${i}" class="hover:bg-[var(--background)]/60 cursor-pointer ${isOpen ? 'bg-[var(--background)]/60' : ''}" title="クリックで詳細を表示">
          <td class="py-1 px-2 text-[var(--muted-foreground)] font-mono">${i + 1}</td>
          <td class="py-1 px-1.5 font-mono font-semibold tabular-nums ${penClass}">${escapeHtml(timeCell)}</td>
          <td class="py-1 px-1.5 font-mono tabular-nums text-[var(--muted-foreground)]">${escapeHtml(ao12Cell)}</td>
          <td class="py-1 px-1.5 whitespace-nowrap">
            <span class="inline-flex items-center gap-1">
              <span class="w-2 h-2 rounded-full border border-[var(--border)] shrink-0" style="background-color:${escapeHtml(frontHex)};"></span>
              <span>${escapeHtml(caseDef.shortLabel)}</span>
            </span>
          </td>
          <td class="py-1 px-1.5 text-right whitespace-nowrap space-x-0.5 text-[10px]">
            <button data-action="dnf" data-index="${i}" type="button" class="px-1.5 py-0.5 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer ${isDnf ? 'bg-[var(--secondary)] font-bold' : ''}" title="DNF切替">DNF</button>
            <button data-action="delete" data-index="${i}" type="button" class="px-1 py-0.5 rounded text-[var(--error)] hover:bg-[var(--secondary)] cursor-pointer" title="削除">×</button>
          </td>
        </tr>
      `);

      if (isOpen) {
        const frontName = FRONT_COLOR_LABELS[s.frontColor];
        rows.push(`
          <tr class="bg-[var(--background)]/90">
            <td colspan="5" class="px-2.5 py-1.5 text-[11px] space-y-1">
              <div class="flex flex-wrap items-center gap-1.5 text-[var(--muted-foreground)]">
                <span class="font-semibold text-[var(--foreground)]">${escapeHtml(caseDef.label)}</span>
                <span>・</span>
                <span class="inline-flex items-center gap-1">
                  正面:
                  <span class="w-2.5 h-2.5 rounded-sm border border-[var(--border)] inline-block" style="background-color:${escapeHtml(frontHex)};"></span>
                  <strong class="text-[var(--foreground)]">${escapeHtml(frontName)}</strong>
                </span>
                <span>・</span>
                <span>エッジ: <strong class="font-mono text-[var(--foreground)]">${escapeHtml(s.edgePos)}</strong></span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] text-[var(--foreground)] select-all break-all">${escapeHtml(s.algUsed)}</span>
                <button data-action="copy" data-index="${i}" type="button" class="shrink-0 text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer">コピー</button>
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
  return `<button type="button" data-series-key="${key}" aria-pressed="${!off}" class="${colorClass} px-1.5 py-0.5 rounded border text-[11px] leading-none cursor-pointer transition ${stateCls}" title="クリックで表示切替">${label}</button>`;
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
      legendBtnHtml('ao12', 'text-[var(--chart-2)]', '― Ao12') +
      legendBtnHtml('ao5', 'text-[var(--chart-1)]', '― Ao5') +
      legendBtnHtml('ao50', 'text-[var(--success)]', '― Ao50');
  } else if (activeView === 'breakdown') {
    chartLegendEl.innerHTML =
      '<span class="text-[var(--chart-1)]">■ 平均(OK)</span>' +
      '<span class="text-[var(--warning)]">■ 最遅</span>' +
      '<span class="text-[var(--muted-foreground)]">(試行 / DNF)</span>';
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
        { key: 'ao5', pts: ao5, color: 'var(--chart-1)', strokeWidth: 1.8 },
        { key: 'ao12', anchor: true, pts: ao12, color: 'var(--chart-2)', strokeWidth: 2.5 },
        { key: 'ao50', anchor: true, pts: ao50, color: 'var(--success)', strokeWidth: 2.5 },
      ],
      hiddenChartSeries,
      { robustScale: true, emptyText }
    );
  } else if (settings.chartView === 'breakdown') {
    const items = computeBreakdown(solves, settings.breakdownAxis, palette);
    drawHorizontalBarBreakdownSvg(trendChartEl, items, {
      emptyText: '記録が増えると内訳分析が表示されます',
    });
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

// Timer Actions
function enterHolding(): void {
  timerState = 'HOLDING';
  renderStageControls();
}

function startRun(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  currentPattern = pickNextPattern(currentPattern);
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

function cancelTimer(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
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

function toggleReviewAnswer(): void {
  if (!currentPattern) {
    currentPattern = pickNextPattern(null);
  }
  reviewAnswerShown = !reviewAnswerShown;
  renderStageControls();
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
  (e.currentTarget as HTMLButtonElement).blur();
  if (solves.length > 0) toggleSolveDnf(solves.length - 1);
});

btnDeleteLastEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  if (solves.length > 0) deleteSolveAt(solves.length - 1);
});

// Review buttons
reviewRevealBtnEl.addEventListener('click', (e) => {
  e.stopPropagation();
  (e.currentTarget as HTMLButtonElement).blur();
  toggleReviewAnswer();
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
      algEditorModalEl.classList.add('hidden');
      colorPanelEl.classList.add('hidden');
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
  if (targetEl && targetEl.tagName === 'SELECT') {
    if (e.code === 'Enter' || e.code === 'Escape') {
      targetEl.blur();
      return;
    }
    const isSelectNavKey =
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Home' ||
      e.code === 'End' ||
      e.code === 'PageUp' ||
      e.code === 'PageDown' ||
      e.code === 'Tab';
    if (isSelectNavKey && timerState !== 'RUNNING') {
      return;
    }
    targetEl.blur();
  }

  if (e.repeat) return;

  if (settings.practiceMode === 'review') {
    if (e.code === 'Space' || e.code === 'KeyA' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      if (targetEl && targetEl.tagName === 'BUTTON') targetEl.blur();
      toggleReviewAnswer();
      return;
    }
    if (e.code === 'Enter' || e.code === 'KeyN' || e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      if (targetEl && targetEl.tagName === 'BUTTON') targetEl.blur();
      advanceReviewPattern();
      return;
    }
    return;
  }

  if (e.code === 'Space') e.preventDefault();

  if (e.code === 'Escape') {
    if (timerState === 'HOLDING' || timerState === 'RUNNING') {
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

// Pointer / Touch support on Drill Stage
drillStageEl.addEventListener('pointerdown', (e) => {
  if (settings.practiceMode === 'review' || isModalOpen()) return;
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
    cancelTimer();
  }
});

window.addEventListener('blur', () => {
  justStopped = false;
  pointerActive = false;
});

// Header Controls
function blurControlCleanly(el: HTMLElement): void {
  el.blur();
  window.setTimeout(() => el.blur(), 0);
}

uiThemeSelectEl.addEventListener('change', (e) => {
  blurControlCleanly(e.target as HTMLSelectElement);
  if (isValidUiTheme(uiThemeSelectEl.value)) {
    settings.uiTheme = uiThemeSelectEl.value;
    applyUiTheme(settings.uiTheme);
    persistSettings();
  }
});

practiceModeSelectEl.addEventListener('change', (e) => {
  blurControlCleanly(e.target as HTMLSelectElement);
  const nextMode: PracticeMode =
    practiceModeSelectEl.value === 'review' ? 'review' : 'timed';
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  settings.practiceMode = nextMode;
  persistSettings();
  if (nextMode === 'review') {
    timerState = 'IDLE';
    currentPattern = pickNextPattern(currentPattern);
    reviewAnswerShown = false;
  } else {
    timerState = 'IDLE';
  }
  renderStageControls();
});

uBackToggleEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  settings.showUBackStrips = !settings.showUBackStrips;
  uBackToggleEl.textContent = settings.showUBackStrips ? 'U奥帯: ON' : 'U奥帯: OFF';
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

// Algorithm Editor Modal
function updateAlgRowStatus(caseId: BaseCaseId, algValue: string, statusEl: HTMLElement): void {
  const check = verifyCustomAlgForCase(caseId, algValue);
  if (check.valid && check.detectedBaseEdge) {
    statusEl.className = 'text-[11px] font-medium text-[var(--success)]';
    statusEl.textContent = `✓ 検証OK (基準位置: ${check.detectedBaseEdge})`;
  } else {
    statusEl.className = 'text-[11px] font-medium text-[var(--warning)]';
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
      'bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5 space-y-1.5';
    row.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-xs">
          <span class="font-bold">${escapeHtml(c.label)}</span>
          <span class="text-[10px] text-[var(--muted-foreground)]">初期基準: ${escapeHtml(c.defaultBaseEdge)}</span>
        </div>
        <span data-status-for="${c.id}" class="text-[11px]"></span>
      </div>
      <div class="flex items-center gap-2">
        <input type="text" data-alg-input="${c.id}" value="${escapeHtml(algs[c.id])}" spellcheck="false" class="flex-1 font-mono text-xs bg-[var(--card)] border border-[var(--border)] rounded-md px-2 py-1.5 focus:outline-none focus:border-[var(--primary)]" />
        <button type="button" data-alg-reset="${c.id}" class="shrink-0 text-[11px] px-2 py-1 rounded border border-[var(--border)] hover:bg-[var(--secondary)] cursor-pointer">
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
      updateAlgRowStatus(c.id, inputEl.value, statusEl);
    });

    resetBtn.addEventListener('click', () => {
      resetBtn.blur();
      inputEl.value = c.defaultAlg;
      updateAlgRowStatus(c.id, inputEl.value, statusEl);
    });

    algEditorListEl.appendChild(row);
  }
}

algEditorToggleEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  if (timerState === 'RUNNING' || timerState === 'HOLDING') return;
  renderAlgEditorRows();
  algEditorModalEl.classList.remove('hidden');
});

closeAlgEditorBtnEl.addEventListener('click', () => {
  algEditorModalEl.classList.add('hidden');
});

cancelAlgsBtnEl.addEventListener('click', () => {
  algEditorModalEl.classList.add('hidden');
});

algEditorModalEl.addEventListener('click', (e) => {
  if (e.target === algEditorModalEl) {
    algEditorModalEl.classList.add('hidden');
  }
});

resetAllAlgsBtnEl.addEventListener('click', () => {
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

saveAlgsBtnEl.addEventListener('click', () => {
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
      nextAlgs[c.id] = tokens.join(' ');
    } catch (err) {
      algEditorErrorEl.textContent = `${c.label}: ${
        err instanceof Error ? err.message : '手順の記法が不正です'
      }`;
      algEditorErrorEl.classList.remove('hidden');
      inputEl.focus();
      return;
    }
  }

  algs = nextAlgs;
  saveAlgs(algs);
  algEditorModalEl.classList.add('hidden');
  renderAnswerBox();
});

// Color Palette Customizer Modal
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
      'w-5 h-5 rounded border border-[var(--border)] cursor-pointer hover:scale-110 transition-transform';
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
      'bg-[var(--background)] border border-[var(--border)] rounded-lg p-2 flex flex-col gap-1.5 cursor-pointer transition';
    card.innerHTML = `
      <span class="text-[11px] font-medium text-[var(--muted-foreground)]">${escapeHtml(m.label)}</span>
      <div class="flex items-center gap-1.5">
        <span data-swatch-key="${m.key}" class="w-5 h-5 rounded border border-[var(--border)] shrink-0" style="background-color: ${val};"></span>
        <input type="text" data-key="${m.key}" value="${val}" maxlength="7" spellcheck="false" class="w-full min-w-0 font-mono text-xs bg-[var(--card)] border border-[var(--border)] rounded px-1.5 py-1 focus:outline-none focus:border-[var(--primary)]" />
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

colorSettingsToggleEl.addEventListener('click', (e) => {
  (e.currentTarget as HTMLButtonElement).blur();
  if (timerState === 'RUNNING' || timerState === 'HOLDING') return;
  colorPanelEl.classList.toggle('hidden');
  if (!colorPanelEl.classList.contains('hidden')) {
    renderColorInputs();
    renderCubeDisplay();
  }
});

closeColorsBtnEl.addEventListener('click', () => {
  colorPanelEl.classList.add('hidden');
});

colorPanelEl.addEventListener('click', (e) => {
  if (e.target === colorPanelEl) {
    colorPanelEl.classList.add('hidden');
  }
});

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
uiThemeSelectEl.value = settings.uiTheme;
practiceModeSelectEl.value = settings.practiceMode;
uBackToggleEl.textContent = settings.showUBackStrips ? 'U奥帯: ON' : 'U奥帯: OFF';

if (settings.practiceMode === 'review') {
  currentPattern = pickNextPattern(null);
}

renderPresetSwatches();
renderColorInputs();
renderStageControls();
renderStatsAndHistory();
