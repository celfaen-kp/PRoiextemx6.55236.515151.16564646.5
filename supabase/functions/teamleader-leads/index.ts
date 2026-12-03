// =============================================================================
// Sysefen · Edge Function `teamleader-leads`
//
// Se trae del CRM los clientes que han entrado por la web. La web de Sysefen
// genera un presupuesto orientativo y manda el cliente a Teamleader; como esa
// web la lleva otro, aquí no se espera a que avise: se mira el CRM cada cuarto
// de hora (sql/etapa32) y se copian a la app los que falten.
//
// QUÉ SE TRAE: contactos y empresas añadidos DESPUÉS de la última pasada que no
// lleven la etiqueta `sysefen-app` (ésa se la pone la propia app a lo que crea
// ella). O sea: lo que ha entrado por la web, o lo que alguien haya escrito a
// mano en Teamleader. En los dos casos hace falta lo mismo: llamar y citar.
//
// LOS APUNTA EN LA HOJA DE CLIENTES: al acabar llama a `cliente-drive` con
// { pendientes: true }, que escribe en "Clientes Sysefen" a todo el que aún no
// esté. Para eso `cliente-drive` tiene que ir con "Verify JWT" desactivado.
//
// NO PISA NADA: si ese cliente ya está en la app (mismo tl_id), se deja como
// está. Y la primera pasada solo mira los últimos 7 días, para no arrastrar
// todo el histórico del CRM de golpe.
//
// Y AL REVÉS (Enzo, 1-12-2026: «hagamos las cosas desde la app antes de
// Teamleader»): lo que entra directo a la app por `crear-lead` (la web, los
// agentes) nace sin ficha en el CRM. Cada pasada:
//   1. Si un contacto nuevo del CRM es una ficha de la app que aún no estaba
//      allí (mismo teléfono o mismo correo, la regla de `crear_lead`), no se
//      crea otra ficha: se enlaza la que hay. Así, si un mismo cliente llega
//      por los dos lados, no sale dos veces.
//   2. Los que entraron por `crear-lead` y siguen sin estar en el CRM se crean
//      allí (con la etiqueta `sysefen-app`), unos pocos por pasada. Si falla,
//      el motivo queda en la ficha (tl_error) y se reintenta durante tres días;
//      después, con el botón «Crearlo en el CRM» de la ficha.
//   3. Si la entrada pedía una OPORTUNIDAD (lo que hacía la web por su cuenta en
//      Teamleader; Ramón, 3-12-2026), se abre para ese cliente: en la primera
//      fase del embudo que toca, con su fuente, su valor, su probabilidad y su
//      comercial. Una por entrada, también cuando el cliente ya existía. Queda
//      apuntada en la entrada (lead_entradas.tl_deal_id, sql/etapa141) y en el
//      seguimiento del cliente. Si falla, se reintenta los mismos tres días.
//
// SECRETOS (Supabase → Edge Functions → Secrets):
//   TEAMLEADER_CLIENT_ID, TEAMLEADER_CLIENT_SECRET
//   AVISOS_CLAVE   la misma que la tarea de los avisos de citas
//
// DESPLIEGUE: "Verify JWT" DESACTIVADO. La protege la cabecera `x-clave`; y
// desde la app se entra con la sesión, que se comprueba aquí dentro.
//
// USO (POST con JSON):
//   {}                          trae lo nuevo desde la última pasada
//   { "solo_ver": true }        dice qué traería, enlazaría y subiría, sin guardar nada
//   { "dias": 30 }              mira 30 días atrás en vez de desde la última vez
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const TOKEN = 'https://focus.teamleader.eu/oauth2/access_token';
const API = 'https://api.focus.teamleader.eu/';
const ETIQUETA_APP = 'sysefen-app';
const DIAS_PRIMERA_VEZ = 7;
const MAX_PAGINAS = 10;

// CORS: la llama también la app desde el navegador («Mirar ahora» los clientes
// de la web), no solo la tarea programada. Sin esto el navegador cortaba la
// llamada en el preflight.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-clave',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const limpio = (s: unknown) => String(s ?? '').trim();

// --- PURO: inicio (pruebas/leads-teamleader.js carga este trozo tal cual) -----
// Cuántos se crean en el CRM por pasada, y durante cuántos días se reintenta.
const MAX_ALTAS = 5;
const MAX_OPORTUNIDADES = 5;
const DIAS_REINTENTO = 3;
const ORIGENES = { meta: 'Meta', vaillant: 'Vaillant', saunier: 'Saunier Duval', web: 'la web' };
// Cómo se llaman en Teamleader el embudo y la fuente de cada cosa. Se buscan
// por el NOMBRE (como en `teamleader-visita`), no por ids que cambian si alguien
// los rehace. Mirado el 3-12-2026: embudos OTROS, FOTOVOLTAICA y AEROTERMIA;
// fuentes form, Meta, PROPIA, RECOMENDADO, Saunier Duval, Vaillant y web.
const EMBUDOS_CRM = { fotovoltaica: /fotovolt|solar|placas|paneles/i, aerotermia: /aerot/i, otros: /otros|varios|general/i };
const FUENTES_CRM = { meta: 'Meta', vaillant: 'Vaillant', saunier: 'Saunier Duval', web: 'web' };
const IDIOMAS_CRM = ['es', 'ca', 'en', 'de'];

// La misma regla que `crear_lead` (sql/etapa114): del teléfono, las nueve
// últimas cifras; del correo, en minúsculas.
const telClave = (t) => String(t == null ? '' : t).replace(/\D/g, '').slice(-9);
const correoClave = (c) => String(c == null ? '' : c).trim().toLowerCase();

// ¿Cuál de las fichas de la app que aún no están en el CRM es este contacto?
// Por teléfono o por correo (cualquiera de los que tenga el contacto). Si hay
// varias, la que coincide en las dos cosas; si empatan, la primera.
function fichaSinAlta(fichas, telefonos, correos) {
  const tels = (telefonos || []).map(telClave).filter((t) => t.length === 9);
  const mails = (correos || []).map(correoClave).filter(Boolean);
  let mejor = null, puntos = 0;
  for (const f of fichas || []) {
    const t = telClave(f.telefono), m = correoClave(f.email);
    const p = (t.length === 9 && tels.indexOf(t) >= 0 ? 1 : 0) + (m && mails.indexOf(m) >= 0 ? 1 : 0);
    if (p > puntos) { mejor = f; puntos = p; }
  }
  return mejor;
}

// Lo que se le manda a Teamleader para crear al cliente que entró por
// `crear-lead`. Igual que `teamleader-cliente`: particular -> contacto; empresa
// o comunidad -> empresa. En las observaciones va por dónde entró y qué pidió.
// `crm` es lo que mandó la entrada para el CRM (idioma y etiquetas), si mandó.
function altaCRM(cli, crm) {
  const uno = (s) => String(s == null ? '' : s).trim();
  const idioma = crm && IDIOMAS_CRM.indexOf(uno(crm.idioma)) >= 0 ? uno(crm.idioma) : 'es';
  const etiquetas = ['sysefen-app'];
  ((crm && Array.isArray(crm.etiquetas)) ? crm.etiquetas : []).forEach((e) => {
    const x = uno(e).slice(0, 40);
    if (x && etiquetas.indexOf(x) < 0 && etiquetas.length < 13) etiquetas.push(x);
  });
  const esEmpresa = cli.tipo === 'empresa' || cli.tipo === 'comunidad';
  const nombre = uno(cli.nombre).replace(/\s+/g, ' ');
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(uno(cli.email)) ? uno(cli.email).toLowerCase() : '';
  const tel = uno(cli.telefono), direccion = uno(cli.direccion), poblacion = uno(cli.poblacion);
  const origen = ORIGENES[uno(cli.origen)] || '';
  const comun = {
    emails: email ? [{ type: 'primary', email: email }] : undefined,
    telephones: tel ? [{ type: esEmpresa ? 'phone' : 'mobile', number: tel }] : undefined,
    addresses: direccion || poblacion
      ? [{ type: 'primary', address: { line_1: direccion || poblacion, postal_code: null, city: poblacion || null, country: 'ES' } }]
      : undefined,
    language: idioma,
    remarks: ['Alta desde la app de Sysefen' + (origen ? ': entró por ' + origen : '') + '.', uno(cli.motivo_web)]
      .filter(Boolean).join('\n').slice(0, 3000),
    tags: etiquetas,
  };
  if (esEmpresa) {
    return { esEmpresa: true, nombre: nombre, email: email, lista: 'companies.list', metodo: 'companies.add',
      cuerpo: Object.assign({ name: nombre, vat_number: uno(cli.nif) || undefined }, comun) };
  }
  // Teamleader pide apellido; el nombre de pila es opcional.
  const trozos = nombre.split(' ');
  return { esEmpresa: false, nombre: nombre, email: email, lista: 'contacts.list', metodo: 'contacts.add',
    cuerpo: Object.assign({
      first_name: trozos.length > 1 ? trozos[0] : undefined,
      last_name: trozos.length > 1 ? trozos.slice(1).join(' ') : nombre,
      national_identification_number: uno(cli.nif) || undefined,
    }, comun) };
}

// La oportunidad que pidió una entrada de `crear-lead`, lista para buscarle en
// Teamleader su fase, su fuente y su comercial. `datos` es la entrada tal como
// se guardó (lead_entradas.datos); null si no pedía oportunidad.
function oportunidadCRM(datos) {
  const uno = (s) => String(s == null ? '' : s).trim();
  const o = datos && datos.crm && datos.crm.oportunidad;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const nombre = uno(datos.nombre), poblacion = uno(datos.poblacion);
  const origen = ORIGENES[uno(datos.fuente)] || '';
  const titulo = (uno(o.titulo) || ('Solicitud – ' + nombre + (poblacion ? ' (' + poblacion + ')' : ''))).slice(0, 200);
  // El resumen: el que mande la entrada; si no, lo que pidió, con sus señas.
  const resumen = (uno(o.resumen) || [
    'Solicitud recibida en la app de Sysefen' + (origen ? ': entró por ' + origen : '') + '.',
    poblacion ? 'Municipio: ' + poblacion : '',
    uno(datos.telefono) ? 'Teléfono: ' + uno(datos.telefono) : '',
    uno(datos.crm.idioma) ? 'Idioma: ' + uno(datos.crm.idioma) : '',
    uno(datos.motivo),
  ].filter(Boolean).join('\n')).slice(0, 12000);
  const valor = Number(o.valor), prob = Number(o.probabilidad);
  return {
    titulo: titulo,
    resumen: resumen,
    embudo: EMBUDOS_CRM[uno(o.embudo)] ? uno(o.embudo) : 'otros',
    fuente: FUENTES_CRM[uno(o.fuente)] || FUENTES_CRM[uno(datos.fuente)] || '',
    valor: o.valor != null && Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) / 100 : null,
    probabilidad: o.probabilidad != null && Number.isFinite(prob) && prob >= 0 && prob <= 1 ? prob : null,
    comercial: uno(o.comercial),
  };
}

// Lo que se manda a `deals.create`. `ids` son los de Teamleader ya buscados
// (fase, fuente, comercial); el que falte no se manda y Teamleader pone lo suyo
// (su embudo por defecto, sin fuente, sin comercial).
function cuerpoOportunidad(op, cliente, ids) {
  const c = { lead: { customer: { type: cliente.tipo, id: cliente.id } }, title: op.titulo, summary: op.resumen };
  if (ids && ids.fase) c.phase_id = ids.fase;
  if (ids && ids.fuente) c.source_id = ids.fuente;
  if (ids && ids.comercial) c.responsible_user_id = ids.comercial;
  if (op.valor != null) c.estimated_value = { amount: op.valor, currency: 'EUR' };
  if (op.probabilidad != null) c.estimated_probability = op.probabilidad;
  return c;
}

// ¿Quién de los usuarios de Teamleader es ese comercial? Por su correo o por su
// nombre (de pila o entero), sin mirar mayúsculas. Solo los que están activos.
function usuarioCRM(usuarios, comercial) {
  const q = String(comercial == null ? '' : comercial).trim().toLowerCase();
  if (!q) return null;
  const activos = (usuarios || []).filter((u) => u && u.id && (!u.status || u.status === 'active'));
  const de = (u, k) => String(u[k] == null ? '' : u[k]).trim().toLowerCase();
  return activos.find((u) => de(u, 'email') === q)
    || activos.find((u) => (de(u, 'first_name') + ' ' + de(u, 'last_name')).trim() === q)
    || activos.find((u) => de(u, 'first_name') === q) || null;
}
// --- PURO: fin ------------------------------------------------------------------

function mismaClave(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

class SinPermiso extends Error {}

// deno-lint-ignore no-explicit-any
async function tokenValido(sb: any) {
  const { data: fila, error } = await sb.from('tl_oauth').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error('No se pudo leer el permiso del CRM: ' + error.message);
  if (!fila) throw new SinPermiso('Teamleader todavía no está conectado.');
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
    throw new Error(`${metodo}: ${msg}`);
  }
  return res;
}

// Los añadidos después de `desde`, del más nuevo al más viejo. Se para en cuanto
// aparece uno más viejo: la lista viene ordenada, así que lo de detrás ya se vio.
async function novedades(token: string, metodo: string, desde: string) {
  // deno-lint-ignore no-explicit-any
  const fuera: any[] = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const r = await crm(token, metodo, {
      page: { size: 50, number: pagina },
      sort: [{ field: 'added_at', order: 'desc' }],
    });
    // deno-lint-ignore no-explicit-any
    const filas: any[] = r?.data || [];
    if (!filas.length) break;
    let viejo = false;
    for (const f of filas) {
      if (f.added_at && new Date(f.added_at).getTime() <= new Date(desde).getTime()) { viejo = true; break; }
      fuera.push(f);
    }
    if (viejo || filas.length < 50) break;
  }
  return fuera;
}

// Lo que el cliente escribió al pedir presupuesto por la web. La web lo deja
// en Teamleader en las observaciones del contacto (remarks), en algún campo
// personalizado de texto, o en el resumen de la oportunidad que se crea. Se
// junta todo en un texto para que quien llame sepa de qué va.
// deno-lint-ignore no-explicit-any
async function motivoDe(token: string, x: any, esEmpresa: boolean) {
  const trozos: string[] = [];
  const idsDeals: string[] = [];
  try {
    const info = await crm(token, esEmpresa ? 'companies.info' : 'contacts.info', { id: x.id });
    const d = info?.data || {};
    if (limpio(d.remarks)) trozos.push(limpio(d.remarks));
    // deno-lint-ignore no-explicit-any
    for (const cf of (d.custom_fields || []) as any[]) {
      const v = cf?.value;
      if (typeof v === 'string' && limpio(v).length > 3 && !/^\+?[\d\s().-]{6,}$/.test(v) && !/@/.test(v)) trozos.push(limpio(v));
    }
  } catch { /* sin detalle: se sigue con lo que haya */ }
  try {
    const deals = await crm(token, 'deals.list', {
      filter: { customer: { type: esEmpresa ? 'company' : 'contact', id: x.id } },
      page: { size: 5, number: 1 },
    });
    // deno-lint-ignore no-explicit-any
    for (const dl of (deals?.data || []) as any[]) {
      if (dl?.id) idsDeals.push(String(dl.id));
      const titulo = limpio(dl.title), resumen = limpio(dl.summary);
      if (titulo && !trozos.some((z) => z.includes(titulo))) trozos.push(titulo);
      if (resumen && !trozos.some((z) => z.includes(resumen))) trozos.push(resumen);
    }
  } catch { /* igual */ }
  // Las NOTAS: ahí es donde Make deja el formulario entero de los leads de
  // Meta («Lead Meta Ads – Formulario FV_BATERIA…: ¿Eres propietario?…»).
  // Se miran las del contacto y las de sus oportunidades. Van después del
  // título, con sus saltos de línea, que es como se leen.
  try {
    const sujetos: { type: string; id: string }[] = [{ type: esEmpresa ? 'company' : 'contact', id: x.id }];
    for (const id of idsDeals) sujetos.push({ type: 'deal', id });
    for (const sujeto of sujetos) {
      const notas = await crm(token, 'notes.list', { filter: { subject: sujeto }, page: { size: 10, number: 1 } });
      // deno-lint-ignore no-explicit-any
      for (const nt of (notas?.data || []) as any[]) {
        const texto = sinHTML(nt?.content || nt?.body || nt?.text || '');
        if (texto.length > 3 && !trozos.some((z) => z.includes(texto))) trozos.push(texto);
      }
    }
  } catch { /* sin notas: con el título vale */ }
  // Sin repetir y sin pasarse de largo.
  return [...new Set(trozos)].join('\n').slice(0, 3000);
}
/** Una nota de Teamleader viene en HTML: fuera etiquetas, dentro los saltos. */
function sinHTML(html: string) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split('\n').map((l) => l.trim()).filter((l, i, a) => l || (i > 0 && a[i - 1])).join('\n').trim();
}

// deno-lint-ignore no-explicit-any
const primerEmail = (x: any) => limpio((x?.emails || []).find((e: any) => e?.email)?.email);
// deno-lint-ignore no-explicit-any
const primerTel = (x: any) => limpio((x?.telephones || []).find((t: any) => t?.number)?.number);
// deno-lint-ignore no-explicit-any
function señas(x: any) {
  const a = (x?.addresses || [])[0]?.address || {};
  return { direccion: limpio(a.line_1), poblacion: limpio(a.city) };
}

// Las fichas que entraron por `crear-lead` (lead_entradas, «nuevo») y siguen sin
// estar en el CRM. Solo las de los últimos días: una que no se pudo subir no se
// reintenta para siempre (queda el botón de la ficha). Las más antiguas primero.
// deno-lint-ignore no-explicit-any
async function leadsPorSubir(sb: any, menos: string[]): Promise<any[]> {
  try {
    const desde = new Date(Date.now() - DIAS_REINTENTO * 86400000).toISOString();
    const { data: ent } = await sb.from('lead_entradas').select('cliente_id, datos')
      .eq('resultado', 'nuevo').not('cliente_id', 'is', null).gte('at', desde).limit(300);
    // deno-lint-ignore no-explicit-any
    const ids = [...new Set((ent || []).map((e: any) => String(e.cliente_id)))].filter((id) => !menos.includes(id as string));
    if (!ids.length) return [];
    const { data } = await sb.from('clientes_cache')
      .select('id, nombre, tipo, nif, telefono, email, direccion, poblacion, origen, motivo_web')
      .in('id', ids).is('tl_id', null).eq('pendiente_alta', true)
      .order('created_at', { ascending: true }).limit(MAX_ALTAS);
    // Con el idioma y las etiquetas que mandó su entrada, si los mandó.
    // deno-lint-ignore no-explicit-any
    return (data || []).map((c: any) => ({ ...c,
      // deno-lint-ignore no-explicit-any
      crm: ((ent || []).find((e: any) => String(e.cliente_id) === String(c.id)) as any)?.datos?.crm || null }));
  } catch (_) { return []; }   // sin la etapa 114 no hay tabla: no hay nada que subir
}

// Las entradas de `crear-lead` que pedían una oportunidad y aún no la tienen,
// de clientes que ya están en el CRM. Las más antiguas primero, unas pocas por
// pasada y solo las de los últimos días (como las altas).
// deno-lint-ignore no-explicit-any
async function oportunidadesPorCrear(sb: any): Promise<any[]> {
  try {
    const desde = new Date(Date.now() - DIAS_REINTENTO * 86400000).toISOString();
    const { data: ent, error } = await sb.from('lead_entradas')
      .select('id, cliente_id, datos, tl_deal_at, tl_deal_error')
      .is('tl_deal_id', null).not('cliente_id', 'is', null).gte('at', desde)
      .order('at', { ascending: true }).limit(300);
    if (error) return [];   // sin la etapa 141 no hay columnas: no se abre ninguna
    // deno-lint-ignore no-explicit-any
    const piden = (ent || []).filter((e: any) => oportunidadCRM(e.datos));
    if (!piden.length) return [];
    // deno-lint-ignore no-explicit-any
    const ids = [...new Set(piden.map((e: any) => String(e.cliente_id)))];
    const { data: clis } = await sb.from('clientes_cache').select('id, nombre, tl_id, tl_tipo').in('id', ids).not('tl_id', 'is', null);
    // deno-lint-ignore no-explicit-any
    const porId: Record<string, any> = {};
    // deno-lint-ignore no-explicit-any
    (clis || []).forEach((c: any) => { porId[String(c.id)] = c; });
    // deno-lint-ignore no-explicit-any
    return piden.filter((e: any) => porId[String(e.cliente_id)]).slice(0, MAX_OPORTUNIDADES)
      // deno-lint-ignore no-explicit-any
      .map((e: any) => ({ entrada: e, cliente: porId[String(e.cliente_id)], op: oportunidadCRM(e.datos) }));
  } catch (_) { return []; }
}

// Los ids de Teamleader que hacen falta para abrir oportunidades: embudos,
// fuentes y usuarios, una vez por pasada; y la primera fase de cada embudo.
async function catalogoCRM(token: string) {
  // deno-lint-ignore no-explicit-any
  const lista = async (metodo: string, cuerpo: unknown = {}): Promise<any[]> => {
    try { return ((await crm(token, metodo, cuerpo))?.data || []) as any[]; } catch (_) { return []; }
  };
  const embudos = await lista('dealPipelines.list');
  const fuentes = await lista('dealSources.list', { page: { size: 100, number: 1 } });
  const usuarios = await lista('users.list', { page: { size: 100, number: 1 } });
  const todas = await lista('dealPhases.list', { page: { size: 100, number: 1 } });
  const fases: Record<string, string | null> = {};
  return {
    usuarios,
    fuente: (nombre: string) => nombre
      ? String(fuentes.find((f) => String(f.name || '').trim().toLowerCase() === nombre.toLowerCase())?.id || '') : '',
    // La primera fase de ese embudo («Nuevo»). El filtro por embudo se comprueba:
    // si devuelve todas las fases es que no ha filtrado, y entonces no se manda
    // ninguna (vale más el embudo por defecto que uno equivocado).
    fase: async (clave: string) => {
      if (clave in fases) return fases[clave];
      // deno-lint-ignore no-explicit-any
      const patron = (EMBUDOS_CRM as any)[clave] as RegExp | undefined;
      const embudo = patron ? embudos.find((x) => patron.test(String(x.name || ''))) : null;
      let id: string | null = null;
      if (embudo) {
        const suyas = await lista('dealPhases.list', { filter: { deal_pipeline_id: embudo.id }, page: { size: 100, number: 1 } });
        if (suyas.length && (!todas.length || suyas.length < todas.length)) id = String(suyas[0].id || '') || null;
      }
      fases[clave] = id;
      return id;
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  const CLAVE = Deno.env.get('AVISOS_CLAVE') || '';
  if (CLAVE.length < 24) return json({ error: 'Falta el secreto AVISOS_CLAVE.' }, 500);
  const esElCron = mismaClave(req.headers.get('x-clave') || '', CLAVE);

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* sin cuerpo */ }
  const soloVer = b.solo_ver === true;

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Desde la app también se puede pedir a mano ("buscar ahora").
  if (!esElCron) {
    const autorizacion = req.headers.get('Authorization') || '';
    if (!autorizacion) return json({ error: 'No autorizado.' }, 401);
    const comoUsuario = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: autorizacion } },
    });
    const { data: { user } } = await comoUsuario.auth.getUser();
    if (!user) return json({ error: 'Sesión no válida.' }, 401);
    const { data: yo } = await sb.from('empleados').select('rol').eq('user_id', user.id).maybeSingle();
    if (!yo || !['presupuestos', 'jefe', 'admin'].includes(String(yo.rol))) {
      return json({ error: 'Solo presupuestos, jefes y Administración.' }, 403);
    }
  }

  // --- ¿desde cuándo miramos? ---------------------------------------------------
  const dias = Number(b.dias);
  let desde: string;
  if (Number.isFinite(dias) && dias > 0) {
    desde = new Date(Date.now() - dias * 86400000).toISOString();
  } else {
    const { data: aj } = await sb.from('ajustes').select('valor').eq('clave', 'tl_leads_desde').maybeSingle();
    desde = limpio(aj?.valor) || new Date(Date.now() - DIAS_PRIMERA_VEZ * 86400000).toISOString();
  }

  let token: string;
  try { token = await tokenValido(sb); }
  catch (e) {
    return json({ error: (e as Error).message, sin_permiso: e instanceof SinPermiso },
      e instanceof SinPermiso ? 409 : 502);
  }

  try {
    const contactos = await novedades(token, 'contacts.list', desde);
    const empresas = await novedades(token, 'companies.list', desde);

    // Lo que ya está en la app no se toca.
    const ids = [...contactos, ...empresas].map((x) => x.id).filter(Boolean);
    const yaEstan = new Set<string>();
    if (ids.length) {
      const { data: hay } = await sb.from('clientes_cache').select('tl_id').in('tl_id', ids);
      (hay || []).forEach((f) => yaEstan.add(String(f.tl_id)));
      // Y los que eran una ficha duplicada que se juntó con otra (sql/etapa111):
      // no vuelven a entrar como cliente nuevo.
      try {
        const { data: fus } = await sb.from('clientes_fusionados').select('tl_id').in('tl_id', ids);
        (fus || []).forEach((f) => yaEstan.add(String(f.tl_id)));
      } catch (_) { /* sin la etapa 111 no hay tabla: se sigue */ }
    }

    // Las fichas de la app que aún no están en el CRM: si uno de los contactos
    // nuevos es una de ellas (mismo teléfono o correo), se enlaza, no se repite.
    // deno-lint-ignore no-explicit-any
    let sinAlta: any[] = [];
    try {
      const { data } = await sb.from('clientes_cache').select('id, nombre, telefono, email').is('tl_id', null).limit(500);
      sinAlta = data || [];
    } catch (_) { /* sin la lista no se enlaza: se sigue como antes */ }
    const enlazar: { id: string; nombre: string; tl_id: string; tl_tipo: string }[] = [];

    const ahora = new Date().toISOString();
    // deno-lint-ignore no-explicit-any
    const nuevas: any[] = [];
    // deno-lint-ignore no-explicit-any
    const preparar = (x: any, esEmpresa: boolean) => {
      if (!x.id || yaEstan.has(String(x.id))) return;
      if ((x.tags || []).some((t: string) => String(t).toLowerCase() === ETIQUETA_APP)) return;
      const nombre = esEmpresa
        ? limpio(x.name)
        : [limpio(x.first_name), limpio(x.last_name)].filter(Boolean).join(' ');
      if (!nombre) return;
      // deno-lint-ignore no-explicit-any
      const ficha = fichaSinAlta(sinAlta, (x.telephones || []).map((t: any) => t?.number), (x.emails || []).map((e: any) => e?.email));
      if (ficha) {
        sinAlta = sinAlta.filter((f) => f.id !== ficha.id);
        enlazar.push({ id: ficha.id, nombre: ficha.nombre, tl_id: String(x.id), tl_tipo: esEmpresa ? 'company' : 'contact' });
        return;
      }
      const { direccion, poblacion } = señas(x);
      nuevas.push({
        nombre,
        tipo: esEmpresa ? 'empresa' : 'particular',
        tl_tipo: esEmpresa ? 'company' : 'contact',
        tl_id: x.id,
        tl_at: ahora,
        email: primerEmail(x) || null,
        telefono: primerTel(x) || null,
        direccion: direccion || null,
        poblacion: poblacion || null,
        origen: 'web',
        lead_at: x.added_at || ahora,
        lead_visto: false,
        pendiente_alta: false,
        sincronizado_at: ahora,
      });
    };
    contactos.forEach((x) => preparar(x, false));
    empresas.forEach((x) => preparar(x, true));
    // Y por qué escribió cada uno (una llamada más al CRM por cliente nuevo).
    for (const n of nuevas) {
      const motivo = await motivoDe(token, { id: n.tl_id }, n.tl_tipo === 'company');
      if (motivo) n.motivo_web = motivo;
      // Los del formulario web llevan «Alta desde el formulario web» en las
      // observaciones. Los demás los creó alguien a mano en el CRM: también
      // hay que mirarlos, pero no son «de la web».
      n.origen = /formulario web|lead meta|meta ads|formulario/i.test(motivo) ? 'web' : 'crm';
    }

    // Los que entraron hace poco y aún no tienen el formulario: la nota de
    // Meta llega un minuto después del contacto, así que la primera pasada
    // solo vio el título. Se vuelve a mirar durante unos días.
    const refrescados: string[] = [];
    if (!soloVer) try {
      const hace7 = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
      const { data: recientes } = await sb.from('clientes_cache')
        .select('id, nombre, tl_id, tl_tipo, motivo_web')
        .not('tl_id', 'is', null).gte('lead_at', hace7).limit(40);
      // Las que entraron por `crear-lead` ya traen lo que pidió el cliente: no
      // se les cambia por lo que haya en el CRM (que es lo que puso la app).
      const deLaApp = new Set<string>();
      const idsRecientes = (recientes || []).map((c) => c.id);
      if (idsRecientes.length) {
        const { data: ent } = await sb.from('lead_entradas').select('cliente_id').eq('resultado', 'nuevo').in('cliente_id', idsRecientes);
        (ent || []).forEach((e) => deLaApp.add(String(e.cliente_id)));
      }
      // deno-lint-ignore no-explicit-any
      for (const c of (recientes || []) as any[]) {
        if (deLaApp.has(String(c.id))) continue;
        if (String(c.motivo_web || '').includes('\n')) continue;   // ya tiene la nota
        if (nuevas.some((n) => n.tl_id === c.tl_id)) continue;      // acaba de entrar: ya hecho
        const motivo = await motivoDe(token, { id: c.tl_id }, c.tl_tipo === 'company');
        if (motivo && motivo !== (c.motivo_web || '')) {
          const cambios: Record<string, unknown> = { motivo_web: motivo };
          if (/formulario web|lead meta|meta ads|formulario/i.test(motivo)) cambios.origen = 'web';
          await sb.from('clientes_cache').update(cambios).eq('id', c.id);
          refrescados.push(c.nombre);
        }
      }
    } catch { /* sin la etapa 64 no hay motivo_web; se sigue */ }

    // La marca de agua se mueve al más nuevo que hemos visto, no a "ahora": si
    // entra uno mientras corremos, la próxima pasada lo pilla igual.
    const masNuevo = [...contactos, ...empresas]
      .map((x) => x.added_at).filter(Boolean).sort().pop() || desde;

    if (soloVer) {
      const porSubir = await leadsPorSubir(sb, enlazar.map((e) => e.id));
      const porAbrir = await oportunidadesPorCrear(sb);
      return json({ ok: true, desde, mirados: contactos.length + empresas.length, traeria: nuevas.length,
        nombres: nuevas.map((n) => n.nombre + (n.motivo_web ? ' — ' + n.motivo_web : '')),
        enlazaria: enlazar.map((e) => e.nombre), subiria: porSubir.map((c) => c.nombre),
        abriria_oportunidades: porAbrir.map((x) => x.op.titulo) });
    }

    // Los que ya estaban en la app sin ficha en el CRM: se enlazan.
    const enlazados: string[] = [];
    const avisos: string[] = [];
    for (const e of enlazar) {
      const { data: hecho, error } = await sb.from('clientes_cache').update({
        tl_id: e.tl_id, tl_tipo: e.tl_tipo, tl_at: ahora, tl_error: null, pendiente_alta: false, sincronizado_at: ahora,
      }).eq('id', e.id).is('tl_id', null).select('id');
      if (error) { avisos.push('No se pudo enlazar a ' + e.nombre + ': ' + error.message); continue; }
      if (!hecho || !hecho.length) continue;   // alguien lo subió mientras tanto
      enlazados.push(e.nombre);
      try {
        await sb.from('cliente_bitacora').insert({ cliente_id: e.id, tipo: 'sistema', por: null,
          texto: 'Enlazado con su ficha de Teamleader: también había entrado por allí.' });
      } catch (_) { /* sin bitácora se sigue */ }
    }

    let guardados = 0;
    if (nuevas.length) {
      let { error } = await sb.from('clientes_cache').insert(nuevas);
      // Sin la etapa 64 no existe motivo_web: se guardan sin el motivo.
      if (error && /motivo_web/i.test(error.message)) {
        ({ error } = await sb.from('clientes_cache').insert(nuevas.map(({ motivo_web: _m, ...resto }) => resto)));
      }
      if (error) return json({ error: 'No se pudieron guardar: ' + error.message }, 500);
      guardados = nuevas.length;
    }
    await sb.from('ajustes').upsert({ clave: 'tl_leads_desde', valor: masNuevo, updated_at: ahora });

    // Los que entraron por `crear-lead` y siguen sin estar en el CRM: se crean.
    const subidos: string[] = [];
    for (const c of await leadsPorSubir(sb, [])) {
      try {
        const a = altaCRM(c, c.crm);
        if (!a.nombre) throw new Error('No tiene nombre.');
        let tlId = '';
        let creado = false;
        // Si en el CRM ya hay uno con ese correo, se engancha a ése... salvo que
        // ése ya sea de otra ficha de la app: entonces lo tiene que mirar alguien.
        if (a.email) {
          const r = await crm(token, a.lista, { filter: { email: { type: 'primary', email: a.email } }, page: { size: 5, number: 1 } });
          tlId = String(r?.data?.[0]?.id || '');
          if (tlId) {
            const { data: otra } = await sb.from('clientes_cache').select('id').eq('tl_id', tlId).limit(1);
            let deOtra = !!(otra && otra.length);
            if (!deOtra) {
              try {
                const { data: fus } = await sb.from('clientes_fusionados').select('tl_id').eq('tl_id', tlId).limit(1);
                deOtra = !!(fus && fus.length);
              } catch (_) { /* sin la etapa 111 no hay tabla */ }
            }
            if (deOtra) throw new Error('En Teamleader ya hay un cliente con ese correo, enlazado a otra ficha de la app. Mira si es el mismo.');
          }
        }
        if (!tlId) {
          // deno-lint-ignore no-explicit-any
          let r: any;
          try { r = await crm(token, a.metodo, a.cuerpo); }
          catch (e) {
            // Si Teamleader no quiere ese idioma, el cliente no se pierde por eso.
            if (a.cuerpo.language === 'es' || !/language|idioma/i.test((e as Error).message)) throw e;
            r = await crm(token, a.metodo, { ...a.cuerpo, language: 'es' });
          }
          tlId = String(r?.data?.id || '');
          if (!tlId) throw new Error('El CRM no devolvió el id del cliente creado.');
          creado = true;
        }
        const { error } = await sb.from('clientes_cache').update({
          tl_id: tlId, tl_tipo: a.esEmpresa ? 'company' : 'contact', tl_error: null,
          tl_at: new Date().toISOString(), pendiente_alta: false, sincronizado_at: new Date().toISOString(),
        }).eq('id', c.id).is('tl_id', null);
        if (error) throw new Error((creado ? 'Se creó en el CRM pero no se pudo guardar el enlace: ' : 'No se pudo guardar el enlace: ') + error.message);
        subidos.push(c.nombre);
      } catch (e) {
        const msg = (e as Error).message;
        avisos.push(c.nombre + ': ' + msg);
        await sb.from('clientes_cache').update({ tl_error: msg }).eq('id', c.id);
      }
    }

    // Las oportunidades que pedían las entradas de `crear-lead` (lo que antes
    // hacía la web en Teamleader). Después de las altas: el cliente que acaba de
    // subir ya tiene su oportunidad en esta misma pasada.
    const oportunidades: string[] = [];
    const porAbrir = await oportunidadesPorCrear(sb);
    if (porAbrir.length) {
      const cat = await catalogoCRM(token);
      for (const x of porAbrir) {
        const en = x.entrada, cli = x.cliente, op = x.op;
        try {
          // Se reserva antes de crear: si la tarea y alguien con «Mirar ahora»
          // coinciden, solo uno la abre. La reserva caduca a los diez minutos.
          const hace10 = new Date(Date.now() - 10 * 60000).toISOString();
          const { data: mia, error: errR } = await sb.from('lead_entradas')
            .update({ tl_deal_at: new Date().toISOString() }).eq('id', en.id).is('tl_deal_id', null)
            .or('tl_deal_at.is.null,tl_deal_at.lt."' + hace10 + '"').select('id');
          if (errR) throw new Error('No se pudo reservar la entrada: ' + errR.message);
          if (!mia || !mia.length) continue;
          const usuario = usuarioCRM(cat.usuarios, op.comercial);
          const cuerpo = cuerpoOportunidad(op, { tipo: cli.tl_tipo === 'company' ? 'company' : 'contact', id: String(cli.tl_id) },
            { fase: await cat.fase(op.embudo), fuente: cat.fuente(op.fuente), comercial: usuario ? String(usuario.id) : '' });
          const r = await crm(token, 'deals.create', cuerpo);
          const dealId = String(r?.data?.id || '');
          if (!dealId) throw new Error('El CRM no devolvió el id de la oportunidad.');
          const { error } = await sb.from('lead_entradas')
            .update({ tl_deal_id: dealId, tl_deal_at: new Date().toISOString(), tl_deal_error: null }).eq('id', en.id);
          if (error) throw new Error('Se abrió la oportunidad en el CRM pero no se pudo apuntar: ' + error.message);
          oportunidades.push(op.titulo);
          const falta = [cuerpo.phase_id ? '' : 'sin fase de su embudo', op.fuente && !cuerpo.source_id ? 'sin fuente' : '',
            op.comercial && !cuerpo.responsible_user_id ? 'sin comercial (no se encuentra «' + op.comercial + '»)' : ''].filter(Boolean).join(', ');
          if (falta) avisos.push(op.titulo + ': oportunidad abierta ' + falta + '.');
          try {
            await sb.from('cliente_bitacora').insert({ cliente_id: cli.id, tipo: 'sistema', por: null,
              texto: 'Oportunidad abierta en Teamleader: ' + op.titulo + (falta ? ' (' + falta + ')' : '') + '.' });
          } catch (_) { /* sin bitácora se sigue */ }
        } catch (e) {
          const msg = (e as Error).message;
          avisos.push(op.titulo + ': ' + msg);
          await sb.from('lead_entradas').update({ tl_deal_error: msg }).eq('id', en.id);
          // La primera vez que falla se deja dicho en el seguimiento del cliente.
          if (!en.tl_deal_error) {
            try {
              await sb.from('cliente_bitacora').insert({ cliente_id: cli.id, tipo: 'sistema', por: null,
                texto: 'No se pudo abrir su oportunidad en Teamleader (' + msg.slice(0, 300) + '). Se reintenta durante ' + DIAS_REINTENTO + ' días.' });
            } catch (_) { /* sin bitácora se sigue */ }
          }
        }
      }
    }

    // Y a la hoja de clientes de Drive, sin que nadie tenga que darle a nada.
    // Se le pide a `cliente-drive` que apunte a todos los que falten (no solo a
    // los de ahora: si una pasada anterior falló con Google, se recuperan aquí).
    // Si Google falla, los clientes ya están en la app igual; no se rompe nada.
    let hoja: unknown = null;
    try {
      const r = await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/cliente-drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-clave': CLAVE },
        body: JSON.stringify({ pendientes: true }),
      });
      hoja = await r.json().catch(() => ({ error: 'respuesta rara: ' + r.status }));
    } catch (e) {
      hoja = { error: (e as Error).message };
    }

    return json({ ok: true, desde, mirados: contactos.length + empresas.length, nuevos: guardados,
      nombres: nuevas.map((n) => n.nombre), motivos_refrescados: refrescados,
      enlazados, subidos_al_crm: subidos, oportunidades, avisos, hoja });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
});
