-- =============================================================================
-- Sysefen · etapa 142 · Estudio solar (Enzo, 3-12-2026)
--
-- «Quiero que tengamos la opción de hacer el estudio solar en otra pestaña de la
-- app en usuarios de presupuestos.»
--
-- Dos tablas:
--   · estudios_solares: cada estudio, con el tejado dibujado (faldones, obstáculos,
--     paneles quitados a mano), el panel y el inversor elegidos, y lo último que
--     calculó el servidor (strings y producción). El dibujo va entero en `datos`.
--   · pvgis_cache: lo que rinde 1 kWp en un punto con una inclinación y una
--     orientación, según PVGIS. Se guarda para no pedirlo dos veces (PVGIS limita
--     las peticiones). Solo la toca la función `estudio-solar`.
--
-- QUIÉN: presupuestos y Administración (es_motor()), como el resto del motor.
-- Se puede ejecutar más de una vez.
-- =============================================================================

create table if not exists public.estudios_solares (
  id uuid primary key default gen_random_uuid(),
  nombre text not null default '',
  cliente_id uuid references public.clientes_cache(id) on delete set null,
  direccion text,
  lat double precision,
  lng double precision,
  datos jsonb not null default '{}'::jsonb,
  resultado jsonb,
  n_paneles integer,
  kwp numeric,
  kwh_anual numeric,
  creado_por uuid references public.empleados(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.estudios_solares is 'Estudios solares de la app: el tejado dibujado sobre la ortofoto, los paneles colocados, los strings y la producción.';
comment on column public.estudios_solares.datos is 'El dibujo entero: faldones (puntos, tipo, inclinación, azimut, márgenes, obstáculos, paneles quitados), panel, inversor y fases.';
comment on column public.estudios_solares.resultado is 'Lo último que devolvió la función estudio-solar (strings y producción), con la firma del tejado con que se calculó.';
create index if not exists estudios_solares_cliente on public.estudios_solares (cliente_id);
create index if not exists estudios_solares_recientes on public.estudios_solares (updated_at desc);

alter table public.estudios_solares enable row level security;
drop policy if exists estudios_solares_motor on public.estudios_solares;
create policy estudios_solares_motor on public.estudios_solares
  for all to authenticated using (public.es_motor()) with check (public.es_motor());

create table if not exists public.pvgis_cache (
  clave text primary key,
  lat numeric not null,
  lng numeric not null,
  inclinacion integer not null,
  azimut integer not null,
  perdidas_pct numeric not null,
  kwh_kwp numeric not null,
  mensual jsonb,
  created_at timestamptz not null default now()
);
comment on table public.pvgis_cache is 'Caché de PVGIS (JRC): kWh al año por kWp en un punto, con una inclinación, un azimut y unas pérdidas. La escribe la función estudio-solar.';
alter table public.pvgis_cache enable row level security;
-- Sin políticas: solo entra la función, con la clave del servidor.
