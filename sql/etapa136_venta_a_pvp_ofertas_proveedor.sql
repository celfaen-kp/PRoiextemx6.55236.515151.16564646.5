-- =============================================================================
-- Sysefen · etapa 136 · lo de ofertas de proveedor se vende a su PVP (Enzo, 2-12-2026)
--
-- Enzo: «que tengan bien el PVP, luego descuento y salga el coste nuestro…
-- revisa todos». Ese mismo día, desde un presupuesto, él puso a mano el
-- MultiPlus 48/20k y el MPPT RS 450/200 con recargo 1,612903, que es
-- 1 ÷ (1 − 38 %): venta = PVP del proveedor, y nuestro margen = su descuento.
--
-- Esta etapa hace lo mismo con el resto de productos cargados desde ofertas de
-- proveedor (los que tienen atributos.pvp_proveedor: Victron, BYD BMU y grupos
-- electrógenos; etapas 118, 119, 134 y 135): recargo = 1 ÷ (1 − descuento).
-- Solo toca los que seguían con el recargo por defecto (1,30).
--
-- EL COSTE NO CAMBIA. LA VENTA SUBE del coste × 1,30 al PVP del proveedor.
-- Sin precios (salen de la base). Cada cambio queda en precios_cambios y se
-- deshace desde Ajustes → Precios; el margen se cambia en bloque en Márgenes.
-- =============================================================================
begin;

with cambiados as (
  update public.productos p
     set recargo = round(1 / (1 - p.descuento_proveedor / 100), 6)
   where p.atributos ? 'pvp_proveedor'
     and p.descuento_proveedor > 0 and p.descuento_proveedor < 90
     and p.precio_tarifa = (p.atributos ->> 'pvp_proveedor')::numeric
     and p.recargo = 1.3
  returning p.id, p.referencia, p.nombre, p.recargo
)
insert into public.precios_cambios (nombre, origen, clave, descripcion, antes, despues, desde)
select 'Enzo (lo aplicó Claude)', 'producto', referencia, nombre || ' · se vende al PVP del proveedor',
       jsonb_build_object('id', id, 'recargo', 1.3), jsonb_build_object('id', id, 'recargo', recargo), 'configuracion'
  from cambiados;

commit;

select count(*) as a_pvp from public.productos p
 where p.atributos ? 'pvp_proveedor' and abs(p.recargo - round(1 / (1 - p.descuento_proveedor / 100), 6)) < 0.000002;
