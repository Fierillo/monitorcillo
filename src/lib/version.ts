/**
 * Version shown in the header and in the «Novedades» title. Must match package.json.
 * The notes list the current minor or major only (replace them, do not append a history) and
 * CHANGELOG_VERSION, the major.minor.0 of APP_VERSION, is bumped so the dialog reopens once.
 * A patch may append one brief line, but that seen key stays on the minor so it does not reopen.
 */
export const APP_VERSION = '0.2.0';
export const CHANGELOG_VERSION = '0.2.0';
export const CHANGELOG_STORAGE_KEY = 'monitorcillo-changelog';

export const CHANGELOG_NOTES = [
    'Debajo de cada gráfico hay una barra de rango con dos tiradores: movelos para elegir el período que se muestra, o arrastrá la ventana para desplazarlo.',
    'Las fechas del eje X se dibujan en vertical, así entran más.',
    'Ctrl + click sobre una serie, en la leyenda o en el gráfico, la oculta.',
    'El gráfico de emisión muestra los encajes como una barra gris y ya no tiene la línea «Total sin encajes».',
    'En la tabla general, la columna sobre la que pasás el cursor se ensancha para mostrar el texto cortado.',
];

type ChangelogStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Whether the «Novedades» dialog should open on arrival. A blocked or missing store never auto-opens. */
export function shouldShowChangelog(storage: ChangelogStorage | null | undefined, version = CHANGELOG_VERSION): boolean {
    try {
        return storage!.getItem(CHANGELOG_STORAGE_KEY) !== version;
    } catch {
        return false;
    }
}

/** Records that this changelog version has been seen. A blocked or missing store is ignored. */
export function markChangelogSeen(storage: ChangelogStorage | null | undefined, version = CHANGELOG_VERSION): void {
    try {
        storage!.setItem(CHANGELOG_STORAGE_KEY, version);
    } catch {
        /* storage blocked or missing */
    }
}
