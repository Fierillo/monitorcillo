import { SEMANTIC_COLORS, SERIES_PALETTE } from '@/lib/theme/colors';
export const SIPA_BREAKDOWN_KEYS = [
    'privado',
    'publico',
    'casas_particulares',
    'autonomos',
    'monotributo',
    'monotributo_social',
] as const;

export type SipaBreakdownKey = (typeof SIPA_BREAKDOWN_KEYS)[number];

export const SIPA_VALUE_KEYS = [...SIPA_BREAKDOWN_KEYS, 'total'] as const;

export type SipaValueKey = (typeof SIPA_VALUE_KEYS)[number];

export const SIPA_NORMALIZED_COLUMNS = ['fecha', ...SIPA_VALUE_KEYS, 'provisional'] as const;

export const SIPA_PAGE_URL = 'https://www.argentina.gob.ar/trabajo/estadisticas';

export const SIPA_BREAKDOWN_SERIES = [
    { key: 'privado', name: 'Asalariados privados', color: SERIES_PALETTE.blue },
    { key: 'publico', name: 'Asalariados públicos', color: SERIES_PALETTE.skyLight },
    { key: 'casas_particulares', name: 'Casas particulares', color: SEMANTIC_COLORS.warning },
    { key: 'autonomos', name: 'Autónomos', color: SEMANTIC_COLORS.positive },
    { key: 'monotributo', name: 'Monotributo', color: SERIES_PALETTE.purple },
    { key: 'monotributo_social', name: 'Monotributo social', color: SEMANTIC_COLORS.muted },
] as const satisfies ReadonlyArray<{ key: SipaBreakdownKey; name: string; color: string }>;
