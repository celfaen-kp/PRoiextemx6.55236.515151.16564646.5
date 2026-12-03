// =============================================================================
// Sysefen · Edge Function `crear-lead`
//
// La puerta por la que los agentes de fuera (los que recogen los leads de Meta,
// Vaillant y Saunier Duval) meten un cliente nuevo en la app. Enzo, 18-11-2026:
// «lo ideal sería una función tipo "crear lead" en la app que ya compruebe
// duplicados, y que los agentes solo la llamen. Así las reglas quedan en la app
// y no repartidas.»
//
// AQUÍ SOLO SE REVISA LO QUE LLEGA (clave, campos, formato). La regla de los
// duplicados y el alta están en la base: función `crear_lead` (sql/etapa114),
// que es la misma regla que usa la ficha del cliente en la app.
//
// LO QUE DEVUELVE (siempre con "ok": true si se ha entendido):
//   "resultado": "nuevo"      se ha creado la ficha (cliente_id). Si alguien se
//                             llama igual, va en posibles_duplicados, de aviso.
//   "resultado": "duplicado"  ya había una ficha con ese teléfono o ese correo:
//                             no se crea otra; se apunta en la que hay.
//   "resultado": "repetido"   esa misma entrada (fuente + ref) ya había llegado:
//                             no se hace nada.
//
// NO TOCA TEAMLEADER. La ficha nace solo en la app, «pendiente de alta». Desde
// el 1-12-2026 la crea en el CRM la siguiente pasada de `teamleader-leads`
// (cada cuarto de hora), que también la apunta en la hoja de clientes de
// Drive; el botón de la ficha sigue ahí para hacerlo al momento.
//
// SECRETO (Supabase → Edge Functions → Secrets):
//   LEADS_CLAVE   la clave de los agentes. Es SOLO para esta función: no abre
//                 nada más de la app. Si se escapa, se cambia y listo.
//   LEADS_CLAVE_WEB   (opcional) la clave de la web, aparte de la de los
//                 agentes. Con ella solo se puede mandar la fuente «web».
//
// DESPLIEGUE: "Verify JWT" DESACTIVADO. La protege la cabecera `x-clave`.
// No lleva CORS a propósito: se llama de servidor a servidor, nunca desde un
// navegador.
//
// USO (POST con JSON, cabecera x-clave):
//   { "fuente": "vaillant", "ref": "V-2026-1234", "nombre": "Marta Riera",
//     "telefono": "+34 600 11 22 33", "email": "marta@ejemplo.es",
//     "poblacion": "Palma", "interes": "Aerotermia",
//     "mensaje": "Quiere cambiar la caldera de gasoil",
//     "respuestas": { "¿Vivienda habitual?": "Sí" } }
//   { ..., "prueba": true }   dice qué pasaría, sin guardar nada
//
// PARA QUE EN TEAMLEADER QUEDE LO MISMO QUE DEJABA LA WEB (Ramón, 3-12-2026: «la
// app tiene que crear también la oportunidad antes de hacer el cambio de
// verdad»). Todo opcional; lo crea `teamleader-leads` en su pasada:
//   "idioma": "de"                       idioma del contacto (es, ca, en, de)
//   "etiquetas": ["web", "web-de"]       etiquetas del contacto
//   "oportunidad": {                     si viene, se abre una oportunidad
//     "titulo": "[A] Estudio solar 4,5 kWp – Marta Riera (Palma)",
//     "embudo": "fotovoltaica",          fotovoltaica | aerotermia | otros
//     "fuente": "meta",                  si no, la de la entrada
//     "valor": 12915, "probabilidad": 0.6,
//     "comercial": "correo del usuario de Teamleader",
//     "resumen": "texto de la oportunidad; si no viene, lo que pidió" }
// Un dato de éstos mal escrito NO tira el lead: se ignora y se dice en
// "avisos". La respuesta devuelve en "crm" lo que se va a mandar al CRM.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

// --- PURO: inicio (pruebas/crear-lead.js carga este trozo tal cual) -----------
// De dónde puede venir un lead, y cómo se llama esa fuente en la app
// (AG_ORIGENES en index.html). Para añadir otra, se añade aquí y allí.
const FUENTES = { meta: 'Meta', vaillant: 'Vaillant', saunier: 'Saunier Duval', web: 'la web' };
const TIPOS = ['particular', 'empresa', 'comunidad'];
const MAX_MOTIVO = 3000;

const texto = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const parrafo = (v, max) => String(v == null ? '' : v).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim())
  .filter((l, i, a) => l || (i > 0 && a[i - 1])).join('\n').trim().slice(0, max);
const esCorreo = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

// Las respuestas del formulario: un objeto { pregunta: respuesta } o una lista
// de { pregunta, respuesta }. Salen como líneas «pregunta: respuesta».
function lineasRespuestas(r) {
  let pares = [];
  if (Array.isArray(r)) pares = r.map((x) => [x && (x.pregunta || x.name || x.label), x && (x.respuesta != null ? x.respuesta : x.value)]);
  else if (r && typeof r === 'object') pares = Object.keys(r).map((k) => [k, r[k]]);
  return pares.slice(0, 40)
    .map(([k, v]) => [texto(k, 160), texto(Array.isArray(v) ? v.join(', ') : v, 400)])
    .filter(([k, v]) => k && v).map(([k, v]) => k + ': ' + v);
}

// Lo que se enseña en la ficha como «qué pidió»: interés, mensaje y formulario.
function motivoDe(b) {
  const interes = texto(b.interes, 160), mensaje = parrafo(b.mensaje, 2000);
  return [interes ? 'Interés: ' + interes : '', mensaje, lineasRespuestas(b.respuestas).join('\n')]
    .filter(Boolean).join('\n').slice(0, MAX_MOTIVO);
}

// Lo que hace falta para que en Teamleader quede lo mismo que dejaba la web: el
// idioma y las etiquetas del contacto, y la oportunidad. Nada de esto es
// obligatorio y nada de esto tira el lead: lo que venga mal se deja fuera y se
// dice en los avisos (la web los ve en su registro, también en modo prueba).
const IDIOMAS = ['es', 'ca', 'en', 'de'];
const EMBUDOS = ['fotovoltaica', 'aerotermia', 'otros'];
const MAX_ETIQUETAS = 12;

// A qué embudo va cada servicio cuando no se dice. Es lo que hacía la web
// (mirado en 34 oportunidades suyas, del 23-9 al 2-12-2026): lo solar y las
// baterías a FOTOVOLTAICA, la aerotermia a AEROTERMIA y el resto a OTROS.
function embudoDe(interes) {
  const t = String(interes == null ? '' : interes).toLowerCase();
  if (/aerot|bomba de calor/.test(t)) return 'aerotermia';
  if (/solar|placa|panel|fotovolt|fotopar|bater/.test(t)) return 'fotovoltaica';
  return 'otros';
}

function numero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = String(v == null ? '' : v).trim();
  return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
}

function crmDe(b, p) {
  const crm = {}, avisos = [];
  if (b.idioma != null && b.idioma !== '') {
    const i = texto(b.idioma, 12).toLowerCase().slice(0, 2);
    if (IDIOMAS.indexOf(i) >= 0) crm.idioma = i;
    else avisos.push('idioma: no se admite «' + texto(b.idioma, 12) + '» (valen ' + IDIOMAS.join(', ') + '); se deja sin idioma.');
  }
  if (b.etiquetas != null && b.etiquetas !== '') {
    const lista = Array.isArray(b.etiquetas) ? b.etiquetas : String(b.etiquetas).split(',');
    const vistas = [];
    lista.forEach((e) => {
      const x = texto(typeof e === 'string' || typeof e === 'number' ? e : '', 40).toLowerCase().replace(/\s+/g, '-');
      if (x && x !== 'sysefen-app' && vistas.indexOf(x) < 0) vistas.push(x);
    });
    if (vistas.length > MAX_ETIQUETAS) avisos.push('etiquetas: llegan ' + vistas.length + '; se guardan las ' + MAX_ETIQUETAS + ' primeras.');
    if (vistas.length) crm.etiquetas = vistas.slice(0, MAX_ETIQUETAS);
  }
  let o = b.oportunidad;
  if (o === true) o = {};
  if (o != null && o !== false && (typeof o !== 'object' || Array.isArray(o))) {
    avisos.push('oportunidad: tiene que ser un objeto; no se abre oportunidad.');
    o = null;
  }
  if (o) {
    const interes = texto(b.interes, 160);
    const op = {
      titulo: texto(o.titulo, 200) || ((interes || 'Solicitud') + ' – ' + p.nombre + (p.poblacion ? ' (' + p.poblacion + ')' : '')).slice(0, 200),
      embudo: embudoDe(interes),
      fuente: p.fuente,
    };
    const embudo = texto(o.embudo, 20).toLowerCase();
    if (EMBUDOS.indexOf(embudo) >= 0) op.embudo = embudo;
    else if (embudo) avisos.push('oportunidad.embudo: no se admite «' + embudo + '» (valen ' + EMBUDOS.join(', ') + '); va a ' + op.embudo + '.');
    const fuente = texto(o.fuente, 40).toLowerCase();
    if (FUENTES[fuente]) op.fuente = fuente;
    else if (fuente) avisos.push('oportunidad.fuente: no se admite «' + fuente + '» (valen ' + Object.keys(FUENTES).join(', ') + '); queda «' + op.fuente + '».');
    if (o.valor != null && o.valor !== '') {
      const v = numero(o.valor);
      if (v >= 0 && v <= 5000000) op.valor = Math.round(v * 100) / 100;
      else avisos.push('oportunidad.valor: tiene que ser un número de euros, sin símbolo; se deja sin valor.');
    }
    if (o.probabilidad != null && o.probabilidad !== '') {
      const pr = numero(o.probabilidad);
      if (pr >= 0 && pr <= 1) op.probabilidad = Math.round(pr * 100) / 100;
      else avisos.push('oportunidad.probabilidad: tiene que ir entre 0 y 1 (0.6 es el 60 %); se deja la de la fase.');
    }
    const comercial = texto(o.comercial, 120);
    if (comercial) op.comercial = comercial;
    const resumen = parrafo(o.resumen, 6000);
    if (resumen) op.resumen = resumen;
    crm.oportunidad = op;
  }
  return { crm: Object.keys(crm).length ? crm : null, avisos: avisos };
}

// Revisa lo que manda el agente. Devuelve { error, campo } o { p, avisos } con
// lo que se le pasa a la base, ya limpio.
function preparar(b, ahora) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: 'El cuerpo tiene que ser un objeto JSON.' };
  const fuente = texto(b.fuente, 40).toLowerCase();
  if (!FUENTES[fuente]) return { error: 'Fuente no admitida. Valen: ' + Object.keys(FUENTES).join(', ') + '.', campo: 'fuente' };
  const nombre = texto(b.nombre, 120);
  if (nombre.length < 2) return { error: 'Falta el nombre.', campo: 'nombre' };
  const telefono = texto(b.telefono, 40), email = texto(b.email, 160).toLowerCase();
  if (!telefono && !email) return { error: 'Hace falta un teléfono o un correo para poder llamarle.', campo: 'telefono' };
  if (telefono && telefono.replace(/\D/g, '').length < 9) return { error: 'El teléfono tiene menos de nueve cifras.', campo: 'telefono' };
  if (telefono && /[a-z]/i.test(telefono)) return { error: 'El teléfono lleva letras.', campo: 'telefono' };
  if (email && !esCorreo(email)) return { error: 'El correo no parece un correo.', campo: 'email' };
  const tipo = texto(b.tipo, 20).toLowerCase() || 'particular';
  if (TIPOS.indexOf(tipo) < 0) return { error: 'Tipo no admitido. Valen: ' + TIPOS.join(', ') + '.', campo: 'tipo' };
  let recibido = null;
  if (b.recibido_at != null && b.recibido_at !== '') {
    const t = Date.parse(String(b.recibido_at));
    if (Number.isNaN(t)) return { error: 'recibido_at no es una fecha (se espera ISO 8601).', campo: 'recibido_at' };
    // Un lead no puede haber llegado mañana: si viene con fecha futura, vale la de ahora.
    recibido = new Date(Math.min(t, ahora)).toISOString();
  }
  const p = {
    fuente, fuente_nombre: FUENTES[fuente],
    ref: texto(b.ref, 160) || null,
    nombre, telefono: telefono || null, email: email || null, tipo,
    nif: texto(b.nif, 20).toUpperCase() || null,
    direccion: texto(b.direccion, 200) || null,
    poblacion: texto(b.poblacion, 80) || null,
    motivo: motivoDe(b) || null,
    recibido_at: recibido,
  };
  // Lo del CRM va aparte y solo si viene: queda guardado con la entrada
  // (lead_entradas.datos.crm) y de ahí lo lee `teamleader-leads`.
  const c = crmDe(b, p);
  if (c.crm) p.crm = c.crm;
  return { p, avisos: c.avisos };
}
// --- PURO: fin ------------------------------------------------------------------

const MAX_CUERPO = 20000;

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

function mismaClave(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'Método no permitido: se llama con POST.' }, 405);

  const CLAVE = Deno.env.get('LEADS_CLAVE') || '';
  if (CLAVE.length < 32) return json({ ok: false, error: 'Falta el secreto LEADS_CLAVE.' }, 500);
  // La web puede tener su propia clave (LEADS_CLAVE_WEB): así se cambia la suya
  // sin tocar la de los agentes, y con ella solo entra la fuente «web».
  const CLAVE_WEB = Deno.env.get('LEADS_CLAVE_WEB') || '';
  const dada = req.headers.get('x-clave') || '';
  const esLaWeb = CLAVE_WEB.length >= 32 && mismaClave(dada, CLAVE_WEB);
  if (!esLaWeb && !mismaClave(dada, CLAVE)) return json({ ok: false, error: 'No autorizado.' }, 401);

  const crudo = await req.text().catch(() => '');
  if (crudo.length > MAX_CUERPO) return json({ ok: false, error: 'El cuerpo es demasiado grande.' }, 413);
  // deno-lint-ignore no-explicit-any
  let b: any = null;
  try { b = JSON.parse(crudo); } catch { return json({ ok: false, error: 'El cuerpo no es JSON válido.' }, 400); }

  const r = preparar(b, Date.now());
  if (r.error) return json({ ok: false, error: r.error, campo: r.campo || null }, 400);
  if (esLaWeb && r.p.fuente !== 'web') return json({ ok: false, error: 'Con la clave de la web solo vale la fuente «web».', campo: 'fuente' }, 400);
  const prueba = b.prueba === true;

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  // Se guarda también lo que mandó el agente tal cual (sin la marca de prueba),
  // por si un día hay que ver qué llegó exactamente.
  const { prueba: _p, ...original } = b;
  const { data, error } = await sb.rpc('crear_lead', { p: { ...r.p, original }, p_prueba: prueba });
  if (error) {
    const falta = /crear_lead|schema cache|PGRST202/i.test(error.message);
    return json({ ok: false, error: falta ? 'Falta preparar la base: sql/etapa114_crear_lead.sql.' : 'No se pudo guardar: ' + error.message }, 500);
  }
  // Lo que irá al CRM y lo que se ha dejado fuera, para el registro de quien llama.
  // deno-lint-ignore no-explicit-any
  const fuera: any = data && typeof data === 'object' ? { ...data } : data;
  if (fuera && fuera.ok && fuera.resultado !== 'repetido') {
    // deno-lint-ignore no-explicit-any
    if ((r.p as any).crm) fuera.crm = (r.p as any).crm;
    if (r.avisos && r.avisos.length) fuera.avisos = r.avisos;
  }
  return json(fuera);
});
