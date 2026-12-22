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
/* ---------- el alero, por los faldones de al lado (V39.1, Enzo, 22-12-2026) ----------
 * «A dos aguas me sigue dando el alero en un lateral y la casa queda como una rampa.» Dos faldones dibujados uno a uno
 * que comparten un lado: ese lado es la cumbrera (o una lima, a cuatro aguas), nunca el alero, y el alero de cada uno
 * es el lado libre que mira justo al contrario. Todo en metros, con los polígonos en los mismos ejes. */
/** Cuánto comparten dos lados (a-b y c-d), en metros: 0 si no van uno sobre el otro (más de ~15° o a más de `tol`). */
function esTramoComun(a, b, c, d, tol) {
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(d[0] - c[0], d[1] - c[1]);
  if (l1 < 1e-6 || l2 < 1e-6) return 0;
  const u = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], w = [(d[0] - c[0]) / l2, (d[1] - c[1]) / l2];
  if (Math.abs(u[0] * w[1] - u[1] * w[0]) > 0.26) return 0;
  const tc = (c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1], td = (d[0] - a[0]) * u[0] + (d[1] - a[1]) * u[1];
  const de = Math.max(0, Math.min(tc, td)), hasta = Math.min(l1, Math.max(tc, td));
  if (hasta - de <= 0) return 0;
  const p = [a[0] + u[0] * de, a[1] + u[1] * de], q = [a[0] + u[0] * hasta, a[1] + u[1] * hasta];
  return distPuntoSegmento(p, c, d) <= tol && distPuntoSegmento(q, c, d) <= tol ? hasta - de : 0;
}
/** Los lados de `pol` que comparte con alguno de `otros`: [{ lado, largo }]. Cuenta si comparten 1 m o la mitad del lado más corto. */
export function ladosCompartidos(pol, otros, tol) {
  const t = tol == null ? 0.5 : tol, sale = [];
  if (!pol || pol.length < 3) return sale;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let largo = 0;
    (otros || []).forEach((o) => {
      for (let j = 0; o && j < o.length; j++) {
        const c = o[j], d = o[(j + 1) % o.length], comun = esTramoComun(a, b, c, d, t);
        if (comun >= Math.min(1, 0.5 * Math.min(l1, Math.hypot(d[0] - c[0], d[1] - c[1]))) && comun > largo) largo = comun;
      }
    });
    if (largo > 0) sale.push({ lado: i, largo });
  }
  return sale;
}
/**
 * El alero que le toca a un faldón por sus vecinos: si comparte algún lado con otro faldón, el lado libre que mira
 * más al contrario de lo compartido. −1 si no comparte ninguno, o si no hay un lado libre que mire hacia fuera.
 */
export function aleroPorVecinos(pol, otros, tol) {
  const comp = ladosCompartidos(pol, otros, tol);
  if (!comp.length) return -1;
  const n = pol.length, s = areaConSigno(pol) >= 0 ? 1 : -1;
  const normal = (i) => { const a = pol[i], b = pol[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [s * dy / l, -s * dx / l]; };
  let nx = 0, ny = 0;
  comp.forEach((c) => { const v = normal(c.lado); nx += v[0] * c.largo; ny += v[1] * c.largo; });
  const m = Math.hypot(nx, ny);
  if (m < 1e-6) return -1;
  let mejor = -1, mas = 0.3;                       // menos que eso no mira «al contrario»: es un lateral
  for (let i = 0; i < n; i++) {
    if (comp.some((c) => c.lado === i)) continue;
    const v = normal(i), cos = -(v[0] * nx + v[1] * ny) / m;
    if (cos > mas + 1e-9) { mas = cos; mejor = i; }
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
 *               margen, sep_col, sep_fila, obstaculos: [[[x, y]…]…], margen_obst, quitados: [[x, y]…],
 *               sueltos: [[x, y]…] (los centros de los paneles movidos o puestos a mano),
 *               manual: true si en ese faldón todos los paneles se ponen a mano (la rejilla no pone ninguno) }
 * Devuelve { paneles: [{ fila, col, esquinas: [[x, y]×4], centro: [x, y], quitado, suelto (su número, si es uno movido),
 *            nocabe }], n, filas, columnas, huella, marco (lo que hace falta para mover un panel: sitioDeSuelto),
 *            huecos (cuántos sitios de la rejilla están vacíos a mano) }.
 * La fila 0 es la del alero y la columna 0 la de la izquierda mirando el tejado desde abajo.
 */
export function colocarPaneles(pol, o) {
  const vacio = { paneles: [], n: 0, filas: 0, columnas: 0, huella: null, marco: null, huecos: 0 };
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
  const sueltos = (o.sueltos || []).filter((q) => q && q.length >= 2);
  if ((!mejor || !mejor.length) && !sueltos.length) return Object.assign(vacio, { huella: h });
  mejor = mejor || [];
  // Y se centra en el hueco, si al centrarla no se pierde ninguno.
  const centrar = (eje) => {
    if (!mejor.length) return;
    let a = Infinity, b = -Infinity;
    mejor.forEach((x) => { const q = eje ? x[3] : x[2]; a = Math.min(a, q); b = Math.max(b, q + (eje ? h.fv : h.fu)); });
    const d = eje ? ((v2 - b) - (a - v1)) / 2 : ((u2 - b) - (a - u1)) / 2;
    if (Math.abs(d) < 0.005) return;
    const r = rejilla(mu + (eje ? 0 : d), mv + (eje ? d : 0));
    if (r.length >= mejor.length) { mejor = r; if (eje) mv += d; else mu += d; }
  };
  centrar(0); centrar(1);
  // «A mano» (o.manual): la rejilla no pone ninguno; solo sirve de guía para que los que se pongan queden alineados.
  if (o.manual) mejor = [];

  // Los paneles movidos a mano («sueltos»): cada uno donde se dejó, con el giro del faldón. Mandan sobre la rejilla: el de
  // la rejilla que se les eche encima no se pone. El que ya no cabe (se cambió el tejado o un margen) se enseña, pero no cuenta.
  const marco = { ejes, P, O, margen, margenObst, u0: mu, v0: mv };
  const libres = [];
  sueltos.forEach((q, k) => {
    const c = esUV(q, ejes), a = c[0] - h.fu / 2, b = c[1] - h.fv / 2;
    const cabe = esCabe(a, b, a + h.fu, b + h.fv, P, margen, O, margenObst) && !libres.some((x) => x.cabe && esPisa(x.a, x.b, a, b, h));
    libres.push({ k, a, b, cabe });
  });
  const firmes = libres.filter((x) => x.cabe);

  const quit = (o.quitados || []), tol = Math.min(h.fu, h.fv) * 0.45;
  const panel = (a, b) => ({ esquinas: [[a, b], [a + h.fu, b], [a + h.fu, b + h.fv], [a, b + h.fv]].map((q) => esXY(q, ejes)), centro: esXY([a + h.fu / 2, b + h.fv / 2], ejes) });
  const deRejilla = mejor.map((x) => {
    const p = panel(x[2], x[3]);
    return Object.assign(p, { fila: x[0], col: x[1], quitado: quit.some((q) => Math.hypot(q[0] - p.centro[0], q[1] - p.centro[1]) < tol), a: x[2], b: x[3] });
  });
  const huecos = deRejilla.filter((p) => p.quitado).length;   // los huecos vacíos de la rejilla, también los que tapa un panel movido
  const paneles = deRejilla.filter((p) => !firmes.some((s) => esPisa(s.a, s.b, p.a, p.b, h))).map((p) => { delete p.a; delete p.b; return p; }).concat(libres.map((x) => Object.assign(panel(x.a, x.b), {
    // Su fila y su columna, las de la rejilla que le quedan más cerca: es lo que ordena el cableado.
    fila: Math.round((x.b - mv) / h.pasoV), col: Math.round((x.a - mu) / h.pasoU), quitado: !x.cabe, suelto: x.k, nocabe: !x.cabe,
  })));
  const puestos = paneles.filter((p) => !p.quitado), validos = paneles.filter((p) => !p.nocabe), base = validos.length ? validos : paneles;
  if (!paneles.length) return { paneles, n: 0, filas: 0, columnas: 0, huella: h, marco, huecos };
  const f0 = Math.min.apply(null, base.map((p) => p.fila)), c0 = Math.min.apply(null, base.map((p) => p.col));
  paneles.forEach((p) => { p.fila -= f0; p.col -= c0; });
  const filas = Math.max.apply(null, base.map((p) => p.fila)) + 1, columnas = Math.max.apply(null, base.map((p) => p.col)) + 1;
  return { paneles, n: puestos.length, filas, columnas, huella: h, marco, huecos };
}
/* ¿Se pisan dos paneles con la esquina de abajo a la izquierda en (a1, b1) y (a2, b2)? Cuenta también la separación entre paneles. */
function esPisa(a1, b1, a2, b2, h) { return Math.abs(a1 - a2) < h.pasoU - 1e-4 && Math.abs(b1 - b2) < h.pasoV - 1e-4; }

/**
 * Dónde queda un panel que se está arrastrando y si se puede dejar ahí.
 *   c       lo que devuelve colocarPaneles (o calcularFaldon)
 *   centro  [x, y] en metros del faldón: donde se quiere dejar el centro del panel
 *   menos   el índice en c.paneles del panel que se mueve (no se estorba a sí mismo)
 *   iman    metros: si queda a menos de eso de una línea de la rejilla, se pega a ella (0 = sin imán)
 * Devuelve { centro, esquinas, cabe }. No cabe si se sale del faldón, pisa el margen, un obstáculo u otro panel.
 */
export function sitioDeSuelto(c, centro, menos, iman) {
  const m = c && c.marco, h = c && c.huella;
  if (!m || !h) return { centro, esquinas: [], cabe: false };
  const q = esUV(centro, m.ejes);
  let a = q[0] - h.fu / 2, b = q[1] - h.fv / 2;
  if (iman > 0) {
    const ga = m.u0 + Math.round((a - m.u0) / h.pasoU) * h.pasoU, gb = m.v0 + Math.round((b - m.v0) / h.pasoV) * h.pasoV;
    if (Math.abs(a - ga) <= iman) a = ga;
    if (Math.abs(b - gb) <= iman) b = gb;
  }
  let cabe = esCabe(a, b, a + h.fu, b + h.fv, m.P, m.margen, m.O, m.margenObst);
  if (cabe) cabe = !c.paneles.some((p, i) => {
    if (i === menos || p.quitado) return false;
    const e = esUV(p.esquinas[0], m.ejes);
    return esPisa(e[0], e[1], a, b, h);
  });
  return { centro: esXY([a + h.fu / 2, b + h.fv / 2], m.ejes), esquinas: [[a, b], [a + h.fu, b], [a + h.fu, b + h.fv], [a, b + h.fv]].map((x) => esXY(x, m.ejes)), cabe };
}

/**
 * Lo que queda apuntado en el faldón al poner un panel más con el centro en `centro` (metros del faldón): { quitados, sueltos }
 * en [lat, lng], como se guardan. Si cae justo en un hueco vacío de la rejilla, ese hueco vuelve a estar puesto; si no, queda suelto.
 * `tambien`: un panel de la rejilla que también vale como hueco (el que se está moviendo, que acaba de dejar el suyo).
 */
export function ponerPanel(f, c, centro, tambien) {
  const quitados = ((f && f.quitados) || []).slice(), sueltos = ((f && f.sueltos) || []).slice();
  if (!c || !c.origen || !c.huella) return { quitados, sueltos };
  const tol = Math.min(c.huella.fu, c.huella.fv) * 0.45;
  const hueco = c.paneles.find((x) => x.suelto == null && (x.quitado || x === tambien) && Math.hypot(x.centro[0] - centro[0], x.centro[1] - centro[1]) < 0.02);
  if (!hueco) { sueltos.push(aGeo(centro, c.origen)); return { quitados, sueltos }; }
  return { quitados: quitados.filter((q) => { const l = aLocal(q, c.origen); return Math.hypot(l[0] - hueco.centro[0], l[1] - hueco.centro[1]) >= tol; }), sueltos };
}
/**
 * Lo que queda apuntado al soltar el panel `i` (de c.paneles) con el centro en `centro`. El hueco que deja en la rejilla
 * queda como «quitado» (si no, la rejilla lo volvería a llenar y saldría un panel de más).
 */
export function moverPanel(f, c, i, centro) {
  const quitados = ((f && f.quitados) || []).slice(), sueltos = ((f && f.sueltos) || []).slice(), p = c && c.paneles[i];
  if (!p || !c.origen || !c.huella) return { quitados, sueltos };
  if (p.suelto != null) sueltos.splice(p.suelto, 1); else quitados.push(aGeo(p.centro, c.origen));
  return ponerPanel({ quitados, sueltos }, c, centro, p);
}

/* ---------------------------------------------------------------------------
 * Las medidas del tejado, a mano (Enzo, 9-12-2026: «poder modificar manualmente
 * las medidas»). Un faldón de cuatro esquinas a escuadra es un rectángulo: se
 * puede escribir lo que mide el alero y el fondo. Cualquier faldón se puede girar
 * y mover entero, con sus obstáculos y sus paneles puestos a mano.
 * ------------------------------------------------------------------------- */
export const MEDIDA_MIN = 0.5;   // metros: lo que se admite al escribir una medida
export const MEDIDA_MAX = 300;
/** Si el polígono ([[x, y]…] en metros) es un rectángulo, lo que miden el alero (el lado `alero`) y el fondo. Si no, null. */
export function medidasRect(pol, alero) {
  if (!pol || pol.length !== 4) return null;
  const lado = (i) => { const a = pol[i % 4], b = pol[(i + 1) % 4]; return [b[0] - a[0], b[1] - a[1]]; };
  for (let i = 0; i < 4; i++) {
    const a = lado(i), b = lado(i + 1), la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]);
    if (la < 0.05 || lb < 0.05 || Math.abs(a[0] * b[0] + a[1] * b[1]) / (la * lb) > 0.035) return null;   // a escuadra con 2° de manga
  }
  const i = ((Number(alero) || 0) % 4 + 4) % 4, a = lado(i), b = lado(i + 1);
  return { largo: Math.hypot(a[0], a[1]), fondo: Math.hypot(b[0], b[1]) };
}
/** Un rectángulo de `largo` (alero) × `fondo` (en planta) centrado en el origen y mirando a `azimut`: el lado 0 es el alero. */
export function rectangulo(largo, fondo, azimut) {
  const e = ejesDeAzimut(azimut), L = largo / 2, F = fondo / 2;
  return [[-L, -F], [L, -F], [L, F], [-L, F]].map((q) => esXY(q, e));
}
const esMedida = (v) => Math.max(MEDIDA_MIN, Math.min(MEDIDA_MAX, Number(v) || 0));
/**
 * Los puntos ([lat, lng]) de un faldón rectangular con otras medidas. El alero se queda en su línea y con su punto medio
 * donde estaba: al cambiar el largo crece por los dos lados; al cambiar el fondo, hacia la cumbrera. null si no es rectángulo.
 */
export function cambiarMedidas(f, largo, fondo) {
  const puntos = (f && f.puntos) || [];
  if (puntos.length !== 4) return null;
  const o = centroDe(puntos), pol = puntos.map((p) => aLocal(p, o)), i = ((Number(f.alero) || 0) % 4 + 4) % 4;
  if (!medidasRect(pol, i)) return null;
  const a = pol[i], b = pol[(i + 1) % 4], c = pol[(i + 2) % 4], lu = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u = [(b[0] - a[0]) / lu, (b[1] - a[1]) / lu], lado = (c[0] - b[0]) * -u[1] + (c[1] - b[1]) * u[0] >= 0 ? 1 : -1, w = [-u[1] * lado, u[0] * lado];
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = esMedida(largo) / 2, F = esMedida(fondo);
  const n = pol.slice();
  n[i] = [m[0] - L * u[0], m[1] - L * u[1]]; n[(i + 1) % 4] = [m[0] + L * u[0], m[1] + L * u[1]];
  n[(i + 2) % 4] = [n[(i + 1) % 4][0] + F * w[0], n[(i + 1) % 4][1] + F * w[1]]; n[(i + 3) % 4] = [n[i][0] + F * w[0], n[i][1] + F * w[1]];
  return n.map((p) => aGeo(p, o));
}
/** El rectángulo que envuelve al faldón, alineado con su alero: { puntos ([lat, lng]), alero: 0 }. Para pasar a medidas un faldón dibujado a mano. */
export function hacerRectangulo(f) {
  const puntos = (f && f.puntos) || [];
  if (puntos.length < 3) return null;
  const o = centroDe(puntos), pol = puntos.map((p) => aLocal(p, o)), n = pol.length, i = ((Number(f.alero) || 0) % n + n) % n;
  const e = ejesDeAzimut(azimutDeAlero(pol, i)), P = pol.map((p) => esUV(p, e));
  const u1 = Math.min.apply(null, P.map((p) => p[0])), u2 = Math.max.apply(null, P.map((p) => p[0])), v1 = Math.min.apply(null, P.map((p) => p[1])), v2 = Math.max.apply(null, P.map((p) => p[1]));
  return { puntos: [[u1, v1], [u2, v1], [u2, v2], [u1, v2]].map((q) => aGeo(esXY(q, e), o)), alero: 0 };
}
/* ---------- la forma de la cubierta (V38.7, Enzo, 22-12-2026) ----------
 * «Que se pueda elegir entre cubierta plana, dos aguas y así… para no estar siempre eligiendo el alero.»
 * Se dibuja el contorno entero del tejado y aquí se parte en sus faldones, cada uno con el alero en su borde de fuera:
 *   un_agua / plana  el contorno tal cual; el alero (o el lado al que miran los paneles) es el que más mira al sur.
 *   dos_aguas        la cumbrera va por el medio, paralela al lado más largo (`girada`: a lo ancho): dos faldones.
 *   cuatro_aguas     cumbrera a lo largo y limas a 45°: dos faldones largos (trapecios) y dos testeros (triángulos).
 * La cumbrera se pone en el eje del rectángulo que envuelve al contorno; cada faldón es el trozo del contorno que cae
 * en su parte, así que un contorno que no sea un rectángulo perfecto se respeta. Supuesto: las dos (o cuatro) aguas
 * son simétricas; si la cumbrera no está en el medio, se mueven después las esquinas en el mapa. */
export const FORMAS_CUBIERTA = ['un_agua', 'dos_aguas', 'cuatro_aguas', 'plana'];
/** El trozo de `pol` que cae dentro de `zona` (convexa). Sutherland-Hodgman, con los dos en metros. */
function esRecortar(pol, zona) {
  const s = areaConSigno(zona) >= 0 ? 1 : -1;
  let sale = pol.slice();
  for (let i = 0; i < zona.length && sale.length; i++) {
    const a = zona[i], b = zona[(i + 1) % zona.length], entra = sale; sale = [];
    const lado = (p) => s * esLado(p, a, b);
    for (let k = 0; k < entra.length; k++) {
      const p = entra[k], q = entra[(k + 1) % entra.length], dp = lado(p), dq = lado(q);
      if (dp >= -ES_EPS) sale.push(p);
      if ((dp > ES_EPS && dq < -ES_EPS) || (dp < -ES_EPS && dq > ES_EPS)) { const t = dp / (dp - dq); sale.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  // Sin puntos repetidos ni seguidos en el mismo sitio.
  return sale.filter((p, i) => { const q = sale[(i + sale.length - 1) % sale.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
}
/**
 * Los faldones de una cubierta de esa forma dibujada con ese contorno ([[x, y]…] en metros):
 * [{ pol, alero }] con el alero ya en su sitio. `girada`: la cumbrera, a lo ancho en vez de a lo largo (dos aguas).
 */
export function partirCubierta(pol, forma, girada) {
  if (!pol || pol.length < 3) return [];
  const entero = () => [{ pol: pol.slice(), alero: aleroDeAzimut(pol, 0) }];
  if (forma !== 'dos_aguas' && forma !== 'cuatro_aguas') return entero();
  // Los ejes: `u` a lo largo del lado más largo del contorno; `v`, a escuadra.
  let largo = -1, u = [1, 0];
  for (let i = 0; i < pol.length; i++) { const a = pol[i], b = pol[(i + 1) % pol.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > largo + 1e-9) { largo = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } }
  let e = { u, v: [-u[1], u[0]] };
  let P = pol.map((p) => esUV(p, e));
  const caja = () => ({ u1: Math.min.apply(null, P.map((p) => p[0])), u2: Math.max.apply(null, P.map((p) => p[0])), v1: Math.min.apply(null, P.map((p) => p[1])), v2: Math.max.apply(null, P.map((p) => p[1])) });
  let c = caja();
  // A cuatro aguas la cumbrera va siempre por el lado largo de la caja; a dos aguas, por el lado largo dibujado salvo que se gire.
  if (forma === 'cuatro_aguas' ? c.v2 - c.v1 > c.u2 - c.u1 + 1e-6 : !!girada) { e = { u: e.v, v: [-e.u[0], -e.u[1]] }; P = pol.map((p) => esUV(p, e)); c = caja(); }
  const { u1, u2, v1, v2 } = c, vm = (v1 + v2) / 2, h = Math.min((v2 - v1) / 2, (u2 - u1) / 2);
  // Cada zona con hacia dónde cae su agua (en u, v): el alero es el lado del trozo que más mira hacia allí.
  const zonas = forma === 'dos_aguas'
    ? [[[[u1, v1], [u2, v1], [u2, vm], [u1, vm]], [0, -1]], [[[u1, vm], [u2, vm], [u2, v2], [u1, v2]], [0, 1]]]
    : [[[[u1, v1], [u2, v1], [u2 - h, vm], [u1 + h, vm]], [0, -1]], [[[u2, v2], [u1, v2], [u1 + h, vm], [u2 - h, vm]], [0, 1]],
      [[[u1, v2], [u1, v1], [u1 + h, vm]], [-1, 0]], [[[u2, v1], [u2, v2], [u2 - h, vm]], [1, 0]]];
  const partes = [];
  zonas.forEach(([zona, cae]) => {
    const z = zona.filter((p, i) => { const q = zona[(i + zona.length - 1) % zona.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
    if (z.length < 3) return;
    const trozo = esRecortar(P, z);
    if (trozo.length < 3 || areaPoligono(trozo) < 0.25) return;            // menos de un cuarto de metro no es un faldón
    const xy = trozo.map((q) => esXY(q, e)), d = esXY(cae, e);
    partes.push({ pol: xy, alero: aleroDeAzimut(xy, azimutDeRumbo(Math.atan2(d[0], d[1]) / ES_RAD)) });
  });
  return partes.length ? partes : entero();
}
/** Lo que se mueve con el faldón: sus puntos, sus obstáculos y los paneles quitados y puestos a mano. `mover` recibe y devuelve [lat, lng]. */
function esConTodo(f, mover) {
  const lista = (l) => (l || []).map(mover);
  return { puntos: lista(f.puntos), obstaculos: (f.obstaculos || []).map(lista), quitados: lista(f.quitados), sueltos: lista(f.sueltos) };
}
/** El faldón entero girado `grados` alrededor de su centro, en el sentido del azimut (positivo: hacia el oeste, como las agujas del reloj visto desde arriba). */
export function girarFaldon(f, grados) {
  const o = centroDe((f && f.puntos) || []), t = (Number(grados) || 0) * ES_RAD, cos = Math.cos(t), sen = Math.sin(t);
  return esConTodo(f || {}, (p) => { const q = aLocal(p, o); return aGeo([q[0] * cos + q[1] * sen, -q[0] * sen + q[1] * cos], o); });
}
/** El faldón entero desplazado `dLat`, `dLng` grados. */
export function trasladarFaldon(f, dLat, dLng) { return esConTodo(f || {}, (p) => [p[0] + (Number(dLat) || 0), p[1] + (Number(dLng) || 0)]); }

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
    sueltos: (f.sueltos || []).map((p) => aLocal(p, origen)), manual: !!f.manual,
  });
  const area = areaPoligono(pol);
  return Object.assign(r, {
    origen, pol, area_planta: area, area_real: plana ? area : area / Math.max(0.2, Math.cos(inclinacion * ES_RAD)),
    kwp: r.n * (Number(panel.wp) || 0) / 1000,
  });
}

/* ---------------------------------------------------------------------------
 * La escena en 3D y el plano para imprimir (Enzo, 9-12-2026: «necesito poder
 * exportarlo o imprimir, y vista en 3D»).
 *
 * Cada faldón es un bloque: sus paredes desde el suelo, su cubierta (inclinada
 * hacia el alero, o plana) y sus paneles encima. Todo en metros desde un origen
 * común: x hacia el este, y hacia el norte, z hacia arriba. La altura del alero
 * no sale de la foto aérea: es un dato que se escribe en cada faldón (3 m si no
 * se dice) y solo cambia el dibujo, no el cálculo.
 * ------------------------------------------------------------------------- */
export const ALTURA_ALERO = 3;   // metros, si en el faldón no se escribe otra
const ES_3D_SOBRE = 0.06, ES_3D_SOBRE_PLANA = 0.12, ES_3D_OBST = 0.7;
export function escena3D(faldones, calculos, o) {
  const validos = (faldones || []).filter((f) => f && (f.puntos || []).length >= 3);
  if (!validos.length) return null;
  const todos = []; validos.forEach((f) => f.puntos.forEach((p) => todos.push(p)));
  const origen = centroDe(todos);
  const alturaDe = (f) => { const t = f.altura == null ? '' : String(f.altura).trim().replace(',', '.'), n = t === '' ? NaN : Number(t); return isFinite(n) ? Math.max(0, Math.min(60, n)) : ALTURA_ALERO; };
  const caja = { minx: Infinity, maxx: -Infinity, miny: Infinity, maxy: -Infinity, maxz: 0 };
  const cuenta = (p) => { caja.minx = Math.min(caja.minx, p[0]); caja.maxx = Math.max(caja.maxx, p[0]); caja.miny = Math.min(caja.miny, p[1]); caja.maxy = Math.max(caja.maxy, p[1]); caja.maxz = Math.max(caja.maxz, p[2]); };
  const bloques = validos.map((f) => {
    let pol = f.puntos.map((p) => aLocal(p, origen));
    if (areaConSigno(pol) < 0) pol = pol.slice().reverse();   // siempre en el mismo sentido: así se sabe hacia dónde mira cada pared
    const c = (calculos || {})[f.id] || null, d0 = c && c.origen ? aLocal(c.origen, origen) : [0, 0];
    const H = alturaDe(f), plana = f.tipo === 'plana', tan = Math.tan((Number(f.inclinacion) || 0) * ES_RAD), e = ejesDeAzimut(Number(f.azimut) || 0);
    const vv = (p) => p[0] * e.v[0] + p[1] * e.v[1];
    // La cubierta: z = z0 + (lo que se ha subido cuesta arriba desde el punto más bajo) × tan(inclinación).
    const plano = { v: e.v, vmin: Math.min.apply(null, pol.map(vv)), tan: plana ? 0 : tan, z0: H };
    const z = (p) => plano.z0 + (vv(p) - plano.vmin) * plano.tan;
    const techo = pol.map((p) => [p[0], p[1], z(p)]);
    const paneles = [];
    ((c && c.paneles) || []).forEach((p, i) => {
      if (p.quitado) return;
      const esq = p.esquinas.map((q) => [q[0] + d0[0], q[1] + d0[1]]);
      // En plana cada panel va levantado sobre su estructura, con el lado bajo hacia donde mira.
      const base = plana ? Math.min.apply(null, esq.map(vv)) : 0;
      paneles.push({ i, pts: esq.map((q) => [q[0], q[1], plana ? H + ES_3D_SOBRE_PLANA + (vv(q) - base) * tan : z(q) + ES_3D_SOBRE]) });
    });
    const obstaculos = (f.obstaculos || []).filter((ob) => ob && ob.length >= 3).map((ob) => {
      let b = ob.map((p) => aLocal(p, origen)); if (areaConSigno(b) < 0) b = b.slice().reverse();
      const arriba = Math.max.apply(null, b.map(z)) + ES_3D_OBST;
      return { base: b.map((p) => [p[0], p[1], z(p)]), arriba: b.map((p) => [p[0], p[1], arriba]) };
    });
    techo.forEach(cuenta); paneles.forEach((p) => p.pts.forEach(cuenta)); obstaculos.forEach((ob) => ob.arriba.forEach(cuenta));
    return { id: f.id, plana, altura: H, plano, techo, paneles, obstaculos };
  });
  return { origen, bloques, caja };
}

/** La cámara (sin perspectiva): `giro` en grados alrededor de la vertical y `alto` sobre el horizonte (90 = desde arriba,
 *  con el norte arriba si el giro es 0). `a2` da la posición en pantalla (en metros) y `fondo`, lo lejos que queda. */
export function camara3D(giro, alto) {
  const t = (Number(giro) || 0) * ES_RAD, f = Math.max(5, Math.min(90, Number(alto) || 0)) * ES_RAD;
  const R = [Math.cos(t), Math.sin(t), 0];
  const U = [-Math.sin(t) * Math.sin(f), Math.cos(t) * Math.sin(f), Math.cos(f)];
  const D = [-Math.sin(t) * Math.cos(f), Math.cos(t) * Math.cos(f), -Math.sin(f)];
  const pe = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return { R, U, D, a2: (p) => [pe(p, R), pe(p, U)], fondo: (p) => pe(p, D) };
}

/** Las caras de la escena en el orden en que hay que pintarlas (de lejos a cerca) para esa cámara.
 *  Cada una: { tipo: 'pared' | 'techo' | 'panel' | 'obst', bloque, pts: [[x, y, z]…], luz: 0…1, i (panel), debajo (techo visto por debajo) }. */
export function caras3D(escena, cam) {
  const fuera = [];
  if (!escena) return fuera;
  const L = [-0.37, -0.53, 0.76];   // de dónde viene la luz: del suroeste y de arriba
  const luz = (n) => { const m = Math.hypot(n[0], n[1], n[2]) || 1; return 0.55 + 0.45 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / m); };
  const medio = (pts) => { const c = [0, 0, 0]; pts.forEach((p) => { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; }); return c; };
  const mira = (n) => n[0] * cam.D[0] + n[1] * cam.D[1] + n[2] * cam.D[2] < -1e-9;   // la cara mira hacia la cámara
  const paredes = (abajo, arriba, bloque, tipo) => abajo.map((a, i) => {
    const j = (i + 1) % abajo.length, b = abajo[j], n = [b[1] - a[1], -(b[0] - a[0]), 0];
    return { tipo, bloque, pts: [a, b, arriba[j], arriba[i]], luz: luz(n), frente: mira(n) };
  });
  escena.bloques.map((b) => ({ b, f: cam.fondo(medio(b.techo.map((p) => [p[0], p[1], p[2] / 2]))) })).sort((x, y) => y.f - x.f).forEach((x) => {
    const b = x.b, suelo = b.techo.map((p) => [p[0], p[1], 0]);
    const ps = paredes(suelo, b.techo, b.id, 'pared');
    ps.filter((c) => !c.frente).forEach((c) => fuera.push(c));
    const n = [-b.plano.tan * b.plano.v[0], -b.plano.tan * b.plano.v[1], 1], arriba = mira(n);
    fuera.push({ tipo: 'techo', bloque: b.id, pts: b.techo, luz: luz(n), debajo: !arriba });
    if (arriba) {
      const cosas = b.paneles.map((p) => ({ f: cam.fondo(medio(p.pts)), caras: [{ tipo: 'panel', bloque: b.id, i: p.i, pts: p.pts, luz: 1 }] }))
        .concat(b.obstaculos.map((ob) => ({ f: cam.fondo(medio(ob.arriba)), caras: paredes(ob.base, ob.arriba, b.id, 'obst').filter((c) => c.frente).concat([{ tipo: 'obst', bloque: b.id, pts: ob.arriba, luz: luz([0, 0, 1]) }]) })));
      cosas.sort((p, q) => q.f - p.f).forEach((c) => c.caras.forEach((k) => fuera.push(k)));
    }
    ps.filter((c) => c.frente).forEach((c) => fuera.push(c));
  });
  return fuera;
}

/** El trozo de foto aérea que hace de suelo: la dirección del WMS del PNOA (IGN) y lo que cubre, en metros de la escena. */
const ES_PNOA_WMS = 'https://www.ign.es/wms-inspire/pnoa-ma';
export function fotoAerea(escena, lado) {
  if (!escena) return null;
  const c = escena.caja, dx = c.maxx - c.minx, dy = c.maxy - c.miny, m = Math.max(8, 0.45 * Math.max(dx, dy));
  const caja = { minx: c.minx - m, maxx: c.maxx + m, miny: c.miny - m, maxy: c.maxy + m };
  const ancho = caja.maxx - caja.minx, alto = caja.maxy - caja.miny, tope = Math.max(256, Math.min(2048, Number(lado) || 1400));
  // Unos 12 píxeles por metro como mucho (la foto tiene 15-25 cm por píxel: pedir más no enseña más).
  const k = Math.min(tope / Math.max(ancho, alto), 12);
  const w = Math.max(64, Math.round(ancho * k)), h = Math.max(64, Math.round(alto * k));
  const merc = (ll) => [6378137 * ll[1] * ES_RAD, 6378137 * Math.log(Math.tan(Math.PI / 4 + ll[0] * ES_RAD / 2))];
  const a = merc(aGeo([caja.minx, caja.miny], escena.origen)), b = merc(aGeo([caja.maxx, caja.maxy], escena.origen));
  const url = ES_PNOA_WMS + '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:3857&FORMAT=image/jpeg'
    + '&BBOX=' + [a[0], a[1], b[0], b[1]].map((v) => v.toFixed(2)).join(',') + '&WIDTH=' + w + '&HEIGHT=' + h;
  return { url, w, h, caja };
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
      + '.leaflet-container{font:inherit;background:#8d8c86}.es-mapa-caja{position:absolute;inset:0}'
      + '.es-mover{background:#fff;color:#14170f;border-radius:99px;box-shadow:0 1px 4px rgba(0,0,0,.55);font:700 16px/26px system-ui,sans-serif;text-align:center;cursor:move;touch-action:none}';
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
 *               alPanel(idFaldon, centro [lat, lng], estabaQuitado, suelto), alFaldon(id), alAlero(idFaldon, lado), alMover(lat, lng, zoom),
 *               alArrastrar(idFaldon, iPanel, centro [x, y] en metros del faldón), alNoCabe(idFaldon),
 *               alPonerPanel(idFaldon, centro [x, y]), alTrasladar(idFaldon, dLat, dLng) }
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
    mapa.on('click', (e) => { if (modo === 'alero') clicAlero(e.latlng); else if (modo === 'panel') clicPanel(e.latlng); });
    mapa.on('mousemove', (e) => { if (modo === 'panel') verFantasma(e.latlng); });
    mapa.on('mouseout', quitarFantasma);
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
export function cancelar() { if (!mapa) return; if (arrastre) finDeArrastre(); quitarFantasma(); try { mapa.pm.disableDraw(); } catch (_) { /* nada que parar */ } modo = null; }
/** Modo «poner paneles» (Enzo, 9-12-2026: «quiero poder agregar paneles manualmente»): cada toque dentro del faldón elegido
 *  pone un panel ahí, si cabe. Sigue puesto hasta que se cancela, para poner varios seguidos. */
export function ponerPaneles() { if (!mapa) return; cancelar(); soltarTiradores(); modo = 'panel'; }
/** El centro de lo que se ve en el mapa, [lat, lng] (para que un faldón hecho por medidas nazca a la vista). */
export function centroMapa() { if (!mapa) return null; const c = mapa.getCenter(); return [c.lat, c.lng]; }
export const modoActual = () => modo;

// El imán de los paneles, en metros: lo que ocupan unos píxeles con el zoom que hay, sin pasar de un cuarto de panel.
function imanDe(c) {
  const m = mapa.getCenter(), pxPorMetro = mapa.latLngToContainerPoint(aGeo([1, 0], [m.lat, m.lng])).distanceTo(mapa.latLngToContainerPoint(m)) || 1;
  return Math.min(IMAN_PX / pxPorMetro, Math.min(c.huella.pasoU, c.huella.pasoV) / 4);
}
const faldonElegido = () => (pintado && pintado.faldones.find((x) => x.id === pintado.sel)) || null;
function sitioDeToque(latlng) {
  const f = faldonElegido(), c = f && f.calculo;
  if (!c || !c.origen || !c.marco) return null;
  return { f, c, sitio: sitioDeSuelto(c, aLocal([latlng.lat, latlng.lng], c.origen), -1, imanDe(c)) };
}
function clicPanel(latlng) {
  const t = sitioDeToque(latlng);
  quitarFantasma();
  if (!t || !t.sitio.cabe) { if (escucha.alNoCabe) escucha.alNoCabe(t ? t.f.id : null); return; }
  if (escucha.alPonerPanel) escucha.alPonerPanel(t.f.id, t.sitio.centro);
}
// Con ratón, mientras se ponen paneles: la silueta del que se pondría, en verde si cabe y en rojo si no.
let fantasma = null;
function quitarFantasma() { if (fantasma) { fantasma.remove(); fantasma = null; } }
function verFantasma(latlng) {
  const t = sitioDeToque(latlng);
  if (!t || !t.sitio.esquinas.length) return quitarFantasma();
  const pts = t.sitio.esquinas.map((q) => aGeo(q, t.c.origen)), estilo = t.sitio.cabe ? { color: '#fff', weight: 2, opacity: 1, dashArray: null, fillColor: '#22c55e', fillOpacity: 0.45 } : ESTILO_NO_CABE;
  if (fantasma) { fantasma.setLatLngs(pts); fantasma.setStyle(estilo); }
  else fantasma = Lf.polygon(pts, Object.assign({ pane: 'esLineas', interactive: false }, estilo)).addTo(mapa);
}

function clicAlero(latlng) {
  const f = pintado && pintado.faldones.find((x) => x.id === pintado.sel);
  modo = null;
  if (!f || !f.calculo.origen) return repintar();
  const lado = ladoMasCercano(f.calculo.pol, aLocal([latlng.lat, latlng.lng], f.calculo.origen));
  if (escucha.alAlero) escucha.alAlero(f.id, lado);
}

/* ---------------------------------------------------------------------------
 * Agarrar un panel y arrastrarlo (Enzo, 9-12-2026: «quiero poder agarrar y
 * arrastrar un panel»). Solo los del faldón elegido. Mientras se arrastra, el
 * panel sigue al dedo con el giro del faldón, se pega a la rejilla si pasa cerca
 * y se pone rojo donde no se puede dejar (fuera del faldón, en el margen, sobre
 * un obstáculo o pisando a otro). Al soltar se avisa a la app, que lo apunta.
 * Un toque sin arrastrar sigue quitando el panel, como antes.
 * ------------------------------------------------------------------------- */
const ESTILO_NO_CABE = { color: '#ef4444', weight: 2, opacity: 1, dashArray: '4,3', fillColor: '#ef4444', fillOpacity: 0.3 };
const ARRASTRE_PX = 5, IMAN_PX = 9;
let arrastre = null, finArrastre = 0;
function agarrable(capa, f, i, estilo) {
  const el = capa.getElement && capa.getElement();
  if (!el || !el.addEventListener) return;
  el.style.cursor = 'grab';
  const mio = () => !modo && pintado && pintado.sel === f.id;
  // El mapa empieza a moverse con estos: si el dedo cae en un panel del faldón elegido, no le llegan (con dos dedos sí: es el zoom).
  // En el de ratón, además, se evita que el navegador se ponga a seleccionar texto mientras se arrastra.
  el.addEventListener('mousedown', (e) => { if (e.button === 0 && mio()) { e.stopPropagation(); e.preventDefault(); } });
  el.addEventListener('touchstart', (e) => { if (e.touches.length === 1 && mio()) e.stopPropagation(); }, { passive: true });
  el.addEventListener('pointerdown', (e) => {
    if (arrastre) return;                        // un segundo dedo: lo atiende otroDedo
    if (!mio() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const c = f.calculo, p = c && c.paneles[i];
    if (!p || !c.origen || !c.marco) return;
    if (e.pointerType !== 'mouse') e.stopPropagation();
    arrastre = { id: e.pointerId, capa, el, f, i, estilo, x: e.clientX, y: e.clientY, en: aLocal(geoDeRaton(e), c.origen), centro: p.centro, movido: false, sitio: null };
    window.addEventListener('pointermove', moverArrastre, true);
    window.addEventListener('pointerup', soltarArrastre, true);
    window.addEventListener('pointercancel', cancelarArrastre, true);
    window.addEventListener('pointerdown', otroDedo, true);
  });
}
// Un segundo dedo mientras se arrastra: el panel vuelve a su sitio y manda el zoom con dos dedos.
function otroDedo(e) { if (arrastre && e.pointerId !== arrastre.id) soltarArrastre(null); }
const geoDeRaton = (e) => { const ll = mapa.mouseEventToLatLng(e); return [ll.lat, ll.lng]; };
function moverArrastre(e) {
  const a = arrastre; if (!a || e.pointerId !== a.id) return;
  if (!a.movido) {
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < ARRASTRE_PX) return;
    a.movido = true; a.el.style.cursor = 'grabbing';
    try { a.capa.closeTooltip(); a.capa.unbindTooltip(); a.capa.bringToFront(); } catch (_) { /* sin rótulo */ }
  }
  const c = a.f.calculo, ahora = aLocal(geoDeRaton(e), c.origen);
  a.sitio = sitioDeSuelto(c, [a.centro[0] + ahora[0] - a.en[0], a.centro[1] + ahora[1] - a.en[1]], a.i, imanDe(c));
  a.capa.setLatLngs(a.sitio.esquinas.map((q) => aGeo(q, c.origen)));
  a.capa.setStyle(a.sitio.cabe ? { color: '#fff', weight: 2, opacity: 1, dashArray: null, fillColor: a.estilo.fillColor, fillOpacity: 0.7 } : ESTILO_NO_CABE);
}
function finDeArrastre() {
  window.removeEventListener('pointermove', moverArrastre, true);
  window.removeEventListener('pointerup', soltarArrastre, true);
  window.removeEventListener('pointercancel', cancelarArrastre, true);
  window.removeEventListener('pointerdown', otroDedo, true);
  const a = arrastre; arrastre = null;
  if (a && a.movido) finArrastre = Date.now();
  return a;
}
function cancelarArrastre() { const a = finDeArrastre(); if (a && a.movido) repintar(); }
function soltarArrastre(e) {
  if (e && arrastre && e.pointerId !== arrastre.id) return;
  const a = finDeArrastre();
  if (!a || !a.movido) return;            // no llegó a moverse: es un toque, y lo atiende el clic de siempre
  if (!e || !a.sitio) return repintar();  // se dejó a medias (segundo dedo): vuelve a su sitio
  if (!a.sitio.cabe) { repintar(); if (escucha.alNoCabe) escucha.alNoCabe(a.f.id); return; }
  if (escucha.alArrastrar) escucha.alArrastrar(a.f.id, a.i, a.sitio.centro); else repintar();
}

/* Mover el faldón entero (Enzo, 9-12-2026: «poder modificar manualmente las medidas»; un faldón hecho por medidas nace en
 * el centro del mapa y hay que llevarlo a su sitio). Un tirador redondo junto a la esquina más alta, por fuera: se arrastra
 * y una silueta enseña dónde quedará; al soltar se avisa a la app, que mueve los puntos, los obstáculos y los paneles a mano. */
function tiradorDeMover(f, c, alero) {
  const e = ejesDeAzimut(azimutDeAlero(c.pol, alero));
  let esq = c.pol[0], alto = -Infinity;
  c.pol.forEach((p) => { const v = p[0] * e.v[0] + p[1] * e.v[1] - 1e-3 * (p[0] * e.u[0] + p[1] * e.u[1]); if (v > alto) { alto = v; esq = p; } });
  const l = Math.hypot(esq[0], esq[1]) || 1, ox = 24 * esq[0] / l, oy = -24 * esq[1] / l;   // hacia fuera, en píxeles de pantalla
  const sitio = aGeo(esq, c.origen);
  const m = Lf.marker(sitio, { draggable: true, pmIgnore: true, keyboard: false, title: 'Arrastra para mover el faldón entero',
    icon: Lf.divIcon({ className: 'es-mover', html: '✥', iconSize: [26, 26], iconAnchor: [13 - ox, 13 - oy] }) }).addTo(gLineas);
  let silueta = null;
  const delta = () => { const ll = m.getLatLng(); return [ll.lat - sitio[0], ll.lng - sitio[1]]; };
  m.on('drag', () => {
    const d = delta(), pts = f.puntos.map((p) => [p[0] + d[0], p[1] + d[1]]);
    if (silueta) silueta.setLatLngs(pts);
    else silueta = Lf.polygon(pts, { pane: 'esLineas', interactive: false, color: '#fff', weight: 2, dashArray: '6,5', fillColor: f.color, fillOpacity: 0.25 }).addTo(gLineas);
  });
  m.on('dragend', () => { const d = delta(); if (escucha.alTrasladar && (d[0] || d[1])) escucha.alTrasladar(f.id, d[0], d[1]); else repintar(); });
}

/**
 * Pinta el estudio. estado = { sel, faldones: [{ id, color, puntos, obstaculos, alero, calculo (de calcularFaldon),
 *   strings: [{ panel (índice en calculo.paneles), string, puesto }] }] }.
 * `soloPaneles`: no rehace los contornos (para no soltar el vértice que se está arrastrando).
 */
export function pintar(estado, soloPaneles) {
  pintado = estado;
  if (!mapa) return;
  if (arrastre) finDeArrastre();   // se repinta con un panel en la mano: se suelta
  if (!soloPaneles) {
    gFaldones.clearLayers();
    estado.faldones.forEach((f) => {
      if (!f.puntos || f.puntos.length < 3) return;
      const sel = f.id === estado.sel;
      const capa = Lf.polygon(f.puntos, { pane: 'esFaldones', color: f.color, weight: sel ? 3 : 2, fillColor: f.color, fillOpacity: sel ? 0.16 : 0.08 }).addTo(gFaldones);
      capa.on('click', (e) => { if (modo === 'alero') return clicAlero(e.latlng); if (modo) return; Lf.DomEvent.stopPropagation(e); if (escucha.alFaldon) escucha.alFaldon(f.id); });
      if (sel && !modo) {
        capa.pm.enable({ allowSelfIntersection: false, snappable: true });
        capa.on('pm:edit', () => { if (escucha.alEditar) escucha.alEditar(f.id, puntosDe(capa)); });
      }
      (f.obstaculos || []).forEach((ob, i) => {
        if (!ob || ob.length < 3) return;
        const o = Lf.polygon(ob, { pane: 'esFaldones', color: '#ef4444', weight: 2, fillColor: '#ef4444', fillOpacity: 0.3, dashArray: '4,4' }).addTo(gFaldones);
        if (sel && !modo) { o.pm.enable({ allowSelfIntersection: false }); o.on('pm:edit', () => { if (escucha.alEditarObstaculo) escucha.alEditarObstaculo(f.id, i, puntosDe(o)); }); }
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
      const estilo = p.nocabe
        ? Object.assign({ pane: 'esModulos' }, ESTILO_NO_CABE)   // movido a mano y ya no cabe ahí: no cuenta; tocarlo lo quita
        : p.quitado
        ? { pane: 'esModulos', color: '#fff', weight: 1, opacity: 0.7, dashArray: '3,3', fillColor: '#fff', fillOpacity: 0.05 }
        : { pane: 'esModulos', color: '#fff', weight: 1, opacity: 0.9, fillColor: conString ? COLORES_STRING[s.string % COLORES_STRING.length] : COLOR_PANEL, fillOpacity: 0.86 };
      const capa = Lf.polygon(p.esquinas.map((q) => aGeo(q, c.origen)), estilo).addTo(gPaneles);
      if (conString) capa.bindTooltip('String ' + (s.etiqueta || s.string + 1) + ' · panel ' + s.puesto, { direction: 'top', sticky: true });
      capa.on('click', (e) => {
        if (Date.now() - finArrastre < 450) return;   // el toque con que se suelta un panel arrastrado no lo quita
        if (modo === 'alero') return clicAlero(e.latlng);
        if (modo) return;
        Lf.DomEvent.stopPropagation(e);
        if (!sel) { if (escucha.alFaldon) escucha.alFaldon(f.id); return; }
        if (escucha.alPanel) escucha.alPanel(f.id, aGeo(p.centro, c.origen), !!p.quitado, p.suelto == null ? null : p.suelto);
      });
      if (sel && !p.quitado) agarrable(capa, f, i, estilo);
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
    // Del faldón elegido: el tirador para moverlo entero, el alero y lo que mide cada lado.
    if (sel && c.pol.length >= 3) {
      const n = c.pol.length, i = ((Number(f.alero) || 0) % n + n) % n;
      if (!modo) tiradorDeMover(f, c, i);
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

/* =============================================================================
 * EL 3D
 *
 * Un lienzo (canvas) pintado a mano con la escena de arriba: sin librerías. La
 * cámara no tiene perspectiva, así que la foto aérea se puede pegar en el suelo
 * y en cada cubierta con una simple transformación afín. Sirve igual para la
 * vista que se gira con el dedo que para la imagen que va al PDF.
 * ============================================================================= */
let foto3D = { url: '', img: null, lista: false, caja: null, espera: null };
/** Pide la foto aérea de la escena (una vez por encuadre). Devuelve una promesa que acaba cuando está, o cuando falla. */
export function prepararFoto3D(escena) {
  const f = fotoAerea(escena, 1400);
  if (!f || typeof Image === 'undefined') return Promise.resolve(false);
  if (foto3D.url === f.url && foto3D.espera) return foto3D.espera;
  const img = new Image(), mia = { url: f.url, img, lista: false, caja: f.caja, espera: null };
  img.crossOrigin = 'anonymous';   // sin esto el lienzo queda «manchado» y no se puede sacar la imagen para el PDF
  mia.espera = new Promise((ok) => {
    const fin = (v) => { mia.lista = v; ok(v); };
    img.onload = () => fin(true); img.onerror = () => fin(false);
    setTimeout(() => { if (!mia.lista) ok(false); }, 9000);
  });
  foto3D = mia; img.src = f.url;
  return mia.espera;
}
const sombra = (hex, k) => { const n = parseInt(String(hex).replace('#', ''), 16); return 'rgb(' + [n >> 16 & 255, n >> 8 & 255, n & 255].map((c) => Math.round(c * k)).join(',') + ')'; };

/**
 * Pinta la escena en `lienzo` (ya con su ancho y alto en píxeles).
 *   vista { giro, alto, zoom }
 *   o.colorPanel(idFaldon, iPanel) → color del panel (su string) o nada;  o.colorFaldon(idFaldon) → color del borde
 *   o.rotulos: false para no pintar la brújula;  o.sinFoto: true para pintarlo con colores lisos
 */
export function pintar3D(lienzo, escena, vista, o) {
  const cx = lienzo.getContext('2d'), W = lienzo.width, H = lienzo.height, op = o || {};
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.fillStyle = '#dfe6ea'; cx.fillRect(0, 0, W, H);
  if (!escena) return;
  const cam = camara3D(vista.giro, vista.alto), c = escena.caja;
  const C = [(c.minx + c.maxx) / 2, (c.miny + c.maxy) / 2, c.maxz / 2];
  const talla = Math.hypot(c.maxx - c.minx, c.maxy - c.miny, c.maxz) || 10;
  const s = (Number(vista.zoom) || 1) * Math.min(W, H) / (1.22 * talla);
  const P = (p) => { const q = cam.a2([p[0] - C[0], p[1] - C[1], p[2] - C[2]]); return [W / 2 + s * q[0], H / 2 - s * q[1]]; };
  const camino = (pts) => { cx.beginPath(); pts.forEach((p, i) => { const q = P(p); if (i) cx.lineTo(q[0], q[1]); else cx.moveTo(q[0], q[1]); }); cx.closePath(); };
  const conFoto = !op.sinFoto && foto3D.lista && foto3D.caja && fotoAerea(escena, 1400).url === foto3D.url;
  // La foto, pegada a un plano z = zDe(x, y): tres puntos de la imagen bastan para la transformación.
  const pegarFoto = (zDe) => {
    const f = foto3D.caja, w = foto3D.img.naturalWidth || 1, h = foto3D.img.naturalHeight || 1;
    const en = (u, v) => { const x = f.minx + u * (f.maxx - f.minx) / w, y = f.maxy - v * (f.maxy - f.miny) / h; return P([x, y, zDe([x, y])]); };
    const a = en(0, 0), b = en(w, 0), d = en(0, h);
    cx.setTransform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (d[0] - a[0]) / h, (d[1] - a[1]) / h, a[0], a[1]);
    cx.drawImage(foto3D.img, 0, 0);
    cx.setTransform(1, 0, 0, 1, 0, 0);
  };
  // El suelo.
  if (conFoto) pegarFoto(() => 0);
  else { const m = Math.max(8, 0.45 * Math.max(c.maxx - c.minx, c.maxy - c.miny)); camino([[c.minx - m, c.miny - m, 0], [c.maxx + m, c.miny - m, 0], [c.maxx + m, c.maxy + m, 0], [c.minx - m, c.maxy + m, 0]]); cx.fillStyle = '#c3c9b4'; cx.fill(); }
  const porId = {}; escena.bloques.forEach((b) => { porId[b.id] = b; });
  const raya = Math.max(1, Math.round(Math.min(W, H) / 520));
  caras3D(escena, cam).forEach((k) => {
    const b = porId[k.bloque];
    if (k.tipo === 'pared') { camino(k.pts); cx.fillStyle = sombra('#ebe5d6', k.luz); cx.fill(); cx.lineWidth = raya; cx.strokeStyle = 'rgba(40,40,30,.35)'; cx.stroke(); return; }
    if (k.tipo === 'techo') {
      camino(k.pts);
      if (k.debajo) { cx.fillStyle = '#6f675a'; cx.fill(); return; }
      if (conFoto) { cx.save(); cx.clip(); pegarFoto((p) => b.plano.z0 + (p[0] * b.plano.v[0] + p[1] * b.plano.v[1] - b.plano.vmin) * b.plano.tan); cx.restore(); camino(k.pts); }
      else { cx.fillStyle = sombra(b.plana ? '#a9aaa4' : '#b5654a', k.luz); cx.fill(); }
      cx.lineWidth = raya * 2; cx.strokeStyle = (op.colorFaldon && op.colorFaldon(k.bloque)) || '#f2c200'; cx.stroke();
      return;
    }
    if (k.tipo === 'obst') { camino(k.pts); cx.fillStyle = sombra('#9a9a94', k.luz); cx.fill(); cx.lineWidth = raya; cx.strokeStyle = 'rgba(30,30,30,.5)'; cx.stroke(); return; }
    camino(k.pts);
    const color = op.colorPanel && op.colorPanel(k.bloque, k.i);
    cx.fillStyle = color || '#17294d'; cx.globalAlpha = color ? 0.88 : 0.96; cx.fill(); cx.globalAlpha = 1;
    cx.lineWidth = raya; cx.strokeStyle = color ? 'rgba(255,255,255,.85)' : '#b9c6dc'; cx.stroke();
  });
  if (op.rotulos === false) return;
  // La brújula: hacia dónde cae el norte en la pantalla.
  const r = Math.round(Math.min(W, H) * 0.045) + 10, ox = r + 14, oy = H - r - 14, n = cam.a2([0, 1, 0]), m = Math.hypot(n[0], n[1]) || 1;
  cx.beginPath(); cx.arc(ox, oy, r, 0, Math.PI * 2); cx.fillStyle = 'rgba(255,255,255,.85)'; cx.fill();
  const ux = n[0] / m, uy = -n[1] / m, px = -uy, py = ux;
  // La aguja apunta al norte y la «N» va delante de la punta.
  cx.beginPath(); cx.moveTo(ox + ux * r * 0.42, oy + uy * r * 0.42); cx.lineTo(ox - ux * r * 0.62 + px * r * 0.3, oy - uy * r * 0.62 + py * r * 0.3); cx.lineTo(ox - ux * r * 0.38, oy - uy * r * 0.38); cx.lineTo(ox - ux * r * 0.62 - px * r * 0.3, oy - uy * r * 0.62 - py * r * 0.3); cx.closePath();
  cx.fillStyle = '#c0392b'; cx.fill();
  cx.fillStyle = '#14170f'; cx.font = '700 ' + Math.round(r * 0.42) + 'px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText('N', ox + ux * r * 0.7, oy + uy * r * 0.7);
}

/** La imagen de la escena para el PDF (JPEG en base64), o '' si el navegador no deja sacarla. */
export function imagen3D(escena, vista, o, ancho, alto) {
  if (!escena || typeof document === 'undefined') return '';
  const l = document.createElement('canvas'); l.width = ancho || 1400; l.height = alto || 900;
  // Si el navegador no deja sacar la imagen con la foto aérea dentro, se repite con colores lisos.
  try { pintar3D(l, escena, vista, o); return l.toDataURL('image/jpeg', 0.9); } catch (_) { /* a por la segunda */ }
  try { pintar3D(l, escena, vista, Object.assign({}, o, { sinFoto: true })); return l.toDataURL('image/jpeg', 0.9); } catch (_) { return ''; }
}

/** Girar con el dedo o el ratón (arrastrar), acercar con la rueda o con dos dedos. `vista` se cambia en el sitio. */
export function manejar3D(lienzo, vista, alCambiar) {
  const dedos = {}; let dist0 = 0, zoom0 = 1;
  const lista = () => Object.keys(dedos).map((k) => dedos[k]);
  const separacion = () => { const l = lista(); return l.length < 2 ? 0 : Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y); };
  lienzo.addEventListener('pointerdown', (e) => { dedos[e.pointerId] = { x: e.clientX, y: e.clientY }; try { lienzo.setPointerCapture(e.pointerId); } catch (_) { /* da igual */ } dist0 = separacion(); zoom0 = vista.zoom || 1; });
  lienzo.addEventListener('pointermove', (e) => {
    const d = dedos[e.pointerId]; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (lista().length >= 2) { const q = separacion(); if (dist0 > 0 && q > 0) vista.zoom = Math.max(0.4, Math.min(5, zoom0 * q / dist0)); }
    else { vista.giro = ((Number(vista.giro) || 0) - dx * 0.45) % 360; vista.alto = Math.max(8, Math.min(90, (Number(vista.alto) || 0) + dy * 0.35)); }
    alCambiar();
  });
  const soltar = (e) => { delete dedos[e.pointerId]; dist0 = separacion(); zoom0 = vista.zoom || 1; };
  lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar);
  lienzo.addEventListener('wheel', (e) => { e.preventDefault(); vista.zoom = Math.max(0.4, Math.min(5, (vista.zoom || 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); alCambiar(); }, { passive: false });
}
