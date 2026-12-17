// =============================================================================
// Sysefen · Edge Function `presupuestar`
//
// Recibe la ficha de una visita y devuelve el presupuesto: las líneas con su
// precio, los totales y lo que no cuadró. El cálculo está en `motor.js` y la
// aritmética de precios en `cadena.js`; aquí solo se trae la configuración
// vigente de Supabase, se llama a esas dos piezas y se guarda el resultado.
//
// LO QUE SE CONGELA: cada presupuesto guarda con qué versión de reglas y con
// qué tarifa se calculó. Reabierto dentro de un año enseña los números con los
// que se mandó, no los de la tarifa de entonces.
//
// EL MOTOR PROPONE, LA PERSONA CONFIRMA: las líneas se guardan tal cual salen,
// con su origen (qué regla, con qué valores). Lo que el motor no sabe no se lo
// inventa: sale como incidencia.
//
// DESPLIEGUE: "Verify JWT" ACTIVADO.
// QUIÉN PUEDE: presupuestos y Administración (sql/etapa40).
//
// USO (POST con JSON):
//   { "visita_id": "uuid", "categoria": "aire_acondicionado" }
//   { "categoria": "...", "datos": {...} }   sin visita: se presupuesta a secas
//   { ..., "cliente_id": "uuid", "titulo": "Aire · Casa de Ana" }
//   { ..., "ficha_id": "uuid" }        de qué ficha salen los datos
//   { ..., "datos": { ... } }          para probar sin tocar la visita
//   { ..., "dto_global_pct": 10 }      descuento al pie, lo elige la persona
//   { ..., "guardar": false }          calcula y devuelve, sin escribir nada
//   { ..., "lineas_extra": [ ... ] }   lo que pone la persona: la máquina, o
//                                      cualquier línea suelta. Van al final,
//                                      marcadas como 'manual'.
//
//   { "presupuesto_id": "uuid", "recalcular": true, "dto_global_pct": 10 }
//     Vuelve a sumar un presupuesto YA GUARDADO a partir de sus líneas, después
//     de que alguien las haya cambiado en la app. No vuelve a aplicar reglas:
//     respeta lo que haya puesto la persona, que para eso lo ha puesto. Así los
//     totales se calculan siempre en el mismo sitio y con la misma aritmética.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { calcular, resumenDe, lineaManual, lineaAlDia, preciosProducto, MOTOR_VERSION } from './motor.js';
import { cadenaPrecios, totalCoste, incrementoValido, precioIncrementado, ordenarLineas, incrementoEnGuardada, quedaConfirmada, sinAvisosDePrecioPuesto } from './cadena.js';
// El cálculo híbrido de fotovoltaica (v2 de Ramón + capítulos) vive en
// hibrido.js, compartido con las pruebas y los informes.
import { esAislada, presupuestarAislada, extrasAislada, ordenarAislada, tituloAislada } from './aislada.js';
import { presupuestarFV, bateriaDeCatalogo, presupuestarAmpliacion, extrasAmpliacion, extrasBackupHuawei, esSoloBateria, esSoloPaneles, panelesAmpliacion } from './hibrido.js';
import { conInversoresDelCatalogo, calcularFV } from './fv.js';
import { leerRutaFV, ponerRutaFV, listaModeloFV, valorDesdeCosteUd, productoPara, conceptoPara, planMargen, categoriaDeTarifa } from './precios.js';
import { opcionesAero, sustituirEquiposAero, esInercia, esAcumuladorAcs } from './aero.js';
import { calcularAire } from './aire.js';
import { acompanantes, acompanantesNuevas, AUTO_ACOMPANA } from './acompanan.js';

// El certificado energético de los presupuestos fotovoltaicos, en el catálogo.
const REF_CERTIFICADO_FV = 'FV-13-010';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// El rol colaborador (sql/etapa76) trabaja solo con los clientes que tiene
// asignados (clientes_cache.colaborador_id). Esta función usa la clave maestra,
// así que la comprobación que en la app hace la base (RLS) aquí se hace a mano.
// deno-lint-ignore no-explicit-any
async function clienteDeColaborador(sb: any, yo: any, clienteId: string | null, visitaId?: string | null): Promise<boolean> {
  if (String(yo.rol) !== 'colaborador') return true;
  let cid = clienteId || null;
  if (!cid && visitaId) {
    const { data: v } = await sb.from('visitas').select('cliente_id').eq('id', visitaId).maybeSingle();
    cid = v?.cliente_id || null;
  }
  if (!cid) return false;
  const { data: c } = await sb.from('clientes_cache').select('colaborador_id').eq('id', cid).maybeSingle();
  return !!c && c.colaborador_id === yo.id;
}
const SOLO_SUS_CLIENTES = 'Como colaborador solo puedes trabajar con los clientes que te han asignado.';


/* =============================================================================
 * Catálogo propio desde las líneas (Enzo, 30-10-2026). Lo que se añade a mano a
 * un presupuesto, y lo que viene en las ofertas hechas en Teamleader, se da de
 * alta como producto en la tarifa «Catálogo propio» para encontrarlo la próxima
 * vez desde «Añadir del catálogo». Sin duplicar: si ya hay un producto activo
 * con ese nombre (o con ese id de producto de Teamleader) se usa ese. La línea
 * no cambia de precio ni de texto: solo se apunta en origen_inputs qué
 * referencia le corresponde, para no volver a mirarla.
 * ========================================================================== */
const FAMILIA_DE_TEXTO = (t: string) => {
  const s = String(t || '').toLowerCase();
  if (/mano de obra|montaje|instalaci[oó]n el[eé]ctrica|desplazamiento|puesta en marcha|\bhoras?\b|retirada|desmontaje|conexionado|limpieza/.test(s)) return 'mano_obra';
  if (/legalizaci|tr[aá]mite|certificad|bolet[ií]n|registro|industria|licencia|gesti[oó]n|subvenci|memoria t|proyecto|ingenier|documentaci/.test(s)) return 'tramite';
  if (/inversor|bater[ií]a|bomba de calor|aerotermia|panel|m[oó]dulo|cargador|split|acumulador|dep[oó]sito|unidad (interior|exterior)|termo|caldera|optimizador|microinversor|powerwall|sonnen|enphase|deye|huawei|fronius|midea|daikin|vaillant|wallbox|unistor|arotherm/.test(s)) return 'equipo';
  return 'material';
};
// deno-lint-ignore no-explicit-any
async function tarifaCatalogoPropio(sb: any): Promise<string | null> {
  const { data: prov } = await sb.from('proveedores').select('id').ilike('nombre', 'Sysefen%').limit(1).maybeSingle();
  if (!prov) return null;
  const { data: tarifa } = await sb.from('tarifas').select('id').eq('proveedor_id', prov.id).eq('nombre', 'Catálogo propio').maybeSingle();
  if (tarifa) return tarifa.id;
  const r = await sb.from('tarifas').insert({ proveedor_id: prov.id, nombre: 'Catálogo propio', vigente_desde: new Date().toISOString().slice(0, 10) }).select('id').single();
  return r.data?.id || null;
}
// deno-lint-ignore no-explicit-any
async function catalogarLineas(sb: any, lineas: any[], origen: 'presupuesto' | 'teamleader'): Promise<number> {
  let tarifaId: string | null | undefined;
  let creados = 0;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  for (const l of lineas || []) {
    try {
      const nombre = String(l.descripcion || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (nombre.length < 3 || /^l[ií]nea de la oferta$/i.test(nombre)) continue;
      const oi = l.origen_inputs && typeof l.origen_inputs === 'object' && !Array.isArray(l.origen_inputs) ? l.origen_inputs : {};
      if (oi.producto_catalogo) continue;
      const tlId = oi.producto_tl ? String(oi.producto_tl) : null;
      let ref: string | null = null;
      if (tlId) {
        const { data } = await sb.from('productos').select('referencia').eq('tl_producto_id', tlId).eq('activo', true).limit(1).maybeSingle();
        if (data) ref = data.referencia;
      }
      if (!ref) {
        const patron = nombre.replace(/[\\%_]/g, (c) => '\\' + c);
        const { data } = await sb.from('productos').select('referencia').ilike('nombre', patron).eq('activo', true).limit(1).maybeSingle();
        if (data) ref = data.referencia;
      }
      if (!ref) {
        if (tarifaId === undefined) tarifaId = await tarifaCatalogoPropio(sb);
        if (!tarifaId) return creados;
        const venta = r2(Number(l.precio_tarifa) || Number(l.precio_venta) || 0);
        if (!(venta > 0)) continue;
        const costeBruto = l.precio_coste != null && Number(l.precio_coste) > 0 ? r2(Number(l.precio_coste)) : null;
        const coste = costeBruto != null && costeBruto <= venta ? costeBruto : null;
        const slug = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
        const referencia = 'SY-' + slug + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
        const fila = {
          tarifa_id: tarifaId, referencia, nombre, familia: FAMILIA_DE_TEXTO(nombre), unidad: String(l.unidad || 'ud').slice(0, 12) || 'ud',
          precio_tarifa: coste != null ? coste : venta, descuento_proveedor: 0, iva: Number(l.iva) > 0 ? Number(l.iva) : 21,
          detalle_tecnico: l.detalle_tecnico ? String(l.detalle_tecnico).slice(0, 1000) : null, especificaciones: [],
          atributos: Object.assign({ propio: true, origen }, coste != null ? {} : { sin_recargo: true }),
          recargo: coste != null ? Math.round(venta / coste * 1e6) / 1e6 : null, aplica_cdc: false, activo: true,
          tl_producto_id: tlId,
        };
        const { error } = await sb.from('productos').insert(fila);
        if (error) continue;
        ref = referencia; creados++;
      }
      if (l.id) await sb.from('presupuesto_lineas').update({ origen_inputs: Object.assign({}, oi, { producto_catalogo: ref }) }).eq('id', l.id);
    } catch (_) { /* una línea que no se puede catalogar no para el resto */ }
  }
  return creados;
}
/* =============================================================================
 * Precios cambiados a mano desde la app (Enzo, 10-11-2026): «necesito poder
 * cambiar los precios de la base de datos manualmente». Tres sitios: el modelo
 * fotovoltaico (motor_modelos), el catálogo (productos) y los conceptos de
 * precio fijo de las partidas (partidas_items). La aritmética está en
 * precios.js; aquí se lee, se escribe y se apunta cada cambio en
 * precios_cambios (sql/etapa104) para poder deshacerlo.
 *   { accion: 'precios_modelo_fv' }                       → la lista del modelo
 *   { accion: 'precios_guardar', cambios: [...], desde, presupuesto_id }
 *       { tipo: 'modelo_fv', ruta, valor }                 un valor del modelo
 *       { tipo: 'modelo_fv', ruta, coste_ud, factor }      el coste de una partida del desglose
 *       { tipo: 'producto', id | referencia, campos }      precio_tarifa, descuento_proveedor, recargo
 *       { tipo: 'producto', referencia, coste_ud, factor } un inversor del catálogo, desde el desglose
 *       { tipo: 'concepto', id, campos }                   precio_fijo, coste_fijo
 *       { tipo: 'linea', categoria, producto_ref, partida, descripcion, venta, coste }
 *                                                          lo corregido en una línea del presupuesto
 *   { accion: 'precios_margen', ids, margen, etiqueta, probar }
 *       el mismo margen sobre la venta a un grupo de productos del catálogo (lo
 *       filtrado en Ajustes → Precios → Márgenes; Enzo, 24-11-2026). Cambia su
 *       recargo propio. Con `probar` solo dice qué pasaría. Un solo apunte en el
 *       historial, con lo que tenía cada producto en `detalle` (sql/etapa126).
 *   { accion: 'precios_deshacer', id }                    vuelve a lo de antes
 * ========================================================================== */
/** Suma un presupuesto ya guardado con las líneas que se le pasan y lo deja escrito:
 *  el precio de venta de cada línea (ya con el descuento al pie repartido, que es
 *  como se imprime y como lo hace Teamleader) y los totales. */
// deno-lint-ignore no-explicit-any
async function sumarGuardado(sb: any, id: string, ls: any[], dto: number) {
  const t = cadenaPrecios(ls, dto);
  const coste = totalCoste(ls);
  // deno-lint-ignore no-explicit-any
  await Promise.all(ls.map((l: any, i: number) =>
    sb.from('presupuesto_lineas').update({ precio_venta: t.lineas[i].total }).eq('id', l.id)));
  await sb.from('presupuestos').update({
    total_bruto: t.total_bruto, total_dto_linea: t.total_dto_linea,
    dto_global_pct: dto, total_venta: t.total, total_coste: coste.total, updated_at: new Date().toISOString(),
  }).eq('id', id);
  return { t, coste };
}
const COLS_PRECIO_PROD = 'id, referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, recargo, aplica_cdc, atributos, activo';
// deno-lint-ignore no-explicit-any
async function modeloFVVigente(sb: any) {
  const { data } = await sb.from('motor_modelos').select('id, version, datos').eq('categoria', 'solar').is('vigente_hasta', null)
    .order('vigente_desde', { ascending: false }).limit(1).maybeSingle();
  return data && data.datos ? data : null;
}
// deno-lint-ignore no-explicit-any
async function accionPrecios(sb: any, yo: any, b: any): Promise<Response> {
  const nOk = (v: unknown) => { if (v == null || String(v).trim() === '') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
  const r2 = (n: number) => Math.round(n * 100 + 1e-7) / 100;
  const { data: emp } = await sb.from('empleados').select('nombre').eq('id', yo.id).maybeSingle();
  const quien = { empleado_id: yo.id, nombre: (emp && emp.nombre) || null };

  if (b.accion === 'precios_modelo_fv') {
    const mod = await modeloFVVigente(sb);
    if (!mod) return json({ error: 'No hay modelo fotovoltaico vigente.' }, 404);
    // El nombre de cada coste de material: el de la partida que lo usa.
    const nombres: Record<string, string> = {};
    try {
      for (const sis of ['Fronius', 'Deye', 'Huawei', 'Enphase']) for (const sumi of ['Monofásico', 'Trifásico']) for (const cubierta of ['Teja', 'Plana']) {
        // deno-lint-ignore no-explicit-any
        (calcularFV({ sis, sumi, cubierta, paneles_forzado: 12, cee: 'Sí' }, mod.datos) as any).partidas.forEach((x: any) => {
          if (x.ref && Array.isArray(x.ref.ruta) && x.ref.ruta[0] === 'precios' && x.ref.ruta.length === 3) { const k = x.ref.ruta.join('/'); if (!nombres[k]) nombres[k] = x.partida; }
        });
      }
    } catch (_) { /* sin nombres salen las claves */ }
    return json({ ok: true, version: mod.version, lista: listaModeloFV(mod.datos, nombres) });
  }

  if (b.accion === 'precios_guardar') {
    // deno-lint-ignore no-explicit-any
    const cambios: any[] = Array.isArray(b.cambios) ? b.cambios.slice(0, 200) : [];
    if (!cambios.length) return json({ error: 'No hay nada que guardar.' }, 400);
    const desde = b.desde === 'presupuesto' ? 'presupuesto' : 'configuracion';
    const presupuesto_id = /^[0-9a-f-]{36}$/i.test(String(b.presupuesto_id || '')) ? String(b.presupuesto_id) : null;
    // deno-lint-ignore no-explicit-any
    const hechos: any[] = [], errores: any[] = [], apuntes: any[] = [];
    // deno-lint-ignore no-explicit-any
    let mod: any = null, datos: any = null, modeloTocado = false;
    const lookups: Record<string, unknown[]> = {};
    const lookupDe = async (cat: string) => {
      if (!lookups[cat]) lookups[cat] = (await sb.from('tablas_lookup').select('clave, entrada, valor').eq('categoria', cat)).data || [];
      return lookups[cat];
    };
    const apunta = (origen: string, clave: string, descripcion: string, antes: unknown, despues: unknown) => {
      apuntes.push(Object.assign({ origen, clave, descripcion: String(descripcion || clave).slice(0, 300), antes, despues, desde, presupuesto_id }, quien));
    };
    // deno-lint-ignore no-explicit-any
    const ponProducto = async (p: any, campos: Record<string, unknown>, descripcion: string, queda?: unknown) => {
      // deno-lint-ignore no-explicit-any
      const antes: Record<string, any> = {}, despues: Record<string, any> = {};
      Object.keys(campos).forEach((k) => { const a = p[k] == null ? null : p[k], d = campos[k] == null ? null : campos[k]; if (String(a) !== String(d)) { antes[k] = a; despues[k] = d; } });
      if (!Object.keys(despues).length) return;
      const { error } = await sb.from('productos').update(despues).eq('id', p.id);
      if (error) { errores.push({ nombre: descripcion, error: error.message }); return; }
      apunta('producto', p.referencia, descripcion, Object.assign({ id: p.id }, antes), Object.assign({ id: p.id }, despues));
      hechos.push({ origen: 'producto', nombre: descripcion, antes, despues, queda: queda || null });
    };
    // deno-lint-ignore no-explicit-any
    const camposProducto = (c: any): Record<string, unknown> | string => {
      const f = c && typeof c === 'object' ? c : {};
      const out: Record<string, unknown> = {};
      if ('precio_tarifa' in f) { const n = nOk(f.precio_tarifa); if (n == null || Number.isNaN(n) || n < 0) return 'El precio de tarifa tiene que ser un número.'; out.precio_tarifa = r2(n); }
      if ('descuento_proveedor' in f) { const n = nOk(f.descuento_proveedor) ?? 0; if (Number.isNaN(n) || n < 0 || n >= 100) return 'El descuento de proveedor va de 0 a 99,99 %.'; out.descuento_proveedor = r2(n); }
      if ('recargo' in f) { const n = nOk(f.recargo); if (n != null && (Number.isNaN(n) || !(n > 0) || n > 50)) return 'El recargo propio es un multiplicador mayor que cero (1,30 = coste × 1,30), o en blanco para usar el de la categoría.'; out.recargo = n == null ? null : Math.round(n * 1e6) / 1e6; }
      if ('nombre' in f) { const t = String(f.nombre || '').trim().slice(0, 200); if (t.length < 3) return 'El nombre es demasiado corto.'; out.nombre = t; }
      if ('unidad' in f) out.unidad = String(f.unidad || 'ud').trim().slice(0, 12) || 'ud';
      if ('activo' in f) out.activo = f.activo !== false;
      return out;
    };

    for (const c of cambios) {
      const nombre = String((c && c.nombre) || '').slice(0, 200);
      try {
        if (c.tipo === 'modelo_fv') {
          if (!mod) { mod = await modeloFVVigente(sb); if (!mod) { errores.push({ nombre, error: 'No hay modelo fotovoltaico vigente.' }); continue; } datos = mod.datos; }
          const ruta = Array.isArray(c.ruta) ? c.ruta.map((x: unknown) => String(x)) : [];
          const valor = c.coste_ud != null ? valorDesdeCosteUd({ factor: c.factor }, c.coste_ud) : nOk(c.valor);
          if (valor == null || Number.isNaN(valor)) { errores.push({ nombre, error: 'Pon un número.' }); continue; }
          const r = ponerRutaFV(datos, ruta, valor);
          if (r.error) { errores.push({ nombre: nombre || ruta.join(' › '), error: r.error }); continue; }
          if (r.antes === r.despues) continue;
          datos = r.datos; modeloTocado = true;
          apunta('modelo_fv', ruta.join('/'), nombre || ruta.join(' › '), { ruta, valor: r.antes }, { ruta, valor: r.despues });
          hechos.push({ origen: 'modelo_fv', nombre: nombre || ruta.join(' › '), antes: { valor: r.antes }, despues: { valor: r.despues } });
        } else if (c.tipo === 'producto') {
          let q = sb.from('productos').select(COLS_PRECIO_PROD);
          q = /^[0-9a-f-]{36}$/i.test(String(c.id || '')) ? q.eq('id', String(c.id)) : q.eq('referencia', String(c.referencia || '')).eq('activo', true);
          const { data: prods } = await q.limit(5);
          if (!prods || !prods.length) { errores.push({ nombre, error: 'Ese producto no está en el catálogo.' }); continue; }
          for (const p of prods) {
            if (c.coste_ud != null) {   // el inversor del catálogo, corregido en el desglose FV
              const base = valorDesdeCosteUd({ factor: c.factor }, c.coste_ud);
              if (!(base > 0)) { errores.push({ nombre: nombre || p.nombre, error: 'Pon un coste mayor que cero.' }); continue; }
              await ponProducto(p, { precio_tarifa: r2(base) }, nombre || p.nombre);
              continue;
            }
            const campos = camposProducto(c.campos);
            if (typeof campos === 'string') { errores.push({ nombre: nombre || p.nombre, error: campos }); continue; }
            await ponProducto(p, campos, nombre || (campos.nombre as string) || p.nombre);
          }
        } else if (c.tipo === 'concepto') {
          const { data: it } = await sb.from('partidas_items').select('id, concepto_libre, precio_fijo, coste_fijo, producto_ref').eq('id', String(c.id || '')).maybeSingle();
          if (!it || it.producto_ref) { errores.push({ nombre, error: 'Ese concepto no existe o sale de un producto del catálogo.' }); continue; }
          const f = c.campos && typeof c.campos === 'object' ? c.campos : {};
          const pf = nOk(f.precio_fijo), cf = 'coste_fijo' in f ? nOk(f.coste_fijo) : undefined;
          if (pf == null || Number.isNaN(pf) || pf < 0) { errores.push({ nombre: nombre || it.concepto_libre, error: 'El precio tiene que ser un número.' }); continue; }
          if (cf !== undefined && cf != null && (Number.isNaN(cf) || cf < 0)) { errores.push({ nombre: nombre || it.concepto_libre, error: 'El coste tiene que ser un número.' }); continue; }
          // deno-lint-ignore no-explicit-any
          const antes: Record<string, any> = {}, despues: Record<string, any> = {};
          if (Number(it.precio_fijo) !== r2(pf)) { antes.precio_fijo = it.precio_fijo; despues.precio_fijo = r2(pf); }
          if (cf !== undefined && String(it.coste_fijo == null ? null : Number(it.coste_fijo)) !== String(cf == null ? null : r2(cf))) { antes.coste_fijo = it.coste_fijo; despues.coste_fijo = cf == null ? null : r2(cf); }
          if (!Object.keys(despues).length) continue;
          const { error } = await sb.from('partidas_items').update(despues).eq('id', it.id);
          if (error) { errores.push({ nombre: nombre || it.concepto_libre, error: error.message }); continue; }
          apunta('concepto', it.id, nombre || it.concepto_libre, Object.assign({ id: it.id }, antes), Object.assign({ id: it.id }, despues));
          hechos.push({ origen: 'concepto', nombre: nombre || it.concepto_libre, antes, despues });
        } else if (c.tipo === 'linea') {
          // Lo corregido en una línea del presupuesto: se busca de dónde sale su precio.
          const cat = String(c.categoria || '');
          const lookup = await lookupDe(cat);
          const titulo = nombre || String(c.descripcion || '').slice(0, 200);
          const ref = String(c.producto_ref || '').trim();
          let hecho = false;
          if (ref) {
            const { data: prods } = await sb.from('productos').select(COLS_PRECIO_PROD).eq('referencia', ref).eq('activo', true).limit(5);
            for (const p of prods || []) {
              const r = productoPara(p, lookup, c.venta, c.coste);
              if (r.error) { errores.push({ nombre: titulo, error: r.error }); hecho = true; continue; }
              await ponProducto(p, r.cambios, p.nombre, r.queda);
              hecho = true;
            }
          }
          if (!hecho && c.partida) {
            const { data: part } = await sb.from('partidas').select('id, agrupada').eq('categoria', cat).eq('codigo', String(c.partida)).maybeSingle();
            if (part && part.agrupada) { errores.push({ nombre: titulo, error: 'Es una partida agrupada: su precio es la suma de varios productos. Cambia esos productos en Ajustes → Precios.' }); continue; }
            if (part) {
              const { data: items } = await sb.from('partidas_items').select('id, concepto_libre, precio_fijo, coste_fijo, producto_ref').eq('partida_id', part.id);
              const limpio = (t: unknown) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
              // deno-lint-ignore no-explicit-any
              const sinProducto = (items || []).filter((x: any) => !x.producto_ref);
              // deno-lint-ignore no-explicit-any
              const it = sinProducto.find((x: any) => limpio(x.concepto_libre) === limpio(c.descripcion)) || (sinProducto.length === 1 ? sinProducto[0] : null);
              if (it) {
                const r = conceptoPara(it, lookup, c.venta, c.coste);
                if (r.error) { errores.push({ nombre: titulo, error: r.error }); continue; }
                // deno-lint-ignore no-explicit-any
                const antes: Record<string, any> = {}, despues: Record<string, any> = {};
                // deno-lint-ignore no-explicit-any
                Object.keys(r.cambios).forEach((k) => { const a = (it as any)[k] == null ? null : Number((it as any)[k]), d = (r.cambios as any)[k]; if (a !== d) { antes[k] = a; despues[k] = d; } });
                if (Object.keys(despues).length) {
                  const { error } = await sb.from('partidas_items').update(despues).eq('id', it.id);
                  if (error) { errores.push({ nombre: titulo, error: error.message }); continue; }
                  apunta('concepto', it.id, it.concepto_libre, Object.assign({ id: it.id }, antes), Object.assign({ id: it.id }, despues));
                  hechos.push({ origen: 'concepto', nombre: it.concepto_libre, antes, despues, queda: r.queda });
                }
                hecho = true;
              }
            }
          }
          if (!hecho) errores.push({ nombre: titulo, error: 'Esta línea no sale de un precio guardado (la calcula el motor o se escribió a mano): no hay nada que cambiar en la base.' });
        } else errores.push({ nombre, error: 'Cambio desconocido.' });
      } catch (e) { errores.push({ nombre, error: String((e as Error)?.message || e) }); }
    }
    if (modeloTocado && mod) {
      const { error } = await sb.from('motor_modelos').update({ datos }).eq('id', mod.id);
      if (error) return json({ error: 'No se pudo guardar el modelo fotovoltaico: ' + error.message, errores }, 500);
    }
    if (apuntes.length) { try { await sb.from('precios_cambios').insert(apuntes); } catch (_) { /* sin historial el cambio vale igual */ } }
    return json({ ok: true, hechos, errores });
  }

  if (b.accion === 'precios_margen') {
    const ids: string[] = [...new Set<string>((Array.isArray(b.ids) ? b.ids : []).map((x: unknown) => String(x)).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 6000);
    if (!ids.length) return json({ error: 'No hay productos a los que cambiar el margen.' }, 400);
    const TROZO = 100;   // los ids van en la dirección de la consulta: de cien en cien
    // deno-lint-ignore no-explicit-any
    const prods: any[] = [];
    for (let i = 0; i < ids.length; i += TROZO) {
      const { data, error } = await sb.from('productos').select(COLS_PRECIO_PROD + ', tarifa:tarifas(nombre)').in('id', ids.slice(i, i + TROZO)).eq('activo', true);
      if (error) return json({ error: 'No se pudo leer el catálogo: ' + error.message }, 500);
      prods.push(...(data || []));
    }
    const { data: coef } = await sb.from('tablas_lookup').select('categoria, clave, entrada, valor')
      .in('clave', ['recargo_sobre_coste', 'costes_complementarios_pct']).eq('entrada', 'defecto');
    // deno-lint-ignore no-explicit-any
    const lookupDe = (p: any) => { const cat = categoriaDeTarifa(p && p.tarifa && p.tarifa.nombre); return (coef || []).filter((x: any) => x.categoria === cat); };
    // deno-lint-ignore no-explicit-any
    const plan = planMargen(prods, lookupDe, b.margen) as any;
    if (plan.error) return json({ error: plan.error }, 400);
    const margen = Math.round(Number(String(b.margen).replace(',', '.')) * 100) / 100;
    // deno-lint-ignore no-explicit-any
    const ejemplos = plan.cambiar.slice().sort((x: any, y: any) => y.venta_antes - x.venta_antes).slice(0, 3)
      // deno-lint-ignore no-explicit-any
      .map((x: any) => ({ nombre: x.nombre, venta_antes: x.venta_antes, venta: x.venta }));
    // deno-lint-ignore no-explicit-any
    const motivos: Record<string, number> = {}; plan.saltados.forEach((x: any) => { motivos[x.motivo] = (motivos[x.motivo] || 0) + 1; });
    const resumen = { margen, recargo: plan.recargo, n_cambiar: plan.cambiar.length, n_iguales: plan.iguales, n_saltados: plan.saltados.length, motivos,
      n_no_estan: ids.length - prods.length, margen_antes: plan.margen_antes, pvp: plan.pvp, ejemplos };
    if (b.probar) return json(Object.assign({ ok: true, probar: true }, resumen));
    if (!plan.cambiar.length) return json(Object.assign({ ok: true, hechos: 0 }, resumen));
    const hechosIds = new Set<string>();
    let fallo = '';
    // deno-lint-ignore no-explicit-any
    const aCambiar: string[] = plan.cambiar.map((x: any) => String(x.id));
    for (let i = 0; i < aCambiar.length && !fallo; i += TROZO) {
      const { data, error } = await sb.from('productos').update({ recargo: plan.recargo }).in('id', aCambiar.slice(i, i + TROZO)).select('id');
      if (error) { fallo = error.message; break; }
      // deno-lint-ignore no-explicit-any
      (data || []).forEach((x: any) => hechosIds.add(String(x.id)));
    }
    let apuntado = true;
    if (hechosIds.size) {
      const etiqueta = String(b.etiqueta || '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Catálogo';
      const pctTxt = String(margen).replace('.', ',');
      // deno-lint-ignore no-explicit-any
      const detalle = plan.cambiar.filter((x: any) => hechosIds.has(String(x.id))).map((x: any) => [x.id, x.antes]);
      const { error } = await sb.from('precios_cambios').insert(Object.assign({
        origen: 'margen', clave: etiqueta, descripcion: ('Margen al ' + pctTxt + ' % · ' + hechosIds.size + (hechosIds.size === 1 ? ' producto · ' : ' productos · ') + etiqueta).slice(0, 300),
        antes: { n: hechosIds.size, margen_min: plan.margen_antes.min, margen_max: plan.margen_antes.max },
        despues: { n: hechosIds.size, margen, recargo: plan.recargo }, detalle, desde: 'configuracion', presupuesto_id: null,
      }, quien));
      if (error) apuntado = false;
    }
    if (fallo) return json(Object.assign({ error: 'Se cambió el margen de ' + hechosIds.size + ' de ' + aCambiar.length + ' productos y luego falló: ' + fallo, hechos: hechosIds.size, apuntado }, resumen), 500);
    return json(Object.assign({ ok: true, hechos: hechosIds.size, apuntado }, resumen));
  }

  if (b.accion === 'precios_deshacer') {
    const id = String(b.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Falta el cambio.' }, 400);
    const { data: c } = await sb.from('precios_cambios').select('*').eq('id', id).maybeSingle();
    if (!c) return json({ error: 'Ese cambio no está en el historial.' }, 404);
    if (c.deshecho_en) return json({ error: 'Ese cambio ya se deshizo.' }, 409);
    // deno-lint-ignore no-explicit-any
    const antes = (c.antes || {}) as Record<string, any>;
    if (c.origen === 'modelo_fv') {
      const mod = await modeloFVVigente(sb);
      if (!mod) return json({ error: 'No hay modelo fotovoltaico vigente.' }, 404);
      const ahora = leerRutaFV(mod.datos, antes.ruta);
      if (ahora === undefined) return json({ error: 'Ese precio ya no está en el modelo.' }, 409);
      const r = ponerRutaFV(mod.datos, antes.ruta, antes.valor, { vacio: true });
      if (r.error) return json({ error: r.error }, 400);
      const { error } = await sb.from('motor_modelos').update({ datos: r.datos }).eq('id', mod.id);
      if (error) return json({ error: 'No se pudo guardar el modelo: ' + error.message }, 500);
    } else if (c.origen === 'producto' || c.origen === 'concepto') {
      const campos = Object.assign({}, antes); delete campos.id;
      if (!antes.id || !Object.keys(campos).length) return json({ error: 'Ese cambio no guarda lo que había: no se puede deshacer.' }, 409);
      const { error } = await sb.from(c.origen === 'producto' ? 'productos' : 'partidas_items').update(campos).eq('id', antes.id);
      if (error) return json({ error: 'No se pudo deshacer: ' + error.message }, 500);
    } else if (c.origen === 'margen') {
      // Un margen puesto a un grupo: cada producto vuelve al recargo que tenía.
      // Solo los que siguen como los dejó aquel cambio: lo retocado después se respeta.
      const detalle: unknown[] = Array.isArray(c.detalle) ? c.detalle : [];
      const rec = Number((c.despues || {}).recargo);
      if (!detalle.length || !(rec > 0)) return json({ error: 'Ese cambio no guarda lo que había: no se puede deshacer.' }, 409);
      const grupos: Record<string, string[]> = {};
      // deno-lint-ignore no-explicit-any
      detalle.forEach((x: any) => { if (!Array.isArray(x) || !/^[0-9a-f-]{36}$/i.test(String(x[0]))) return; const k = x[1] == null ? '' : String(Number(x[1])); (grupos[k] = grupos[k] || []).push(String(x[0])); });
      let vueltos = 0;
      for (const k of Object.keys(grupos)) {
        for (let i = 0; i < grupos[k].length; i += 100) {
          const { data, error } = await sb.from('productos').update({ recargo: k === '' ? null : Number(k) }).in('id', grupos[k].slice(i, i + 100)).eq('recargo', rec).select('id');
          if (error) return json({ error: 'No se pudo deshacer del todo (' + vueltos + ' productos sí volvieron): ' + error.message }, 500);
          vueltos += (data || []).length;
        }
      }
      await sb.from('precios_cambios').update({ deshecho_en: new Date().toISOString(), deshecho_por: quien.nombre }).eq('id', id);
      return json({ ok: true, vueltos, sin_tocar: detalle.length - vueltos });
    } else return json({ error: 'Ese cambio no se puede deshacer.' }, 400);
    await sb.from('precios_cambios').update({ deshecho_en: new Date().toISOString(), deshecho_por: quien.nombre }).eq('id', id);
    return json({ ok: true });
  }
  return json({ error: 'Acción de precios desconocida.' }, 400);
}

const COLS_CATALOGAR = 'id, descripcion, detalle_tecnico, unidad, precio_tarifa, precio_venta, precio_coste, iva, origen_inputs';

async function atender(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  // --- quién llama ------------------------------------------------------------
  const autorizacion = req.headers.get('Authorization') || '';
  if (!autorizacion) return json({ error: 'Falta la sesión.' }, 401);
  const comoUsuario = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: autorizacion } },
  });
  const { data: { user } } = await comoUsuario.auth.getUser();
  if (!user) return json({ error: 'Sesión no válida.' }, 401);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data: yo } = await sb.from('empleados').select('id, rol').eq('user_id', user.id).maybeSingle();
  if (!yo || !['presupuestos', 'admin', 'colaborador'].includes(String(yo.rol))) {
    return json({ error: 'El motor de presupuestos es de presupuestos, colaboradores y Administración.' }, 403);
  }

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: 'Petición mal formada.' }, 400); }

  // --- precios cambiados a mano (Enzo, 10-11-2026) -------------------------------
  if (typeof b.accion === 'string' && b.accion.startsWith('precios_')) {
    if (!['presupuestos', 'admin'].includes(String(yo.rol))) return json({ error: 'Cambiar precios es de presupuestos y Administración.' }, 403);
    return await accionPrecios(sb, yo, b);
  }

  // --- un producto nuevo en el catálogo propio (Enzo, 27-10-2026) ---------------
  // Lo que no está en ninguna tarifa se crea aquí al añadirlo a un presupuesto y
  // queda para el futuro: precio_tarifa = coste y recargo = venta ÷ coste (si no
  // hay coste, precio_tarifa = venta sin recargo).
  if (b.accion === 'crear_producto') {
    if (yo.rol === 'colaborador') return json({ error: 'Crear productos es de presupuestos y Administración.' }, 403);
    const nombre = String(b.nombre || '').trim().slice(0, 200);
    const venta = Math.round((Number(b.venta) || 0) * 100) / 100;
    const coste = b.coste == null || b.coste === '' ? null : Math.round((Number(b.coste) || 0) * 100) / 100;
    const unidad = String(b.unidad || 'ud').trim().slice(0, 12) || 'ud';
    const FAMILIAS = ['equipo', 'material', 'mano_obra', 'servicio', 'tramite', 'otro'];
    const familia = FAMILIAS.includes(String(b.familia)) ? String(b.familia) : 'material';
    const detalle = String(b.detalle_tecnico || '').trim().slice(0, 1000) || null;
    if (nombre.length < 3) return json({ error: 'Pon un nombre de al menos 3 letras.' }, 400);
    if (!(venta > 0)) return json({ error: 'Pon el precio de venta.' }, 400);
    if (coste != null && coste > venta) return json({ error: 'El coste no puede ser mayor que la venta.' }, 400);
    const { data: prov } = await sb.from('proveedores').select('id').ilike('nombre', 'Sysefen%').limit(1).maybeSingle();
    if (!prov) return json({ error: 'No existe el proveedor Sysefen en el catálogo.' }, 500);
    let { data: tarifa } = await sb.from('tarifas').select('id').eq('proveedor_id', prov.id).eq('nombre', 'Catálogo propio').maybeSingle();
    if (!tarifa) {
      const r = await sb.from('tarifas').insert({ proveedor_id: prov.id, nombre: 'Catálogo propio', vigente_desde: new Date().toISOString().slice(0, 10) }).select('id').single();
      if (r.error) return json({ error: 'No se pudo crear la tarifa propia: ' + r.error.message }, 500);
      tarifa = r.data;
    }
    const slug = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
    const referencia = 'SY-' + slug + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const fila = {
      tarifa_id: tarifa.id, referencia, nombre, familia, unidad,
      precio_tarifa: coste != null && coste > 0 ? coste : venta, descuento_proveedor: 0, iva: 21,
      detalle_tecnico: detalle, especificaciones: [],
      atributos: coste != null && coste > 0 ? { propio: true } : { propio: true, sin_recargo: true },
      recargo: coste != null && coste > 0 ? Math.round(venta / coste * 1e6) / 1e6 : null, aplica_cdc: false, activo: true,
    };
    const { data: prod, error: errProd } = await sb.from('productos').insert(fila).select('referencia, nombre, familia, unidad, precio_tarifa, detalle_tecnico, especificaciones, iva, recargo').single();
    if (errProd) return json({ error: 'No se pudo crear el producto: ' + errProd.message }, 500);
    return json({ ok: true, producto: Object.assign({}, prod, { venta, coste }) });
  }

  // --- los precios del catálogo, al día en uno ya guardado (Enzo, 11-12-2026) ----
  // «Actualicé los precios con un margen de 40… dame una opción de refresh de
  // precios según catálogo, por si se cambiaron los precios y quiero actualizar ese
  // presu.» Las líneas que salieron del catálogo vuelven a mirar su producto: precio
  // y coste de hoy. Las que calculó el motor no son de aquí (se ponen al día con
  // «Cambiar los datos y recalcular») y las de precio escrito a mano solo si se pide
  // (`forzar`: ids de línea). Sin `aplicar` solo dice qué pasaría.
  //   { accion: 'al_dia', presupuesto_id, aplicar, forzar: [id de línea…] }
  if (b.accion === 'al_dia') {
    const id = String(b.presupuesto_id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Falta el presupuesto.' }, 400);
    const { data: pre } = await sb.from('presupuestos').select('id, dto_global_pct, cliente_id, visita_id, categoria, datos_motor, motor_version, firmado_at, respuesta_cliente').eq('id', id).maybeSingle();
    if (!pre) return json({ error: 'Ese presupuesto no existe.' }, 404);
    if (!(await clienteDeColaborador(sb, yo, pre.cliente_id, pre.visita_id))) return json({ error: SOLO_SUS_CLIENTES }, 403);
    if (pre.firmado_at || pre.respuesta_cliente === 'aceptado') return json({ error: 'Ese presupuesto ya lo aceptó el cliente: sus precios no se cambian. Guárdalo como presupuesto nuevo y actualiza ese.', codigo: 'aceptado' }, 409);
    const { data: ls } = await sb.from('presupuesto_lineas')
      .select('id, producto_ref, descripcion, cantidad, unidad, precio_tarifa, precio_coste, dto_linea_pct, origen, origen_inputs').eq('presupuesto_id', id).order('orden');
    // deno-lint-ignore no-explicit-any
    const lineas: any[] = ls || [];
    const { data: lookupRec } = await sb.from('tablas_lookup').select('clave, entrada, valor').eq('categoria', String(pre.categoria || ''));
    const refs = [...new Set(lineas.filter((l) => l.origen === 'manual' && l.producto_ref).map((l) => String(l.producto_ref)))];
    // deno-lint-ignore no-explicit-any
    const prods: Record<string, any> = {};
    if (refs.length) {
      const { data: ps, error: errP } = await sb.from('productos')
        .select('referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, atributos, activo, recargo, aplica_cdc').in('referencia', refs);
      if (errP) return json({ error: 'No se pudo leer el catálogo: ' + errP.message }, 500);
      // La misma referencia puede estar en dos tarifas: manda la que sigue activa.
      // deno-lint-ignore no-explicit-any
      (ps || []).forEach((p: any) => { const ya = prods[p.referencia]; if (!ya || (ya.activo === false && p.activo !== false)) prods[p.referencia] = p; });
    }
    const forzar = new Set((Array.isArray(b.forzar) ? b.forzar : []).map((x: unknown) => String(x)));
    const interno = yo.rol !== 'colaborador';   // el coste no sale de la casa
    // deno-lint-ignore no-explicit-any
    const filas: any[] = [], quedan: any[] = [], cambiadas: any[] = [];
    let ajenas = 0;
    for (const l of lineas) {
      // deno-lint-ignore no-explicit-any
      const r: any = lineaAlDia(l, prods[String(l.producto_ref || '')] || null, lookupRec || []);
      if (r.estado === 'ajena') { ajenas += 1; quedan.push(l); continue; }
      const forzada = r.estado === 'a_mano' && forzar.has(String(l.id));
      const cambia = r.estado === 'cambia' || forzada;
      // deno-lint-ignore no-explicit-any
      let nueva: any = l;
      if (cambia) {
        const inc = Number(r.incremento_pct) || 0;
        const oi = Object.assign({}, r.origen_inputs, inc > 0 ? { incremento: { pct: inc, base: r.despues } } : {});
        nueva = Object.assign({}, l, { precio_tarifa: inc > 0 ? precioIncrementado(r.despues, inc) : r.despues, precio_coste: r.coste, origen_inputs: oi });
        cambiadas.push({ id: l.id, producto_ref: String(l.producto_ref), antes: r.antes, fila: { precio_tarifa: nueva.precio_tarifa, precio_coste: nueva.precio_coste, origen_inputs: oi } });
      }
      quedan.push(nueva);
      filas.push(Object.assign({
        id: l.id, descripcion: l.descripcion, producto_ref: l.producto_ref, cantidad: Number(l.cantidad) || 0, unidad: l.unidad || 'ud',
        estado: r.estado, cambia, antes: r.estado === 'sin_producto' ? null : r.antes, despues: r.estado === 'sin_producto' ? null : r.despues,
        // Mismo precio y otro coste: cambia lo que se gana, no lo que ve el cliente.
        solo_coste: cambia && Math.abs(Number(r.antes) - Number(r.despues)) < 0.005,
      }, interno && r.estado !== 'sin_producto' ? { coste_antes: r.coste_antes, coste: r.coste } : {}));
    }
    const dto = Number(pre.dto_global_pct || 0);
    const antes = cadenaPrecios(lineas, dto), despues = cadenaPrecios(quedan, dto);
    const respuesta = Object.assign({
      ok: true, presupuesto_id: id, lineas: filas, ajenas, cambian: cambiadas.length, dto_global_pct: dto,
      totales: { antes: antes.total, despues: despues.total },
    }, interno ? { coste: { antes: totalCoste(lineas).total, despues: totalCoste(quedan).total } } : {});
    if (b.aplicar !== true || !cambiadas.length) return json(Object.assign(respuesta, { aplicado: false }));
    for (const c of cambiadas) {
      const { error: errL } = await sb.from('presupuesto_lineas').update(c.fila).eq('id', c.id);
      if (errL) return json({ error: 'No se pudo cambiar el precio de una línea: ' + errL.message }, 500);
    }
    await sumarGuardado(sb, id, quedan, dto);
    // Que «Cambiar los datos y recalcular» no devuelva los precios de antes: lo
    // añadido del catálogo queda apuntado «sin tocar», y así sigue al catálogo.
    // deno-lint-ignore no-explicit-any
    const dm: any = pre.datos_motor && typeof pre.datos_motor === 'object' ? pre.datos_motor : null;
    if (dm && dm.app && typeof dm.app === 'object' && Array.isArray(dm.app.extra)) {
      let tocado = false;
      // deno-lint-ignore no-explicit-any
      const extra = dm.app.extra.map((x: any) => {
        const p = x && x.producto_ref ? prods[String(x.producto_ref)] : null;
        if (!p) return x;
        const escrito = Number(x.precio_tarifa) || 0;
        const suya = cambiadas.some((c) => c.producto_ref === String(x.producto_ref) && (Math.abs(escrito - Number(c.antes)) < 0.005 || Math.abs(escrito - Number(x.precio_catalogo)) < 0.005));
        if (!suya) return x;
        tocado = true;
        return Object.assign({}, x, { precio_tarifa: Number(p.precio_tarifa), precio_catalogo: Number(p.precio_tarifa) });
      });
      if (tocado) await sb.from('presupuestos').update({ datos_motor: Object.assign({}, dm, { app: Object.assign({}, dm.app, { extra }) }) }).eq('id', id);
    }
    return json(Object.assign(respuesta, { aplicado: true }));
  }

  // --- volver a sumar uno ya guardado ------------------------------------------
  if (b.recalcular === true) {
    const id = String(b.presupuesto_id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Falta el presupuesto.' }, 400);
    const { data: pre } = await sb.from('presupuestos').select('id, dto_global_pct, cliente_id, visita_id, categoria, datos_motor, motor_version').eq('id', id).maybeSingle();
    if (!pre) return json({ error: 'Ese presupuesto no existe.' }, 404);
    if (!(await clienteDeColaborador(sb, yo, pre.cliente_id, pre.visita_id))) return json({ error: SOLO_SUS_CLIENTES }, 403);
    // Líneas nuevas al modificar un presupuesto guardado (Enzo, 6-11-2026): del
    // catálogo (con el recargo de la categoría, como las añadidas al generar) o
    // libres (lo escrito es la venta). Se insertan detrás de las que hay.
    // deno-lint-ignore no-explicit-any
    const nuevas: any[] = Array.isArray(b.lineas_nuevas) ? b.lineas_nuevas.slice(0, 100) : [];
    // Lo que entra solo detrás de lo añadido (acompanan.js): se le cuenta a la app.
    const acompanan: string[] = [];
    if (nuevas.length) {
      const { data: lookupRec } = await sb.from('tablas_lookup').select('clave, entrada, valor').eq('categoria', String(pre.categoria || ''));
      const refsNuevas = [...new Set(nuevas.map((l) => String(l.producto_ref || '')).filter(Boolean))];
      // deno-lint-ignore no-explicit-any
      const prodsNuevas: Record<string, any> = {};
      if (refsNuevas.length) {
        const cols = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, especificaciones, iva, atributos, activo';
        let prods = (await sb.from('productos').select(cols + ', recargo, aplica_cdc').in('referencia', refsNuevas)).data;
        if (!prods) prods = (await sb.from('productos').select(cols).in('referencia', refsNuevas)).data;
        (prods || []).forEach((p) => { if (!prodsNuevas[p.referencia]) prodsNuevas[p.referencia] = p; });
      }
      const { data: ultima } = await sb.from('presupuesto_lineas').select('orden').eq('presupuesto_id', id).order('orden', { ascending: false }).limit(1).maybeSingle();
      let orden = Number(ultima?.orden || 0);
      const filas = nuevas.map((l) => {
        const prod = prodsNuevas[String(l.producto_ref || '')] || null;
        const m = lineaManual(l, prod, lookupRec || []);
        if (!prod && !String(l.descripcion || '').trim()) return null;
        // El coste del catálogo se puede corregir al añadir la línea (13-11-2026):
        // si viene escrito, manda sobre el que sale del producto.
        if (prod && l.precio_coste != null && l.precio_coste !== '' && Number.isFinite(Number(l.precio_coste)) && Number(l.precio_coste) >= 0) {
          m.precio_coste = Math.round(Number(l.precio_coste) * 100) / 100;
          m.origen_inputs = Object.assign({}, m.origen_inputs || {}, { coste_escrito: m.precio_coste });
        }
        orden += 1;
        return {
          presupuesto_id: id, orden, seccion: m.seccion || 'Otros', producto_ref: m.producto_ref, descripcion: m.descripcion,
          detalle_tecnico: m.detalle_tecnico, especificaciones: m.especificaciones || [], cantidad: m.cantidad, unidad: m.unidad,
          precio_tarifa: m.precio_tarifa, precio_coste: m.precio_coste, dto_linea_pct: m.dto_linea_pct || 0, precio_venta: 0,
          iva: m.iva == null ? 21 : m.iva, origen: 'manual', origen_regla_id: null, origen_inputs: m.origen_inputs, confirmada: true,
        };
      }).filter(Boolean);
      // Lo que acompaña a lo que se añade ahora (Enzo, 17-12-2026; acompanan.js): con una
      // batería, su mano de obra si el presupuesto no la lleva; con un aire de conductos,
      // sus dos rejillas. Solo por lo que entra ahora: lo que ya estaba guardado no cambia.
      // Si algo de esto falla, las líneas pedidas se añaden igual.
      if (filas.length && !/aislada/i.test(String(pre.motor_version || ''))) {
        try {
          const { data: yaHay } = await sb.from('presupuesto_lineas').select('id, producto_ref, descripcion, cantidad, seccion, origen_inputs').eq('presupuesto_id', id);
          const colsA = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, especificaciones, iva, atributos, activo';
          const refsViejas = [...new Set((yaHay || []).map((l) => String(l.producto_ref || '')).filter((r) => r && !prodsNuevas[r]))];
          // deno-lint-ignore no-explicit-any
          const prodsAco: Record<string, any> = Object.assign({}, prodsNuevas);
          if (refsViejas.length) {
            const { data: pv } = await sb.from('productos').select('referencia, nombre, familia, atributos').in('referencia', refsViejas);
            (pv || []).forEach((p) => { if (!prodsAco[p.referencia]) prodsAco[p.referencia] = p; });
          }
          const aco = acompanantesNuevas(yaHay || [], filas, prodsAco);
          // deno-lint-ignore no-explicit-any
          const refsPoner = aco.poner.map((x: any) => String(x.producto_ref));
          if (refsPoner.length) {
            let pp = (await sb.from('productos').select(colsA + ', recargo, aplica_cdc').in('referencia', refsPoner).eq('activo', true)).data;
            if (!pp) pp = (await sb.from('productos').select(colsA).in('referencia', refsPoner).eq('activo', true)).data;
            // deno-lint-ignore no-explicit-any
            aco.poner.forEach((x: any) => {
              const prod = (pp || []).find((p) => p.referencia === x.producto_ref);
              if (!prod) return;
              const m = lineaManual({ producto_ref: x.producto_ref, descripcion: prod.nombre, cantidad: x.cantidad, unidad: prod.unidad || 'ud', seccion: x.seccion, iva: prod.iva }, prod, lookupRec || []);
              orden += 1;
              filas.push({
                presupuesto_id: id, orden, seccion: m.seccion || 'Otros', producto_ref: m.producto_ref, descripcion: m.descripcion,
                detalle_tecnico: m.detalle_tecnico, especificaciones: prod.especificaciones || [], cantidad: m.cantidad, unidad: m.unidad,
                precio_tarifa: m.precio_tarifa, precio_coste: m.precio_coste, dto_linea_pct: 0, precio_venta: 0,
                iva: m.iva == null ? 21 : m.iva, origen: 'manual', origen_regla_id: null,
                origen_inputs: { auto: AUTO_ACOMPANA, ref: String(x.producto_ref), por: x.por }, confirmada: Number(m.precio_tarifa) > 0,
              });
              acompanan.push((Number(m.cantidad) || 1) + ' × ' + m.descripcion);
            });
          }
          // deno-lint-ignore no-explicit-any
          for (const a of aco.ajustar as any[]) {
            const { error: errA } = await sb.from('presupuesto_lineas').update({ cantidad: a.cantidad }).eq('id', a.id);
            if (!errA) acompanan.push('rejillas: ahora ' + a.cantidad);
          }
        } catch (_) { /* sin lo que acompaña, lo pedido se añade igual */ }
      }
      if (filas.length) {
        const { error: errN } = await sb.from('presupuesto_lineas').insert(filas);
        if (errN) return json({ error: 'No se pudieron añadir las líneas nuevas: ' + errN.message }, 500);
      }
    }
    const { data: ls } = await sb.from('presupuesto_lineas')
      .select('id, cantidad, precio_tarifa, precio_coste, dto_linea_pct, origen_inputs').eq('presupuesto_id', id).order('orden');
    // El incremento oculto al modificar uno guardado (Enzo, 2-12-2026: «no veo el
    // incremento oculto en modificar un presupuesto existente»). Si la app lo manda
    // (0 = quitarlo), cada línea vuelve a su precio de antes del incremento (el que
    // guarda en origen_inputs.incremento, o el suyo si no llevaba) y se le pone el
    // nuevo. Una línea a la que se le acaba de escribir el precio llega sin apunte:
    // lo escrito es el precio sin incremento. Sin dato, no se toca nada.
    if (b.incremento_pct != null && pre.motor_version !== 'teamleader') {
      const inc = incrementoValido(b.incremento_pct);
      for (const l of ls || []) {
        const cambio = incrementoEnGuardada(l, inc);
        if (!cambio) continue;
        const { error: errI } = await sb.from('presupuesto_lineas').update(cambio).eq('id', l.id);
        if (errI) return json({ error: 'No se pudo poner el incremento: ' + errI.message }, 500);
        l.precio_tarifa = cambio.precio_tarifa;
      }
      // Que «Cambiar los datos y recalcular» lo recuerde también.
      // deno-lint-ignore no-explicit-any
      const dm: any = pre.datos_motor && typeof pre.datos_motor === 'object' ? pre.datos_motor : null;
      if (dm && dm.app && typeof dm.app === 'object' && Number(dm.app.inc || 0) !== inc) {
        await sb.from('presupuestos').update({ datos_motor: Object.assign({}, dm, { app: Object.assign({}, dm.app, { inc }) }) }).eq('id', id);
      }
    }
    const dto = b.dto_global_pct != null ? Number(b.dto_global_pct) : Number(pre.dto_global_pct || 0);
    const { t, coste } = await sumarGuardado(sb, id, ls || [], dto);
    // Las líneas añadidas a mano pasan al catálogo propio (30-10-2026).
    let catalogados = 0;
    try {
      const { data: sueltas } = await sb.from('presupuesto_lineas').select(COLS_CATALOGAR).eq('presupuesto_id', id).eq('origen', 'manual').is('producto_ref', null);
      catalogados = await catalogarLineas(sb, sueltas || [], 'presupuesto');
    } catch (_) { /* el catálogo no para el recálculo */ }
    return json({ ok: true, presupuesto_id: id, dto_global_pct: dto, catalogados, acompanan, totales: {
      bruto: t.total_bruto, dto_linea: t.total_dto_linea, subtotal: t.subtotal,
      dto_global: t.total_dto_global, total: t.total, coste: coste.total, lineas_sin_coste: coste.lineas_sin_coste },
      // Interno (1.4): lo que gana Sysefen y el descuento que aguanta. Nunca al cliente.
      resumen: resumenDe(ls || []) });
  }
  const uuid = (v: unknown) => (/^[0-9a-f-]{36}$/i.test(String(v || '')) ? String(v) : null);
  const visitaId = uuid(b.visita_id);
  const categoria = String(b.categoria || '');
  if (!categoria) return json({ error: 'Falta la categoría.' }, 400);
  const guardar = b.guardar !== false;
  // Presupuesto libre (Enzo, 6-11-2026): sin datos que rellenar ni reglas; se
  // monta de cero con líneas del catálogo o libres. También sirve para las
  // categorías que aún no tienen reglas publicadas (electricidad).
  const libre = b.libre === true;

  // --- los datos ---------------------------------------------------------------
  // De la ficha de una visita, o a secas: se presupuesta muchas veces sin haber
  // ido a ver nada, y la visita, cuando la hay, es antes y esto es después.
  let datos = b.datos && typeof b.datos === 'object' ? b.datos : null;
  let fichaId: string | null = uuid(b.ficha_id);
  let clienteId = uuid(b.cliente_id);
  if (visitaId) {
    const { data: visita } = await sb.from('visitas').select('id, cliente_id').eq('id', visitaId).maybeSingle();
    if (!visita) return json({ error: 'Esa visita no existe.' }, 404);
    clienteId = clienteId || visita.cliente_id || null;
    if (!datos) {
      const { data: ficha } = await sb.from('visita_fichas')
        .select('id, datos').eq('visita_id', visitaId).eq('categoria', categoria).maybeSingle();
      if (!ficha) return json({ error: 'Esa visita no tiene ficha de ' + categoria + '.' }, 400);
      datos = ficha.datos || {};
      fichaId = ficha.id;
    }
  } else if (!datos) {
    if (!libre) return json({ error: 'Sin visita hay que mandar los datos.' }, 400);
    datos = {};
  }
  // Colaborador: solo con una visita o un cliente suyos (sin cliente, nada).
  if (!(await clienteDeColaborador(sb, yo, clienteId, visitaId))) return json({ error: SOLO_SUS_CLIENTES }, 403);
  // Lo que recibe el motor, tal cual llega (de la ficha o de la pantalla): se guarda con
  // el presupuesto para poder cambiar los datos y recalcular después (etapa 129).
  const datosRecibidos = datos;

  // --- cambiar los datos de uno ya guardado y recalcularlo (Enzo, 26-11-2026) ----
  // «Cuando quiera modificar un presupuesto, que pueda hacerlo modificando datos del
  // mismo y recalculando.» Con `reemplazar_id` y guardar, lo calculado no crea un
  // presupuesto nuevo: sustituye las líneas del que ya existe, que conserva su número,
  // su oferta de Teamleader, su envío y su enlace. Uno ya aceptado no se toca.
  const reemplazarId = guardar ? uuid(b.reemplazar_id) : null;
  // deno-lint-ignore no-explicit-any
  let previo: any = null;
  if (reemplazarId) {
    const { data: pre } = await sb.from('presupuestos').select('id, categoria, cliente_id, visita_id, estado, respuesta_cliente, firmado_at, motor_version').eq('id', reemplazarId).maybeSingle();
    if (!pre) return json({ error: 'El presupuesto que se iba a cambiar ya no existe.' }, 404);
    if (!(await clienteDeColaborador(sb, yo, pre.cliente_id, pre.visita_id))) return json({ error: SOLO_SUS_CLIENTES }, 403);
    if (pre.firmado_at || pre.respuesta_cliente === 'aceptado') return json({ error: 'Ese presupuesto ya lo aceptó el cliente: no se cambia. Guárdalo como presupuesto nuevo.', codigo: 'aceptado' }, 409);
    if (String(pre.categoria) !== categoria) return json({ error: 'Ese presupuesto es de otro tipo de trabajo: guárdalo como presupuesto nuevo.', codigo: 'otra_categoria' }, 409);
    if (pre.motor_version === 'teamleader') return json({ error: 'Ese presupuesto se hizo en Teamleader: no se recalcula desde aquí.', codigo: 'teamleader' }, 409);
    previo = pre;
  }
  // «Guardar como presupuesto nuevo» desde uno que se estaba recalculando: apunta al que le dio origen.
  const copiaDe = guardar && !reemplazarId ? uuid(b.copia_de) : null;

  // --- la configuración vigente ------------------------------------------------
  const { data: conjunto } = await sb.from('conjuntos_reglas')
    .select('id, version').eq('categoria', categoria).is('vigente_hasta', null)
    .order('vigente_desde', { ascending: false }).limit(1).maybeSingle();
  if (!conjunto && !libre) {
    return json({ error: 'Todavía no hay reglas publicadas para ' + categoria + '.' }, 409);
  }
  const conjuntoId: string | null = conjunto ? conjunto.id : null;

  const [variables, lookup, reglasR, manoObra, dtos] = await Promise.all([
    // por_cada (etapa 48): la variable se calcula por estancia. Sin pedirla
    // aquí, el motor la calculaba fuera y no encontraba los m².
    sb.from('variables_derivadas').select('codigo, formula, orden, por_cada').eq('categoria', categoria).order('orden'),
    sb.from('tablas_lookup').select('clave, entrada, valor').eq('categoria', categoria),
    conjuntoId ? sb.from('reglas').select('*').eq('conjunto_id', conjuntoId).eq('activa', true) : Promise.resolve({ data: [] }),
    conjuntoId ? sb.from('mano_obra').select('*').eq('conjunto_id', conjuntoId) : Promise.resolve({ data: [] }),
    sb.from('politica_descuentos').select('ambito, familia, descuento_pct').eq('activa', true),
  ]);

  // Las partidas a las que apunten esas reglas, con sus renglones.
  const partidaIds = [...new Set((reglasR.data || []).map((r) => r.partida_id).filter(Boolean))];
  // deno-lint-ignore no-explicit-any
  const partidas: Record<string, any> = {};
  if (partidaIds.length) {
    // agrupada y detalle_tecnico (etapa 72b); si la base aún no los tiene, se piden sin ellos.
    let ps = (await sb.from('partidas').select('id, codigo, nombre, agrupada, detalle_tecnico').in('id', partidaIds)).data;
    if (!ps) ps = (await sb.from('partidas').select('id, codigo, nombre').in('id', partidaIds)).data;
    const { data: items } = await sb.from('partidas_items').select('*').in('partida_id', partidaIds).order('orden');
    (ps || []).forEach((p) => { partidas[p.id] = { codigo: p.codigo, nombre: p.nombre, agrupada: !!p.agrupada, detalle_tecnico: p.detalle_tecnico || null, items: [] }; });
    (items || []).forEach((it) => { if (partidas[it.partida_id]) partidas[it.partida_id].items.push(it); });
  }

  // El catálogo: solo las referencias que se pueden llegar a usar.
  // deno-lint-ignore no-explicit-any
  const refDeItem = (i: any) => i.producto_ref;
  const refs = [
    ...(reglasR.data || []).map((r) => r.producto_ref),
    ...Object.values(partidas).flatMap((p) => (p.items || []).map(refDeItem)),
  ].filter(Boolean);
  // deno-lint-ignore no-explicit-any
  const productos: Record<string, any> = {};
  let tarifaId: string | null = null;
  if (refs.length) {
    // recargo y aplica_cdc (1.4, etapa 72 del 09-10-2026): el margen propio del
    // producto. Si la base aún no tiene las columnas, se piden sin ellas.
    const columnas = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, especificaciones, iva, atributos, tarifa_id, activo';
    let prods = (await sb.from('productos').select(columnas + ', recargo, aplica_cdc').in('referencia', [...new Set(refs)]).eq('activo', true)).data;
    if (!prods) prods = (await sb.from('productos').select(columnas).in('referencia', [...new Set(refs)]).eq('activo', true)).data;
    (prods || []).forEach((p) => {
      // Si una referencia está en dos tarifas, manda la primera que llegue: el
      // catálogo las tiene separadas por proveedor y no se mezclan.
      if (!productos[p.referencia]) { productos[p.referencia] = p; tarifaId = tarifaId || p.tarifa_id; }
    });
  }

  // --- calcular -----------------------------------------------------------------
  const cfg = {
    variables: variables.data || [],
    lookup: lookup.data || [],
    reglas: reglasR.data || [],
    partidas,
    manoObra: manoObra.data || [],
    productos,
    dtoLinea: (dtos.data || []).filter((d) => d.ambito === 'linea'),
  };
  // Fotovoltaica: si hay un modelo v2 vigente (sql/etapa74), manda él. Sin
  // modelo (todavía no se ha pegado el SQL), todo sigue como antes.
  // deno-lint-ignore no-explicit-any
  let modeloFV: any = null;
  let avisoCertificado: string | null = null;
  if (categoria === 'solar' && !libre) {
    const { data: mod } = await sb.from('motor_modelos').select('id, version, datos')
      .eq('categoria', 'solar').is('vigente_hasta', null)
      .order('vigente_desde', { ascending: false }).limit(1).maybeSingle();
    if (mod && mod.datos) modeloFV = mod;
    // Los inversores del catálogo se suman a los del modelo (Enzo, 4-11-2026):
    // así salen todos en el desplegable y el automático elige también entre
    // ellos (Verto 20 Plus para 40 paneles con batería, Deye grandes…).
    if (modeloFV) {
      const { data: invs } = await sb.from('productos').select('referencia, nombre, familia, precio_tarifa, descuento_proveedor, atributos')
        .eq('familia', 'inversor').eq('activo', true);
      if (invs && invs.length) modeloFV = Object.assign({}, modeloFV, { datos: conInversoresDelCatalogo(modeloFV.datos, invs) });
      // El certificado energético va siempre en los trámites y se cobra a su precio
      // del catálogo (Enzo, 19-11-2026). Se le pasa al modelo como venta_certificado;
      // si el producto no está o no tiene precio, se avisa y queda como antes.
      const { data: cee } = await sb.from('productos').select('referencia, nombre, familia, precio_tarifa, descuento_proveedor, atributos, recargo, aplica_cdc')
        .eq('referencia', REF_CERTIFICADO_FV).eq('activo', true).limit(1).maybeSingle();
      const ventaCee = cee ? Number(preciosProducto(cee.precio_tarifa, cee, cfg.lookup).venta) || 0 : 0;
      if (ventaCee > 0) {
        modeloFV = Object.assign({}, modeloFV, { datos: Object.assign({}, modeloFV.datos, { parametros: Object.assign({}, modeloFV.datos.parametros,
          { venta_certificado: { valor: ventaCee, ud: '€', origen: 'Catálogo, ' + REF_CERTIFICADO_FV } }) }) });
      } else avisoCertificado = 'El certificado energético (' + REF_CERTIFICADO_FV + ') no está en el catálogo o no tiene precio: no se ha incluido en los trámites.';
    }
  }
  // Solo batería (Enzo, 24-11-2026): el cliente ya tiene placas. No entra el
  // presupuestador de la instalación: batería, backup, su instalación y la
  // legalización (hibrido.js · presupuestarSoloBateria y extrasSoloBateria).
  // Fotovoltaica aislada (Enzo, 2-12-2026): módulo aparte (aislada.js). Los paneles, su
  // estructura y su montaje son los de siempre; el inversor, el regulador, la batería de
  // 48 V y el resto del material Victron entran del catálogo. Aquí se apaga todo lo de la
  // rama de red (batería por marca, inversor a mano, solo batería y solo paneles).
  const aislada = !!modeloFV && !!datos && esAislada(datos);
  if (aislada) datos = Object.assign({}, datos, { solo_bateria: false, solo_paneles: false, baterias: 'no', baterias_kwh: 0, bateria_marca: '', bateria_ref: null, inversor_modelo: '' });
  // La batería elegida, del catálogo (2-12-2026): se puede elegir cualquiera de las marcas que hay,
  // menos Tesla, Deye y WECO; aislada.js necesita su marca y su capacidad.
  // deno-lint-ignore no-explicit-any
  let catAislada: any = null;
  if (aislada && typeof datos.aislada_bateria_ref === 'string' && datos.aislada_bateria_ref) {
    const { data: pb } = await sb.from('productos').select('referencia, nombre, familia, atributos')
      .eq('referencia', datos.aislada_bateria_ref).eq('familia', 'bateria').eq('activo', true).limit(1).maybeSingle();
    if (pb) catAislada = { bateria: { ref: pb.referencia, nombre: pb.nombre, marca: String((pb.atributos || {}).marca || '').toLowerCase(), kwh: Number((pb.atributos || {}).capacidad_kwh) || 0 } };
  }
  const soloBateria = !!modeloFV && !!datos && esSoloBateria(datos);
  if (soloBateria) datos = Object.assign({}, datos, { baterias: 'si' });
  // Solo paneles (Enzo, 26-11-2026): se añaden paneles a una instalación que ya
  // existe. Paneles, su estructura, el montaje y el pequeño material de conexión,
  // sin inversor, cableado ni trámites (hibrido.js · presupuestarSoloPaneles).
  // Puede ir junto con solo batería; sin ella, aquí no hay batería ninguna.
  const soloPaneles = !!modeloFV && !!datos && esSoloPaneles(datos);
  const ampliacion = soloBateria || soloPaneles;
  if (soloPaneles && !soloBateria) datos = Object.assign({}, datos, { baterias: 'no', baterias_kwh: 0, bateria_marca: '', bateria_ref: null });
  // Batería compatible con el inversor (Enzo, 26-10-2026): Deye solo con WECO o
  // Deye, Enphase con Enphase o Tesla, Fronius con BYD, Fronius Reserva o Tesla.
  // Si la ficha o la opción traen otra, se cambia a la primera compatible y se avisa.
  let avisoBateria: string | null = null;
  if (modeloFV && datos) {
    const COMPAT: Record<string, string[]> = { deye: ['weco', 'deye'], enphase: ['enphase', 'tesla'], fronius: ['byd', 'fronius', 'tesla'], huawei: ['huawei'] };
    const marcaInv = String(datos.inversor_marca || 'fronius').toLowerCase();
    const conBat = String(datos.baterias || '') === 'si' || Number(datos.baterias_kwh) > 0;
    const ok = COMPAT[marcaInv] || COMPAT.fronius;
    let marcaBat = String(datos.bateria_marca || '').toLowerCase();
    // Solo batería sin marca: la primera que va con ese inversor.
    if (soloBateria && !marcaBat) { marcaBat = ok[0]; datos = Object.assign({}, datos, { bateria_marca: ok[0] }); }
    if (conBat && marcaBat && !ok.includes(marcaBat)) {
      datos = Object.assign({}, datos, { bateria_marca: ok[0], bateria_ref: null });
      avisoBateria = 'Batería ' + marcaBat.toUpperCase() + ' no va con inversor ' + marcaInv.toUpperCase() + ': se presupuesta con ' + ok[0].toUpperCase() + '. Las compatibles son ' + ok.map((x) => x.toUpperCase()).join(', ') + '.';
    }
  }
  // El inversor elegido a mano puede no estar entre los productos de las reglas
  // (Primo 4.6 Plus…): se trae del catálogo por su nombre (26-10-2026).
  if (modeloFV && datos && typeof datos.inversor_modelo === 'string' && datos.inversor_modelo.trim()) {
    const base = datos.inversor_modelo.replace(/^fronius\s+/i, '').trim();
    const colsInv = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, especificaciones, iva, atributos, tarifa_id, activo';
    let inv = (await sb.from('productos').select(colsInv + ', recargo, aplica_cdc').ilike('nombre', '%' + base + '%').eq('activo', true)).data;
    if (!inv) inv = (await sb.from('productos').select(colsInv).ilike('nombre', '%' + base + '%').eq('activo', true)).data;
    (inv || []).forEach((p) => { if (!cfg.productos[p.referencia]) cfg.productos[p.referencia] = p; });
  }
  // Sin el modelo v2 no hay inversor conocido: el proyecto técnico se decide
  // por kWp (la fórmula de `proyecto` mira inversor_kw y, si es 0, kwp).
  if (categoria === 'solar' && datos && datos.inversor_kw == null) datos = Object.assign({}, datos, { inversor_kw: 0 });
  // deno-lint-ignore no-explicit-any
  const res: any = libre
    ? { lineas: [], incidencias: [], variables: {}, resumen: null, recargo_sobre_coste: null }
    : aislada ? presupuestarAislada(datos, modeloFV, cfg, catAislada)
    : ampliacion ? presupuestarAmpliacion(datos, modeloFV, cfg)
    : modeloFV ? presupuestarFV(datos, modeloFV, cfg)
    // Aire (19-11-2026): potencia elegida a mano y varios sistemas (un 2x1 y un 1x1) en un presupuesto.
    : categoria === 'aire_acondicionado' ? calcularAire(datos, cfg, calcular, resumenDe)
    : calcular(categoria, datos, cfg);
  // Aerotermia: depósito de inercia y acumulador de ACS elegidos a mano (6-11-2026).
  // deno-lint-ignore no-explicit-any
  let opcionesAerotermia: any = null;
  if (categoria === 'aerotermia' && !libre) {
    const colsAero = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, iva, atributos, activo, recargo, aplica_cdc';
    const { data: equipos } = await sb.from('productos').select(colsAero).eq('activo', true)
      .or("familia.eq.deposito_inercia,nombre.ilike.%inercia%,nombre.ilike.%unistor%,nombre.ilike.%acumulador de acs%,nombre.ilike.%deposito de acs%,nombre.ilike.%depósito de acs%");
    const lista = (equipos || []).filter((p) => esInercia(p) || esAcumuladorAcs(p));
    opcionesAerotermia = opcionesAero(lista, cfg.lookup);
    if (datos && (datos.inercia_ref || datos.acs_ref)) {
      // deno-lint-ignore no-explicit-any
      const porRef: Record<string, any> = {};
      lista.forEach((p) => { porRef[p.referencia] = p; });
      res.lineas = sustituirEquiposAero(res.lineas, datos, porRef, cfg.lookup, res.incidencias);
    }
  }
  if (avisoBateria) res.incidencias.unshift({ nivel: 'aviso', codigo: 'bateria_incompatible', mensaje: avisoBateria, campo: 'bateria_marca' });
  if (avisoCertificado && modeloFV && !libre && !ampliacion && !aislada) res.incidencias.push({ nivel: 'aviso', codigo: 'certificado_sin_precio', mensaje: avisoCertificado, campo: null });
  const motorVersion = libre ? 'libre' : modeloFV ? res.motor_version : MOTOR_VERSION;

  const dtoGlobal = b.dto_global_pct != null
    ? Number(b.dto_global_pct)
    : Number(((dtos.data || []).find((d) => d.ambito === 'global') || {}).descuento_pct || 0);
  // Lo que ha puesto la persona va detrás de lo que propuso el motor, y marcado
  // como suyo. Si viene del catálogo, su precio pasa por el mismo recargo que
  // aplica el motor (en fotovoltaica el catálogo es coste): ver lineaManual().
  // deno-lint-ignore no-explicit-any
  const extrasBrutos: any[] = Array.isArray(b.lineas_extra) ? b.lineas_extra : [];
  // Cuántas manda la app (lo que entra detrás lo pone el servidor). Cada una vuelve
  // con su posición (extra_n), para que la pantalla sepa cuál es cuál aunque las
  // líneas se hayan cambiado de sitio (2-12-2026). No se guarda.
  const extrasDeLaApp = extrasBrutos.slice();
  // La batería elegida en el desplegable del presupuesto (21-10-2026). Las de
  // WECO y Deye no tienen regla: entran como línea del catálogo con su recargo,
  // tantas como hagan falta para los kWh pedidos. Las demás marcas las pone el
  // motor por capítulos con marca y kWh.
  // Huawei (23-11-2026), igual que WECO y Deye; además, su LUNA2000-S1 lleva una
  // base de control por cada tres módulos, que entra sola detrás.
  const bateriaRef = datos && typeof datos.bateria_ref === 'string' ? datos.bateria_ref : '';
  const bateriaAuto = !!bateriaRef && String(datos.baterias || '') === 'si' && ['weco', 'deye', 'huawei'].includes(String(datos.bateria_marca || '').toLowerCase());
  if (bateriaAuto) {
    extrasBrutos.push({ producto_ref: bateriaRef, cantidad: 1, _auto: 'bateria' });
    const { data: pb } = await sb.from('productos').select('referencia, atributos').eq('referencia', bateriaRef).eq('activo', true).limit(1).maybeSingle();
    const bb = bateriaDeCatalogo(pb, datos.baterias_kwh);
    if (bb.base_ref && bb.bases > 0) extrasBrutos.push({ producto_ref: bb.base_ref, cantidad: bb.bases, _auto: 'bateria_base' });
  }
  // Backup con Huawei en una instalación completa (Enzo, 17-12-2026): el SmartGuard del
  // suministro (63A-S0 monofásico, 63A-T0 trifásico) con su cable, detrás de la batería.
  // En solo batería ya entraba (extrasSoloBateria). Si el presupuestador ha pasado la
  // instalación a trifásico, el trifásico.
  if (modeloFV && datos && !libre && !ampliacion && !aislada) {
    // deno-lint-ignore no-explicit-any
    const bk: any[] = extrasBackupHuawei(datos, !!(res.fv2 && res.fv2.sumi_cambiado));
    bk.forEach((x) => extrasBrutos.push(x));
    if (bk.length) res.incidencias.push({ nivel: 'aviso', codigo: 'huawei_backup', campo: 'backup',
      mensaje: 'Huawei con backup: entra el SmartGuard ' + (/T0$/.test(String(bk[bk.length - 1].producto_ref)) ? '63A-T0 (trifásico)' : '63A-S0 (monofásico)')
        + ' con su cable de comunicación. Comprueba que el inversor es de las series que admite ese SmartGuard. Huawei lo describe con la medición integrada: mira si el Smart Power Sensor de la instalación sigue haciendo falta.' });
  }
  // Solo batería: detrás de la batería, sus accesorios (Huawei), la instalación y la legalización.
  // Solo paneles: el pequeño material de conexión, uno por panel.
  // deno-lint-ignore no-explicit-any
  if (ampliacion) extrasAmpliacion(datos).forEach((x: any) => extrasBrutos.push(x));
  // Aislada: el pequeño material por panel y los equipos (inversor, regulador, batería, control, grupo).
  // deno-lint-ignore no-explicit-any
  if (aislada) extrasAislada(datos, catAislada).forEach((x: any) => extrasBrutos.push(x));
  // deno-lint-ignore no-explicit-any
  const productosExtra: Record<string, any> = {};
  const refsExtra = [...new Set(extrasBrutos.map((l) => String(l.producto_ref || '')).filter(Boolean))];
  if (refsExtra.length) {
    const cols = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, iva, atributos, activo';
    let prods = (await sb.from('productos').select(cols + ', recargo, aplica_cdc').in('referencia', refsExtra)).data;
    if (!prods) prods = (await sb.from('productos').select(cols).in('referencia', refsExtra)).data;
    (prods || []).forEach((p) => { if (!productosExtra[p.referencia]) productosExtra[p.referencia] = p; });
  }
  // En solo batería, lo que pone el motor va delante de lo añadido a mano; y lo
  // que no esté en el catálogo (o esté inactivo) no entra a cero: se avisa.
  // deno-lint-ignore no-explicit-any
  let extrasOrden: any[] = extrasBrutos;
  const AUTO_CATALOGO = ['solo_bateria', 'solo_paneles', 'aislada', 'huawei_backup'];
  // El backup de Huawei en una instalación completa (17-12-2026): si falta en el catálogo se
  // avisa igual, pero sin cambiar de sitio lo demás.
  const hayBackupHuawei = extrasBrutos.some((l) => l._auto === 'huawei_backup');
  if (ampliacion || aislada || hayBackupHuawei) {
    const faltan = extrasBrutos.filter((l) => AUTO_CATALOGO.includes(l._auto) && !(productosExtra[String(l.producto_ref)] && productosExtra[String(l.producto_ref)].activo !== false));
    faltan.forEach((l) => res.incidencias.push({ nivel: 'error', codigo: l._auto + '_sin_producto', mensaje: (l._auto === 'aislada' ? 'Aislada' : l._auto === 'solo_paneles' ? 'Añadir paneles' : l._auto === 'huawei_backup' ? 'Backup de Huawei' : 'Solo batería') + ': «' + String(l.producto_ref) + '» no está en el catálogo (o está inactivo) y no se ha incluido. Añádelo a mano.', campo: null }));
    extrasOrden = ampliacion || aislada ? extrasBrutos.filter((l) => l._auto && !faltan.includes(l)).concat(extrasBrutos.filter((l) => !l._auto))
      : extrasBrutos.filter((l) => !faltan.includes(l));
  }
  const extra = extrasOrden.map((l) => {
    const prod = productosExtra[String(l.producto_ref || '')] || null;
    if (AUTO_CATALOGO.includes(l._auto) && prod) { l.descripcion = prod.nombre; l.unidad = prod.unidad || 'ud'; }
    if (l._auto === 'bateria' && prod) {
      const cap = Number((prod.atributos || {}).capacidad_kwh) || 0;
      const kwh = Number(datos.baterias_kwh) || 0;
      l.descripcion = prod.nombre; l.unidad = prod.unidad || 'ud'; l.seccion = 'Almacenamiento';
      l.cantidad = cap > 0 && kwh > 0 ? Math.max(1, Math.ceil(kwh / cap - 0.001)) : 1;
    }
    if (l._auto === 'bateria_base' && prod) { l.descripcion = prod.nombre; l.unidad = prod.unidad || 'ud'; l.seccion = 'Almacenamiento'; }
    const linea = lineaManual(l, prod, cfg.lookup);
    // deno-lint-ignore no-explicit-any
    if (!l._auto && extrasDeLaApp.indexOf(l) >= 0) (linea as any).extra_n = extrasDeLaApp.indexOf(l);
    if (l._auto === 'bateria' || l._auto === 'bateria_base' || AUTO_CATALOGO.includes(l._auto)) linea.origen_inputs = { auto: l._auto, ref: String(l.producto_ref || '') };
    return linea;
  });
  res.lineas = res.lineas.concat(extra);
  // Aislada: por bloques (campo, inversor y regulador, batería, control, grupo, lo añadido a mano e instalación).
  if (aislada) res.lineas = ordenarAislada(res.lineas);
  // Líneas quitadas desde la pantalla mientras se genera (Enzo, 21-10-2026): se
  // identifican por descripción (y referencia), así siguen fuera al recalcular.
  const quitar = new Set((Array.isArray(b.lineas_quitar) ? b.lineas_quitar : []).map((x) => String(x || '')).filter(Boolean));
  const claveLinea = (l: { producto_ref?: string | null; descripcion?: string }) => String(l.producto_ref || '') + '|' + String(l.descripcion || '');
  // Lo que acompaña a un equipo (Enzo, 17-12-2026; acompanan.js): la mano de obra de la
  // batería (una; dos con más de 6 baterías) y las rejillas de un aire de conductos (dos
  // por máquina), haya entrado el equipo por el motor o del catálogo. Si la persona quitó
  // la línea en la pantalla, sigue quitada (y no se avisa de ella). La aislada tiene sus
  // propias jornadas de equipos y no pasa por aquí.
  if (!aislada) {
    // deno-lint-ignore no-explicit-any
    const prodsAco: Record<string, any> = Object.assign({}, cfg.productos || {}, productosExtra);
    const aco = acompanantes(res.lineas, prodsAco);
    // deno-lint-ignore no-explicit-any
    aco.ajustar.forEach((a: any) => { if (res.lineas[a.indice]) res.lineas[a.indice].cantidad = a.cantidad; });
    if (aco.poner.length) {
      const cols = 'referencia, nombre, familia, unidad, precio_tarifa, descuento_proveedor, detalle_tecnico, iva, atributos, activo';
      // deno-lint-ignore no-explicit-any
      const refsAco = aco.poner.map((x: any) => String(x.producto_ref));
      let ps = (await sb.from('productos').select(cols + ', recargo, aplica_cdc').in('referencia', refsAco)).data;
      if (!ps) ps = (await sb.from('productos').select(cols).in('referencia', refsAco)).data;
      // De atrás adelante, para que las posiciones sigan valiendo al ir metiendo líneas.
      // deno-lint-ignore no-explicit-any
      aco.poner.slice().sort((x: any, y: any) => y.despues_de - x.despues_de).forEach((x: any) => {
        const prod = (ps || []).find((p) => p.referencia === x.producto_ref && p.activo !== false) || null;
        const que = x.por === 'bateria' ? 'La mano de obra de la batería' : 'Las rejillas del aire de conductos';
        if (!prod) { res.incidencias.push({ nivel: 'error', codigo: 'acompana_sin_producto', mensaje: que + ': «' + String(x.producto_ref) + '» no está en el catálogo (o está inactivo) y no se ha incluido. Añádelo a mano.', campo: null }); return; }
        const linea = lineaManual({ producto_ref: x.producto_ref, descripcion: prod.nombre, cantidad: x.cantidad, unidad: prod.unidad || 'ud', seccion: x.seccion, iva: prod.iva }, prod, cfg.lookup);
        linea.origen_inputs = { auto: AUTO_ACOMPANA, ref: String(x.producto_ref), por: x.por };
        if (quitar.has(claveLinea(linea))) return;
        // Un producto a 0 € no es gratis: es un precio pendiente, como en el resto del motor.
        if (!(Number(linea.precio_tarifa) > 0)) {
          linea.confirmada = false;
          res.incidencias.push({ nivel: 'aviso', codigo: 'precio_pendiente', mensaje: '«' + prod.nombre + '» (' + String(x.producto_ref) + ') no tiene precio en el catálogo: ponlo en Ajustes → Precios o en la línea.', campo: null });
        }
        res.lineas.splice(x.despues_de + 1, 0, linea);
        res.incidencias.push({ nivel: 'aviso', codigo: 'acompana', mensaje: x.aviso, campo: null });
      });
    }
    // deno-lint-ignore no-explicit-any
    aco.avisos.forEach((m: any) => res.incidencias.push({ nivel: 'aviso', codigo: 'acompana', mensaje: m, campo: null }));
  }
  if (quitar.size) res.lineas = res.lineas.filter((l) => !quitar.has(claveLinea(l)));
  // La clave de cada línea ANTES de retocarla (2-12-2026): con ella se apuntan en la
  // pantalla lo quitado, lo retocado y el orden. Si el retoque cambia la descripción,
  // la línea sigue siendo la misma para la app. Va en la respuesta; no se guarda.
  // deno-lint-ignore no-explicit-any
  res.lineas.forEach((l) => { (l as any).clave = claveLinea(l); });
  // Líneas retocadas desde la pantalla antes de guardar (Enzo, 27-10-2026): por
  // clave, y lo que se cambia se aplica encima de lo que calcula el motor.
  // deno-lint-ignore no-explicit-any
  const ajustes: any[] = Array.isArray(b.lineas_ajustar) ? b.lineas_ajustar : [];
  if (ajustes.length) {
    const numOk = (v: unknown) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
    const confirmadasAMano: string[] = [];
    res.lineas.forEach((l) => {
      const a = ajustes.find((x) => String(x.clave || '') === claveLinea(l));
      if (!a) return;
      const nuevo: Record<string, unknown> = {};
      if (typeof a.descripcion === 'string' && a.descripcion.trim()) nuevo.descripcion = a.descripcion.trim().slice(0, 300);
      if (a.detalle_tecnico != null) nuevo.detalle_tecnico = String(a.detalle_tecnico).trim().slice(0, 2000) || null;
      if (numOk(a.cantidad) != null && numOk(a.cantidad)! > 0) nuevo.cantidad = numOk(a.cantidad);
      if (numOk(a.precio_tarifa) != null && numOk(a.precio_tarifa)! >= 0) nuevo.precio_tarifa = Math.round(numOk(a.precio_tarifa)! * 100) / 100;
      if (numOk(a.dto_linea_pct) != null) nuevo.dto_linea_pct = Math.max(0, Math.min(100, numOk(a.dto_linea_pct)!));
      if (a.precio_coste === '' || a.precio_coste === null) nuevo.precio_coste = null;
      else if (numOk(a.precio_coste) != null) nuevo.precio_coste = Math.round(numOk(a.precio_coste)! * 100) / 100;
      // Pendiente de confirmar con el precio ya corregido: confirmada (3-12-2026).
      // deno-lint-ignore no-explicit-any
      const eraPendiente = (l as any).confirmada === false;
      const antesPrecio = { confirmada: (l as any).confirmada, precio_tarifa: l.precio_tarifa, precio_coste: l.precio_coste };
      Object.assign(l, nuevo);
      if (eraPendiente && quedaConfirmada(antesPrecio, l)) {
        // deno-lint-ignore no-explicit-any
        (l as any).confirmada = true;
        if (l.producto_ref) confirmadasAMano.push(String(l.producto_ref));
      }
      l.origen_inputs = Object.assign({}, l.origen_inputs || {}, { ajustada: Object.keys(nuevo) });
      // Desglose FV v2 editado a mano en la app (28-10-2026): partidas cambiadas,
      // quitadas o añadidas. La app ya ha repreciado (coste y PVP vienen arriba);
      // aquí se guarda el desglose nuevo para que la ficha lo enseñe tal cual.
      const oi = l.origen_inputs as Record<string, unknown>;
      if (oi.fv2 && a.fv2 && typeof a.fv2 === 'object' && Array.isArray(a.fv2.desglose)) {
        const txt = (v: unknown, n: number) => String(v == null ? '' : v).trim().slice(0, n);
        const desglose = (a.fv2.desglose as unknown[]).slice(0, 300).filter((x) => x && typeof x === 'object').map((x) => { const d = x as Record<string, unknown>; return {
          bloque: txt(d.bloque, 60) || 'OTROS', nombre: txt(d.nombre, 200), cantidad: numOk(d.cantidad) ?? 0, unidad: txt(d.unidad, 20) || 'ud',
          coste_ud: numOk(d.coste_ud) ?? 0, coste: numOk(d.coste) ?? 0, aviso: txt(d.aviso, 200) || null, texto: txt(d.texto, 300), manual: d.manual === true,
          ref: d.ref && typeof d.ref === 'object' && !Array.isArray(d.ref) ? d.ref : null,
        }; });
        const precioAnt = (oi.precio && typeof oi.precio === 'object' ? oi.precio : {}) as Record<string, unknown>;
        const precioNuevo = (a.fv2.precio && typeof a.fv2.precio === 'object' ? a.fv2.precio : {}) as Record<string, unknown>;
        l.origen_inputs = Object.assign({}, oi, { desglose, desglose_editado: true,
          precio: Object.assign({}, precioAnt, { coste_total: numOk(precioNuevo.coste_total) ?? precioAnt.coste_total, precio_objetivo: numOk(precioNuevo.precio_objetivo) ?? precioAnt.precio_objetivo, margen_real_sin_dto: numOk(precioNuevo.margen_real_sin_dto) ?? precioAnt.margen_real_sin_dto },
            // Mano de obra vendida por jornada (10-11-2026): si se cambian las jornadas del desglose, la venta las sigue.
            (() => { const ant = precioAnt.mo_tabla as Record<string, unknown> | null, nue = precioNuevo.mo_tabla as Record<string, unknown> | null;
              if (!ant || typeof ant !== 'object' || !(Number(ant.venta_jornada) > 0) || !nue || typeof nue !== 'object') return {};
              return { mo_tabla: Object.assign({}, ant, { jornadas: numOk(nue.jornadas) ?? ant.jornadas, venta_mo: numOk(nue.venta_mo) ?? ant.venta_mo, coste_mo: numOk(nue.coste_mo) ?? ant.coste_mo }) }; })(),
            // Documentación y legalización a precio fijo (10-11-2026): si se cambian sus horas o se quita, la venta las sigue.
            (() => { const ant = precioAnt.doc_tabla as Record<string, unknown> | null, nue = precioNuevo.doc_tabla as Record<string, unknown> | null;
              if (!ant || typeof ant !== 'object' || !nue || typeof nue !== 'object') return {};
              return { doc_tabla: Object.assign({}, ant, { horas: numOk(nue.horas) ?? ant.horas, venta: numOk(nue.venta) ?? ant.venta, coste: numOk(nue.coste) ?? ant.coste }) }; })(),
            // Certificado energético a su precio de catálogo (19-11-2026): si se quita su partida, deja de cobrarse.
            (() => { const ant = precioAnt.cee_tabla as Record<string, unknown> | null, nue = precioNuevo.cee_tabla as Record<string, unknown> | null;
              if (!ant || typeof ant !== 'object' || !nue || typeof nue !== 'object') return {};
              return { cee_tabla: Object.assign({}, ant, { venta: numOk(nue.venta) ?? ant.venta, coste: numOk(nue.coste) ?? ant.coste }) }; })()),
          bloques: a.fv2.bloques && typeof a.fv2.bloques === 'object' ? a.fv2.bloques : oi.bloques });
      }
    });
    if (confirmadasAMano.length) res.incidencias = sinAvisosDePrecioPuesto(res.incidencias, confirmadasAMano);
  }
  // Incremento oculto (Enzo, 2-12-2026): «quiero poder incrementar el presupuesto
  // en todas las partidas, camuflado». Un % que sube el precio de CADA línea, la
  // última cosa antes de las cuentas (después de lo añadido y lo retocado). El
  // cliente solo ve el precio ya subido: no sale en el PDF, ni en la página de
  // firma, ni en Teamleader. Por dentro queda en cada línea (origen_inputs.incremento:
  // el % y el precio de antes), para enseñarlo en la app y para que la pantalla
  // no vuelva a mandar como «precio escrito» uno que ya lleva el incremento.
  const incremento = incrementoValido(b.incremento_pct);
  const brutoSinIncremento = incremento > 0 ? cadenaPrecios(res.lineas, 0).total_bruto : 0;
  if (incremento > 0) res.lineas.forEach((l) => {
    const base = Number(l.precio_tarifa) || 0;
    l.precio_tarifa = precioIncrementado(base, incremento);
    l.origen_inputs = Object.assign({}, l.origen_inputs || {}, { incremento: { pct: incremento, base } });
  });
  // El orden elegido en la pantalla (Enzo, 2-12-2026): «quiero poder mover de lugar
  // las partidas». Lo último antes de numerar; las cuentas no cambian con el orden.
  // deno-lint-ignore no-explicit-any
  if (Array.isArray(b.lineas_orden) && b.lineas_orden.length) res.lineas = ordenarLineas(res.lineas, b.lineas_orden.slice(0, 500), (l: any) => l.clave);
  res.lineas.forEach((l, i) => { l.orden = i + 1; });
  // El resumen interno cuenta también lo añadido a mano (sin coste conocido).
  res.resumen = resumenDe(res.lineas);

  const totales = cadenaPrecios(res.lineas, dtoGlobal);
  const coste = totalCoste(res.lineas);

  const incidenciasUtiles = extra.length
    ? res.incidencias.filter((i) => i.codigo !== 'sin_lineas')
    : res.incidencias;
  res.incidencias = incidenciasUtiles;

  // Las baterías del catálogo, para el desplegable del presupuesto (solo FV).
  // deno-lint-ignore no-explicit-any
  let bateriasCatalogo: any[] | null = null;
  if (modeloFV) {
    const { data: bats } = await sb.from('productos').select('referencia, nombre, familia, unidad, precio_tarifa, atributos, recargo, aplica_cdc, activo')
      .eq('familia', 'bateria').eq('activo', true).order('nombre');
    bateriasCatalogo = (bats || []).map((p) => ({
      ref: p.referencia, nombre: p.nombre, marca: String((p.atributos || {}).marca || '').toLowerCase(),
      kwh: Number((p.atributos || {}).capacidad_kwh) || null, venta: preciosProducto(p.precio_tarifa, p, cfg.lookup).venta,
    })).filter((x) => x.marca);
  }

  const salida = {
    ok: true,
    categoria,
    opciones_fv: bateriasCatalogo ? { baterias: bateriasCatalogo } : null,
    opciones_aero: opcionesAerotermia,
    // Aislada: inversor, regulador, strings, batería y jornadas con los que se ha calculado.
    aislada: aislada ? (res.aislada || null) : null,
    visita_id: visitaId,
    motor_version: motorVersion,
    conjunto_version: conjunto ? conjunto.version : null,
    variables: res.variables,
    incidencias: res.incidencias,
    dto_global_pct: dtoGlobal,
    incremento_pct: incremento,
    totales: {
      // Lo que suma el incremento oculto (interno; 0 si no hay).
      incremento: incremento > 0 ? Math.round((totales.total_bruto - brutoSinIncremento) * 100) / 100 : 0,
      bruto: totales.total_bruto,
      dto_linea: totales.total_dto_linea,
      subtotal: totales.subtotal,
      dto_global: totales.total_dto_global,
      total: totales.total,
      // Versión interna: lo que cuesta y cuántas líneas van sin coste conocido.
      coste: coste.total,
      lineas_sin_coste: coste.lineas_sin_coste,
    },
    recargo_sobre_coste: res.recargo_sobre_coste,
    // Interno: coste, venta, beneficio, margen y descuento máximo por margen.
    // La app lo enseña solo por dentro; el PDF y Teamleader no lo reciben.
    resumen: res.resumen,
    lineas: res.lineas.map((l, i) => Object.assign({}, l, {
      importe: totales.lineas[i].total,
      importe_bruto: totales.lineas[i].bruto,
      // Antes del descuento al pie: lo que se enseña en la línea (el descuento va abajo).
      importe_neto: totales.lineas[i].neto,
    })),
  };

  if (!guardar) return json(salida);

  // --- guardar --------------------------------------------------------------------
  // El título lleva lo que distingue un presupuesto FV de otro (Enzo, 16-10-2026):
  // marca del inversor, kWp y batería si la hay. Delante, lo que mande la app
  // (el nombre del suelto) o el nombre del cliente.
  let titulo = String(b.titulo || '').trim().slice(0, 200) || null;
  if (modeloFV && res.fv2) {
    const r = res.fv2;
    const MARCAS_BAT: Record<string, string> = { byd: 'BYD', fronius: 'Fronius Reserva', tesla: 'Tesla Powerwall', enphase: 'Enphase IQ Battery', weco: 'WECO', deye: 'Deye', huawei: 'Huawei LUNA2000' };
    const conBat = String(datos.baterias || '') === 'si' || Number(datos.baterias_kwh) > 0;
    // Con Tesla y Fronius no hay inversor aparte: el Powerwall 3 lo lleva dentro.
    const teslaSinInversor = conBat && String(datos.bateria_marca || '').toLowerCase() === 'tesla' && String(r.entrada.sis) === 'Fronius';
    const partes = [teslaSinInversor ? 'Tesla Powerwall 3 (inversor integrado)' : String(r.entrada.sis), String(r.kwp).replace('.', ',') + ' kWp'];
    if (conBat) partes.push('batería ' + (MARCAS_BAT[String(datos.bateria_marca || '')] || String(datos.bateria_marca || '')).trim() + (Number(datos.baterias_kwh) > 0 ? ' ' + String(Number(datos.baterias_kwh)).replace('.', ',') + ' kWh' : ''));
    else if (String(datos.baterias || '') === 'dejar_preparado') partes.push('preparado para baterías');
    const detalle = partes.filter(Boolean).join(' · ');
    let cabecera = titulo;
    if (!cabecera && clienteId) {
      const { data: cli } = await sb.from('clientes_cache').select('nombre').eq('id', clienteId).maybeSingle();
      cabecera = cli?.nombre || null;
    }
    titulo = ((cabecera ? cabecera + ' · ' : '') + detalle).slice(0, 200);
  }
  // Solo batería: «cliente · Batería Huawei LUNA2000 10 kWh».
  if (soloBateria) {
    const MARCAS_BAT: Record<string, string> = { byd: 'BYD', fronius: 'Fronius Reserva', tesla: 'Tesla Powerwall', enphase: 'Enphase IQ Battery', weco: 'WECO', deye: 'Deye', huawei: 'Huawei LUNA2000' };
    const marca = String(datos.bateria_marca || '').toLowerCase();
    const detalle = ('Batería ' + (MARCAS_BAT[marca] || marca.toUpperCase())).trim() + (Number(datos.baterias_kwh) > 0 ? ' ' + String(Number(datos.baterias_kwh)).replace('.', ',') + ' kWh' : '');
    let cabecera = titulo;
    if (!cabecera && clienteId) {
      const { data: cli } = await sb.from('clientes_cache').select('nombre').eq('id', clienteId).maybeSingle();
      cabecera = cli?.nombre || null;
    }
    titulo = ((cabecera ? cabecera + ' · ' : '') + detalle).slice(0, 200);
  }
  // Aislada: «cliente · Aislada monofásica 24 paneles (12,24 kWp)».
  if (aislada) {
    let cabecera = titulo;
    if (!cabecera && clienteId) {
      const { data: cli } = await sb.from('clientes_cache').select('nombre').eq('id', clienteId).maybeSingle();
      cabecera = cli?.nombre || null;
    }
    titulo = ((cabecera ? cabecera + ' · ' : '') + tituloAislada(datos, res.variables && res.variables.ais_kwp)).slice(0, 200);
  }
  // Solo paneles: «cliente · Ampliación 4 paneles (2,04 kWp)»; con batería, detrás de ella: «… + 4 paneles».
  if (soloPaneles) {
    const nPan = panelesAmpliacion(datos);
    const kwp = Number(res.variables && res.variables.amp_kwp) || 0;
    const txt = nPan + (nPan === 1 ? ' panel' : ' paneles');
    if (soloBateria) titulo = ((titulo || '') + ' + ' + txt).replace(/^ \+ /, '').slice(0, 200);
    else {
      let cabecera = titulo;
      if (!cabecera && clienteId) {
        const { data: cli } = await sb.from('clientes_cache').select('nombre').eq('id', clienteId).maybeSingle();
        cabecera = cli?.nombre || null;
      }
      titulo = ((cabecera ? cabecera + ' · ' : '') + 'Ampliación ' + txt + (kwp > 0 ? ' (' + String(kwp).replace('.', ',') + ' kWp)' : '')).slice(0, 200);
    }
  }
  // Presupuesto conjunto (21-10-2026): «+ Aerotermia + Aire acondicionado» al final del título.
  const sufijo = String(b.titulo_sufijo || '').trim().slice(0, 80);
  if (sufijo) titulo = ((titulo || '') + ' + ' + sufijo).replace(/^ \+ /, '').slice(0, 200);
  // Los datos con los que se ha calculado (sql/etapa129): lo que recibió el motor y, si la
  // app lo manda, el formulario y los retoques de la pantalla para volver a abrirla igual.
  const pesa = (o: unknown) => { try { return JSON.stringify(o).length; } catch (_) { return Infinity; } };
  const estadoApp = b.estado_app && typeof b.estado_app === 'object' && !Array.isArray(b.estado_app) && pesa(b.estado_app) <= 120000 ? b.estado_app : null;
  const datosMotor = {
    v: 1, origen: visitaId ? 'visita' : 'suelto', libre,
    datos: !libre && datosRecibidos && pesa(datosRecibidos) <= 200000 ? datosRecibidos : null,
    app: estadoApp, at: new Date().toISOString(), por: yo.id || null,
  };
  const hayErrores = res.incidencias.some((i: { nivel: string }) => i.nivel === 'error');
  const estadoNuevo = hayErrores ? 'revisar' : 'generado';
  const cuentas = {
    conjunto_reglas_id: conjuntoId,
    tarifa_id: tarifaId,
    motor_version: motorVersion,
    total_bruto: totales.total_bruto,
    total_dto_linea: totales.total_dto_linea,
    dto_global_pct: dtoGlobal,
    total_venta: totales.total,
    total_coste: coste.total,
    confianza: res.incidencias.length ? (hayErrores ? 'baja' : 'media') : 'alta',
  };
  // Con qué modelo FV v2 se calculó (columna de la etapa 74; solo cuando lo hay).
  const modeloId = modeloFV && (!soloBateria || soloPaneles) ? modeloFV.id : null;
  const nota = String(b.observaciones || '').trim().slice(0, 4000);
  // deno-lint-ignore no-explicit-any
  const filasDe = (presupuestoId: string) => res.lineas.map((l: any, i: number) => ({
    presupuesto_id: presupuestoId,
    orden: l.orden || i + 1,
    seccion: l.seccion || null,
    producto_ref: l.producto_ref || null,
    descripcion: l.descripcion,
    detalle_tecnico: l.detalle_tecnico || null,
    especificaciones: l.especificaciones || [],
    cantidad: l.cantidad,
    unidad: l.unidad || 'ud',
    precio_tarifa: l.precio_tarifa,
    precio_coste: l.precio_coste == null ? null : l.precio_coste,
    dto_linea_pct: l.dto_linea_pct || 0,
    precio_venta: totales.lineas[i].total,
    iva: l.iva == null ? 21 : l.iva,
    origen: l.origen || 'regla',
    origen_regla_id: l.origen_regla_id || null,
    origen_inputs: l.origen_inputs || null,
    confirmada: l.confirmada !== false,
  }));
  // deno-lint-ignore no-explicit-any
  const incidenciasDe = (presupuestoId: string) => res.incidencias.map((i: any) => ({
    presupuesto_id: presupuestoId, nivel: i.nivel, codigo: i.codigo,
    mensaje: i.mensaje, campo: i.campo || null,
  }));

  // --- sustituir las líneas de uno ya guardado ---------------------------------
  if (previo) {
    // Primero entran las líneas nuevas y solo entonces salen las de antes: si algo
    // falla a medias, el presupuesto no se queda vacío.
    const { data: viejas } = await sb.from('presupuesto_lineas').select('id').eq('presupuesto_id', previo.id);
    const { data: incViejas } = await sb.from('presupuesto_incidencias').select('id').eq('presupuesto_id', previo.id);
    if (res.lineas.length) {
      const { error: errL } = await sb.from('presupuesto_lineas').insert(filasDe(previo.id));
      if (errL) return json({ error: 'No se pudieron guardar las líneas nuevas; el presupuesto sigue como estaba: ' + errL.message }, 500);
    }
    // deno-lint-ignore no-explicit-any
    const idsViejas = (viejas || []).map((x: any) => x.id);
    if (idsViejas.length) {
      const { error: errD } = await sb.from('presupuesto_lineas').delete().in('id', idsViejas);
      if (errD) return json({ error: 'Las líneas nuevas están guardadas, pero no se pudieron quitar las de antes: revisa el presupuesto. ' + errD.message }, 500);
    }
    // deno-lint-ignore no-explicit-any
    const idsInc = (incViejas || []).map((x: any) => x.id);
    if (idsInc.length) await sb.from('presupuesto_incidencias').delete().in('id', idsInc);
    if (res.incidencias.length) await sb.from('presupuesto_incidencias').insert(incidenciasDe(previo.id));
    const { error: errU } = await sb.from('presupuestos').update(Object.assign({}, cuentas, {
      titulo, modelo_id: modeloId, datos_motor: datosMotor,
      // Revisado, enviado… se quedan como estaban; solo cambia entre «generado» y «revisar».
      ...(['generado', 'revisar'].includes(String(previo.estado)) ? { estado: estadoNuevo } : {}),
      ...(nota ? { observaciones: nota } : {}),
    })).eq('id', previo.id);
    if (errU) return json({ error: 'Las líneas están cambiadas, pero no la cabecera del presupuesto: ' + errU.message }, 500);
    return json(Object.assign({ presupuesto_id: previo.id, estado: ['generado', 'revisar'].includes(String(previo.estado)) ? estadoNuevo : previo.estado, reemplazado: true }, salida));
  }

  // «Guardar como presupuesto nuevo»: sin nota propia, hereda la del original.
  let notaHeredada = '';
  if (copiaDe && !nota) {
    const { data: orig } = await sb.from('presupuestos').select('observaciones').eq('id', copiaDe).maybeSingle();
    notaHeredada = String(orig?.observaciones || '').trim().slice(0, 4000);
  }
  const { data: creado, error: errP } = await sb.from('presupuestos').insert(Object.assign({
    visita_id: visitaId,
    ficha_id: fichaId,
    cliente_id: clienteId,
    titulo,
    categoria,
    // Etapa 110 (13-11-2026): el tipo escrito a mano cuando la categoría es «otro»
    // y la nota para el cliente al final del presupuesto.
    ...(categoria === 'otro' && String(b.categoria_texto || '').trim() ? { categoria_texto: String(b.categoria_texto).trim().slice(0, 80) } : {}),
    ...(nota || notaHeredada ? { observaciones: nota || notaHeredada } : {}),
    ...(modeloId ? { modelo_id: modeloId } : {}),
    ...(copiaDe ? { copia_de: copiaDe } : {}),
    datos_motor: datosMotor,
    estado: estadoNuevo,
  }, cuentas)).select().single();
  if (errP) return json({ error: 'No se pudo guardar el presupuesto: ' + errP.message }, 500);

  if (res.lineas.length) {
    const { error: errL } = await sb.from('presupuesto_lineas').insert(filasDe(creado.id));
    if (errL) return json({ error: 'El presupuesto se guardó pero sus líneas no: ' + errL.message }, 500);
  }

  if (res.incidencias.length) await sb.from('presupuesto_incidencias').insert(incidenciasDe(creado.id));

  return json(Object.assign({ presupuesto_id: creado.id, estado: creado.estado }, salida));
}

// Una excepción sin capturar salía de la función como un 500 sin cabeceras CORS:
// el navegador no deja leerla y la app solo podía decir «no se pudo llamar a la
// función (sin conexión…)», que manda a mirar la red cuando el fallo es del
// programa (3-12-2026: faltaba aislada.js en el empaquetado y cada cálculo de
// fotovoltaica daba «esAislada is not defined»). Ahora se contesta con el fallo.
Deno.serve(async (req) => {
  try {
    return await atender(req);
  } catch (e) {
    console.error(e);
    const que = e instanceof Error ? (e.name + ': ' + e.message) : String(e);
    return json({ error: 'Fallo del programa en el servidor, no de tu conexión (' + que.slice(0, 200) + '). Avisa para que se arregle.' }, 500);
  }
});
