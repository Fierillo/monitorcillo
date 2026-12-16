import type { DatosGobSeriesRow, EmaeRawRow } from '@/types';

/** Fecha → value of one value column (the first by default) of datos.gob-style rows, sorted by fecha; missing values are skipped. */
export function seriesValueMap(rows: DatosGobSeriesRow[], index = 1): Map<string, number> {
    return new Map(rows
        .filter((row) => typeof row[0] === 'string' && row[index] != null)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map((row) => [row[0], Number(row[index])]));
}

export function valueAtOrBefore<T>(valuesByFecha: Map<string, T>, fecha: string): T | null {
    let value: T | null = null;

    for (const [candidateFecha, candidateValue] of [...valuesByFecha.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (candidateFecha > fecha) break;
        value = candidateValue;
    }

    return value;
}

export function emaeDesestacionalizadoMap(rows: EmaeRawRow[]): Map<string, number> {
    return new Map(rows
        .filter((row) => row.emae_desestacionalizado != null)
        .map((row) => [row.fecha, Number(row.emae_desestacionalizado)]));
}
