// =============================================================================
// Sysefen · Motor de presupuestos · La cadena de precios
//
// La última etapa del motor (MOTOR-PRESUPUESTOS.md §2): con las líneas ya
// elegidas y su precio de tarifa, saca los totales.
//
//   suma de líneas a PVP de tarifa
//     − descuento de línea    (el % de su familia: −15 % en material de marca)
//     = subtotal
//     − descuento global      (−10 % habitual)
//     = total sin IVA
//
// Dos cosas que se comprobaron con los presupuestos reales y que no son obvias:
//
//   1. El descuento global NO se aplica al subtotal de una vez: se aplica LÍNEA
//      A LÍNEA y cada línea se redondea al céntimo. En el 2026/596 la diferencia
//      es de un céntimo (17.599,05 contra 17.599,06), y el bueno es el de línea
//      a línea, que es como lo hace Teamleader.
//      Lo que se redondea es el importe que queda en cada línea.
//   2. Todo en céntimos enteros. En coma flotante 7.829,775 se queda en
//      7.829,77 y no en 7.829,78, y el presupuesto ya no cuadra.
//
// Sin nada de Supabase ni de la app: entra una lista, sale una lista. Así lo
// usan igual la Edge Function y las pruebas (pruebas/presupuestos.js).
// =============================================================================

/** Euros (número o texto "1.234,56"/"1234.56") a céntimos enteros. */
export function aCentimos(v) {
  if (typeof v === 'number') return Math.round(v * 100 + (v >= 0 ? 1e-7 : -1e-7));
  let s = String(v == null ? '' : v).trim().replace(/\s|€/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error('importe no válido: ' + v);
  return aCentimos(n);
}

/** Porcentaje (15, "15", "15,5") a centésimas de punto: 15 -> 1500. */
function aPuntosBasicos(p) {
  const n = typeof p === 'number' ? p : Number(String(p == null ? 0 : p).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('porcentaje no válido: ' + p);
  return Math.round(n * 100);
}

/** round(a · pb / 10000) redondeando la mitad hacia arriba (lejos de cero). */
function porcentaje(centimos, pb) {
  const x = centimos * pb;               // entero: cabe de sobra en 2^53
  const q = Math.floor(Math.abs(x) / 10000), r = Math.abs(x) % 10000;
  const v = r * 2 >= 10000 ? q + 1 : q;
  return x < 0 ? -v : v;
}

/**
 * Cantidad × precio al céntimo. La cantidad puede tener decimales (metros):
 * se lleva a milésimas, que es la precisión de presupuesto_lineas.cantidad.
 */
function importeBruto(cantidad, precioC) {
  const milesimas = Math.round(Number(cantidad) * 1000);
  if (!Number.isFinite(milesimas)) throw new Error('cantidad no válida: ' + cantidad);
  const x = milesimas * precioC;
  const q = Math.floor(Math.abs(x) / 1000), r = Math.abs(x) % 1000;
  const v = r * 2 >= 1000 ? q + 1 : q;
  return x < 0 ? -v : v;
}

/**
 * lineas: [{ cantidad, precio_tarifa, dto_linea_pct }]   (precios en euros)
 * dtoGlobalPct: el descuento al pie (10 = −10 %)
 *
 * Devuelve todo en euros con dos decimales y, por línea, cada paso de la
 * cadena, para poder enseñar de dónde sale cada número.
 */
export function cadenaPrecios(lineas, dtoGlobalPct) {
  const g = aPuntosBasicos(dtoGlobalPct || 0);
  let bruto = 0, dtoLinea = 0, dtoGlobal = 0;
  const detalle = (lineas || []).map((l) => {
    const b = importeBruto(l.cantidad == null ? 1 : l.cantidad, aCentimos(l.precio_tarifa));
    const dl = porcentaje(b, aPuntosBasicos(l.dto_linea_pct || 0));
    const neto = b - dl;
    // Lo que se redondea hacia arriba es lo que queda de la línea, no el
    // descuento: 8.699,75 × 0,90 = 7.829,775 -> 7.829,78 (y el descuento, 869,97).
    const dg = neto - porcentaje(neto, 10000 - g);
    bruto += b; dtoLinea += dl; dtoGlobal += dg;
    return { bruto: b / 100, dto_linea: -dl / 100, neto: neto / 100, dto_global: -dg / 100, total: (neto - dg) / 100 };
  });
  return {
    lineas: detalle,
    total_bruto: bruto / 100,
    total_dto_linea: -dtoLinea / 100,
    subtotal: (bruto - dtoLinea) / 100,
    total_dto_global: -dtoGlobal / 100,
    total: (bruto - dtoLinea - dtoGlobal) / 100,
  };
}

/**
 * El incremento oculto (Enzo, 2-12-2026): un % que sube el precio de cada línea
 * sin que se vea en ningún sitio de cara al cliente. De 0 a 200; lo que no sea
 * un número mayor que 0 es «sin incremento».
 */
export function incrementoValido(v) {
  const n = typeof v === 'number' ? v : Number(String(v == null ? '' : v).replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(200, Math.round(n * 100) / 100);
}
/** El precio por unidad con el incremento, al céntimo (en céntimos enteros). */
export function precioIncrementado(precio, pct) {
  const c = aCentimos(Number(precio) || 0);
  return (c + porcentaje(c, Math.round(incrementoValido(pct) * 100))) / 100;
}

/**
 * El incremento oculto en una línea YA guardada (al modificar un presupuesto,
 * 2-12-2026). La línea vuelve a su precio de antes del incremento (el que guarda
 * en origen_inputs.incremento; si no llevaba, el suyo) y se le pone el nuevo;
 * con 0 se le quita. Devuelve lo que hay que guardar ({ precio_tarifa,
 * origen_inputs }) o null si la línea ya está como tiene que estar.
 */
export function incrementoEnGuardada(linea, pct) {
  const inc = incrementoValido(pct);
  const oi = linea && linea.origen_inputs && typeof linea.origen_inputs === 'object' && !Array.isArray(linea.origen_inputs) ? linea.origen_inputs : null;
  const ant = oi && oi.incremento && Number(oi.incremento.pct) > 0 && oi.incremento.base != null ? oi.incremento : null;
  if (!ant && !(inc > 0)) return null;
  const base = ant ? Number(ant.base) || 0 : Number(linea.precio_tarifa) || 0;
  const precio = inc > 0 ? precioIncrementado(base, inc) : base;
  if (ant && Number(ant.pct) === inc && Number(linea.precio_tarifa) === precio) return null;
  const nuevo = Object.assign({}, oi || {});
  if (inc > 0) nuevo.incremento = { pct: inc, base }; else delete nuevo.incremento;
  return { precio_tarifa: precio, origen_inputs: Object.keys(nuevo).length ? nuevo : null };
}

/**
 * El orden que eligió la persona (Enzo, 2-12-2026): «quiero poder mover de lugar
 * las partidas, subir o bajar de renglón». `orden` es la lista de claves de línea
 * tal como las dejó en pantalla. Una línea que está en la lista va a su sitio;
 * una que no está (la añadió después, o el motor la propone ahora con otro
 * texto) se queda detrás de la línea que tenía delante, como saldría sin tocar
 * nada. Dos líneas con la misma clave conservan el orden en que venían.
 */
export function ordenarLineas(lineas, orden, claveDe) {
  const lista = Array.isArray(orden) ? orden.map((k) => String(k == null ? '' : k)) : [];
  if (!Array.isArray(lineas) || !lista.length) return lineas;
  const pos = new Map();
  lista.forEach((k, i) => { if (!pos.has(k)) pos.set(k, i); });
  let ancla = -1;
  return lineas.map((l, i) => {
    const k = String(claveDe(l)), esta = pos.has(k);
    if (esta) ancla = pos.get(k);
    return { l, r: ancla, s: esta ? 0 : 1, i };
  }).sort((a, b) => a.r - b.r || a.s - b.s || a.i - b.i).map((x) => x.l);
}

/**
 * Una línea «pendiente de confirmar» (el motor no tenía precio) queda confirmada
 * cuando la persona le pone precio o coste con «Editar» ANTES de guardar el
 * presupuesto (Enzo, 3-12-2026: «cuando corrijo el precio, sigue en pendiente de
 * confirmar, esa cosa en amarillo no se va jamás»). Es la misma regla que ya se
 * aplicaba al corregir un presupuesto guardado (4-11-2026): tiene que haber
 * cambiado el precio o el coste y quedar un precio mayor que cero. Retocar solo
 * el texto o la cantidad no confirma nada.
 *   antes   { confirmada, precio_tarifa, precio_coste }  lo que calculó el motor
 *   despues { precio_tarifa, precio_coste }              cómo queda tras el retoque
 */
export function quedaConfirmada(antes, despues) {
  if (!antes || antes.confirmada !== false) return true;
  const n = (v) => Number(v) || 0;
  const c = (v) => (v == null || v === '' ? null : n(v));
  const precio = n(despues && despues.precio_tarifa);
  return precio > 0 && (precio !== n(antes.precio_tarifa) || c(despues && despues.precio_coste) !== c(antes.precio_coste));
}

/**
 * Los avisos «Falta el precio de REF · …» de las líneas a las que la persona ya
 * les ha puesto precio sobran: se quitan de la lista (si no, el aviso amarillo
 * se queda aunque el precio esté puesto). `refs`: referencias ya confirmadas.
 */
export function sinAvisosDePrecioPuesto(incidencias, refs) {
  const lista = (refs || []).filter(Boolean).map((r) => 'Falta el precio de ' + r + ' ');
  if (!lista.length) return incidencias || [];
  return (incidencias || []).filter((i) => !(i && i.codigo === 'precio_pendiente' && lista.some((t) => String(i.mensaje || '').indexOf(t) === 0)));
}

/**
 * Lo que cuesta el presupuesto a Sysefen: suma de cantidad × precio_coste de
 * cada línea, al céntimo. Una línea sin coste conocido (precio_coste nulo:
 * la puso la persona a mano) no suma y se dice cuántas hay, para que el margen
 * que salga no se lea como exacto.
 */
export function totalCoste(lineas) {
  let c = 0, sinCoste = 0;
  (lineas || []).forEach((l) => {
    if (l.precio_coste == null || l.precio_coste === '') { sinCoste++; return; }
    c += importeBruto(l.cantidad == null ? 1 : l.cantidad, aCentimos(l.precio_coste));
  });
  return { total: c / 100, lineas_sin_coste: sinCoste };
}
