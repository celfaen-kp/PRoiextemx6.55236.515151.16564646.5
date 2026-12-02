-- Sysefen · Etapa 139 · Fotovoltaica aislada (Enzo, 2 dic 2026)
--   «Sin dañar la rama de fotovoltaica pero agregando la posibilidad de hacer presupuesto para
--   fotovoltaica aislada…». El alcance «Aislada» del presupuesto sin visita
--   (presupuestar · aislada.js) pone los equipos del catálogo por su referencia: inversor
--   Victron, regulador MPPT, batería BYD de 48 V con su BMU, Lynx, Cerbo GX, cables y fusibles.
--   Esos productos ya estaban (etapas 118 y 134 a 137).
--
--   Esta etapa crea los dos conceptos propios que faltaban, en el catálogo propio:
--     · SY-AISLADA-PEQUENO-MATERIAL        «Pequeño material de la instalación aislada»
--     · SY-AISLADA-CABLEADO-PROTECCIONES   «Cableado y protecciones CC-AC»
--   con la venta y el coste que Enzo puso a mano en los presupuestos 929 y 930 (familia
--   «material», recargo propio = venta ÷ coste, sin costes complementarios). Se cambian en
--   Ajustes → Precios. Idempotente: no toca los que ya existan.
--
--   NOTA SIN PRECIOS: el repositorio es público. El SQL ejecutado está fuera de Git, en
--   subir-a-supabase/etapa139_fotovoltaica_aislada.sql.
--
--   La mano de obra NO es un producto: son jornadas (aislada.js · diasEquiposAislada), a la
--   jornada del modelo FV (parametros.venta_jornada).

select referencia, nombre, familia, unidad, activo, atributos
from public.productos where referencia in ('SY-AISLADA-PEQUENO-MATERIAL', 'SY-AISLADA-CABLEADO-PROTECCIONES');
