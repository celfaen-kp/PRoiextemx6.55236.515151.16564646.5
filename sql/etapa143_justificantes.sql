-- =============================================================================
-- Sysefen · Etapa 143 · Certificado médico en la planilla de horas
--
-- Enzo, 4-12-2026: «quiero poder adjuntar certificado médico en las planillas de
-- horas, un + o algo al lado del día u horas, que puedan adjuntarlo el mismo
-- empleado o desde admin».
--
-- QUÉ SE MONTA:
--   - Un bucket PRIVADO `justificantes` para los archivos (foto o PDF, 10 MB).
--   - La tabla `justificantes`: de quién es, de qué día, dónde está el archivo,
--     quién lo subió y cuándo lo vio Administración.
--
-- PERMISOS. Un certificado médico es un dato de salud: se acota más que el resto.
--   - Ver:    la propia persona y Administración. Los jefes de obra NO (sí ven la
--             marca de «Baja» del día, como hasta ahora, pero no el papel).
--   - Subir:  la propia persona (a sus días) y Administración (a los de cualquiera).
--   - Borrar: Administración siempre; la persona, solo lo que subió ella y mientras
--             Administración no lo haya visto (para corregir un archivo equivocado).
--   - «Visto»: lo marca la app cuando Administración abre el archivo.
--   Los archivos van en `<empleado_id>/<fecha>/…` y los permisos del almacén miran
--   esa primera carpeta: nadie puede leer ni escribir en la carpeta de otro.
--
-- Idempotente y no destructivo.
-- =============================================================================

begin;

-- 1 · Almacén privado, solo fotos y PDF, 10 MB por archivo -----------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('justificantes', 'justificantes', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2 · Tabla ----------------------------------------------------------------------
create table if not exists public.justificantes (
  id          uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  fecha       date not null,                       -- el día de la planilla al que se adjunta
  ruta        text not null unique,                -- ruta dentro del bucket `justificantes`
  nombre      text,                                -- nombre original del archivo
  mime        text,
  bytes       integer,
  es_imagen   boolean not null default true,
  subido_por  uuid references public.empleados(id) on delete set null,
  creado_en   timestamptz not null default now(),
  visto_en    timestamptz,                         -- cuándo lo abrió Administración
  visto_por   uuid references public.empleados(id) on delete set null,
  -- La fila solo puede apuntar a un archivo de la carpeta de esa persona.
  constraint justificantes_ruta_chk check (ruta like empleado_id::text || '/%')
);
comment on table public.justificantes is 'Certificados médicos y justificantes adjuntos a un día de la planilla de horas. Dato de salud: solo los ven la propia persona y Administración.';

create index if not exists justificantes_emp_fecha_idx on public.justificantes (empleado_id, fecha);

alter table public.justificantes enable row level security;
-- Nadie sin sesión tiene nada que hacer aquí (las políticas ya lo impiden; esto quita además el permiso de tabla).
revoke all on public.justificantes from anon;

drop policy if exists justificantes_select on public.justificantes;
create policy justificantes_select on public.justificantes
  for select to authenticated
  using (public.es_admin() or empleado_id = public.empleado_id_actual());

-- Quien sube queda apuntado de verdad (no se puede subir «en nombre de» otro) y
-- nadie nace ya visto.
drop policy if exists justificantes_insert on public.justificantes;
create policy justificantes_insert on public.justificantes
  for insert to authenticated
  with check ((public.es_admin() or empleado_id = public.empleado_id_actual())
              and subido_por = public.empleado_id_actual()
              and visto_en is null and visto_por is null);

-- Solo Administración toca una fila ya creada (para marcarla como vista).
drop policy if exists justificantes_update on public.justificantes;
create policy justificantes_update on public.justificantes
  for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists justificantes_delete on public.justificantes;
create policy justificantes_delete on public.justificantes
  for delete to authenticated
  using (public.es_admin()
         or (empleado_id = public.empleado_id_actual() and subido_por = public.empleado_id_actual() and visto_en is null));

-- 3 · Permisos sobre los archivos ---------------------------------------------------
drop policy if exists justificantes_archivos_select on storage.objects;
create policy justificantes_archivos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'justificantes'
         and (public.es_admin() or (storage.foldername(name))[1] = public.empleado_id_actual()::text));

drop policy if exists justificantes_archivos_insert on storage.objects;
create policy justificantes_archivos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'justificantes'
              and (public.es_admin() or (storage.foldername(name))[1] = public.empleado_id_actual()::text));

-- La persona puede borrar un archivo de su carpeta mientras no haya una fila ya
-- vista por Administración que apunte a él.
drop policy if exists justificantes_archivos_delete on storage.objects;
create policy justificantes_archivos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'justificantes'
         and (public.es_admin()
              or ((storage.foldername(name))[1] = public.empleado_id_actual()::text
                  and not exists (select 1 from public.justificantes j where j.ruta = objects.name and j.visto_en is not null))));

commit;

-- Comprobación rápida (opcional):
--   select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'justificantes';
--   select policyname, cmd from pg_policies where policyname like 'justificantes%' order by 1;
