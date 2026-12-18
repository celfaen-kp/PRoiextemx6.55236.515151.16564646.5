-- =============================================================================
-- Sysefen · Etapa 153 · El asistente de la oficina
--
-- POR QUÉ (Enzo, 18 dic 2026):
--   «¿Cómo incluimos una IA dentro para hablarle y que haga lo que le pidamos
--   dentro, menos modificar la app, el código y tal: solo agendar tareas, hacer
--   presupuestos, buscar clientes, direcciones…?» Fase 1: consultar y organizar.
--
--   La función `asistente` habla con Claude y le da una lista cerrada de
--   acciones. Aquí se guarda:
--   · la conversación en curso de cada persona (para seguir el hilo y para que
--     lo que queda «pendiente de confirmar» no dependa del navegador);
--   · el registro de lo que el asistente ha escrito o se le ha cancelado:
--     quién lo pidió, qué y cuándo.
--   Las dos tablas solo las toca la función (clave del servidor): desde la app
--   no se leen ni se escriben.
--
-- Idempotente. No toca ningún dato.
-- =============================================================================

begin;

create table if not exists public.asistente_conversaciones (
  id             uuid primary key default gen_random_uuid(),
  empleado_id    uuid not null references public.empleados(id) on delete cascade,
  -- El hilo, en texto (JSON) y no en jsonb: se le devuelve a Claude tal cual
  -- lo dio, sin que la base le reordene las claves.
  mensajes       text not null default '[]',
  -- Lo que está esperando el «Confirmar» de la persona.
  pendiente      jsonb,
  -- La huella de las instrucciones y las herramientas con que se abrió: si la
  -- función cambia, la conversación empieza de cero.
  version        text,
  -- Sube en cada petición: dos a la vez sobre la misma conversación no pasan.
  turno          integer not null default 0,
  tokens_entrada bigint not null default 0,
  tokens_salida  bigint not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists asistente_conversaciones_emp_idx on public.asistente_conversaciones (empleado_id, updated_at desc);
comment on table public.asistente_conversaciones is 'El hilo de cada conversación con el asistente. Las de más de 60 días las borra la función.';

create table if not exists public.asistente_acciones (
  id              uuid primary key default gen_random_uuid(),
  conversacion_id uuid references public.asistente_conversaciones(id) on delete set null,
  empleado_id     uuid references public.empleados(id) on delete set null,
  at              timestamptz not null default now(),
  herramienta     text not null,
  resumen         text,
  entrada         jsonb,
  confirmada      boolean not null,
  resultado       text
);
create index if not exists asistente_acciones_at_idx on public.asistente_acciones (at desc);
comment on table public.asistente_acciones is 'Lo que el asistente ha escrito (confirmada) o se le ha cancelado: quién lo pidió, qué y cuándo.';

-- Sin políticas: con la seguridad por filas puesta, desde la app no se ve nada.
alter table public.asistente_conversaciones enable row level security;
alter table public.asistente_acciones enable row level security;

commit;

-- =============================================================================
-- COMPROBACIÓN
--   select a.at, e.nombre, a.herramienta, a.confirmada, a.resumen, a.resultado
--     from public.asistente_acciones a left join public.empleados e on e.id = a.empleado_id order by a.at desc limit 30;
--   select e.nombre, count(*) as conversaciones, sum(c.tokens_entrada) as entrada, sum(c.tokens_salida) as salida
--     from public.asistente_conversaciones c join public.empleados e on e.id = c.empleado_id group by 1;
-- =============================================================================
