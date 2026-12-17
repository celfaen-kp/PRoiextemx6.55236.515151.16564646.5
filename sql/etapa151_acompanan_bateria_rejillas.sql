-- Sysefen · Etapa 151 · Lo que acompaña a un equipo (Enzo, 17 dic 2026)
--   «Hay una mano de obra para baterías y accesorios, que sale 650; debe ir siempre que
--   agreguemos una batería a una instalación, con motor o sin motor, al igual que si colocamos
--   un aire acondicionado de conducto… se deben colocar rejillas, 2 ud por aire.»
--   «Solo por la batería la instalación es eso; si son más baterías sigue siendo lo mismo…
--   con más de 6 baterías sí cotizamos dos días de mano de obra así.»
--
--   La regla está en la función presupuestar (acompanan.js). Aquí, lo que necesita del catálogo:
--
--   1 · La rejilla. No había ninguna suelta (solo «CONDUCTOS Y REJILLAS» en bloque). Producto
--       nuevo del catálogo propio, venta fija (sin recargo). El precio, 85 €, es el de la única
--       línea de rejillas que hay en un presupuesto (1-12-2026, 16 ud); el coste no está
--       apuntado, así que sale con margen 0 hasta que se le ponga en Ajustes → Precios.
--   2 · La mano de obra de la batería ya existe en el catálogo propio
--       (SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5): no se toca. Si no estuviera, el motor avisa.
--   3 · Las baterías del catálogo propio que no se llaman «Batería…» se marcan
--       (atributos.es_bateria) para que el motor las reconozca. Las de la tarifa de
--       fotovoltaica ya van por su familia («bateria»), que no se cambia: alimenta el
--       desplegable del presupuestador.
--   Idempotente. Para quitarlo: activo = false en la rejilla y
--   update productos set atributos = atributos - 'es_bateria' where atributos ? 'es_bateria'.

insert into public.productos (tarifa_id, referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, iva, detalle_tecnico, atributos, activo)
select t.id, 'SY-REJILLA-CONDUCTOS', 'Rejilla de impulsión o retorno para conductos', 'material', 'ud', 85, 0, 21,
       'Rejilla de aluminio para la impulsión o el retorno de una unidad interior de conductos',
       '{"propio": true, "sin_recargo": true, "motor": "acompana"}'::jsonb, true
from public.tarifas t
where t.nombre = 'Catálogo propio'
  and not exists (select 1 from public.productos p where p.referencia = 'SY-REJILLA-CONDUCTOS');

update public.productos
set atributos = coalesce(atributos, '{}'::jsonb) || '{"es_bateria": true}'::jsonb
where referencia in (
    'SY-FRONIUS-BATERIA-RESERVA-MODU-847A',
    'SY-FRONIUS-BATERIA-RESERVA-PRO-B2D9',
    'SY-TESLA-POWERWALL-3-13-4-KWH-1-4649',
    'SY-SUNBOX-COMMERCIAL-MODULO-BAT-RHZZ',
    'SY-INVERSOR-10-KW-BATERIA-13-4K-W0TC')
  and not (coalesce(atributos, '{}'::jsonb) ? 'es_bateria');

select referencia, nombre, familia, unidad, precio_tarifa, recargo, atributos, activo
from public.productos
where referencia in ('SY-REJILLA-CONDUCTOS', 'SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5') or atributos ? 'es_bateria'
order by referencia;
