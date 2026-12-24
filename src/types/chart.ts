import type { ReactElement } from 'react';
import type { RangeSelection } from '@/lib/chart-range-selection';

export interface AreaConfig {
    key: string;
    name: string;
    color: string;
    secondaryColor?: string;
    valueFormat?: ValueFormat;
    valueDecimals?: number;
    showValueLabels?: boolean;
    labelOffsetY?: number;
    labelLeader?: boolean;
    stackId?: string;
    /** Line only: draws the running sum of the bars of this stackId that the legend leaves on, replacing the row values of its key. */
    cumulativeOf?: string;
    /** Cumulative line only: subtracts the running sum of this row key (a weekly flow) from the accumulated bars; the line stops (null) from the first row where the key is not a number. */
    cumulativeMinusKey?: string;
    /** Cumulative line only: leaves the bars with this legend key out of its sum (a bar that already carries the opposite of cumulativeMinusKey). */
    cumulativeExcludeLegendKey?: string;
    maxBarSize?: number;
    type?: 'monotone' | 'step' | 'line' | 'bar';
    yAxisId?: 'left' | 'right';
    legendKey?: string;
    hideInLegend?: boolean;
    preliminaryKey?: string;
    preliminaryLabel?: string;
    preliminaryColor?: string;
    preliminaryBorderColor?: string;
    preliminaryFillPattern?: 'diagonal-stripes';
    /** Pulses the preliminary series so it reads as an open, still-moving figure. */
    preliminaryBlink?: boolean;
    proposalKey?: string;
    proposalLabel?: string;
    proposalFillPattern?: 'diagonal-stripes';
    dash?: number[];
    borderColor?: string;
    borderWidth?: number;
    fill?: boolean;
    fillPattern?: 'diagonal-stripes';
    strokeWidth?: number;
    legendFilled?: boolean;
    connectNulls?: boolean;
    /** When false, the series renders as a pure line without vertex markers. Default: true. */
    showDots?: boolean;
    comparisonMode?: 'mandate-month';
    transparentTooltip?: boolean;
    hideInTooltip?: boolean;
    tooltipFallbackKey?: string;
    tooltipBackgroundColor?: string;
    /** Text color in the tooltip when it differs from the chart color (e.g. a tooltip-only series drawn transparent). */
    tooltipColor?: string;
    /** Groups the series at the end of the tooltip in a dotted box titled with this text, outside the stack total. */
    tooltipSection?: string;
    /** Bar drawn as a top-and-sides outline (no bottom edge), continuing the stacked bar below. */
    openBottom?: boolean;
    revealStrokeAfterPercent?: number;
}

export interface MethodologyItem {
    title: string;
    description: string;
}

export interface YAxisConfig {
    label?: string;
    color?: string;
    format?: 'billions' | 'currency' | 'index' | 'millions' | 'percent';
    domain?: [number, number] | 'auto';
    includeZero?: boolean;
}

export type ValueFormat = 'billions' | 'currency' | 'index' | 'millions' | 'percent';

export type ChartValue = string | number | boolean | null | undefined;

export type ChartDataRow = {
    fecha?: string;
    iso_fecha?: string;
    mes?: string;
    year?: number;
    pctPbi?: number | null;
    pctPbiMm12?: number | null;
    preliminary?: boolean;
    [key: string]: ChartValue;
};

export type ChartMobileRangeSelection = {
    selection: RangeSelection;
    maxIndex: number;
    onSelectionChange: (selection: RangeSelection) => void;
    onCommit: (range: [number, number]) => void;
    onCancel: () => void;
};

export type ChartAxisDomainValue = number | string;

export type ChartAxisDomain = [ChartAxisDomainValue, ChartAxisDomainValue] | 'auto-pad' | 'auto';

export type ChartReferenceLine = {
    value: number;
    label?: string;
    color?: string;
    dash?: number[];
    foreground?: boolean;
    outlineColor?: string;
};

export type ChartModeConfig = {
    id: string;
    label: string;
    chartTitle: string;
    data: ChartDataRow[];
    yAxisLabel: string;
    valueFormat?: ValueFormat;
    yAxisDecimals?: number;
    leftYAxisDomain?: ChartAxisDomain;
    areas?: AreaConfig[];
    showTooltipTotal?: boolean;
    methodology?: MethodologyItem[];
};

export type ChartViewConfig = {
    id: string;
    label: string;
    chartTitle: string;
    /** When omitted, the parent chart data is reused. */
    data?: ChartDataRow[];
    areas: AreaConfig[];
    methodology: MethodologyItem[];
    valueFormat?: ValueFormat;
    yAxisDecimals?: number;
    yAxisLabel?: string;
    secondaryYAxis?: YAxisConfig;
    leftYAxisDomain?: ChartAxisDomain;
    showTooltipTotal?: boolean;
    referenceLines?: ChartReferenceLine[];
    modes?: ChartModeConfig[];
    modeSelector?: 'buttons' | 'select';
    rebaseable?: boolean;
    defaultBaseDate?: string;
};

export type TooltipPayload = {
    payload?: ChartDataRow;
    value?: ChartValue;
    name?: string;
    dataKey?: string | number;
};

export type TooltipProps = {
    active?: boolean;
    label?: string | number;
    payload?: readonly TooltipPayload[];
};

export type ChartClickState = {
    activePayload?: readonly TooltipPayload[];
    activeTooltipIndex?: number | string | null;
    activeCoordinate?: { x?: number; y?: number };
};

export type ChartCrosshairState = {
    x: number;
    y: number;
    locked: boolean;
    activePayload?: readonly TooltipPayload[];
    label?: string;
    tooltipPosition?: { x?: number; y?: number };
    /** Height of the chart that measured `y`, so an export at another size can re-place it. */
    chartHeight?: number;
};

export type ChartSeriesClickEvent = {
    ctrlKey?: boolean;
    stopPropagation?: () => void;
};

export type ChartBarShapeProps = {
    payload?: ChartDataRow;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    fill?: string;
};

export interface IndicatorCompositeViewProps {
    title: string;
    subtitle?: string;
    chartTitle: string;
    data: ChartDataRow[];
    areas: AreaConfig[];
    methodology: MethodologyItem[];
    valueFormat?: ValueFormat;
    yAxisDecimals?: number;
    yAxisLabel?: string;
    secondaryYAxis?: YAxisConfig;
    leftYAxisDomain?: ChartAxisDomain;
    showTooltipTotal?: boolean;
    indicatorId?: string;
    views?: ChartViewConfig[];
    initialViewId?: string;
    initialModeId?: string;
}

export type ChartTooltipProps = {
    chartData: ChartDataRow[];
    areaConfigs: AreaConfig[];
    valueFormat: ValueFormat;
    tooltipProps: TooltipProps;
    compact?: boolean;
    showTotal?: boolean;
    isCapturing?: boolean;
};

export type ChartBarProps = {
    areaConfig: AreaConfig;
    isDimmed: boolean;
    selectedMonth: string | null;
    onSelectMonth: (month: string | null) => void;
    selectByMonth?: boolean;
    isCapturing?: boolean;
    animate?: boolean;
    onCtrlClick: () => void;
};

export type ChartAreaProps = {
    areaConfig: AreaConfig;
    isDimmed: boolean;
    isCapturing?: boolean;
    animate?: boolean;
    onCtrlClick: () => void;
};

export type ChartLineProps = {
    areaConfig: AreaConfig;
    isDimmed: boolean;
    data?: ChartDataRow[];
    chartData?: ChartDataRow[];
    allSeriesKeys?: string[];
    isCapturing?: boolean;
    animate?: boolean;
    isMobile?: boolean;
    onCtrlClick: () => void;
};

export type CustomLegendProps = {
    areas: AreaConfig[];
    highlightedAreas: Set<string>;
    onToggleHighlight: (key: string) => void;
    compact?: boolean;
};

export type MethodologySectionProps = {
    methodology: MethodologyItem[];
    forceOpen?: boolean;
};

export type ChartRenderer = ReactElement | null;
