// =============================================================================
// Sysefen · presupuestar · lo que acompaña a un equipo (Enzo, 17-12-2026)
//
// Enzo: «hay una mano de obra para baterías y accesorios, que sale 650; debe ir
// siempre que agreguemos una batería a una instalación, con motor o sin motor,
// al igual que si colocamos un aire acondicionado de conducto, al elegir uno o
// al elegir con el motor, se deben colocar rejillas, 2 ud por aire».
// Y sobre la batería: «solo por la batería la instalación es eso; si son más
// baterías sigue siendo lo mismo, porque es la configuración lo que cuesta, no
// montarla; con más de 6 baterías sí cotizamos dos días de mano de obra así».
//
// DOS REGLAS, las dos sobre las líneas ya juntas del presupuesto (las del motor
// y las añadidas del catálogo o a mano), así da igual por dónde entró el equipo:
//
//   · BATERÍA: si hay alguna batería, entra UNA vez «Mano de obra y material
//     baterías» (un producto del catálogo propio, a su precio del catálogo). Con
//     más de 6 baterías (módulos, contando las cantidades), dos. Es la mano de
//     obra de la batería en todos los casos: en una instalación completa
//     sustituye al día de más que contaba el presupuestador (hibrido.js) y en
//     «solo batería» a la instalación que se ponía antes.
//     Si el presupuesto ya trae una instalación o mano de obra de batería puesta
//     a mano, no se añade otra ni se le toca la cantidad.
//
//   · CONDUCTOS: por cada unidad interior de conductos, 2 rejillas (impulsión y
//     retorno). Si ya hay rejillas puestas a mano («Conductos y rejillas»…), no
//     se añaden.
//
// Lo que pone el motor va marcado (origen_inputs.auto = 'acompana'), se puede
// quitar o retocar en la pantalla como cualquier línea, y su cantidad sigue a la
// de los equipos mientras no se toque.
//
// La fotovoltaica aislada no pasa por aquí: sus jornadas de equipos ya cuentan
// la batería (aislada.js).
//
// No importa nada ni habla con la base: entra una lista, sale otra. Se prueba en
// pruebas/acompanan.js.
// =============================================================================

/** Los productos del catálogo propio que entran solos. Sus precios, en Ajustes → Precios. */
export const ACOMPANAN = {
  bateria_mo: 'SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5',
  rejilla: 'SY-REJILLA-CONDUCTOS',
};
/** Hasta cuántas baterías vale una sola mano de obra; con más, dos. */
export const BATERIAS_UNA_MANO_OBRA = 6;
/** Rejillas por cada unidad interior de conductos. */
export const REJILLAS_POR_CONDUCTOS = 2;
export const AUTO_ACOMPANA = 'acompana';

const acoNum = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const acoTxt = (v) => String(v == null ? '' : v);
const acoAtr = (p) => (p && p.atributos && typeof p.atributos === 'object' ? p.atributos : {});

/** ¿Es una batería de fotovoltaica? La familia del catálogo, la marca puesta a mano en el
 *  producto (atributos.es_bateria) o, en lo creado a mano, un nombre que empieza por
 *  «Batería…». La «batería de radiador» no lo es. */
export function esBateriaProducto(p) {
  if (!p) return false;
  if (acoTxt(p.familia) === 'bateria' || acoAtr(p).es_bateria === true) return true;
  const n = acoTxt(p.nombre).trim();
  return /^(bater[ií]as?|sistema de bater[ií]as)(\s|$)/i.test(n) && !/radiador/i.test(n);
}
/** ¿Es la instalación o la mano de obra de una batería (la del motor o cualquier otra)? */
export function esManoObraBateria(ref, nombre) {
  return acoTxt(ref) === ACOMPANAN.bateria_mo || /(mano de obra|instalaci[oó]n|montaje)[^|]{0,40}bater/i.test(acoTxt(nombre));
}
/** ¿Es una unidad interior de aire acondicionado de conductos? */
export function esConductosProducto(p) {
  if (!p) return false;
  if (acoTxt(p.familia) === 'aire_interior_conductos' || acoAtr(p).conductos === true) return true;
  return /^conducto(\s|$)/i.test(acoTxt(p.nombre).trim());
}
/** ¿Son rejillas (las del motor o las que alguien puso a mano)? */
export function esRejilla(ref, nombre) {
  return acoTxt(ref) === ACOMPANAN.rejilla || /rejilla/i.test(acoTxt(nombre));
}
/** Cuántas manos de obra de batería tocan para n baterías. */
export function manosObraBateria(n) { return acoNum(n) > BATERIAS_UNA_MANO_OBRA ? 2 : 1; }

/** Cada línea con lo que hace falta saber de ella. */
function acoMirar(lineas, productos) {
  return (Array.isArray(lineas) ? lineas : []).map((l, i) => {
    const ref = acoTxt(l && l.producto_ref);
    const prod = (ref && productos && productos[ref]) || null;
    const nombre = acoTxt(l && l.descripcion) || acoTxt(prod && prod.nombre);
    const delMotor = !!(l && l.origen_inputs && typeof l.origen_inputs === 'object' && l.origen_inputs.auto);
    const moBat = esManoObraBateria(ref, nombre) || esManoObraBateria('', prod && prod.nombre);
    const rejilla = esRejilla(ref, nombre) || esRejilla('', prod && prod.nombre);
    // Sin producto conocido se mira el texto de la línea (una batería escrita a mano).
    const mirar = prod || { nombre };
    return {
      i, l, ref, delMotor, moBat, rejilla,
      cantidad: Math.max(0, acoNum(l && l.cantidad)),
      bateria: !moBat && esBateriaProducto(mirar),
      conductos: !rejilla && esConductosProducto(mirar),
    };
  });
}

/**
 * Lo que hay que poner o corregir en un presupuesto que se está calculando.
 *   lineas:    las del presupuesto, ya juntas (motor + añadidas)
 *   productos: { referencia: producto } de las que vienen del catálogo
 *   opciones:  { bateria: false } para no mirar la batería (aislada)
 * Devuelve { baterias, conductos, poner, ajustar, avisos }:
 *   poner:   [{ producto_ref, cantidad, seccion, despues_de, por, aviso }]  (despues_de:
 *            posición de la línea detrás de la que va; aviso: lo que se le dice a la persona)
 *   ajustar: [{ indice, cantidad }]  líneas del motor cuya cantidad cambia
 */
export function acompanantes(lineas, productos, opciones) {
  const op = opciones || {};
  const filas = acoMirar(lineas, productos);
  const out = { baterias: 0, conductos: 0, poner: [], ajustar: [], avisos: [] };
  const ultima = (lista) => lista[lista.length - 1];

  // --- batería
  const bats = op.bateria === false ? [] : filas.filter((f) => f.bateria && f.cantidad > 0);
  if (bats.length) {
    out.baterias = Math.ceil(bats.reduce((s, f) => s + f.cantidad, 0) - 1e-9);
    const quiere = manosObraBateria(out.baterias);
    const puestas = filas.filter((f) => f.moBat);
    const delMotor = puestas.filter((f) => f.delMotor && f.ref === ACOMPANAN.bateria_mo);
    if (!puestas.length) {
      out.poner.push({ producto_ref: ACOMPANAN.bateria_mo, cantidad: quiere, seccion: acoTxt(ultima(bats).l.seccion) || 'Equipos', despues_de: ultima(bats).i, por: 'bateria',
        aviso: 'Batería: entra «mano de obra y material de baterías»' + (quiere > 1 ? ' dos veces (más de ' + BATERIAS_UNA_MANO_OBRA + ' baterías: ' + out.baterias + ')' : ', una vez aunque sean varias') + '. Quítala si no hace falta.' });
    } else if (delMotor.length && delMotor.length === puestas.length) {
      if (delMotor[0].cantidad !== quiere) out.ajustar.push({ indice: delMotor[0].i, cantidad: quiere });
      if (quiere > 1) out.avisos.push('Más de ' + BATERIAS_UNA_MANO_OBRA + ' baterías (' + out.baterias + '): la mano de obra de la batería entra dos veces.');
    }
  }

  // --- conductos
  const conds = filas.filter((f) => f.conductos && f.cantidad > 0);
  if (conds.length) {
    out.conductos = Math.ceil(conds.reduce((s, f) => s + f.cantidad, 0) - 1e-9);
    const quiere = out.conductos * REJILLAS_POR_CONDUCTOS;
    const puestas = filas.filter((f) => f.rejilla);
    const delMotor = puestas.filter((f) => f.delMotor && f.ref === ACOMPANAN.rejilla);
    if (!puestas.length) {
      out.poner.push({ producto_ref: ACOMPANAN.rejilla, cantidad: quiere, seccion: acoTxt(ultima(conds).l.seccion) || 'Equipos', despues_de: ultima(conds).i, por: 'conductos',
        aviso: 'Aire de conductos: entran ' + quiere + ' rejillas (' + REJILLAS_POR_CONDUCTOS + ' por cada máquina de conductos). Cambia la cantidad si la obra pide otra.' });
    } else if (delMotor.length && delMotor.length === puestas.length && delMotor[0].cantidad !== quiere) {
      out.ajustar.push({ indice: delMotor[0].i, cantidad: quiere });
    }
  }
  return out;
}

/**
 * Al añadir líneas a un presupuesto YA guardado: solo cuenta lo que entra ahora
 * (uno guardado hace meses no cambia por modificarle otra cosa).
 *   existentes: las líneas que ya tiene (con su id)
 *   nuevas:     las que se añaden
 * Devuelve { poner: [{ producto_ref, cantidad, seccion, por }], ajustar: [{ id, cantidad }] }.
 */
export function acompanantesNuevas(existentes, nuevas, productos) {
  const viejas = acoMirar(existentes, productos), ahora = acoMirar(nuevas, productos);
  const todas = viejas.concat(ahora);
  const out = { poner: [], ajustar: [] };
  const suma = (lista) => Math.ceil(lista.reduce((s, f) => s + f.cantidad, 0) - 1e-9);

  const batsNuevas = ahora.filter((f) => f.bateria && f.cantidad > 0);
  if (batsNuevas.length && !todas.some((f) => f.moBat)) {
    out.poner.push({ producto_ref: ACOMPANAN.bateria_mo, cantidad: manosObraBateria(suma(todas.filter((f) => f.bateria))), seccion: acoTxt(batsNuevas[0].l.seccion) || 'Equipos', por: 'bateria' });
  }

  const condsNuevas = ahora.filter((f) => f.conductos && f.cantidad > 0);
  if (condsNuevas.length && !ahora.some((f) => f.rejilla)) {
    const mas = suma(condsNuevas) * REJILLAS_POR_CONDUCTOS;
    const rejillas = viejas.filter((f) => f.rejilla);
    const laDelMotor = rejillas.find((f) => f.ref === ACOMPANAN.rejilla && f.l && f.l.id);
    if (!rejillas.length) out.poner.push({ producto_ref: ACOMPANAN.rejilla, cantidad: mas, seccion: acoTxt(condsNuevas[0].l.seccion) || 'Equipos', por: 'conductos' });
    else if (laDelMotor && rejillas.length === 1) out.ajustar.push({ id: laDelMotor.l.id, cantidad: laDelMotor.cantidad + mas });
  }
  return out;
}
