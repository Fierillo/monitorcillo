<div align="center">
  <h1>Monitorcillo</h1>
  <p><em>«El precio de la libertad es la eterna vigilancia»</em></p>
  <p><strong>Monitor macroeconómico de la Argentina, actualizado con fuentes oficiales y diseñado para leer datos rápido.</strong></p>

  <p>
    <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
    <img alt="React" src="https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white">
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
    <img alt="Neon" src="https://img.shields.io/badge/Neon-Postgres-00E599?style=for-the-badge&logo=neon&logoColor=001B2E">
    <img alt="Vercel" src="https://img.shields.io/badge/Vercel-Deploy-000000?style=for-the-badge&logo=vercel&logoColor=white">
  </p>

  <p>
    <a href="https://github.com/Fierillo/monitorcillo/actions/workflows/sync.yml">
      <img alt="Sync Data" src="https://img.shields.io/github/actions/workflow/status/Fierillo/monitorcillo/sync.yml?branch=main&label=sync&style=flat-square">
    </a>
    <img alt="pnpm" src="https://img.shields.io/badge/pnpm-11.20.0-F69220?style=flat-square&logo=pnpm&logoColor=white">
    <a href="./LICENSE">
      <img alt="License" src="https://img.shields.io/badge/license-MIT-green?style=flat-square">
    </a>
  </p>
</div>

---

## Qué Es

Monitorcillo consolida indicadores económicos argentinos en una interfaz compacta, cacheada y lista para consultar. Toma datos de BCRA, INDEC, MECON y otras fuentes oficiales, los normaliza con reglas propias del proyecto y publica tablas y gráficos comparables.

## Indicadores

| Indicador | Fuente | Vista |
| --- | --- | --- |
| Base Monetaria Amplia | BCRA e INDEC | Serie mensual normalizada contra PBI real |
| Emisión / Absorción de Pesos | BCRA y MECON | Flujo diario y acumulado |
| Depósitos y préstamos | BCRA e INDEC | Stocks, tasas y morosidad |
| Recaudación tributaria | MECON | % de PBI real mensual y MM12 |
| Inflación (IPC) | INDEC, Equilibra e IPC Online | Variación mensual e interanual |
| Trabajo registrado (SIPA) | Secretaría de Trabajo | Asalariados registrados, desestacionalizado |
| Poder adquisitivo | INDEC, RIPTE y ANSES | Índices reales con mes base seleccionable |
| EMAE | INDEC | Agregado, desestacionalizado, tendencia y sectores MM12 |
| Deuda pública | MECON, BCRA e INDEC | Perfil de compromisos y deuda/PBI |
| Gasto público consolidado | MECON (DGSIAF y APNF) | Primario por nivel de gobierno más intereses (% PBI); 2026 acumulado + anualizado |
| Presupuesto nacional | ONP / datos.gob.ar | Recursos y gastos desagregados por rubro (% PBI) |
| Pobreza | INDEC y UTDT | Serie oficial semestral y nowcast mensual (gráfico interactivo UTDT) |
| Índice de Confianza en el Gobierno | UTDT | Serie mensual general y comparación por mandato |
| Balanza comercial | INDEC | ICA agregado (expo, impo, saldo) y desagregado por rubro/uso |
| Inversiones | MECON y prensa | Proyectos RIGI aprobados y en evaluación |
| Rutas nacionales | DNV | Concesión y estado del pavimento por tramo (carga manual) |

## Stack

| Capa | Tecnología |
| --- | --- |
| App | Next.js 16, React 19, TypeScript |
| UI | Tailwind CSS 4, Recharts, html-to-image |
| Datos | Neon Serverless Postgres |
| Sync | GitHub Actions, scripts Node con `tsx`, `pdf-parse` (UTDT), `tesseract.js` (OCR fallback) |
| Calidad | ESLint, Vitest, typecheck estricto, `pnpm audit` semanal |
| Deploy | Vercel |

## ¿Cómo funciona el sistema?

El sistema tiene cinco flujos principales. En el diagrama general cada uno tiene su color, y abajo se desarrolla con ese mismo color.

```mermaid
flowchart TD
    cron["GitHub Actions<br/>cada 6 h, solo por cron"] --> sync
    local["pnpm sync local"] --> sync

    sync["<b>Sync de fuentes</b><br/>descarga por indicador → tablas crudas (upsert por fecha)<br/>→ normalizadores → tablas normalizadas (se borran y se rearman)"]
    cal["<b>Calendarios y próximas publicaciones</b><br/>publicaciones de las fuentes, calendarios oficiales,<br/>cronograma ICG (OCR) → indicator_publications<br/>→ próxima fecha oficial, o estimada (*)"]
    adm["<b>Carga manual y admin</b><br/>panel /admin: emisión, catálogo y rutas<br/>scripts: inversiones y rutas<br/>presupuesto: cifras fijas en el código"]
    fb["<b>Feedback</b><br/>formulario del visitante → POST /api/feedback<br/>(límites y campo trampa) → feedback<br/>→ lista en el panel admin"]
    cat["<b>Catálogo y sitio</b><br/>armado del catálogo: último dato + próxima fecha<br/>portada (rearma el catálogo) y páginas de indicador<br/>(leen indicators_catalog guardado por el sync)"]

    sync -->|"publicación y último período<br/>(algunos indicadores)"| cal
    sync -->|"calendarios oficiales"| cal
    sync -->|"datos normalizados"| cat
    cal -->|"próxima fecha"| cat
    adm -->|"emisión renormalizada, rutas,<br/>inversiones, catálogo"| cat
    sync -.->|"POST /api/revalidate<br/>si alguna tarea salió bien"| cat
    adm -.->|"revalida"| cat
    fb -.->|"pedidos a implementar"| adm

    classDef sync fill:#bfdbfe,stroke:#1d4ed8,color:#0b1f3a,stroke-width:3px
    classDef cal fill:#bbf7d0,stroke:#15803d,color:#052e16,stroke-width:3px
    classDef cat fill:#fed7aa,stroke:#c2410c,color:#431407,stroke-width:3px
    classDef adm fill:#e9d5ff,stroke:#7e22ce,color:#2e1065,stroke-width:3px
    classDef fb fill:#fecdd3,stroke:#be123c,color:#4c0519,stroke-width:3px
    classDef ext fill:#f3f4f6,stroke:#6b7280,color:#111827
    class sync sync
    class cal cal
    class cat cat
    class adm adm
    class fb fb
    class cron,local ext
```

\* Fecha estimada: la fuente no publica calendario propio.

### 🟦 Sync de fuentes

GitHub Actions corre `pnpm sync` cada 6 horas (solo por cron) y también se puede correr local. Cada indicador tiene su tarea: descarga, combina lo nuevo con lo guardado por fecha y rearma su tabla normalizada. Algunas fuentes prueban varios pasos con `firstUsable`, cada una en su propio orden; si un paso falla, viene vacío o viejo, pasa al siguiente, y si fallan todos queda el resultado más fresco. Al final corre los calendarios oficiales y guarda el catálogo.

```mermaid
flowchart TD
    start["pnpm sync"] --> tasks["runSync: tareas en orden<br/>emisión, EMAE, BMA, depósitos y préstamos,<br/>recaudación, poder adquisitivo, deuda, pobreza,<br/>inflación, ICG, balanza comercial, SIPA,<br/>gasto público, calendarios oficiales"]
    tasks --> fetch["Descarga por indicador"]
    fetch --> chain{"¿La fuente usa firstUsable?<br/>IPC, IPIM, Equilibra,<br/>pobreza UCA, gasto"}
    chain -->|sí| steps["Pasos en el orden de cada fuente<br/>error, vacío o viejo → siguiente<br/>si fallan todos → el más fresco"]
    chain -->|no| single["Camino único de la fuente"]
    steps --> raw
    single --> raw
    raw[("Tablas crudas<br/>upsert por fecha,<br/>solo lo que cambió")] --> normz["Normalizadores"]
    normz --> normalized[("Tablas normalizadas<br/>se borran y se rearman enteras")]
    normalized -.-> note1["Gasto: el año en curso<br/>queda marcado parcial"]
    normalized -.-> note2["Emisión: total y acumulado hasta<br/>el último día con Tesoro<br/>y Otros BCRA publicados"]
    tasks --> catalog["syncIndicatorsCatalog<br/>guarda indicators_catalog"]
    catalog --> rev{"¿Alguna tarea<br/>terminó bien?"}
    rev -->|sí| post["POST /api/revalidate<br/>al sitio de producción"]
    rev -->|no| norev["No revalida"]

    classDef sync fill:#bfdbfe,stroke:#1d4ed8,color:#0b1f3a,stroke-width:2px
    class start,tasks,fetch,chain,steps,single,raw,normz,normalized,note1,note2,catalog,rev,post,norev sync
```

Presupuesto nacional, inversiones y rutas no tienen tarea en el sync: se cargan a mano o salen de cifras fijas en el código (ver «Carga manual y admin»).

### 🟩 Calendarios y próximas publicaciones

La columna «Próxima» sale de `indicator_publications`. Ahí se guardan la última publicación que informa cada fuente, las próximas fechas de los calendarios oficiales y la próxima difusión del ICG, que se lee por OCR del cronograma de la UTDT. Si no hay fecha oficial próxima, se estima a partir de la última publicación o del último dato.

```mermaid
flowchart TD
    tasks["Tareas de indicadores"] -->|"fecha de publicación + último período<br/>(no emisión, BMA ni depósitos)"| pubs
    cals["syncOfficialCalendars<br/>INDEC, BCRA REM,<br/>Tesoro, MECON Hacienda"] -->|"próximas fechas:<br/>id, id#2, id#3"| pubs
    icg["Cronograma de difusión<br/>ICG (UTDT), por OCR"] -->|"guarda icg-next"| pubs
    pubs[("indicator_publications")] --> pick["Para cada id, la próxima<br/>fecha ≥ hoy entre<br/>id, id#2, id#3"]
    pick --> events["Eventos de cada indicador<br/>(specs.ts): oficiales,<br/>estimados o anclados"]
    events --> decide{"¿Hay evento oficial<br/>desde hoy?"}
    decide -->|sí| official["Fecha oficial<br/>(gana siempre)"]
    decide -->|no| estimate["Estimación<br/>última publicación o último dato<br/>+ 1, 3 o 12 meses,<br/>corrida hasta pasar hoy"]
    official --> proxima["Próxima fecha del catálogo"]
    estimate --> proxima
    proxima -.-> star["Las estimadas, y la estimación anclada<br/>a otro calendario oficial (nowcast UTDT<br/>con la canasta del INDEC), llevan *"]

    classDef cal fill:#bbf7d0,stroke:#15803d,color:#052e16,stroke-width:2px
    class tasks,cals,icg,pubs,pick,events,decide,official,estimate,proxima,star cal
```

\* Fecha estimada: la fuente no publica calendario propio.

### 🟧 Catálogo y sitio

La portada rearma el catálogo cada vez que se genera, a partir de las tablas, las publicaciones y la base guardada en `indicators_catalog`. El sync guarda ese catálogo en `indicators_catalog`, y las páginas de indicador leen de ahí los datos de cabecera. Las páginas se regeneran cada 6 horas, o antes si el sync o el admin las revalidan.

```mermaid
flowchart TD
    data[("Tablas crudas<br/>y normalizadas")] --> build
    pubs[("indicator_publications")] --> build
    base[("indicators_catalog<br/>base: nombre, fuente,<br/>categoría")] --> build
    build["buildCurrentIndicatorsCatalog<br/>último dato + próxima fecha"] --> home["Portada: rearma<br/>el catálogo al generarse"]
    build -->|"syncIndicatorsCatalog,<br/>al final del sync"| stored[("indicators_catalog<br/>guardado")]
    stored --> detail["Páginas de indicador<br/>cabecera desde el catálogo guardado,<br/>gráfico desde las tablas"]
    home --> cache["Páginas en caché,<br/>se regeneran cada 6 h"]
    detail --> cache
    syncrev["POST /api/revalidate<br/>del sync"] --> cache
    adminrev["Revalidación<br/>desde el admin"] --> cache

    classDef cat fill:#fed7aa,stroke:#c2410c,color:#431407,stroke-width:2px
    class data,pubs,base,build,home,stored,detail,cache,syncrev,adminrev cat
```

### 🟪 Carga manual y admin

El panel `/admin` pide la contraseña de admin y guarda una cookie de sesión. Desde ahí se cargan los datos manuales de emisión, se edita el catálogo y se editan los tramos de rutas. Inversiones y rutas también se cargan con scripts desde archivos JSON del repo. El presupuesto nacional no se sincroniza ni se carga en la base: sus cifras están escritas en el código.

```mermaid
flowchart TD
    login["Login admin: POST /api/auth<br/>cookie de sesión"] --> panel["Panel /admin"]
    panel --> emi["Emisión: POST /api/data<br/>campos editables: compra de dólares,<br/>TC, BCRA, vencimientos, licitado"]
    emi --> emiraw[("emision cruda<br/>upsert por fecha")]
    emiraw --> emirenorm["Renormaliza emisión"]
    emirenorm --> rev1["Revalida portada y emisión"]
    panel --> cat["Catálogo: POST /api/data<br/>filas editables"]
    cat --> stored[("indicators_catalog")]
    stored --> rev2["Revalida la portada"]
    panel --> rutas["Rutas: POST /api/data<br/>tramos"]
    rutas --> rdb[("tablas de rutas")]
    rdb --> rev3["Revalida portada y rutas"]
    imp2["pnpm import-rutas"] --> rdb
    imp1["pnpm import-inversiones"] --> inv[("tablas de inversiones<br/>upsert")]
    fixed["Presupuesto nacional:<br/>cifras fijas en el código"] --> pdet["Página de presupuesto"]
    rdb --> pages["Páginas de indicador"]
    inv --> pages

    classDef adm fill:#e9d5ff,stroke:#7e22ce,color:#2e1065,stroke-width:2px
    class login,panel,emi,emiraw,emirenorm,rev1,cat,stored,rev2,rutas,rdb,rev3,imp1,imp2,inv,fixed,pdet,pages adm
```

La carga manual de emisión renormaliza, pero no vuelve a guardar `indicators_catalog`: la portada lo recalcula al regenerarse, y la cabecera de la página de emisión espera al próximo sync.

### 🟥 Feedback

El visitante manda feedback desde el sitio. `POST /api/feedback` lo limita por visitante y en total, descarta en silencio lo que cae en el campo trampa y guarda el resto. En el panel admin se marca como implementado o rechazado.

```mermaid
flowchart TD
    visitor["Visitante"] --> form["Formulario de feedback"]
    form --> post["POST /api/feedback"]
    post --> limits{"Límites: 1 cada 5 min por visitante,<br/>20 por hora en total, hasta 4 KB"}
    limits -->|excede| reject["429 o 413"]
    limits -->|dentro del límite| honey{"¿Campo trampa<br/>completo?"}
    honey -->|sí| drop["Responde ok<br/>y no guarda"]
    honey -->|no| valid{"Mensaje de 3 a 500 caracteres<br/>y contexto válido"}
    valid -->|no| bad["400"]
    valid -->|sí| db[("feedback")]
    db --> list["Panel admin:<br/>lista de feedback"]
    list --> patch["PATCH /api/feedback<br/>(con sesión admin)<br/>implementado o rechazado"]

    classDef fb fill:#fecdd3,stroke:#be123c,color:#4c0519,stroke-width:2px
    class visitor,form,post,limits,reject,honey,drop,valid,bad,db,list,patch fb
```

## Estructura

```text
src/
  app/              Next.js App Router, rutas públicas y API
  components/       Tabla principal, gráficos y vistas de indicadores
  lib/catalog/      Construcción del catálogo visible
  lib/db/           Acceso a Neon y mapeo de filas
  lib/emae/         Schema único del dominio EMAE
  lib/normalize/    Normalizadores por indicador
  lib/sync/         Jobs de sincronización y cadena de fuentes
  scripts/          Sync y cargas manuales
  types/            Contratos TypeScript compartidos
```

## Desarrollo

Requisitos:

- Node.js 22.23
- pnpm 11
- Base Neon compatible con `schema.sql`

Instalación:

```bash
pnpm install
cp .env.example .env
```

Variables principales:

| Variable | Uso |
| --- | --- |
| `NEON_URL` | Conexión Postgres serverless |
| `ADMIN_PASSWORD` | Acceso al panel admin (mínimo 16 caracteres) |
| `AUTH_SECRET` | Clave HMAC de la sesión admin, ≥ 32 caracteres (`openssl rand -hex 32`) |

Comandos:

```bash
pnpm dev       # servidor local
pnpm build     # build + typecheck
pnpm lint      # eslint
pnpm test:run  # tests unitarios con coverage
pnpm verify    # tests + typecheck + lint (CI)
pnpm sync      # sincroniza fuentes oficiales
pnpm import-inversiones  # carga manual de RIGI
pnpm import-rutas        # carga manual de rutas (DNV)
```

## Pendientes

- Agregar gráfico de reservas netas.
- Inversiones: flujo anual de los planes RIGI por sector (2024–2031, millones de USD).
- Balanza de pagos: junto a la balanza comercial, sumar las demás cuentas (cuenta corriente, cuenta financiera y cuenta capital), pedido por feedback.

## Deploy

El proyecto está preparado para Vercel. La sincronización automática corre con GitHub Actions cada 6 horas y requiere `NEON_URL` configurado como secret del repositorio. Cada push y PR corre `pnpm verify`.

Antes de publicar:

```bash
pnpm verify && pnpm build
```
