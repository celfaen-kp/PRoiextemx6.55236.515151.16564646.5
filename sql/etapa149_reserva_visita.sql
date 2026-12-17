-- =============================================================================
-- Etapa 149 · El cliente reserva él mismo la visita técnica (Ramón, 15-12-2026)
--
-- «La reserva de cita de los leads se hace en la app, no con Google Calendar ni
-- con Teamleader.» La oficina virtual pide un enlace para un cliente
-- (Edge Function `crear-enlace-reserva`), lo pone en su correo de primera
-- respuesta, y el cliente abre una página pública, ve los huecos libres y elige
-- uno (Edge Function `reserva-visita`). Aquí está lo que toca la base:
--
--   reserva_enlaces                un enlace por cliente, con su token y su caducidad
--   ajustes.reserva_visitas        quién hace las visitas y en qué horario (JSON)
--   reserva_crear_enlace(p, prueba)  busca al cliente y le da (o le renueva) el enlace
--   reserva_ver(token)             todo lo que hace falta para pintar la página
--   reserva_confirmar(...)         crea la cita, con candado para que dos
--                                  clientes no se lleven la misma hora
--   agentes_citas(p)               las citas, para `agentes-leer` (que = "citas")
--
-- QUIÉN LAS LLAMA: solo las Edge Functions (service_role). Nadie con sesión, y
-- menos sin ella, puede ejecutarlas ni leer la tabla.
--
-- LA CITA nace igual que las de la app: estado «pendiente», y el correo de
-- confirmación lo manda `recordatorio-citas` (al momento si se le llama, y si
-- no en su pasada de cada 10 minutos).
--
-- PARA QUITARLO: borrar la fila de ajustes (la página dirá que no hay huecos) o
--   delete from ajustes where clave = 'reserva_visitas';
--   drop table reserva_enlaces;  (las citas ya hechas se quedan)
--
-- Requiere las etapas 23 (citas), 71 (cliente_bitacora), 114 (tel_clave,
-- nombre_clave) y 115 (nombre_corto, sin_contactos).
-- =============================================================================

begin;

create table if not exists public.reserva_enlaces (
  id           uuid primary key default gen_random_uuid(),
  token        text not null unique,
  cliente_id   uuid not null references public.clientes_cache(id) on delete cascade,
  idioma       text not null default 'es',
  origen       text,                               -- quién lo pidió: 'agentes'
  creado_at    timestamptz not null default now(),
  caduca_at    timestamptz not null,
  vistas       integer not null default 0,         -- veces que se ha abierto la página
  visto_at     timestamptz,
  cita_id      uuid references public.citas(id) on delete set null,
  reservado_at timestamptz
);
create index if not exists reserva_enlaces_cliente on public.reserva_enlaces (cliente_id);
comment on table public.reserva_enlaces is 'Enlaces para que un cliente reserve él mismo su visita técnica (etapa149). Solo los tocan las Edge Functions crear-enlace-reserva y reserva-visita.';

alter table public.reserva_enlaces enable row level security;
revoke all on public.reserva_enlaces from anon, authenticated;

-- Quién hace las visitas y cuándo. Se cambia aquí, sin tocar el código:
--   empleados      quién puede recibir una reserva, por orden de preferencia
--   franjas        horario en que cabe una visita entera (hora de Mallorca)
--   duracion_min   lo que dura la visita
--   margen_min     hueco que se deja antes y después de cada cita
--   paso_min       cada cuánto empieza un hueco
--   antelacion_h   con cuántas horas de margen, como mínimo, se puede reservar
--   dias_max       hasta cuántos días vista
--   caduca_dias    cuánto vale el enlace
-- Solo se pone si no estaba: lo que haya cambiado la oficina no se pisa.
-- `empleados` va vacío aquí (el repositorio es público) y se rellena a mano con
-- el id de quien hace las visitas; mientras esté vacío no se ofrece ningún hueco:
--   update ajustes set valor = jsonb_set(valor::jsonb, '{empleados}', '["<id del empleado>"]')::text
--    where clave = 'reserva_visitas';
insert into public.ajustes (clave, valor, updated_at)
values ('reserva_visitas',
        '{"empleados":[],"franjas":["09:00-13:00","15:00-18:00"],"duracion_min":60,"margen_min":30,"paso_min":30,"antelacion_h":24,"dias_max":30,"caduca_dias":30}',
        now())
on conflict (clave) do nothing;

-- -----------------------------------------------------------------------------
-- El enlace de un cliente. p: { cliente_id } o { tl_id } (el contacto o la
-- empresa en Teamleader) o { tl_oportunidad } o { telefono y/o email [, nombre] }.
-- Si ya tiene un enlace vivo y sin usar, se le da el mismo, renovado.
-- -----------------------------------------------------------------------------
create or replace function public.reserva_crear_enlace(p jsonb, p_prueba boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id      uuid;
  v_n       int := 0;
  v_por     text;
  v_txt     text;
  v_telc    text := public.tel_clave(p->>'telefono');
  v_mail    text := lower(nullif(btrim(coalesce(p->>'email', '')), ''));
  v_nomc    text := public.nombre_clave(p->>'nombre');
  v_idioma  text := nullif(lower(btrim(coalesce(p->>'idioma', ''))), '');   -- si no se dice, el que tuviera el enlace, o español
  v_cfg     jsonb;
  v_dias    int := 30;
  c         record;
  e         record;
  v_token   text;
  v_caduca  timestamptz;
  v_res     text := 'nuevo';
  v_cita    timestamptz;
begin
  begin
    select valor::jsonb into v_cfg from public.ajustes where clave = 'reserva_visitas';
  exception when others then v_cfg := null;
  end;
  if v_cfg is not null and (v_cfg->>'caduca_dias') ~ '^\d{1,3}$' then
    v_dias := greatest(1, least(180, (v_cfg->>'caduca_dias')::int));
  end if;

  -- Por orden de lo más seguro a lo menos.
  v_txt := nullif(btrim(coalesce(p->>'cliente_id', '')), '');
  if v_txt is not null then
    v_por := 'cliente_id';
    select cc.id into v_id from public.clientes_cache cc where cc.id::text = lower(v_txt);
    v_n := case when v_id is null then 0 else 1 end;
  elsif nullif(btrim(coalesce(p->>'tl_id', '')), '') is not null then
    v_por := 'tl_id';
    select count(*), (array_agg(cc.id))[1] into v_n, v_id from public.clientes_cache cc where cc.tl_id = btrim(p->>'tl_id');
  elsif nullif(btrim(coalesce(p->>'tl_oportunidad', '')), '') is not null then
    v_por := 'tl_oportunidad';
    v_txt := btrim(p->>'tl_oportunidad');
    select count(*), (array_agg(x.cliente_id))[1] into v_n, v_id from (
      select o.cliente_id from public.tl_oportunidades o where o.tl_id = v_txt and o.cliente_id is not null
      union
      select cc.id from public.tl_oportunidades o join public.clientes_cache cc on cc.tl_id = o.cliente_tl_id
       where o.tl_id = v_txt and o.cliente_id is null
      union
      select le.cliente_id from public.lead_entradas le where le.tl_deal_id = v_txt and le.cliente_id is not null
    ) x;
  elsif length(v_telc) = 9 or v_mail is not null then
    v_por := 'contacto';
    select count(*), (array_agg(cc.id))[1] into v_n, v_id from public.clientes_cache cc
     where (length(v_telc) = 9 and public.tel_clave(cc.telefono) = v_telc)
        or (v_mail is not null and lower(btrim(cc.email)) = v_mail);
    -- Si el teléfono o el correo son de varias fichas, desempata el nombre.
    if v_n > 1 and v_nomc <> '' then
      select count(*), (array_agg(cc.id))[1] into v_n, v_id from public.clientes_cache cc
       where ((length(v_telc) = 9 and public.tel_clave(cc.telefono) = v_telc)
           or (v_mail is not null and lower(btrim(cc.email)) = v_mail))
         and public.nombre_clave(cc.nombre) = v_nomc;
    end if;
  else
    return jsonb_build_object('ok', false, 'codigo', 'falta_cliente',
      'error', 'Hace falta decir de qué cliente: cliente_id, tl_id, tl_oportunidad, o teléfono o correo.');
  end if;

  if v_n = 0 or v_id is null then
    return jsonb_build_object('ok', false, 'codigo', 'no_encontrado', 'buscado_por', v_por,
      'error', 'No hay ninguna ficha de cliente con ese dato.');
  elsif v_n > 1 then
    return jsonb_build_object('ok', false, 'codigo', 'varios', 'buscado_por', v_por, 'n', v_n,
      'error', 'Ese dato es de ' || v_n || ' fichas: hay que decir cuál (cliente_id).');
  end if;

  select cc.id, cc.nombre, cc.tipo, cc.email into c from public.clientes_cache cc where cc.id = v_id;

  -- ¿Tiene ya una cita por delante? Se dice, pero el enlace se da igual: la
  -- página le enseñará esa cita en vez de los huecos.
  select min(ci.inicio) into v_cita from public.citas ci
   where ci.cliente_id = v_id and ci.estado = 'pendiente' and ci.inicio > now();

  select * into e from public.reserva_enlaces r
   where r.cliente_id = v_id and r.caduca_at > now() and r.cita_id is null
   order by r.creado_at desc limit 1;
  v_caduca := now() + make_interval(days => v_dias);

  if p_prueba then
    return jsonb_build_object('ok', true, 'prueba', true, 'resultado', case when e.id is null then 'nuevo' else 'existente' end,
      'buscado_por', v_por, 'cliente_id', v_id, 'cliente', public.nombre_corto(c.nombre, c.tipo),
      'tiene_correo', coalesce(c.email, '') <> '', 'cita_pendiente', v_cita, 'caduca_at', v_caduca, 'idioma', coalesce(v_idioma, e.idioma, 'es'));
  end if;

  if e.id is not null then
    v_res := 'existente';
    v_token := e.token;
    v_idioma := coalesce(v_idioma, e.idioma, 'es');
    update public.reserva_enlaces set caduca_at = v_caduca, idioma = v_idioma where id = e.id;
  else
    v_idioma := coalesce(v_idioma, 'es');
    v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into public.reserva_enlaces (token, cliente_id, idioma, origen, caduca_at)
    values (v_token, v_id, v_idioma, nullif(btrim(coalesce(p->>'origen', '')), ''), v_caduca);
  end if;

  return jsonb_build_object('ok', true, 'resultado', v_res, 'buscado_por', v_por,
    'cliente_id', v_id, 'cliente', public.nombre_corto(c.nombre, c.tipo),
    'tiene_correo', coalesce(c.email, '') <> '', 'cita_pendiente', v_cita,
    'token', v_token, 'caduca_at', v_caduca, 'idioma', v_idioma);
end;
$$;

-- -----------------------------------------------------------------------------
-- Todo lo que necesita la página para un token: el cliente, su cita si ya la
-- tiene, y con qué calcular los huecos (ajuste, citas de quien visita, festivos
-- y ausencias). Los huecos los calcula la Edge Function, que es donde se prueba.
-- p_contar: apunta que la página se ha abierto.
-- -----------------------------------------------------------------------------
create or replace function public.reserva_ver(p_token text, p_contar boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e       record;
  c       record;
  v_cfg   jsonb;
  v_emps  uuid[] := '{}';
  v_cita  jsonb;
  v_estado text := 'libre';
  x       record;
  v_hoy   date := (now() at time zone 'Europe/Madrid')::date;
begin
  if p_token is null or length(p_token) < 32 then return jsonb_build_object('ok', false, 'codigo', 'no_valido'); end if;
  select * into e from public.reserva_enlaces r where r.token = p_token;
  if e.id is null then return jsonb_build_object('ok', false, 'codigo', 'no_valido'); end if;

  if p_contar then
    update public.reserva_enlaces set vistas = vistas + 1, visto_at = now() where id = e.id;
  end if;

  select cc.id, cc.nombre, cc.tipo, cc.direccion, cc.poblacion, cc.motivo_web, cc.origen, coalesce(cc.email, '') <> '' as tiene_correo
    into c from public.clientes_cache cc where cc.id = e.cliente_id;

  -- La cita de este enlace, o cualquier otra que el cliente tenga por delante
  -- (la pudo poner la oficina por teléfono).
  select ci.id, ci.inicio, ci.duracion_min, ci.estado, ci.direccion, ci.poblacion into x
    from public.citas ci where ci.id = e.cita_id;
  if x.id is not null and x.estado = 'pendiente' and x.inicio > now() then
    v_estado := 'reservada';
  elsif x.id is not null and x.estado <> 'anulada' then
    v_estado := 'usado';
  else
    select ci.id, ci.inicio, ci.duracion_min, ci.estado, ci.direccion, ci.poblacion into x
      from public.citas ci
     where ci.cliente_id = e.cliente_id and ci.estado = 'pendiente' and ci.inicio > now()
     order by ci.inicio limit 1;
    if x.id is not null then v_estado := 'reservada';
    elsif e.caduca_at <= now() then v_estado := 'caducado';
    end if;
  end if;
  if v_estado in ('reservada', 'usado') and x.id is not null then
    v_cita := jsonb_build_object('id', x.id, 'inicio', x.inicio, 'duracion_min', x.duracion_min,
      'direccion', coalesce(x.direccion, c.direccion), 'poblacion', coalesce(x.poblacion, c.poblacion));
  end if;

  begin
    select valor::jsonb into v_cfg from public.ajustes where clave = 'reserva_visitas';
  exception when others then v_cfg := null;
  end;
  if v_cfg is not null and jsonb_typeof(v_cfg->'empleados') = 'array' then
    select coalesce(array_agg(em.id order by t.ord), '{}') into v_emps
      from jsonb_array_elements_text(v_cfg->'empleados') with ordinality as t(id, ord)
      join public.empleados em on em.id::text = lower(btrim(t.id)) and em.activo;
  end if;

  return jsonb_build_object(
    'ok', true, 'estado', v_estado, 'enlace_id', e.id, 'cliente_id', e.cliente_id, 'idioma', e.idioma,
    'caduca_at', e.caduca_at,
    'cliente', jsonb_build_object('nombre', c.nombre, 'tipo', c.tipo, 'direccion', c.direccion, 'poblacion', c.poblacion,
                                  'motivo', c.motivo_web, 'origen', c.origen, 'tiene_correo', c.tiene_correo),
    'cita', v_cita,
    'config', v_cfg,
    'empleados', to_jsonb(v_emps),
    'ocupadas', (select coalesce(jsonb_agg(jsonb_build_object('e', ci.empleado_id, 'i', ci.inicio, 'd', ci.duracion_min)), '[]'::jsonb)
                   from public.citas ci
                  where ci.empleado_id = any(v_emps) and ci.estado <> 'anulada' and ci.inicio is not null
                    and ci.inicio > now() - interval '1 day' and ci.inicio < now() + interval '200 days'),
    'festivos', (select coalesce(jsonb_agg(f.fecha), '[]'::jsonb) from public.festivos f
                  where f.fecha >= v_hoy and f.fecha <= v_hoy + 200),
    'ausencias', (select coalesce(jsonb_agg(jsonb_build_object('e', a.empleado_id, 'f', a.fecha)), '[]'::jsonb)
                    from public.ausencias a
                   where a.empleado_id = any(v_emps) and a.fecha >= v_hoy and a.fecha <= v_hoy + 200)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Crea la cita. La Edge Function ya ha comprobado que la hora es un hueco de
-- los que se ofrecen; aquí, con un candado, se vuelve a mirar que nadie se lo
-- haya llevado en ese rato, y se da al primero de p_empleados que esté libre.
-- -----------------------------------------------------------------------------
create or replace function public.reserva_confirmar(
  p_token text, p_inicio timestamptz, p_empleados uuid[], p_duracion int, p_margen int,
  p_categorias text[], p_direccion text, p_poblacion text, p_nota text, p_bitacora text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  e       record;
  x       record;
  v_emp   uuid;
  v_cand  uuid;
  v_cita  uuid;
  v_nom   text;
  v_dia   date := (p_inicio at time zone 'Europe/Madrid')::date;
  v_dur   int := greatest(15, least(480, coalesce(p_duracion, 60)));
  v_mar   int := greatest(0, least(240, coalesce(p_margen, 0)));
begin
  -- Una reserva cada vez: son pocas y así no hay carreras.
  perform pg_advisory_xact_lock(hashtext('sysefen.reserva_visita'));

  select * into e from public.reserva_enlaces r where r.token = p_token for update;
  if e.id is null then return jsonb_build_object('ok', false, 'codigo', 'no_valido'); end if;

  select ci.id, ci.inicio, ci.estado into x from public.citas ci where ci.id = e.cita_id;
  if x.id is not null and x.estado <> 'anulada' then
    return jsonb_build_object('ok', false, 'codigo', 'ya_reservada', 'cita_id', x.id, 'inicio', x.inicio);
  end if;
  select ci.id, ci.inicio into x from public.citas ci
   where ci.cliente_id = e.cliente_id and ci.estado = 'pendiente' and ci.inicio > now()
   order by ci.inicio limit 1;
  if x.id is not null then
    return jsonb_build_object('ok', false, 'codigo', 'ya_reservada', 'cita_id', x.id, 'inicio', x.inicio);
  end if;
  if e.caduca_at <= now() then return jsonb_build_object('ok', false, 'codigo', 'caducado'); end if;
  if p_inicio is null or p_inicio <= now() then return jsonb_build_object('ok', false, 'codigo', 'ocupado'); end if;

  foreach v_cand in array coalesce(p_empleados, '{}') loop
    if exists (select 1 from public.empleados em where em.id = v_cand and em.activo)
       and not exists (select 1 from public.ausencias a where a.empleado_id = v_cand and a.fecha = v_dia)
       and not exists (
         select 1 from public.citas ci
          where ci.empleado_id = v_cand and ci.estado <> 'anulada' and ci.inicio is not null
            and ci.inicio < p_inicio + make_interval(mins => v_dur + v_mar)
            and ci.inicio + make_interval(mins => ci.duracion_min) > p_inicio - make_interval(mins => v_mar))
    then
      v_emp := v_cand; exit;
    end if;
  end loop;
  if v_emp is null then return jsonb_build_object('ok', false, 'codigo', 'ocupado'); end if;

  insert into public.citas (cliente_id, inicio, duracion_min, empleado_id, categorias, direccion, poblacion, nota, estado, creado_por)
  values (e.cliente_id, p_inicio, v_dur, v_emp, coalesce(p_categorias, '{}'),
          nullif(btrim(coalesce(p_direccion, '')), ''), nullif(btrim(coalesce(p_poblacion, '')), ''),
          nullif(btrim(coalesce(p_nota, '')), ''), 'pendiente', null)
  returning id into v_cita;

  update public.reserva_enlaces set cita_id = v_cita, reservado_at = now() where id = e.id;

  select em.nombre into v_nom from public.empleados em where em.id = v_emp;
  insert into public.cliente_bitacora (cliente_id, tipo, texto, por)
  values (e.cliente_id, 'cita', left(coalesce(nullif(btrim(coalesce(p_bitacora, '')), ''), 'Cita reservada por el cliente desde el enlace')
                                     || coalesce(' · va ' || v_nom, ''), 2000), null);

  return jsonb_build_object('ok', true, 'cita_id', v_cita, 'empleado_id', v_emp, 'inicio', p_inicio, 'duracion_min', v_dur);
end;
$$;

-- -----------------------------------------------------------------------------
-- Las citas, para los agentes (`agentes-leer`, que = "citas"). Como el resto de
-- lecturas: sin teléfonos, correos ni direcciones; el nombre, corto.
--   desde, hasta      por el día de la cita (por defecto, de hoy a 60 días)
--   creadas_desde     además, solo las que se apuntaron desde ese día
--   estado            pendiente, visitada, no_estaba, anulada
--   limite
-- -----------------------------------------------------------------------------
create or replace function public.agentes_citas(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_hoy    date := (now() at time zone 'Europe/Madrid')::date;
  v_desde  date := coalesce(nullif(p->>'desde', '')::date, v_hoy);
  v_hasta  date := coalesce(nullif(p->>'hasta', '')::date, v_desde + 60);
  v_cre    date := nullif(p->>'creadas_desde', '')::date;
  v_lim    int := greatest(1, least(500, coalesce(nullif(p->>'limite', '')::int, 200)));
  v_est    text[];
  r        jsonb;
begin
  if v_hasta < v_desde then raise exception 'hasta no puede ser anterior a desde.'; end if;
  if v_hasta - v_desde > 400 then raise exception 'El rango es demasiado largo (máximo, 400 días).'; end if;
  if jsonb_typeof(p->'estado') = 'array' then
    select array_agg(t) into v_est from jsonb_array_elements_text(p->'estado') t;
  end if;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.inicio), '[]'::jsonb) into r from (
    select ci.id as cita_id, ci.cliente_id, public.nombre_corto(c.nombre, c.tipo) as cliente, c.tipo,
           c.tl_id as cliente_tl_id, c.tl_tipo as cliente_tl_tipo,
           coalesce(ci.poblacion, c.poblacion) as poblacion, c.origen,
           ci.inicio, ci.duracion_min, ci.estado, ci.categorias,
           ci.empleado_id as tecnico_id, em.nombre as tecnico,
           exists (select 1 from public.reserva_enlaces re where re.cita_id = ci.id) as reservada_por_cliente,
           nullif(public.sin_contactos(ci.nota), '') as nota,
           ci.visita_id, ci.tl_event_id, ci.confirmacion_enviada_at, ci.created_at, ci.updated_at
      from public.citas ci
      join public.clientes_cache c on c.id = ci.cliente_id
      left join public.empleados em on em.id = ci.empleado_id
     where ci.inicio is not null
       and (ci.inicio at time zone 'Europe/Madrid')::date between v_desde and v_hasta
       and (v_cre is null or (ci.created_at at time zone 'Europe/Madrid')::date >= v_cre)
       and (v_est is null or ci.estado = any(v_est))
     order by ci.inicio limit v_lim) x;
  return jsonb_build_object('ok', true, 'que', 'citas', 'hoy', v_hoy, 'desde', v_desde, 'hasta', v_hasta,
                            'n', jsonb_array_length(r), 'citas', r);
end;
$$;

revoke all on function public.reserva_crear_enlace(jsonb, boolean) from public, anon, authenticated;
revoke all on function public.reserva_ver(text, boolean) from public, anon, authenticated;
revoke all on function public.reserva_confirmar(text, timestamptz, uuid[], int, int, text[], text, text, text, text) from public, anon, authenticated;
revoke all on function public.agentes_citas(jsonb) from public, anon, authenticated;
grant execute on function public.reserva_crear_enlace(jsonb, boolean) to service_role;
grant execute on function public.reserva_ver(text, boolean) to service_role;
grant execute on function public.reserva_confirmar(text, timestamptz, uuid[], int, int, text[], text, text, text, text) to service_role;
grant execute on function public.agentes_citas(jsonb) to service_role;

commit;

-- Comprobar (no guarda nada):
--   select public.reserva_crear_enlace('{"telefono":"600000000"}'::jsonb, true);
--   select public.agentes_citas('{}'::jsonb);
