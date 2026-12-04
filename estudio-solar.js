/* =============================================================================
 * Sysefen · Estudio solar · el tejado sobre la ortofoto
 *
 * Dos partes:
 *   1. GEOMETRÍA (entre las marcas PURO): pasar de coordenadas a metros, saber
 *      hacia dónde mira un faldón y colocar los paneles dentro, con sus márgenes
 *      y obstáculos. No toca la pantalla: se prueba con pruebas/estudio-solar.js.
 *   2. EL MAPA: Leaflet + Geoman sobre la ortofoto del PNOA (IGN), como en la
 *      calculadora de la web. Pinta lo que hay en el estado y avisa a la app de
 *      lo que hace la persona (dibujar, mover un vértice, quitar un panel).
 *
 * Regla de la casa: aquí NO se calculan strings, producción ni dinero. Eso lo
 * hace la función `estudio-solar` del servidor. Aquí solo se mide y se dibuja.
 *
 * OJO con la precisión: la ortofoto tiene un píxel de unos 25 cm y los tejados
 * salen algo desplazados según la altura del edificio. El plano que sale de
 * aquí es una propuesta para el presupuesto, no un replanteo: las medidas se
 * confirman en la visita.
 * ============================================================================= */

// --- PURO: inicio (geometría del estudio solar)
const ES_RAD = Math.PI / 180;
const ES_EPS = 1e-6;

/** Metros que mide un grado de latitud y uno de longitud a esa latitud (elipsoide WGS84). */
export function metrosPorGrado(lat) {
  const a = 6378137, e2 = 0.00669437999014, s = Math.sin(lat * ES_RAD), w = 1 - e2 * s * s;
  return { lat: a * (1 - e2) / Math.pow(w, 1.5) * ES_RAD, lng: a / Math.sqrt(w) * Math.cos(lat * ES_RAD) * ES_RAD };
}
/** [lat, lng] → [x, y] en metros (x al este, y al norte) alrededor de `origen` [lat, lng]. */
export function aLocal(p, origen) {
  const k = metrosPorGrado(origen[0]);
  return [(p[1] - origen[1]) * k.lng, (p[0] - origen[0]) * k.lat];
}
/** Lo contrario: [x, y] en metros → [lat, lng]. */
export function aGeo(xy, origen) {
  const k = metrosPorGrado(origen[0]);
  return [origen[0] + xy[1] / k.lat, origen[1] + xy[0] / k.lng];
}
/** Centro (media de los vértices) de una lista de [lat, lng]: el origen de las cuentas de ese faldón. */
export function centroDe(puntos) {
  const n = puntos.length || 1;
  return [puntos.reduce((t, p) => t + p[0], 0) / n, puntos.reduce((t, p) => t + p[1], 0) / n];
}

/** Superficie con signo de un polígono [[x, y]…] en m²: positiva si va en sentido antihorario. */
export function areaConSigno(pol) {
  let s = 0;
  for (let i = 0; i < pol.length; i++) { const a = pol[i], b = pol[(i + 1) % pol.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
export function areaPoligono(pol) { return Math.abs(areaConSigno(pol)); }

export function puntoDentro(p, pol) {
  let dentro = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
  }
  return dentro;
}
export function distPuntoSegmento(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function esLado(p, a, b) { return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }
export function segmentosCortan(a, b, c, d) {
  const d1 = esLado(a, c, d), d2 = esLado(b, c, d), d3 = esLado(c, a, b), d4 = esLado(d, a, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
export function distSegmentos(a, b, c, d) {
  if (segmentosCortan(a, b, c, d)) return 0;
  return Math.min(distPuntoSegmento(a, c, d), distPuntoSegmento(b, c, d), distPuntoSegmento(c, a, b), distPuntoSegmento(d, a, b));
}

/** Azimut con el criterio de PVGIS (0 = sur, 90 = oeste, −90 = este, ±180 = norte) a partir del rumbo (0 = norte, 90 = este). */
export function azimutDeRumbo(rumbo) {
  let a = (rumbo - 180) % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return Math.round(a * 10) / 10 || 0;
}
/** Hacia dónde cae el agua si el alero es el lado `i` del polígono: la perpendicular a ese lado, hacia fuera. */
export function azimutDeAlero(pol, i) {
  const n = pol.length, a = pol[((i % n) + n) % n], b = pol[(((i + 1) % n) + n) % n];
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  const s = areaConSigno(pol) >= 0 ? 1 : -1;            // antihorario: lo de fuera queda a la derecha del lado
  const nx = s * dy / l, ny = -s * dx / l;
  return azimutDeRumbo(Math.atan2(nx, ny) / ES_RAD);
}
/** El lado del polígono que mejor hace de alero para ese azimut (el que mira más hacia allí). */
export function aleroDeAzimut(pol, azimut) {
  let mejor = 0, menor = Infinity;
  for (let i = 0; i < pol.length; i++) {
    let d = Math.abs(azimutDeAlero(pol, i) - azimut); if (d > 180) d = 360 - d;
    if (d < menor - 1e-9) { menor = d; mejor = i; }
  }
  return mejor;
}
/** El lado más cercano a un punto (para elegir el alero tocando el mapa). */
export function ladoMasCercano(pol, p) {
  let mejor = 0, menor = Infinity;
  for (let i = 0; i < pol.length; i++) { const d = distPuntoSegmento(p, pol[i], pol[(i + 1) % pol.length]); if (d < menor) { menor = d; mejor = i; } }
  return mejor;
}
export function nombreOrientacion(azimut) {
  const a = Number(azimut) || 0;
  const N = [[-180, 'Norte'], [-135, 'Noreste'], [-90, 'Este'], [-45, 'Sureste'], [0, 'Sur'], [45, 'Suroeste'], [90, 'Oeste'], [135, 'Noroeste'], [180, 'Norte']];
  let mejor = N[0];
  N.forEach((x) => { if (Math.abs(a - x[0]) < Math.abs(a - mejor[0])) mejor = x; });
  return mejor[1];
}

/** Los dos ejes del faldón: `u` a lo largo del alero (de izquierda a derecha mirando el tejado desde abajo) y `v` cuesta arriba. */
export function ejesDeAzimut(azimut) {
  const r = (Number(azimut) + 180) * ES_RAD, d = [Math.sin(r), Math.cos(r)];   // hacia donde mira el panel
  const v = [-d[0], -d[1]];
  return { u: [v[1], -v[0]], v };
}
const esUV = (p, e) => [p[0] * e.u[0] + p[1] * e.u[1], p[0] * e.v[0] + p[1] * e.v[1]];
const esXY = (q, e) => [q[0] * e.u[0] + q[1] * e.v[0], q[0] * e.u[1] + q[1] * e.v[1]];

/* ¿Cabe el rectángulo [u1,u2]×[v1,v2] dentro del polígono dejando `margen` a los bordes, y sin acercarse a los obstáculos? */
function esRectLados(u1, v1, u2, v2) { return [[[u1, v1], [u2, v1]], [[u2, v1], [u2, v2]], [[u2, v2], [u1, v2]], [[u1, v2], [u1, v1]]]; }
function esDistRectSeg(u1, v1, u2, v2, lados, a, b) {
  const dentroR = (p) => p[0] >= u1 && p[0] <= u2 && p[1] >= v1 && p[1] <= v2;
  if (dentroR(a) || dentroR(b)) return 0;
  let m = Infinity;
  for (let i = 0; i < 4; i++) { const d = distSegmentos(lados[i][0], lados[i][1], a, b); if (d < m) m = d; if (m === 0) break; }
  return m;
}
function esCabe(u1, v1, u2, v2, pol, margen, obst, margenObst) {
  const esq = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
  for (let i = 0; i < 4; i++) if (!puntoDentro(esq[i], pol)) return false;
  const lados = esRectLados(u1, v1, u2, v2);
  for (let i = 0; i < pol.length; i++) if (esDistRectSeg(u1, v1, u2, v2, lados, pol[i], pol[(i + 1) % pol.length]) < margen - ES_EPS) return false;
  const c = [(u1 + u2) / 2, (v1 + v2) / 2];
  for (let k = 0; k < obst.length; k++) {
    const o = obst[k];
    if (puntoDentro(c, o)) return false;
    for (let i = 0; i < o.length; i++) if (esDistRectSeg(u1, v1, u2, v2, lados, o[i], o[(i + 1) % o.length]) < margenObst - ES_EPS) return false;
  }
  return true;
}

/** Lo que ocupa un panel visto desde arriba y cada cuánto se repite, en metros. */
export function huellaPanel(o) {
  const cos = Math.cos((Number(o.inclinacion) || 0) * ES_RAD), sen = Math.sin((Number(o.inclinacion) || 0) * ES_RAD);
  const vertical = o.orientacion !== 'horizontal';
  const a = vertical ? o.ancho : o.largo, b = vertical ? o.largo : o.ancho;    // a: a lo largo del alero; b: cuesta arriba
  const sepCol = Math.max(0, Number(o.sep_col) || 0), sepFila = Math.max(0, Number(o.sep_fila) || 0);
  // Inclinada: el panel va tumbado sobre el faldón, así que desde arriba todo lo de «cuesta arriba» se ve acortado.
  // Plana: el panel va levantado sobre su estructura y entre filas se deja un pasillo en horizontal.
  const plana = o.tipo === 'plana';
  return { a, b, fu: a, fv: b * cos, pasoU: a + sepCol, pasoV: b * cos + (plana ? sepFila : sepFila * cos), alto: b * sen, plana };
}

/**
 * En cubierta plana, la separación en horizontal entre una fila y la siguiente para que no se den sombra:
 * d = h · k, con k = 1 / tan(61° − latitud) y h lo que levanta la fila (IDAE, Pliego de Condiciones Técnicas de
 * Instalaciones Conectadas a Red, PCT-C-REV julio 2011, anexo III, apartado 5: garantiza 4 horas de sol en torno al
 * mediodía del solsticio de invierno). Vale para filas mirando al sur; con otro azimut es una referencia.
 */
export function pasilloEntreFilas(lat, alto) {
  const g = 61 - Math.abs(Number(lat) || 0);
  if (!(g > 1) || !(alto > 0)) return 0;
  return alto / Math.tan(g * ES_RAD);
}

/**
 * Coloca los paneles en un faldón.
 *   pol       [[x, y]…] en metros
 *   o         { azimut, inclinacion, tipo: 'inclinada' | 'plana', largo, ancho, orientacion: 'vertical' | 'horizontal',
 *               margen, sep_col, sep_fila, obstaculos: [[[x, y]…]…], margen_obst, quitados: [[x, y]…] }
 * Devuelve { paneles: [{ fila, col, esquinas: [[x, y]×4], centro: [x, y], quitado }], n, filas, columnas, huella }.
 * La fila 0 es la del alero y la columna 0 la de la izquierda mirando el tejado desde abajo.
 */
export function colocarPaneles(pol, o) {
  const vacio = { paneles: [], n: 0, filas: 0, columnas: 0, huella: null };
  if (!pol || pol.length < 3 || !(o.largo > 0) || !(o.ancho > 0)) return vacio;
  const ejes = ejesDeAzimut(o.azimut), h = huellaPanel(o);
  const margen = Math.max(0, Number(o.margen) || 0), margenObst = Math.max(0, Number(o.margen_obst) || 0);
  const P = pol.map((p) => esUV(p, ejes)), O = (o.obstaculos || []).filter((x) => x && x.length >= 3).map((x) => x.map((p) => esUV(p, ejes)));
  let u1 = Infinity, u2 = -Infinity, v1 = Infinity, v2 = -Infinity;
  P.forEach((p) => { u1 = Math.min(u1, p[0]); u2 = Math.max(u2, p[0]); v1 = Math.min(v1, p[1]); v2 = Math.max(v2, p[1]); });
  u1 += margen; u2 -= margen; v1 += margen; v2 -= margen;
  if (u2 - u1 < h.fu - ES_EPS || v2 - v1 < h.fv - ES_EPS) return Object.assign(vacio, { huella: h });
  if ((u2 - u1) / h.pasoU > 400 || (v2 - v1) / h.pasoV > 400) return Object.assign(vacio, { huella: h, demasiado: true });

  const rejilla = (u0, v0) => {
    const lista = [];
    for (let f = 0; v0 + f * h.pasoV + h.fv <= v2 + ES_EPS; f++) {
      for (let c = 0; u0 + c * h.pasoU + h.fu <= u2 + ES_EPS; c++) {
        const a = u0 + c * h.pasoU, b = v0 + f * h.pasoV;
        if (esCabe(a, b, a + h.fu, b + h.fv, P, margen, O, margenObst)) lista.push([f, c, a, b]);
      }
    }
    return lista;
  };
  // Se prueba la rejilla desplazada en varios puntos y se queda la que más paneles mete.
  const NU = 8, NV = 6;
  let mejor = null, mu = u1, mv = v1;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const u0 = u1 + i * h.pasoU / NU, v0 = v1 + j * h.pasoV / NV, r = rejilla(u0, v0);
    if (!mejor || r.length > mejor.length) { mejor = r; mu = u0; mv = v0; }
  }
  if (!mejor || !mejor.length) return Object.assign(vacio, { huella: h });
  // Y se centra en el hueco, si al centrarla no se pierde ninguno.
  const centrar = (eje) => {
    let a = Infinity, b = -Infinity;
    mejor.forEach((x) => { const q = eje ? x[3] : x[2]; a = Math.min(a, q); b = Math.max(b, q + (eje ? h.fv : h.fu)); });
    const d = eje ? ((v2 - b) - (a - v1)) / 2 : ((u2 - b) - (a - u1)) / 2;
    if (Math.abs(d) < 0.005) return;
    const r = rejilla(mu + (eje ? 0 : d), mv + (eje ? d : 0));
    if (r.length >= mejor.length) { mejor = r; if (eje) mv += d; else mu += d; }
  };
  centrar(0); centrar(1);

  const f0 = Math.min.apply(null, mejor.map((x) => x[0])), c0 = Math.min.apply(null, mejor.map((x) => x[1]));
  const quit = (o.quitados || []), tol = Math.min(h.fu, h.fv) * 0.45;
  const paneles = mejor.map((x) => {
    const a = x[2], b = x[3];
    const esquinas = [[a, b], [a + h.fu, b], [a + h.fu, b + h.fv], [a, b + h.fv]].map((q) => esXY(q, ejes));
    const centro = esXY([a + h.fu / 2, b + h.fv / 2], ejes);
    return { fila: x[0] - f0, col: x[1] - c0, esquinas, centro, quitado: quit.some((q) => Math.hypot(q[0] - centro[0], q[1] - centro[1]) < tol) };
  });
  const filas = Math.max.apply(null, paneles.map((p) => p.fila)) + 1, columnas = Math.max.apply(null, paneles.map((p) => p.col)) + 1;
  return { paneles, n: paneles.filter((p) => !p.quitado).length, filas, columnas, huella: h };
}

/**
 * El orden en que se cablean los paneles: en serpiente, fila a fila, para que el final de una fila quede junto al
 * principio de la siguiente. `inicio`: 'abajo-izq' | 'abajo-der' | 'arriba-izq' | 'arriba-der'.
 */
export function ordenSerpiente(paneles, inicio) {
  const act = (paneles || []).filter((p) => !p.quitado), arriba = /^arriba/.test(inicio || ''), der = /der$/.test(inicio || '');
  const filas = {};
  act.forEach((p) => { (filas[p.fila] = filas[p.fila] || []).push(p); });
  const claves = Object.keys(filas).map(Number).sort((a, b) => (arriba ? b - a : a - b));
  const orden = [];
  claves.forEach((f, i) => {
    const fila = filas[f].sort((a, b) => a.col - b.col);
    const alReves = (i % 2 === 1) !== der;
    (alReves ? fila.reverse() : fila).forEach((p) => orden.push(p));
  });
  return orden;
}
/** Reparte ese orden en strings de las longitudes dadas: devuelve, por panel, el número de string (0, 1, 2…) o −1 si no le toca ninguno. */
export function repartirEnStrings(orden, longitudes) {
  const fuera = [];
  let i = 0;
  (longitudes || []).forEach((n, s) => { for (let k = 0; k < n && i < orden.length; k++, i++) fuera.push({ panel: orden[i], string: s, puesto: k + 1 }); });
  for (; i < orden.length; i++) fuera.push({ panel: orden[i], string: -1, puesto: 0 });
  return fuera;
}

/** Todo lo de un faldón de una vez, a partir de cómo se guarda: puntos en [lat, lng] y medidas en metros. */
export function calcularFaldon(f, panel) {
  const puntos = (f && f.puntos) || [];
  if (puntos.length < 3 || !panel) return { origen: null, pol: [], area_planta: 0, area_real: 0, paneles: [], n: 0, filas: 0, columnas: 0, kwp: 0 };
  const origen = centroDe(puntos), pol = puntos.map((p) => aLocal(p, origen));
  const inclinacion = Number(f.inclinacion) || 0, plana = f.tipo === 'plana';
  const r = colocarPaneles(pol, {
    azimut: Number(f.azimut) || 0, inclinacion, tipo: plana ? 'plana' : 'inclinada', largo: panel.largo_m, ancho: panel.ancho_m,
    orientacion: f.orientacion, margen: f.margen, sep_col: f.sep_col, sep_fila: f.sep_fila,
    obstaculos: (f.obstaculos || []).map((ob) => ob.map((p) => aLocal(p, origen))), margen_obst: f.margen_obst,
    quitados: (f.quitados || []).map((p) => aLocal(p, origen)),
  });
  const area = areaPoligono(pol);
  return Object.assign(r, {
    origen, pol, area_planta: area, area_real: plana ? area : area / Math.max(0.2, Math.cos(inclinacion * ES_RAD)),
    kwp: r.n * (Number(panel.wp) || 0) / 1000,
  });
}
// --- PURO: fin

/* =============================================================================
 * EL MAPA
 *
 * La app repinta la pantalla entera cada vez (innerHTML), así que el mapa vive
 * en una caja propia que se guarda aquí y se vuelve a colgar de su sitio después
 * de cada repintado (montar). Lo que se ve sale siempre del estado que manda la
 * app (pintar): aquí no se guarda nada del estudio.
 * ============================================================================= */
const LIBS = {
  leafletJs: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  leafletCss: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  geomanJs: 'https://unpkg.com/@geoman-io/leaflet-geoman-free@2.17.0/dist/leaflet-geoman.min.js',
  geomanCss: 'https://unpkg.com/@geoman-io/leaflet-geoman-free@2.17.0/dist/leaflet-geoman.css',
};
const PNOA = 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&TileMatrix={z}&TileRow={y}&TileCol={x}&format=image/jpeg';
const CATASTRO = 'https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx';
// Colores sobre la foto aérea (no son del tema de la app: tienen que verse sobre tejas, grava y chapa).
export const COLORES_FALDON = ['#f2c200', '#38bdf8', '#f97316', '#e879f9', '#22c55e', '#f43f5e'];
export const COLORES_STRING = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d', '#4f46e5', '#b45309', '#0d9488', '#be123c'];
const COLOR_PANEL = '#1e3a5f';

let Lf = null, mapa = null, caja = null, cargando = null;
let gFaldones = null, gPaneles = null, gLineas = null, capaCatastro = null;
let escucha = {}, modo = null, pintado = null;

function poner(tag, attrs) {
  return new Promise((ok, mal) => {
    const el = document.createElement(tag);
    Object.keys(attrs).forEach((k) => { el[k] = attrs[k]; });
    el.onload = () => ok(); el.onerror = () => mal(new Error('No se pudo cargar ' + (attrs.src || attrs.href)));
    document.head.appendChild(el);
  });
}
/** Baja Leaflet y Geoman la primera vez que se abre un estudio (el resto de la app no los necesita). */
export function cargarLibrerias() {
  if (Lf) return Promise.resolve(Lf);
  if (cargando) return cargando;
  cargando = (async () => {
    const estilo = document.createElement('style');
    estilo.textContent = '.es-cota{background:rgba(20,23,15,.78);color:#fff;border:0;box-shadow:none;font:600 11px/1 system-ui,sans-serif;padding:3px 5px;border-radius:5px}'
      + '.es-cota:before{display:none}.es-alero{background:#f2c200;color:#14170f;border:0;box-shadow:none;font:700 10px/1 system-ui,sans-serif;letter-spacing:.06em;padding:3px 6px;border-radius:5px}'
      + '.es-alero:before{display:none}.es-polo{background:#fff;color:#14170f;border:0;box-shadow:0 1px 3px rgba(0,0,0,.4);font:700 11px/1 system-ui,sans-serif;padding:2px 5px;border-radius:99px}.es-polo:before{display:none}'
      + '.leaflet-container{font:inherit;background:#8d8c86}.es-mapa-caja{position:absolute;inset:0}';
    await Promise.all([poner('link', { rel: 'stylesheet', href: LIBS.leafletCss }), poner('link', { rel: 'stylesheet', href: LIBS.geomanCss })].map((p) => p.catch(() => {})));
    // Detrás de la hoja de Leaflet, para que manden estos estilos. El fondo del mapa es un gris medio: en Safari, al ampliar
    // la foto por encima de su resolución, queda una rendija de un píxel entre teselas y sobre un fondo oscuro se veía una raya.
    document.head.appendChild(estilo);
    await poner('script', { src: LIBS.leafletJs });
    await poner('script', { src: LIBS.geomanJs });
    Lf = window.L;
    if (!Lf || !Lf.PM) throw new Error('El mapa no se pudo preparar (faltan sus librerías).');
    return Lf;
  })().catch((e) => { cargando = null; throw e; });
  return cargando;
}
export const mapaListo = () => !!mapa;
/** ¿Están ya bajados Leaflet y Geoman? (El mapa se crea después, al colgarlo: no es lo mismo.) */
export const libreriasListas = () => !!Lf;

const puntosDe = (capa) => { const ll = capa.getLatLngs(); return (Array.isArray(ll[0]) ? ll[0] : ll).map((p) => [p.lat, p.lng]); };

/**
 * Cuelga el mapa de `sitio` (un elemento vacío con alto). La primera vez lo crea.
 *   o.centro [lat, lng], o.zoom
 *   o.escucha { alDibujar(tipo, puntos), alEditar(idFaldon, puntos), alEditarObstaculo(idFaldon, i, puntos),
 *               alPanel(idFaldon, centro [lat, lng], estabaQuitado), alFaldon(id), alAlero(idFaldon, lado), alMover(lat, lng, zoom) }
 */
export function montar(sitio, o) {
  if (!Lf || !sitio) return false;
  escucha = (o && o.escucha) || escucha || {};
  if (!mapa) {
    caja = document.createElement('div');
    caja.className = 'es-mapa-caja';
    sitio.appendChild(caja);
    mapa = Lf.map(caja, { center: (o && o.centro) || [39.57, 2.65], zoom: (o && o.zoom) || 11, maxZoom: 22, attributionControl: true,   // zoom entero: con medios zooms salían rayas entre las teselas
      // En las capturas del manual (ventana sin pantalla) el fundido de las teselas no avanza y la foto aérea se quedaba invisible.
      fadeAnimation: !window.__manual });
    Lf.tileLayer(PNOA, { maxNativeZoom: 19, maxZoom: 22, attribution: 'Ortofoto PNOA © IGN' }).addTo(mapa);
    capaCatastro = Lf.tileLayer.wms(CATASTRO, { layers: 'Catastro', format: 'image/png', transparent: true, maxZoom: 22, attribution: '© D. G. del Catastro' });
    // (Nombres sin «Pane» dentro: Leaflet lo quita al poner la clase y «esPaneles» se quedaba en «esles».)
    ['esFaldones', 'esModulos', 'esLineas'].forEach((n, i) => { mapa.createPane(n).style.zIndex = String(410 + i * 10); });
    mapa.getPane('esLineas').style.pointerEvents = 'none';
    gFaldones = Lf.layerGroup().addTo(mapa); gPaneles = Lf.layerGroup().addTo(mapa); gLineas = Lf.layerGroup().addTo(mapa);
    try { mapa.pm.setLang('es'); } catch (_) { /* sin traducción */ }
    mapa.pm.setGlobalOptions({ snappable: true, snapDistance: 14, allowSelfIntersection: false });
    mapa.on('pm:create', (e) => {
      const pts = puntosDe(e.layer), t = modo;
      e.layer.remove(); modo = null;
      if (pts.length >= 3 && escucha.alDibujar) escucha.alDibujar(t || 'faldon', pts); else repintar();
    });
    mapa.on('click', (e) => { if (modo === 'alero') clicAlero(e.latlng); });
    mapa.on('moveend', () => { if (escucha.alMover) { const c = mapa.getCenter(); escucha.alMover(c.lat, c.lng, mapa.getZoom()); } });
  } else if (caja.parentNode !== sitio) {
    sitio.appendChild(caja);
  }
  mapa.invalidateSize({ animate: false });
  return true;
}
export function irA(lat, lng, zoom) { if (mapa) mapa.setView([lat, lng], zoom || 20, { animate: false }); }
export function encuadrar(puntos) { if (mapa && puntos && puntos.length) mapa.fitBounds(Lf.latLngBounds(puntos), { maxZoom: 21, padding: [30, 30], animate: false }); }
export function verCatastro(si) { if (!mapa) return; if (si) capaCatastro.addTo(mapa); else capaCatastro.remove(); }

/** Empieza a dibujar un polígono: 'faldon' u 'obstaculo'. Se termina tocando el primer punto. */
export function dibujar(tipo, color) {
  if (!mapa) return;
  cancelar();
  soltarTiradores();
  modo = tipo;
  const c = color || (tipo === 'obstaculo' ? '#ef4444' : COLORES_FALDON[0]);
  mapa.pm.enableDraw('Polygon', { snappable: true, snapDistance: 14, allowSelfIntersection: false, templineStyle: { color: c, weight: 2 }, hintlineStyle: { color: c, weight: 2, dashArray: '5,5' }, pathOptions: { color: c, weight: 2, fillOpacity: 0.2 } });
}
/** Modo «toca el alero»: el siguiente toque sobre el mapa elige el lado más cercano del faldón elegido. */
export function elegirAlero() { if (!mapa) return; cancelar(); soltarTiradores(); modo = 'alero'; }
/**
 * Mientras se dibuja o se elige el alero, el faldón elegido deja de ser editable: sus tiradores (esquinas y puntos medios)
 * se comen el toque, y al dibujar el faldón de al lado, que comparte cumbrera, la esquina no se ponía. El imán a sus
 * esquinas sigue funcionando. Al acabar se vuelve a pintar y recupera los tiradores.
 */
function soltarTiradores() { if (gFaldones) gFaldones.eachLayer((c) => { try { if (c.pm && c.pm.enabled()) c.pm.disable(); } catch (_) { /* sin tiradores */ } }); }
/** Vuelve a pintar lo último (para devolver los tiradores tras cancelar un dibujo). */
export function repintar() { if (mapa && pintado) pintar(pintado); }
export function cancelar() { if (!mapa) return; try { mapa.pm.disableDraw(); } catch (_) { /* nada que parar */ } modo = null; }
export const modoActual = () => modo;

function clicAlero(latlng) {
  const f = pintado && pintado.faldones.find((x) => x.id === pintado.sel);
  modo = null;
  if (!f || !f.calculo.origen) return repintar();
  const lado = ladoMasCercano(f.calculo.pol, aLocal([latlng.lat, latlng.lng], f.calculo.origen));
  if (escucha.alAlero) escucha.alAlero(f.id, lado);
}

/**
 * Pinta el estudio. estado = { sel, faldones: [{ id, color, puntos, obstaculos, alero, calculo (de calcularFaldon),
 *   strings: [{ panel (índice en calculo.paneles), string, puesto }] }] }.
 * `soloPaneles`: no rehace los contornos (para no soltar el vértice que se está arrastrando).
 */
export function pintar(estado, soloPaneles) {
  pintado = estado;
  if (!mapa) return;
  if (!soloPaneles) {
    gFaldones.clearLayers();
    estado.faldones.forEach((f) => {
      if (!f.puntos || f.puntos.length < 3) return;
      const sel = f.id === estado.sel;
      const capa = Lf.polygon(f.puntos, { pane: 'esFaldones', color: f.color, weight: sel ? 3 : 2, fillColor: f.color, fillOpacity: sel ? 0.16 : 0.08 }).addTo(gFaldones);
      capa.on('click', (e) => { if (modo === 'alero') return clicAlero(e.latlng); if (modo) return; Lf.DomEvent.stopPropagation(e); if (escucha.alFaldon) escucha.alFaldon(f.id); });
      if (sel) {
        capa.pm.enable({ allowSelfIntersection: false, snappable: true });
        capa.on('pm:edit', () => { if (escucha.alEditar) escucha.alEditar(f.id, puntosDe(capa)); });
      }
      (f.obstaculos || []).forEach((ob, i) => {
        if (!ob || ob.length < 3) return;
        const o = Lf.polygon(ob, { pane: 'esFaldones', color: '#ef4444', weight: 2, fillColor: '#ef4444', fillOpacity: 0.3, dashArray: '4,4' }).addTo(gFaldones);
        if (sel) { o.pm.enable({ allowSelfIntersection: false }); o.on('pm:edit', () => { if (escucha.alEditarObstaculo) escucha.alEditarObstaculo(f.id, i, puntosDe(o)); }); }
      });
    });
  }
  gPaneles.clearLayers(); gLineas.clearLayers();
  estado.faldones.forEach((f) => {
    const c = f.calculo;
    if (!c || !c.origen) return;
    const sel = f.id === estado.sel, deString = {};
    (f.strings || []).forEach((s) => { deString[s.panel] = s; });
    c.paneles.forEach((p, i) => {
      const s = deString[i], conString = s && s.string >= 0;
      const estilo = p.quitado
        ? { pane: 'esModulos', color: '#fff', weight: 1, opacity: 0.7, dashArray: '3,3', fillColor: '#fff', fillOpacity: 0.05 }
        : { pane: 'esModulos', color: '#fff', weight: 1, opacity: 0.9, fillColor: conString ? COLORES_STRING[s.string % COLORES_STRING.length] : COLOR_PANEL, fillOpacity: 0.86 };
      const capa = Lf.polygon(p.esquinas.map((q) => aGeo(q, c.origen)), estilo).addTo(gPaneles);
      if (conString) capa.bindTooltip('String ' + (s.etiqueta || s.string + 1) + ' · panel ' + s.puesto, { direction: 'top', sticky: true });
      capa.on('click', (e) => {
        if (modo === 'alero') return clicAlero(e.latlng);
        if (modo) return;
        Lf.DomEvent.stopPropagation(e);
        if (!sel) { if (escucha.alFaldon) escucha.alFaldon(f.id); return; }
        if (escucha.alPanel) escucha.alPanel(f.id, aGeo(p.centro, c.origen), !!p.quitado);
      });
    });
    // El recorrido de cada string, del + al −.
    const porString = {};
    (f.strings || []).filter((s) => s.string >= 0).forEach((s) => { (porString[s.string] = porString[s.string] || []).push(s); });
    Object.keys(porString).forEach((k) => {
      const lista = porString[k].sort((a, b) => a.puesto - b.puesto), ptos = lista.map((s) => aGeo(c.paneles[s.panel].centro, c.origen));
      if (ptos.length < 2) return;
      Lf.polyline(ptos, { pane: 'esLineas', color: '#fff', weight: 2, opacity: 0.95, interactive: false }).addTo(gLineas);
      const et = lista[0].etiqueta || String(Number(k) + 1);
      Lf.tooltip({ permanent: true, direction: 'center', className: 'es-polo', pane: 'esLineas' }).setLatLng(ptos[0]).setContent(et + ' +').addTo(gLineas);
      Lf.tooltip({ permanent: true, direction: 'center', className: 'es-polo', pane: 'esLineas' }).setLatLng(ptos[ptos.length - 1]).setContent(et + ' −').addTo(gLineas);
    });
    // Del faldón elegido: el alero y lo que mide cada lado.
    if (sel && c.pol.length >= 3) {
      const n = c.pol.length, i = ((Number(f.alero) || 0) % n + n) % n;
      c.pol.forEach((a, k) => {
        const b = c.pol[(k + 1) % n], largo = Math.hypot(b[0] - a[0], b[1] - a[1]), medio = aGeo([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c.origen);
        // La etiqueta, por fuera del tejado: en el punto medio de cada lado está el tirador de Geoman para partirlo.
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, deLado = Math.abs(mx) > Math.abs(my);
        const hacia = deLado ? (mx > 0 ? 'right' : 'left') : (my > 0 ? 'top' : 'bottom'), fuera = Lf.point(deLado ? (mx > 0 ? 6 : -6) : 0, deLado ? 0 : (my > 0 ? -6 : 6));
        if (k === i && f.tipo !== 'plana') {
          Lf.polyline([aGeo(a, c.origen), aGeo(b, c.origen)], { pane: 'esLineas', color: '#f2c200', weight: 6, opacity: 0.95, interactive: false }).addTo(gLineas);
          Lf.tooltip({ permanent: true, direction: hacia, className: 'es-alero', pane: 'esLineas', offset: fuera }).setLatLng(medio).setContent('ALERO · ' + largo.toFixed(1).replace('.', ',') + ' m').addTo(gLineas);
        } else if (largo >= 1) {
          Lf.tooltip({ permanent: true, direction: hacia, className: 'es-cota', pane: 'esLineas', offset: fuera }).setLatLng(medio).setContent(largo.toFixed(1).replace('.', ',') + ' m').addTo(gLineas);
        }
      });
    }
  });
}

/** Buscador de direcciones del IGN (CartoCiudad), con Baleares por delante. Devuelve [{ texto, lat, lng, id, type, portal }]. */
export async function buscarDireccion(q) {
  const r = await fetch('https://www.cartociudad.es/geocoder/api/geocoder/candidates?limit=8&q=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('El buscador de direcciones no contesta (' + r.status + ').');
  const d = await r.json();
  const lista = Array.isArray(d) ? d : [];
  return lista.filter((x) => x.provinceCode === '07').concat(lista.filter((x) => x.provinceCode !== '07')).slice(0, 6)
    .map((x) => ({ texto: x.address + (x.muni ? ', ' + x.muni : ''), lat: x.lat == null ? null : Number(x.lat), lng: x.lng == null ? null : Number(x.lng), id: x.id, type: x.type, portal: x.portalNumber == null ? '' : x.portalNumber }));
}
/** Algunos resultados vienen sin coordenadas: se piden aparte. */
export async function coordenadasDe(it) {
  if (it.lat != null && it.lng != null) return { lat: it.lat, lng: it.lng };
  const r = await fetch('https://www.cartociudad.es/geocoder/api/geocoder/find?id=' + encodeURIComponent(it.id) + '&type=' + encodeURIComponent(it.type) + '&portal=' + encodeURIComponent(it.portal || ''));
  if (!r.ok) throw new Error('No se pudo situar esa dirección (' + r.status + ').');
  const d = await r.json();
  if (d == null || d.lat == null) throw new Error('Esa dirección no trae coordenadas: acércate a mano en el mapa.');
  return { lat: Number(d.lat), lng: Number(d.lng) };
}
