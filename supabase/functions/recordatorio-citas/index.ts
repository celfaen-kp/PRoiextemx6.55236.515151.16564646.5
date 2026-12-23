// =============================================================================
// Sysefen · Edge Function `recordatorio-citas`
//
// La llama una tarea programada cada 10 minutos (sql/etapa23b_aviso_citas_cron.sql).
// En cada pasada busca las citas pendientes que empiezan en las PRÓXIMAS 24 HORAS
// y todavía no se han avisado, y manda por correo, desde noreply@sysefen.com:
//   - a cada CLIENTE con email, un recordatorio de su cita;
//   - a cada TÉCNICO con "email para avisos", la lista de sus próximas citas.
// Así el aviso sale 24 h antes, y si la cita se crea con menos de 24 h de
// margen, sale en la siguiente pasada (en pocos minutos).
// Cada cita se marca con aviso_enviado_at para no avisar dos veces. Si en la
// app se cambia la hora de la cita, se borra esa marca y vuelve a avisarse.
//
// SECRETOS (Supabase → Edge Functions → Secrets). Nunca en el código ni en Git:
//   RESEND_API_KEY   la misma que usa enviar-parte
//   AVISOS_CLAVE     contraseña larga inventada; la misma va en la tarea cron
//
// DESPLIEGUE: "Verify JWT" DESACTIVADO. La protege la cabecera `x-clave`.
//
// USO (POST con JSON):
//   {}                            avisa de las citas de las próximas 24 horas
//   { "solo_ver": true }          dice a quién escribiría, sin enviar nada
//   { "fecha": "2026-09-20" }     en vez de las próximas 24 h, ese día entero (pruebas)
//   { "resumen_dia": true }       resumen de MAÑANA a cada persona de presupuestos
//   { "cita_id": "uuid" }         avisa de ESA cita (nueva, cambiada o anulada)
//   { "cita_id": "uuid", "otra_vez": true }   la vuelve a avisar aunque ya se hiciera
// Además, en cada pasada normal confirma por correo las citas nuevas (las que
// empiezan dentro de más de 24 h y aún no tienen confirmacion_enviada_at).
//   { "resumen_dia": true, "fecha": "2026-09-20" }   resumen de ese día (pruebas)
//   { "planificacion_manana": true }   a cada persona, a qué obra va MAÑANA
//                                      (sql/etapa60); a los comerciales, quién
//                                      no tiene obra y qué obras no tienen a nadie
//   { "planificacion_manana": true, "fecha": "2026-10-03" }   la de ese día (pruebas)
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const ZONA = 'Europe/Madrid';
const REMITENTE = 'Sysefen <noreply@sysefen.com>';
const APP_URL = 'https://celfaen-kp.github.io/PRoiextemx6.55236.515151.16564646.5/';
const LOGO_URL = APP_URL + 'logo-email.png';
// Enlace de «ver y aceptar» del cliente: el mismo que manda presupuesto-cliente.
const FIRMA_URL = (Deno.env.get('FIRMA_URL') || (APP_URL + 'firmar.html')).replace(/\/$/, '');
const enlaceFirma = (t: string) => (FIRMA_URL.endsWith('.html') ? FIRMA_URL : FIRMA_URL + '/') + '?t=' + encodeURIComponent(t);
const TEL = '+34 696 284 058';
const TEL_LINK = 'tel:+34696284058';
const CATEGORIAS: Record<string, string> = {
  aerotermia: 'aerotermia',
  solar: 'paneles solares',
  electricidad: 'electricidad',
  aire_acondicionado: 'aire acondicionado',
};

// CORS: la llama también la app desde el navegador (avisar de UNA cita al
// crearla, cambiarla o anularla). Sin esto el navegador cortaba la llamada
// en el preflight y la app creía que la función no estaba subida; el aviso
// acababa saliendo, pero minutos después, por la tarea programada.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-clave',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const esEmail = (s: unknown) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
// --- PURO: inicio (remitente del aviso) ---
// Igual que en presupuesto-cliente. De quién sale lo que se le manda al cliente por su presupuesto (Enzo, 18-12-2026: «¿por qué
// los correos de respuesta de los presupuestos se siguen respondiendo al que lo mandó? ¿Se
// puede mandar directamente de contacto?»). Si hay buzón de respuestas (ajustes.correo_respuestas,
// sql/etapa147) y es del dominio desde el que ya mandamos, el correo sale de ese buzón; si no,
// del noreply de siempre. Un buzón de otro dominio no puede ser remitente: Resend lo rechazaría.
const DOMINIO_REMITENTE = 'sysefen.com';
// deno-lint-ignore no-explicit-any
function remitenteCliente(buzon: any) {
  const b = String(buzon == null ? '' : buzon).trim().toLowerCase();
  return /^[^\s@<>"',;]+@[^\s@<>"',;]+$/.test(b) && b.split('@')[1] === DOMINIO_REMITENTE ? 'Sysefen <' + b + '>' : '';
}
// --- PURO: fin (remitente del aviso) ---
// --- PURO: inicio (idioma de la cita) ---
// Los correos de la cita AL CLIENTE, en su idioma (Enzo, 23-12-2026: «quiero enviar los correos de
// las citas en otros idiomas; las modificaciones y la cancelación deben ir en el idioma en que se
// envió el primero… y a los técnicos, que nos lleguen en español»). El idioma se guarda en la cita
// al crearla (citas.idioma, sql/etapa156) y de ahí lo leen la confirmación, el cambio, el
// recordatorio del día antes, la anulación y el archivo de calendario (`cita-ics`, que lleva una
// copia corta de estos textos). Lo de quien va no pasa por aquí: sigue en español.
// Traducidos por Claude, sin revisar por un hablante. En español dicen lo mismo que decían.
// JavaScript llano: pruebas/cita-idiomas.js carga este trozo tal cual (le quita el tipo).
const IDIOMAS_CITA = ['es', 'en', 'ca', 'de'];
const NOMBRE_IDIOMA_CITA: any = { es: 'español', en: 'inglés', ca: 'catalán', de: 'alemán' };
const ZONA_CITA = 'Europe/Madrid';
function idiomaCita(x: any) {
  const k = String(x == null ? '' : x).trim().toLowerCase();
  return IDIOMAS_CITA.indexOf(k) >= 0 ? k : 'es';
}
const mayusCita = (s: any) => { const t = String(s || ''); return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
// En catalán, «de» se apostrofa delante de vocal o hache: d'abril, d'electricitat.
const deCa = (s: any) => (/^[aeiouàèéíòóúh]/i.test(String(s || '')) ? "d'" : 'de ') + s;
const MARCA_CITA = 'Sysefen · Eficiencia Energética';

const TXT_CITA: any = {
  es: {
    cats: { aerotermia: 'aerotermia', solar: 'paneles solares', electricidad: 'electricidad', aire_acondicionado: 'aire acondicionado' },
    y: ' y ',
    motivo: (l: any) => 'instalación de ' + l,
    para: (m: any) => (m ? ' para la ' + m : ' con Sysefen'),
    dias: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    meses: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    fecha: (w: any, d: any, m: any) => w + ', ' + d + ' de ' + m,
    hoy: 'hoy', manana: 'mañana',
    aLas: (h: any) => 'a las ' + h,
    dur: { una: '1 hora', horas: ' horas', h: ' h ', min: ' min', minutos: ' minutos' },
    rotulo: { nueva: 'Cita confirmada', cambio: 'Cambio de cita', anulada: 'Cita anulada', recordatorio: 'Recordatorio de cita' },
    asuntoPara: (m: any) => ' para la ' + m,
    asuntoRecordatorio: (m: any) => (m ? 'Su cita para la ' + m : 'Recordatorio de su cita con Sysefen'),
    hola: (n: any) => 'Hola ' + n + ':',
    holaTitulo: (n: any) => 'Hola, ' + n,
    tAnulada: (p: any, dia: any, h: any, tel: any) => 'Le informamos de que su cita' + p + ' del ' + dia + ' a las ' + h + ' ha quedado anulada. Disculpe las molestias.\n\nSi desea concertar una nueva cita, puede llamarnos al ' + tel + '.',
    tCambio: (p: any) => 'Le informamos de que su cita' + p + ' ha cambiado de día y hora.',
    tAntes: (dia: any, h: any) => 'Antes era: ' + dia + ', a las ' + h + '.',
    tQueda: (dia: any, h: any, dnd: any) => 'Queda así: ' + dia + ', a las ' + h + (dnd ? ', en ' + dnd : '') + '.',
    tNueva: (p: any, dia: any, h: any, dnd: any) => 'Hemos agendado su cita' + p + ': ' + dia + ', a las ' + h + (dnd ? ', en ' + dnd : '') + '.',
    tRecordaremos: 'Le enviaremos un recordatorio el día antes.',
    tRecordatorio: (p: any, dia: any, h: any, dnd: any) => 'Le recordamos su cita' + p + ': ' + dia + ', a las ' + h + (dnd ? ', en ' + dnd : '') + '.',
    tCambiar: (tel: any) => 'Si usted lo desea, puede cambiar su cita contactando con nosotros en el ' + tel + '.',
    atendera: (n: any) => 'Le atenderá ' + n + '.',
    despedida: 'Un saludo,',
    pAnulada: (p: any) => 'Le informamos de que su cita' + p + ' ha quedado anulada. Disculpe las molestias.',
    pNueva: (p: any) => 'Hemos agendado su cita' + p + '. Le enviaremos un recordatorio el día antes.',
    pCambio: (p: any) => 'Le informamos de que su cita' + p + ' ha cambiado de día y hora. Queda así:',
    pRecordatorio: (p: any) => 'Le recordamos su cita' + p + '.',
    estaba: 'Estaba prevista', nuevaFecha: 'Nueva fecha', suCita: 'Su cita', horas: 'horas',
    lAntes: 'Antes era', lDireccion: 'Dirección', lMotivo: 'Motivo', lAtendera: 'Le atenderá', lDuracion: 'Duración aprox.',
    bAnadir: 'Añadir a mi calendario', bQuitar: 'Quitarla de mi calendario',
    cNueva: 'Si desea concertar una nueva cita, puede llamarnos al',
    cCambiar: 'Si usted lo desea, puede cambiar su cita contactando con nosotros en el',
    pieResponda: 'Si necesita cualquier cosa, puede responder a este correo.',
    pieNoResponda: 'Este correo se envía automáticamente. Por favor, no responda a esta dirección.',
  },
  en: {
    cats: { aerotermia: 'aerothermal heat pump', solar: 'solar panels', electricidad: 'electrical work', aire_acondicionado: 'air conditioning' },
    y: ' and ',
    motivo: (l: any) => 'installation of ' + l,
    para: (m: any) => (m ? ' for the ' + m : ' with Sysefen'),
    dias: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    meses: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    fecha: (w: any, d: any, m: any) => w + ' ' + d + ' ' + m,
    hoy: 'today', manana: 'tomorrow',
    aLas: (h: any) => 'at ' + h,
    dur: { una: '1 hour', horas: ' hours', h: ' h ', min: ' min', minutos: ' minutes' },
    rotulo: { nueva: 'Appointment confirmed', cambio: 'Appointment changed', anulada: 'Appointment cancelled', recordatorio: 'Appointment reminder' },
    asuntoPara: (m: any) => ' for the ' + m,
    asuntoRecordatorio: (m: any) => (m ? 'Your appointment for the ' + m : 'Reminder of your appointment with Sysefen'),
    hola: (n: any) => 'Hello ' + n + ',',
    holaTitulo: (n: any) => 'Hello, ' + n,
    tAnulada: (p: any, dia: any, h: any, tel: any) => 'We are writing to let you know that your appointment' + p + ' on ' + dia + ' at ' + h + ' has been cancelled. We apologise for the inconvenience.\n\nIf you would like to arrange a new appointment, you can call us on ' + tel + '.',
    tCambio: (p: any) => 'We are writing to let you know that the day and time of your appointment' + p + ' have changed.',
    tAntes: (dia: any, h: any) => 'Previous date: ' + dia + ' at ' + h + '.',
    tQueda: (dia: any, h: any, dnd: any) => 'New date: ' + dia + ' at ' + h + (dnd ? ', at ' + dnd : '') + '.',
    tNueva: (p: any, dia: any, h: any, dnd: any) => 'We have scheduled your appointment' + p + ': ' + dia + ' at ' + h + (dnd ? ', at ' + dnd : '') + '.',
    tRecordaremos: 'We will send you a reminder the day before.',
    tRecordatorio: (p: any, dia: any, h: any, dnd: any) => 'This is a reminder of your appointment' + p + ': ' + dia + ' at ' + h + (dnd ? ', at ' + dnd : '') + '.',
    tCambiar: (tel: any) => 'If you wish, you can change your appointment by contacting us on ' + tel + '.',
    atendera: (n: any) => n + ' will be assisting you.',
    despedida: 'Kind regards,',
    pAnulada: (p: any) => 'We are writing to let you know that your appointment' + p + ' has been cancelled. We apologise for the inconvenience.',
    pNueva: (p: any) => 'We have scheduled your appointment' + p + '. We will send you a reminder the day before.',
    pCambio: (p: any) => 'We are writing to let you know that the day and time of your appointment' + p + ' have changed. The new details are:',
    pRecordatorio: (p: any) => 'This is a reminder of your appointment' + p + '.',
    estaba: 'Was scheduled for', nuevaFecha: 'New date', suCita: 'Your appointment', horas: 'hrs',
    lAntes: 'Previously', lDireccion: 'Address', lMotivo: 'Reason', lAtendera: 'Assisted by', lDuracion: 'Approx. duration',
    bAnadir: 'Add to my calendar', bQuitar: 'Remove from my calendar',
    cNueva: 'If you would like to arrange a new appointment, you can call us on',
    cCambiar: 'If you wish, you can change your appointment by contacting us on',
    pieResponda: 'If you need anything, you can reply to this email.',
    pieNoResponda: 'This email is sent automatically. Please do not reply to this address.',
  },
  ca: {
    cats: { aerotermia: 'aerotèrmia', solar: 'plaques solars', electricidad: 'electricitat', aire_acondicionado: 'aire condicionat' },
    y: ' i ',
    motivo: (l: any) => 'instal·lació ' + deCa(l),
    para: (m: any) => (m ? ' per a la ' + m : ' amb Sysefen'),
    dias: ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'],
    meses: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
    fecha: (w: any, d: any, m: any) => w + ', ' + d + ' ' + deCa(m),
    hoy: 'avui', manana: 'demà',
    aLas: (h: any) => 'a les ' + h,
    dur: { una: '1 hora', horas: ' hores', h: ' h ', min: ' min', minutos: ' minuts' },
    rotulo: { nueva: 'Cita confirmada', cambio: 'Canvi de cita', anulada: 'Cita anul·lada', recordatorio: 'Recordatori de cita' },
    asuntoPara: (m: any) => ' per a la ' + m,
    asuntoRecordatorio: (m: any) => (m ? 'La seva cita per a la ' + m : 'Recordatori de la seva cita amb Sysefen'),
    hola: (n: any) => 'Hola ' + n + ':',
    holaTitulo: (n: any) => 'Hola, ' + n,
    tAnulada: (p: any, dia: any, h: any, tel: any) => "L'informem que la seva cita" + p + ' del ' + dia + ' a les ' + h + ' ha quedat anul·lada. Disculpi les molèsties.\n\nSi vol concertar una nova cita, ens pot trucar al ' + tel + '.',
    tCambio: (p: any) => "L'informem que la seva cita" + p + ' ha canviat de dia i hora.',
    tAntes: (dia: any, h: any) => 'Abans era: ' + dia + ', a les ' + h + '.',
    tQueda: (dia: any, h: any, dnd: any) => 'Queda així: ' + dia + ', a les ' + h + (dnd ? ', a ' + dnd : '') + '.',
    tNueva: (p: any, dia: any, h: any, dnd: any) => 'Hem agendat la seva cita' + p + ': ' + dia + ', a les ' + h + (dnd ? ', a ' + dnd : '') + '.',
    tRecordaremos: 'Li enviarem un recordatori el dia abans.',
    tRecordatorio: (p: any, dia: any, h: any, dnd: any) => 'Li recordem la seva cita' + p + ': ' + dia + ', a les ' + h + (dnd ? ', a ' + dnd : '') + '.',
    tCambiar: (tel: any) => 'Si ho desitja, pot canviar la seva cita contactant amb nosaltres al ' + tel + '.',
    atendera: (n: any) => "L'atendrà " + n + '.',
    despedida: 'Una salutació,',
    pAnulada: (p: any) => "L'informem que la seva cita" + p + ' ha quedat anul·lada. Disculpi les molèsties.',
    pNueva: (p: any) => 'Hem agendat la seva cita' + p + '. Li enviarem un recordatori el dia abans.',
    pCambio: (p: any) => "L'informem que la seva cita" + p + ' ha canviat de dia i hora. Queda així:',
    pRecordatorio: (p: any) => 'Li recordem la seva cita' + p + '.',
    estaba: 'Estava prevista', nuevaFecha: 'Nova data', suCita: 'La seva cita', horas: 'hores',
    lAntes: 'Abans era', lDireccion: 'Adreça', lMotivo: 'Motiu', lAtendera: "L'atendrà", lDuracion: 'Durada aprox.',
    bAnadir: 'Afegir al meu calendari', bQuitar: 'Treure-la del meu calendari',
    cNueva: 'Si vol concertar una nova cita, ens pot trucar al',
    cCambiar: 'Si ho desitja, pot canviar la seva cita contactant amb nosaltres al',
    pieResponda: 'Si necessita qualsevol cosa, pot respondre a aquest correu.',
    pieNoResponda: "Aquest correu s'envia automàticament. Si us plau, no respongui a aquesta adreça.",
  },
  de: {
    cats: { aerotermia: 'Wärmepumpe (Aerothermie)', solar: 'Photovoltaik', electricidad: 'Elektroinstallation', aire_acondicionado: 'Klimaanlage' },
    y: ' und ',
    motivo: (l: any) => l,
    para: (m: any) => (m ? ' zum Thema ' + m : ' mit Sysefen'),
    dias: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
    meses: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    fecha: (w: any, d: any, m: any) => w + ', ' + d + '. ' + m,
    hoy: 'heute', manana: 'morgen',
    aLas: (h: any) => 'um ' + h + ' Uhr',
    dur: { una: '1 Stunde', horas: ' Stunden', h: ' Std. ', min: ' Min.', minutos: ' Minuten' },
    rotulo: { nueva: 'Termin bestätigt', cambio: 'Terminänderung', anulada: 'Termin abgesagt', recordatorio: 'Terminerinnerung' },
    asuntoPara: (m: any) => ': ' + m,
    asuntoRecordatorio: (m: any) => (m ? 'Ihr Termin zum Thema ' + m : 'Erinnerung an Ihren Termin mit Sysefen'),
    hola: (n: any) => 'Guten Tag ' + n + ',',
    holaTitulo: (n: any) => 'Guten Tag, ' + n,
    tAnulada: (p: any, dia: any, h: any, tel: any) => 'wir möchten Sie darüber informieren, dass Ihr Termin' + p + ' am ' + dia + ' um ' + h + ' Uhr abgesagt wurde. Wir bitten um Entschuldigung für die Unannehmlichkeiten.\n\nWenn Sie einen neuen Termin vereinbaren möchten, erreichen Sie uns telefonisch unter ' + tel + '.',
    tCambio: (p: any) => 'wir möchten Sie darüber informieren, dass sich Tag und Uhrzeit Ihres Termins' + p + ' geändert haben.',
    tAntes: (dia: any, h: any) => 'Bisher: ' + dia + ', um ' + h + ' Uhr.',
    tQueda: (dia: any, h: any, dnd: any) => 'Neu: ' + dia + ', um ' + h + ' Uhr' + (dnd ? ', ' + dnd : '') + '.',
    tNueva: (p: any, dia: any, h: any, dnd: any) => 'wir haben Ihren Termin' + p + ' eingetragen: ' + dia + ', um ' + h + ' Uhr' + (dnd ? ', ' + dnd : '') + '.',
    tRecordaremos: 'Am Vortag senden wir Ihnen eine Erinnerung.',
    tRecordatorio: (p: any, dia: any, h: any, dnd: any) => 'wir erinnern Sie an Ihren Termin' + p + ': ' + dia + ', um ' + h + ' Uhr' + (dnd ? ', ' + dnd : '') + '.',
    tCambiar: (tel: any) => 'Wenn Sie möchten, können Sie Ihren Termin ändern, indem Sie uns unter ' + tel + ' kontaktieren.',
    atendera: (n: any) => 'Ihr Kontakt vor Ort: ' + n + '.',
    despedida: 'Mit freundlichen Grüßen',
    pAnulada: (p: any) => 'Wir möchten Sie darüber informieren, dass Ihr Termin' + p + ' abgesagt wurde. Wir bitten um Entschuldigung für die Unannehmlichkeiten.',
    pNueva: (p: any) => 'Wir haben Ihren Termin' + p + ' eingetragen. Am Vortag senden wir Ihnen eine Erinnerung.',
    pCambio: (p: any) => 'Wir möchten Sie darüber informieren, dass sich Tag und Uhrzeit Ihres Termins' + p + ' geändert haben. Der neue Termin:',
    pRecordatorio: (p: any) => 'Wir erinnern Sie an Ihren Termin' + p + '.',
    estaba: 'War geplant für', nuevaFecha: 'Neuer Termin', suCita: 'Ihr Termin', horas: 'Uhr',
    lAntes: 'Bisher', lDireccion: 'Adresse', lMotivo: 'Thema', lAtendera: 'Kontakt vor Ort', lDuracion: 'Dauer ca.',
    bAnadir: 'Zu meinem Kalender hinzufügen', bQuitar: 'Aus meinem Kalender entfernen',
    cNueva: 'Wenn Sie einen neuen Termin vereinbaren möchten, erreichen Sie uns telefonisch unter',
    cCambiar: 'Wenn Sie möchten, können Sie Ihren Termin ändern. Sie erreichen uns unter',
    pieResponda: 'Wenn Sie etwas benötigen, können Sie auf diese E-Mail antworten.',
    pieNoResponda: 'Diese E-Mail wird automatisch versendet. Bitte antworten Sie nicht an diese Adresse.',
  },
};

// «paneles solares y electricidad», en el idioma de la cita. Una categoría que no esté en la lista sale tal cual.
function categoriasCita(cats: any, idioma: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  const n = (Array.isArray(cats) ? cats : []).map((c: any) => T.cats[c] || String(c));
  return n.length <= 1 ? (n[0] || '') : n.slice(0, -1).join(', ') + T.y + n[n.length - 1];
}
// El motivo, como va en la frase y en la fila «Motivo»: «instalación de paneles solares». Sin categorías, nada.
function motivoCita(cats: any, idioma: any) {
  const l = categoriasCita(cats, idioma);
  return l ? TXT_CITA[idiomaCita(idioma)].motivo(l) : '';
}
// El día en hora de Mallorca, escrito a mano para que no dependa de lo que traiga el servidor:
// «miércoles, 16 de septiembre», «Wednesday 16 September», «dimecres, 16 de setembre», «Mittwoch, 16. September».
function diaLargoCita(iso: any, idioma: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_CITA }).format(new Date(iso));
  const p = ymd.split('-');
  const w = new Date(ymd + 'T12:00:00Z').getUTCDay();
  return T.fecha(T.dias[w], Number(p[2]), T.meses[Number(p[1]) - 1]);
}
const diaZonaCita = (d: any) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_CITA }).format(d);
// «hoy», «mañana, miércoles, 16 de septiembre» o el día.
function cuandoCita(iso: any, ahora: any, idioma: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  const dia = diaZonaCita(new Date(iso));
  if (dia === diaZonaCita(ahora)) return T.hoy;
  if (dia === diaZonaCita(new Date(ahora.getTime() + 24 * 3600 * 1000))) return T.manana + ', ' + diaLargoCita(iso, idioma);
  return diaLargoCita(iso, idioma);
}
// Para el asunto y la etiqueta: «hoy», «mañana» o el día.
function cuandoCortoCita(iso: any, ahora: any, idioma: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  const c = cuandoCita(iso, ahora, idioma);
  return c.indexOf(T.manana + ',') === 0 ? T.manana : c;
}
function duracionCita(min: any, idioma: any) {
  const D = TXT_CITA[idiomaCita(idioma)].dur;
  const m = Number(min) || 60;
  if (m < 60) return m + D.minutos;
  if (m % 60) return Math.floor(m / 60) + D.h + (m % 60) + D.min;
  return m === 60 ? D.una : (m / 60) + D.horas;
}
// tipo: 'nueva' | 'cambio' | 'anulada' | 'recordatorio'. x = { motivo, cuando, hora }
function asuntoCitaCliente(idioma: any, tipo: any, x: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  const cabeza = tipo === 'recordatorio'
    ? T.asuntoRecordatorio(x.motivo)
    : T.rotulo[tipo] + (x.motivo && tipo !== 'anulada' ? T.asuntoPara(x.motivo) : '');
  return cabeza + ' · ' + x.cuando + ' ' + T.aLas(x.hora);
}
// El correo en texto llano. x = { nombre, motivo, dia, hora, donde, tecnico, antesDia, antesHora, tel, pie }
function textoCitaCliente(idioma: any, tipo: any, x: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  const p = T.para(x.motivo);
  const tec = x.tecnico ? '\n' + T.atendera(x.tecnico) : '';
  let cuerpo = '';
  if (tipo === 'anulada') cuerpo = T.tAnulada(p, x.dia, x.hora, x.tel);
  else if (tipo === 'cambio') {
    cuerpo = T.tCambio(p) + '\n' + (x.antesDia ? T.tAntes(x.antesDia, x.antesHora) + '\n' : '') +
      T.tQueda(x.dia, x.hora, x.donde) + tec + '\n\n' + T.tCambiar(x.tel);
  } else if (tipo === 'nueva') {
    cuerpo = T.tNueva(p, x.dia, x.hora, x.donde) + tec + '\n\n' + T.tRecordaremos + '\n' + T.tCambiar(x.tel);
  } else cuerpo = T.tRecordatorio(p, x.dia, x.hora, x.donde) + tec + '\n\n' + T.tCambiar(x.tel);
  return T.hola(x.nombre) + '\n\n' + cuerpo + '\n\n' + T.despedida + '\n' + MARCA_CITA + '\n\n(' + x.pie + ')';
}
// El pie: si hay buzón al que contestar (contacto), lo dice; si no, pide que no se responda.
function pieCita(idioma: any, hayBuzon: any) {
  const T = TXT_CITA[idiomaCita(idioma)];
  return hayBuzon ? T.pieResponda : T.pieNoResponda;
}
// --- PURO: fin (idioma de la cita) ---
// El pie de los correos de cita al cliente: si hay buzón al que contestar (contacto), lo dice;
// si no, pide que no se responda. Se decide al empezar cada llamada, con el ajuste; el texto,
// en el idioma de la cita (pieCita).
let hayBuzonCli = false;

function mismaClave(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

// Fecha YYYY-MM-DD en hora de Mallorca.
const fechaEnZona = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(d);

// Desfase de Mallorca ese día ("+02:00" en verano, "+01:00" en invierno).
function desfase(fecha: string) {
  const d = new Date(fecha + 'T12:00:00Z');
  const txt = d.toLocaleString('en-US', { timeZone: ZONA, timeZoneName: 'longOffset' });
  const m = txt.match(/GMT([+-]\d{2}:\d{2})/);
  return m ? m[1] : '+01:00';
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' });
const diaLargo = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' });

// Días laborables (16-10-2026, Enzo): los resúmenes de «mañana» no se mandan
// en fin de semana ni en festivo, y el del viernes (o la víspera de un festivo)
// es para el siguiente día de trabajo, normalmente el lunes.
const sumaDias = (iso: string, n: number) => fechaEnZona(new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 86400_000));
// deno-lint-ignore no-explicit-any
async function festivosDesde(sb: any, iso: string): Promise<Set<string>> {
  try {
    const { data } = await sb.from('festivos').select('fecha').gte('fecha', iso).lte('fecha', sumaDias(iso, 40));
    return new Set((data || []).map((f: { fecha: string }) => String(f.fecha)));
  } catch (_) { return new Set(); }
}
const esFinde = (iso: string) => { const d = new Date(iso + 'T12:00:00Z').getUTCDay(); return d === 0 || d === 6; };
const esLaborable = (iso: string, festivos: Set<string>) => !esFinde(iso) && !festivos.has(iso);
function siguienteLaborable(iso: string, festivos: Set<string>) {
  let d = sumaDias(iso, 1);
  for (let i = 0; i < 30 && !esLaborable(d, festivos); i++) d = sumaDias(d, 1);
  return d;
}
/** Para qué día va el resumen y cómo se dice: {dia, esManana, ref ('mañana' | 'el lunes 20 de octubre'), saltar}. */
// deno-lint-ignore no-explicit-any
async function diaDelResumen(sb: any, fechaPedida: unknown) {
  if (typeof fechaPedida === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaPedida)) {
    const manana = fechaEnZona(new Date(Date.now() + 24 * 3600 * 1000));
    return { dia: fechaPedida, esManana: fechaPedida === manana, saltar: false };
  }
  const hoy = fechaEnZona(new Date());
  const festivos = await festivosDesde(sb, hoy);
  if (!esLaborable(hoy, festivos)) return { dia: hoy, esManana: false, saltar: true };   // sábado, domingo o festivo: nada
  const dia = siguienteLaborable(hoy, festivos);
  return { dia, esManana: dia === sumaDias(hoy, 1), saltar: false };
}

// "hoy", "mañana, miércoles 16 de septiembre" o "miércoles 16 de septiembre".
function cuando(iso: string, ahora: Date) {
  const dia = fechaEnZona(new Date(iso));
  if (dia === fechaEnZona(ahora)) return 'hoy';
  if (dia === fechaEnZona(new Date(ahora.getTime() + 24 * 3600 * 1000))) return 'mañana, ' + diaLargo(iso);
  return diaLargo(iso);
}
// Para el asunto: "hoy", "mañana" o "miércoles 16 de septiembre".
function cuandoCorto(iso: string, ahora: Date) {
  const c = cuando(iso, ahora);
  return c.startsWith('mañana') ? 'mañana' : c;
}

const listaCategorias = (cats: string[]) => {
  const n = (cats || []).map((c) => CATEGORIAS[c] || c);
  return n.length <= 1 ? (n[0] || '') : n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1];
};

// --- Plantillas HTML de los correos de aviso -------------------------------------
// Pensadas para programas de correo: tablas, estilos en línea y fuentes del
// sistema (Gmail y Outlook ignoran las hojas de estilo y las fuentes web).
// El logo se carga por URL: los correos con la imagen incrustada no se ven en Gmail.
const COLOR = {
  tinta: '#14170f', verde: '#206028', verdeClaro: '#3d8f4a', papel: '#f5f4ef',
  suave: '#6b6d66', linea: '#e6e4dc', blanco: '#ffffff',
};
const FUENTE = "'Helvetica Neue',Helvetica,Arial,sans-serif";

function escHtml(s: unknown) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
}

function marcoCorreo({ logoUrl, preheader, cuerpo, pie, idioma }: { logoUrl: string; preheader: string; cuerpo: string; pie: string; idioma?: string }) {
  return `<!doctype html>
<html lang="${idiomaCita(idioma)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Sysefen</title></head>
<body style="margin:0;padding:0;background:${COLOR.papel};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLOR.papel};">
  <tr><td align="center" style="padding:28px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${COLOR.blanco};border-radius:16px;overflow:hidden;">
      <tr><td style="height:5px;background:${COLOR.verde};font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:26px 32px 18px;border-bottom:1px solid ${COLOR.linea};">
        <img src="${escHtml(logoUrl)}" width="150" alt="Sysefen" style="display:block;width:150px;max-width:60%;height:auto;border:0;">
      </td></tr>
      <tr><td style="padding:28px 32px 8px;font-family:${FUENTE};color:${COLOR.tinta};">${cuerpo}</td></tr>
      <tr><td style="padding:22px 32px 28px;font-family:${FUENTE};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${COLOR.linea};">
          <tr><td style="padding-top:18px;font-size:13px;line-height:20px;color:${COLOR.tinta};"><strong>Sysefen</strong> · Eficiencia Energética</td></tr>
          <tr><td style="padding-top:6px;font-size:12px;line-height:18px;color:${COLOR.suave};">${pie}</td></tr>
        </table>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

// Fila etiqueta/valor. Si no hay valor, no se pinta.
function filaDato(etiqueta: string, valor: string | null | undefined) {
  if (!valor) return '';
  return `<tr>
    <td style="padding:10px 0;border-bottom:1px solid ${COLOR.linea};font-size:11px;line-height:16px;letter-spacing:1px;text-transform:uppercase;color:${COLOR.suave};width:36%;vertical-align:top;">${escHtml(etiqueta)}</td>
    <td style="padding:10px 0;border-bottom:1px solid ${COLOR.linea};font-size:15px;line-height:21px;color:${COLOR.tinta};vertical-align:top;">${escHtml(valor)}</td>
  </tr>`;
}

// Bloque destacado de día y hora.
function bloqueCuando({ etiqueta, dia, hora, apagado, horas }: { etiqueta: string; dia: string; hora: string; apagado?: boolean; horas?: string }) {
  const acento = apagado ? COLOR.suave : COLOR.verde;
  const tachado = apagado ? 'text-decoration:line-through;' : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLOR.papel};border-radius:12px;">
    <tr>
      <td style="padding:18px 20px;width:112px;vertical-align:middle;border-right:1px solid ${COLOR.linea};">
        <div style="font-size:34px;line-height:36px;font-weight:700;color:${COLOR.tinta};letter-spacing:-1px;${tachado}">${escHtml(hora)}</div>
        <div style="font-size:11px;line-height:16px;color:${COLOR.suave};letter-spacing:1px;text-transform:uppercase;">${escHtml(horas || 'horas')}</div>
      </td>
      <td style="padding:18px 20px;vertical-align:middle;">
        <div style="font-size:11px;line-height:16px;font-weight:700;color:${acento};letter-spacing:1.5px;text-transform:uppercase;">${escHtml(etiqueta)}</div>
        <div style="font-size:18px;line-height:24px;font-weight:600;color:${COLOR.tinta};padding-top:2px;${tachado}">${escHtml(dia)}</div>
      </td>
    </tr>
  </table>`;
}

const eyebrow = (txt: string) => `<div style="font-size:11px;line-height:16px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${COLOR.verde};">${escHtml(txt)}</div>`;
const titular = (txt: string) => `<h1 style="margin:8px 0 10px;font-size:24px;line-height:30px;font-weight:700;color:${COLOR.tinta};">${escHtml(txt)}</h1>`;
const parrafo = (txt: string) => `<p style="margin:0 0 20px;font-size:15px;line-height:23px;color:${COLOR.tinta};">${escHtml(txt)}</p>`;

/**
 * Correo al cliente, en el idioma de la cita (d.idioma; sin él, español).
 * d = { logoUrl, idioma, nombre, etiqueta: 'Mañana', dia: 'Miércoles, 16 de septiembre', hora: '10:00',
 *       direccion, motivo, tecnico, duracion }
 * Lo que llega ya escrito (etiqueta, día, motivo, duración) lo trae quien llama en ese mismo idioma.
 */
// deno-lint-ignore no-explicit-any
function correoClienteHTML(d: any) {
  const T = TXT_CITA[idiomaCita(d.idioma)];
  const p = T.para(d.motivo);
  const cuerpo = `
    ${eyebrow(T.rotulo[d.anulada ? 'anulada' : d.confirmacion ? 'nueva' : d.antes ? 'cambio' : 'recordatorio'])}
    ${titular(T.holaTitulo(d.nombre))}
    ${parrafo(d.anulada ? T.pAnulada(p) : d.confirmacion ? T.pNueva(p) : d.antes ? T.pCambio(p) : T.pRecordatorio(p))}
    ${bloqueCuando({ etiqueta: d.anulada ? T.estaba : d.antes ? T.nuevaFecha + ' · ' + d.etiqueta : d.etiqueta, dia: d.dia, hora: d.hora, apagado: d.anulada, horas: T.horas })}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
      ${filaDato(T.lAntes, d.antes)}
      ${filaDato(T.lDireccion, d.direccion)}
      ${filaDato(T.lMotivo, d.motivo ? d.motivo.charAt(0).toUpperCase() + d.motivo.slice(1) : '')}
      ${filaDato(T.lAtendera, d.tecnico)}
      ${filaDato(T.lDuracion, d.duracion)}
    </table>
    ${d.calendario ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;">
      <tr><td style="border:1.5px solid ${COLOR.verde};border-radius:99px;">
        <a href="${escHtml(d.calendario)}" style="display:inline-block;padding:12px 24px;font-family:${FUENTE};font-size:13px;font-weight:700;letter-spacing:.5px;color:${COLOR.verde};text-decoration:none;">${escHtml(d.calendarioQuitar ? T.bQuitar : T.bAnadir)}</a>
      </td></tr>
    </table>` : ''}
    <p style="margin:22px 0 0;font-size:14px;line-height:22px;color:${COLOR.suave};">${escHtml(d.anulada ? T.cNueva : T.cCambiar)} <a href="${TEL_LINK}" style="color:${COLOR.verde};text-decoration:none;font-weight:700;">${escHtml(TEL)}</a>.</p>`;
  return marcoCorreo({
    logoUrl: d.logoUrl,
    idioma: d.idioma,
    preheader: d.anulada
      ? `${T.rotulo.anulada} · ${d.dia} ${T.aLas(d.hora)}`
      : `${d.etiqueta} ${T.aLas(d.hora)}${d.direccion ? ' · ' + d.direccion : ''}`,
    cuerpo,
    pie: escHtml(pieCita(d.idioma, hayBuzonCli)),
  });
}

/**
 * Correo a quien va.
 * d = { logoUrl, appUrl, nombre, citas: [{ etiqueta, dia, hora, duracion, cliente, direccion, motivo }] }
 */
// deno-lint-ignore no-explicit-any
function correoTecnicoHTML(d: any) {
  const n = d.citas.length;
  // deno-lint-ignore no-explicit-any
  const bloques = d.citas.map((c: any, i: number) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:${i ? 12 : 0}px;border:1px solid ${COLOR.linea};border-radius:12px;">
      <tr>
        <td style="padding:16px 18px;width:84px;vertical-align:top;">
          <div style="font-size:24px;line-height:28px;font-weight:700;color:${COLOR.tinta};">${escHtml(c.hora)}</div>
          <div style="font-size:11px;line-height:16px;color:${COLOR.suave};">${escHtml(c.duracion || '')}</div>
        </td>
        <td style="padding:16px 18px 16px 0;vertical-align:top;">
          <div style="font-size:11px;line-height:16px;font-weight:700;color:${COLOR.verde};letter-spacing:1.5px;text-transform:uppercase;">${escHtml(c.etiqueta)} · ${escHtml(c.dia)}</div>
          <div style="font-size:16px;line-height:22px;font-weight:700;color:${COLOR.tinta};padding-top:4px;">${escHtml(c.cliente)}</div>
          ${c.direccion ? `<div style="font-size:14px;line-height:20px;color:${COLOR.tinta};padding-top:2px;">${escHtml(c.direccion)}</div>` : ''}
          ${c.motivo ? `<div style="font-size:13px;line-height:19px;color:${COLOR.suave};padding-top:2px;">${escHtml(c.motivo)}</div>` : ''}
          ${c.idiomaCliente ? `<div style="font-size:13px;line-height:19px;color:${COLOR.suave};padding-top:2px;">El cliente recibe los correos en ${escHtml(c.idiomaCliente)}.</div>` : ''}
        </td>
      </tr>
    </table>`).join('');
  const rotulo = d.aviso === 'nueva' ? 'Cita nueva'
    : d.aviso === 'cambio' ? 'Cita cambiada'
    : d.aviso === 'anulada' ? 'Cita anulada'
    : d.resumen ? (d.cuandoTitulo || 'Citas de mañana')
    : (n === 1 ? 'Próxima cita' : 'Tus próximas citas');
  const entradilla = d.aviso === 'nueva' ? 'Se te ha asignado una cita nueva.'
    : d.aviso === 'cambio' ? 'Una de tus citas ha cambiado de día y hora. Queda así:'
    : d.aviso === 'anulada' ? 'Esta cita se ha anulado. Ya no tienes que ir.'
    : d.resumen
      ? (n === 1 ? `${d.cuandoTxt || 'Mañana'} tienes una cita.` : `${d.cuandoTxt || 'Mañana'} tienes ${n} citas.`)
      : (n === 1 ? 'Tienes esta cita en las próximas horas.' : `Tienes ${n} citas en las próximas horas.`);
  const cuerpo = `
    ${eyebrow(rotulo)}
    ${titular('Hola, ' + d.nombre)}
    ${parrafo(entradilla)}
    ${bloques}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;">
      <tr><td style="background:${COLOR.verde};border-radius:99px;">
        <a href="${escHtml(d.appUrl)}" style="display:inline-block;padding:13px 26px;font-family:${FUENTE};font-size:14px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COLOR.blanco};text-decoration:none;">Abrir la agenda</a>
      </td></tr>
    </table>
    ${d.calendario ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px;">
      <tr><td style="border:1.5px solid ${COLOR.verde};border-radius:99px;">
        <a href="${escHtml(d.calendario)}" style="display:inline-block;padding:12px 24px;font-family:${FUENTE};font-size:13px;font-weight:700;letter-spacing:.5px;color:${COLOR.verde};text-decoration:none;">${d.calendarioQuitar ? 'Quitarla de mi calendario' : 'Añadir a mi calendario'}</a>
      </td></tr>
    </table>` : ''}`;
  return marcoCorreo({
    logoUrl: d.logoUrl,
    preheader: n === 1 ? `${d.citas[0].etiqueta} a las ${d.citas[0].hora} · ${d.citas[0].cliente}` : `${n} citas en las próximas horas`,
    cuerpo,
    pie: 'Aviso automático de la agenda de Sysefen.',
  });
}

// Enlace al calendario DEL MÓVIL. Apunta a la función `cita-ics`, que sirve la
// cita como archivo: el iPhone abre Calendario y Android ofrece guardarla, cada
// uno en el suyo. Nada de cuentas de Google.
//
// El enlace va firmado con AVISOS_CLAVE para que no se pueda adivinar cambiando
// el id en la dirección. La firma se calcula igual en las dos funciones.
async function firmaDe(clave: string, dato: string) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(dato));
  return Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

async function urlCalendario(clave: string, citaId: string, quien: string) {
  const base = (Deno.env.get('SUPABASE_URL') || '') + '/functions/v1/cita-ics';
  const k = await firmaDe(clave, citaId + '.' + quien);
  return `${base}?c=${encodeURIComponent(citaId)}&q=${quien}&k=${k}`;
}

const mayus = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const diaCorto = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
const duracionTxt = (m: number) => (m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : (m === 60 ? '1 hora' : `${m / 60} horas`)) : `${m} minutos`);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  const CLAVE = Deno.env.get('AVISOS_CLAVE') || '';
  if (CLAVE.length < 24) return json({ error: 'Falta el secreto AVISOS_CLAVE (mínimo 24 caracteres).' }, 500);
  const esElCron = mismaClave(req.headers.get('x-clave') || '', CLAVE);

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* cuerpo vacío: valores por defecto */ }
  const soloVer = b.solo_ver === true;
  // Reenviar a mano desde la app: se manda aunque ya estuviera marcado.
  const otraVez = b.otra_vez === true;
  const citaSuelta = typeof b.cita_id === 'string' ? b.cita_id : '';


  // Dos maneras de entrar: la tarea programada, con su clave, que puede hacerlo
  // todo; o alguien de la app con sesión, que solo puede avisar de UNA cita, la
  // que acaba de crear o cambiar. Así el aviso sale al momento sin que la clave
  // del cron ande por el navegador.
  // El aviso de vencimiento al cliente se manda a mano desde el presupuesto
  // (Enzo, 6-11-2026): presupuestos y Administración, con su sesión.
  const presuVencimiento = typeof b.vencimiento_presupuesto_id === 'string' ? b.vencimiento_presupuesto_id : '';
  if (!esElCron) {
    if (!citaSuelta && !presuVencimiento) return json({ error: 'No autorizado.' }, 401);
    const autorizacion = req.headers.get('Authorization') || '';
    if (!autorizacion) return json({ error: 'Falta la sesión.' }, 401);
    const comoUsuario = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: autorizacion } },
    });
    const { data: { user } } = await comoUsuario.auth.getUser();
    if (!user) return json({ error: 'Sesión no válida.' }, 401);
    const { data: yo } = await comoUsuario.from('empleados').select('id, rol').eq('user_id', user.id).maybeSingle();
    if (!yo || !['presupuestos', 'jefe', 'admin', 'colaborador'].includes(yo.rol)) {
      return json({ error: 'Solo presupuestos, jefes, colaboradores y Administración.' }, 403);
    }
    if (presuVencimiento && !['presupuestos', 'admin'].includes(String(yo.rol))) return json({ error: 'Solo presupuestos y Administración avisan al cliente.' }, 403);
    // El colaborador (sql/etapa76) solo avisa de las citas de sus clientes.
    // Se mira con SU sesión: la política citas_colaborador solo le deja ver las
    // citas de sus clientes, así que si no la ve, no es suya.
    if (String(yo.rol) === 'colaborador') {
      const { data: ct } = await comoUsuario.from('citas').select('id').eq('id', citaSuelta).maybeSingle();
      if (!ct) return json({ error: 'Como colaborador solo puedes trabajar con los clientes que te han asignado.' }, 403);
    }
  }

  const RESEND = Deno.env.get('RESEND_API_KEY') || '';
  if (!soloVer && !RESEND) return json({ error: 'Falta el secreto RESEND_API_KEY.' }, 500);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Lo que va al CLIENTE sale del buzón de contacto y se responde a él (Enzo, 18-12-2026: «todo a
  // contacto»), si está puesto en ajustes.correo_respuestas; lo de los técnicos y la oficina, no cambia.
  let buzonCli = '';
  try { const { data: aj } = await sb.from('ajustes').select('valor').eq('clave', 'correo_respuestas').maybeSingle(); const v = String(aj?.valor || '').trim(); if (esEmail(v)) buzonCli = v; } catch (_) { /* sin ajuste */ }
  hayBuzonCli = !!buzonCli;
  // deno-lint-ignore no-explicit-any
  const alResend = async (cuerpo: any, alCliente?: boolean) => {
    const enviar = (from: string) => fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ from }, cuerpo, alCliente && buzonCli ? { reply_to: buzonCli } : {})),
    });
    const de = alCliente ? remitenteCliente(buzonCli) : '';
    let r = await enviar(de || REMITENTE);
    if (!r.ok && de) { console.log('remitente rechazado (' + r.status + '): sale de noreply'); r = await enviar(REMITENTE); }
    return r;
  };

  // Fin de semana y festivos: la tarea programada no manda ningún correo (Enzo,
  // 17-10-2026: «solo de lunes a viernes»). Lo que pide una persona desde la app
  // (avisar de una cita que acaba de crear) sí sale, sea el día que sea.
  if (esElCron && !citaSuelta && !(typeof b.fecha === 'string')) {
    const hoy0 = fechaEnZona(new Date());
    const fest0 = await festivosDesde(sb, hoy0);
    if (!esLaborable(hoy0, fest0)) return json({ saltado: 'fin de semana o festivo: sin correos', dia: hoy0 });
  }

  const mandar = async (para: string, asunto: string, texto: string, html: string, alCliente?: boolean) => {
    const r = await alResend({ to: [para], subject: asunto, text: texto, html }, alCliente);
    if (!r.ok) {
      const res = await r.json().catch(() => ({}));
      throw new Error((res as { message?: string }).message || String(r.status));
    }
  };

  // --- avisar de UNA cita: nueva, cambiada o anulada ---------------------------------
  // La llama la app en cuanto se crea, se cambia o se anula una cita, para que el
  // aviso no espere a la pasada del cron; y la llama también el propio cron, como
  // red de seguridad, por si la app no pudo (sin cobertura, por ejemplo).
  const avisarDeUnaCita = async (citaSuelta: string) => {
    const { data: c, error: errU } = await sb.from('citas')
      .select(`*, cliente:clientes_cache(nombre, email, direccion, poblacion),
        empleado:empleados!citas_empleado_id_fkey(nombre, email_avisos)`)
      .eq('id', citaSuelta).maybeSingle();
    if (errU) return { error: errU.message };
    if (!c) return { error: 'Esa cita no existe.' };
    if (!c.inicio) return { ok: true, nada: 'la cita todavía no tiene día y hora' };

    // Qué toca contar.
    let tipo = '';
    if (c.estado === 'anulada') {
      if (c.anulacion_enviada_at && !otraVez) return { ok: true, tipo: 'anulada', nada: 'ya avisada' };
      // Si nunca se le dijo nada al cliente, tampoco hay que anunciarle una anulación.
      if (!c.confirmacion_enviada_at && !c.aviso_enviado_at && !otraVez) {
        if (!soloVer) await sb.from('citas').update({ anulacion_enviada_at: new Date().toISOString() }).eq('id', c.id);
        return { ok: true, tipo: 'anulada', nada: 'nunca se avisó de esta cita' };
      }
      tipo = 'anulada';
    } else if (c.estado !== 'pendiente') {
      return { ok: true, nada: 'la cita ya no está pendiente' };
    } else if (c.cambio_desde) {
      tipo = 'cambio';
    } else if (!c.confirmacion_enviada_at || otraVez) {
      tipo = 'nueva';
    } else {
      return { ok: true, nada: 'ya avisada' };
    }

    const ahoraU = new Date();
    const dondeU = [c.direccion || c.cliente?.direccion, c.poblacion || c.cliente?.poblacion].filter(Boolean).join(', ');
    const motivoU = c.categorias?.length ? 'instalación de ' + listaCategorias(c.categorias) : '';
    const diaU = mayus(diaLargo(c.inicio));
    const horaU = hora(c.inicio);

    const correos: { para: string; asunto: string; texto: string; html: string; quien: string }[] = [];

    // Al cliente, en el idioma de la cita: el que se eligió al crearla. El cambio y la anulación
    // salen así en el mismo idioma que la confirmación.
    const idi = idiomaCita(c.idioma);
    if (esEmail(c.cliente?.email)) {
      const motivoCli = motivoCita(c.categorias, idi);
      const diaCli = mayusCita(diaLargoCita(c.inicio, idi));
      const antesDia = tipo === 'cambio' && c.cambio_desde ? mayusCita(diaLargoCita(c.cambio_desde, idi)) : '';
      const antesHora = antesDia ? hora(c.cambio_desde) : '';
      const asunto = asuntoCitaCliente(idi, tipo, { motivo: motivoCli, cuando: diaCli, hora: horaU });
      const texto = textoCitaCliente(idi, tipo, {
        nombre: c.cliente.nombre, motivo: motivoCli, dia: diaCli, hora: horaU, donde: dondeU,
        tecnico: c.empleado?.nombre || '', antesDia, antesHora, tel: TEL, pie: pieCita(idi, hayBuzonCli),
      });
      // También en la anulación: el mismo enlace devuelve entonces una cancelación,
      // que le quita la cita del calendario de un toque.
      const enlaceCliente = await urlCalendario(CLAVE, c.id, 'c');
      correos.push({
        quien: 'cliente', para: String(c.cliente.email).trim(), asunto, texto,
        html: correoClienteHTML({
          idioma: idi,
          calendario: enlaceCliente, calendarioQuitar: tipo === 'anulada',
          logoUrl: LOGO_URL, nombre: c.cliente.nombre,
          etiqueta: tipo === 'nueva' ? TXT_CITA[idi].suCita : mayusCita(cuandoCortoCita(c.inicio, ahoraU, idi)),
          dia: diaCli, hora: horaU, direccion: dondeU, motivo: motivoCli,
          tecnico: c.empleado?.nombre || '', duracion: duracionCita(c.duracion_min || 60, idi),
          confirmacion: tipo === 'nueva', anulada: tipo === 'anulada',
          antes: antesDia ? `${antesDia}, ${antesHora}` : '',
        }),
      });
    }

    if (esEmail(c.empleado?.email_avisos)) {
      const quienCli = c.cliente?.nombre || 'Cliente';
      const asunto = `${tipo === 'anulada' ? 'Cita anulada' : tipo === 'cambio' ? 'Cita cambiada' : 'Cita nueva'} · ${diaCorto(c.inicio)} a las ${horaU} · ${quienCli}`;
      const texto =
        `Hola ${c.empleado.nombre}:\n\n` +
        (tipo === 'anulada' ? 'Se ha anulado esta cita. Ya no tienes que ir.\n\n'
          : tipo === 'cambio' ? 'Una de tus citas ha cambiado de día y hora. Queda así:\n\n'
            : 'Se te ha asignado una cita nueva:\n\n') +
        `· ${diaU}, ${horaU} (${duracionTxt(c.duracion_min || 60)}) — ${quienCli}\n` +
        `  ${dondeU || 'Sin dirección'}` +
        `${motivoU ? `\n  ${mayus(motivoU)}` : ''}` +
        `${tipo === 'cambio' && c.cambio_desde ? `\n  Antes era: ${mayus(diaLargo(c.cambio_desde))}, ${hora(c.cambio_desde)}` : ''}` +
        `${c.nota ? `\n  Nota: ${c.nota}` : ''}` +
        `${idi !== 'es' ? `\n  El cliente recibe los correos en ${NOMBRE_IDIOMA_CITA[idi]}.` : ''}` +
        `\n\nLo tienes todo en la Agenda de la app: ${APP_URL}`;
      const enlaceTecnico = await urlCalendario(CLAVE, c.id, 't');
      correos.push({
        quien: 'instalador', para: String(c.empleado.email_avisos).trim(), asunto, texto,
        html: correoTecnicoHTML({
          logoUrl: LOGO_URL, appUrl: APP_URL, nombre: c.empleado.nombre, aviso: tipo,
          calendario: enlaceTecnico, calendarioQuitar: tipo === 'anulada',
          citas: [{
            etiqueta: tipo === 'anulada' ? 'Anulada' : mayus(cuandoCorto(c.inicio, ahoraU)),
            dia: diaCorto(c.inicio), hora: horaU, duracion: duracionTxt(c.duracion_min || 60),
            cliente: quienCli, direccion: dondeU, motivo: mayus(motivoU),
            idiomaCliente: idi !== 'es' ? NOMBRE_IDIOMA_CITA[idi] : '',
          }],
        }),
      });
    }

    if (soloVer) return { modo: 'cita', tipo, correos: correos.map((m) => ({ a: m.quien, para: m.para, asunto: m.asunto })) };
    // Que la app pueda decir POR QUÉ no ha salido nada: sin correo del cliente
    // ni correo de avisos de quien va, no hay a quién escribir.
    const sinCorreo = !correos.length;

    const falloU: string[] = [];
    let okU = 0;
    for (const m of correos) {
      try { await mandar(m.para, m.asunto, m.texto, m.html, m.quien === 'cliente'); okU++; }
      catch (e) { falloU.push(`${m.quien} ${m.para}: ${(e as Error).message}`); }
    }

    // Se marca aunque no hubiera a quién escribir: repetirlo no cambiaría nada.
    const ahoraTxt = new Date().toISOString();
    const dentro24U = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const marca: Record<string, unknown> = tipo === 'anulada'
      ? { anulacion_enviada_at: ahoraTxt }
      : { confirmacion_enviada_at: ahoraTxt, cambio_desde: null };
    // Si la cita es para dentro de menos de 24 h, este correo ya hace de
    // recordatorio: así el cron no manda otro casi igual diez minutos después.
    if (tipo !== 'anulada' && c.inicio <= dentro24U) marca.aviso_enviado_at = ahoraTxt;
    const { error: errM } = await sb.from('citas').update(marca).eq('id', c.id);

    return {
      modo: 'cita', tipo, enviados: okU, sin_correo: sinCorreo,
      cliente_sin_email: !esEmail(c.cliente?.email),
      a: correos.map((m) => m.quien),
      errores: falloU.concat(errM ? ['marcar: ' + errM.message] : []),
    };
  };

  if (citaSuelta) {
    const r = await avisarDeUnaCita(citaSuelta);
    return json(r, (r as { error?: string }).error ? 400 : 200);
  }


  // --- la planificación de mañana (sql/etapa60) ---------------------------------------
  // A cada operario o jefe con «email para avisos»: sus obras de mañana, con
  // la hora, la dirección y la nota del planificador. A presupuestos y a
  // Administración: quién no tiene obra y qué obras en marcha no tienen a nadie.
  if (b.planificacion_manana === true) {
    const dr = await diaDelResumen(sb, b.fecha);
    if (dr.saltar) return json({ modo: 'planificacion', saltado: 'hoy no es laborable: sin aviso', dia: dr.dia });
    const dia = dr.dia;
    const esManana = dr.esManana;
    const [{ data: plan, error: errP }, { data: gente, error: errG }, { data: sinNadie, error: errS }] = await Promise.all([
      sb.from('v_planificacion_dia').select('*').eq('fecha', dia).order('hora_prevista', { nullsFirst: false }),
      sb.from('empleados').select('id, nombre, rol, email_avisos, activo').eq('activo', true),
      sb.from('v_obras_sin_planificar').select('codigo, cliente, poblacion, estado').eq('fecha', dia),
    ]);
    if (errP || errG || errS) return json({ error: (errP || errG || errS)!.message }, 500);
    // deno-lint-ignore no-explicit-any
    const filas = (plan || []) as any[];
    const diaTxt = mayus(new Date(dia + 'T12:00:00').toLocaleDateString('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' }));
    const ref = esManana ? 'mañana' : 'el ' + diaTxt.toLowerCase();      // «mañana» o «el lunes 20 de octubre»
    const Ref = esManana ? 'Mañana' : 'El ' + diaTxt.toLowerCase();
    const etiq = esManana ? 'Mañana' : diaTxt.split(',')[0];               // etiqueta de las tarjetas
    const horaTxt = (h: string | null) => (h ? String(h).slice(0, 5) : '');
    const donde = (f: any) => [f.direccion, f.poblacion].filter(Boolean).join(', ');
    const correos: { para: string; asunto: string; texto: string; html: string }[] = [];
    // Uno por persona planificada.
    const porPersona = new Map<string, any[]>();
    for (const f of filas) { if (!porPersona.has(f.empleado_id)) porPersona.set(f.empleado_id, []); porPersona.get(f.empleado_id)!.push(f); }
    for (const [empId, mias] of porPersona) {
      const e = (gente || []).find((g: any) => g.id === empId);
      if (!e || !esEmail(e.email_avisos)) continue;
      correos.push({
        para: String(e.email_avisos).trim(),
        asunto: `${Ref} vas a ${mias.length === 1 ? mias[0].codigo + ' · ' + (mias[0].cliente || mias[0].obra) : mias.length + ' obras'} · ${diaTxt}`,
        texto: `Hola ${e.nombre}, ${esManana ? 'mañana (' + diaTxt + ')' : ref} ${mias.length === 1 ? 'vas a esta obra' : 'vas a ' + mias.length + ' obras'}:\n\n` +
          mias.map((f) => `· ${f.codigo} · ${f.cliente || f.obra}${horaTxt(f.hora_prevista) ? ' · ' + horaTxt(f.hora_prevista) : ''}\n  ${donde(f) || 'Sin dirección'}${f.nota ? '\n  Nota: ' + f.nota : ''}`).join('\n\n') +
          `\n\nLo tienes en «Hoy» en la app: ${APP_URL}`,
        html: correoTecnicoHTML({
          logoUrl: LOGO_URL, appUrl: APP_URL, nombre: e.nombre, resumen: true, cuandoTitulo: 'Planificación de ' + ref, cuandoTxt: Ref,
          citas: mias.map((f) => ({
            etiqueta: etiq, dia: f.codigo, hora: horaTxt(f.hora_prevista) || '—', duracion: (f.categorias || []).join(' · '),
            cliente: f.cliente || f.obra || 'Obra', direccion: donde(f), motivo: f.nota ? 'Nota: ' + f.nota : '',
          })),
        }),
      });
    }
    // El repaso de los comerciales: planificación, y los clientes que tocan
    // (próxima acción vencida o de mañana, aplazados que vuelven esta semana).
    const enSiete = fechaEnZona(new Date(Date.now() + 8 * 24 * 3600 * 1000));
    let segLineas: string[] = [];
    try {
      const { data: segs } = await sb.from('clientes_cache')
        .select('nombre, proxima_accion, proxima_accion_at, aplazado_hasta, aplazado_motivo')
        .or(`proxima_accion_at.lte.${dia},and(aplazado_hasta.gte.${dia},aplazado_hasta.lte.${enSiete})`)
        .order('proxima_accion_at', { nullsFirst: false }).limit(40);
      // deno-lint-ignore no-explicit-any
      for (const c of (segs || []) as any[]) {
        if (c.proxima_accion && c.proxima_accion_at && c.proxima_accion_at <= dia) segLineas.push(`· ${c.nombre}: ${c.proxima_accion} (${c.proxima_accion_at <= fechaEnZona(new Date()) ? 'vencida' : 'mañana'}, ${c.proxima_accion_at})`);
        else if (c.aplazado_hasta) segLineas.push(`· ${c.nombre}: aplazado hasta ${c.aplazado_hasta}${c.aplazado_motivo ? ' · ' + c.aplazado_motivo : ''}: toca retomarlo`);
      }
    } catch { /* sin la etapa 71, sin repaso de seguimientos */ }
    const sinObra = (gente || []).filter((g: any) => ['operario', 'jefe'].includes(g.rol) && !porPersona.has(g.id)).map((g: any) => g.nombre);
    const obrasSolas = (sinNadie || []) as any[];
    const comerciales = (gente || []).filter((g: any) => ['presupuestos', 'admin'].includes(g.rol) && esEmail(g.email_avisos));
    if (comerciales.length && (filas.length || sinObra.length || obrasSolas.length || segLineas.length)) {
      const lineas = [
        `Planificación de ${ref}${esManana ? ', ' + diaTxt : ''}:`,
        '',
        ...(filas.length ? filas.map((f) => `· ${f.empleado} → ${f.codigo} · ${f.cliente || f.obra}${horaTxt(f.hora_prevista) ? ' · ' + horaTxt(f.hora_prevista) : ''}`) : ['· Nadie planificado todavía.']),
        '',
        sinObra.length ? `Sin obra ${ref}: ${sinObra.join(', ')}.` : 'Todo el mundo tiene obra.',
        obrasSolas.length ? `Obras en marcha sin nadie: ${obrasSolas.map((o) => o.codigo + ' · ' + (o.cliente || '')).join(' / ')}.` : 'Todas las obras en marcha tienen a alguien.',
        ...(segLineas.length ? ['', 'Clientes que tocan:', ...segLineas] : []),
        '',
        `Tablero: ${APP_URL}`,
      ];
      const texto = lineas.join('\n');
      const html = correoTecnicoHTML({
        logoUrl: LOGO_URL, appUrl: APP_URL, nombre: 'equipo', resumen: true, cuandoTitulo: 'Planificación de ' + ref, cuandoTxt: Ref,
        citas: [
          ...filas.map((f) => ({ etiqueta: etiq, dia: f.codigo, hora: horaTxt(f.hora_prevista) || '—', duracion: '', cliente: `${f.empleado} → ${f.cliente || f.obra}`, direccion: donde(f), motivo: f.nota || '' })),
          { etiqueta: 'Repaso', dia: diaTxt, hora: String(sinObra.length), duracion: 'sin obra', cliente: sinObra.length ? sinObra.join(', ') : 'Todo el mundo tiene obra', direccion: '', motivo: '' },
          { etiqueta: 'Repaso', dia: diaTxt, hora: String(obrasSolas.length), duracion: 'obras sin nadie', cliente: obrasSolas.length ? obrasSolas.map((o) => o.codigo + ' · ' + (o.cliente || '')).join(' / ') : 'Todas tienen a alguien', direccion: '', motivo: '' },
          ...segLineas.map((l) => ({ etiqueta: 'Cliente', dia: diaTxt, hora: '—', duracion: '', cliente: l.replace(/^· /, ''), direccion: '', motivo: '' })),
        ],
      });
      for (const c of comerciales) correos.push({ para: String(c.email_avisos).trim(), asunto: `Planificación de ${esManana ? 'mañana' : diaTxt} · ${sinObra.length} sin obra · ${obrasSolas.length} obras sin nadie${segLineas.length ? ' · ' + segLineas.length + ' clientes que tocan' : ''}`, texto, html });
    }
    if (soloVer) return json({ modo: 'planificacion', dia, filas: filas.length, sin_obra: sinObra, obras_sin_nadie: obrasSolas.map((o) => o.codigo), correos: correos.map((m) => ({ para: m.para, asunto: m.asunto })) });
    const fallosP: string[] = [];
    let enviadosP = 0;
    for (const m of correos) {
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: REMITENTE, to: [m.para], subject: m.asunto, text: m.texto, html: m.html }),
        });
        if (!r.ok) throw new Error(String(r.status));
        enviadosP++;
      } catch (e) { fallosP.push(`${m.para}: ${(e as Error).message}`); }
    }
    return json({ modo: 'planificacion', dia, filas: filas.length, enviados: enviadosP, errores: fallosP });
  }

  // --- resumen de las citas de mañana, para quien va ---------------------------------
  // Tarea aparte (sql/etapa24b): no toca aviso_enviado_at, así que convive con el
  // aviso de cada cita.
  // --- avisos de vencimiento de presupuestos (sql/etapa88, 26-10-2026) ----------
  // Dos días antes de que venza un presupuesto enviado y sin respuesta: correo al
  // cliente (si tiene) ofreciendo prórroga, y resumen a presupuestos y Administración.
  // Fecha de vencimiento y textos del aviso al cliente, compartidos por el envío
  // manual y (antes) el automático.
  const fechaLargaV = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' });
  // deno-lint-ignore no-explicit-any
  const venceDe = (p: any) => sumaDias(fechaEnZona(new Date(p.enviado_cliente_at)), (Number(p.validez_dias) || 15) + (Number(p.prorroga_dias) || 0));
  let correoOficina = '';
  try { const { data: aj } = await sb.from('ajustes').select('valor').eq('clave', 'correo_oficina').maybeSingle(); correoOficina = String(aj?.valor || '').trim(); } catch (_) { /* sin ajuste */ }
  // Lo que el cliente contesta a un recordatorio va al buzón de respuestas si está puesto
  // (ajustes.correo_respuestas, sql/etapa147; Enzo, 14-12-2026: «si responden deberían llegar a
  // contacto, no al del usuario con el que se envió»). Sin él, como antes.
  let correoRespuestas = '';
  try { const { data: aj } = await sb.from('ajustes').select('valor').eq('clave', 'correo_respuestas').maybeSingle(); const v = String(aj?.valor || '').trim(); if (esEmail(v)) correoRespuestas = v; } catch (_) { /* sin ajuste */ }
  // El aviso al cliente (Enzo, 26-11-2026): «quiero que se pregunte si es necesaria una segunda
  // visita para solventar dudas y si sigue considerando seguir adelante con la instalación, sea
  // de lo que sea, y siempre tener en cuenta los idiomas». Va en el idioma en que se le envió el
  // presupuesto (presupuestos.idioma_cliente: es, en, ca, de), con textos fijos, y con cuatro
  // respuestas de un toque que abren su página (firma.sysefen.es): ver el presupuesto, pedir una
  // segunda visita, pedir más tiempo o decir que no sigue. La respuesta se confirma en la página
  // (presupuesto-cliente · responder): pulsar en el correo no apunta nada, porque hay filtros de
  // correo que abren los enlaces solos.
  const AVISO_TXT: Record<string, Record<string, string>> = {
    es: { loc: 'es-ES', num: ' nº ', asunto: 'Su presupuesto de Sysefen{num}: validez hasta el {f}', hola: 'Hola {n},', recuerda: 'le recordamos que el presupuesto {d} tiene validez hasta el {f}.',
      asunto_v: 'Su presupuesto de Sysefen{num}: ¿seguimos adelante?', recuerda_v: 'le escribimos por el presupuesto {d} que le enviamos el {e}. Su validez terminó el {f}, pero si sigue interesado se lo actualizamos sin compromiso.', precios_v: 'Los precios pueden haber cambiado desde entonces; se los confirmamos al actualizarlo.',
      intro: 'Para poder ayudarle, nos gustaría saber dos cosas:', q1: '¿Sigue pensando en seguir adelante con {x}?', q2: '¿Le vendría bien una segunda visita para resolver dudas?',
      toque: 'Puede contestarnos con un toque:', b_ver: 'Ver el presupuesto', b_visita: 'Quiero una segunda visita', b_tiempo: 'Sigo interesado, necesito más tiempo', b_no: 'No voy a seguir adelante',
      responde: 'También puede responder a este correo con cualquier duda.', llama: 'Para cualquier duda, llámenos al {tel}.', precios: 'Pasada esa fecha, los precios pueden cambiar.', saludo: 'Un saludo,',
      solar: 'la instalación de paneles solares', aerotermia: 'la instalación de aerotermia', aire_acondicionado: 'la instalación de aire acondicionado', electricidad: 'la instalación eléctrica', otro: 'el trabajo presupuestado' },
    en: { loc: 'en-GB', num: ' no. ', asunto: 'Your Sysefen quote{num}: valid until {f}', hola: 'Hello {n},', recuerda: 'this is a reminder that the quote {d} is valid until {f}.',
      asunto_v: 'Your Sysefen quote{num}: shall we go ahead?', recuerda_v: 'we are writing about the quote {d} that we sent you on {e}. Its validity ended on {f}, but if you are still interested we will gladly update it, with no obligation.', precios_v: 'Prices may have changed since then; we will confirm them when we update it.',
      intro: 'So that we can help you, we would like to know two things:', q1: 'Are you still considering going ahead with {x}?', q2: 'Would a second visit help to clear up any questions?',
      toque: 'You can answer with one tap:', b_ver: 'View the quote', b_visita: 'I would like a second visit', b_tiempo: 'I am still interested, I need more time', b_no: 'I will not go ahead',
      responde: 'You can also reply to this email with any questions.', llama: 'If you have any questions, call us on {tel}.', precios: 'After that date, prices may change.', saludo: 'Kind regards,',
      solar: 'the solar panel installation', aerotermia: 'the heat pump installation', aire_acondicionado: 'the air conditioning installation', electricidad: 'the electrical installation', otro: 'the quoted work' },
    ca: { loc: 'ca-ES', num: ' núm. ', asunto: 'El seu pressupost de Sysefen{num}: validesa fins al {f}', hola: 'Hola {n},', recuerda: 'li recordem que el pressupost {d} té validesa fins al {f}.',
      asunto_v: 'El seu pressupost de Sysefen{num}: tirem endavant?', recuerda_v: 'li escrivim pel pressupost {d} que li vam enviar el {e}. La seva validesa va acabar el {f}, però si segueix interessat l\'actualitzem sense compromís.', precios_v: 'Els preus poden haver canviat des de llavors; els hi confirmarem en actualitzar-lo.',
      intro: 'Per poder ajudar-lo, ens agradaria saber dues coses:', q1: 'Encara té previst tirar endavant amb {x}?', q2: 'Li aniria bé una segona visita per resoldre dubtes?',
      toque: 'Ens pot respondre amb un toc:', b_ver: 'Veure el pressupost', b_visita: 'Vull una segona visita', b_tiempo: 'Segueixo interessat, necessito més temps', b_no: 'No tiraré endavant',
      responde: 'També pot respondre a aquest correu amb qualsevol dubte.', llama: 'Per a qualsevol dubte, truqui\'ns al {tel}.', precios: 'Passada aquesta data, els preus poden canviar.', saludo: 'Salutacions,',
      solar: 'la instal·lació de plaques solars', aerotermia: 'la instal·lació d\'aerotèrmia', aire_acondicionado: 'la instal·lació d\'aire condicionat', electricidad: 'la instal·lació elèctrica', otro: 'la feina pressupostada' },
    de: { loc: 'de-DE', num: ' Nr. ', asunto: 'Ihr Angebot von Sysefen{num}: gültig bis {f}', hola: 'Guten Tag {n},', recuerda: 'wir möchten Sie daran erinnern, dass das Angebot {d} bis zum {f} gültig ist.',
      asunto_v: 'Ihr Angebot von Sysefen{num}: Sollen wir weitermachen?', recuerda_v: 'wir melden uns wegen des Angebots {d}, das wir Ihnen am {e} gesendet haben. Die Gültigkeit endete am {f}; wenn Sie weiterhin interessiert sind, aktualisieren wir es gerne unverbindlich.', precios_v: 'Die Preise können sich seitdem geändert haben; wir bestätigen sie Ihnen bei der Aktualisierung.',
      intro: 'Damit wir Ihnen weiterhelfen können, möchten wir zwei Dinge wissen:', q1: 'Möchten Sie {x} weiterhin umsetzen?', q2: 'Würde Ihnen ein zweiter Besuch helfen, offene Fragen zu klären?',
      toque: 'Sie können uns mit einem Klick antworten:', b_ver: 'Angebot ansehen', b_visita: 'Ich wünsche einen zweiten Besuch', b_tiempo: 'Ich bin weiterhin interessiert, brauche aber mehr Zeit', b_no: 'Ich möchte nicht fortfahren',
      responde: 'Sie können auch auf diese E-Mail antworten, wenn Sie Fragen haben.', llama: 'Bei Fragen erreichen Sie uns telefonisch unter {tel}.', precios: 'Nach diesem Datum können sich die Preise ändern.', saludo: 'Mit freundlichen Grüßen',
      solar: 'die Installation der Photovoltaikanlage', aerotermia: 'die Installation der Wärmepumpe', aire_acondicionado: 'die Installation der Klimaanlage', electricidad: 'die Elektroinstallation', otro: 'die angebotenen Arbeiten' },
  };
  const escV = (s: unknown) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
  // deno-lint-ignore no-explicit-any
  // Con el presupuesto ya vencido el correo es de seguimiento (Enzo, 26-11-2026: «el recordatorio
  // es para ya vencidos prácticamente, para darle seguimiento»): no dice «tiene validez hasta»
  // una fecha pasada, sino cuándo se le envió, que su validez terminó y que se le actualiza.
  const correoAvisoVencimiento = (p: any, nombre: string, sePuedeResponder: boolean, hoyISO?: string) => {
    const idioma = AVISO_TXT[String(p.idioma_cliente || '')] ? String(p.idioma_cliente) : 'es';
    const T = AVISO_TXT[idioma];
    const rell = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_m, k) => (v[k] == null ? '' : v[k]));
    const fechaL = (d: Date) => d.toLocaleDateString(T.loc, { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' });
    const f = fechaL(new Date(p.vence + 'T12:00:00'));
    const hoy = hoyISO || new Date().toLocaleDateString('sv-SE', { timeZone: ZONA });
    const vencido = String(p.vence) < hoy;
    const e = p.enviado_cliente_at ? fechaL(new Date(p.enviado_cliente_at)) : '';
    const num = p.tl_numero ? T.num + String(p.tl_numero) : '';
    const detalle = `«${p.titulo || ''}»${p.tl_numero ? ' (' + T.num.trim() + ' ' + p.tl_numero + ')' : ''}`;
    const x = T[String(p.categoria || '')] || T.otro;
    const asunto = rell(vencido ? T.asunto_v : T.asunto, { num, f });
    const q1 = rell(T.q1, { x }), recuerda = rell(vencido && e ? T.recuerda_v : T.recuerda, { d: detalle, f, e }), hola = rell(T.hola, { n: nombre });
    const pie = (sePuedeResponder ? T.responde : rell(T.llama, { tel: TEL })) + ' ' + (vencido ? T.precios_v : T.precios);
    const enlace = p.token_cliente ? enlaceFirma(p.token_cliente) : '';
    const botones: [string, string, string][] = enlace ? [
      [T.b_ver, enlace, 'background:#206028;color:#fff;border:2px solid #206028'],
      [T.b_visita, enlace + '&r=visita', 'background:#fff;color:#206028;border:2px solid #206028'],
      [T.b_tiempo, enlace + '&r=tiempo', 'background:#fff;color:#14170f;border:2px solid #cfd2c8'],
      [T.b_no, enlace + '&r=no', 'background:#fff;color:#777a70;border:2px solid #e3e5dd'],
    ] : [];
    const texto = `${hola}\n\n${recuerda}\n\n${T.intro}\n1. ${q1}\n2. ${T.q2}\n\n`
      + (botones.length ? `${T.toque}\n${botones.map(([t, u]) => `· ${t}: ${u}`).join('\n')}\n\n` : '')
      + `${pie}\n\n${T.saludo}\nSysefen`;
    const html = `<div style="font-family:Arial,sans-serif;color:#14170f;max-width:560px;margin:0 auto;padding:24px;font-size:15px;line-height:1.5">
      <img src="${LOGO_URL}" alt="Sysefen" style="height:40px;margin-bottom:18px">
      <p>${escV(hola)}</p>
      <p>${escV(recuerda).replace(escV(f), '<b>' + escV(f) + '</b>')}</p>
      <p>${escV(T.intro)}</p>
      <p style="margin:0 0 6px 0"><b>1.</b> ${escV(q1)}</p>
      <p style="margin:0 0 16px 0"><b>2.</b> ${escV(T.q2)}</p>
      ${botones.length ? `<p>${escV(T.toque)}</p>${botones.map(([t, u, e]) => `<p style="margin:8px 0"><a href="${escV(u)}" style="display:block;text-align:center;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px;${e}">${escV(t)}</a></p>`).join('')}` : ''}
      <p style="color:#555;font-size:14px;margin-top:18px">${escV(pie)}</p>
      <p style="margin-top:22px">${escV(T.saludo)}<br><b>Sysefen</b></p></div>`;
    return { idioma, asunto, texto, html, fecha: f, vencido };
  };
  // deno-lint-ignore no-explicit-any
  const avisarClienteVencimiento = async (lista: any[]) => {
    const cli = lista[0].cliente || {};
    const nombre = String(cli.nombre || 'cliente');
    const email = esEmail(cli.email) ? String(cli.email).trim() : '';
    if (!email) throw new Error('El cliente no tiene correo en su ficha.');
    const vence = lista.map((p) => p.vence).sort()[0];
    let asunto = '';
    // Un correo por presupuesto: cada uno lleva sus preguntas y sus botones, en su idioma.
    for (const p of lista) {
      // Si el cliente contesta al correo en vez de usar los botones (Enzo, 26-11-2026: «si se manda
      // del noreply, ¿cómo sabemos qué eligieron?»): la respuesta va al buzón de respuestas
      // (contacto, 14-12-2026); si no está puesto, al correo de la oficina y, si tampoco, a quien
      // le envió el presupuesto, como en el correo de envío. Sin
      // ninguno de los dos el correo no invita a responder: da el teléfono.
      let responderA = correoRespuestas || correoOficina;
      if (!responderA && p.enviado_cliente_por) {
        try { const { data: quien } = await sb.from('empleados').select('email_avisos, activo').eq('id', p.enviado_cliente_por).maybeSingle(); if (quien && quien.activo !== false && esEmail(quien.email_avisos)) responderA = String(quien.email_avisos).trim(); } catch (_) { /* sin remitente conocido */ }
      }
      const m = correoAvisoVencimiento(p, nombre, !!responderA);
      if (!asunto) asunto = m.asunto;
      // Sale del buzón de respuestas (contacto) si lo hay (18-12-2026); si Resend no lo admite, del noreply de siempre.
      const enviarAviso = (from: string) => fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ from, to: [email], subject: m.asunto, text: m.texto, html: m.html }, responderA ? { reply_to: responderA } : {})),
      });
      const deAviso = remitenteCliente(correoRespuestas);
      let r = await enviarAviso(deAviso || REMITENTE);
      if (!r.ok && deAviso) { console.log('remitente rechazado (' + r.status + '): sale de noreply'); r = await enviarAviso(REMITENTE); }
      if (!r.ok) throw new Error('Resend ' + String(r.status));
    }
    const ahora = new Date().toISOString();
    await sb.from('presupuestos').update({ aviso_vencimiento_at: ahora }).in('id', lista.map((p) => p.id));
    // deno-lint-ignore no-explicit-any
    const cual = lista.map((p: any) => `«${p.titulo || ''}»${p.tl_numero ? ' (nº ' + p.tl_numero + ')' : ''}`).join(', ');
    try { await sb.from('cliente_bitacora').insert({ cliente_id: cli.id, tipo: 'email', texto: 'Aviso de vencimiento enviado al cliente: ' + cual + ', hasta el ' + fechaLargaV(vence) + '. Se le pregunta si sigue adelante y si quiere una segunda visita; lo que conteste desde su página llega a la Agenda. Si pide prórroga, darla desde el presupuesto.', por: null }); } catch (_) { /* sin bitácora */ }
    return { para: email, asunto, vence };
  };

  // --- aviso de vencimiento AL CLIENTE, a mano desde la app (6-11-2026) ---------
  if (presuVencimiento) {
    const { data: p, error: errP } = await sb.from('presupuestos')
      .select('id, titulo, categoria, total_venta, enviado_cliente_at, validez_dias, prorroga_dias, respuesta_cliente, tl_numero, token_cliente, idioma_cliente, enviado_cliente_por, cliente:clientes_cache(id, nombre, email, telefono)')
      .eq('id', presuVencimiento).maybeSingle();
    if (errP) return json({ error: errP.message }, 500);
    if (!p) return json({ error: 'Ese presupuesto no existe.' }, 404);
    if (!p.enviado_cliente_at) return json({ error: 'Ese presupuesto aún no está enviado al cliente.' }, 400);
    if (p.respuesta_cliente && p.respuesta_cliente !== 'pendiente') return json({ error: 'El cliente ya respondió: no procede avisar.' }, 400);
    try {
      const r = await avisarClienteVencimiento([Object.assign({}, p, { vence: venceDe(p) })]);
      return json({ ok: true, enviado: true, para: r.para, vence: r.vence, asunto: r.asunto });
    } catch (e) { return json({ error: 'No se pudo avisar al cliente: ' + (e as Error).message }, 502); }
  }

  if (b.vencimientos === true) {
    const hoyV = fechaEnZona(new Date());
    const festV = await festivosDesde(sb, sumaDias(hoyV, -10));
    // El aviso sale dos días laborables antes de vencer (Enzo, 28-10-2026): si vence
    // en fin de semana o festivo, cuenta como si venciera el último laborable anterior.
    // Vence lunes → aviso el jueves; martes → viernes; domingo → miércoles.
    const diaAviso = (vence: string) => {
      let d = vence;
      for (let i = 0; i < 10 && !esLaborable(d, festV); i++) d = sumaDias(d, -1);
      for (let n = 0, i = 0; n < 2 && i < 20; i++) { d = sumaDias(d, -1); if (esLaborable(d, festV)) n++; }
      return d;
    };
    // Desde el 6-11-2026 (Enzo) el cron NO escribe al cliente: avisa a
    // presupuestos y Administración de lo que llega a su día de aviso, y el
    // correo al cliente se manda a mano desde el presupuesto en la app. Cada
    // presupuesto se avisa a la oficina una sola vez (aviso_oficina_at).
    const { data: ps, error: errV } = await sb.from('presupuestos')
      .select('id, titulo, categoria, total_venta, enviado_cliente_at, validez_dias, prorroga_dias, respuesta_cliente, tl_numero, token_cliente, aviso_vencimiento_at, aviso_oficina_at, cliente:clientes_cache(id, nombre, email, telefono)')
      .not('enviado_cliente_at', 'is', null).is('aviso_oficina_at', null)
      .or('respuesta_cliente.is.null,respuesta_cliente.eq.pendiente');
    if (errV) return json({ error: errV.message }, 500);
    // deno-lint-ignore no-explicit-any
    const vencen = ((ps || []) as any[]).map((p) => {
      const vence = venceDe(p);
      return Object.assign({}, p, { vence, aviso: diaAviso(vence) });
    }).filter((p) => p.aviso <= hoyV);
    const eur = (n: unknown) => (Number(n) || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    const resultado: { avisados: string[]; sin_correo: string[]; ya_vencidos: string[]; fallos: string[]; oficina: number } = { avisados: [], sin_correo: [], ya_vencidos: [], fallos: [], oficina: 0 };
    vencen.forEach((p) => { if (p.vence < hoyV) resultado.ya_vencidos.push((p.cliente?.nombre || 'Cliente') + ' — ' + (p.titulo || '')); else if (!esEmail(p.cliente?.email)) resultado.sin_correo.push(String(p.cliente?.nombre || 'Cliente')); });
    if (vencen.length && !soloVer) {
      const { data: gente } = await sb.from('empleados').select('nombre, email_avisos, rol').in('rol', ['presupuestos', 'admin']).eq('activo', true);
      const lineasAv = vencen.map((p) => `· ${p.cliente?.nombre || 'Cliente'} — ${p.titulo || ''}${p.tl_numero ? ' (nº ' + p.tl_numero + ')' : ''} — ${eur(p.total_venta)} — `
        + (p.vence < hoyV ? `VENCIDO el ${fechaLargaV(p.vence)}` : p.vence === hoyV ? 'vence HOY' : `vence el ${fechaLargaV(p.vence)}`)
        + (esEmail(p.cliente?.email) ? ' — correo: ' + String(p.cliente.email).trim() : ' — SIN CORREO' + (p.cliente?.telefono ? ', teléfono ' + p.cliente.telefono : ''))).join('\n');
      const asuntoAv = vencen.length === 1 ? 'Un presupuesto vence en dos días: avisar al cliente' : vencen.length + ' presupuestos vencen en dos días: avisar a los clientes';
      const introAv = 'estos presupuestos llegan a su día de aviso (dos días laborables antes de vencer). Al cliente ya no se le escribe solo: si quieres avisarle, entra en el presupuesto en la app y pulsa «Avisar al cliente de que vence»; si no, déjalo pasar o prorrógalo desde ahí.';
      // deno-lint-ignore no-explicit-any
      for (const g of (gente || []) as any[]) {
        if (!esEmail(g.email_avisos)) continue;
        try {
          await mandar(String(g.email_avisos).trim(), asuntoAv, `Hola ${g.nombre},\n\n${introAv}\n\n${lineasAv}\n\nLa app: ${APP_URL}`,
            `<div style="font-family:Arial,sans-serif;color:#14170f;max-width:600px;margin:0 auto;padding:24px"><img src="${LOGO_URL}" alt="Sysefen" style="height:40px;margin-bottom:18px"><p>Hola ${g.nombre},</p><p>${introAv}</p><pre style="font:13px/1.5 Arial,sans-serif;white-space:pre-wrap">${lineasAv.replace(/</g, '&lt;')}</pre><p><a href="${APP_URL}">Abrir la app</a></p></div>`);
          resultado.oficina++;
        } catch (e) { resultado.fallos.push('oficina ' + g.nombre + ': ' + (e as Error).message); }
      }
      await sb.from('presupuestos').update({ aviso_oficina_at: new Date().toISOString() }).in('id', vencen.map((p) => p.id));
    }
    // Resumen a presupuestos y Administración: una vez a la semana (Enzo, 2-11-2026),
    // el primer día laborable, con lo que vence en los próximos siete días y lo que
    // venció en los últimos catorce sin respuesta. Antes salía cada día que algo
    // llegaba a su día de aviso. Al cliente se le sigue avisando cada día que toque.
    const primerLaborableSemana = (() => {
      if (!esLaborable(hoyV, festV)) return false;
      const dow = new Date(hoyV + 'T12:00:00Z').getUTCDay();   // 1 = lunes
      for (let i = 1; i < dow; i++) if (esLaborable(sumaDias(hoyV, -i), festV)) return false;
      return true;
    })();
    const resumenSemanal: { toca: boolean; presupuestos: number; enviados: number } = { toca: primerLaborableSemana || b.forzar_resumen === true, presupuestos: 0, enviados: 0 };
    if (resumenSemanal.toca && !soloVer) {
      const { data: todos } = await sb.from('presupuestos')
        .select('id, titulo, total_venta, enviado_cliente_at, validez_dias, prorroga_dias, tl_numero, aviso_vencimiento_at, cliente:clientes_cache(id, nombre, email, telefono)')
        .not('enviado_cliente_at', 'is', null)
        .or('respuesta_cliente.is.null,respuesta_cliente.eq.pendiente');
      const desde = sumaDias(hoyV, -14), hasta = sumaDias(hoyV, 7);
      // deno-lint-ignore no-explicit-any
      const semana = ((todos || []) as any[])
        .map((p) => Object.assign({}, p, { vence: venceDe(p) }))
        .filter((p) => p.vence >= desde && p.vence <= hasta)
        .sort((a, b2) => a.vence.localeCompare(b2.vence));
      resumenSemanal.presupuestos = semana.length;
      if (semana.length) {
        const { data: gente } = await sb.from('empleados').select('nombre, email_avisos, rol').in('rol', ['presupuestos', 'admin']).eq('activo', true);
        const diasTxt = (n: number) => (n === 1 ? '1 día' : n + ' días');
        const diffDias = (a: string, b2: string) => Math.round((new Date(b2 + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400_000);
        const lineasTxt = semana.map((p) => `· ${p.cliente?.nombre || 'Cliente'} — ${p.titulo || ''}${p.tl_numero ? ' (nº ' + p.tl_numero + ')' : ''} — ${eur(p.total_venta)} — `
          + (p.vence < hoyV ? `VENCIDO hace ${diasTxt(diffDias(p.vence, hoyV))} (${fechaLargaV(p.vence)}), sin respuesta` : p.vence === hoyV ? 'vence HOY' : `vence el ${fechaLargaV(p.vence)}`)
          + (p.aviso_vencimiento_at ? ' — cliente avisado por correo' : esEmail(p.cliente?.email) ? ' — sin avisar al cliente' : ' — SIN CORREO: avisar por teléfono' + (p.cliente?.telefono ? ' ' + p.cliente.telefono : ''))).join('\n');
        const vencidos = semana.filter((p) => p.vence < hoyV).length;
        const asunto = `Presupuestos de la semana: ${semana.length - vencidos} por vencer` + (vencidos ? `, ${vencidos} vencido${vencidos > 1 ? 's' : ''} sin respuesta` : '');
        const intro = 'este es el resumen semanal de presupuestos enviados sin respuesta: los que vencen en los próximos siete días y los vencidos en las últimas dos semanas.';
        // deno-lint-ignore no-explicit-any
        for (const g of (gente || []) as any[]) {
          if (!esEmail(g.email_avisos)) continue;
          try {
            await mandar(String(g.email_avisos).trim(), asunto, `Hola ${g.nombre},\n\n${intro}\n\n${lineasTxt}\n\nEl aviso al cliente y la prórroga se hacen desde el presupuesto en la app: ${APP_URL}`,
              `<div style="font-family:Arial,sans-serif;color:#14170f;max-width:600px;margin:0 auto;padding:24px"><img src="${LOGO_URL}" alt="Sysefen" style="height:40px;margin-bottom:18px"><p>Hola ${g.nombre},</p><p>${intro}</p><pre style="font:13px/1.5 Arial,sans-serif;white-space:pre-wrap">${lineasTxt.replace(/</g, '&lt;')}</pre><p>El aviso al cliente y la prórroga se hacen desde el presupuesto en <a href="${APP_URL}">la app</a>.</p></div>`);
            resumenSemanal.enviados++;
          } catch (e) { resultado.fallos.push('oficina ' + g.nombre + ': ' + (e as Error).message); }
        }
      }
    }
    return json(Object.assign({ modo: 'vencimientos', dia: hoyV, vencen: vencen.length, detalle: vencen.map((p) => ({ titulo: p.titulo, vence: p.vence, aviso: p.aviso })), resumen_semanal: resumenSemanal }, resultado));
  }

  if (b.resumen_dia === true) {
    const dr = await diaDelResumen(sb, b.fecha);
    if (dr.saltar) return json({ modo: 'resumen', saltado: 'hoy no es laborable: sin aviso', dia: dr.dia });
    const dia = dr.dia;
    const esManana = dr.esManana;
    const diaTxtR = mayus(new Date(dia + 'T12:00:00').toLocaleDateString('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' }));
    const refR = esManana ? 'mañana' : 'el ' + diaTxtR.toLowerCase();
    const RefR = esManana ? 'Mañana' : 'El ' + diaTxtR.toLowerCase();
    const off2 = desfase(dia);
    const { data: filas, error: errR } = await sb.from('citas')
      .select(`id, inicio, duracion_min, categorias, direccion, poblacion,
        cliente:clientes_cache(nombre, direccion, poblacion),
        empleado:empleados!citas_empleado_id_fkey(nombre, email_avisos)`)
      .eq('estado', 'pendiente')
      .gte('inicio', new Date(`${dia}T00:00:00${off2}`).toISOString())
      .lte('inicio', new Date(`${dia}T23:59:59${off2}`).toISOString())
      .order('inicio');
    if (errR) return json({ error: errR.message }, 500);
    // deno-lint-ignore no-explicit-any
    const citasR = (filas || []) as any[];
    const porPersona = new Map<string, { nombre: string; citas: any[] }>();
    for (const c of citasR) {
      const email = c.empleado?.email_avisos;
      if (!esEmail(email)) continue;
      const k = String(email).trim().toLowerCase();
      if (!porPersona.has(k)) porPersona.set(k, { nombre: c.empleado.nombre, citas: [] });
      porPersona.get(k)!.citas.push(c);
    }
    const dondeR = (c: any) =>
      [c.direccion || c.cliente?.direccion, c.poblacion || c.cliente?.poblacion].filter(Boolean).join(', ');
    const motivoR = (c: any) => (c.categorias?.length ? 'instalación de ' + listaCategorias(c.categorias) : '');
    const correos = [...porPersona.entries()].map(([para, t]) => ({
      para,
      asunto: `${RefR}: ${t.citas.length === 1 ? '1 cita' : t.citas.length + ' citas'} · ${diaLargo(t.citas[0].inicio)}`,
      texto:
        `Hola ${t.nombre}, ${refR} ${t.citas.length === 1 ? 'tienes 1 cita' : 'tienes ' + t.citas.length + ' citas'}:\n\n` +
        t.citas.map((c) =>
          `· ${hora(c.inicio)} (${duracionTxt(c.duracion_min || 60)}) — ${c.cliente?.nombre || 'Cliente'}\n` +
          `  ${dondeR(c) || 'Sin dirección'}${motivoR(c) ? `\n  ${mayus(motivoR(c))}` : ''}`).join('\n\n') +
        `\n\nLo tienes todo en la Agenda de la app: ${APP_URL}`,
      html: correoTecnicoHTML({
        logoUrl: LOGO_URL, appUrl: APP_URL, nombre: t.nombre, resumen: true, cuandoTitulo: 'Citas de ' + refR, cuandoTxt: RefR,
        citas: t.citas.map((c) => ({
          etiqueta: esManana ? 'Mañana' : diaTxtR.split(',')[0], dia: diaCorto(c.inicio), hora: hora(c.inicio),
          duracion: duracionTxt(c.duracion_min || 60), cliente: c.cliente?.nombre || 'Cliente',
          direccion: dondeR(c), motivo: mayus(motivoR(c)),
        })),
      }),
    }));
    if (soloVer) return json({ modo: 'resumen', dia, citas: citasR.length, correos: correos.map((m) => ({ para: m.para, asunto: m.asunto })) });
    const fallos: string[] = [];
    let enviados = 0;
    for (const m of correos) {
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: REMITENTE, to: [m.para], subject: m.asunto, text: m.texto, html: m.html }),
        });
        if (!r.ok) throw new Error(String(r.status));
        enviados++;
      } catch (e) { fallos.push(`${m.para}: ${(e as Error).message}`); }
    }
    return json({ modo: 'resumen', dia, citas: citasR.length, enviados, errores: fallos });
  }

  // --- qué ventana de tiempo --------------------------------------------------------
  const ahora = new Date();
  let desde: string, hasta: string, ventana: string;
  if (typeof b.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha)) {
    const off = desfase(b.fecha);
    desde = new Date(`${b.fecha}T00:00:00${off}`).toISOString();
    hasta = new Date(`${b.fecha}T23:59:59${off}`).toISOString();
    ventana = 'día ' + b.fecha;
  } else {
    desde = ahora.toISOString();
    hasta = new Date(ahora.getTime() + 24 * 3600 * 1000).toISOString();
    ventana = 'próximas 24 horas';
    // El viernes (o la víspera de un festivo) el aviso de «mañana» llega hasta
    // el final del siguiente día laborable: así las citas del lunes se avisan
    // el viernes y el fin de semana no sale nada.
    const hoyV = fechaEnZona(ahora);
    const festV = await festivosDesde(sb, hoyV);
    const sig = siguienteLaborable(hoyV, festV);
    if (sig !== sumaDias(hoyV, 1)) hasta = new Date(`${sig}T23:59:59${desfase(sig)}`).toISOString();
  }

  const enviarCorreo = async (para: string, asunto: string, texto: string, html: string, alCliente?: boolean) => {
    const r = await alResend({ to: [para], subject: asunto, text: texto, html }, alCliente);
    if (!r.ok) {
      const res = await r.json().catch(() => ({}));
      throw new Error((res as { message?: string }).message || String(r.status));
    }
  };

  // --- red de seguridad: citas que la app no llegó a avisar --------------------------
  // Lo normal es que el aviso salga al crear, cambiar o anular la cita desde la app.
  // Si aquello falló (sin cobertura, la función caída...), aquí se recupera.
  let confirmadas = 0;
  const erroresConf: string[] = [];
  if (ventana === 'próximas 24 horas') {
    const { data: nuevas, error: errC } = await sb.from('citas')
      .select('id')
      .eq('estado', 'pendiente')
      .is('confirmacion_enviada_at', null)
      .gt('inicio', ahora.toISOString())
      .order('inicio')
      .limit(50);
    if (errC && !/column .* does not exist|confirmacion_enviada_at/i.test(errC.message)) {
      return json({ error: errC.message }, 500);
    }
    // Anuladas de las que sí se había avisado y aún no se ha dicho nada.
    const { data: anuladas } = await sb.from('citas')
      .select('id')
      .eq('estado', 'anulada')
      .is('anulacion_enviada_at', null)
      .not('confirmacion_enviada_at', 'is', null)
      .limit(20);

    for (const c of [...(nuevas || []), ...(anuladas || [])]) {
      const r = await avisarDeUnaCita(String(c.id)) as Record<string, unknown>;
      if (r.error) erroresConf.push(String(r.error));
      else if (r.enviados) confirmadas++;
      if (Array.isArray(r.errores) && r.errores.length) erroresConf.push(...r.errores.map(String));
    }
  }

  const { data, error } = await sb.from('citas')
    .select(`id, inicio, duracion_min, categorias, direccion, poblacion, cambio_desde, idioma,
      cliente:clientes_cache(nombre, email, direccion, poblacion),
      empleado:empleados!citas_empleado_id_fkey(nombre, email_avisos)`)
    .eq('estado', 'pendiente')
    .is('aviso_enviado_at', null)
    .gte('inicio', desde)
    .lte('inicio', hasta)
    .order('inicio');
  if (error) return json({ error: error.message }, 500);

  type Cita = {
    id: string; inicio: string; duracion_min: number; categorias: string[];
    direccion: string | null; poblacion: string | null; cambio_desde: string | null; idioma: string | null;
    cliente: { nombre: string; email: string | null; direccion: string | null; poblacion: string | null } | null;
    empleado: { nombre: string; email_avisos: string | null } | null;
  };
  const citas = (data || []) as unknown as Cita[];
  if (!citas.length) return json({ ventana, citas: 0, confirmadas, errores: erroresConf });

  const dondeDe = (c: Cita) =>
    [c.direccion || c.cliente?.direccion, c.poblacion || c.cliente?.poblacion].filter(Boolean).join(', ');

  // --- correos a clientes --------------------------------------------------------
  const motivoDe = (c: Cita) => (c.categorias?.length ? 'instalación de ' + listaCategorias(c.categorias) : '');
  // La cita para el calendario, como la ve el cliente.
  // Los enlaces del calendario se firman de uno en uno; se preparan antes de
  // montar los correos, que ahí ya no se puede esperar a nada.
  const enlaces = new Map<string, { c: string; t: string }>();
  for (const c of citas) {
    enlaces.set(c.id, { c: await urlCalendario(CLAVE, c.id, 'c'), t: await urlCalendario(CLAVE, c.id, 't') });
  }

  // Cada uno en el idioma de su cita (el de la confirmación).
  const aClientes = citas.filter((c) => esEmail(c.cliente?.email)).map((c) => {
    const idi = idiomaCita(c.idioma);
    const motivoCli = motivoCita(c.categorias, idi);
    const tipoCli = c.cambio_desde ? 'cambio' : 'recordatorio';
    const antesDia = c.cambio_desde ? mayusCita(diaLargoCita(c.cambio_desde, idi)) : '';
    const antesHora = c.cambio_desde ? hora(c.cambio_desde) : '';
    return {
      para: String(c.cliente!.email).trim(),
      asunto: asuntoCitaCliente(idi, tipoCli, { motivo: motivoCli, cuando: cuandoCortoCita(c.inicio, ahora, idi), hora: hora(c.inicio) }),
      texto: textoCitaCliente(idi, tipoCli, {
        nombre: c.cliente!.nombre, motivo: motivoCli, dia: cuandoCita(c.inicio, ahora, idi), hora: hora(c.inicio), donde: dondeDe(c),
        tecnico: c.empleado?.nombre || '', antesDia, antesHora, tel: TEL, pie: pieCita(idi, hayBuzonCli),
      }),
      html: correoClienteHTML({
        idioma: idi,
        calendario: (enlaces.get(c.id) || {}).c || '',
        logoUrl: LOGO_URL, nombre: c.cliente!.nombre, etiqueta: mayusCita(cuandoCortoCita(c.inicio, ahora, idi)),
        dia: mayusCita(diaLargoCita(c.inicio, idi)), hora: hora(c.inicio), direccion: dondeDe(c), motivo: motivoCli,
        tecnico: c.empleado?.nombre || '', duracion: duracionCita(c.duracion_min || 60, idi),
        antes: antesDia ? `${antesDia}, ${antesHora}` : '',
      }),
    };
  });

  // --- correos a técnicos: una lista por persona ----------------------------------
  const porTecnico = new Map<string, { nombre: string; citas: Cita[] }>();
  for (const c of citas) {
    const email = c.empleado?.email_avisos;
    if (!esEmail(email)) continue;
    const k = String(email).trim().toLowerCase();
    if (!porTecnico.has(k)) porTecnico.set(k, { nombre: c.empleado!.nombre, citas: [] });
    porTecnico.get(k)!.citas.push(c);
  }
  const aTecnicos = [...porTecnico.entries()].map(([para, t]) => ({
    para,
    asunto: t.citas.length === 1
      ? `Cita ${cuandoCorto(t.citas[0].inicio, ahora)} a las ${hora(t.citas[0].inicio)} · ${t.citas[0].cliente?.nombre || 'Cliente'}`
      : `Tus próximas citas (${t.citas.length})`,
    texto:
      `Hola ${t.nombre}, ${t.citas.length === 1 ? 'tienes esta cita' : 'tienes estas citas'} en las próximas horas:\n\n` +
      t.citas.map((c) =>
        `· ${cuando(c.inicio, ahora)}, ${hora(c.inicio)} (${c.duracion_min} min) — ${c.cliente?.nombre || 'Cliente'}\n` +
        `  ${dondeDe(c) || 'Sin dirección'}` +
        `${c.categorias?.length ? `\n  ${listaCategorias(c.categorias)}` : ''}`,
      ).join('\n\n') +
      `\n\nLo tienes todo en la Agenda de la app: ${APP_URL}`,
    html: correoTecnicoHTML({
      logoUrl: LOGO_URL, appUrl: APP_URL, nombre: t.nombre,
      calendario: t.citas.length === 1 ? ((enlaces.get(t.citas[0].id) || {}).t || '') : '',
      citas: t.citas.map((c) => ({
        etiqueta: mayus(cuandoCorto(c.inicio, ahora)), dia: diaCorto(c.inicio), hora: hora(c.inicio),
        duracion: duracionTxt(c.duracion_min || 60), cliente: c.cliente?.nombre || 'Cliente',
        direccion: dondeDe(c), motivo: mayus(motivoDe(c)),
      })),
    }),
  }));

  if (soloVer) {
    return json({
      ventana, citas: citas.length,
      confirmaciones: confirmadas,
      clientes: aClientes.map((m) => ({ para: m.para, asunto: m.asunto })),
      tecnicos: aTecnicos.map((m) => ({ para: m.para, asunto: m.asunto })),
      sin_email_cliente: citas.filter((c) => !esEmail(c.cliente?.email)).map((c) => c.cliente?.nombre || c.id),
    });
  }

  // --- enviar ----------------------------------------------------------------------
  const errores: string[] = [];
  let clientesOk = 0, tecnicosOk = 0;
  for (const m of aClientes) {
    try { await enviarCorreo(m.para, m.asunto, m.texto, m.html, true); clientesOk++; }
    catch (e) { errores.push(`${m.para}: ${(e as Error).message}`); }
  }
  for (const m of aTecnicos) {
    try { await enviarCorreo(m.para, m.asunto, m.texto, m.html); tecnicosOk++; }
    catch (e) { errores.push(`${m.para}: ${(e as Error).message}`); }
  }

  // Se marcan todas las citas revisadas: si una no tenía email, no hay a quién
  // avisar, y repetirla cada 10 minutos no cambiaría nada.
  const { error: e2 } = await sb.from('citas')
    .update({ aviso_enviado_at: new Date().toISOString(), cambio_desde: null })
    .in('id', citas.map((c) => c.id));
  if (e2) errores.push('marcar avisadas: ' + e2.message);

  return json({ ventana, citas: citas.length, confirmadas, clientes_avisados: clientesOk, tecnicos_avisados: tecnicosOk, errores: errores.concat(erroresConf) });
});
