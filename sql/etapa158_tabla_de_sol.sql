-- =============================================================================
-- Sysefen · etapa 158 · la tabla de sol del estudio solar
--
-- Enzo, 23-12-2026: «empieza por la tabla de sol». El estudio solar saca la
-- producción de PVGIS (Comisión Europea, JRC), que es un servicio de fuera: el
-- 23-12-2026 estuvo caído y el estudio se quedaba sin producción, sin ahorro y
-- sin gráficos. Esta tabla guarda lo que PVGIS da en una rejilla de puntos de
-- Baleares, para calcular con ello cuando no conteste.
--
--   sol_tabla   un punto por fila:
--     · planos    kWh por kWp de cada mes para una rejilla de inclinaciones y
--                 orientaciones (PVcalc): { inc: […], az: […], mes: { 'inc_az': [12] } }
--     · directa,  radiación directa y difusa sobre el suelo, hora a hora (8760
--       difusa    horas UTC, W/m²) del año `anio` (seriescalc con componentes);
--                 `minuto` es el minuto de cada hora al que PVGIS da el dato
--
-- La llena herramientas/sol/cargar-tabla.py desde el Mac (unos miles de
-- consultas a PVGIS, una sola vez). La lee solo la función estudio-solar, con la
-- clave de servicio, y solo si PVGIS no contesta y la caché no tiene el plano.
--
-- Deshacer:
--   drop table if exists public.sol_tabla;
-- =============================================================================

create table if not exists public.sol_tabla (
  punto        text primary key,
  lat          double precision not null,
  lng          double precision not null,
  perdidas_pct numeric not null default 14,
  planos       jsonb not null,
  anio         integer,
  minuto       integer,
  directa      jsonb,
  difusa       jsonb,
  fuente       text,
  cargado_at   timestamptz not null default now()
);
comment on table public.sol_tabla is 'Tabla de sol de reserva del estudio solar: lo que PVGIS da en una rejilla de puntos de Baleares, para cuando PVGIS no contesta (etapa 158).';

-- Sin políticas: solo entra la función estudio-solar con la clave de servicio.
alter table public.sol_tabla enable row level security;
