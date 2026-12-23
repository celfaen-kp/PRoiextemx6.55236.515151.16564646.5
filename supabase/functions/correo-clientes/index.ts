// =============================================================================
// Sysefen · Edge Function `correo-clientes`
//
// Manda un mismo correo a una lista de clientes, uno a uno y con su nombre. La
// llama la pantalla «Correo a clientes» de la app (Enzo, 23-12-2026: «necesito
// enviar un correo a cada cliente nuevo, hasta los pendientes de enviar
// presupuesto; a los que se les envió y lo que sea les mandaremos otro de
// saludo… los que no tengan email en su ficha quedan excluidos»).
//
// A QUIÉN se escribe lo decide quien envía, en la app: elige las fases del
// tablero y repasa la lista. Aquí llegan los ids y se salta a:
//   · quien no tiene email en su ficha (o no es un email);
//   · quien ha pedido no recibir correos (clientes_cache.sin_correos);
//   · quien ya recibió un correo con ESE MISMO ASUNTO, él o su misma dirección
//     (correos_clientes, sql/etapa157). Así, si el envío se corta a medias, se
//     vuelve a pulsar y solo sale lo que faltaba.
//
// Sale del buzón de contacto (ajustes.correo_respuestas) y se responde a él,
// como todo lo que va al cliente. Cada correo queda apuntado en
// `correos_clientes` y en la bitácora del cliente.
//
// SECRETOS (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY   la misma que usan las demás
//
// DESPLIEGUE: "Verify JWT" DESACTIVADO (la llama el navegador; la sesión se
// comprueba aquí dentro).
//
// QUIÉN PUEDE: Presupuestos y Administración.
//
// USO (POST con JSON). Como mucho 25 clientes por llamada: la app va por tandas.
//   { "cliente_ids": [...], "asunto": "...", "mensaje": "..." }      envía
//   { ..., "solo_ver": true }     dice a quién saldría y a quién no, sin enviar
//   { "asunto": "...", "mensaje": "...", "prueba": true }
//        manda UNA copia a quien lo pide (su correo de avisos), para verlo
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const REMITENTE = 'Sysefen <noreply@sysefen.com>';
const APP_URL = 'https://celfaen-kp.github.io/PRoiextemx6.55236.515151.16564646.5/';
const TEL = '+34 696 284 058';
const TEL_LINK = 'tel:+34696284058';

// --- PURO: inicio (remitente del correo a clientes) ---
// Igual que en presupuesto-cliente (Enzo, 18-12-2026: «todo a contacto»). Si hay buzón de
// respuestas (ajustes.correo_respuestas, sql/etapa147) y es del dominio desde el que ya mandamos,
// el correo sale de ese buzón; si no, del noreply de siempre. Un buzón de otro dominio no puede
// ser remitente: Resend lo rechazaría.
const DOMINIO_REMITENTE = 'sysefen.com';
// deno-lint-ignore no-explicit-any
function remitenteCliente(buzon: any) {
  const b = String(buzon == null ? '' : buzon).trim().toLowerCase();
  return /^[^\s@<>"',;]+@[^\s@<>"',;]+$/.test(b) && b.split('@')[1] === DOMINIO_REMITENTE ? 'Sysefen <' + b + '>' : '';
}
// --- PURO: fin (remitente del correo a clientes) ---

// --- PURO: inicio (correo a clientes) ---
// JavaScript llano: pruebas/correo-clientes.js carga este trozo tal cual (le quita el tipo).
const CC_MAX_TANDA = 25;        // clientes por llamada
const CC_ASUNTO_MAX = 150, CC_MENSAJE_MAX = 4000;
const ccEsEmail = (s: any) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
// El asunto, en una línea y sin espacios de más: es también la clave para no repetir.
const ccAsunto = (s: any) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
// El mensaje: saltos de línea normalizados, sin líneas en blanco de más ni espacios al final.
const ccMensaje = (s: any) => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
// Qué le falta al correo para poder salir. '' si está bien.
function ccValida(asunto: any, mensaje: any) {
  const a = ccAsunto(asunto), m = ccMensaje(mensaje);
  if (a.length < 4) return 'Falta el asunto.';
  if (a.length > CC_ASUNTO_MAX) return 'El asunto es demasiado largo (máximo ' + CC_ASUNTO_MAX + ' letras).';
  if (m.length < 20) return 'Falta el mensaje.';
  if (m.length > CC_MENSAJE_MAX) return 'El mensaje es demasiado largo (máximo ' + CC_MENSAJE_MAX + ' letras).';
  return '';
}
const CC_ESC: any = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ccEsc = (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c: any) => CC_ESC[c]);
// El mensaje en párrafos: una línea en blanco separa párrafos; un salto suelto, baja de línea.
function ccParrafos(mensaje: any) {
  return ccMensaje(mensaje).split(/\n\n+/).map((p: any) => p.split('\n').map(ccEsc).join('<br>'));
}
// Por qué NO se le escribe a un cliente. '' si se le escribe.
//   c = { email, sin_correos }; ya = { ids: {id: true}, emails: {email: true} } con lo ya enviado de este asunto
//   (y lo que va saliendo en esta misma tanda).
function ccMotivoFuera(c: any, ya: any) {
  if (!c) return 'no_existe';
  if (!ccEsEmail(c.email)) return 'sin_email';
  if (c.sin_correos === true) return 'baja';
  const e = String(c.email).trim().toLowerCase();
  if (ya && ((ya.ids && ya.ids[c.id]) || (ya.emails && ya.emails[e]))) return 'ya_enviado';
  return '';
}
const CC_MOTIVO_TXT: any = {
  no_existe: 'la ficha ya no existe', sin_email: 'no tiene email en su ficha', baja: 'pidió no recibir correos',
  ya_enviado: 'ya recibió este correo',
};
// La cabecera: el logo de siempre o, si se pide, el de Navidad, con gorro y nieve (Enzo, 23-12-2026:
// «al logo de Sysefen ponle un gorrito navideño y algo de nieve»). El de Navidad va algo más ancho:
// lleva el gorro y los copos alrededor, y al ancho de siempre no se verían.
const CC_LOGO = { archivo: 'logo-email.png', ancho: 150, tope: 60 };
const CC_LOGO_NAVIDAD = { archivo: 'logo-email-navidad.png', ancho: 210, tope: 80 };
const ccLogo = (navidad: any) => (navidad === true ? CC_LOGO_NAVIDAD : CC_LOGO);
const CC_DESPEDIDA = 'Un saludo,\nEl equipo de Sysefen';
const CC_BAJA = 'Si prefiere no recibir más correos como este, responda a este mensaje y dejaremos de escribirle.';
const CC_BAJA_SIN_BUZON = 'Si prefiere no recibir más correos como este, llámenos al ';
// El correo en texto llano.
function ccTexto(nombre: any, mensaje: any, tel: any, hayBuzon: any) {
  return 'Hola ' + String(nombre || '').trim() + ':\n\n' + ccMensaje(mensaje) + '\n\n' + CC_DESPEDIDA + '\nSysefen · Eficiencia Energética · ' + tel +
    '\n\n(' + (hayBuzon ? CC_BAJA : CC_BAJA_SIN_BUZON + tel + ' y dejaremos de escribirle.') + ')';
}
// --- PURO: fin (correo a clientes) ---

// --- Plantilla: el mismo marco que los avisos de cita ---------------------------
const COLOR = {
  tinta: '#14170f', verde: '#206028', papel: '#f5f4ef',
  suave: '#6b6d66', linea: '#e6e4dc', blanco: '#ffffff',
};
const FUENTE = "'Helvetica Neue',Helvetica,Arial,sans-serif";

function correoHTML(nombre: string, asunto: string, mensaje: string, hayBuzon: boolean, navidad = false) {
  const logo = ccLogo(navidad);
  const parrafos = ccParrafos(mensaje)
    .map((p: string) => `<p style="margin:0 0 18px;font-size:15px;line-height:23px;color:${COLOR.tinta};">${p}</p>`).join('');
  const baja = hayBuzon ? ccEsc(CC_BAJA) : ccEsc(CC_BAJA_SIN_BUZON) + ccEsc(TEL) + ' y dejaremos de escribirle.';
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${ccEsc(asunto)}</title></head>
<body style="margin:0;padding:0;background:${COLOR.papel};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${ccEsc(ccMensaje(mensaje).split('\n')[0].slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLOR.papel};">
  <tr><td align="center" style="padding:28px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${COLOR.blanco};border-radius:16px;overflow:hidden;">
      <tr><td style="height:5px;background:${COLOR.verde};font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:26px 32px 18px;border-bottom:1px solid ${COLOR.linea};">
        <img src="${ccEsc(APP_URL + logo.archivo)}" width="${logo.ancho}" alt="Sysefen" style="display:block;width:${logo.ancho}px;max-width:${logo.tope}%;height:auto;border:0;">
      </td></tr>
      <tr><td style="padding:28px 32px 8px;font-family:${FUENTE};color:${COLOR.tinta};">
        <h1 style="margin:0 0 16px;font-size:24px;line-height:30px;font-weight:700;color:${COLOR.tinta};">${ccEsc('Hola, ' + nombre)}</h1>
        ${parrafos}
        <p style="margin:0 0 6px;font-size:15px;line-height:23px;color:${COLOR.tinta};">Un saludo,<br><strong>El equipo de Sysefen</strong></p>
        <p style="margin:14px 0 0;font-size:14px;line-height:22px;color:${COLOR.suave};">Teléfono: <a href="${TEL_LINK}" style="color:${COLOR.verde};text-decoration:none;font-weight:700;">${ccEsc(TEL)}</a></p>
      </td></tr>
      <tr><td style="padding:22px 32px 28px;font-family:${FUENTE};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${COLOR.linea};">
          <tr><td style="padding-top:18px;font-size:13px;line-height:20px;color:${COLOR.tinta};"><strong>Sysefen</strong> · Eficiencia Energética</td></tr>
          <tr><td style="padding-top:6px;font-size:12px;line-height:18px;color:${COLOR.suave};">${baja}</td></tr>
        </table>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  // --- quién llama ---------------------------------------------------------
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
  const { data: yo } = await sb.from('empleados').select('id, nombre, rol, email, email_avisos, activo').eq('user_id', user.id).maybeSingle();
  if (!yo || yo.activo === false || !['presupuestos', 'admin'].includes(String(yo.rol))) {
    return json({ error: 'Solo Presupuestos y Administración escriben a los clientes.' }, 403);
  }

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* cuerpo vacío */ }
  const asunto = ccAsunto(b.asunto), mensaje = ccMensaje(b.mensaje);
  const falta = ccValida(asunto, mensaje);
  if (falta) return json({ error: falta }, 400);
  const soloVer = b.solo_ver === true;
  const prueba = b.prueba === true;
  const navidad = b.navidad === true;   // la cabecera con el logo de Navidad

  const RESEND = Deno.env.get('RESEND_API_KEY') || '';
  if (!soloVer && !RESEND) return json({ error: 'Falta el secreto RESEND_API_KEY.' }, 500);

  // De quién sale y a quién se contesta: el buzón de contacto, si está puesto.
  let buzon = '';
  try { const { data: aj } = await sb.from('ajustes').select('valor').eq('clave', 'correo_respuestas').maybeSingle(); const v = String(aj?.valor || '').trim(); if (ccEsEmail(v)) buzon = v; } catch (_) { /* sin ajuste */ }
  const mandar = async (para: string, nombre: string) => {
    const cuerpo = Object.assign(
      { to: [para], subject: asunto, text: ccTexto(nombre, mensaje, TEL, !!buzon), html: correoHTML(nombre, asunto, mensaje, !!buzon, navidad) },
      buzon ? { reply_to: buzon } : {});
    const enviar = (from: string) => fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ from }, cuerpo)),
    });
    const de = remitenteCliente(buzon);
    let r = await enviar(de || REMITENTE);
    // Si Resend no acepta el buzón como remitente, sale del de siempre: mejor que no salir.
    if (!r.ok && de && (r.status === 403 || r.status === 422)) r = await enviar(REMITENTE);
    // Demasiado deprisa: se espera un momento y se prueba una vez más.
    if (r.status === 429) { await espera(1500); r = await enviar(de || REMITENTE); }
    if (!r.ok) throw new Error('Resend ' + r.status + ': ' + (await r.text()).slice(0, 200));
  };

  // --- la prueba: una copia a quien la pide --------------------------------
  if (prueba) {
    const mio = ccEsEmail(yo.email_avisos) ? String(yo.email_avisos).trim() : ccEsEmail(yo.email) ? String(yo.email).trim() : '';
    if (!mio) return json({ error: 'No tienes un correo de avisos en tu ficha: pídele a Administración que te lo ponga.' }, 400);
    try { await mandar(mio, String(b.nombre_prueba || 'Nombre del cliente').slice(0, 80)); }
    catch (e) { return json({ error: (e as Error).message }, 502); }
    return json({ prueba: true, para: mio });
  }

  // --- a quién -------------------------------------------------------------
  const ids = Array.isArray(b.cliente_ids) ? [...new Set(b.cliente_ids.filter((x) => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x as string)) as string[])] : [];
  if (!ids.length) return json({ error: 'No hay ningún cliente a quien escribir.' }, 400);
  if (ids.length > CC_MAX_TANDA && !soloVer) return json({ error: 'Como mucho ' + CC_MAX_TANDA + ' clientes por tanda.' }, 400);
  if (ids.length > 500) return json({ error: 'Demasiados clientes de una vez.' }, 400);

  const { data: clientes, error: errC } = await sb.from('clientes_cache').select('id, nombre, email, sin_correos').in('id', ids);
  if (errC) return json({ error: errC.message }, 500);
  // Lo ya enviado con este asunto: a ese cliente o a esa misma dirección.
  const { data: previos, error: errP } = await sb.from('correos_clientes').select('cliente_id, email').eq('asunto', asunto).eq('estado', 'enviado');
  if (errP) return json({ error: errP.message + ' (¿falta sql/etapa157?)' }, 500);
  const ya = { ids: {} as Record<string, boolean>, emails: {} as Record<string, boolean> };
  for (const p of previos || []) { ya.ids[String(p.cliente_id)] = true; ya.emails[String(p.email || '').trim().toLowerCase()] = true; }

  const porId = new Map((clientes || []).map((c) => [String(c.id), c]));
  const enviados: string[] = [], fuera: { id: string; motivo: string; texto: string }[] = [], errores: { id: string; error: string }[] = [];
  const avisos: string[] = [];
  let primero = true;
  for (const id of ids) {
    const c = porId.get(id);
    const motivo = ccMotivoFuera(c, ya);
    if (motivo) { fuera.push({ id, motivo, texto: CC_MOTIVO_TXT[motivo] || motivo }); continue; }
    const email = String(c!.email).trim();
    // Se apunta ya como hecho para que dos fichas con la misma dirección no reciban dos.
    ya.ids[id] = true; ya.emails[email.toLowerCase()] = true;
    if (soloVer) { enviados.push(id); continue; }
    // Resend admite pocos correos por segundo: se va despacio.
    if (!primero) await espera(600);
    primero = false;
    try {
      await mandar(email, String(c!.nombre || '').trim() || 'cliente');
      enviados.push(id);
      // Si el apunte no se guarda, el correo ya ha salido: se dice, porque sin apunte se podría repetir.
      const { error: errI } = await sb.from('correos_clientes').insert({ cliente_id: id, email, asunto, mensaje, estado: 'enviado', enviado_por: yo.id });
      if (errI) avisos.push('El correo salió pero no quedó apuntado (' + errI.message + ').');
      try { await sb.from('cliente_bitacora').insert({ cliente_id: id, tipo: 'email', texto: 'Correo enviado: «' + asunto + '»', por: yo.id }); } catch (_) { /* sin bitácora no pasa nada */ }
    } catch (e) {
      const msg = (e as Error).message;
      errores.push({ id, error: msg });
      delete ya.ids[id]; delete ya.emails[email.toLowerCase()];
      try { await sb.from('correos_clientes').insert({ cliente_id: id, email, asunto, mensaje, estado: 'error', error: msg.slice(0, 300), enviado_por: yo.id }); } catch (_) { /* nada */ }
    }
  }

  return json({ solo_ver: soloVer || undefined, enviados, fuera, errores, avisos });
});
