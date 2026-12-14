import type { CrossColor, FrontColor } from '../shared/cube';

export type CornerOrientation = 'D' | 'R' | 'B';
export type EdgeEO = 'good' | 'bad';
export type BaseCaseId = 'D_good' | 'D_bad' | 'R_good' | 'R_bad' | 'B_good' | 'B_bad';
export type EdgePosition = 'UF' | 'UR' | 'UB' | 'UL';
export type CornerSource = 'native';
export type MaskMode = 'masked' | 'full';
export type PracticeMode = 'timed' | 'review';
export type ChartView = 'ao' | 'breakdown' | 'dist';
export type BreakdownAxis = 'case' | 'right' | 'case_edge';
export type SettingsTab = 'theme' | 'algs' | 'colors';

export interface F2lBrdCaseDef {
  id: BaseCaseId;
  label: string;
  shortLabel: string;
  orientation: CornerOrientation;
  eo: EdgeEO;
  defaultBaseEdge: EdgePosition;
  defaultAlg: string;
}

export interface DrillPattern {
  patternId: string;
  caseId: BaseCaseId;
  edgePos: EdgePosition;
  frontColor: FrontColor;
  crossColor: CrossColor;
  cornerSource: CornerSource;
}

export interface F2lBrdSolve {
  id: number;
  timeMs: number | null;
  penalty: 'OK' | 'DNF';
  caseId: BaseCaseId;
  edgePos: EdgePosition;
  frontColor: FrontColor;
  algUsed: string;
  createdAt: number;
}

export interface F2lBrdSettings {
  uiTheme: 'cstimer-blue' | 'cstimer-warm' | 'cstimer-dark';
  practiceMode: PracticeMode;
  showUBackStrips: boolean;
  chartView: ChartView;
  breakdownAxis: BreakdownAxis;
  hiddenChartSeries: string[];
}

export type CustomAlgsMap = Record<BaseCaseId, string>;
