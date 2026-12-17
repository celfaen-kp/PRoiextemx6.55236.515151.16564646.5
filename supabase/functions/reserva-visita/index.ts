// =============================================================================
// Sysefen · Edge Function `reserva-visita`
//
// Lo que hay detrás de la página pública donde el cliente reserva él mismo su
// visita técnica (Ramón, 15-12-2026: «la reserva de cita de los leads se hace
// en la app»). La página (sitio-firma/reservar/) la llama con el token que
// lleva el enlace; sin un token válido no se enseña nada.
//
//   { "accion": "ver", "t": "token" }
//       → quién es (solo el nombre de pila) y los huecos libres, o la cita que
//         ya tiene, o que el enlace ha caducado.
//   { "accion": "reservar", "t": "token", "dia": "2026-12-22", "hora": "10:30",
//     "direccion": "...", "poblacion": "...", "telefono": "...", "nota": "..." }
//       → crea la cita (estado «pendiente») y manda el correo de confirmación
//         de siempre (`recordatorio-citas`). Si la hora se la ha llevado otro
//         entretanto, devuelve "codigo": "ocupado" y los huecos que quedan.
//
// LOS HUECOS: laborables, dentro de las franjas del ajuste `reserva_visitas`
// (tabla ajustes), sin pisar las citas no anuladas de quien hace las visitas
// (con su margen antes y después), ni sus ausencias, ni los festivos. Se
// calculan aquí (trozo PURO, con sus pruebas); la base solo vuelve a mirar,
// con un candado, que la hora siga libre al crear la cita (sql/etapa149).
//
// SECRETOS: AVISOS_CLAVE (ya existe; para pedir el correo de confirmación al
// momento). Si falta o falla, el correo sale en la pasada de cada 10 minutos.
//
// DESPLIEGUE: "Verify JWT" DESACTIVADO: la abre cualquiera que tenga el enlace.
// La protege el token (64 cifras al azar, uno por cliente, con caducidad).
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

// --- PURO: inicio (pruebas/reserva-visita.js carga este trozo tal cual) -------
const RES_ZONA = 'Europe/Madrid';
const RES_IDIOMAS = ['es', 'ca', 'en', 'de'];
// Lo que vale si en el ajuste falta algo o viene mal escrito.
const RES_DEFECTO = { franjas: ['09:00-13:00', '15:00-18:00'], duracion_min: 60, margen_min: 30, paso_min: 30, antelacion_h: 24, dias_max: 30 };
// Festivos nacionales de fecha fija (mes-día). La tabla `festivos` manda, pero
// si un año aún no está cargado, estos días no se ofrecen igualmente.
const RES_FESTIVOS_FIJOS = ['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'];
const RES_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

const resTexto = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const resParrafo = (v, max) => String(v == null ? '' : v).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim())
  .filter((l, i, a) => l || (i > 0 && a[i - 1])).join('\n').trim().slice(0, max);
const resEntero = (v, min, max, def) => { const n = Number(v); return v != null && v !== '' && Number.isInteger(n) && n >= min && n <= max ? n : def; };

// «9:30» → 570. Lo que no sea una hora, NaN.
function resMinutos(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm == null ? '' : hhmm).trim());
  if (!m) return NaN;
  const h = Number(m[1]), mi = Number(m[2]);
  return h <= 24 && mi < 60 && h * 60 + mi <= 1440 ? h * 60 + mi : NaN;
}
const resHHMM = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');

// El ajuste, en limpio: franjas como pares de minutos y cada número en su sitio.
function resConfig(v) {
  const c = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const leer = (lista) => (Array.isArray(lista) ? lista : []).map((f) => {
    const p = String(f).split('-'), a = resMinutos(p[0]), b = resMinutos(p[1]);
    return p.length === 2 && a < b ? [a, b] : null;
  }).filter(Boolean).sort((x, y) => x[0] - y[0]);
  let franjas = leer(c.franjas);
  if (!franjas.length) franjas = leer(RES_DEFECTO.franjas);
  return {
    franjas,
    duracion_min: resEntero(c.duracion_min, 15, 480, RES_DEFECTO.duracion_min),
    margen_min: resEntero(c.margen_min, 0, 240, RES_DEFECTO.margen_min),
    paso_min: resEntero(c.paso_min, 5, 240, RES_DEFECTO.paso_min),
    antelacion_h: resEntero(c.antelacion_h, 0, 720, RES_DEFECTO.antelacion_h),
    dias_max: resEntero(c.dias_max, 1, 180, RES_DEFECTO.dias_max),
  };
}

// Minutos que Mallorca va por delante de UTC en ese instante (60 en invierno,
// 120 en verano). Lo dice el propio reloj de la zona, no una regla escrita aquí.
function resDesfaseMin(ms) {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: RES_ZONA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms));
  const o = {};
  partes.forEach((x) => { o[x.type] = x.value; });
  const local = Date.UTC(Number(o.year), Number(o.month) - 1, Number(o.day), Number(o.hour) % 24, Number(o.minute));
  return Math.round((local - Math.floor(ms / 60000) * 60000) / 60000);
}
// El instante (ms) de un día «AAAA-MM-DD» y un minuto del día, en hora de Mallorca.
function resInstante(dia, min) {
  const p = String(dia).split('-').map(Number);
  const base = Date.UTC(p[0], p[1] - 1, p[2], 0, min);
  const ms = base - resDesfaseMin(base) * 60000;
  return base - resDesfaseMin(ms) * 60000;
}
const resLocal = (ms) => new Date(ms + resDesfaseMin(ms) * 60000);
const resDiaDe = (ms) => resLocal(ms).toISOString().slice(0, 10);
const resMinDe = (ms) => { const d = resLocal(ms); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const resSumaDias = (dia, n) => { const p = String(dia).split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const resDiaSemana = (dia) => new Date(dia + 'T12:00:00Z').getUTCDay();   // 0 = domingo
const resEsFestivoFijo = (dia) => RES_FESTIVOS_FIJOS.indexOf(String(dia).slice(5)) >= 0;

// Los huecos que se pueden ofrecer.
//   datos: { empleados: [id, por orden de preferencia],
//            ocupadas: [{ e: empleado, i: inicio ISO, d: minutos }],
//            festivos: ['AAAA-MM-DD'], ausencias: [{ e: empleado, f: 'AAAA-MM-DD' }] }
// Devuelve [{ dia, horas: [{ h: 'HH:MM', e: [quién está libre, por orden] }] }].
// Una visita cabe si empieza y ACABA dentro de una franja y deja el margen con
// las citas que ya tiene esa persona, por delante y por detrás.
function resHuecos(cfg, ahoraMs, datos) {
  const d = datos || {};
  const emps = (d.empleados || []).filter(Boolean);
  if (!emps.length) return [];
  const fest = {}, aus = {}, ocup = {};
  (d.festivos || []).forEach((f) => { fest[String(f).slice(0, 10)] = true; });
  (d.ausencias || []).forEach((a) => { if (a) aus[a.e + '|' + String(a.f).slice(0, 10)] = true; });
  (d.ocupadas || []).forEach((o) => {
    const t = o ? Date.parse(o.i) : NaN;
    if (Number.isNaN(t)) return;
    (ocup[o.e] = ocup[o.e] || []).push([t, t + (Number(o.d) > 0 ? Number(o.d) : 60) * 60000]);
  });
  const desde = ahoraMs + cfg.antelacion_h * 3600000;
  const hoy = resDiaDe(ahoraMs);
  const dur = cfg.duracion_min * 60000, mar = cfg.margen_min * 60000;
  const dias = [];
  for (let n = 0; n <= cfg.dias_max; n++) {
    const dia = resSumaDias(hoy, n), ds = resDiaSemana(dia);
    if (ds === 0 || ds === 6 || fest[dia] || resEsFestivoFijo(dia)) continue;
    const presentes = emps.filter((e) => !aus[e + '|' + dia]);
    if (!presentes.length) continue;
    const horas = [];
    cfg.franjas.forEach((f) => {
      for (let m = f[0]; m + cfg.duracion_min <= f[1]; m += cfg.paso_min) {
        const ini = resInstante(dia, m);
        if (ini < desde) continue;
        const quien = presentes.filter((e) => !(ocup[e] || []).some((o) => o[0] < ini + dur + mar && o[1] > ini - mar));
        if (quien.length) horas.push({ h: resHHMM(m), e: quien });
      }
    });
    if (horas.length) dias.push({ dia, horas });
  }
  return dias;
}

// De qué va la visita, por lo que pidió el cliente al entrar. Manda la línea
// «Interés: …» si la hay; «electricidad» solo si no ha salido otra cosa, porque
// la palabra aparece en cualquier mensaje sobre la factura de la luz.
function resCategorias(motivo) {
  const todo = String(motivo == null ? '' : motivo);
  const linea = /^\s*inter[eé]s:\s*(.+)$/im.exec(todo);
  const t = (linea ? linea[1] : todo).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const c = [];
  if (/aerot|bomba de calor|caldera|calefaccion|suelo radiante/.test(t)) c.push('aerotermia');
  if (/solar|placa|panel|fotovolt|bateria|autoconsumo/.test(t)) c.push('solar');
  if (/aire acond|climatiz|split/.test(t)) c.push('aire_acondicionado');
  if (!c.length && /electric|cargador|punto de recarga/.test(t)) c.push('electricidad');
  return c;
}

// Con qué nombre se le saluda: el de pila, y solo a las personas.
function resNombrePila(nombre, tipo) {
  if ((tipo || 'particular') !== 'particular') return '';
  const p = String(nombre == null ? '' : nombre).trim().split(/\s+/)[0] || '';
  if (!p || /\d|@/.test(p)) return '';
  // Si la ficha está toda en mayúsculas o en minúsculas, como nombre propio.
  return p === p.toUpperCase() || p === p.toLowerCase() ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : p;
}

// Lo que manda la página, revisado. Devuelve { error, campo, codigo } o los datos limpios.
function resEntrada(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: 'El cuerpo tiene que ser un objeto JSON.' };
  const accion = String(b.accion == null ? 'ver' : b.accion);
  if (accion !== 'ver' && accion !== 'reservar') return { error: 'Acción no admitida.', campo: 'accion' };
  const t = String(b.t == null ? '' : b.t).trim();
  if (!/^[0-9a-f]{32,128}$/.test(t)) return { error: 'Enlace no válido.', codigo: 'no_valido' };
  if (accion === 'ver') return { accion, t };
  const dia = String(b.dia == null ? '' : b.dia).trim(), min = resMinutos(b.hora);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia + 'T12:00:00Z')) || Number.isNaN(min)) return { error: 'Falta el día o la hora.', campo: 'hora' };
  const direccion = resTexto(b.direccion, 200), poblacion = resTexto(b.poblacion, 80);
  if (direccion.length < 5) return { error: 'Falta la dirección de la visita.', campo: 'direccion' };
  if (poblacion.length < 2) return { error: 'Falta la población.', campo: 'poblacion' };
  const telefono = resTexto(b.telefono, 40);
  if (telefono && (telefono.replace(/\D/g, '').length < 9 || /[a-z]/i.test(telefono))) return { error: 'El teléfono no parece un teléfono.', campo: 'telefono' };
  return { accion, t, dia, hora: resHHMM(min), min, direccion, poblacion, telefono, nota: resParrafo(b.nota, 600) };
}

// La nota de la cita, como la verá quien va a la visita.
function resNota(e) {
  return ['Reservada por el cliente desde el enlace' + (e.telefono ? ' · Teléfono para ese día: ' + e.telefono : ''), e.nota]
    .filter(Boolean).join('\n');
}
// La línea del seguimiento del cliente, con la misma forma que las de la app.
function resBitacora(dia, hora) {
  const p = String(dia).split('-').map(Number);
  return 'Cita puesta: ' + String(p[2]).padStart(2, '0') + ' ' + RES_MESES[p[1] - 1] + ' a las ' + hora + ' · reservada por el cliente desde el enlace';
}
// --- PURO: fin ------------------------------------------------------------------

const TEL = '+34 696 284 058';
const MAX_CUERPO = 6000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// deno-lint-ignore no-explicit-any
type Cualquiera = any;

// La cita, como se le enseña al cliente: día y hora de Mallorca, y dónde.
function citaFuera(c: Cualquiera) {
  const ms = c && c.inicio ? Date.parse(c.inicio) : NaN;
  if (Number.isNaN(ms)) return null;
  return { dia: resDiaDe(ms), hora: resHHMM(resMinDe(ms)), duracion_min: c.duracion_min || 60, direccion: c.direccion || '', poblacion: c.poblacion || '' };
}

// El correo de confirmación, al momento. Si no sale, lo recoge la tarea
// programada de `recordatorio-citas` en su siguiente pasada.
async function avisar(citaId: string) {
  const clave = Deno.env.get('AVISOS_CLAVE') || '';
  if (clave.length < 24) return;
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), 12000);
  try {
    await fetch(Deno.env.get('SUPABASE_URL')! + '/functions/v1/recordatorio-citas', {
      method: 'POST', signal: corte.signal,
      headers: { 'Content-Type': 'application/json', 'x-clave': clave },
      body: JSON.stringify({ cita_id: citaId }),
    });
  } catch (_) { /* ya saldrá en la pasada */ }
  clearTimeout(reloj);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'Método no permitido: se llama con POST.' }, 405);

  const crudo = await req.text().catch(() => '');
  if (crudo.length > MAX_CUERPO) return json({ ok: false, error: 'El cuerpo es demasiado grande.' }, 413);
  let b: Cualquiera = null;
  try { b = JSON.parse(crudo); } catch { return json({ ok: false, error: 'El cuerpo no es JSON válido.' }, 400); }
  const e: Cualquiera = resEntrada(b);
  if (e.error) return json({ ok: false, error: e.error, campo: e.campo || null, codigo: e.codigo || null }, e.codigo === 'no_valido' ? 404 : 400);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const leer = async (contar: boolean) => {
    const { data, error } = await sb.rpc('reserva_ver', { p_token: e.t, p_contar: contar });
    if (error) {
      const falta = /reserva_ver|schema cache|PGRST202/i.test(error.message);
      return { fallo: falta ? 'Falta preparar la base: sql/etapa149_reserva_visita.sql.' : 'No se pudo leer: ' + error.message };
    }
    return { v: data as Cualquiera };
  };
  const huecosDe = (v: Cualquiera, cfg: Cualquiera) => v.config
    ? resHuecos(cfg, Date.now(), { empleados: v.empleados, ocupadas: v.ocupadas, festivos: v.festivos, ausencias: v.ausencias })
    : [];
  // deno-lint-ignore no-explicit-any
  const paraLaPagina = (dias: any[]) => dias.map((d) => ({ dia: d.dia, horas: d.horas.map((h: Cualquiera) => h.h) }));

  const r1 = await leer(e.accion === 'ver');
  if (r1.fallo) return json({ ok: false, error: r1.fallo }, 500);
  let v = r1.v;
  if (!v || !v.ok) return json({ ok: false, codigo: 'no_valido', error: 'Enlace no válido.' }, 404);

  const cfg = resConfig(v.config);
  const comun = (x: Cualquiera) => ({
    ok: true, idioma: RES_IDIOMAS.includes(x.idioma) ? x.idioma : 'es',
    nombre: resNombrePila(x.cliente?.nombre, x.cliente?.tipo), duracion_min: cfg.duracion_min, tel: TEL,
  });
  const noLibre = (x: Cualquiera) => json({ ...comun(x), estado: x.estado, cita: x.estado === 'caducado' ? null : citaFuera(x.cita) });

  if (v.estado !== 'libre') return noLibre(v);

  const huecos = huecosDe(v, cfg);
  if (e.accion === 'ver') {
    return json({ ...comun(v), estado: 'libre', direccion: v.cliente?.direccion || '', poblacion: v.cliente?.poblacion || '', dias: paraLaPagina(huecos) });
  }

  // --- reservar ---------------------------------------------------------------
  const ocupado = async () => {
    const r2 = await leer(false);
    if (r2.v && r2.v.ok && r2.v.estado !== 'libre') return noLibre(r2.v);
    const dias = r2.v && r2.v.ok ? paraLaPagina(huecosDe(r2.v, cfg)) : [];
    return json({ ok: false, codigo: 'ocupado', error: 'Esa hora ya no está libre.', dias }, 409);
  };
  const diaH = huecos.find((x) => x.dia === e.dia);
  const hueco = diaH ? diaH.horas.find((x: Cualquiera) => x.h === e.hora) : null;
  if (!hueco) return await ocupado();

  const inicio = new Date(resInstante(e.dia, e.min)).toISOString();
  const { data: hecho, error: errC } = await sb.rpc('reserva_confirmar', {
    p_token: e.t, p_inicio: inicio, p_empleados: hueco.e, p_duracion: cfg.duracion_min, p_margen: cfg.margen_min,
    p_categorias: resCategorias(v.cliente?.motivo), p_direccion: e.direccion, p_poblacion: e.poblacion,
    p_nota: resNota(e), p_bitacora: resBitacora(e.dia, e.hora),
  });
  if (errC) return json({ ok: false, error: 'No se pudo guardar la cita: ' + errC.message }, 500);
  const h = hecho as Cualquiera;
  if (!h || !h.ok) {
    if (h && (h.codigo === 'ocupado' || h.codigo === 'ya_reservada' || h.codigo === 'caducado')) return await ocupado();
    return json({ ok: false, codigo: (h && h.codigo) || null, error: 'No se pudo guardar la cita.' }, 400);
  }

  // El correo sale sin hacer esperar al cliente, si el entorno lo permite.
  const tarea = avisar(String(h.cita_id));
  const borde = (globalThis as Cualquiera).EdgeRuntime;
  if (borde && typeof borde.waitUntil === 'function') borde.waitUntil(tarea); else await tarea;

  v = { ...v, estado: 'reservada' };
  return json({
    ...comun(v), estado: 'reservada', recien: true, correo: !!v.cliente?.tiene_correo,
    cita: { dia: e.dia, hora: e.hora, duracion_min: cfg.duracion_min, direccion: e.direccion, poblacion: e.poblacion },
  });
});
