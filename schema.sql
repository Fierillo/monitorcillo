-- ============================================
-- MONITORCILLO - NEON SCHEMA
-- ============================================

-- ============================================
-- CATALOG (indicadores)
-- ============================================
CREATE TABLE IF NOT EXISTS indicators_catalog (
    id VARCHAR(50) PRIMARY KEY,
    indicador VARCHAR(255),
    referencia TEXT,
    dato VARCHAR(50),
    fecha VARCHAR(20),
    fuente VARCHAR(100),
    trend VARCHAR(20),
    category VARCHAR(50),
    has_details BOOLEAN DEFAULT false,
    source_url TEXT,
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS feedback (
    id BIGSERIAL PRIMARY KEY,
    message VARCHAR(500) NOT NULL,
    surface VARCHAR(30) NOT NULL,
    path VARCHAR(200) NOT NULL,
    metric_id VARCHAR(100),
    metric_title VARCHAR(255),
    chart_title VARCHAR(255),
    view_id VARCHAR(100),
    view_title VARCHAR(255),
    mode_id VARCHAR(100),
    mode_title VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at DESC);

-- ============================================
-- EMISION (diaria)
-- ============================================
CREATE TABLE IF NOT EXISTS emision_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    compra_dolares DECIMAL,
    tc DECIMAL,
    bcra DECIMAL,
    vencimientos DECIMAL DEFAULT 0,
    licitado DECIMAL DEFAULT 0,
    tesoro DECIMAL, -- BCRA vars. 48-51 summed: monetary effect of the Treasury's operations with the BCRA
    otros_bcra DECIMAL, -- BCRA var. 59: monetary effect of the BCRA's other operations (OMAs, BOPREAL, repos, expenses...)
    encajes DECIMAL, -- BCRA var. 19: deposits of financial institutions in their current account at the BCRA (bank reserves), a daily stock
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emision_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    bcra DECIMAL,
    tc DECIMAL,
    compra_dolares DECIMAL,
    vencimientos DECIMAL,
    licitado DECIMAL,
    licitaciones DECIMAL,
    tesoro DECIMAL,
    efecto_tesoro DECIMAL, -- tesoro minus the auctions settled that day; NULL while BCRA has not published it
    otros_bcra DECIMAL, -- BCRA var. 59; NULL while BCRA has not published it
    total DECIMAL,
    acumulado DECIMAL,
    encajes DECIMAL, -- BCRA var. 19: bank reserves stock; NULL while BCRA has not published it
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- EMAE (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS emae_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    emae DECIMAL,
    emae_desestacionalizado DECIMAL,
    emae_tendencia DECIMAL,
    agro DECIMAL,
    pesca DECIMAL,
    mineria DECIMAL,
    industria DECIMAL,
    energia DECIMAL,
    construccion DECIMAL,
    comercio DECIMAL,
    hoteles DECIMAL,
    transporte DECIMAL,
    finanzas DECIMAL,
    inmobiliarias DECIMAL,
    administracion_publica DECIMAL,
    ensenanza DECIMAL,
    salud DECIMAL,
    otros_servicios DECIMAL,
    impuestos DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emae_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    emae DECIMAL,
    emae_desestacionalizado DECIMAL,
    emae_tendencia DECIMAL,
    agro_mm12 DECIMAL,
    pesca_mm12 DECIMAL,
    mineria_mm12 DECIMAL,
    industria_mm12 DECIMAL,
    energia_mm12 DECIMAL,
    construccion_mm12 DECIMAL,
    comercio_mm12 DECIMAL,
    hoteles_mm12 DECIMAL,
    transporte_mm12 DECIMAL,
    finanzas_mm12 DECIMAL,
    inmobiliarias_mm12 DECIMAL,
    administracion_publica_mm12 DECIMAL,
    ensenanza_mm12 DECIMAL,
    salud_mm12 DECIMAL,
    otros_servicios_mm12 DECIMAL,
    impuestos_mm12 DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- BMA (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS bma_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    base_monetaria DECIMAL,
    pases DECIMAL,
    leliq DECIMAL,
    lefi DECIMAL,
    otros DECIMAL,
    depositos_tesoro DECIMAL,
    pbi_trimestral DECIMAL,
    emae_desestacionalizado DECIMAL,
    ipc_nucleo DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bma_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    base_monetaria DECIMAL,
    pasivos_remunerados DECIMAL,
    depositos_tesoro DECIMAL,
    bma_amplia DECIMAL,
    base_monetaria_millones DECIMAL,
    pasivos_remunerados_millones DECIMAL,
    depositos_tesoro_millones DECIMAL,
    bma_amplia_millones DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- DEPOSITOS Y PRESTAMOS (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS depositos_prestamos_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    depositos_pesos DECIMAL,
    depositos_usd DECIMAL,
    prestamos_pesos DECIMAL,
    prestamos_usd DECIMAL,
    depositos_publicos_pesos DECIMAL,
    depositos_publicos_usd DECIMAL,
    prestamos_publicos_pesos DECIMAL,
    prestamos_publicos_usd DECIMAL,
    tc DECIMAL,
    pbi_trimestral DECIMAL,
    emae_desestacionalizado DECIMAL,
    ipc_nucleo DECIMAL,
    mora_irregular_pct DECIMAL,
    mora_incobrable_pct DECIMAL,
    mora_irregular_total_pct DECIMAL,
    mora_familias_pct DECIMAL,
    mora_empresas_pct DECIMAL,
    mora_pnfc_hasta_29_pct DECIMAL,
    mora_pnfc_de_30_a_64_pct DECIMAL,
    mora_pnfc_desde_65_pct DECIMAL,
    mora_pnfc_cooperativas_pct DECIMAL,
    mora_pnfc_fintech_pct DECIMAL,
    mora_pnfc_leasing_factoring_pct DECIMAL,
    mora_pnfc_otras_cadenas_pct DECIMAL,
    mora_pnfc_otras_tarjetas_pct DECIMAL,
    mora_pnfc_resto_pct DECIMAL,
    mora_pnfc_electrodomesticos_pct DECIMAL,
    mora_pnfc_tarjetas_pct DECIMAL,
    mora_pnfc_personales_pct DECIMAL,
    mora_pnfc_otras_asistencias_pct DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS depositos_prestamos_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    depositos_pesos_pbi DECIMAL,
    depositos_usd_pbi DECIMAL,
    depositos_total_pbi DECIMAL,
    prestamos_pesos_pbi DECIMAL,
    prestamos_usd_pbi DECIMAL,
    prestamos_total_pbi DECIMAL,
    depositos_pesos_constantes DECIMAL,
    depositos_usd_constantes DECIMAL,
    prestamos_pesos_constantes DECIMAL,
    prestamos_usd_constantes DECIMAL,
    depositos_publicos_pesos_pbi DECIMAL,
    depositos_publicos_usd_pbi DECIMAL,
    prestamos_publicos_pesos_pbi DECIMAL,
    prestamos_publicos_usd_pbi DECIMAL,
    depositos_publicos_pesos_constantes DECIMAL,
    depositos_publicos_usd_constantes DECIMAL,
    prestamos_publicos_pesos_constantes DECIMAL,
    prestamos_publicos_usd_constantes DECIMAL,
    mora_irregular_pct DECIMAL,
    mora_incobrable_pct DECIMAL,
    mora_total_irregular_pct DECIMAL,
    mora_familias_pct DECIMAL,
    mora_empresas_pct DECIMAL,
    mora_pnfc_hasta_29_pct DECIMAL,
    mora_pnfc_de_30_a_64_pct DECIMAL,
    mora_pnfc_desde_65_pct DECIMAL,
    mora_pnfc_cooperativas_pct DECIMAL,
    mora_pnfc_fintech_pct DECIMAL,
    mora_pnfc_leasing_factoring_pct DECIMAL,
    mora_pnfc_otras_cadenas_pct DECIMAL,
    mora_pnfc_otras_tarjetas_pct DECIMAL,
    mora_pnfc_resto_pct DECIMAL,
    mora_pnfc_electrodomesticos_pct DECIMAL,
    mora_pnfc_tarjetas_pct DECIMAL,
    mora_pnfc_personales_pct DECIMAL,
    mora_pnfc_otras_asistencias_pct DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- RECAUDACION (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS recaudacion_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    mes VARCHAR(2),
    year INTEGER,
    recaudacion_total DECIMAL,
    iva DECIMAL,
    ganancias DECIMAL,
    aportes_personales DECIMAL,
    contribuciones_patronales DECIMAL,
    pbi_trimestral DECIMAL,
    emae_desestacionalizado DECIMAL,
    ipc_nucleo DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recaudacion_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    mes VARCHAR(2),
    year INTEGER,
    pct_pbi DECIMAL,
    pct_pbi_mm12 DECIMAL,
    iva_pct_pbi DECIMAL,
    iva_pct_pbi_mm12 DECIMAL,
    ganancias_pct_pbi DECIMAL,
    ganancias_pct_pbi_mm12 DECIMAL,
    aportes_personales_pct_pbi DECIMAL,
    aportes_personales_pct_pbi_mm12 DECIMAL,
    contribuciones_patronales_pct_pbi DECIMAL,
    contribuciones_patronales_pct_pbi_mm12 DECIMAL,
    otros_pct_pbi DECIMAL,
    otros_pct_pbi_mm12 DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- PODER ADQUISITIVO (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS poder_adquisitivo_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    ipc_nucleo DECIMAL,
    salario_registrado DECIMAL,
    salario_no_registrado DECIMAL,
    salario_privado DECIMAL,
    salario_publico DECIMAL,
    ripte DECIMAL,
    jubilacion_minima DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS poder_adquisitivo_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    blanco DECIMAL,
    negro DECIMAL,
    privado DECIMAL,
    publico DECIMAL,
    ripte DECIMAL,
    jubilacion DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- DEUDA PUBLICA (perfil de compromisos)
-- ============================================
CREATE TABLE IF NOT EXISTS deuda_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    nacion DECIMAL,
    pagos DECIMAL,
    tc DECIMAL,
    ipc_nucleo DECIMAL,
    pbi_trimestral DECIMAL,
    emae_desestacionalizado DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deuda_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    nacion DECIMAL,
    pagos DECIMAL,
    acumulado DECIMAL,
    total DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- POBREZA (semestral)
-- ============================================
CREATE TABLE IF NOT EXISTS pobreza_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    pobreza_indec DECIMAL,
    pobreza_utdt DECIMAL,
    pobreza_utdt_first_quarter DECIMAL,
    pobreza_utdt_second_quarter DECIMAL,
    pobreza_utdt_lower DECIMAL,
    pobreza_utdt_upper DECIMAL,
    pobreza_utdt_proyectada DECIMAL,
    pobreza_utdt_proyectada_lower DECIMAL,
    pobreza_utdt_proyectada_upper DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pobreza_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    pobreza_indec DECIMAL,
    pobreza_utdt DECIMAL,
    pobreza_utdt_lower DECIMAL,
    pobreza_utdt_upper DECIMAL,
    pobreza_utdt_proyectada DECIMAL,
    pobreza_utdt_proyectada_lower DECIMAL,
    pobreza_utdt_proyectada_upper DECIMAL,
    pobreza DECIMAL,
    preliminar BOOLEAN DEFAULT false,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- INFLACION (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS inflacion_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    ipc_indec_general DECIMAL,
    ipc_indec_nucleo DECIMAL,
    ipc_equilibra DECIMAL,
    ipc_online DECIMAL,
    rem DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inflacion_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    ipc_indec DECIMAL,
    ipc_nucleo_indec DECIMAL,
    ipc_equilibra DECIMAL,
    ipc_online DECIMAL,
    rem DECIMAL,
    ipc DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- INDICE DE CONFIANZA EN EL GOBIERNO (mensual)
-- ============================================
CREATE TABLE IF NOT EXISTS icg_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    icg DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS icg_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    icg DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- BALANZA COMERCIAL (mensual, INDEC ICA)
-- ============================================
CREATE TABLE IF NOT EXISTS balanza_raw (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    exportaciones DECIMAL,
    importaciones DECIMAL,
    saldo DECIMAL,
    expo_pp DECIMAL,
    expo_moa DECIMAL,
    expo_moi DECIMAL,
    expo_combustibles DECIMAL,
    impo_bienes_capital DECIMAL,
    impo_bienes_intermedios DECIMAL,
    impo_combustibles DECIMAL,
    impo_piezas DECIMAL,
    impo_bienes_consumo DECIMAL,
    impo_vehiculos DECIMAL,
    impo_resto DECIMAL,
    pbi_trimestral DECIMAL,
    tc DECIMAL,
    ipc_nucleo DECIMAL,
    pbi_usd DECIMAL,
    fetched_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS balanza_normalized (
    id SERIAL PRIMARY KEY,
    fecha DATE UNIQUE NOT NULL,
    exportaciones DECIMAL,
    importaciones DECIMAL,
    saldo DECIMAL,
    expo_pp DECIMAL,
    expo_moa DECIMAL,
    expo_moi DECIMAL,
    expo_combustibles DECIMAL,
    impo_bienes_capital DECIMAL,
    impo_bienes_intermedios DECIMAL,
    impo_combustibles DECIMAL,
    impo_piezas DECIMAL,
    impo_bienes_consumo DECIMAL,
    impo_vehiculos DECIMAL,
    impo_resto DECIMAL,
    pbi DECIMAL,
    tc DECIMAL,
    ipc_nucleo DECIMAL,
    pbi_usd DECIMAL,
    last_update TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_indicators_catalog_id ON indicators_catalog(id);
CREATE INDEX IF NOT EXISTS idx_emision_fecha ON emision_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_emae_fecha ON emae_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_bma_fecha ON bma_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_depositos_prestamos_fecha ON depositos_prestamos_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_recaudacion_fecha ON recaudacion_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_poder_fecha ON poder_adquisitivo_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_deuda_fecha ON deuda_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_pobreza_fecha ON pobreza_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_inflacion_fecha ON inflacion_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_icg_fecha ON icg_raw(fecha);
CREATE INDEX IF NOT EXISTS idx_balanza_fecha ON balanza_raw(fecha);

-- ============================================
-- MANUAL OVERRIDES (datos manuales que prevalecen sobre API)
-- ============================================
CREATE TABLE IF NOT EXISTS manual_overrides (
    id SERIAL PRIMARY KEY,
    category VARCHAR(50) NOT NULL,  -- 'otros' o 'tesoro'
    month VARCHAR(7) NOT NULL,       -- formato 'YYYY-MM'
    value DECIMAL NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(category, month)
);

CREATE INDEX IF NOT EXISTS idx_manual_overrides_month ON manual_overrides(month);

-- ============================================
-- INDICATOR PUBLICATIONS (fechas de publicación oficial)
-- ============================================
CREATE TABLE IF NOT EXISTS indicator_publications (
    id VARCHAR(50) PRIMARY KEY,
    published_at DATE NOT NULL,
    period_date DATE,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- RATE LIMITS (durable API throttling)
-- ============================================
CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_time TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_time ON rate_limits(reset_time);

-- ============================================
-- RUTAS NACIONALES (tramos cargados a mano)
-- ============================================
CREATE TABLE IF NOT EXISTS rutas_tramos (
    id VARCHAR(64) PRIMARY KEY,
    nombre VARCHAR(255) NOT NULL,
    rutas TEXT NOT NULL,
    km DECIMAL,
    concesionaria VARCHAR(255) NOT NULL DEFAULT '',
    fecha_toma_posesion DATE,
    obras_iniciales_pct DECIMAL,
    fecha_habilitacion_tarifa DATE,
    etapa VARCHAR(32) NOT NULL,
    pavimento VARCHAR(32) NOT NULL DEFAULT 'sin-dato',
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Admin sessions revoked on logout (also created lazily by src/lib/auth-revocation.ts)
CREATE TABLE IF NOT EXISTS revoked_auth_tokens (
    nonce TEXT PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL
);
