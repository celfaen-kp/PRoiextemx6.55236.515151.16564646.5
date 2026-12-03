-- Sysefen · Etapa 140 · Subcuadro para backup, sin elevador automático y pendientes con precio (Enzo, 3 dic 2026)
--   «Sácame el elevador por defecto… en la partida "ampliación de backup" dice pendiente de
--   confirmar: primero quiero que se llame "subcuadro para backup"; luego me pasa que cuando
--   corrijo el precio sigue en pendiente de confirmar, esa cosa en amarillo no se va jamás.»
--
--   1) El producto FV-14-004 «Ampliación de backup a toda la vivienda» pasa a llamarse
--      «Subcuadro para backup». Sigue sin precio en el catálogo (Enzo le pone uno distinto en
--      cada presupuesto), así que sigue saliendo «pendiente de confirmar» hasta que se le pone.
--      Las líneas de presupuestos ya guardados no se tocan.
--   2) Modelo fotovoltaico vigente: parametros.horas_elev_plana pasa de 4 a 0. En cubierta
--      plana el elevador ya no entra solo; se ponen las horas a mano. El valor era un supuesto
--      de Ramón sin confirmar. Queda apuntado en precios_cambios, como si se hubiera cambiado
--      en Ajustes → Precios → Fotovoltaica («Elevador en cubierta plana: horas»).
--   3) Líneas ya guardadas que seguían «pendientes de confirmar» aunque se les corrigió el
--      precio antes de guardar (el servidor no las confirmaba; arreglado en presupuestar):
--      quedan confirmadas. Solo las retocadas a mano con precio mayor que cero.
--   Idempotente.

update public.productos set nombre = 'Subcuadro para backup'
where referencia = 'FV-14-004' and nombre = 'Ampliación de backup a toda la vivienda';

with m as (
  select id, (datos->'parametros'->'horas_elev_plana'->>'valor')::numeric as antes
  from public.motor_modelos where categoria = 'solar' and vigente_hasta is null
), cambio as (
  update public.motor_modelos mm
  set datos = jsonb_set(jsonb_set(mm.datos, '{parametros,horas_elev_plana,valor}', '0'::jsonb),
                        '{parametros,horas_elev_plana,origen}', to_jsonb('Enzo, 3-12-2026: el elevador no entra solo; las horas se ponen a mano. (Antes: 4 h, supuesto de Ramón)'::text))
  from m where mm.id = m.id and m.antes is distinct from 0
  returning m.antes
)
insert into public.precios_cambios (nombre, origen, clave, descripcion, antes, despues, desde)
select 'Enzo (por Claude)', 'modelo_fv', 'parametros/horas_elev_plana', 'Elevador en cubierta plana: horas',
       jsonb_build_object('ruta', jsonb_build_array('parametros', 'horas_elev_plana'), 'valor', antes),
       jsonb_build_object('ruta', jsonb_build_array('parametros', 'horas_elev_plana'), 'valor', 0), 'configuracion'
from cambio;

update public.presupuesto_lineas set confirmada = true
where confirmada = false and precio_tarifa > 0 and origen_inputs->'ajustada' ? 'precio_tarifa';

select (select nombre from public.productos where referencia = 'FV-14-004') as producto,
       (select datos->'parametros'->'horas_elev_plana'->>'valor' from public.motor_modelos where categoria = 'solar' and vigente_hasta is null) as horas_elev_plana,
       (select count(*) from public.precios_cambios where clave = 'parametros/horas_elev_plana') as apuntes,
       (select count(*) from public.presupuesto_lineas where confirmada = false and precio_tarifa > 0 and origen_inputs->'ajustada' ? 'precio_tarifa') as pendientes_con_precio_retocado;
