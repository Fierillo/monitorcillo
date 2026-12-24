import { companyColors, sectorsForTramo, sliceRouteByKm, type SectorRange } from '@/lib/rutas/sectors';
import { ROUTE_STATUS_COLORS } from '@/lib/theme/colors';

/** Kilometres in es-AR with no decimals, as shown on the rutas map and in its description. */
export const KM_FORMAT = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

export type ConcessionStage = 'concesionado' | 'en-licitacion' | 'sin-concesionar';
export type PavementCondition = 'bueno' | 'regular' | 'malo' | 'sin-dato';
export type ColorMode = 'concesion' | 'pavimento';

export const CONCESSION_STAGES: ConcessionStage[] = ['concesionado', 'en-licitacion', 'sin-concesionar'];
export const PAVEMENT_CONDITIONS: PavementCondition[] = ['bueno', 'regular', 'malo', 'sin-dato'];

export const CONCESSION_COLORS: Record<ConcessionStage | 'sin-dato', string> = {
    concesionado: ROUTE_STATUS_COLORS.good,
    'en-licitacion': ROUTE_STATUS_COLORS.pending,
    'sin-concesionar': ROUTE_STATUS_COLORS.unassigned,
    'sin-dato': ROUTE_STATUS_COLORS.noData,
};

export const PAVEMENT_COLORS: Record<PavementCondition, string> = {
    bueno: ROUTE_STATUS_COLORS.good,
    regular: ROUTE_STATUS_COLORS.pending,
    malo: ROUTE_STATUS_COLORS.bad,
    'sin-dato': ROUTE_STATUS_COLORS.noData,
};

export const CONCESSION_LABELS: Record<ConcessionStage | 'sin-dato', string> = {
    concesionado: 'Concesionado',
    'en-licitacion': 'En licitación',
    'sin-concesionar': 'Sin concesionar',
    'sin-dato': 'Sin dato',
};

export const PAVEMENT_LABELS: Record<PavementCondition, string> = {
    bueno: 'Bueno',
    regular: 'Regular',
    malo: 'Malo',
    'sin-dato': 'Sin dato',
};

export const PAVEMENT_SOURCE_NOTE = 'Estado de pavimento según carga manual. Referencia: Informe Anual de Evaluación de Estado de Pavimentos 2023-2024 de la Dirección Nacional de Vialidad. Los tramos sin medición figuran en gris (sin dato).';

export const CONCESSION_SOURCE_NOTE = 'Etapa inicial de la Red Federal de Concesiones tomada de Vialidad Nacional y del Boletín Oficial. Los cambios posteriores se cargan a mano. Las rutas sin tramo cargado figuran en gris (sin dato).';

export const RUTAS_METHODOLOGY = [
    {
        title: 'Geometría',
        description: 'Rutas nacionales publicadas por la Dirección de Observatorio Nacional de Transporte, con fuente Dirección Nacional de Vialidad, en https://datos.transporte.gob.ar/dataset/rutas-nacionales (GeoJSON WFS idera:Rutas_Nacionales, licencia CC-BY-4.0, descarga del 19/10/2026). Se conservó un sentido por ruta y se simplificó la traza para el mapa. El largo de cada ruta es la longitud geodésica de su traza. Al señalar una sección, el cartel muestra sus kilómetros según Vialidad sobre ese largo total; donde no hay sección cargada muestra solo el largo de la ruta.',
    },
    {
        title: 'Contorno',
        description: 'Límites provinciales del Instituto Geográfico Nacional vía la API Georef: https://apis.datos.gob.ar/georef/api/v2.0/provincias.geojson. Se excluyen los polígonos al sur de 56° S (sector antártico) y las islas al este de las Malvinas, para que el continente ocupe el mapa. El contorno fueguino insular y las Malvinas permanecen.',
    },
    {
        title: 'Concesión',
        description: 'La etapa de la Red Federal de Concesiones (concesionado, en licitación o sin concesionar) no sale de una API. Los tramos se cargan en la base desde Vialidad Nacional y el Boletín Oficial, y el administrador puede editarlos. Si la base no tiene tramos, el mapa no pinta ninguno. Una ruta sin tramo queda en gris, como sin dato, y no se asume sin concesionar. Si una ruta figura en más de un tramo, cada concesionaria pinta solo los kilómetros que publicó Vialidad en la página de su etapa. El resto de esa traza queda en gris.',
    },
    {
        title: 'Pavimento',
        description: 'El Informe Anual de Evaluación de Estado de Pavimentos 2023-2024 de la Dirección Nacional de Vialidad califica la calzada con el Índice de Estado (bueno, regular o malo) y no está publicado por tramo en el catálogo de datos abiertos (https://www.argentina.gob.ar/transporte/vialidad-nacional/transparencia-vialidad-nacional/catalogos-de-datos-abiertos) ni en el WFS de SIG-Vial (https://sigvial.vialidad.gob.ar/geoserver/dnv/ows). La capa «Tipo de pavimento 2025» describe el tipo de superficie, no el estado. Por eso el color se carga a mano. Lo no medido o no cargado se dibuja en gris (sin dato).',
    },
    {
        title: 'Detalle',
        description: 'Al pasar el cursor se marcan en el mapa la ruta y la concesionaria del tramo que está bajo el puntero, y el cartel muestra solo esa zona. El filtro tiene tres opciones. En Ninguno, la concesión se pinta por concesionaria y la leyenda las nombra; el pavimento sigue la leyenda de estado. En Ruta, al presionar un escudo se despliegan debajo sus concesionarias y el mapa marca solo esa ruta, partida por color. En Concesionaria, al presionar una empresa se despliegan debajo sus rutas y el mapa marca solo los kilómetros que opera. Cada concesionaria tiene un color propio. Lo que no tiene dato se dibuja más tenue. El cartel también muestra la tarifa ganadora sin IVA y la cantidad y el rango de las ofertas que ordenó la resolución de adjudicación, cuando están en la base.',
    },
];

export type RutaTramoDraft = {
    id?: string;
    nombre: string;
    rutas: string;
    km: string;
    concesionaria: string;
    fechaTomaPosesion: string;
    obrasInicialesPct: string;
    fechaHabilitacionTarifa: string;
    etapa: string;
    pavimento: string;
};

/** National road network total stored in Neon (rutas_red), the denominator of the concessioned share. */
export type RutasRed = { km: number; fuente: string; fuenteUrl: string };

/** Length of one national route measured once from a source layer and stored in rutas_largo. */
export type RutaLargo = { ruta: string; km: number; fuente: string; fuenteUrl: string };

export type RutaTramo = {
    id: string;
    nombre: string;
    rutas: string[];
    km: number | null;
    concesionaria: string;
    fechaTomaPosesion: string | null;
    obrasInicialesPct: number | null;
    fechaHabilitacionTarifa: string | null;
    etapa: ConcessionStage;
    pavimento: PavementCondition;
    sectores?: SectorRange[];
};

export type PaintedSegment = {
    tramoId: string | null;
    tramo: string | null;
    concesionaria: string;
    color: string;
    km: number | null;
    /** Km stored for this sector (rutas_sectores); absent when the segment is not a stored sector. */
    sectionKm?: number;
    lines: number[][][];
};

export type RouteGeometry = {
    code: string;
    label: string;
    km: number | null;
    lines: number[][][];
};

export type RutasGeometry = {
    source: { routes: string; outline: string; retrieved: string };
    routes: RouteGeometry[];
    outline: number[][][];
};

export type RouteAssignment = {
    tramo: string;
    concesionaria: string;
    status: ConcessionStage | PavementCondition | 'sin-dato';
    statusLabel: string;
};

export type RouteSign = 'nacional' | 'provincial';

export type PaintedRoute = {
    code: string;
    label: string;
    /** Stored full-resolution route length, else the geometry's own km. */
    km: number | null;
    concesionaria: string;
    tramo: string | null;
    assignments: RouteAssignment[];
    status: ConcessionStage | PavementCondition | 'sin-dato';
    statusLabel: string;
    color: string;
    lines: number[][][];
    segments: PaintedSegment[];
};

export type ProjectedSegment = PaintedSegment & { paths: string[] };

export type ProjectedRoute = Omit<PaintedRoute, 'segments'> & { paths: string[]; segments: ProjectedSegment[] };

export type ProjectedMap = {
    viewBox: string;
    outlinePaths: string[];
    routes: ProjectedRoute[];
};

const DRAFT_FIELDS = ['nombre', 'rutas', 'km', 'concesionaria', 'fechaTomaPosesion', 'obrasInicialesPct', 'fechaHabilitacionTarifa', 'etapa', 'pavimento'] as const;

export function normalizeRouteCode(value: string): string | null {
    const cleaned = value.trim().toUpperCase().replace(/^RUTA\s+/, '').replace(/^RN\s*/, '');
    if (!cleaned || /\s/.test(cleaned) || !/\d/.test(cleaned)) return null;
    const access = cleaned.match(/^A0*(\d+)$/);
    if (access) return `A${Number(access[1])}`;
    if (/^\d+$/.test(cleaned)) return String(Number(cleaned));
    if (/^(?:\d+V\d+|\d+S\d+|\d+[A-Z]{1,2}|V\d+)$/.test(cleaned)) return cleaned;
    return null;
}

export function parseRouteList(value: string): string[] {
    const codes: string[] = [];
    for (const token of value.split(/[,;/]|\s+y\s+|\s+e\s+/i)) {
        for (const candidate of [token, ...token.trim().split(/\s+/)]) {
            const code = normalizeRouteCode(candidate);
            if (code && !codes.includes(code)) codes.push(code);
        }
    }
    return codes;
}

export function parseRutasPayload(data: unknown): RutaTramo[] {
    if (!Array.isArray(data)) throw new Error('Los tramos tienen que enviarse como una lista.');
    const tramos: RutaTramo[] = [];
    for (const row of data) {
        if (!row || typeof row !== 'object') throw new Error('Cada tramo tiene que ser un objeto con nombre, rutas y etapa.');
        if (isBlankDraft(row as Record<string, unknown>)) continue;
        tramos.push(parseTramoDraft(row as Record<string, unknown>, tramos.length + 1));
    }
    const ids = new Set<string>();
    for (const tramo of tramos) {
        if (ids.has(tramo.id)) throw new Error(`Hay dos tramos con el id ${tramo.id}. Dejá un id distinto en cada fila.`);
        ids.add(tramo.id);
    }
    return tramos;
}

export function routeSign(code: string): RouteSign {
    const cleaned = code.trim().toUpperCase().replace(/\s+/g, '');
    return /^(?:RP|P)\d/.test(cleaned) ? 'provincial' : 'nacional';
}

export function paintRoutes(routes: RouteGeometry[], tramos: RutaTramo[], mode: ColorMode, largos: RutaLargo[] = []): PaintedRoute[] {
    const lengths = new Map(largos.map(largo => [largo.ruta, largo.km]));
    const palette = companyColors(tramos.map(tramo => tramo.concesionaria));
    return routes.map(route => {
        const matches = tramos.filter(tramo => tramo.rutas.includes(route.code));
        const tramo = matches.at(-1) ?? null;
        const status = statusFor(tramo, mode);
        const color = mode === 'concesion' ? CONCESSION_COLORS[status as ConcessionStage | 'sin-dato'] : PAVEMENT_COLORS[status as PavementCondition];
        const ranged = route.km !== null && matches.some(match => sectorsForTramo(route.code, match.sectores).length > 0);
        const segments = segmentsFor(route, matches, mode, palette, color);
        const assignments = ranged
            ? assignmentsFromSegments(segments, matches, mode)
            : matches.map(match => assignmentFor(match, mode));
        return {
            code: route.code,
            label: route.label,
            km: lengths.get(route.code) ?? route.km,
            concesionaria: tramo?.concesionaria?.trim() || 'Sin dato',
            tramo: tramo?.nombre ?? null,
            assignments,
            status,
            statusLabel: labelFor(status, mode),
            color,
            lines: route.lines,
            segments,
        };
    });
}

function segmentsFor(route: RouteGeometry, matches: RutaTramo[], mode: ColorMode, palette: Map<string, string>, fallbackColor: string): PaintedSegment[] {
    const pieces = matches.flatMap(tramo => sectorsForTramo(route.code, tramo.sectores).map(range => ({ tramo, range })));
    if (pieces.length === 0 || route.km === null) {
        return [segmentFrom(matches.at(-1) ?? null, fallbackColor, route.km, route.lines)];
    }
    const originKm = pieces.find(piece => piece.range.originKm !== undefined)?.range.originKm ?? 0;
    const painted = pieces.flatMap(piece => {
        const lines = sliceRouteByKm(route.lines, route.km ?? 0, piece.range.desdeKm, piece.range.hastaKm, piece.range.originKm ?? originKm);
        if (lines.length === 0) return [];
        const color = mode === 'concesion' ? palette.get(companyKey(piece.tramo)) ?? fallbackColor : fallbackColorOf(piece.tramo, mode);
        const km = piece.range.km ?? piece.range.hastaKm - piece.range.desdeKm;
        return [{ ...segmentFrom(piece.tramo, color, km, lines), sectionKm: km }];
    });
    const gaps = gapSegments(route, pieces.map(piece => piece.range), originKm);
    return [...painted, ...gaps];
}

function gapSegments(route: RouteGeometry, ranges: SectorRange[], originKm: number): PaintedSegment[] {
    if (route.km === null) return [];
    const sorted = ranges.map(range => [range.desdeKm, range.hastaKm] as const).sort((left, right) => left[0] - right[0]);
    const gaps: Array<[number, number]> = [];
    let cursor = originKm;
    for (const [desdeKm, hastaKm] of sorted) {
        if (desdeKm > cursor + 1) gaps.push([cursor, desdeKm]);
        cursor = Math.max(cursor, hastaKm);
    }
    if (route.km > cursor + 1) gaps.push([cursor, route.km]);
    return gaps.flatMap(([desdeKm, hastaKm]) => {
        const lines = sliceRouteByKm(route.lines, route.km ?? 0, desdeKm, hastaKm, originKm);
        return lines.length === 0 ? [] : [segmentFrom(null, CONCESSION_COLORS['sin-dato'], hastaKm - desdeKm, lines)];
    });
}

function assignmentsFromSegments(segments: PaintedSegment[], matches: RutaTramo[], mode: ColorMode): RouteAssignment[] {
    const rows: RouteAssignment[] = [];
    for (const tramo of matches) {
        const owned = segments.filter(segment => segment.tramoId === tramo.id);
        if (owned.length === 0) continue;
        const status = statusFor(tramo, mode);
        rows.push({
            tramo: tramo.nombre,
            concesionaria: companyKey(tramo),
            status,
            statusLabel: labelFor(status, mode),
        });
    }
    return rows;
}

function segmentFrom(tramo: RutaTramo | null, color: string, km: number | null, lines: number[][][]): PaintedSegment {
    return {
        tramoId: tramo?.id ?? null,
        tramo: tramo?.nombre ?? null,
        concesionaria: tramo ? companyKey(tramo) : 'Sin dato',
        color,
        km,
        lines,
    };
}

function companyKey(tramo: RutaTramo): string {
    return tramo.concesionaria.trim() || 'Sin dato';
}

function fallbackColorOf(tramo: RutaTramo, mode: ColorMode): string {
    const status = statusFor(tramo, mode);
    return mode === 'concesion' ? CONCESSION_COLORS[status as ConcessionStage | 'sin-dato'] : PAVEMENT_COLORS[status as PavementCondition];
}

function assignmentFor(tramo: RutaTramo, mode: ColorMode): RouteAssignment {
    const status = statusFor(tramo, mode);
    return {
        tramo: tramo.nombre,
        concesionaria: tramo.concesionaria?.trim() || 'Sin dato',
        status,
        statusLabel: labelFor(status, mode),
    };
}

function labelFor(status: ConcessionStage | PavementCondition | 'sin-dato', mode: ColorMode): string {
    return mode === 'concesion' ? CONCESSION_LABELS[status as ConcessionStage | 'sin-dato'] : PAVEMENT_LABELS[status as PavementCondition];
}

const MAP_PADDING = 12;
const PAST_MALVINAS_LON = -50;

export function frameMapSize(outline: number[][][], routes: { lines: number[][][] }[], height: number): { width: number; height: number } {
    const bounds = boundsOf(outlineUpToMalvinas(outline), routes);
    if (!bounds) return { width: height, height };
    const { xSpan, ySpan } = spanOf(bounds);
    const scale = (height - MAP_PADDING * 2) / ySpan;
    return { width: Math.max(1, Math.round(xSpan * scale + MAP_PADDING * 2)), height };
}

export function projectMap(outline: number[][][], routes: PaintedRoute[], width: number, height: number): ProjectedMap {
    const framed = outlineUpToMalvinas(outline);
    const bounds = boundsOf(framed, routes);
    const project = bounds ? projector(bounds, width, height) : null;
    return {
        viewBox: `0 0 ${width} ${height}`,
        outlinePaths: project ? framed.map(ring => toPath(ring, project)) : [],
        routes: routes.map(route => ({
            ...route,
            paths: project ? route.lines.map(line => toPath(line, project)) : [],
            segments: route.segments.map(segment => ({
                ...segment,
                paths: project ? segment.lines.map(line => toPath(line, project)) : [],
            })),
        })),
    };
}

function outlineUpToMalvinas(outline: number[][][]): number[][][] {
    return outline.filter(ring => ring.some(([lon]) => lon <= PAST_MALVINAS_LON));
}

function statusFor(tramo: RutaTramo | null, mode: ColorMode): ConcessionStage | PavementCondition | 'sin-dato' {
    if (!tramo) return 'sin-dato';
    return mode === 'concesion' ? tramo.etapa : tramo.pavimento;
}

function isBlankDraft(row: Record<string, unknown>): boolean {
    return DRAFT_FIELDS.every(field => String(row[field] ?? '').trim() === '');
}

function parseTramoDraft(row: Record<string, unknown>, position: number): RutaTramo {
    const nombre = String(row.nombre ?? '').trim();
    if (!nombre) throw new Error('Hay un tramo sin nombre. Completá el nombre antes de guardar.');
    const rutas = parseRouteList(String(row.rutas ?? ''));
    if (rutas.length === 0) throw new Error(`El tramo ${nombre} no incluye ninguna ruta reconocible. Escribí números como 9, 12 o A012.`);
    const etapa = String(row.etapa ?? '').trim();
    if (!CONCESSION_STAGES.includes(etapa as ConcessionStage)) {
        throw new Error(`La etapa del tramo ${nombre} no es válida. Usá concesionado, en-licitacion o sin-concesionar.`);
    }
    const pavimento = String(row.pavimento ?? '').trim() || 'sin-dato';
    if (!PAVEMENT_CONDITIONS.includes(pavimento as PavementCondition)) {
        throw new Error(`El pavimento del tramo ${nombre} no es válido. Usá bueno, regular, malo o sin-dato.`);
    }
    const id = validId(row.id) ?? `tramo-${position}`;
    return {
        id,
        nombre,
        rutas,
        km: parseOptionalNumber(row.km, `Los kilómetros del tramo ${nombre} no son un número. Usá cifras, por ejemplo 1200,5.`, value => value >= 0),
        concesionaria: String(row.concesionaria ?? '').trim(),
        fechaTomaPosesion: parseDate(row.fechaTomaPosesion, 'fecha de toma de posesión', nombre),
        obrasInicialesPct: parseOptionalNumber(row.obrasInicialesPct, `El porcentaje de obras iniciales del tramo ${nombre} tiene que estar entre 0 y 100.`, value => value >= 0 && value <= 100),
        fechaHabilitacionTarifa: parseDate(row.fechaHabilitacionTarifa, 'fecha de habilitación de tarifa', nombre),
        etapa: etapa as ConcessionStage,
        pavimento: pavimento as PavementCondition,
    };
}

function validId(value: unknown): string | null {
    const id = String(value ?? '').trim();
    return /^[a-z0-9-]{1,64}$/.test(id) ? id : null;
}

function parseOptionalNumber(value: unknown, invalidMessage: string, accept: (value: number) => boolean): number | null {
    const text = String(value ?? '').trim();
    if (!text) return null;
    const normalized = text.includes(',')
        ? text.replace(/\./g, '').replace(',', '.')
        : /^\d{1,3}(\.\d{3})+$/.test(text) ? text.replace(/\./g, '') : text;
    const number = Number(normalized);
    if (!Number.isFinite(number) || !accept(number)) throw new Error(invalidMessage);
    return number;
}

function parseDate(value: unknown, label: string, nombre: string): string | null {
    const text = String(value ?? '').trim();
    if (!text) return null;
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const year = Number(match?.[1]);
    const month = Number(match?.[2]);
    const day = Number(match?.[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (!match || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        throw new Error(`La ${label} del tramo ${nombre} no es válida. Usá el formato AAAA-MM-DD.`);
    }
    return text;
}

function boundsOf(outline: number[][][], routes: { lines: number[][][] }[]): { minLon: number; minLat: number; maxLon: number; maxLat: number } | null {
    let minLon = Infinity;
    let minLat = Infinity;
    let maxLon = -Infinity;
    let maxLat = -Infinity;
    const visit = (lon: number, lat: number) => {
        minLon = Math.min(minLon, lon);
        maxLon = Math.max(maxLon, lon);
        minLat = Math.min(minLat, lat);
        maxLat = Math.max(maxLat, lat);
    };
    for (const ring of outline) for (const [lon, lat] of ring) visit(lon, lat);
    for (const route of routes) for (const line of route.lines) for (const [lon, lat] of line) visit(lon, lat);
    if (!Number.isFinite(minLon) || minLon === maxLon || minLat === maxLat) return null;
    return { minLon, minLat, maxLon, maxLat };
}

function spanOf(bounds: { minLon: number; minLat: number; maxLon: number; maxLat: number }) {
    const midLat = (bounds.minLat + bounds.maxLat) / 2;
    const lonFactor = Math.cos(midLat * Math.PI / 180);
    return { lonFactor, xSpan: (bounds.maxLon - bounds.minLon) * lonFactor, ySpan: bounds.maxLat - bounds.minLat };
}

function projector(bounds: { minLon: number; minLat: number; maxLon: number; maxLat: number }, width: number, height: number) {
    const { lonFactor, xSpan, ySpan } = spanOf(bounds);
    const scale = Math.min((width - MAP_PADDING * 2) / xSpan, (height - MAP_PADDING * 2) / ySpan);
    const offsetX = MAP_PADDING + (width - MAP_PADDING * 2 - xSpan * scale) / 2;
    const offsetY = MAP_PADDING + (height - MAP_PADDING * 2 - ySpan * scale) / 2;
    return (lon: number, lat: number): [number, number] => [
        offsetX + (lon - bounds.minLon) * lonFactor * scale,
        offsetY + (bounds.maxLat - lat) * scale,
    ];
}

function toPath(points: number[][], project: (lon: number, lat: number) => [number, number]): string {
    return points.map((point, index) => {
        const [x, y] = project(point[0], point[1]);
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join('');
}

export function concessionedKm(routes: PaintedRoute[], stageById: Map<string, ConcessionStage>): number {
    return routes.flatMap(route => route.segments)
        .filter(segment => segment.tramoId && stageById.get(segment.tramoId) === 'concesionado')
        .reduce((sum, segment) => sum + (segment.km ?? 0), 0);
}

/** Share over the national network total stored in Neon; null when that total is missing. */
export function concessionedShare(routes: PaintedRoute[], stageById: Map<string, ConcessionStage>, networkKm: number | null): number | null {
    return networkKm ? concessionedKm(routes, stageById) / networkKm : null;
}
