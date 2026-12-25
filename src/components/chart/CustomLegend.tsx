'use client';

import type { CustomLegendProps } from '@/types/chart';
import SeriesColorMarker from './SeriesColorMarker';
import { LEGEND_OUTLINE_COLOR, needsLegendOutline } from '@/lib/color-contrast';
import { NEUTRAL_COLORS, UI_COLORS } from '@/lib/theme/colors';
import { handleSeriesCtrlClick } from './seriesInteraction';

export default function CustomLegend({ areas, highlightedAreas, onToggleHighlight, onHideSeries, compact = false }: CustomLegendProps) {
    const legendAreas = areas.filter((area, index) => {
        if (area.hideInLegend) return false;
        const toggleKey = area.legendKey || area.key;
        return areas.findIndex((candidate) => (candidate.legendKey || candidate.key) === toggleKey && !candidate.hideInLegend) === index;
    });
    const preliminaryItems = areas.filter(area => area.preliminaryLabel);
    const proposalItems = areas.filter(area => area.proposalLabel);
    const hasHighlights = highlightedAreas.size > 0;

    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: compact ? '4px 20px' : '8px 24px', paddingTop: compact ? '4px' : '10px', paddingBottom: compact ? '4px' : '10px' }}>
            {legendAreas.map(area => {
                const toggleKey = area.legendKey || area.key;
                const isHighlighted = highlightedAreas.has(toggleKey);
                const isDimmed = hasHighlights && !isHighlighted;
                const markerColor = isDimmed ? NEUTRAL_COLORS.dimmed : area.color;
                const secondaryMarkerColor = isDimmed ? NEUTRAL_COLORS.dimmed : area.secondaryColor;
                return (
                    <span
                        key={toggleKey}
                        onClick={(event) => {
                            if (handleSeriesCtrlClick(event, () => onHideSeries?.(toggleKey))) return;
                            onToggleHighlight(toggleKey);
                        }}
                        style={{
                            color: isDimmed ? NEUTRAL_COLORS.dimmed : UI_COLORS.imperialGold,
                            opacity: isDimmed ? 0.45 : 1,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 12,
                            fontWeight: isHighlighted ? 800 : 600,
                        }}
                        title="Click para destacar u ocultar el destacado"
                    >
                        {area.type === 'line'
                            ? <SeriesColorMarker color={markerColor} secondaryColor={secondaryMarkerColor} dash={area.dash} strokeWidth={area.strokeWidth} />
                            : <svg width="10" height="10"><circle cx="5" cy="5" r={needsLegendOutline(markerColor) ? 4.5 : 5} fill={area.legendFilled === false ? 'transparent' : markerColor} stroke={needsLegendOutline(markerColor) ? LEGEND_OUTLINE_COLOR : markerColor} strokeWidth={needsLegendOutline(markerColor) ? 1 : area.legendFilled === false ? 1.5 : 0} /></svg>}
                        {area.name}
                    </span>
                );
            })}
            {preliminaryItems.map(area => (
                <span
                    key={`${area.key}-preliminary`}
                    style={{
                        color: UI_COLORS.imperialGold,
                        opacity: 0.8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                    }}
                >
                    <svg width="14" height="10">
                        {(area.preliminaryFillPattern ?? area.fillPattern) === 'diagonal-stripes' ? (
                            <defs>
                                <pattern id={`legend-pattern-${area.key}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                                    <rect width="4" height="4" fill={area.preliminaryColor ?? area.color} />
                                    <line x1="0" y1="0" x2="0" y2="4" stroke={UI_COLORS.imperialNight} strokeOpacity="0.55" strokeWidth="1.5" />
                                </pattern>
                            </defs>
                        ) : null}
                        <rect x="1" y="1" width="12" height="8" fill={(area.preliminaryFillPattern ?? area.fillPattern) === 'diagonal-stripes' ? `url(#legend-pattern-${area.key})` : area.color} fillOpacity={area.preliminaryFillPattern || area.fillPattern ? 1 : 0.45} stroke={needsLegendOutline(area.preliminaryBorderColor ?? area.borderColor ?? area.color) ? LEGEND_OUTLINE_COLOR : area.preliminaryBorderColor ?? area.borderColor ?? area.color} strokeDasharray={area.preliminaryFillPattern || area.fillPattern ? undefined : '3 2'} className={area.preliminaryBlink ? 'preliminary-blink' : undefined} />
                    </svg>
                    {area.preliminaryLabel}
                </span>
            ))}
            {proposalItems.map(area => (
                <span
                    key={`${area.key}-proposal`}
                    style={{
                        color: UI_COLORS.imperialGold,
                        opacity: 0.8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                    }}
                >
                    <svg width="14" height="10">
                        {area.proposalFillPattern === 'diagonal-stripes' ? (
                            <defs>
                                <pattern id={`legend-proposal-pattern-${area.key}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                                    <rect width="4" height="4" fill={area.color} />
                                    <line x1="0" y1="0" x2="0" y2="4" stroke={UI_COLORS.imperialNight} strokeOpacity="0.55" strokeWidth="1.5" />
                                </pattern>
                            </defs>
                        ) : null}
                        <rect x="1" y="1" width="12" height="8" fill={area.proposalFillPattern === 'diagonal-stripes' ? `url(#legend-proposal-pattern-${area.key})` : area.color} fillOpacity={area.proposalFillPattern ? 1 : 0.45} stroke={needsLegendOutline(area.borderColor ?? area.color) ? LEGEND_OUTLINE_COLOR : area.borderColor ?? area.color} strokeDasharray={area.proposalFillPattern ? undefined : '3 2'} />
                    </svg>
                    {area.proposalLabel}
                </span>
            ))}
        </div>
    );
}
