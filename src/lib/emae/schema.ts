import { SEMANTIC_COLORS, SERIES_PALETTE, UI_COLORS } from '@/lib/theme/colors';
export const EMAE_SECTORS = [
    { key: 'agro', label: 'Agro', header: 'Agricultura, ganaderia, caza y silvicultura', color: SEMANTIC_COLORS.positive, weight: 0.054 },
    { key: 'pesca', label: 'Pesca', header: 'Pesca', color: SERIES_PALETTE.sky, weight: 0.002 },
    { key: 'mineria', label: 'Mineria', header: 'Explotacion de minas y canteras', color: SERIES_PALETTE.yellow, weight: 0.032 },
    { key: 'industria', label: 'Industria', header: 'Industria manufacturera', color: SERIES_PALETTE.orange, weight: 0.168, dash: [8, 5] },
    { key: 'energia', label: 'Energia', header: 'Electricidad, gas y agua', color: SERIES_PALETTE.yellow, weight: 0.021, dash: [8, 5] },
    { key: 'construccion', label: 'Construccion', header: 'Construccion', color: SEMANTIC_COLORS.muted, weight: 0.048, dash: [8, 5] },
    { key: 'comercio', label: 'Comercio', header: 'Comercio mayorista, minorista y reparaciones', color: SEMANTIC_COLORS.negative, weight: 0.125, dash: [2, 5] },
    { key: 'hoteles', label: 'Hoteles', header: 'Hoteles y restaurantes', color: SERIES_PALETTE.purple, weight: 0.021, dash: [2, 5] },
    { key: 'transporte', label: 'Transporte', header: 'Transporte y comunicaciones', color: SERIES_PALETTE.yellow, weight: 0.072, dash: [2, 5] },
    { key: 'finanzas', label: 'Finanzas', header: 'Intermediacion financiera', color: SERIES_PALETTE.blueRoyal, weight: 0.045, dash: [2, 5] },
    { key: 'inmobiliarias', label: 'Inmobiliarias', header: 'Actividades inmobiliarias, empresariales y de alquiler', color: SEMANTIC_COLORS.muted, weight: 0.148, dash: [2, 5] },
    { key: 'administracion_publica', label: 'Administracion publica', header: 'Administracion publica y defensa', color: UI_COLORS.imperialCyan, weight: 0.055, dash: [2, 5] },
    { key: 'ensenanza', label: 'Ensenanza', header: 'Ensenanza', color: SERIES_PALETTE.teal, weight: 0.042, dash: [2, 5] },
    { key: 'salud', label: 'Salud', header: 'Servicios sociales y de salud', color: SERIES_PALETTE.orange, weight: 0.041, dash: [2, 5] },
    { key: 'otros_servicios', label: 'Otros servicios', header: 'Otras actividades de servicios comunitarios, sociales y personales', color: SERIES_PALETTE.limeLight, weight: 0.034, dash: [2, 5] },
    { key: 'impuestos', label: 'Impuestos', header: 'Impuestos netos de subsidios', color: UI_COLORS.white, weight: 0.092, dash: [2, 5] },
] as const;

export type EmaeSectorKey = typeof EMAE_SECTORS[number]['key'];
export type EmaeSectorMm12Key = `${EmaeSectorKey}_mm12`;
export type EmaeSectorAporteKey = `${EmaeSectorKey}_aporte`;

export const EMAE_SECTOR_KEYS = EMAE_SECTORS.map(sector => sector.key) as EmaeSectorKey[];
export const EMAE_SECTOR_MM12_KEYS = EMAE_SECTOR_KEYS.map(key => `${key}_mm12`) as EmaeSectorMm12Key[];
export const EMAE_SECTOR_APORTE_KEYS = EMAE_SECTOR_KEYS.map(key => `${key}_aporte`) as EmaeSectorAporteKey[];
export const EMAE_BASE_KEYS = ['emae', 'emae_desestacionalizado', 'emae_tendencia', 'emae_per_capita'] as const;
export const EMAE_NORMALIZED_DB_COLUMNS = ['fecha', ...EMAE_BASE_KEYS, ...EMAE_SECTOR_MM12_KEYS, ...EMAE_SECTOR_APORTE_KEYS] as const;

export function aporteKeyForSector(key: EmaeSectorKey): EmaeSectorAporteKey {
    return `${key}_aporte`;
}

export function sectorLevelAportes(
    sectorIndicesBase100: Partial<Record<EmaeSectorKey, number | null | undefined>>,
    emaeBase100: number | null | undefined,
): Record<EmaeSectorAporteKey, number | null> {
    const empty = Object.fromEntries(EMAE_SECTOR_APORTE_KEYS.map(key => [key, null])) as Record<EmaeSectorAporteKey, number | null>;
    if (emaeBase100 == null || !Number.isFinite(emaeBase100)) return empty;

    let weightedSum = 0;
    const rawAportes: Partial<Record<EmaeSectorKey, number>> = {};

    for (const sector of EMAE_SECTORS) {
        const index = sectorIndicesBase100[sector.key];
        if (typeof index !== 'number' || !Number.isFinite(index)) continue;
        const raw = sector.weight * index;
        rawAportes[sector.key] = raw;
        weightedSum += raw;
    }

    if (weightedSum <= 0) return empty;

    return Object.fromEntries(
        EMAE_SECTORS.map(sector => {
            const raw = rawAportes[sector.key];
            return [aporteKeyForSector(sector.key), raw == null ? null : emaeBase100 * (raw / weightedSum)];
        }),
    ) as Record<EmaeSectorAporteKey, number | null>;
}
