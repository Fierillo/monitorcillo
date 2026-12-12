export type EditableNumber = number | '-';

export type EmisionAdminRow = {
    fecha: string;
    iso_fecha?: string;
    TOTAL: number | null;
    ACUMULADO?: number | null;
    CompraDolares: EditableNumber;
    TC: EditableNumber;
    BCRA: number;
    Vencimientos: EditableNumber;
    Licitado: EditableNumber;
    Rollover?: number | string;
    Licitaciones: number;
    /** BCRA's Treasury figure (vars. 48-51), read only; null while BCRA has not published the day. */
    Tesoro?: number | null;
    'Efecto Tesoro'?: number | null;
    /** BCRA's other operations (var. 59), read only; null while BCRA has not published the day. */
    'Otros BCRA'?: number | null;
};

export type EmisionAdminEditableField = 'fecha' | 'CompraDolares' | 'TC' | 'Licitado' | 'Rollover';

export type EmisionAdminNumericField = Exclude<EmisionAdminEditableField, 'fecha'>;

export type EmisionDataResponse = {
    data?: EmisionAdminRow[];
};
