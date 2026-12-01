-- =============================================================================
-- Sysefen · Etapa 133 · Salida automática a las 18:00 de quien no la fichó
-- =============================================================================
-- Enzo, 1-12-2026: «si no se ficha la salida hasta las 18 hs, automáticamente se
-- haga la salida a todos, así luego no estén como 24 hs de trabajo».
--
-- Qué hace:
--   * cerrar_fichajes_olvidados(): cierra los fichajes que siguen abiertos cuando
--     ya ha pasado su hora de cierre (hora de Madrid, con el cambio de hora):
--       - entrada antes de las 18:00  -> salida a las 18:00 de ese mismo día
--       - entrada a las 18:00 o después -> salida a las 00:00 (fin de ese día)
--     La salida queda marcada con salida_lugar = 'automatica' para que la app lo
--     diga y Administración la corrija si esa persona salió a otra hora.
--   * El disparador de fichajes deja pasar esa hora (antes, a quien no es jefe le
--     ponía «ahora»); y cuando Administración corrige la salida de un fichaje
--     cerrado solo, le quita la marca de automática.
--   * Un cron cada 10 minutos lo lanza. A las 18:00 cierra los del día; el resto
--     del tiempo no encuentra nada que cerrar.
--
-- No borra ni cambia ningún fichaje ya cerrado. Idempotente.
-- Para apagarlo:  select cron.unschedule('cierre-fichajes');
-- =============================================================================

begin;

create or replace function public.fichajes_hora_servidor()
 returns trigger
 language plpgsql
as $function$
declare
  cierre_auto boolean := coalesce(current_setting('sysefen.cierre_auto', true), '') = '1';
begin
  if (tg_op = 'INSERT') then
    if public.es_jefe() and new.entrada is not null then
      if new.salida is not null and new.salida <= new.entrada then
        raise exception 'La salida tiene que ser posterior a la entrada.';
      end if;
    else
      new.entrada := now();
      new.salida  := null;
    end if;

  elsif (tg_op = 'UPDATE') then
    if cierre_auto then
      -- El cierre de las 18:00 (etapa133): solo pone la salida de uno abierto.
      new.entrada     := old.entrada;
      new.empleado_id := old.empleado_id;
      new.obra_id     := old.obra_id;
      if old.salida is not null or new.salida is null or new.salida <= old.entrada then
        new.salida := old.salida;
        new.salida_lugar := old.salida_lugar;
      end if;
    elsif public.es_jefe() then
      if new.entrada is null then
        new.entrada := old.entrada;
      end if;
      if new.salida is not null and new.salida <= new.entrada then
        raise exception 'La salida tiene que ser posterior a la entrada.';
      end if;
      -- Una salida automática que se corrige (o se reabre) deja de serlo.
      if old.salida_lugar = 'automatica' and new.salida_lugar = 'automatica' and new.salida is distinct from old.salida then
        new.salida_lugar := null;
      end if;
    else
      new.entrada     := old.entrada;
      new.empleado_id := old.empleado_id;
      new.obra_id     := old.obra_id;
      if (old.salida is null and new.salida is not null) then
        new.salida := now();
      else
        new.salida := old.salida;
      end if;
    end if;
  end if;

  return new;
end $function$;

create or replace function public.cerrar_fichajes_olvidados()
 returns integer
 language plpgsql
 security definer
 set search_path = public
as $function$
declare
  n integer;
begin
  perform set_config('sysefen.cierre_auto', '1', true);
  with abiertos as (
    select id, entrada,
           ((entrada at time zone 'Europe/Madrid')::date + time '18:00') at time zone 'Europe/Madrid' as a_las_18,
           ((entrada at time zone 'Europe/Madrid')::date + 1)::timestamp at time zone 'Europe/Madrid' as medianoche
    from public.fichajes
    where salida is null
  ), cierres as (
    select id, case when entrada < a_las_18 then a_las_18 else medianoche end as cierre from abiertos
  )
  update public.fichajes f
     set salida = c.cierre, salida_lugar = 'automatica'
    from cierres c
   where f.id = c.id and c.cierre <= now() and f.salida is null;
  get diagnostics n = row_count;
  perform set_config('sysefen.cierre_auto', '', true);
  return n;
end $function$;

revoke all on function public.cerrar_fichajes_olvidados() from public, anon, authenticated;

commit;

-- El cron (fuera de la transacción). Si ya existía, se rehace.
select cron.unschedule('cierre-fichajes') where exists (select 1 from cron.job where jobname = 'cierre-fichajes');
select cron.schedule('cierre-fichajes', '*/10 * * * *', $$select public.cerrar_fichajes_olvidados()$$);
