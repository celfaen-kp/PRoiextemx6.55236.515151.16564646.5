-- =============================================================================
-- Sysefen · Etapa 157 · Correo a clientes por fases
--
-- POR QUÉ (Enzo, 23 dic 2026):
--   «Necesito enviar un correo a cada cliente nuevo, hasta los pendientes de
--   enviar presupuesto; a los que se les envió y lo que sea les mandaremos otro
--   de saludo. Creamos primero el de los nuevos; los que no tengan email en su
--   ficha quedan excluidos.»
--
--   Desde la pantalla de Clientes se elige a qué fases del tablero se escribe,
--   se revisa el texto y se envía (función `correo-clientes`). Aquí va:
--
--   · `correos_clientes`: un apunte por correo que sale (o que falla), con el
--     asunto y el texto tal como se mandaron. Sirve de registro y para NO
--     repetir: a un cliente no se le manda dos veces un correo con el mismo
--     asunto. Lo escribe solo la función; lo leen Presupuestos y Administración.
--
--   · `clientes_cache.sin_correos`: el cliente que pide no recibir más correos
--     de este tipo. Se marca en su ficha y la función le salta siempre. No
--     afecta a los correos de su cita ni de su presupuesto.
--
-- Al juntar dos fichas (`fusionar_clientes`), los apuntes de la que se quita se
-- van con ella: no se pasan a la que queda.
--
-- Idempotente. No toca ningún dato.
-- =============================================================================

begin;

alter table public.clientes_cache add column if not exists sin_correos boolean not null default false;
comment on column public.clientes_cache.sin_correos is
  'El cliente ha pedido no recibir correos de saludo o comerciales (pantalla «Correo a clientes»). No afecta a los de su cita ni su presupuesto.';

create table if not exists public.correos_clientes (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.clientes_cache(id) on delete cascade,
  email       text not null,
  asunto      text not null,
  mensaje     text not null,
  estado      text not null check (estado in ('enviado', 'error')),
  error       text,
  enviado_por uuid references public.empleados(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists correos_clientes_cliente_idx on public.correos_clientes (cliente_id, created_at desc);
create index if not exists correos_clientes_asunto_idx on public.correos_clientes (asunto);

alter table public.correos_clientes enable row level security;

drop policy if exists correos_clientes_ver on public.correos_clientes;
create policy correos_clientes_ver on public.correos_clientes
  for select to authenticated using (public.es_motor());
-- Sin políticas de escritura: solo escribe la función, con la clave de servicio.

comment on table public.correos_clientes is
  'Correos mandados a clientes desde la pantalla «Correo a clientes» (función correo-clientes). Uno por cliente y envío.';

commit;
