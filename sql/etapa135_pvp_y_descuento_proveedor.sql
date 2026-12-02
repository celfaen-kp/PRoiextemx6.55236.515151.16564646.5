-- =============================================================================
-- Sysefen · etapa 135 · PVP y descuento del proveedor a la vista (Enzo, 2-12-2026)
--
-- Enzo, sobre los precios de akuPalma (etapa 134): «tienen los descuentos… que
-- tengan bien el PVP, luego descuento y salga el coste nuestro… revisa todos».
--
-- Los productos cargados desde ofertas de proveedor (Victron, BYD BMU, grupos
-- electrógenos: etapas 118, 119 y 134) se guardaron con precio de tarifa = el
-- coste neto y descuento 0; el PVP y el descuento quedaban escondidos en
-- atributos. En la ficha del producto (Ajustes → Precios) se veía «tarifa» =
-- coste y «dto. proveedor» = 0.
--
-- Ahora: precio de tarifa = PVP del proveedor y descuento de proveedor = el de
-- la oferta. El motor calcula coste = tarifa × (1 − descuento) y venta = coste ×
-- recargo, así que EL COSTE Y LA VENTA NO CAMBIAN: solo cambia cómo se ve y que
-- el descuento se puede corregir desde la app.
--
-- Solo toca los que cumplen PVP × (1 − descuento) = coste guardado, al céntimo.
-- No lleva precios (salen de atributos): puede estar en el repositorio.
-- Cada cambio queda en precios_cambios; deshacerlo devuelve la forma anterior.
-- Idempotente: lo que ya tiene descuento de proveedor no se toca.
-- =============================================================================
begin;

create temp table _pvp on commit drop as
select p.id, p.referencia, p.nombre, p.precio_tarifa as coste,
       (p.atributos ->> 'pvp_proveedor')::numeric as pvp,
       (p.atributos ->> 'dto_proveedor_pct')::numeric as dto
  from public.productos p
 where p.atributos ? 'pvp_proveedor' and p.atributos ? 'dto_proveedor_pct'
   and coalesce(p.descuento_proveedor, 0) = 0
   and (p.atributos ->> 'pvp_proveedor')::numeric > 0
   and (p.atributos ->> 'dto_proveedor_pct')::numeric > 0 and (p.atributos ->> 'dto_proveedor_pct')::numeric < 100
   and abs(round((p.atributos ->> 'pvp_proveedor')::numeric * (1 - (p.atributos ->> 'dto_proveedor_pct')::numeric / 100), 2) - p.precio_tarifa) < 0.006;

update public.productos p
   set precio_tarifa = a.pvp, descuento_proveedor = a.dto
  from _pvp a where p.id = a.id;

-- Los que ya tenían un apunte de la etapa 134 (el cambio de coste): se completa,
-- para que deshacerlo devuelva tarifa y descuento a como estaban antes de hoy.
update public.precios_cambios c
   set antes = c.antes || jsonb_build_object('descuento_proveedor', 0),
       despues = jsonb_build_object('id', a.id, 'precio_tarifa', a.pvp, 'descuento_proveedor', a.dto)
  from _pvp a
 where c.origen = 'producto' and c.clave = a.referencia and c.deshecho_en is null
   and c.descripcion like '%presupuesto de akuPalma del 2-12-2026' and (c.antes ->> 'id')::uuid = a.id;

-- El resto: un apunte por producto.
insert into public.precios_cambios (nombre, origen, clave, descripcion, antes, despues, desde)
select 'Enzo (lo aplicó Claude)', 'producto', a.referencia, a.nombre || ' · pasa a PVP y descuento del proveedor (mismo coste)',
       jsonb_build_object('id', a.id, 'precio_tarifa', a.coste, 'descuento_proveedor', 0),
       jsonb_build_object('id', a.id, 'precio_tarifa', a.pvp, 'descuento_proveedor', a.dto), 'configuracion'
  from _pvp a
 where not exists (select 1 from public.precios_cambios c where c.origen = 'producto' and c.clave = a.referencia and c.deshecho_en is null
                    and c.descripcion like '%presupuesto de akuPalma del 2-12-2026' and (c.antes ->> 'id')::uuid = a.id);

select count(*) as pasados from _pvp;
commit;
