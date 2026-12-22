// =============================================================================
// Sysefen · Motor de presupuestos · Fotovoltaica AISLADA (Enzo, 2-12-2026)
//
// «Sin dañar la rama de fotovoltaica pero agregando la posibilidad de hacer
// presupuesto para fotovoltaica aislada: la base de instalación de los paneles
// es la misma que la convencional, luego el inversor ya cambia, pasamos a los de
// Victron, y los paneles ya van en serie y en paralelo, en serie para llegar a
// los voltajes necesarios y en paralelo para sumar los amperajes; lleva el MPPT,
// y luego las baterías…». Plantillas: los presupuestos 929 (monofásica) y 930
// (trifásica) de la obra de Campos, y el 831 (aislada de 5 kW).
//
// Está en un módulo aparte: la rama de red (fv.js, hibrido.js) no cambia. De
// ella solo se usa presupuestarSoloPaneles() para los paneles, su estructura y
// su montaje, que son los mismos.
//
// Lo que sale:
//   · Campo fotovoltaico: paneles, estructura, montaje (jornadas de 450 €, una
//     por cada 8 paneles) y el pequeño material de conexión por panel.
//   · Inversor/cargador Victron: 1 en monofásico, 3 iguales en trifásico.
//   · Regulador MPPT, con el reparto de los paneles en strings (stringsAislada).
//   · Batería de 48 V con su BMU.
//   · Control y protecciones: Lynx Distributor y Power In, Cerbo GX, cables de
//     comunicación y un MEGA-fuse por inversor y por regulador.
//   · Grupo electrógeno, si se pide.
//   · Instalación: jornadas de los equipos, pequeño material y cableado y
//     protecciones CC-AC.
// Los equipos entran del catálogo por su referencia (extrasAislada), con el
// precio que tengan allí; aquí no hay precios de proveedor.
//
// DATOS DE FICHA (fabricante, versión):
//   · Panel Trina Vertex S+ TSM-510NEG18R.28: ficha «TSM_ESP_2026_A» (datos STC).
//   · Victron SmartSolar MPPT RS 450|100 y 450|200: ficha del producto (tabla
//     «SOLAR» y notas 1 a 3).
//   · Victron SmartSolar MPPT 250/70 a 250/100 VE.Can: ficha del producto.
//   · Victron MultiPlus-II 230 V: manual, apartado 4.3 (fusible de CC por modelo).
//   · Victron y BYD: «battery_compatibility:byd_b-box» (modificada el 12-10-2026):
//     módulos mínimos por inversor y ajustes de carga (flotación 55 V).
// CONFIRMADO POR ENZO (2-12-2026): temperaturas de diseño de −10 °C de mínima y
// 70 °C de célula; jornada de los equipos a 880 € con la regla de
// diasEquiposAislada; el pequeño material por panel y el de la instalación, los
// dos; sin elevador automático («suele ser en suelo, las grúas agregar manualmente»:
// las horas de grúa y de elevador se escriben en el formulario); los fusibles se
// quedan como están por ahora.
// SUPUESTOS que siguen:
//   · la tensión de máxima potencia en caliente se corrige con el coeficiente de
//     potencia (la ficha del panel no da el de tensión de máxima potencia);
//   · los fusibles del MultiPlus 48/20k, del Quattro 48/10000 y del MPPT RS
//     450/200 son los de los presupuestos de akuPalma del 2-12-2026, no de ficha.
// BATERÍAS (Enzo, 2-12-2026: «deja el desplegable para… baterías de las marcas que
// tenemos»): se puede elegir cualquier batería del catálogo menos Tesla, Deye y
// WECO. Las de la tabla BATERIAS_AISLADA (48 V, en la lista de Victron) entran con
// su BMU, su cable y su mínimo de módulos; las demás entran por kWh y con un
// aviso: no están en la lista de compatibilidad de Victron.
// =============================================================================

import { presupuestarSoloPaneles, panelesAmpliacion, SOLO_PANELES } from './hibrido.js';
import { MOTOR_VERSION } from './motor.js';

const aisNum = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const aisSi = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'si' || v === 'sí';
const aisR2 = (n) => Math.round(n * 100) / 100;
const aisTxt = (n, dec) => String(dec != null ? Math.round(n * Math.pow(10, dec)) / Math.pow(10, dec) : n).replace('.', ',');

/** ¿Es un presupuesto de fotovoltaica aislada? (el alcance «Aislada» del presupuesto sin visita) */
export function esAislada(datos) { return !!datos && aisSi(datos.aislada); }

export const SEC_AISLADA = {
  paneles: 'Campo fotovoltaico', inversor: 'Inversor y regulador', bateria: 'Almacenamiento',
  control: 'Control y protecciones', grupo: 'Grupo electrógeno', instalacion: 'Instalación',
  tramites: 'Ingeniería y trámites',
};

/** El panel del presupuestador (modelo de Ramón: Trina Vertex S+ 510 Wp). Ficha TSM_ESP_2026_A, datos STC. */
export const PANEL_AISLADA = {
  modelo: 'Trina Vertex S+ TSM-510NEG18R.28', wp: 510,
  voc: 40.6, vmpp: 33.7, isc: 15.93, impp: 15.14,
  coef_voc: -0.24,    // %/°C
  coef_pmax: -0.29,   // %/°C
};
/** Temperaturas de diseño (confirmadas por Enzo, 2-12-2026): mínima de −10 °C (tensión en frío) y 70 °C de célula (tensión en caliente). */
export const TEMPERATURAS_AISLADA = { minima: -10, celula_max: 70 };
/** Tensión de carga de la batería de 48 V que se toma para el arranque del MPPT 250 (absorción por defecto de Victron). */
const AIS_V_CARGA = 57.6;

/** Reguladores de carga del catálogo, con los límites de su ficha. */
export const MPPT_AISLADA = {
  SCC145120512: {
    nombre: 'SmartSolar MPPT RS 450/200', voc_max: 450, voc_por_flotacion: 8, v_arranque: 120, v_min: 65,
    seguidores: 4, isc_seguidor: 20, imp_seguidor: 16, wp_seguidor: 7200, w_carga: 11520, a_carga: 200,
    fusible_a: 225, fusible_fuente: 'presupuestos de akuPalma del 2-12-2026',
  },
  SCC125110412: {
    nombre: 'SmartSolar MPPT 250/100 VE.Can', voc_max: 250, v_arranque_sobre_bateria: 5, v_min_sobre_bateria: 1,
    seguidores: 1, isc_seguidor: 70, w_carga: 5800, a_carga: 100,
    fusible_a: null, fusible_fuente: null,   // pendiente: no se ha consultado su manual
  },
};
export const MPPT_AISLADA_DEFECTO = 'SCC145120512';

/** Inversores/cargadores Victron de 48 V del catálogo. va: potencia aparente de un equipo. */
export const INVERSORES_AISLADA = {
  'SY-INVERSOR-VICTRON-MULTIPLUS-I-6B1A': { nombre: 'MultiPlus-II 48/5000', va: 5000, fusible_a: 200, fusible_fuente: 'manual del MultiPlus-II, 4.3' },
  PMP483105000: { nombre: 'MultiPlus-II 48/10000', va: 10000, fusible_a: 400, fusible_fuente: 'manual del MultiPlus-II, 4.3' },
  'FV-VICTRON-MULTIPLUS-II-48-15000': { nombre: 'MultiPlus-II 48/15000', va: 15000, fusible_a: 600, fusible_fuente: 'manual del MultiPlus-II, 4.3' },
  QUA481030010: { nombre: 'Quattro 48/10000', va: 10000, fusible_a: 400, fusible_fuente: 'presupuesto de akuPalma del 2-12-2026', dos_entradas: true },
  PMC483200400: { nombre: 'MultiPlus 48/20k', va: 20000, fusible_a: 500, fusible_fuente: 'presupuesto de akuPalma del 2-12-2026' },
};

/** Baterías de 48 V que admite Victron de las del catálogo. `minimo`: módulos mínimos
 *  en aislada por potencia de UN inversor (tabla de Victron y BYD); `arranque`: los que
 *  indica para cargas que usan todo el pico del inversor, cuando son más. */
export const BATERIAS_AISLADA = {
  'FV-BYD-PREMIUM-LVL-15.4': {
    nombre: 'BYD Premium LVL 15.4', kwh: 15.4 /* la del catálogo y la del nombre */, flotacion_v: 55, bmu: 'BYD-1003-02', cable_bms: 'ASS030710150',
    minimo: { mono: { 5000: 1, 8000: 1, 10000: 1, 15000: 2 }, tri: { 5000: 2, 8000: 2, 10000: 3, 15000: 4 } },
    arranque: { tri: { 10000: 4, 15000: 6 } },
  },
  'FV-BYD-PREMIUM-LVS-4.0': {
    nombre: 'BYD Premium LVS 4.0', kwh: 4, flotacion_v: 55, bmu: 'BYD-1003-02', cable_bms: 'ASS030710150',
    minimo: { mono: { 5000: 2, 8000: 4, 10000: 5, 15000: 7 }, tri: { 5000: 6, 8000: 8, 10000: 12, 15000: 16 } },
    arranque: { tri: { 5000: 8, 8000: 12, 10000: 16, 15000: 24 } },
    aviso: 'BYD LVS 4.0: comprueba qué unidad de control (BMU y base) pide BYD para las torres que salgan; aquí entra una BMU.',
  },
};
export const BATERIA_AISLADA_DEFECTO = 'FV-BYD-PREMIUM-LVL-15.4';
/** Marcas que no se usan en aislada (Enzo, 2-12-2026: «cualquier marca menos Tesla y Deye o WECO»). */
export const MARCAS_BATERIA_FUERA_AISLADA = ['tesla', 'deye', 'weco'];

/** Grupos electrógenos del catálogo (opcional). */
export const GRUPOS_AISLADA = {
  'AGWF-22M': { nombre: 'AGWF-22MI-AUT', suministro: 'monofasico' },
  'ALF-1002-07': { nombre: 'AGWB-35TI-AUT', suministro: 'trifasico' },
};

/** MEGA-fuses del catálogo, por amperios. */
export const FUSIBLES_AISLADA = { 125: 'CIP138125020', 225: 'CIP138225020', 400: 'CIP138400020', 500: 'CIP138500020' };

/** El resto del material, como en las plantillas 929 y 930. */
export const AISLADA = {
  lynx_distributor: 'LYN060102010',   // 4 salidas con fusible cada uno
  lynx_power_in: 'LYN020102010',
  cerbo: 'BPP900451100',              // Cerbo GX MK2
  rj45: 'ASS030064981',               // RJ45 UTP 3 m: uno por inversor (VE.Bus) y uno por regulador (VE.Can)
  ve_direct: 'ASS030530230',          // VE.Direct 3 m: uno por regulador
  pequeno_material: 'SY-AISLADA-PEQUENO-MATERIAL',
  cableado: 'SY-AISLADA-CABLEADO-PROTECCIONES',
  grua: 'FV-10-002',                  // Camión grúa (por horas): solo con horas escritas
  proyecto: 'FV-13-002',              // Proyecto técnico (el mismo producto que en red): solo si los inversores pasan de 10 kVA
  salidas_lynx: 4,
};
/** Venta de la jornada de la pareja instalando los equipos, si el modelo no trae parametros.venta_jornada. */
export const VENTA_JORNADA_AISLADA = 880;

/**
 * Reparto de n paneles en strings para un regulador MPPT.
 *   · En serie: tantos como admita la tensión. La de circuito abierto en frío no
 *     pasa del máximo del regulador (ni de 8 × la flotación de la batería en el
 *     MPPT RS), y en caliente llega al arranque y al mínimo de funcionamiento.
 *   · En paralelo: los strings que admita la corriente de cortocircuito de cada
 *     seguidor (y la potencia por seguidor). En el mismo seguidor, todos iguales.
 * Se busca el menor número de reguladores; a igualdad, strings iguales; a
 * igualdad, los menos strings (los más largos).
 * Devuelve { ok, strings: [{ cantidad, paneles, voc_frio }], n_strings, seguidores,
 * unidades, serie_max, serie_min, paralelo_max, texto, avisos }.
 */
export function stringsAislada(n, mppt, opciones) {
  const o = opciones || {};
  const pan = o.panel || PANEL_AISLADA, t = o.temperaturas || TEMPERATURAS_AISLADA;
  const flot = aisNum(o.flotacion_v) || 55.2;
  const N = Math.max(0, Math.round(aisNum(n)));
  const vocFrio = pan.voc * (1 + pan.coef_voc / 100 * (t.minima - 25));
  const vocCalor = pan.voc * (1 + pan.coef_voc / 100 * (t.celula_max - 25));
  const vmppCalor = pan.vmpp * (1 + pan.coef_pmax / 100 * (t.celula_max - 25));
  const vocLimite = Math.min(mppt.voc_max, mppt.voc_por_flotacion ? mppt.voc_por_flotacion * flot : Infinity);
  const vArranque = mppt.v_arranque != null ? mppt.v_arranque : AIS_V_CARGA + aisNum(mppt.v_arranque_sobre_bateria);
  const vMin = mppt.v_min != null ? mppt.v_min : AIS_V_CARGA + aisNum(mppt.v_min_sobre_bateria);
  const serieMax = Math.floor(vocLimite / vocFrio + 1e-9);
  const serieMin = Math.max(1, Math.ceil(vArranque / vocCalor - 1e-9), Math.ceil(vMin / vmppCalor - 1e-9));
  let paraleloMax = Math.floor(mppt.isc_seguidor / pan.isc + 1e-9);
  if (mppt.imp_seguidor) paraleloMax = Math.min(paraleloMax, Math.floor(mppt.imp_seguidor / pan.impp + 1e-9));
  const fuera = { ok: false, n: N, strings: [], n_strings: 0, seguidores: 0, unidades: 0, serie_max: serieMax, serie_min: serieMin, paralelo_max: paraleloMax,
    voc_frio_panel: aisR2(vocFrio), voc_limite: aisR2(vocLimite), texto: '', avisos: [] };
  if (!N) return fuera;
  if (paraleloMax < 1 || serieMax < 1) { fuera.avisos.push('El panel no entra en ' + mppt.nombre + ': su corriente o su tensión pasan de las del regulador.'); return fuera; }
  // Strings iguales que caben en paralelo en un seguidor, por corriente y por potencia.
  const caben = (s) => Math.max(0, Math.min(paraleloMax, mppt.wp_seguidor ? Math.floor(mppt.wp_seguidor / (s * pan.wp) + 1e-9) : paraleloMax));
  let mejor = null;
  for (let k = Math.ceil(N / serieMax - 1e-9); k <= N; k++) {
    const base = Math.floor(N / k), resto = N % k, largo = base + (resto ? 1 : 0);
    if (largo > serieMax) continue;
    if (base < serieMin) break;
    const pL = caben(largo), pB = caben(base);
    if ((resto && !pL) || !pB) continue;
    const seguidores = (resto ? Math.ceil(resto / pL) : 0) + Math.ceil((k - resto) / pB);
    const unidades = Math.ceil(seguidores / mppt.seguidores);
    if (!mejor || unidades < mejor.unidades || (unidades === mejor.unidades && !resto && mejor.resto)) mejor = { k, base, resto, seguidores, unidades };
  }
  if (!mejor) {
    fuera.avisos.push(N + (N === 1 ? ' panel no llega' : ' paneles no se pueden repartir') + ' en ' + mppt.nombre + ': en serie admite de ' + serieMin + ' a ' + serieMax + ' paneles. Cambia el número de paneles o el regulador.');
    return fuera;
  }
  const strings = [];
  if (mejor.resto) strings.push({ cantidad: mejor.resto, paneles: mejor.base + 1, voc_frio: aisR2((mejor.base + 1) * vocFrio) });
  strings.push({ cantidad: mejor.k - mejor.resto, paneles: mejor.base, voc_frio: aisR2(mejor.base * vocFrio) });
  const enParalelo = mejor.k > mejor.seguidores;
  const texto = strings.map((s) => s.cantidad + (s.cantidad === 1 ? ' string de ' : ' strings de ') + s.paneles + ' en serie').join(' y ')
    + (mejor.k === 1 ? '' : enParalelo ? ', en paralelo' + (mejor.seguidores > 1 ? ' por grupos iguales en ' + mejor.seguidores + ' seguidores' : '') : ', uno por seguidor');
  const wpTotal = N * pan.wp, wCarga = mejor.unidades * mppt.w_carga;
  const avisos = [];
  if (wpTotal > wCarga) avisos.push('Los paneles suman ' + aisTxt(wpTotal / 1000, 2) + ' kWp y ' + (mejor.unidades > 1 ? 'los ' + mejor.unidades + ' reguladores cargan' : 'el regulador carga') + ' como mucho ' + aisTxt(wCarga / 1000, 2) + ' kW: lo que pase de ahí se recorta. Añade otro regulador del catálogo si no lo quieres así.');
  return {
    ok: true, n: N, strings, n_strings: mejor.k, seguidores: mejor.seguidores, unidades: mejor.unidades,
    serie_max: serieMax, serie_min: serieMin, paralelo_max: paraleloMax,
    voc_frio_panel: aisR2(vocFrio), voc_limite: aisR2(vocLimite), voc_frio_max: strings[0].voc_frio,
    wp_total: wpTotal, w_carga: wCarga, texto, avisos,
  };
}

/**
 * Jornadas de la pareja para instalar los equipos (inversor, regulador, batería,
 * control, cuadros y puesta en marcha). Regla ajustada a tres presupuestos de Enzo
 * y confirmada por él el 2-12-2026 («sí, 880»): el 831 (5 kVA, sin grupo: 1.800 € de mano de obra, «unos
 * 3 días» con 12 paneles) y el 929 y el 930 (20 y 30 kVA, con grupo: 2.800 €):
 *   1 jornada, + 1 si los inversores suman más de 10 kVA, + 1 si hay grupo.
 * Con las jornadas de los paneles (una por cada 8, a 450 €) y estas a 880 € salen
 * 1.780 € en el 831 y 3.990 € en el 929 y el 930 (Enzo puso 1.800 € y 4.150 €).
 * Las puestas a mano mandan.
 */
/**
 * El proyecto técnico (Enzo, 22-12-2026: «no me sale en aislada el proyecto si es más de 10 kW el inversor;
 * igual a 10 no es necesario nunca»): entra cuando los inversores suman MÁS de 10 kVA. Con 10 justos, no.
 */
export const PROYECTO_DESDE_VA = 10000;
export function proyectoAislada(vaTotal) { return aisNum(vaTotal) > PROYECTO_DESDE_VA; }

export function diasEquiposAislada(o) {
  const x = o || {};
  const aMano = aisNum(x.a_mano);
  if (aMano > 0) return Math.round(aMano * 2) / 2;
  return 1 + (aisNum(x.va_total) > 10000 ? 1 : 0) + (x.grupo ? 1 : 0);
}

/**
 * Qué equipos lleva la instalación y cuántos: lo que entra del catálogo (extras),
 * los avisos y un resumen para la pantalla. Pura: no mira precios.
 * `catalogo.bateria` = { ref, nombre, marca, kwh } es la batería elegida tal como está
 * en el catálogo: hace falta cuando no es una de las de BATERIAS_AISLADA.
 */
export function planAislada(datos, nPaneles, catalogo) {
  const d = datos || {};
  const cat = catalogo || {};
  const incidencias = [];
  const aviso = (mensaje, campo, nivel) => incidencias.push({ nivel: nivel || 'aviso', codigo: 'aislada', mensaje, campo: campo || null });
  const extras = [];
  const pon = (ref, cantidad, seccion, detalle) => { if (ref && cantidad > 0) extras.push(Object.assign({ producto_ref: ref, cantidad, seccion, _auto: 'aislada' }, detalle ? { detalle_tecnico: detalle } : {})); };
  const tri = /^trif/i.test(String(d.suministro || ''));
  const fases = tri ? 'tri' : 'mono';

  // --- inversor: 1 en monofásico, 3 iguales en trifásico
  const invRef = String(d.aislada_inversor_ref || '');
  const inv = INVERSORES_AISLADA[invRef] || null;
  const nInv = inv ? (tri ? 3 : 1) : 0;
  const vaTotal = inv ? inv.va * nInv : 0;
  if (!inv) aviso(invRef ? 'El inversor «' + invRef + '» no está entre los Victron de aislada.' : 'Elige el inversor Victron: va por la potencia de los consumos, no por los paneles.', 'aislada_inversor_ref', 'error');
  else pon(invRef, nInv, SEC_AISLADA.inversor, tri ? 'Tres inversores/cargadores iguales, uno por fase, configurados en trifásico' : null);

  // --- batería de 48 V
  const batRef = String(d.aislada_bateria_ref || BATERIA_AISLADA_DEFECTO);
  let bat = BATERIAS_AISLADA[batRef] || null;
  const delCat = cat.bateria && String(cat.bateria.ref) === batRef ? cat.bateria : null;
  const marcaBat = String((delCat && delCat.marca) || '').toLowerCase();
  let modulos = 0;
  if (MARCAS_BATERIA_FUERA_AISLADA.includes(marcaBat)) { bat = null; aviso('Batería ' + String(delCat.nombre || batRef) + ': en aislada no se usan Tesla, Deye ni WECO. Elige otra.', 'aislada_bateria_ref', 'error'); }
  else if (bat && delCat && aisNum(delCat.kwh) > 0) bat = Object.assign({}, bat, { kwh: aisNum(delCat.kwh) });   // la capacidad, la del catálogo
  else if (!bat && delCat) {
    // Del catálogo pero fuera de la lista de 48 V de Victron: entra por kWh, sin BMU ni cable.
    bat = { nombre: String(delCat.nombre || batRef), kwh: aisNum(delCat.kwh), flotacion_v: null, bmu: null, cable_bms: null, minimo: {}, fuera: true };
    aviso(bat.nombre + ' no está entre las baterías de 48 V que Victron da por compatibles (su lista, de las del catálogo, solo trae las BYD LVL y LVS): comprueba la tensión y la comunicación con el inversor antes de ofertarla. No entran su unidad de control ni el cable de comunicación: añádelos a mano.', 'aislada_bateria_ref');
    if (!(bat.kwh > 0)) aviso(bat.nombre + ' no tiene la capacidad apuntada en el catálogo: entra 1 unidad. Pon las que sean al calcular.', 'aislada_bateria_kwh');
  } else if (!bat) aviso('La batería «' + batRef + '» no está en el catálogo.', 'aislada_bateria_ref', 'error');
  if (bat) {
    const pedidos = aisNum(d.aislada_bateria_uds) > 0 ? Math.round(aisNum(d.aislada_bateria_uds))
      : (aisNum(d.aislada_bateria_kwh) > 0 && bat.kwh > 0 ? Math.max(1, Math.ceil(aisNum(d.aislada_bateria_kwh) / bat.kwh - 0.001)) : 0);
    const minimo = inv ? ((bat.minimo[fases] || {})[inv.va] || 0) : 0;
    const arranque = inv ? (((bat.arranque || {})[fases] || {})[inv.va] || 0) : 0;
    modulos = Math.max(pedidos, minimo, 1);
    const queInv = inv ? (tri ? '3 × ' : '') + inv.nombre : '';
    if (bat.fuera) { /* sin tabla de mínimos: ya va avisada */ }
    else if (inv && !minimo) aviso(bat.nombre + ' con ' + queInv + ': la tabla de Victron y BYD no trae ese inversor. Confirma con BYD los módulos mínimos.', 'aislada_bateria_uds');
    else if (minimo && pedidos && pedidos < minimo) aviso(bat.nombre + ': con ' + queInv + ' en aislada el mínimo es de ' + minimo + (minimo === 1 ? ' módulo' : ' módulos') + ' (tabla de Victron y BYD); se han puesto ' + minimo + ' y no ' + pedidos + '.', 'aislada_bateria_uds');
    if (!pedidos && !(bat.fuera && !(bat.kwh > 0))) aviso(bat.nombre + ': sin capacidad pedida, entra' + (modulos === 1 ? ' 1 módulo' : 'n ' + modulos + ' módulos') + (minimo ? ', el mínimo para ' + queInv + '.' : '.'), 'aislada_bateria_kwh');
    if (arranque > modulos) aviso('Si hay cargas de arranque fuerte (bombas, compresores), Victron y BYD indican ' + arranque + ' módulos de ' + bat.nombre + ' con ' + queInv + '.', 'aislada_bateria_uds');
    if (bat.aviso) aviso(bat.aviso, 'aislada_bateria_ref');
    pon(batRef, modulos, SEC_AISLADA.bateria);
    if (bat.bmu) pon(bat.bmu, 1, SEC_AISLADA.bateria);
  }

  // --- regulador MPPT y strings
  const mpptRef = String(d.aislada_mppt_ref || MPPT_AISLADA_DEFECTO);
  const mppt = MPPT_AISLADA[mpptRef] || null;
  let strings = null, nMppt = 0;
  if (!mppt) aviso('El regulador «' + mpptRef + '» no está entre los MPPT de aislada.', 'aislada_mppt_ref', 'error');
  else if (nPaneles > 0) {
    strings = stringsAislada(nPaneles, mppt, { flotacion_v: bat ? bat.flotacion_v : null });
    if (!strings.ok) strings.avisos.forEach((a) => aviso(a, 'paneles_manual', 'error'));
    else {
      nMppt = strings.unidades;
      strings.avisos.forEach((a) => aviso(a, 'aislada_mppt_ref'));
      aviso('Strings: ' + strings.texto + (nMppt > 1 ? ', en ' + nMppt + ' reguladores' : '') + '. Tensión en vacío a ' + TEMPERATURAS_AISLADA.minima + ' °C: ' + aisTxt(strings.voc_frio_max, 0) + ' V (máximo ' + aisTxt(strings.voc_limite, 0)
        + ' V). Calculado con el ' + PANEL_AISLADA.modelo + ': comprueba que es el panel que se compra.', 'paneles_manual');
      pon(mpptRef, nMppt, SEC_AISLADA.inversor, 'Regulador de carga solar MPPT. Paneles conectados en ' + strings.texto);
    }
  }

  // --- control y protecciones (plantillas 929 y 930)
  if (inv || nMppt) {
    const fusibles = {};   // amperios → unidades
    const sinFusible = [];
    const apunta = (a, n, que, fuente) => {
      if (!n) return;
      if (a && FUSIBLES_AISLADA[a]) fusibles[a] = (fusibles[a] || 0) + n;
      else sinFusible.push(a ? que + ': fusible de ' + a + ' A (' + fuente + '), que no está en el catálogo' : que + ': fusible sin definir');
    };
    if (inv) apunta(inv.fusible_a, nInv, inv.nombre, inv.fusible_fuente);
    if (mppt && nMppt) apunta(mppt.fusible_a, nMppt, mppt.nombre, mppt.fusible_fuente);
    pon(AISLADA.lynx_distributor, Math.ceil((nInv + nMppt) / AISLADA.salidas_lynx), SEC_AISLADA.control);
    pon(AISLADA.lynx_power_in, 1, SEC_AISLADA.control);
    pon(AISLADA.cerbo, 1, SEC_AISLADA.control);
    if (bat && bat.cable_bms) pon(bat.cable_bms, 1, SEC_AISLADA.control);
    pon(AISLADA.rj45, nInv + nMppt, SEC_AISLADA.control);
    pon(AISLADA.ve_direct, nMppt, SEC_AISLADA.control);
    Object.keys(fusibles).map(Number).sort((a, b) => b - a).forEach((a) => pon(FUSIBLES_AISLADA[a], fusibles[a], SEC_AISLADA.control));
    if (sinFusible.length) aviso('Fusibles que no han entrado: ' + sinFusible.join('; ') + '. Añádelos a mano.', null);
    const deOferta = [inv && /akuPalma/.test(String(inv.fusible_fuente)) ? inv.nombre : '', mppt && nMppt && /akuPalma/.test(String(mppt.fusible_fuente)) ? mppt.nombre : ''].filter(Boolean);
    if (deOferta.length) aviso('El fusible de ' + deOferta.join(' y de ') + ' es el de los presupuestos de akuPalma, no de su ficha: confírmalo.', null);
  }

  // --- grupo electrógeno (opcional)
  const grupoRef = String(d.aislada_grupo_ref || '');
  const grupo = grupoRef ? (GRUPOS_AISLADA[grupoRef] || null) : null;
  if (grupoRef && !grupo) aviso('El grupo electrógeno «' + grupoRef + '» no está entre los de aislada.', 'aislada_grupo_ref', 'error');
  if (grupo) {
    pon(grupoRef, 1, SEC_AISLADA.grupo);
    if ((grupo.suministro === 'trifasico') !== tri) aviso('El grupo ' + grupo.nombre + ' es ' + (grupo.suministro === 'trifasico' ? 'trifásico' : 'monofásico') + ' y la instalación, ' + (tri ? 'trifásica' : 'monofásica') + '.', 'aislada_grupo_ref');
  }

  // --- camión grúa: solo las horas escritas (Enzo, 2-12-2026), al precio del catálogo
  const gruaH = Math.max(0, aisNum(d.aislada_grua_horas));
  if (gruaH > 0) pon(AISLADA.grua, gruaH, 'Medios auxiliares');

  // --- instalación: pequeño material y cableado y protecciones CC-AC
  pon(AISLADA.pequeno_material, 1, SEC_AISLADA.instalacion);
  pon(AISLADA.cableado, 1, SEC_AISLADA.instalacion);

  // --- proyecto técnico: solo si los inversores pasan de 10 kVA
  const proyecto = !!inv && proyectoAislada(vaTotal);
  if (proyecto) pon(AISLADA.proyecto, 1, SEC_AISLADA.tramites);

  const dias = diasEquiposAislada({ va_total: vaTotal, grupo: !!grupo, a_mano: d.aislada_dias_equipos });
  return {
    extras, incidencias,
    resumen: {
      suministro: tri ? 'trifasico' : 'monofasico',
      inversor: inv ? { ref: invRef, nombre: inv.nombre, unidades: nInv, va_total: vaTotal } : null,
      mppt: mppt ? { ref: mpptRef, nombre: mppt.nombre, unidades: nMppt } : null,
      strings,
      bateria: bat ? { ref: batRef, nombre: bat.nombre, modulos, kwh: aisR2(modulos * bat.kwh), en_lista_victron: !bat.fuera } : null,
      grupo: grupo ? { ref: grupoRef, nombre: grupo.nombre } : null,
      dias_equipos: dias, dias_a_mano: aisNum(d.aislada_dias_equipos) > 0,
      proyecto,
    },
  };
}

/**
 * El presupuesto: los paneles con su estructura y su montaje (los mismos de la
 * rama de red) y las jornadas de instalación de los equipos. Los equipos los
 * añade la función del catálogo con extrasAislada().
 */
export function presupuestarAislada(datos, mod, cfg, catalogo) {
  const modelo = mod.datos;
  const P = {};
  Object.keys(modelo.parametros || {}).forEach((k) => { P[k] = modelo.parametros[k].valor; });
  const n = panelesAmpliacion(datos);
  const plan = planAislada(datos, n, catalogo);
  const R = plan.resumen;
  const version = MOTOR_VERSION + ' · aislada · FV v2 ' + String(mod.version);
  const base = presupuestarSoloPaneles(Object.assign({}, datos, { solo_paneles: true, solo_bateria: false }), mod, cfg, {
    aislada: true, seccion: SEC_AISLADA.paneles, auto: 'aislada',
    detalle_paneles: R.strings && R.strings.ok ? 'conectados en ' + R.strings.texto : '',
  });
  const lineas = base.lineas.slice();
  const incidencias = plan.incidencias.concat(base.incidencias);
  if (aisNum(P.wp) > 0 && Math.round(aisNum(P.wp)) !== PANEL_AISLADA.wp) incidencias.push({ nivel: 'aviso', codigo: 'aislada', campo: 'paneles_manual',
    mensaje: 'El presupuestador tiene un panel de ' + aisTxt(aisNum(P.wp)) + ' Wp y los strings están calculados con el de ' + PANEL_AISLADA.wp + ' Wp (' + PANEL_AISLADA.modelo + '): revisa el reparto.' });

  // --- las jornadas de los equipos
  const ventaJornada = aisNum(P.venta_jornada) > 0 ? aisNum(P.venta_jornada) : VENTA_JORNADA_AISLADA;
  const costeJornada = aisR2(aisNum(P.horas_jornada) * (aisNum(P.eur_h_oficial) + aisNum(P.eur_h_peon)));
  if (n > 0 && R.inversor) {
    lineas.push({
      producto_ref: null,
      descripcion: 'Instalación de los equipos y puesta en marcha',
      detalle_tecnico: 'Montaje y conexionado por personal propio (oficial y ayudante): ' + (R.inversor.unidades > 1 ? 'inversores' : 'inversor') + ', regulador, baterías, embarrado y protecciones'
        + (R.grupo ? ', conexión del grupo electrógeno' : '') + ', configuración, pruebas y puesta en marcha',
      especificaciones: [], cantidad: R.dias_equipos, unidad: 'jornada', precio_tarifa: ventaJornada, precio_coste: costeJornada > 0 ? costeJornada : null,
      dto_linea_pct: 0, iva: 21, seccion: SEC_AISLADA.instalacion, origen: 'partida', origen_regla_id: null, confirmada: true,
      origen_inputs: { auto: 'aislada', mano_obra: true, jornadas: R.dias_equipos, a_mano: R.dias_a_mano },
    });
    incidencias.push({ nivel: 'aviso', codigo: 'aislada', campo: 'aislada_dias_equipos',
      mensaje: 'Instalación de los equipos: ' + aisTxt(R.dias_equipos) + (R.dias_equipos === 1 ? ' jornada' : ' jornadas') + ' de la pareja a ' + aisTxt(ventaJornada) + ' €'
        + (R.dias_a_mano ? ', puestas a mano.' : ' (1, más 1 si los inversores pasan de 10 kVA, más 1 si hay grupo). Cámbialas si no son esas.') });
  }
  incidencias.push({ nivel: 'aviso', codigo: 'aislada', campo: null,
    mensaje: R.proyecto
      ? 'Proyecto técnico: entra porque ' + (R.inversor.unidades > 1 ? 'los inversores suman ' : 'el inversor es de ') + aisTxt(R.inversor.va_total / 1000, 1) + ' kVA, más de 10. Los demás trámites (boletín, legalización) no entran solos: añádelos del catálogo si hacen falta.'
      : 'Aislada: sin trámites ni legalización' + (R.inversor ? ' (el proyecto técnico solo entra si los inversores pasan de 10 kVA)' : '') + '. Si hacen falta (boletín, proyecto), añádelos del catálogo.' });
  if (!(aisNum(datos.horas_elevador) > 0) && !(aisNum(datos.aislada_grua_horas) > 0)) incidencias.push({ nivel: 'aviso', codigo: 'aislada', campo: 'aislada_grua_horas',
    mensaje: 'Sin grúa ni elevador: en aislada no entran solos. Si hacen falta, pon las horas en el formulario.' });

  const variables = Object.assign({}, base.variables);
  delete variables.solo_paneles;
  return {
    lineas, incidencias,
    variables: Object.assign(variables, { aislada: 1, ais_n_pan: n, ais_kwp: aisNum(base.variables && base.variables.amp_kwp),
      ais_n_inv: R.inversor ? R.inversor.unidades : 0, ais_va: R.inversor ? R.inversor.va_total : 0,
      ais_n_strings: R.strings && R.strings.ok ? R.strings.n_strings : 0, ais_n_mppt: R.mppt ? R.mppt.unidades : 0,
      ais_modulos_bat: R.bateria ? R.bateria.modulos : 0, ais_dias_equipos: R.dias_equipos }),
    recargo_sobre_coste: null,
    motor_version: version,
    modelo_id: mod.id,
    resumen: null,
    aislada: R,
  };
}

/** Lo del catálogo en una aislada, en su orden: el pequeño material por panel y los equipos. */
export function extrasAislada(datos, catalogo) {
  const n = panelesAmpliacion(datos);
  const porPanel = n ? [{ producto_ref: SOLO_PANELES.pequeno_material, cantidad: n, seccion: SEC_AISLADA.paneles, _auto: 'aislada' }] : [];
  return porPanel.concat(planAislada(datos, n, catalogo).extras);
}

/** Las líneas en el orden de la aislada: campo, medios, inversor, batería, control, grupo, lo añadido a mano y la instalación. */
export function ordenarAislada(lineas) {
  const orden = [SEC_AISLADA.paneles, 'Medios auxiliares', SEC_AISLADA.inversor, SEC_AISLADA.bateria, SEC_AISLADA.control, SEC_AISLADA.grupo];
  const pos = (l) => { const s = String((l && l.seccion) || ''); if (s === SEC_AISLADA.instalacion) return 99; if (s === SEC_AISLADA.tramites) return 100; const i = orden.indexOf(s); return i < 0 ? 50 : i; };
  return (lineas || []).map((l, i) => ({ l, i })).sort((a, b) => pos(a.l) - pos(b.l) || a.i - b.i).map((x) => x.l);
}

/** «Aislada monofásica 24 paneles (12,24 kWp)», para el título del presupuesto. */
export function tituloAislada(datos, kwp) {
  const n = panelesAmpliacion(datos);
  const tri = /^trif/i.test(String((datos || {}).suministro || ''));
  return 'Aislada ' + (tri ? 'trifásica' : 'monofásica') + (n ? ' ' + n + (n === 1 ? ' panel' : ' paneles') + (aisNum(kwp) > 0 ? ' (' + aisTxt(aisNum(kwp)) + ' kWp)' : '') : '');
}
