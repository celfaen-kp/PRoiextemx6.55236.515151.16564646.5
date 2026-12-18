-- =============================================================================
-- Sysefen · Etapa 152 · Tareas de la oficina
--
-- POR QUÉ (Enzo, 18 dic 2026):
--   «Quiero un apartado de tareas, donde pueda anotar lo que se pone en el
--   contacto como aplazado, o cualquier cosa que comentemos en reuniones
--   anotarlo ahí, como un calendario… y poder designarlo como visita,
--   presupuesto, cosas pendientes, materiales, obras… algo general para
--   organizarnos.» Y después: «al tocarla, que lleve a la ficha del cliente o
--   al presupuesto mismo: enlazar algo con algo».
--
--   Una tabla `tareas`: qué hay que hacer, de qué tipo, para cuándo, de quién
--   es y a qué va enlazada (cliente, presupuesto, obra). Los aplazados y las
--   próximas acciones de los clientes NO se copian aquí: la app los enseña
--   juntos leyéndolos de la ficha del cliente, para que no haya dos sitios.
--
--   Las ven y las tocan Presupuestos y Administración (es_motor()).
--
-- Idempotente. No toca ningún dato.
-- =============================================================================

begin;

create table if not exists public.tareas (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (length(btrim(titulo)) > 0),
  notas          text,
  tipo           text not null default 'pendiente'
                 check (tipo in ('pendiente', 'visita', 'presupuesto', 'material', 'obra')),
  fecha          date,
  para           uuid references public.empleados(id) on delete set null,
  cliente_id     uuid references public.clientes_cache(id) on delete set null,
  presupuesto_id uuid references public.presupuestos(id) on delete set null,
  obra_id        uuid references public.obras(id) on delete set null,
  hecha_at       timestamptz,
  hecha_por      uuid references public.empleados(id) on delete set null,
  creada_por     uuid default public.empleado_id_actual() references public.empleados(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table  public.tareas is 'Tareas de la oficina: lo que hay que hacer, para cuándo, de quién y a qué va enlazado.';
comment on column public.tareas.fecha is 'Para cuándo. Null = sin fecha.';
comment on column public.tareas.para is 'De quién es. Null = de todos.';
comment on column public.tareas.hecha_at is 'Cuándo se dio por hecha. Null = pendiente.';

create index if not exists tareas_pendientes_idx on public.tareas (fecha) where hecha_at is null;
create index if not exists tareas_cliente_idx on public.tareas (cliente_id) where cliente_id is not null;
create index if not exists tareas_presupuesto_idx on public.tareas (presupuesto_id) where presupuesto_id is not null;
create index if not exists tareas_obra_idx on public.tareas (obra_id) where obra_id is not null;

create or replace function public.tareas_tocada() returns trigger
language plpgsql set search_path to 'public' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists tareas_tocada on public.tareas;
create trigger tareas_tocada before update on public.tareas
  for each row execute function public.tareas_tocada();

alter table public.tareas enable row level security;
drop policy if exists tareas_oficina on public.tareas;
create policy tareas_oficina on public.tareas
  for all to authenticated
  using (public.es_motor()) with check (public.es_motor());

-- Al juntar dos fichas de cliente (etapa 111), las tareas de la que se quita pasan
-- a la que se queda, como sus citas o sus presupuestos. Se añade la tabla a la lista
-- de la función sin reescribirla entera.
do $$
declare def text;
begin
  select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'fusionar_clientes';
  if def is not null and position('''tareas''' in def) = 0 and position('''listas_compra'']' in def) > 0 then
    execute replace(def, '''listas_compra'']', '''listas_compra'', ''tareas'']');
  end if;
end $$;

commit;

-- =============================================================================
-- COMPROBACIÓN
--   select t.fecha, t.tipo, t.titulo, e.nombre as para, t.hecha_at is not null as hecha
--     from public.tareas t left join public.empleados e on e.id = t.para order by t.fecha nulls last;
--   select position('''tareas''' in pg_get_functiondef('public.fusionar_clientes(uuid,uuid)'::regprocedure)) > 0;
-- =============================================================================
