// =============================================================================
// Sysefen · Edge Function `teamleader-presupuesto`
//
// Sube a Teamleader un presupuesto calculado por el motor: crea la oferta
// (quotation) con sus líneas, agrupadas por sección, con el detalle técnico
// debajo de cada artículo.
//
// LO QUE NO HACE: no la manda al cliente. En Teamleader crear y enviar son dos
// llamadas distintas; aquí solo se crea, y quien la manda es una persona desde
// el CRM, que es donde se ve cómo queda.
//
// A QUÉ OPORTUNIDAD SE CUELGA: en Teamleader una oferta SIEMPRE va dentro de
// una oportunidad (deal_id es obligatorio). Si el presupuesto salió de una
// visita, a la de esa visita, que tiene que estar subida antes. Si es suelto,
// se le crea una aquí, en el embudo de su oficio.
//
// EL IVA: cada línea lleva el id de un tipo de IVA, y esos tipos son de cada
// departamento. Se usa el departamento de la oportunidad y, dentro de él, el
// tipo cuyo porcentaje coincide con el de la línea. Si no hay ninguno que
// coincida se para con un mensaje claro: mejor eso que un IVA equivocado.
//
// LOS PRECIOS NO SE RECALCULAN AQUÍ. Se manda el precio de venta de cada línea,
// que es el que ya tiene el descuento al pie repartido. Así lo que se ve en la
// app y lo que se ve en el CRM es el mismo número, al céntimo.
//
// SECRETOS: TEAMLEADER_CLIENT_ID y TEAMLEADER_CLIENT_SECRET (los mismos que
// usan las otras funciones de Teamleader).
//
// DESPLIEGUE: "Verify JWT" ACTIVADO.
// QUIÉN PUEDE: presupuestos y Administración (sql/etapa40).
//
// EL PDF: la app manda también su PDF del presupuesto, y se sube a los
// archivos de la oportunidad (carpeta «Presupuestos»). Si la oferta de
// Teamleader no se puede crear, el PDF queda allí igual, que es lo que importa.
//
// USO (POST con JSON):
//   { "presupuesto_id": "uuid", "pdf_base64": "…", "pdf_nombre": "x.pdf" }
//   { "presupuesto_id": "uuid" }
//   { "presupuesto_id": "uuid", "solo_ver": true }   dice qué mandaría
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const TOKEN = 'https://focus.teamleader.eu/oauth2/access_token';
const API = 'https://api.focus.teamleader.eu/';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const limpio = (s: unknown) => String(s ?? '').trim();
const dosDec = (n: number) => Math.round(n * 100) / 100;

class SinPermiso extends Error {}

// deno-lint-ignore no-explicit-any
async function tokenValido(sb: any) {
  const { data: fila, error } = await sb.from('tl_oauth').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error('No se pudo leer el permiso del CRM: ' + error.message);
  if (!fila) throw new SinPermiso('Teamleader todavía no está conectado. Hazlo desde Ajustes → Teamleader.');
  if (new Date(fila.expira_at).getTime() - Date.now() > 60_000) return fila.access_token as string;

  const CLIENT_ID = Deno.env.get('TEAMLEADER_CLIENT_ID') || '';
  const CLIENT_SECRET = Deno.env.get('TEAMLEADER_CLIENT_SECRET') || '';
  if (!CLIENT_ID || !CLIENT_SECRET) throw new Error('Faltan los secretos de Teamleader en Supabase.');

  const r = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      refresh_token: fila.refresh_token, grant_type: 'refresh_token',
    }),
  });
  const res = await r.json().catch(() => ({}));
  if (!r.ok || !res.access_token) {
    throw new SinPermiso('El permiso de Teamleader ya no vale (' +
      (res.error_description || res.error || r.status) + '). Vuelve a conectarlo desde Ajustes.');
  }
  await sb.from('tl_oauth').upsert({
    id: 1, access_token: res.access_token,
    refresh_token: res.refresh_token || fila.refresh_token,
    expira_at: new Date(Date.now() + (Number(res.expires_in) || 3600) * 1000).toISOString(),
    actualizado_at: new Date().toISOString(),
  });
  return res.access_token as string;
}

async function crm(token: string, metodo: string, cuerpo: unknown) {
  // Teamleader admite 200 peticiones por minuto (ventana deslizante) para toda la
  // integración: la app y los crons de sincronización comparten el cupo. Si contesta
  // 429 se espera hasta x-ratelimit-reset (como mucho 8 s) y se reintenta, dos veces
  // (Xavi, 9-11-2026: le salió el aviso al buscar un cliente en el CRM).
  const pedir = () => fetch(API + metodo, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(cuerpo ?? {}),
  });
  let r = await pedir();
  for (let intento = 0; r.status === 429 && intento < 2; intento++) {
    const reset = Date.parse(r.headers.get('x-ratelimit-reset') || '');
    const espera = Math.min(Math.max((Number.isNaN(reset) ? 0 : reset - Date.now()) + 250, 1000), 8000);
    await r.text().catch(() => {});
    await new Promise((f) => setTimeout(f, espera));
    r = await pedir();
  }
  const texto = await r.text();
  const res = texto ? (() => { try { return JSON.parse(texto); } catch { return { texto }; } })() : {};
  if (!r.ok) {
    const msg = r.status === 429 ? 'Teamleader está limitando las peticiones ahora mismo (200 por minuto para toda la app): espera unos segundos y vuelve a intentarlo' : (res?.errors?.[0]?.title || res?.message || res?.error || ('error ' + r.status));
    const e = new Error(`${metodo}: ${msg}`);
    // deno-lint-ignore no-explicit-any
    (e as any).status = r.status;
    throw e;
  }
  return res;
}

/**
 * Los tipos de IVA del departamento, por porcentaje: { 21: 'id', 10: 'id' }.
 * Los ids son de cada cuenta de Teamleader, así que no se pueden escribir aquí.
 * Teamleader da el tipo como fracción (0.21).
 */
async function ivasDelDepartamento(token: string, departamentoId: string) {
  const r = await crm(token, 'taxRates.list',
    departamentoId ? { filter: { department_id: departamentoId }, page: { size: 100 } } : { page: { size: 100 } });
  // deno-lint-ignore no-explicit-any
  const lista = (r?.data || []) as any[];
  const porPct: Record<number, string> = {};
  lista.forEach((t) => {
    if (departamentoId && t.department?.id && t.department.id !== departamentoId) return;
    const pct = Math.round(Number(t.rate) * 10000) / 100;      // 0.21 -> 21
    if (!(pct in porPct)) porPct[pct] = t.id;
  });
  return porPct;
}

// Embudo de cada oficio, por el NOMBRE (igual que en teamleader-visita; se
// repite a propósito, cada función se pega en un solo archivo). Solo se usa
// para los presupuestos sueltos, que no tienen oportunidad de visita.
const EMBUDOS: [string, RegExp][] = [
  ['aerotermia', /aerot/i],
  ['aire_acondicionado', /aire|clima/i],
  ['electricidad', /electri/i],
  ['solar', /fotovolt|solar|placas|paneles/i],
];
const EMBUDO_RESTO = /otros|varios|general/i;

// La primera fase del embudo que toca (copiada de teamleader-visita: cada
// función se pega en un solo archivo, así que se repite a propósito). Si algo falla o no hay
// embudo con ese nombre, null: la oportunidad se crea igual, en el de siempre.
async function faseDeEmbudo(token: string, categorias: string[]) {
  try {
    const embudos = ((await crm(token, 'dealPipelines.list', {}))?.data || []) as { id: string; name: string }[];
    // deno-lint-ignore no-explicit-any
    let elegido: any = null;
    for (const [cat, patron] of EMBUDOS) {
      if (!categorias.includes(cat)) continue;
      elegido = embudos.find((x) => patron.test(String(x.name || ''))) || null;
      if (elegido) break;
    }
    // Ningún embudo para lo que se ha visitado: a OTROS, no al de por defecto.
    if (!elegido && categorias.length) {
      elegido = embudos.find((x) => EMBUDO_RESTO.test(String(x.name || ''))) || null;
    }
    if (!elegido) return null;

    // OJO: la primera versión pedía las fases con filter.pipeline_ids y se fiaba
    // de lo que volviera. Teamleader ignora ese filtro y devuelve las fases de
    // TODOS los embudos, así que la primera era la de otro embudo cualquiera y
    // la oportunidad acababa en "Otros". Ahora:
    //   1. se prueban los dos nombres de filtro que usa la API,
    //   2. se compara con la lista sin filtrar para ver si el filtro ha servido,
    //   3. y si cada fase dice a qué embudo pertenece, se comprueba una a una.
    // Si después de todo eso no hay una fase SEGURA de ese embudo, no se manda
    // ninguna: vale más que caiga en el embudo por defecto, donde ya se buscaba
    // antes, que mandarla a uno equivocado.
    const todas = ((await crm(token, 'dealPhases.list', {}))?.data || []) as any[];
    // Cada fase trae (o no) a qué embudo pertenece; los nombres del campo cambian
    // según la versión de la API.
    // deno-lint-ignore no-explicit-any
    const deEste = (f: any) => {
      const p = (f.deal_pipeline || f.pipeline) as { id?: string } | undefined;
      return p && p.id ? p.id === elegido!.id : null;   // null = no lo dice
    };

    // deno-lint-ignore no-explicit-any
    const marcadas = todas.filter((f: any) => deEste(f) === true);
    if (marcadas.length) return { fase: marcadas[0].id, embudo: elegido.name };

    for (const clave of ['deal_pipeline_id', 'pipeline_id', 'deal_pipeline_ids', 'pipeline_ids']) {
      const valor = clave.endsWith('_ids') ? [elegido.id] : elegido.id;
      // deno-lint-ignore no-explicit-any
      let fases: any[] = [];
      try {
        fases = ((await crm(token, 'dealPhases.list', { filter: { [clave]: valor } }))?.data || []) as any[];
      } catch (_) { continue; }                       // ese filtro no existe
      if (!fases.length || fases.length === todas.length) continue;   // no ha filtrado
      if (fases.some((f: any) => deEste(f) === false)) continue;           // filtró mal
      return { fase: fases[0].id, embudo: elegido.name };
    }
    // Se sabe el embudo pero no se puede señalar su fase sin riesgo.
    return { fase: null, embudo: elegido.name };
  } catch (_) { /* sin embudo: se queda en el de por defecto */ }
  return null;
}

/**
 * Sube un archivo a Teamleader, colgado de una oportunidad (u otra cosa).
 * Son dos pasos: `files.upload` da una dirección temporal, y a esa dirección
 * se manda el archivo. La documentación no dice en qué forma; se prueba
 * primero como formulario (campo `file`) y, si no lo acepta, en crudo.
 */
async function subirArchivo(token: string, tipo: string, idCosa: string, nombre: string, b64: string) {
  const r = await crm(token, 'files.upload', { name: nombre, subject: { type: tipo, id: idCosa }, folder: 'Presupuestos' });
  const destino = r?.data?.location;
  if (!destino) throw new Error('Teamleader no dio dónde subir el archivo.');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const archivo = new Blob([bytes], { type: 'application/pdf' });

  const form = new FormData();
  form.append('file', archivo, nombre);
  let res = await fetch(destino, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form });
  if (res.ok) return;
  const primero = res.status + ' ' + (await res.text().catch(() => '')).slice(0, 200);

  res = await fetch(destino, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/pdf' },
    body: archivo,
  });
  if (res.ok) return;
  const segundo = res.status + ' ' + (await res.text().catch(() => '')).slice(0, 200);
  throw new Error('Teamleader no aceptó el archivo (' + primero + ' / ' + segundo + ')');
}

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

// =============================================================================
// Sincronizar con Teamleader (16-10-2026, Enzo): lo que pasa con las ofertas en
// el CRM vuelve a la app. Lo pide la app («Actualizar desde Teamleader») y lo
// hace el cron cada cuarto de hora (sql/etapa78, cabecera x-clave).
//
//   · Una oferta de Teamleader no tiene estado «enviada» (sus estados son open,
//     accepted, refused/rejected, expired, closed): el envío se ve en la FASE de la
//     oportunidad. Si la oportunidad ha pasado a una fase cuyo nombre encaja
//     con FASE_ENVIADO (ajustes.tl_fase_enviado, o la expresión por defecto),
//     el presupuesto pasa a «enviado al cliente» con la fecha de ese cambio.
//   · accepted, o la oportunidad ganada → aceptado. rejected, o perdida →
//     rechazado. expired → caducado.
//   · Las ofertas que están en la oportunidad de una visita y la app no conoce
//     (hechas directamente en Teamleader) se importan como presupuestos sin
//     líneas (motor_version 'teamleader'), para que el cliente salga en su fase.
// =============================================================================
const FASE_ENVIADO_DEFECTO = /enviad|presupuest|oferta|propuest/i;
const FASE_INICIAL = /nuev|contact|visita|oportunidad|cita|lead|primer/i;
function mismaClave(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}
const esUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));

// =============================================================================
// El número del presupuesto (23-11-2026, Enzo: «en los presupuestos que envío no
// se manda el número; lo necesito en todos»). Hasta hoy se apuntaba a mano
// (etapa88) y nadie lo hacía: ningún presupuesto lo tenía.
//
// Teamleader no da un campo «número», pero sí lo lleva: la oferta se llama
// «Presupuesto 895» («Angebot 846», «Quotation 844» en otros idiomas), donde 895
// es la referencia de la oportunidad, y otra oferta de la misma oportunidad
// «Presupuesto 864-1». Se toma del nombre. Si alguien le cambió el nombre a
// mano («Batería Sonnen sB10», «Presupuesto 795-FV Deye»), se le da la
// referencia de su oportunidad, o referencia-1, -2… si ese número ya lo lleva
// otra oferta de la misma oportunidad: dos presupuestos no comparten número.
// Se guarda en presupuestos.tl_numero al subirla, al actualizarla y, para las
// que se hacen en el CRM o ya estaban, en cada pasada del cron. Un número ya
// puesto no se pisa.
// =============================================================================
// --- PURO: inicio (número de la oferta) ---
// JavaScript plano, sin más tipos que «any»: pruebas/numero-presupuesto.js lo carga tal cual.
// deno-lint-ignore no-explicit-any
function numeroDeNombre(nombre: any) {
  const m = /^\s*(?:presupuesto|pressupost|angebot|quotation|quote|offer|offerte|devis)\s+(\d{1,7}(?:-\d{1,3})?)\s*$/i.exec(String(nombre == null ? '' : nombre));
  return m ? m[1] : '';
}
/** El número de cada oferta de una oportunidad: {id: número}. ofertas: [{id, name, created_at}]. */
// deno-lint-ignore no-explicit-any
function numerosDeOportunidad(refOportunidad: any, ofertas: any) {
  const ref = String(refOportunidad == null ? '' : refOportunidad).trim();
  // deno-lint-ignore no-explicit-any
  const lista = (ofertas || []).slice().sort((a: any, b: any) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id)));
  // deno-lint-ignore no-explicit-any
  const salida: any = {}, cogidos: any = {};
  // deno-lint-ignore no-explicit-any
  lista.forEach((o: any) => { const n = numeroDeNombre(o.name); if (n && !cogidos[n]) { salida[o.id] = n; cogidos[n] = true; } });
  if (!/^\d{1,7}$/.test(ref)) return salida;
  // deno-lint-ignore no-explicit-any
  lista.forEach((o: any) => {
    if (salida[o.id]) return;
    let k = 0, n = ref;
    while (cogidos[n]) { k++; n = ref + '-' + k; }
    salida[o.id] = n; cogidos[n] = true;
  });
  return salida;
}
/**
 * El descuento al pie, a la vista en Teamleader (Enzo, 10-12-2026: «el descuento que se aplica en el
 * presupuesto luego no se aprecia en el Teamleader y antes sí lo hacía… aparece el total y ya»).
 *
 * En la app, precio_venta es lo que queda de cada línea DESPUÉS del descuento al pie (cadena.js), y la
 * suma de las líneas es el total. Para que Teamleader enseñe el descuento hay que mandarle cada línea
 * por lo que valía antes y el descuento aparte, en `discounts`; él lo aplica línea a línea y redondea
 * lo que queda de cada una, igual que la cadena, así que el total sale el mismo.
 *
 * El nombre del descuento no es libre: tiene que ser uno de los que existen en la cuenta. Las ofertas
 * hechas en Teamleader lo traen como «dto»; con «Descuento», que es lo que mandaba la app, Teamleader
 * contestaba «Discount not found» y la oferta se quedaba sin actualizar (9-12-2026).
 *
 * Devuelve { lineas, discounts, reserva }: lo que se manda y, por si Teamleader lo rechaza o el total
 * no le sale igual, la `reserva`: las líneas con el descuento dentro y sin descuento aparte, que es
 * como se mandaba antes (el total siempre bien, el descuento sin verse). `reserva` es null cuando no
 * hay otra forma de mandarlo.
 */
const TL_DESCUENTO = 'dto';
// deno-lint-ignore no-explicit-any
function tlCent(v: any) { const n = Number(v) || 0; return Math.round(n * 100 + (n >= 0 ? 1e-7 : -1e-7)); }
/** round(c · pb / 10000) en céntimos enteros, la mitad lejos de cero: el mismo redondeo que cadena.js. */
function tlPct(c: number, pb: number) {
  const x = Math.abs(c) * pb, q = Math.floor(x / 10000), v = (x % 10000) * 2 >= 10000 ? q + 1 : q;
  return c < 0 ? -v : v;
}
/** Lo que valía una línea antes del descuento al pie, en céntimos: un importe del que, quitado el
 *  descuento, queda justo su precio de venta. Primero el de la cadena (cantidad × tarifa − descuento de
 *  línea), que deja el precio por unidad igual que en la app; si la línea se tocó a mano y no cuadra,
 *  el más cercano que sí. null si no hay ninguno. */
// deno-lint-ignore no-explicit-any
function tlAntesDelDescuento(l: any, pb: number) {
  if (!(pb > 0) || pb >= 10000) return null;
  const venta = tlCent(l && l.precio_venta), queda = 10000 - pb, cerca = Math.round(venta * 10000 / queda);
  const candidatos = [cerca, cerca + 1, cerca - 1, cerca + 2, cerca - 2];
  if (l && l.precio_tarifa != null && l.precio_tarifa !== '') {
    const mil = Math.round((l.cantidad == null ? 1 : Number(l.cantidad)) * 1000), tarifa = tlCent(l.precio_tarifa);
    if (Number.isFinite(mil)) {
      const x = Math.abs(mil * tarifa), q = Math.floor(x / 1000), b0 = (x % 1000) * 2 >= 1000 ? q + 1 : q, bruto = mil * tarifa < 0 ? -b0 : b0;
      candidatos.unshift(bruto - tlPct(bruto, Math.round((Number(l.dto_linea_pct) || 0) * 100)));
    }
  }
  for (let i = 0; i < candidatos.length; i++) if (tlPct(candidatos[i], queda) === venta) return candidatos[i];
  return null;
}
// deno-lint-ignore no-explicit-any
function ofertaParaTl(p: any, lineas: any) {
  const lista = lineas || [];
  const pct = Math.round((Number(p && p.dto_global_pct) || 0) * 100) / 100;
  if (!(pct > 0)) return { lineas: lista, discounts: [], reserva: null };
  const discounts = [{ type: 'percentage', value: pct, description: TL_DESCUENTO }];
  // deno-lint-ignore no-explicit-any
  const suma = lista.reduce((t: number, l: any) => t + (Number(l.precio_venta) || 0), 0);
  // Líneas que vienen sin el descuento dentro (una oferta hecha en Teamleader que aquí no se ha
  // recalculado todavía): van como están, con su descuento aparte. No hay otra forma de mandarlas.
  if (Math.abs(suma - (Number(p.total_venta) || 0)) > 0.05) return { lineas: lista, discounts, reserva: null };
  const reserva = { lineas: lista, discounts: [] };
  // deno-lint-ignore no-explicit-any
  const antes = lista.map((l: any) => tlAntesDelDescuento(l, Math.round(pct * 100)));
  // deno-lint-ignore no-explicit-any
  if (!lista.length || antes.some((x: any) => x == null)) return { lineas: lista, discounts: [], reserva: null };
  // deno-lint-ignore no-explicit-any
  return { lineas: lista.map((l: any, i: number) => Object.assign({}, l, { precio_venta: antes[i] / 100 })), discounts, reserva };
}
/*
 * Los cambios hechos en Teamleader a una oferta de la app (10-12-2026). La sincronización los trae línea a línea, pero
 * comparaba el precio por unidad de Teamleader con el precio de tarifa de la app, y no son lo mismo: la app manda cada
 * línea ya con sus descuentos dentro (o, desde hoy, con el descuento al pie aparte). Una oferta que nadie había tocado
 * se tomaba por cambiada: el presupuesto perdía su descuento, el precio de tarifa pasaba a ser el neto y el precio de
 * venta de la línea se quedaba en el de una unidad. Ahora una línea solo cuenta como cambiada si en Teamleader no está
 * como la app la mandó, de ninguna de las dos formas.
 */
/** Cómo va a Teamleader una línea de ese importe: [cantidad, precio por unidad]. Igual que itemsDe: si el importe no
 *  se reparte al céntimo entre las unidades, va como una sola unidad con el importe entero. */
// deno-lint-ignore no-explicit-any
function tlComoSeManda(cantidad: any, importe: number) {
  const c = Number(cantidad) || 1, total = Math.round(importe * 100), unidad = Math.round(importe / c * 100) / 100;
  return Math.round(unidad * c * 100) === total ? [c, unidad] : [1, total / 100];
}
/** El importe de una línea de Teamleader, con su descuento de línea y el descuento al pie quitados, como la cadena. */
// deno-lint-ignore no-explicit-any
function tlTotalDeLinea(t: any, dtoTl: number) {
  const mil = Math.round((Number(t.cantidad) || 0) * 1000), tarifa = tlCent(t.precio_tarifa);
  const x = Math.abs(mil * tarifa), q = Math.floor(x / 1000), b0 = (x % 1000) * 2 >= 1000 ? q + 1 : q, bruto = mil * tarifa < 0 ? -b0 : b0;
  const neto = bruto - tlPct(bruto, Math.round((Number(t.dto_linea_pct) || 0) * 100));
  const pb = Math.round((Number(dtoTl) || 0) * 100);
  return (pb > 0 && pb < 10000 ? tlPct(neto, 10000 - pb) : neto) / 100;
}
/**
 * ¿La línea `t` de Teamleader es la línea `l` de la app sin tocar? Devuelve cómo coincide:
 *   'igual'  — misma cantidad, mismo precio por unidad y mismo descuento de línea que en la app, o es la línea tal como
 *              la app la manda con el descuento al pie aparte;
 *   'dentro' — es la línea tal como la app la mandaba con los descuentos dentro del precio (sin descuento al pie allí);
 *   ''       — no coincide: se cambió en Teamleader.
 */
// deno-lint-ignore no-explicit-any
function tlLineaSinTocar(l: any, t: any, dtoApp: number, dtoTl: number) {
  const tc = Number(t.cantidad) || 0, tu = Number(t.precio_tarifa) || 0, td = Number(t.dto_linea_pct) || 0;
  const cerca = (a: number, b: number, m: number) => Math.abs(a - b) <= m;
  if (cerca(Number(l.cantidad) || 0, tc, 0.0005) && cerca(Number(l.precio_tarifa) || 0, tu, 0.005) && cerca(Number(l.dto_linea_pct) || 0, td, 0.005)) return 'igual';
  if (td > 0.005) return '';
  // deno-lint-ignore no-explicit-any
  const es = (f: any) => cerca(f[0], tc, 0.0005) && cerca(f[1], tu, 0.005);
  if (dtoApp > 0 && cerca(dtoApp, dtoTl, 0.005)) {
    const antes = tlAntesDelDescuento(l, Math.round(dtoApp * 100));
    if (antes != null && (es(tlComoSeManda(l.cantidad, antes / 100)) || es([1, antes / 100]))) return 'igual';
  }
  if (!(dtoTl > 0) && es(tlComoSeManda(l.cantidad, Number(l.precio_venta) || 0))) return 'dentro';
  return '';
}
/**
 * Qué ha cambiado en Teamleader: casa las líneas por descripción (los 255 primeros caracteres, que es lo que se manda)
 * y dice cuáles siguen como la app las mandó. { hay, pares: [{ l, t, tipo }], quitadas: [l], nuevas: [t], dtoCambia }.
 * `hay` es false cuando no hay nada que traer.
 */
// deno-lint-ignore no-explicit-any
function cambiosDeTl(deApp: any, deTL: any, dtoApp: number, dtoTl: number) {
  // deno-lint-ignore no-explicit-any
  const norm = (x: any) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 255).trim().toLowerCase();
  // deno-lint-ignore no-explicit-any
  const usadas: any = {}, pares: any[] = [], quitadas: any[] = [];
  // deno-lint-ignore no-explicit-any
  (deApp || []).forEach((l: any) => {
    // deno-lint-ignore no-explicit-any
    const i = (deTL || []).findIndex((t: any, k: number) => !usadas[k] && norm(t.descripcion) === norm(l.descripcion));
    if (i < 0) { quitadas.push(l); return; }
    usadas[i] = true;
    pares.push({ l, t: deTL[i], tipo: tlLineaSinTocar(l, deTL[i], dtoApp, dtoTl) });
  });
  // deno-lint-ignore no-explicit-any
  const nuevas = (deTL || []).filter((_: any, k: number) => !usadas[k]);
  // El descuento al pie cambia si allí hay otro, o si allí no hay ninguno y alguna línea está a su precio de antes
  // del descuento (se quitó allí). Una línea a precio 0 no dice nada.
  // deno-lint-ignore no-explicit-any
  const sinDentro = pares.some((x: any) => x.tipo === 'igual' && (Number(x.l.precio_venta) || 0) !== 0);
  const dtoCambia = dtoTl > 0 ? Math.abs(dtoTl - dtoApp) > 0.005 : (dtoApp > 0 && sinDentro);
  // deno-lint-ignore no-explicit-any
  const hay = dtoCambia || quitadas.length > 0 || nuevas.length > 0 || pares.some((x: any) => !x.tipo);
  return { hay, pares, quitadas, nuevas, dtoCambia };
}
// --- PURO: fin (número de la oferta) ---

/** Los números de las ofertas de una oportunidad, preguntando a Teamleader. */
async function numerosDeDeal(token: string, dealId: string): Promise<Record<string, string>> {
  const deal = (await crm(token, 'deals.info', { id: dealId }))?.data;
  // deno-lint-ignore no-explicit-any
  const ids = ((deal?.quotations || []) as any[]).map((x) => limpio(x?.id)).filter(Boolean);
  if (!ids.length) return {};
  // deno-lint-ignore no-explicit-any
  const ofertas: any[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await crm(token, 'quotations.list', { filter: { ids: ids.slice(i, i + 50) }, page: { size: 50 } });
    // deno-lint-ignore no-explicit-any
    ((r?.data || []) as any[]).forEach((o) => ofertas.push(o));
  }
  return numerosDeOportunidad(deal?.reference, ofertas);
}

/** El número de una oferta, preguntando a Teamleader lo que haga falta. '' si no se puede saber. */
async function numeroEnTeamleader(token: string, quotationId: string, pistas?: { nombre?: unknown; dealId?: string }): Promise<string> {
  let nombre = pistas?.nombre, dealId = limpio(pistas?.dealId);
  if (nombre === undefined || !dealId) {
    const q = await crm(token, 'quotations.info', { id: quotationId });
    nombre = q?.data?.name; dealId = limpio(q?.data?.deal?.id);
  }
  const deNombre = numeroDeNombre(nombre);
  if (deNombre) return deNombre;
  if (!dealId) return '';
  return (await numerosDeDeal(token, dealId))[quotationId] || '';
}

/** Apunta el número en el presupuesto si aún no lo tiene. Devuelve el que queda. */
// deno-lint-ignore no-explicit-any
async function apuntarNumero(sb: any, token: string, presupuestoId: string, quotationId: string, pistas?: { nombre?: unknown; dealId?: string }): Promise<string> {
  const { data: p } = await sb.from('presupuestos').select('tl_numero').eq('id', presupuestoId).maybeSingle();
  if (limpio(p?.tl_numero)) return limpio(p.tl_numero);
  const numero = await numeroEnTeamleader(token, quotationId, pistas);
  if (numero) await sb.from('presupuestos').update({ tl_numero: numero }).eq('id', presupuestoId).is('tl_numero', null);
  return numero;
}

/** Los presupuestos que están en Teamleader y no tienen número: se lo pone.
 *  Los más nuevos primero. Por pasada, hasta 80 presupuestos y 20 oportunidades
 *  de las que hay que preguntar aparte (las de nombre cambiado), para no agotar
 *  el cupo de llamadas del CRM; lo que quede, en la siguiente. */
// deno-lint-ignore no-explicit-any
async function rellenarNumeros(sb: any, opciones?: { todos?: boolean }) {
  const { data: filas } = await sb.from('presupuestos').select('id, tl_quotation_id').not('tl_quotation_id', 'is', null).is('tl_numero', null)
    .order('created_at', { ascending: false }).limit(opciones?.todos ? 600 : 80);
  // deno-lint-ignore no-explicit-any
  const lista = ((filas || []) as any[]).filter((f) => limpio(f.tl_quotation_id));
  if (!lista.length) return { numeros: 0, sin_numero: 0 };
  const token = await tokenValido(sb);
  // deno-lint-ignore no-explicit-any
  const ofertas: Record<string, any> = {};
  const ids = lista.map((f) => String(f.tl_quotation_id));
  for (let i = 0; i < ids.length; i += 50) {
    const r = await crm(token, 'quotations.list', { filter: { ids: ids.slice(i, i + 50) }, page: { size: 50 } });
    // deno-lint-ignore no-explicit-any
    ((r?.data || []) as any[]).forEach((o) => { ofertas[o.id] = o; });
  }
  const porDeal: Record<string, Record<string, string> | null> = {};
  const maxDeals = opciones?.todos ? 150 : 20;
  let puestos = 0, sin = 0, pendientes = 0;
  for (const f of lista) {
    const o = ofertas[String(f.tl_quotation_id)];
    if (!o) { sin++; continue; }   // la oferta ya no está en Teamleader
    let numero = numeroDeNombre(o.name);
    if (!numero) {
      const did = limpio(o.deal?.id);
      if (did && !(did in porDeal)) {
        if (Object.keys(porDeal).length >= maxDeals) { pendientes++; continue; }
        try { porDeal[did] = await numerosDeDeal(token, did); } catch (_) { porDeal[did] = null; }
      }
      numero = (did && porDeal[did] && porDeal[did]![o.id]) || '';
    }
    if (!numero) { sin++; continue; }
    const { error } = await sb.from('presupuestos').update({ tl_numero: numero }).eq('id', f.id).is('tl_numero', null);
    if (error) sin++; else puestos++;
  }
  return { numeros: puestos, sin_numero: sin, pendientes };
}
const CATEGORIAS_TITULO: Record<string, string> = { solar: 'Fotovoltaica', aerotermia: 'Aerotermia', aire_acondicionado: 'Aire acondicionado', electricidad: 'Electricidad', otro: 'Otros' };
/**
 * Las líneas de una oferta de Teamleader, tal cual, como líneas del presupuesto
 * de la app (19-10-2026, Heim Desarrollos): descripción, cantidad, precio,
 * descuento, IVA y, si la oferta lo lleva, el precio de compra. Devuelve las
 * filas para presupuesto_lineas y los totales con el convenio de la app
 * (total_dto_linea en negativo; total_venta = el total sin IVA de la oferta).
 */
// deno-lint-ignore no-explicit-any
function lineasDeOferta(q: any, ivaPorId: Record<string, number>) {
  // deno-lint-ignore no-explicit-any
  const filas: Record<string, any>[] = [];
  let bruto = 0, dto = 0, coste = 0, sinCoste = 0, orden = 0;
  // deno-lint-ignore no-explicit-any
  ((q?.grouped_lines || []) as any[]).forEach((g) => {
    const seccion = String(g?.section?.title || '').trim() || null;
    // deno-lint-ignore no-explicit-any
    ((g?.line_items || []) as any[]).forEach((li) => {
      const cantidad = Number(li?.quantity) || 0;
      const tarifa = Number(li?.unit_price?.amount) || 0;
      const dtoPct = li?.discount?.type === 'percentage' ? (Number(li.discount.value) || 0) : 0;
      const venta = Math.round(tarifa * (1 - dtoPct / 100) * 100) / 100;
      const compra = li?.purchase_price?.amount != null ? Number(li.purchase_price.amount) : null;
      const iva = li?.tax?.id && ivaPorId[li.tax.id] != null ? ivaPorId[li.tax.id] : 21;
      bruto += cantidad * tarifa; dto += cantidad * (venta - tarifa);
      if (compra != null && Number.isFinite(compra)) coste += cantidad * compra; else sinCoste++;
      filas.push({
        orden: orden++, seccion,
        descripcion: String(li?.description || '').trim().slice(0, 500) || 'Línea de la oferta',
        detalle_tecnico: String(li?.extended_description || '').trim() || null,
        cantidad, unidad: 'ud', precio_tarifa: tarifa, dto_linea_pct: dtoPct,
        precio_coste: compra != null && Number.isFinite(compra) ? compra : null, precio_venta: venta, iva,
        origen: 'manual', confirmada: true,
        origen_inputs: { teamleader: true, producto_tl: li?.product?.id || null, total_linea: li?.total?.tax_exclusive?.amount ?? null },
      });
    });
  });
  const dtoGlobal = ((q?.discounts || []) as { type?: string; value?: number }[])
    .filter((d) => d?.type === 'percentage').reduce((a, d) => a + (Number(d.value) || 0), 0);
  const totalOferta = Number(q?.total?.tax_exclusive?.amount);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const venta = Number.isFinite(totalOferta) ? totalOferta : r2((bruto + dto) * (1 - dtoGlobal / 100));
  return {
    filas,
    totales: {
      total_bruto: r2(bruto), total_dto_linea: r2(dto), dto_global_pct: r2(dtoGlobal),
      total_coste: filas.length && !sinCoste ? r2(coste) : (coste ? r2(coste) : null),
      total_venta: r2(venta),
    },
  };
}

/** Los cambios hechos en Teamleader a una oferta de la app, línea a línea: se
 *  casan por descripción; cantidad, precio y descuento se toman de allí; las
 *  que ya no están se borran; las nuevas entran como añadidas. Las líneas que
 *  no cambian conservan su coste y su desglose. Devuelve un resumen o '' si nada. */
// deno-lint-ignore no-explicit-any
async function traerCambiosOferta(sb: any, token: string, p: any, quotationId: string, ivaPorId: Record<string, number>) {
  const r = await crm(token, 'quotations.info', { id: quotationId });
  const q = r?.data; if (!q) throw new Error('no se pudo leer la oferta');
  const { filas: deTL, totales } = lineasDeOferta(q, ivaPorId);
  const { data: deApp } = await sb.from('presupuesto_lineas').select('id, descripcion, cantidad, precio_tarifa, dto_linea_pct, precio_venta, precio_coste, orden').eq('presupuesto_id', p.id).order('orden');
  const partes: string[] = [];
  const dtoApp = Number(p.dto_global_pct) || 0, dtoTl = Number(totales.dto_global_pct) || 0;
  const c = cambiosDeTl(deApp || [], deTL, dtoApp, dtoTl);
  // Nada tocado allí: la oferta está como la app la mandó (con el descuento dentro o aparte). No se toca nada aquí.
  if (!c.hay) return '';
  for (const l of c.quitadas) { await sb.from('presupuesto_lineas').delete().eq('id', l.id); partes.push('quitada «' + String(l.descripcion).slice(0, 40) + '»'); }
  // Con algún cambio de verdad, el presupuesto pasa a estar como la oferta de Teamleader, entero: cada línea con su
  // cantidad, su precio por unidad y su descuento de allí, y su precio de venta (el importe de la línea, con el
  // descuento al pie quitado). Así las líneas y el total cuadran aunque la app la hubiera mandado de otra forma.
  for (const x of c.pares) {
    const l = x.l, t = x.t;
    const cambio: Record<string, unknown> = {};
    if (Math.abs(Number(l.cantidad) - t.cantidad) > 0.0005) cambio.cantidad = t.cantidad;
    if (Math.abs(Number(l.precio_tarifa) - t.precio_tarifa) > 0.005) cambio.precio_tarifa = t.precio_tarifa;
    if (Math.abs(Number(l.dto_linea_pct || 0) - t.dto_linea_pct) > 0.005) cambio.dto_linea_pct = t.dto_linea_pct;
    const venta = tlTotalDeLinea(t, dtoTl);
    if (Math.abs(Number(l.precio_venta) - venta) > 0.005) cambio.precio_venta = venta;
    if (Object.keys(cambio).length) {
      if (t.precio_coste != null && l.precio_coste == null) cambio.precio_coste = t.precio_coste;
      const { error } = await sb.from('presupuesto_lineas').update(cambio).eq('id', l.id);
      if (error) throw new Error(error.message);
      if (!x.tipo) partes.push('«' + String(l.descripcion).slice(0, 40) + '» ' + (Object.keys(cambio).filter((k) => k !== 'precio_venta' && k !== 'precio_coste').join('/') || 'precio'));
    }
  }
  if (c.dtoCambia) partes.push('descuento al pie ' + dtoApp + ' % → ' + dtoTl + ' %');
  let orden = ((deApp || []) as { orden?: number }[]).reduce((m, l) => Math.max(m, Number(l.orden) || 0), 0);
  // deno-lint-ignore no-explicit-any
  const nuevas = c.nuevas.map((t: any) => Object.assign({ presupuesto_id: p.id }, t, { precio_venta: tlTotalDeLinea(t, dtoTl), orden: ++orden, origen: 'manual', origen_inputs: { teamleader: true, cambio: 'añadida en Teamleader' } }));
  if (nuevas.length) {
    const { data: metidas, error } = await sb.from('presupuesto_lineas').insert(nuevas).select(COLS_CATALOGAR);
    if (error) throw new Error(error.message);
    try { await catalogarLineas(sb, metidas || [], 'teamleader'); } catch (_) { /* sin catálogo se sigue */ }
    partes.push(nuevas.length + ' nueva(s)');
  }
  if (!partes.length) return '';
  const { error: e2 } = await sb.from('presupuestos').update(Object.assign({ updated_at: new Date().toISOString() }, totales)).eq('id', p.id);
  if (e2) throw new Error(e2.message);
  try { await sb.from('cliente_bitacora').insert({ cliente_id: p.cliente_id, tipo: 'presupuesto', texto: 'La oferta se cambió en Teamleader y la app la ha actualizado: ' + partes.join(', ') + '. Total ' + totales.total_venta + ' €.', por: null }); } catch (_) { /* sin cliente */ }
  return partes.join(', ');
}

/** La oferta pasa a aceptada en Teamleader (quotations.accept) cuando el cliente
 *  acepta en la app o firma en línea (Enzo, 27-10-2026). */
// deno-lint-ignore no-explicit-any
async function aceptarEnTeamleader(sb: any, presupuestoId: string) {
  const { data: p } = await sb.from('presupuestos').select('id, tl_quotation_id, total_venta').eq('id', presupuestoId).maybeSingle();
  if (!p) throw new Error('Ese presupuesto no existe.');
  if (!p.tl_quotation_id) return { ok: true, sin_oferta: true };
  const token = await tokenValido(sb);
  await crm(token, 'quotations.accept', { id: p.tl_quotation_id });
  await sb.from('presupuestos').update({ sync_at: new Date().toISOString() }).eq('id', p.id);
  return { ok: true, tl_quotation_id: p.tl_quotation_id };
}

/** Pide la oferta entera (con líneas) y la deja en el presupuesto de la app. */
// deno-lint-ignore no-explicit-any
async function volcarOferta(sb: any, token: string, presupuestoId: string, quotationId: string, ivaPorId: Record<string, number>) {
  const r = await crm(token, 'quotations.info', { id: quotationId });
  const q = r?.data; if (!q) throw new Error('La oferta ' + quotationId.slice(0, 8) + ' no se pudo leer.');
  const { filas, totales } = lineasDeOferta(q, ivaPorId);
  await sb.from('presupuesto_lineas').delete().eq('presupuesto_id', presupuestoId);
  if (filas.length) {
    const { data: metidas, error } = await sb.from('presupuesto_lineas').insert(filas.map((f) => Object.assign({ presupuesto_id: presupuestoId }, f))).select(COLS_CATALOGAR);
    if (error) throw new Error(error.message);
    // Lo que se vendió en Teamleader queda en el catálogo propio (30-10-2026).
    try { await catalogarLineas(sb, metidas || [], 'teamleader'); } catch (_) { /* sin catálogo se sigue */ }
  }
  const { error: e2 } = await sb.from('presupuestos').update(Object.assign({ updated_at: new Date().toISOString() }, totales)).eq('id', presupuestoId);
  if (e2) throw new Error(e2.message);
  return filas.length;
}

// deno-lint-ignore no-explicit-any
async function sincronizar(sb: any, opciones: { cliente_id?: string } = {}) {
  const token = await tokenValido(sb);
  const ahora = new Date().toISOString();
  const desde = new Date(Date.now() - 400 * 86400_000).toISOString();
  const resumen = { revisados: 0, actualizados: 0, importados: 0, oportunidades: 0, detalles: [] as string[] };

  // La expresión de la fase «enviado», si Administración la ha cambiado en ajustes.
  let faseEnviado = FASE_ENVIADO_DEFECTO;
  try {
    const { data: aj } = await sb.from('ajustes').select('valor').eq('clave', 'tl_fase_enviado').maybeSingle();
    if (aj?.valor) faseEnviado = new RegExp(String(aj.valor), 'i');
  } catch (_) { /* sin ajuste: la de por defecto */ }

  // Las fases, por id → nombre.
  const fases: Record<string, string> = {};
  try {
    const f = await crm(token, 'dealPhases.list', { page: { size: 100 } });
    // deno-lint-ignore no-explicit-any
    (f?.data || []).forEach((x: any) => { fases[x.id] = String(x.name || ''); });
  } catch (e) { resumen.detalles.push('Fases: ' + (e as Error).message); }
  const esFaseEnviado = (id: string) => { const n = fases[id] || ''; return faseEnviado.test(n) && !FASE_INICIAL.test(n); };

  // Lo nuestro: presupuestos con oferta y visitas con oportunidad.
  const { data: presus } = await sb.from('presupuestos')
    .select('id, tl_quotation_id, visita_id, cliente_id, estado, revisado_at, enviado_cliente_at, respuesta_cliente, categoria, motor_version, tl_updated_at, sync_at, dto_global_pct, reabierto_at')
    .not('tl_quotation_id', 'is', null).gte('created_at', desde);
  // Los tipos de IVA por id (0.21 → 21), para traducir las líneas que vengan del CRM.
  const ivaPorId: Record<string, number> = {};
  try {
    const t = await crm(token, 'taxRates.list', { page: { size: 100 } });
    // deno-lint-ignore no-explicit-any
    (t?.data || []).forEach((x: any) => { ivaPorId[x.id] = Math.round(Number(x.rate) * 10000) / 100; });
  } catch (e) { resumen.detalles.push('Tipos de IVA: ' + (e as Error).message); }
  const { data: visitas } = await sb.from('visitas')
    .select('id, tl_deal_id, cliente_id').not('tl_deal_id', 'is', null).gte('created_at', desde);
  // deno-lint-ignore no-explicit-any
  const presuPorOferta: Record<string, any> = {};
  (presus || []).forEach((p) => { if (esUuid(p.tl_quotation_id)) presuPorOferta[p.tl_quotation_id] = p; });
  // Las ofertas borradas desde la app (sql/etapa101) no vuelven aunque sigan en el CRM.
  const borradas = new Set<string>();
  try { const { data: bor } = await sb.from('ofertas_borradas').select('tl_quotation_id'); (bor || []).forEach((x: { tl_quotation_id: string }) => borradas.add(String(x.tl_quotation_id))); } catch (_) { /* sin tabla */ }
  // deno-lint-ignore no-explicit-any
  const visitaPorDeal: Record<string, any> = {};
  (visitas || []).forEach((v) => { if (v.tl_deal_id) visitaPorDeal[v.tl_deal_id] = v; });

  // Oportunidades de clientes de la app que NO vienen de una visita (Heim
  // Desarrollos, 19-10-2026): las que han cambiado en los últimos 60 días cuyo
  // cliente está en la app (clientes_cache.tl_id). Su oferta se importa a
  // nombre del cliente, sin visita; la categoría se saca del título.
  const { data: clientesTl } = await sb.from('clientes_cache').select('id, tl_id, tl_tipo').not('tl_id', 'is', null);
  // deno-lint-ignore no-explicit-any
  const dealCliente: Record<string, { cliente_id: string; titulo: string }> = {};
  const clientePorTl: Record<string, string> = {};
  (clientesTl || []).forEach((c: { id: string; tl_id: string }) => { clientePorTl[String(c.tl_id)] = c.id; });
  // Las fichas duplicadas que se juntaron con otra (sql/etapa111): las
  // oportunidades que en Teamleader siguen a nombre de la quitada son del
  // cliente que se quedó.
  try {
    const { data: fus } = await sb.from('clientes_fusionados').select('tl_id, cliente_id').not('tl_id', 'is', null);
    (fus || []).forEach((f: { tl_id: string; cliente_id: string }) => { if (!clientePorTl[String(f.tl_id)]) clientePorTl[String(f.tl_id)] = f.cliente_id; });
  } catch (_) { /* sin la etapa 111 no hay tabla: se sigue */ }
  // «Traer de Teamleader» desde la ficha de un cliente: todas sus oportunidades, sin límite de fecha.
  if (opciones.cliente_id) {
    const c = (clientesTl || []).find((x: { id: string }) => x.id === opciones.cliente_id);
    if (!c) throw new Error('Ese cliente no está enlazado con Teamleader: primero hay que subirlo al CRM desde su ficha.');
    for (let pag = 1; pag <= 5; pag++) {
      const r = await crm(token, 'deals.list', { filter: { customer: { type: c.tl_tipo === 'company' ? 'company' : 'contact', id: String(c.tl_id) } }, page: { size: 100, number: pag } });
      // deno-lint-ignore no-explicit-any
      const lista = (r?.data || []) as any[];
      lista.forEach((d) => { if (!visitaPorDeal[d.id]) dealCliente[d.id] = { cliente_id: c.id, titulo: String(d.title || '') }; });
      if (lista.length < 100) break;
    }
    resumen.detalles.push('Cliente: ' + Object.keys(dealCliente).length + ' oportunidad(es) en Teamleader.');
  }
  try {
    const desdeDeals = new Date(Date.now() - 60 * 86400_000).toISOString().replace(/\.\d{3}Z$/, '+00:00');   // Teamleader no admite milisegundos ni la Z
    for (let pag = 1; pag <= 5; pag++) {
      const r = await crm(token, 'deals.list', { filter: { updated_since: desdeDeals }, page: { size: 100, number: pag } });
      // deno-lint-ignore no-explicit-any
      const lista = (r?.data || []) as any[];
      lista.forEach((d) => {
        const tl = String(d?.lead?.customer?.id || '');
        if (tl && clientePorTl[tl] && !visitaPorDeal[d.id]) dealCliente[d.id] = { cliente_id: clientePorTl[tl], titulo: String(d.title || '') };
      });
      if (lista.length < 100) break;
    }
  } catch (e) { resumen.detalles.push('Oportunidades recientes: ' + (e as Error).message); }

  // Las ofertas que conocemos, en bloques de 50.
  // deno-lint-ignore no-explicit-any
  const ofertas: Record<string, any> = {};
  const ids = Object.keys(presuPorOferta);
  for (let i = 0; i < ids.length; i += 50) {
    try {
      const r = await crm(token, 'quotations.list', { filter: { ids: ids.slice(i, i + 50) }, page: { size: 50 } });
      // deno-lint-ignore no-explicit-any
      (r?.data || []).forEach((q: any) => { ofertas[q.id] = q; });
    } catch (e) { resumen.detalles.push('Ofertas: ' + (e as Error).message); }
  }

  // Las oportunidades: las de las visitas y las de las ofertas conocidas.
  const dealIds = new Set<string>([...Object.keys(visitaPorDeal), ...Object.keys(dealCliente)]);
  Object.values(ofertas).forEach((q) => { if (q?.deal?.id) dealIds.add(q.deal.id); });
  // deno-lint-ignore no-explicit-any
  const deals: Record<string, any> = {};
  let n = 0;
  for (const did of dealIds) {
    if (n++ >= 150) { resumen.detalles.push('Más de 150 oportunidades: el resto en la siguiente pasada.'); break; }
    try { const r = await crm(token, 'deals.info', { id: did }); if (r?.data) deals[did] = r.data; }
    catch (e) { if ((e as { status?: number }).status !== 404) resumen.detalles.push('Oportunidad ' + did.slice(0, 8) + ': ' + (e as Error).message); }
  }
  resumen.oportunidades = Object.keys(deals).length;
  // Diagnóstico (16-10-2026): Teamleader enseña «Enviado / Sin enviar» en sus
  // ofertas, pero la documentación de la API no trae ese dato. Se devuelve una
  // muestra cruda (sin líneas) de lo que llega, para ver con qué campo viene.
  // deno-lint-ignore no-explicit-any
  (resumen as any).muestra = Object.values(ofertas).slice(0, 4).map((q) => {
    const d = deals[q.deal?.id];
    // deno-lint-ignore no-explicit-any
    const plano: Record<string, any> = {};
    Object.keys(q).forEach((k) => { if (k !== 'grouped_lines' && k !== 'discounts') plano[k] = q[k]; });
    return { oferta: plano, oportunidad: d ? { status: d.status, fase: fases[d.current_phase?.id] || d.current_phase?.id, closed_at: d.closed_at, historial: (d.phase_history || []).map((h: { phase?: { id: string }; started_at?: string }) => (fases[h.phase?.id || ''] || h.phase?.id) + ' @ ' + h.started_at) } : null };
  });
  // deno-lint-ignore no-explicit-any
  (resumen as any).fases = Object.values(fases);

  // Las ofertas de esas oportunidades que la app no conoce: se piden también.
  const desconocidas: string[] = [];
  Object.values(deals).forEach((d) => (d.quotations || []).forEach((q: { id: string }) => { if (q?.id && !presuPorOferta[q.id] && !ofertas[q.id] && !borradas.has(q.id)) desconocidas.push(q.id); }));
  for (let i = 0; i < desconocidas.length; i += 50) {
    try {
      const r = await crm(token, 'quotations.list', { filter: { ids: desconocidas.slice(i, i + 50) }, page: { size: 50 } });
      // deno-lint-ignore no-explicit-any
      (r?.data || []).forEach((q: any) => { ofertas[q.id] = q; });
    } catch (e) { resumen.detalles.push('Ofertas nuevas: ' + (e as Error).message); }
  }

  // Qué dice la oportunidad: cuándo pasó a «enviado» y si está ganada o perdida.
  // deno-lint-ignore no-explicit-any
  const enviadoDe = (d: any): string | null => {
    if (!d) return null;
    // deno-lint-ignore no-explicit-any
    const hist = ((d.phase_history || []) as any[]).filter((h) => h?.phase?.id && esFaseEnviado(h.phase.id) && h.started_at)
      .map((h) => new Date(String(h.started_at).replace(' ', 'T')).toISOString()).sort();
    if (hist.length) return hist[0];
    if (d.current_phase?.id && esFaseEnviado(d.current_phase.id)) return d.closed_at || ahora;
    return null;
  };
  // deno-lint-ignore no-explicit-any
  const respuestaDe = (q: any, d: any): [string | null, string | null] => {
    if (q?.status === 'accepted' || d?.status === 'won') return ['aceptado', d?.closed_at || q?.updated_at || ahora];
    // Teamleader dice «refused» (comprobado 3-11-2026 con la oferta de Heim),
    // aunque su documentación hable de «rejected»: se aceptan las dos.
    if (q?.status === 'rejected' || q?.status === 'refused' || d?.status === 'lost') return ['rechazado', d?.closed_at || q?.updated_at || ahora];
    if (q?.status === 'expired') return ['caducado', q?.updated_at || ahora];
    return [null, null];
  };

  // Los presupuestos traídos del CRM que aún no tienen líneas (importados antes
  // de que se volcaran, o apuntados a mano con su nº de oferta).
  const idsTL = (presus || []).filter((p) => p.motor_version === 'teamleader').map((p) => p.id);
  const conLineas = new Set<string>();
  if (idsTL.length) {
    const { data: l } = await sb.from('presupuesto_lineas').select('presupuesto_id').in('presupuesto_id', idsTL);
    (l || []).forEach((x: { presupuesto_id: string }) => conLineas.add(x.presupuesto_id));
  }

  // 1 · Los presupuestos de la app.
  for (const p of presus || []) {
    const q = ofertas[p.tl_quotation_id]; if (!q) continue;
    resumen.revisados++;
    if (p.motor_version === 'teamleader' && !conLineas.has(p.id)) {
      try { const n = await volcarOferta(sb, token, p.id, q.id, ivaPorId); resumen.actualizados++; resumen.detalles.push('Líneas traídas (' + n + ') a ' + p.id.slice(0, 8)); }
      catch (e) { resumen.detalles.push('Líneas de ' + p.id.slice(0, 8) + ': ' + (e as Error).message); }
    } else if (q.updated_at) {
      // La oferta se tocó en Teamleader después de lo último que la app sabe
      // (27-10-2026): se traen los cambios línea a línea, por descripción.
      const tlUpd = new Date(q.updated_at).getTime();
      const sabido = p.tl_updated_at ? new Date(p.tl_updated_at).getTime() : (p.sync_at ? new Date(p.sync_at).getTime() + 120_000 : 0);
      if (tlUpd > sabido) {
        try {
          const cambios = await traerCambiosOferta(sb, token, p, q.id, ivaPorId);
          await sb.from('presupuestos').update({ tl_updated_at: new Date(q.updated_at).toISOString() }).eq('id', p.id);
          if (cambios) { resumen.actualizados++; resumen.detalles.push('Cambios de Teamleader en ' + p.id.slice(0, 8) + ': ' + cambios); }
        } catch (e) { resumen.detalles.push('Cambios de ' + p.id.slice(0, 8) + ': ' + (e as Error).message); }
      }
    }
    const d = deals[q.deal?.id];
    // deno-lint-ignore no-explicit-any
    const cambios: Record<string, any> = {};
    let env = enviadoDe(d);
    let [resp, cuando] = respuestaDe(q, d);
    // Reabierto a mano en la app (sql/etapa131, Enzo 26-11-2026: «a los rechazados no puedo
    // regresarlos a presupuesto por revisar»): si la oportunidad sigue perdida en Teamleader, o
    // en una fase de «enviado», desde ANTES de reabrirlo, eso ya no manda. Lo que pase allí
    // después (se gana, se vuelve a perder, se vuelve a enviar) sí.
    if (p.reabierto_at) {
      const desde = new Date(p.reabierto_at).getTime();
      const despues = (f: string | null) => !!f && new Date(f).getTime() > desde;
      if (resp && resp !== 'aceptado' && !despues(cuando)) { resp = null; cuando = null; }
      if (env && !despues(env)) env = null;
    }
    if (!p.enviado_cliente_at && (env || resp === 'aceptado')) {
      cambios.enviado_cliente_at = env || cuando; cambios.estado = 'enviado';
      if (!p.revisado_at) cambios.revisado_at = env || cuando;
    }
    if (resp && (p.respuesta_cliente || 'pendiente') === 'pendiente') { cambios.respuesta_cliente = resp; cambios.respondido_at = cuando; }
    if (Object.keys(cambios).length) {
      cambios.updated_at = ahora;
      const { error } = await sb.from('presupuestos').update(cambios).eq('id', p.id);
      if (error) resumen.detalles.push('Presupuesto ' + p.id.slice(0, 8) + ': ' + error.message);
      else { resumen.actualizados++; resumen.detalles.push((p.categoria || '') + ' ' + p.id.slice(0, 8) + ': ' + Object.keys(cambios).filter((k) => k !== 'updated_at').join(', ')); }
    }
  }

  // 2 · Las ofertas hechas directamente en Teamleader: en la oportunidad de una
  //     visita, o de un cliente de la app aunque no tenga visita.
  const categoriaDeTitulo = (t: string) => (EMBUDOS.find(([, rx]) => rx.test(t || '')) || ['solar'])[0];
  for (const q of Object.values(ofertas)) {
    if (presuPorOferta[q.id] || borradas.has(q.id)) continue;
    const v = visitaPorDeal[q.deal?.id] || null;
    const dc = dealCliente[q.deal?.id] || null;
    if (!v && !dc) continue;   // ni visita ni cliente conocido: no sabemos de quién es
    const d = deals[q.deal?.id];
    const { data: fichas } = v ? await sb.from('visita_fichas').select('categoria').eq('visita_id', v.id).limit(1) : { data: null };
    const env = enviadoDe(d);
    const [resp, cuando] = respuestaDe(q, d);
    const creada = q.created_at ? new Date(q.created_at).toISOString() : ahora;
    const importe = Number(q?.total?.tax_exclusive?.amount);
    const fila = {
      visita_id: v ? v.id : null, cliente_id: v ? v.cliente_id : dc!.cliente_id,
      categoria: fichas?.[0]?.categoria || categoriaDeTitulo((dc && dc.titulo) || (d && d.title) || (q.name || '')),
      titulo: q.name ? String(q.name).slice(0, 140) : (CATEGORIAS_TITULO[String(fichas?.[0]?.categoria || '')] || 'Presupuesto'),
      total_bruto: Number.isFinite(importe) ? importe : null, total_venta: Number.isFinite(importe) ? importe : null, total_dto_linea: 0, dto_global_pct: 0,
      tl_quotation_id: q.id, sync_estado: 'sincronizado', sync_at: ahora, motor_version: 'teamleader',
      estado: env || resp ? 'enviado' : 'aprobado', revisado_at: creada,
      enviado_cliente_at: env || (resp === 'aceptado' ? cuando : null),
      respuesta_cliente: resp || 'pendiente', respondido_at: resp ? cuando : null,
      created_at: creada,
    };
    const { data: nuevo, error } = await sb.from('presupuestos').insert(fila).select('id').single();
    if (error || !nuevo) { resumen.detalles.push('Importar ' + q.id.slice(0, 8) + ': ' + (error?.message || 'sin id')); continue; }
    resumen.importados++; presuPorOferta[q.id] = fila;
    let nLineas = 0;
    try { nLineas = await volcarOferta(sb, token, nuevo.id, q.id, ivaPorId); }
    catch (e) { resumen.detalles.push('Líneas de ' + q.id.slice(0, 8) + ': ' + (e as Error).message); }
    resumen.detalles.push('Importada oferta ' + (q.name || q.id.slice(0, 8)) + (Number.isFinite(importe) ? ' · ' + importe.toFixed(2) + ' €' : '') + ' · ' + nLineas + ' línea(s)');
  }
  return resumen;
}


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
const COLS_CATALOGAR = 'id, descripcion, detalle_tecnico, unidad, precio_tarifa, precio_venta, precio_coste, iva, origen_inputs';

// =============================================================================
// Líneas de la app → renglones de la oferta de Teamleader (crear y actualizar).
// Antes vivía dentro del manejador; sale aquí (2-11-2026) para que la
// actualización de una oferta ya existente se pueda reintentar desde el cron.
// =============================================================================
// deno-lint-ignore no-explicit-any
const ivaDe = (l: any) => Math.round(Number(l.iva == null ? 21 : l.iva) * 100) / 100;
// deno-lint-ignore no-explicit-any
function agruparLineas(lineas: any[]) {
  // deno-lint-ignore no-explicit-any
  const grupos: any[] = [];
  lineas.forEach((l) => {
    const t = limpio(l.seccion) || 'Presupuesto';
    let g = grupos.find((x) => x.titulo === t);
    if (!g) { g = { titulo: t, lineas: [] }; grupos.push(g); }
    g.lineas.push(l);
  });
  return grupos;
}
// Los renglones de un grupo tal como los quiere Teamleader.
// deno-lint-ignore no-explicit-any
const itemsDe = (g: any, ivas: Record<number, string>) => g.lineas.map((l: any) => {
  const cantidad = Number(l.cantidad) || 1;
  const venta = Number(l.precio_venta) || 0;
  // El precio unitario tiene que cuadrar con el total de la línea al
  // céntimo. Si al repartirlo entre las unidades no cuadra (3 uds de algo
  // acabado en un tercio), se manda como una sola unidad con su importe.
  const unitario = dosDec(venta / cantidad);
  const cuadra = Math.round(unitario * cantidad * 100) === Math.round(venta * 100);
  // El coste va a Teamleader como precio de compra (Enzo, 26-10-2026): así
  // la oferta enseña allí el margen. Por unidad, o total si va como una unidad.
  const costeUd = l.precio_coste == null || l.precio_coste === '' ? null : Number(l.precio_coste);
  const compra = costeUd == null || !Number.isFinite(costeUd) ? undefined
    : { amount: dosDec(cuadra ? costeUd : costeUd * cantidad), currency: 'EUR' };
  return {
    purchase_price: compra,
    quantity: cuadra ? cantidad : 1,
    description: limpio(l.descripcion).slice(0, 255),
    extended_description: limpio(l.detalle_tecnico) || undefined,
    // `tax: excluding` es obligatorio: el precio va sin IVA y Teamleader
    // lo suma con el tipo de tax_rate_id.
    unit_price: { amount: cuadra ? unitario : dosDec(venta), tax: 'excluding' },
    tax_rate_id: ivas[ivaDe(l)],
  };
});
// deno-lint-ignore no-explicit-any
const ivasPara = async (ivas: Record<number, string>, lineasIva: any[]) => {
  const faltan = [...new Set(lineasIva.map(ivaDe))].filter((x) => !ivas[x]);
  if (faltan.length) {
    const hay = Object.keys(ivas).map((x) => x + ' %').join(', ') || 'ninguno';
    throw new Error(`En Teamleader no hay un IVA del ${faltan.join(' % ni del ')} % en el departamento de la oportunidad (hay: ${hay}).`);
  }
};
const COLS_LINEAS_TL = 'orden, seccion, descripcion, detalle_tecnico, cantidad, unidad, precio_tarifa, dto_linea_pct, precio_venta, precio_coste, iva, producto_ref';

/** La base imponible (el total sin IVA) que tiene la oferta en Teamleader, y su fecha. null si no se pudo leer.
 *  Se mira la base de cada tipo de IVA (`taxes[].taxable`), que es la suma de las líneas con el descuento quitado
 *  a cada una. El `tax_exclusive` de una oferta con descuento al pie no vale para comparar: Teamleader lo saca
 *  restando el IVA al total con IVA, y ese lo redondea por su cuenta, así que a veces baila un céntimo respecto
 *  a su propia base (visto el 10-12-2026: base 12.277,09 y «sin IVA» 12.277,08; les pasa igual a las ofertas
 *  hechas allí a mano). */
async function totalDeOfertaEnTl(token: string, quotationId: string): Promise<{ total: number | null; updated: string | null }> {
  try {
    const info = await crm(token, 'quotations.info', { id: quotationId });
    // deno-lint-ignore no-explicit-any
    const bases = ((info?.data?.total?.taxes || []) as any[]).map((x) => Number(x?.taxable?.amount));
    const t = bases.length && bases.every((x) => Number.isFinite(x)) ? Math.round(bases.reduce((a, x) => a + x, 0) * 100) / 100 : Number(info?.data?.total?.tax_exclusive?.amount);
    return { total: Number.isFinite(t) ? t : null, updated: info?.data?.updated_at ? new Date(info.data.updated_at).toISOString() : null };
  } catch (_) { return { total: null, updated: null }; }
}
const esRechazoDeDescuento = (e: unknown) => (e as { status?: number }).status === 400 || /discount/i.test((e as Error).message || '');

/** La oferta ya existe en Teamleader y se ha editado en la app: se vuelcan allí las
 *  líneas tal como están aquí, y el importe de la oportunidad. Si falla, el
 *  presupuesto queda en sync_estado 'error' con «Actualizar: …» y el cron lo reintenta. */
// deno-lint-ignore no-explicit-any
async function actualizarOfertaEnTl(sb: any, id: string) {
  const { data: p } = await sb.from('presupuestos').select('id, total_venta, dto_global_pct, tl_quotation_id').eq('id', id).maybeSingle();
  if (!p) throw new Error('Ese presupuesto no existe.');
  const yaOferta = limpio(p.tl_quotation_id);
  if (!yaOferta) throw new Error('Ese presupuesto no está en Teamleader.');
  const { data: lineas } = await sb.from('presupuesto_lineas').select(COLS_LINEAS_TL).eq('presupuesto_id', id).order('orden');
  if (!lineas || !lineas.length) throw new Error('Ese presupuesto no tiene líneas.');
  try {
    const token = await tokenValido(sb);
    const info = await crm(token, 'quotations.info', { id: yaOferta });
    const dealIdQ = limpio(info?.data?.deal?.id);
    let departamentoId = '';
    if (dealIdQ) { try { const d = await crm(token, 'deals.info', { id: dealIdQ }); departamentoId = limpio(d?.data?.department?.id); } catch (_) { /* sin departamento: todos los IVA */ } }
    const ivas = await ivasDelDepartamento(token, departamentoId);
    await ivasPara(ivas, lineas);
    // Con el descuento al pie a la vista (10-12-2026). Si Teamleader lo rechaza, o su total no sale
    // igual que el de la app, se manda como antes: las líneas con el descuento dentro.
    // deno-lint-ignore no-explicit-any
    const mandar = (o: any) => crm(token, 'quotations.update', {
      id: yaOferta, currency: { code: 'EUR', exchange_rate: 1 },
      grouped_lines: agruparLineas(o.lineas).map((g) => ({ section: { title: g.titulo }, line_items: itemsDe(g, ivas) })),
      discounts: o.discounts,
    });
    const plan = ofertaParaTl(p, lineas);
    let descuento = plan.discounts.length ? 'aparte' : (Number(p.dto_global_pct) > 0 ? 'dentro' : 'no');
    try { await mandar(plan); }
    catch (e) {
      if (!plan.reserva || !esRechazoDeDescuento(e)) throw e;
      await mandar(plan.reserva); descuento = 'dentro: ' + (e as Error).message;
    }
    if (plan.reserva && descuento === 'aparte') {
      const visto = await totalDeOfertaEnTl(token, yaOferta);
      if (visto.total != null && Math.abs(visto.total - (Number(p.total_venta) || 0)) > 0.005) {
        await mandar(plan.reserva); descuento = 'dentro: el total de Teamleader salía ' + visto.total;
      }
    }
    if (dealIdQ) { try { await crm(token, 'deals.update', { id: dealIdQ, estimated_value: { amount: dosDec(Number(p.total_venta) || 0), currency: 'EUR' } }); } catch (_) { /* el importe es lo de menos */ } }
    // La fecha de la oferta tras nuestro cambio, para que la sincronización no lo traiga de vuelta.
    let tlUpdated: string | null = null;
    try { const info2 = await crm(token, 'quotations.info', { id: yaOferta }); tlUpdated = info2?.data?.updated_at ? new Date(info2.data.updated_at).toISOString() : null; } catch (_) { /* da igual */ }
    await sb.from('presupuestos').update({ sync_estado: 'sincronizado', sync_error: null, sync_at: new Date().toISOString(), tl_updated_at: tlUpdated }).eq('id', id);
    let numero = '';
    try { numero = await apuntarNumero(sb, token, id, yaOferta, { nombre: info?.data?.name, dealId: dealIdQ }); } catch (_) { /* el cron lo vuelve a intentar */ }
    return { ok: true, actualizado: true, tl_quotation_id: yaOferta, numero: numero || null, lineas: lineas.length, total: p.total_venta, descuento };
  } catch (e) {
    await sb.from('presupuestos').update({ sync_estado: 'error', sync_error: 'Actualizar: ' + (e as Error).message, sync_at: new Date().toISOString() }).eq('id', id);
    throw e;
  }
}

/** Las actualizaciones que se quedaron en error se reintentan desde el cron (hasta
 *  cinco por pasada, y solo las de hace más de dos minutos, por no pisar una que
 *  esté en marcha desde la app). */
// deno-lint-ignore no-explicit-any
async function reintentarActualizaciones(sb: any) {
  const hace2min = new Date(Date.now() - 120_000).toISOString();
  const { data: ps } = await sb.from('presupuestos').select('id, titulo, sync_at')
    .eq('sync_estado', 'error').like('sync_error', 'Actualizar:%').not('tl_quotation_id', 'is', null)
    .or('sync_at.is.null,sync_at.lt.' + hace2min).order('sync_at', { ascending: true }).limit(5);
  const r = { reintentadas: 0, bien: [] as string[], mal: [] as string[] };
  // deno-lint-ignore no-explicit-any
  for (const p of ((ps || []) as any[])) {
    r.reintentadas++;
    try { await actualizarOfertaEnTl(sb, p.id); r.bien.push(limpio(p.titulo).slice(0, 60) || p.id); }
    catch (e) { r.mal.push((limpio(p.titulo).slice(0, 60) || p.id) + ': ' + (e as Error).message); }
  }
  return r;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  // --- el cron (sql/etapa78): solo sincroniza, con su clave ----------------------
  const CLAVE = Deno.env.get('AVISOS_CLAVE') || '';
  if (CLAVE.length >= 24 && mismaClave(req.headers.get('x-clave') || '', CLAVE)) {
    const sbCron = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    // deno-lint-ignore no-explicit-any
    let bc: any = {};
    try { bc = await req.clone().json(); } catch { /* sin cuerpo: sincronizar */ }
    if (bc && bc.accion === 'aceptar' && esUuid(bc.presupuesto_id)) {
      try { return json(await aceptarEnTeamleader(sbCron, String(bc.presupuesto_id))); }
      catch (e) { return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
    }
    if (bc && bc.accion === 'reintentar_actualizaciones') return json(Object.assign({ ok: true, cron: true }, await reintentarActualizaciones(sbCron)));
    // El número de los presupuestos que no lo tienen: todos de una vez (23-11-2026).
    if (bc && bc.accion === 'numeros') {
      try { return json(Object.assign({ ok: true, cron: true }, await rellenarNumeros(sbCron, { todos: true }))); }
      catch (e) { return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
    }
    try {
      const r = await sincronizar(sbCron);
      // Las ediciones de la app que no llegaron a Teamleader se reintentan en cada pasada (2-11-2026).
      let reintentos = null;
      try { reintentos = await reintentarActualizaciones(sbCron); } catch (e) { reintentos = { error: (e as Error).message }; }
      // Y el número de los que aún no lo tienen (los hechos en el CRM, o subidos antes del 23-11-2026).
      let numeros = null;
      try { numeros = await rellenarNumeros(sbCron); } catch (e) { numeros = { error: (e as Error).message }; }
      return json(Object.assign({ ok: true, cron: true, reintentos, numeros }, r));
    }
    catch (e) { return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
  }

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
    return json({ error: 'Mandar presupuestos al CRM es de presupuestos, colaboradores y Administración.' }, 403);
  }

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: 'Petición mal formada.' }, 400); }

  // --- desde la app: el número de un presupuesto, antes de mandarlo al cliente ------
  // Si no lo tiene y está en Teamleader, se pregunta allí y se guarda (23-11-2026).
  if (b.accion === 'numero') {
    const pid = esUuid(b.presupuesto_id) ? String(b.presupuesto_id) : '';
    if (!pid) return json({ error: 'Falta el presupuesto.' }, 400);
    const { data: p } = await sb.from('presupuestos').select('id, cliente_id, visita_id, tl_quotation_id, tl_numero').eq('id', pid).maybeSingle();
    if (!p) return json({ error: 'Ese presupuesto no existe.' }, 404);
    if (!(await clienteDeColaborador(sb, yo, p.cliente_id, p.visita_id))) return json({ error: SOLO_SUS_CLIENTES }, 403);
    if (limpio(p.tl_numero)) return json({ ok: true, numero: limpio(p.tl_numero) });
    if (!limpio(p.tl_quotation_id)) return json({ ok: true, numero: null, en_teamleader: false });
    try {
      const token = await tokenValido(sb);
      return json({ ok: true, numero: (await apuntarNumero(sb, token, pid, limpio(p.tl_quotation_id))) || null, en_teamleader: true });
    } catch (e) { return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
  }

  // --- desde la app: el cliente aceptó → aceptar la oferta en Teamleader ------------
  if (b.accion === 'aceptar') {
    const pid = esUuid(b.presupuesto_id) ? String(b.presupuesto_id) : '';
    if (!pid) return json({ error: 'Falta el presupuesto.' }, 400);
    try { return json(await aceptarEnTeamleader(sb, pid)); }
    catch (e) { return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
  }

  // --- desde la app: borrar el presupuesto y su oferta en Teamleader (9-11-2026) -----
  // Antes se borraba solo en la app y la sincronización lo volvía a traer del CRM.
  // Orden: 1) se borra en la app con la sesión del usuario (manda la RLS: si no
  // puede, no se toca nada); 2) se apunta la oferta en ofertas_borradas para que
  // no vuelva; 3) quotations.delete en Teamleader. Si el CRM falla, el presupuesto
  // ya no está en la app ni volverá, y se avisa para quitarla a mano.
  if (b.accion === 'borrar') {
    const pid = esUuid(b.presupuesto_id) ? String(b.presupuesto_id) : '';
    if (!pid) return json({ error: 'Falta el presupuesto.' }, 400);
    const { data: p } = await sb.from('presupuestos').select('id, titulo, tl_quotation_id').eq('id', pid).maybeSingle();
    if (!p) return json({ error: 'Ese presupuesto ya no existe.' }, 404);
    const { data: borrado, error: eb } = await comoUsuario.from('presupuestos').delete().eq('id', pid).select('id');
    if (eb) return json({ error: 'No se pudo borrar: ' + eb.message }, 502);
    if (!borrado || !borrado.length) return json({ error: 'No se ha borrado: no tienes permiso sobre este presupuesto.' }, 403);
    const qid = limpio(p.tl_quotation_id);
    if (!esUuid(qid)) return json({ ok: true, en_teamleader: false });
    const fila = { tl_quotation_id: qid, presupuesto_id: pid, titulo: limpio(p.titulo).slice(0, 140) || null, borrado_por: yo.id, borrado_en_tl: false, error_tl: null as string | null };
    await sb.from('ofertas_borradas').upsert(fila, { onConflict: 'tl_quotation_id' });
    try {
      const token = await tokenValido(sb);
      await crm(token, 'quotations.delete', { id: qid });
      await sb.from('ofertas_borradas').update({ borrado_en_tl: true }).eq('tl_quotation_id', qid);
      return json({ ok: true, en_teamleader: true });
    } catch (e) {
      const msg = (e as Error).message;
      await sb.from('ofertas_borradas').update({ error_tl: msg.slice(0, 300) }).eq('tl_quotation_id', qid);
      return json({ ok: true, en_teamleader: false, aviso: 'Borrado en la app y no volverá a importarse, pero la oferta sigue en Teamleader (' + msg + '): quítala desde allí.' });
    }
  }

  // --- desde la app: cambiar la categoría del presupuesto (30-10-2026) --------------
  // Se cambia en la base de datos y, si ya está en Teamleader, la oportunidad se
  // mueve a la primera fase del embudo de esa categoría. La oferta no cambia.
  if (b.accion === 'categoria') {
    const pid = esUuid(b.presupuesto_id) ? String(b.presupuesto_id) : '';
    const cat = String(b.categoria || '');
    if (!pid) return json({ error: 'Falta el presupuesto.' }, 400);
    if (!CATEGORIAS_TITULO[cat]) return json({ error: 'Categoría desconocida.' }, 400);
    const { data: p } = await sb.from('presupuestos').select('id, categoria, cliente_id, visita_id, tl_quotation_id').eq('id', pid).maybeSingle();
    if (!p) return json({ error: 'Ese presupuesto no existe.' }, 404);
    if (!(await clienteDeColaborador(sb, yo, p.cliente_id, p.visita_id))) return json({ error: SOLO_SUS_CLIENTES }, 403);
    // «Otro» puede llevar su tipo escrito (etapa 110); al pasar a otra categoría se borra.
    const catTexto = cat === 'otro' ? (limpio(b.categoria_texto).slice(0, 80) || null) : null;
    const { error } = await sb.from('presupuestos').update({ categoria: cat, categoria_texto: catTexto, updated_at: new Date().toISOString() }).eq('id', pid);
    if (error) return json({ error: 'No se pudo cambiar: ' + error.message }, 500);
    const r: Record<string, unknown> = { ok: true, categoria: cat, antes: p.categoria, movida: false };
    try {
      let dealId = '';
      if (p.visita_id) { const { data: v } = await sb.from('visitas').select('tl_deal_id').eq('id', p.visita_id).maybeSingle(); dealId = limpio(v?.tl_deal_id); }
      if (!dealId && p.tl_quotation_id) {
        const token = await tokenValido(sb);
        const info = await crm(token, 'quotations.info', { id: p.tl_quotation_id });
        dealId = limpio(info?.data?.deal?.id);
      }
      if (dealId) {
        const token = await tokenValido(sb);
        const fase = await faseDeEmbudo(token, [cat]);
        if (fase?.fase) { await crm(token, 'deals.move', { id: dealId, phase_id: fase.fase }); r.movida = true; r.embudo = fase.embudo; }
        else r.aviso = fase?.embudo ? 'Se sabe el embudo «' + fase.embudo + '» pero no su primera fase: muévela a mano en Teamleader.' : 'No hay un embudo en Teamleader para esa categoría: la oportunidad se queda donde está.';
      }
    } catch (e) { r.aviso = 'La categoría está cambiada, pero la oportunidad no se pudo mover en Teamleader: ' + (e as Error).message; }
    return json(r);
  }

  // --- diagnóstico (Administración): qué ve la pasada general de un cliente ---------
  if (b.accion === 'diagnostico') {
    if (!['presupuestos', 'admin'].includes(String(yo.rol))) return json({ error: 'Solo presupuestos y Administración.' }, 403);
    const cid = esUuid(b.cliente_id) ? String(b.cliente_id) : '';
    try {
      const token = await tokenValido(sb);
      const { data: c } = await sb.from('clientes_cache').select('id, nombre, tl_id, tl_tipo').eq('id', cid).maybeSingle();
      if (!c?.tl_id) return json({ error: 'Cliente sin Teamleader.' }, 400);
      const desdeDeals = new Date(Date.now() - 60 * 86400_000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
      const recientes: Record<string, string> = {}; let nRec = 0; let paginas = 0;
      for (let pag = 1; pag <= 5; pag++) {
        const r = await crm(token, 'deals.list', { filter: { updated_since: desdeDeals }, page: { size: 100, number: pag } });
        // deno-lint-ignore no-explicit-any
        const lista = (r?.data || []) as any[]; paginas++; nRec += lista.length;
        lista.forEach((d) => { recientes[d.id] = String(d?.lead?.customer?.id || '') + '/' + String(d?.lead?.customer?.type || '') + ' upd ' + d.updated_at; });
        if (lista.length < 100) break;
      }
      const r = await crm(token, 'deals.list', { filter: { customer: { type: c.tl_tipo === 'company' ? 'company' : 'contact', id: String(c.tl_id) } }, page: { size: 100, number: 1 } });
      // deno-lint-ignore no-explicit-any
      const porCliente = [] as any[];
      // deno-lint-ignore no-explicit-any
      for (const d of ((r?.data || []) as any[])) {
        // deno-lint-ignore no-explicit-any
        let info: any = null;
        try { info = (await crm(token, 'deals.info', { id: d.id }))?.data; } catch (e) { info = { error: (e as Error).message }; }
        const qs = [] as unknown[];
        const qids = (info?.quotations || []).map((q: { id: string }) => q.id);
        if (qids.length) { try { const rq = await crm(token, 'quotations.list', { filter: { ids: qids }, page: { size: 50 } }); (rq?.data || []).forEach((q: { id: string; created_at: string; updated_at: string; status: string; name?: string }) => qs.push({ id: q.id, name: q.name, created_at: q.created_at, updated_at: q.updated_at, status: q.status })); } catch (e) { qs.push({ error: (e as Error).message }); } }
        porCliente.push({ id: d.id, title: d.title, created_at: d.created_at, updated_at: d.updated_at, lista_updated_at: info?.updated_at, customer: d?.lead?.customer, en_recientes: recientes[d.id] || null, ofertas: qs });
      }
      return json({ ok: true, cliente: c, desde: desdeDeals, recientes_total: nRec, recientes_paginas: paginas, porCliente });
    } catch (e) { return json({ error: (e as Error).message }, 502); }
  }

  // --- desde la app: «Actualizar desde Teamleader» ---------------------------------
  if (b.accion === 'sincronizar') {
    if (!['presupuestos', 'admin'].includes(String(yo.rol))) return json({ error: 'Sincronizar con el CRM es de presupuestos y Administración.' }, 403);
    const clienteId = esUuid(b.cliente_id) ? String(b.cliente_id) : undefined;
    try { return json(Object.assign({ ok: true }, await sincronizar(sb, { cliente_id: clienteId }))); }
    catch (e) { return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
  }

  const id = limpio(b.presupuesto_id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Falta el presupuesto.' }, 400);
  const soloVer = b.solo_ver === true;
  // El PDF de la app, en base64. Se sube a los archivos de la oportunidad:
  // así queda allí aunque la oferta de Teamleader no se pueda crear.
  const pdfB64 = typeof b.pdf_base64 === 'string' ? b.pdf_base64.replace(/^data:[^,]*,/, '') : '';
  const pdfNombre = (limpio(b.pdf_nombre) || 'presupuesto.pdf').replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  if (pdfB64.length > 14_000_000) return json({ error: 'El PDF es demasiado grande para subirlo.' }, 413);

  // --- el presupuesto ---------------------------------------------------------
  const { data: p } = await sb.from('presupuestos')
    .select('id, categoria, categoria_texto, titulo, cliente_id, visita_id, total_venta, dto_global_pct, tl_quotation_id, validez_dias')
    .eq('id', id).maybeSingle();
  if (!p) return json({ error: 'Ese presupuesto no existe.' }, 404);
  if (!(await clienteDeColaborador(sb, yo, p.cliente_id, p.visita_id))) return json({ error: SOLO_SUS_CLIENTES }, 403);
  const yaOferta = limpio(p.tl_quotation_id);
  if (yaOferta && !pdfB64 && b.actualizar !== true) {
    return json({ error: 'Ese presupuesto ya está en Teamleader.', tl_quotation_id: yaOferta }, 409);
  }

  const { data: lineas } = await sb.from('presupuesto_lineas')
    .select(COLS_LINEAS_TL)
    .eq('presupuesto_id', id).order('orden');
  if (!lineas || !lineas.length) return json({ error: 'Ese presupuesto no tiene líneas.' }, 400);

  // La oportunidad de su visita. Si la visita existe pero aún no está en el
  // CRM, se para: crear aquí otra oportunidad dejaría dos cuando se suba.
  let dealId = '';
  if (p.visita_id) {
    const { data: v } = await sb.from('visitas').select('tl_deal_id').eq('id', p.visita_id).maybeSingle();
    dealId = limpio(v?.tl_deal_id);
    // Sin oportunidad en la visita: se le crea una más abajo, con el cliente
    // de la visita. Antes se paraba y pedía subir la visita primero.
  }

  // El cliente solo hace falta si hay que crear la oportunidad (suelto, o
  // visita cuya oportunidad se borró en Teamleader). Se resuelve más abajo.
  // deno-lint-ignore no-explicit-any
  let cli: any = null;
  if (p.cliente_id) {
    const { data } = await sb.from('clientes_cache').select('nombre, tl_id, tl_tipo').eq('id', p.cliente_id).maybeSingle();
    cli = data;
  }

  // --- las líneas, agrupadas por sección ---------------------------------------
  const grupos = agruparLineas(lineas);

  const iva = ivaDe(lineas[0]);

  // --- la oferta ya existe y se ha editado en la app: se actualiza allí (27-10-2026) ---
  if (yaOferta && b.actualizar === true) {
    if (soloVer) return json({ ok: true, actualizar: true, lineas: lineas.length, total: p.total_venta });
    try { return json(await actualizarOfertaEnTl(sb, id)); }
    catch (e) { return json({ error: 'No se pudo actualizar la oferta en Teamleader: ' + (e as Error).message, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502); }
  }

  if (soloVer) {
    return json({ ok: true, cliente: cli?.nombre || null, deal_id: dealId || null, iva,
      lineas: lineas.length, secciones: grupos.map((g) => g.titulo), total: p.total_venta });
  }

  await sb.from('presupuestos').update({ sync_estado: 'enviando', sync_error: null }).eq('id', id);

  let token = '';
  try { token = await tokenValido(sb); } catch (e) {
    const msg = (e as Error).message;
    await sb.from('presupuestos').update({ sync_estado: 'error', sync_error: msg }).eq('id', id);
    return json({ error: msg, sin_permiso: e instanceof SinPermiso }, e instanceof SinPermiso ? 409 : 502);
  }

  const fallos: string[] = [];
  let dealCreado = false;
  let embudo: string | null = null;
  let quotationId = yaOferta;
  // deno-lint-ignore no-explicit-any
  let deal: any = null;

  try {
    // Ya tenía oferta y solo se sube el PDF: su oportunidad es la de la oferta.
    if (!dealId && yaOferta) {
      const q = await crm(token, 'quotations.info', { id: yaOferta });
      dealId = limpio(q?.data?.deal?.id);
      if (!dealId) throw new Error('No se encuentra la oportunidad de la oferta que ya estaba en Teamleader.');
    }

    // ¿Sigue existiendo la oportunidad de la visita? Si alguien la borró en
    // Teamleader, antes esto fallaba y el presupuesto se quedaba sin subir.
    // Ahora se crea otra y se apunta en la visita, para que las siguientes
    // ofertas vayan a la misma.
    let dealBorrada = false;
    if (dealId) {
      try { deal = await crm(token, 'deals.info', { id: dealId }); }
      catch (e) {
        // deno-lint-ignore no-explicit-any
        if ((e as any).status !== 404) throw e;
        dealBorrada = true; dealId = '';
      }
    }

    // Presupuesto suelto (o visita cuya oportunidad ya no existe): se crea una.
    if (!dealId) {
      if (!cli?.tl_id && p.cliente_id) {
        const { data } = await sb.from('clientes_cache').select('nombre, tl_id, tl_tipo').eq('id', p.cliente_id).maybeSingle();
        cli = data;
      }
      if (!cli?.tl_id && p.visita_id) {
        // El cliente de la visita, que es quien de verdad la tiene.
        const { data: v } = await sb.from('visitas').select('cliente_id').eq('id', p.visita_id).maybeSingle();
        if (v?.cliente_id) {
          const { data } = await sb.from('clientes_cache').select('nombre, tl_id, tl_tipo').eq('id', v.cliente_id).maybeSingle();
          cli = data;
        }
      }
      // Sin cliente asignado no hay de quién colgar la oportunidad (19-11-2026):
      // antes salía el aviso de «súbelo primero», que mandaba a buscar un cliente que no existía.
      if (!cli && !p.cliente_id && !dealBorrada) {
        throw new Error('Este presupuesto no tiene cliente: asígnale uno desde su ficha y vuelve a subirlo.');
      }
      if (!cli?.tl_id) {
        throw new Error(dealBorrada
          ? 'La oportunidad de esta visita ya no existe en Teamleader y el cliente tampoco está allí: súbelo primero desde su ficha.'
          : 'El cliente de este presupuesto todavía no está en Teamleader. Ábrelo en la agenda y súbelo primero.');
      }
      const f = await faseDeEmbudo(token, [limpio(p.categoria)]);
      embudo = f ? f.embudo : null;
      const fase = f ? f.fase : null;
      const r = await crm(token, 'deals.create', {
        lead: { customer: { type: cli.tl_tipo === 'company' ? 'company' : 'contact', id: cli.tl_id } },
        title: (limpio(p.titulo) || (cli.nombre ? 'Presupuesto · ' + cli.nombre : 'Presupuesto')).slice(0, 255),
        ...(fase ? { phase_id: fase } : {}),
      });
      dealId = r?.data?.id || '';
      if (!dealId) throw new Error('El CRM no devolvió el id de la oportunidad.');
      dealCreado = true;
      // La visita apunta ahora a la oportunidad nueva.
      if (p.visita_id) await sb.from('visitas').update({ tl_deal_id: dealId }).eq('id', p.visita_id);
      deal = await crm(token, 'deals.info', { id: dealId });
    }
  } catch (e) {
    const msg = (e as Error).message;
    await sb.from('presupuestos').update({ sync_estado: 'error', sync_error: msg }).eq('id', id);
    return json({ error: msg }, 502);
  }

  // --- 1 · la oferta de Teamleader, con sus líneas ------------------------------
  if (!quotationId) {
    try {
      // El IVA, del departamento de la oportunidad.
      const departamentoId = limpio(deal?.data?.department?.id);
      const ivas = await ivasDelDepartamento(token, departamentoId);
      await ivasPara(ivas, lineas);
      // deno-lint-ignore no-explicit-any
      const items = (g: any) => itemsDe(g, ivas);

      // El nombre de la oferta (Enzo, 18-10-2026): con dos ofertas en la misma
      // oportunidad hay que abrirlas para saber cuál es cuál. En fotovoltaica el
      // título del presupuesto ya lleva marca · kWp · batería; en las demás se
      // compone con la categoría y el equipo (la primera línea de «Equipos» o
      // la primera línea). Se quita el nombre del cliente de delante si está.
      const CATS: Record<string, string> = { solar: 'Fotovoltaica', aerotermia: 'Aerotermia', aire_acondicionado: 'Aire acondicionado', electricidad: 'Electricidad', otro: limpio(p.categoria_texto) || 'Otros' };
      let nombreOferta = limpio(p.titulo);
      if (cli?.nombre && nombreOferta.startsWith(cli.nombre + ' · ')) nombreOferta = nombreOferta.slice(cli.nombre.length + 3);
      if (!nombreOferta || /^(Fotovoltaica|Aerotermia|Aire acondicionado|Electricidad|Paneles solares)( · .*)?$/.test(nombreOferta) && !/kWp|kW/.test(nombreOferta)) {
        // deno-lint-ignore no-explicit-any
        const equipo = (lineas as any[]).find((l) => /equipo/i.test(String(l.seccion || ''))) || lineas[0];
        nombreOferta = (CATS[String(p.categoria)] || String(p.categoria)) + (equipo ? ' · ' + limpio(equipo.descripcion) : '');
      }
      nombreOferta = nombreOferta.slice(0, 120);
      // La API documentada no admite «name» al crear: se intenta, y si lo
      // rechaza se crea sin él. El nombre va también como texto de cabecera de
      // la oferta, que eso sí lo admite siempre.
      // El descuento al pie va a la vista (10-12-2026): las líneas por lo que valían antes y el
      // descuento aparte. Si Teamleader lo rechaza o su total no sale igual, con el descuento dentro.
      // deno-lint-ignore no-explicit-any
      const crear = async (o: any) => {
      const base = {
        deal_id: dealId,
        // exchange_rate es obligatorio aunque sea euro («exchange_rate must be present»).
        currency: { code: 'EUR', exchange_rate: 1 },
        text: '**' + nombreOferta + '**',
        grouped_lines: agruparLineas(o.lineas).map((g) => ({ section: { title: g.titulo }, line_items: items(g) })),
        ...(o.discounts.length ? { discounts: o.discounts } : {}),
      };
      // Caducidad de la oferta en Teamleader (etapa88, 26-10-2026): la validez del
      // presupuesto (15 días). Solo si la cuenta tiene esa opción; si la API la
      // rechaza, se crea sin ella.
      const validez = Number((p as { validez_dias?: number }).validez_dias) || 15;
      const caduca = new Date(Date.now() + validez * 86400_000).toISOString().slice(0, 10);
      const conCaducidad = { ...base, expiry: { expires_after: caduca, action_after_expiry: 'none' } };
      // deno-lint-ignore no-explicit-any
      let r: any;
      const esRechazo = (e: unknown) => (e as { status?: number }).status === 400 || /name|unknown|invalid|expiry/i.test((e as Error).message);
      try { r = await crm(token, 'quotations.create', { ...conCaducidad, name: nombreOferta }); }
      catch (e1) {
        if (!esRechazo(e1)) throw e1;
        try { r = await crm(token, 'quotations.create', conCaducidad); }
        catch (e2) {
          if (!esRechazo(e2)) throw e2;
          try { r = await crm(token, 'quotations.create', { ...base, name: nombreOferta }); }
          catch (e3) { if (!esRechazo(e3)) throw e3; r = await crm(token, 'quotations.create', base); }
        }
      }
      return limpio(r?.data?.id);
      };
      const plan = ofertaParaTl(p, lineas);
      try { quotationId = await crear(plan); }
      catch (e) {
        if (!plan.reserva || !esRechazoDeDescuento(e)) throw e;
        quotationId = await crear(plan.reserva);
      }
      if (!quotationId) throw new Error('El CRM no devolvió el id de la oferta.');
      if (plan.reserva && plan.discounts.length) {
        const visto = await totalDeOfertaEnTl(token, quotationId);
        if (visto.total != null && Math.abs(visto.total - (Number(p.total_venta) || 0)) > 0.005) {
          try {
            await crm(token, 'quotations.update', {
              id: quotationId, currency: { code: 'EUR', exchange_rate: 1 },
              grouped_lines: agruparLineas(plan.reserva.lineas).map((g) => ({ section: { title: g.titulo }, line_items: items(g) })),
              discounts: [],
            });
          } catch (e) { fallos.push('Descuento: el total de Teamleader no sale igual (' + visto.total + ') y no se pudo corregir: ' + (e as Error).message); }
        }
      }
    } catch (e) {
      fallos.push('Oferta: ' + (e as Error).message);
    }
  }

  // --- 2 · el PDF de la app, a los archivos de la oportunidad -------------------
  let pdfSubido = false;
  if (pdfB64) {
    try {
      await subirArchivo(token, 'deal', dealId, pdfNombre, pdfB64);
      pdfSubido = true;
    } catch (e) {
      fallos.push('PDF: ' + (e as Error).message);
    }
  }

  // --- 3 · el importe en la oportunidad ----------------------------------------
  if (quotationId || pdfSubido) {
    try {
      await crm(token, 'deals.update', {
        id: dealId, estimated_value: { amount: dosDec(Number(p.total_venta) || 0), currency: 'EUR' },
      });
    } catch (e) { fallos.push('Importe: ' + (e as Error).message); }
  }

  const bien = !!(quotationId || pdfSubido);
  await sb.from('presupuestos').update({
    tl_quotation_id: quotationId || null,
    sync_estado: bien ? 'sincronizado' : 'error',
    sync_error: fallos.length ? fallos.join(' · ') : null,
    sync_at: new Date().toISOString(),
    // Subirlo a Teamleader NO es mandárselo al cliente: la oferta se crea
    // allí y se queda sin enviar (quotations.create, nunca quotations.send)
    // hasta que alguien la revise y la mande desde el CRM. Antes aquí se ponía
    // estado = 'enviado' y la app lo enseñaba como «Enviado al cliente» sin
    // serlo (corregido el 13-10-2026; sql/etapa75 arregla los ya guardados).
  }).eq('id', id);

  if (!bien) return json({ error: fallos.join(' · ') || 'No se pudo subir nada.' }, 502);

  // Su número, para el PDF y el correo que recibe el cliente (23-11-2026).
  let numero = '';
  if (quotationId) { try { numero = await apuntarNumero(sb, token, id, quotationId); } catch (_) { /* el cron lo vuelve a intentar */ } }

  // Dónde ha quedado, para que se pueda abrir desde la app y comprobarlo.
  return json({
    ok: true, tl_quotation_id: quotationId || null, numero: numero || null, pdf_subido: pdfSubido,
    deal_id: dealId, deal_creado: dealCreado,
    deal_url: limpio(deal?.data?.web_url) || null,
    deal_titulo: limpio(deal?.data?.title) || null,
    embudo: limpio(deal?.data?.current_phase?.deal_pipeline?.name || deal?.data?.deal_pipeline?.name) || embudo,
    aviso: fallos.length ? fallos.join(' · ') : null,
    lineas: lineas.length, total: p.total_venta,
  });
});
