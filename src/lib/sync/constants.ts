export const UTDT_ORIGIN = 'https://www.utdt.edu';
export const ARGENTINA_GOB_ORIGIN = 'https://www.argentina.gob.ar';

/** A link found on an argentina.gob.ar page as an absolute URL. */
export function absoluteArgentinaGobUrl(url: string): string {
    return new URL(url, ARGENTINA_GOB_ORIGIN).toString();
}

export const EMAE_WORKBOOK_URL = 'https://www.indec.gob.ar/ftp/cuadros/economia/sh_emae_mensual_base2004.xls';
export const EMAE_SECTOR_WORKBOOK_URL = 'https://www.indec.gob.ar/ftp/cuadros/economia/sh_emae_actividad_base2004.xls';
export const EMAE_PUBLICATION_PAGE_URL = 'https://www.indec.gob.ar/Nivel4/Tema/3/9/48';
export const PBI_PAGE_URL = 'https://www.indec.gob.ar/Nivel4/Tema/3/9/47';
export const RECAUDACION_PAGE_URL = `${ARGENTINA_GOB_ORIGIN}/economia/ingresospublicos/dniaf/recaudacion`;
export const SALARY_PUBLICATION_PAGE_URL = 'https://www.indec.gob.ar/Nivel4/Tema/4/31/61';
export const ICA_PUBLICATION_PAGE_URL = 'https://www.indec.gob.ar/Nivel4/Tema/3/2/40';
export const ICA_AGGREGATE_WORKBOOK_URL = 'https://www.indec.gob.ar/ftp/cuadros/economia/balanmensual.xls';
