import type { DataRow } from './common';
import type { IndicatorType } from './indicators';

export type CatalogDatePrecision = 'day' | 'month';

export type CatalogNextExpectedEvent = {
    date: string;
    label: string;
    priority?: number;
    /** Dated by an official release calendar, so it competes with the other calendar dates; otherwise a free estimate. */
    official?: boolean;
    /** Derived from another report's calendar date rather than the source's own: shown with the estimate asterisk. */
    estimated?: boolean;
};

export type CatalogNextExpectedEventContext = {
    valueRow: DataRow;
    referenceDate: string | null;
    rawDate: string | null;
    publicationDate: string | null;
    sourcePublicationDates?: Record<string, string | null>;
    normalizedRows: DataRow[];
    rawRows: DataRow[];
    today: string;
};

export type CatalogIndicatorSpec = {
    type: IndicatorType;
    referenceLabel: string;
    referenceSource?: 'normalized' | 'raw';
    betterWhen: 'higher' | 'lower';
    getReferenceDate: (date: string) => string;
    selectReferenceValue: (row: DataRow) => unknown;
    formatReferenceValue?: (value: number) => string;
    datePrecision: CatalogDatePrecision;
    normalizedValueColumn: string;
    fallbackValueColumns?: string[];
    selectValue: (row: DataRow) => unknown;
    /** Raw date field → short name of its data type. */
    rawDateFields: Record<string, string>;
    /** Source labels of the value-row fields, for indicators dated by their value rather than by raw rows; else rawDateFields are the sources. */
    valueSourceFields?: Record<string, string>;
    /** Raw field → id under which that source stores its last publication date, for sources that record it. */
    lastPublicationIds?: Record<string, string>;
    formatValue: (value: number) => string;
    /** Value text for a row that needs more than the number (e.g. a year accumulated to a cut). */
    formatRowValue?: (row: DataRow, value: number) => string;
    /** False when the row cannot be compared with its reference (e.g. a partial year against a full one). */
    isComparable?: (row: DataRow) => boolean;
    getNextExpectedDate: (latestDate: string) => string;
    getNextExpectedEvents?: (context: CatalogNextExpectedEventContext) => CatalogNextExpectedEvent[];
};
