import type { NumericValue } from '@/types';

export function toNumber(value: NumericValue, fallback = 0): number {
    const numericValue = Number(value ?? fallback);
    return Number.isNaN(numericValue) ? fallback : numericValue;
}

/** Finite number from a number or numeric string (a cell, a JSON field), or null for blanks and anything else. */
export function toNullableNumber(value: unknown): number | null {
    if ((typeof value !== 'number' && typeof value !== 'string') || value === '') return null;
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : null;
}

/** Finite number above zero, or null: an exchange rate of 0 or less (or not finite) means no data. */
export function toPositiveNumber(value: unknown): number | null {
    const numericValue = toNullableNumber(value);
    return numericValue !== null && numericValue > 0 ? numericValue : null;
}

/** Number format a source writes in, declared per source and never guessed ('1,5' is 1.5 in es-AR): its text → JS number text. */
const NUMBER_FORMATS = {
    'es-AR': (text: string) => text.replace(/\./g, '').replace(',', '.'),
    en: (text: string) => text.replace(/,/g, ''),
};
export type NumberFormat = keyof typeof NUMBER_FORMATS;

/** Splits a bar value into its positive and negative series; zero and a missing value (null) draw neither. */
export function splitSignedBar(value: number | null): { pos: number | null; neg: number | null } {
    return { pos: value !== null && value > 0 ? value : null, neg: value !== null && value < 0 ? value : null };
}

/** The `<prefix>_POS` and `<prefix>_NEG` series of a bar, as the stacked chart reads them. */
export function signedBarSeries<P extends string>(prefix: P, value: number | null): Record<`${P}_POS` | `${P}_NEG`, number | null> {
    const { pos, neg } = splitSignedBar(value);
    return { [`${prefix}_POS`]: pos, [`${prefix}_NEG`]: neg } as Record<`${P}_POS` | `${P}_NEG`, number | null>;
}

/** Number from a source cell written in the given format ('1.234,5' in es-AR, '1,234.5' in en; '(5)' is -5); null when blank or not a number. */
export function parseNumber(value: unknown, format: NumberFormat): number | null {
    const text = String(value ?? '').trim();
    const negative = /^\(.+\)$/.test(text);
    const parsed = toNullableNumber(NUMBER_FORMATS[format](negative ? text.slice(1, -1).trim() : text));
    return negative && parsed != null ? -parsed : parsed;
}

export function notNull<T>(value: T | null): value is T {
    return value !== null;
}

export function baseIpcValue(rows: Array<{ fecha: string; ipc_nucleo?: NumericValue }>): number | null {
    const baseRow = rows.find(row => row.fecha === '2017-01-01');
    return baseRow ? toNullableNumber(baseRow.ipc_nucleo ?? null) : null;
}

export function toBasePrices(value: number | null, currentIpc: number | null, baseIpc: number | null): number | null {
    if (value == null || !currentIpc || !baseIpc) return null;
    return value * (baseIpc / currentIpc);
}
