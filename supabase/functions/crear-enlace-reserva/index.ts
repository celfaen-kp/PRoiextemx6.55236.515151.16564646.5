// =============================================================================
// Sysefen · Edge Function `crear-enlace-reserva`
//
// Da el enlace con el que UN cliente reserva él mismo su visita técnica. La
// llama la oficina virtual para ponerlo en el correo de primera respuesta a
// cada lead nuevo (Ramón, 15-12-2026: «la reserva de cita de los leads se hace
// en la app, no con Google Calendar ni con Teamleader»).
//
// Misma mecánica que `crear-lead`: POST con JSON, cabecera `x-clave`, clave
// propia. Solo da enlaces: no lee ni cambia nada más de la app.
//
// DE QUÉ CLIENTE (uno de estos, por orden de lo más seguro a lo menos):
//   "cliente_id"       el id de la ficha en la app (el que devuelve crear-lead
//                      y el que sale en agentes-leer)
//   "tl_id"            el id del contacto o de la empresa en Teamleader
//   "tl_oportunidad"   el id de la oportunidad en Teamleader (vale si la app
//                      ya la tiene copiada; la copia se pone al día cada hora)
//   "telefono" y/o "email"  y, por si son de varias fichas, "nombre"
// Opcional: "idioma" (es, ca, en, de) para la página; "prueba": true.
//
// LO QUE DEVUELVE:
//   { "ok": true, "resultado": "nuevo" | "existente", "cliente_id": "…",
//     "cliente": "Marta R.", "url": "https://…/reservar/?t=…",
//     "caduca_at": "…", "tiene_correo": true, "cita_pendiente": null }
//   "existente": ya tenía un enlace vivo sin usar; es el mismo, renovado.
//   "tiene_correo": false → la app no podrá mandarle la confirmación.
//   "cita_pendiente": si ya tiene una cita por delante, cuándo; la página le
//                     enseñará esa cita en vez de los huecos.
//   Si no se encuentra: 404 "codigo": "no_encontrado". Si el dato es de varias
//   fichas: 409 "codigo": "varios".
//
// SECRETOS (Supabase → Edge Functions → Secrets):
//   RESERVA_CLAVE   la clave de esta función. Solo abre esta función.
//   RESERVA_URL     (opcional) dónde vive la página. Si no está, sale de
//                   FIRMA_URL + «reservar/».
//
// DESPLIEGUE: "Verify JWT" DESACTIVADO. La protege la cabecera `x-clave`.
// Sin CORS a propósito: se llama de servidor a servidor.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

// --- PURO: inicio (pruebas/reserva-visita.js carga este trozo tal cual) -------
const ENL_IDIOMAS = ['es', 'ca', 'en', 'de'];
const ENL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const enlTexto = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const enlEsCorreo = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

// Revisa lo que manda el agente. Devuelve { error, campo } o { p, avisos }.
function enlPreparar(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: 'El cuerpo tiene que ser un objeto JSON.' };
  const p = { origen: 'agentes' }, avisos = [];
  const clienteId = enlTexto(b.cliente_id, 60).toLowerCase();
  const tlId = enlTexto(b.tl_id, 80), tlOp = enlTexto(b.tl_oportunidad, 80);
  const telefono = enlTexto(b.telefono, 40), email = enlTexto(b.email, 160).toLowerCase();
  if (clienteId) {
    if (!ENL_UUID.test(clienteId)) return { error: 'cliente_id no es un id de la app.', campo: 'cliente_id' };
    p.cliente_id = clienteId;
  } else if (tlId) {
    p.tl_id = tlId;
  } else if (tlOp) {
    p.tl_oportunidad = tlOp;
  } else if (telefono || email) {
    if (telefono && (telefono.replace(/\D/g, '').length < 9 || /[a-z]/i.test(telefono))) return { error: 'El teléfono no parece un teléfono.', campo: 'telefono' };
    if (email && !enlEsCorreo(email)) return { error: 'El correo no parece un correo.', campo: 'email' };
    if (telefono) p.telefono = telefono;
    if (email) p.email = email;
    const nombre = enlTexto(b.nombre, 160);
    if (nombre) p.nombre = nombre;
  } else {
    return { error: 'Hace falta decir de qué cliente: cliente_id, tl_id, tl_oportunidad, o teléfono o correo.', campo: 'cliente_id' };
  }
  if (b.idioma != null && b.idioma !== '') {
    const i = enlTexto(b.idioma, 12).toLowerCase().slice(0, 2);
    if (ENL_IDIOMAS.indexOf(i) >= 0) p.idioma = i;
    else avisos.push('idioma «' + enlTexto(b.idioma, 12) + '» no admitido (valen ' + ENL_IDIOMAS.join(', ') + '): la página saldrá en español.');
  }
  return { p, avisos };
}

// Dónde vive la página y cómo queda el enlace.
function enlBase(reservaUrl, firmaUrl, appUrl) {
  const r = String(reservaUrl || '').trim();
  if (r) return r;
  const f = String(firmaUrl || '').trim().replace(/\/$/, '');
  if (f && !/\.html$/i.test(f)) return f + '/reservar/';
  return String(appUrl || '').replace(/\/$/, '') + '/sitio-firma/reservar/';
}
const enlUrl = (base, token) => base + (base.indexOf('?') >= 0 ? '&' : '?') + 't=' + encodeURIComponent(token);
// --- PURO: fin ------------------------------------------------------------------

const APP_URL = 'https://celfaen-kp.github.io/PRoiextemx6.55236.515151.16564646.5/';
const MAX_CUERPO = 4000;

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

  const CLAVE = Deno.env.get('RESERVA_CLAVE') || '';
  if (CLAVE.length < 32) return json({ ok: false, error: 'Falta el secreto RESERVA_CLAVE.' }, 500);
  if (!mismaClave(req.headers.get('x-clave') || '', CLAVE)) return json({ ok: false, error: 'No autorizado.' }, 401);

  const crudo = await req.text().catch(() => '');
  if (crudo.length > MAX_CUERPO) return json({ ok: false, error: 'El cuerpo es demasiado grande.' }, 413);
  // deno-lint-ignore no-explicit-any
  let b: any = null;
  try { b = JSON.parse(crudo); } catch { return json({ ok: false, error: 'El cuerpo no es JSON válido.' }, 400); }

  // deno-lint-ignore no-explicit-any
  const r: any = enlPreparar(b);
  if (r.error) return json({ ok: false, error: r.error, campo: r.campo || null }, 400);
  const prueba = b.prueba === true;

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc('reserva_crear_enlace', { p: r.p, p_prueba: prueba });
  if (error) {
    const falta = /reserva_crear_enlace|schema cache|PGRST202/i.test(error.message);
    return json({ ok: false, error: falta ? 'Falta preparar la base: sql/etapa149_reserva_visita.sql.' : 'No se pudo crear el enlace: ' + error.message }, 500);
  }
  // deno-lint-ignore no-explicit-any
  const d: any = data && typeof data === 'object' ? { ...data } : {};
  if (!d.ok) return json(d, d.codigo === 'no_encontrado' ? 404 : d.codigo === 'varios' ? 409 : 400);

  // El token no sale suelto: sale dentro del enlace, que es lo que se usa.
  const token = d.token;
  delete d.token;
  if (token) d.url = enlUrl(enlBase(Deno.env.get('RESERVA_URL'), Deno.env.get('FIRMA_URL'), APP_URL), String(token));
  if (r.avisos && r.avisos.length) d.avisos = r.avisos;
  return json(d);
});
