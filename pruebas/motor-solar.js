/* El motor con las reglas de fotovoltaica por capítulos (sql/etapa72).
 *
 * La configuración entera (coeficientes, variables, reglas y las dos tarifas)
 * la genera herramientas/reglas-fotovoltaica.py en fotovoltaica-reglas.json,
 * en la carpeta de tarifas del Drive (fuera del repo: lleva precios). Aquí se
 * comprueba lo que dice el «Desglose de costes y estructura de presupuesto FV
 * particulares» (5 oct 2026): las cantidades de la sección 3, las fórmulas de
 * la 4 y el modelo de precios (venta = coste × 1,30, una vez por línea). */
load(RUTA_TMP + '/formulas.js');
load(RUTA_TMP + '/motor.js');
load(RUTA_TMP + '/cadena.js');

var fv = JSON.parse(read(RUTA_TARIFAS + '/fotovoltaica-reglas.json'));
var config = { variables: fv.variables, lookup: fv.lookup, reglas: fv.reglas, productos: fv.productos, partidas: fv.partidas, manoObra: [], dtoLinea: [] };
var desgDe = function (r, partida, ref) { var l = linea(r, partida); var d = l && l.origen_inputs.desglose.filter(function (x) { return x.ref === ref; })[0]; return d ? d.cantidad : 0; };
var desg = function (r, ref) { return desgDe(r, 'ESTR_TEJA', ref); };
// Ninguna pieza de estructura suelta: todas van dentro de su partida agrupada (09-10-2026).
// Tarea 2 (09-10-2026): lo que va dentro de CUADRO_PROT y PEQ_MAT, y lo que salió del presupuesto, no sale suelto.
var AGRUPADOS_T2 = ['FV-07-001', 'FV-07-002', 'FV-07-004', 'FV-07-005', 'FV-07-006', 'FV-07-007', 'FV-07-008', 'FV-06-007', 'FV-06-010', 'FV-06-011', 'FV-06-012', 'FV-07-012', 'FV-08-001'];
var FUERA_T2 = ['FV-13-008', 'FV-13-004', 'FV-13-001', 'FV-12-001', 'FV-12-004', 'FV-10-004'];
var sueltasT2 = function (r) { return r.lineas.filter(function (l) { return AGRUPADOS_T2.indexOf(l.producto_ref) > -1 || FUERA_T2.indexOf(l.producto_ref) > -1; }).map(function (l) { return l.producto_ref; }); };
var sueltasEstr = function (r) { return r.lineas.filter(function (l) { return /^FV-02-0(0[1-9]|1[0134])$/.test(String(l.producto_ref)); }).map(function (l) { return l.producto_ref; }); };

var linea = function (r, ref) { return r.lineas.filter(function (l) { return l.producto_ref === ref; })[0]; };
var cant = function (r, ref) { var l = linea(r, ref); return l ? l.cantidad : 0; };
var porNombre = function (r, t) { return r.lineas.filter(function (l) { return l.descripcion.indexOf(t) > -1; })[0]; };
var tiene = function (r, t) { return !!porNombre(r, t); };
var refDe = function (nombre) {
  for (var k in fv.productos) if (fv.productos[k].nombre === nombre) return k;
  throw new Error('no está en la tarifa: ' + nombre);
};
var P = function (nombre) { return fv.productos[refDe(nombre)].precio_tarifa; };
var eur2 = function (n) { return n.toFixed(2); };
var aviso = function (r, t) { return r.incidencias.some(function (i) { return i.codigo === 'regla_aviso' && i.mensaje.indexOf(t) > -1; }); };
var seccionDe = function (r, ref) { var l = linea(r, ref); return l ? l.seccion : null; };

// Una instalación corriente: teja, Fronius monofásico, 15 m de continua, 10 de
// alterna y 5 hasta el contador, por fachada.
var BASE = { paneles_manual: 10, tipo_cubierta: 'teja_arabe', distancia_cubierta_inversor_m: 15, distancia_inversor_cuadro_m: 10,
  distancia_cuadro_contador_m: 5, recorrido_cableado: 'fachada', excedentes: 'con_excedentes' };
var con = function (extra) { var d = {}; for (var k in BASE) d[k] = BASE[k]; for (var j in extra) d[j] = extra[j]; return d; };

titulo('10 paneles de 510 Wp en teja · Fronius monofásico');
var r = calcular('solar', BASE, config);
igual('5,1 kWp', r.variables.kwp, 5.1);
igual('el recargo de la categoría es 1,30', r.recargo_sobre_coste, 1.3);
igual('un módulo por panel', cant(r, 'FV-01-001'), 10);
igual('los paneles en el capítulo 01', seccionDe(r, 'FV-01-001'), '01 · Generador fotovoltaico');
comprueba('todo lo de la estructura en teja tiene precio (los clips desde el 09-10-2026): la partida sale confirmada', linea(r, 'ESTR_TEJA').confirmada === true);
comprueba('y sin aviso de pendiente por los clips', !r.incidencias.some(function (i) { return i.codigo === 'precio_pendiente' && i.mensaje.indexOf('FV-02-014') > -1; }));
comprueba('510 Wp no es el JA de 540: módulo genérico', !!linea(r, 'FV-01-001') && !linea(r, 'FV-01-001-JA540'));
comprueba('Primo GEN24 SC 5.0 (5,1 ÷ 1,125 = 4,53 kW; el 4.6 no se usa, criterio de Ramón), sin Plus', tiene(r, 'Fronius Primo GEN24 SC 5.0') && !tiene(r, 'Fronius Primo GEN24 SC 4.6') && !tiene(r, 'Plus'));
igual('el inversor en el capítulo 03', porNombre(r, 'GEN24 SC 5.0').seccion, '03 · Inversor y microinversores');
igual('el Smart Meter en el 05', porNombre(r, 'Smart Meter TS 100A-1').seccion, '05 · Monitorización, medida y control');
comprueba('el primer capítulo que sale es el 01', r.lineas[0].seccion === '01 · Generador fotovoltaico');

titulo('estructura en teja: UNA partida por panel (una fila de 10, reparto por defecto)');
var est = linea(r, 'ESTR_TEJA');
comprueba('una sola línea de estructura, por panel', !!est && est.cantidad === 10 && est.unidad === 'ud');
igual('en el capítulo 02', est.seccion, '02 · Estructura y fijaciones');
comprueba('el cliente no ve el desglose en líneas sueltas', !linea(r, 'FV-02-001') && !linea(r, 'FV-02-003') && !linea(r, 'FV-02-005'));
igual('una fila', r.variables.n_filas, 1);
igual('largo de fila: 10 × 1,134 + 0,05 × 9 + 0,10', eur2(r.variables.l_filas), '11.89');
igual('5 barras de 4,8 m para dos raíles de 11,89', r.variables.n_barras, 5);
igual('desglose: raíl 24 m', desg(r, 'FV-02-001'), 24);
igual('desglose: uniones 5 − 2', desg(r, 'FV-02-002'), 3);
igual('desglose: clips de teja 2 × (⌈11,89⌉ + 1)', desg(r, 'FV-02-003'), 26);
igual('desglose: una fijación S01L por clip', desg(r, 'FV-02-010'), 26);
igual('desglose: presores centrales 2 × (10 − 1)', desg(r, 'FV-02-005'), 18);
igual('desglose: presores laterales 4 por fila', desg(r, 'FV-02-006'), 4);
igual('desglose: puentes de tierra filas + uniones', desg(r, 'FV-02-013'), 4);
igual('desglose: una bolsa de clips de cable', desg(r, 'FV-02-014'), 1);
var costeDesglose = est.origen_inputs.desglose.reduce(function (t, x) { return t + x.coste; }, 0);
comprueba('el coste por panel es la suma del desglose entre los paneles', Math.abs(est.precio_coste - costeDesglose / 10) < 0.011);
comprueba('con el 10 % de costes complementarios sobre el perfil (8,708 × 1,10)', Math.abs(est.origen_inputs.desglose[0].coste_ud - 9.58) < 0.006);
var ventaDesglose = est.origen_inputs.desglose.reduce(function (t, x) { return t + x.venta; }, 0);
comprueba('y la venta por panel es la suma de las ventas del desglose (cada renglón × 1,30) entre los paneles', Math.abs(est.precio_tarifa - ventaDesglose / 10) < 0.011);
comprueba('que viene a ser coste × 1,30', Math.abs(est.precio_tarifa - est.precio_coste * 1.3) < 0.02);
comprueba('en teja no hay triángulos, lastre, anclajes ni soportes de chapa', !linea(r, 'FV-02-007') && !linea(r, 'FV-02-008') && !linea(r, 'FV-02-009') && !linea(r, 'FV-02-004'));
comprueba('ni sellador (los clips no perforan)', !linea(r, 'FV-02-011'));

titulo('cableado y canalizaciones');
igual('un string', r.variables.n_strings, 1);
igual('cable DC: 2 × 15 × 1 × 1,10', cant(r, 'FV-06-001'), 33);
igual('MC4: 2 × 1 + 2', cant(r, 'FV-06-002'), 4);
igual('AC: 10 × 1,10', cant(r, 'FV-06-003'), 11);
igual('manguera del medidor: 5 × 1,10', cant(r, 'FV-06-005'), 6);
igual('tierra: 15 + 10', cant(r, 'FV-06-006'), 25);
comprueba('sin bandeja ni tubo enterrado', !linea(r, 'FV-06-008') && !linea(r, 'FV-06-009'));
var pm = linea(r, 'PEQ_MAT');
comprueba('tubo, cajas, abrazaderas y prensas van en UNA línea de pequeño material (capítulo 08)', !!pm && pm.cantidad === 1 && pm.seccion === '08 · Pequeño material y consumibles');
igual('desglose: tubo 25 × 1,10', desgDe(r, 'PEQ_MAT', 'FV-06-007'), 28);
igual('desglose: cajas ⌈25 / 15⌉ + 1', desgDe(r, 'PEQ_MAT', 'FV-06-010'), 3);
igual('desglose: abrazaderas ⌈28 / 10⌉', desgDe(r, 'PEQ_MAT', 'FV-06-011'), 3);
igual('desglose: prensaestopas 0 pasos + 2', desgDe(r, 'PEQ_MAT', 'FV-06-012'), 2);
igual('desglose: etiquetado y un lote de consumibles', desgDe(r, 'PEQ_MAT', 'FV-07-012') + desgDe(r, 'PEQ_MAT', 'FV-08-001'), 2);
comprueba('todo con precio: confirmada', pm.confirmada === true);
igual('nada de eso suelto', sueltasT2(r).join(','), '');

titulo('protecciones');
var cp = linea(r, 'CUADRO_PROT');
comprueba('cuadro y protecciones en UNA línea (capítulo 07)', !!cp && cp.cantidad === 1 && cp.seccion === '07 · Protecciones, cuadros y puesta a tierra');
igual('desglose: caja DC', desgDe(r, 'CUADRO_PROT', 'FV-07-001'), 1);
comprueba('sin fusibles con un solo string', !desgDe(r, 'CUADRO_PROT', 'FV-07-002'));
igual('desglose: un protector DC por MPPT', desgDe(r, 'CUADRO_PROT', 'FV-07-004'), 2);
comprueba('desglose: cuadro, magnetotérmico, diferencial y protector AC', [5, 6, 7, 8].every(function (n) { return desgDe(r, 'CUADRO_PROT', 'FV-07-00' + n) === 1; }));
comprueba('todo con precio: confirmada', cp.confirmada === true);
comprueba('sin adecuación de cuadro ni pica', !linea(r, 'FV-07-010') && !linea(r, 'FV-07-011'));

titulo('mano de obra, transporte y trámites');
igual('2 días de pareja hasta 10 paneles', r.variables.dias_obra, 2);
igual('la jornada en días', cant(r, 'FV-11-001'), 2);
igual('coste de la jornada 330', linea(r, 'FV-11-001').precio_coste, 330);
igual('venta 330 × 1,30', linea(r, 'FV-11-001').precio_tarifa, 429);
igual('puesta en marcha', cant(r, 'FV-11-003'), 1);
comprueba('portes y residuos ya no salen: dentro de la mano de obra (09-10-2026)', !linea(r, 'FV-12-001') && !linea(r, 'FV-12-004'));
comprueba('ni memoria técnica ni permiso: dentro de la legalización', !linea(r, 'FV-13-001') && !linea(r, 'FV-13-004') && !linea(r, 'FV-13-002'));
igual('legalización, sí', cant(r, 'FV-13-003'), 1);
igual('legalización: precio de venta declarado, sin recargo', linea(r, 'FV-13-003').precio_tarifa, 300);
igual('y su coste es el mismo', linea(r, 'FV-13-003').precio_coste, 300);
comprueba('gestión de excedentes tampoco sale', !linea(r, 'FV-13-008'));
comprueba('sin subvención ni IBI', !linea(r, 'FV-13-006') && !linea(r, 'FV-13-007') && !linea(r, 'FV-13-010'));
comprueba('avisa de las tasas municipales', aviso(r, 'tasas e ICIO'));
comprueba('el lote de pequeño material va dentro de PEQ_MAT, no suelto', !linea(r, 'FV-08-001') && desgDe(r, 'PEQ_MAT', 'FV-08-001') === 1);

titulo('el modelo de precios (motor 1.4): un margen por familia, una vez por línea');
igual('motor 1.5', r.motor_version, '1.5');
var inv = porNombre(r, 'GEN24 SC 5.0');
igual('equipo del distribuidor: coste = la factura, sin complementarios', inv.precio_coste, P('Fronius Primo GEN24 SC 5.0'));
igual('y venta = coste × 1,20 al céntimo', inv.precio_tarifa, Math.round(inv.precio_coste * 120 + 1e-7) / 100);
igual('el panel genérico a 80 de coste', linea(r, 'FV-01-001').precio_coste, 80);
igual('y 115 de venta (× 1,4375, sin complementarios)', linea(r, 'FV-01-001').precio_tarifa, 115);
igual('la mano de obra no lleva complementarios: 330 de coste', linea(r, 'FV-11-001').precio_coste, 330);
igual('y sigue al 30 %', linea(r, 'FV-11-001').precio_tarifa, 429);
var malMargen = r.lineas.filter(function (l) {
  if (!l.precio_coste) return false;
  var ref = String(l.producto_ref);
  if (/^FV-13-/.test(ref)) return l.precio_tarifa !== l.precio_coste;
  var pr = fv.productos[ref];
  var f = pr && pr.recargo != null && pr.aplica_cdc === false ? Number(pr.recargo)
    : /^FV-01-/.test(ref) ? 1.4375 : /^FV-TESLA-/.test(ref) ? 1.538462 : /^FV-(WECO|DEYE)-/.test(ref) ? 2 : /^FV-(FRONIUS|ENPHASE|BYD)-/.test(ref) ? 1.2 : ref === 'FV-14-006' ? 1.363636 : 1.3;
  // una partida agrupada suma renglones con el coste ya al céntimo: un céntimo de holgura
  if (l.origen === 'partida') return Math.abs(l.precio_tarifa - l.precio_coste * f) >= 0.011;
  return l.precio_tarifa !== Math.round(l.precio_coste * f * 100 + 1e-7) / 100;
}).map(function (l) { return l.producto_ref + ' ' + l.precio_coste + '→' + l.precio_tarifa; });
igual('todas las líneas con precio cumplen su margen: trámites igual, panel × 1,4375, Tesla ÷ 0,65, equipos × 1,20, el resto × 1,30', malMargen.join(', '), '');
comprueba('cada línea trae su beneficio y su margen sobre venta', r.lineas.every(function (l) {
  if (l.precio_coste == null) return l.beneficio_ud === null;
  return Math.abs(l.beneficio_ud - (l.precio_tarifa - l.precio_coste)) < 0.005 && (l.precio_tarifa ? Math.abs(l.margen_pct - l.beneficio_ud / l.precio_tarifa) < 0.0001 : true);
}));
igual('el panel: 35 de beneficio por unidad', linea(r, 'FV-01-001').beneficio_ud, 35);
comprueba('el resumen interno: coste, venta, beneficio', r.resumen && Math.abs(r.resumen.venta - r.resumen.coste - r.resumen.beneficio) < 0.011 && r.resumen.lineas_sin_coste === 0);
var conPrecio = r.lineas.filter(function (l) { return l.precio_coste > 0; });
var tc = totalCoste(conPrecio), tv = cadenaPrecios(conPrecio, 0);
comprueba('y cuadra con la cadena de precios', Math.abs(r.resumen.coste - tc.total) < 0.011 && Math.abs(r.resumen.venta - tv.total) < 0.011);
comprueba('margen ponderado entre el 20 y el 30 % (salió ' + r.resumen.margen_pct + ')', r.resumen.margen_pct > 0.2 && r.resumen.margen_pct < 0.3);
var dm = r.resumen.descuento_max_pct_para_margen;
comprueba('descuento máximo decreciente con el margen pedido: 10 % > 15 % > 20 %', dm['10'] > dm['15'] && dm['15'] > dm['20'] && dm['20'] >= 0);
comprueba('y es 1 − coste / (venta × (1 − m))', Math.abs(dm['15'] - (1 - r.resumen.coste / (r.resumen.venta * 0.85))) < 0.0001);
igual('una línea a mano sin coste no cuenta y se dice', resumenDe([{ cantidad: 1, precio_tarifa: 100, precio_coste: null }, { cantidad: 2, precio_tarifa: 50, precio_coste: 30 }]).lineas_sin_coste, 1);
igual('si el margen no da, el descuento máximo es 0, no negativo', resumenDe([{ cantidad: 1, precio_tarifa: 100, precio_coste: 95 }]).descuento_max_pct_para_margen['20'], 0);
igual('totalCoste no cuenta líneas sin coste', totalCoste([{ cantidad: 2, precio_coste: 10 }, { cantidad: 1, precio_coste: null }]).lineas_sin_coste, 1);
igual('y suma las que lo tienen', totalCoste([{ cantidad: 2, precio_coste: 10.5 }, { cantidad: 1, precio_coste: null }]).total, 21);

titulo('filas apuntadas: 6 y 4');
r = calcular('solar', con({ filas_paneles: [{ paneles: 6 }, { paneles: 4 }] }), config);
igual('dos filas', r.variables.n_filas, 2);
igual('largo total 7,154 + 4,786', eur2(r.variables.l_filas), '11.94');
igual('clips exactos por fila: 18 + 12', desg(r, 'FV-02-003'), 30);
igual('presores centrales 2 × (6 − 1) + 2 × (4 − 1)', desg(r, 'FV-02-005'), 16);
igual('presores laterales 4 × 2', desg(r, 'FV-02-006'), 8);

titulo('cubierta plana con lastre, 12 paneles');
r = calcular('solar', con({ paneles_manual: 12, tipo_cubierta: 'plana_transitable', plana_anclaje: 'lastre' }), config);
igual('dos filas (12 / 10)', r.variables.n_filas, 2);
var ep = linea(r, 'ESTR_PLANA');
comprueba('UNA partida ESTR_PLANA por panel', !!ep && ep.cantidad === 12 && ep.seccion === '02 · Estructura y fijaciones');
comprueba('sin confirmar: triángulo y lastre sin precio', ep.confirmada === false);
igual('desglose: triángulos = paneles + filas', desgDe(r, 'ESTR_PLANA', 'FV-02-007'), 14);
igual('desglose: tres lastres por triángulo (orientativo)', desgDe(r, 'ESTR_PLANA', 'FV-02-008'), 42);
igual('desglose: raíl', desgDe(r, 'ESTR_PLANA', 'FV-02-001'), r.variables.m_rail);
comprueba('sin ganchos, anclajes ni sellador', !desgDe(r, 'ESTR_PLANA', 'FV-02-003') && !desgDe(r, 'ESTR_PLANA', 'FV-02-009') && !desgDe(r, 'ESTR_PLANA', 'FV-02-011'));
igual('ninguna pieza de estructura suelta', sueltasEstr(r).join(','), '');
comprueba('avisa de que el lastre lo manda el fabricante', aviso(r, 'cálculo de viento'));
igual('3 días base + 0,5 por lastre', r.variables.dias_obra, 3.5);
comprueba('sin línea de vida en plana', !linea(r, 'FV-10-004'));

titulo('cubierta plana con anclaje químico');
r = calcular('solar', con({ paneles_manual: 12, tipo_cubierta: 'suelo', plana_anclaje: 'anclaje_quimico' }), config);
igual('anclajes: 2 por triángulo', desgDe(r, 'ESTR_PLANA', 'FV-02-009'), 28);
igual('una fijación por anclaje', desgDe(r, 'ESTR_PLANA', 'FV-02-010'), 28);
comprueba('también en una partida: raíl, uniones y presores por dentro', desgDe(r, 'ESTR_PLANA', 'FV-02-001') > 0 && desgDe(r, 'ESTR_PLANA', 'FV-02-005') === 20 && !linea(r, 'ESTR_TEJA') && !linea(r, 'FV-02-001'));
igual('sellador: ⌈28 / 10⌉ cartuchos', desgDe(r, 'ESTR_PLANA', 'FV-02-011'), 3);
comprueba('sin lastre', !desgDe(r, 'ESTR_PLANA', 'FV-02-008'));
igual('3 días, sin extra de lastre', r.variables.dias_obra, 3);

titulo('chapa sándwich, 8 paneles');
r = calcular('solar', con({ paneles_manual: 8, tipo_cubierta: 'chapa_sandwich' }), config);
var ec = linea(r, 'ESTR_CHAPA');
comprueba('UNA partida ESTR_CHAPA por panel, sin confirmar (soporte de chapa sin precio)', !!ec && ec.cantidad === 8 && ec.confirmada === false);
igual('desglose: 4 soportes por panel', desgDe(r, 'ESTR_CHAPA', 'FV-02-004'), 32);
igual('desglose: una fijación por soporte', desgDe(r, 'ESTR_CHAPA', 'FV-02-010'), 32);
igual('desglose: sellador para los 32 soportes', desgDe(r, 'ESTR_CHAPA', 'FV-02-011'), 4);
comprueba('sin ganchos ni triángulos', !desgDe(r, 'ESTR_CHAPA', 'FV-02-003') && !desgDe(r, 'ESTR_CHAPA', 'FV-02-007') && !linea(r, 'FV-02-003'));
igual('ninguna pieza de estructura suelta', sueltasEstr(r).join(','), '');
comprueba('la línea de vida ya no sale (dentro de la mano de obra)', !linea(r, 'FV-10-004'));

titulo('Enphase: 12 paneles monofásico');
r = calcular('solar', con({ paneles_manual: 12, inversor_marca: 'enphase' }), config);
igual('un IQ8HC por panel', porNombre(r, 'IQ 8HC').cantidad, 12);
igual('en el capítulo 03', porNombre(r, 'IQ 8HC').seccion, '03 · Inversor y microinversores');
igual('un Q Cable por micro', porNombre(r, 'Q Cable 2.5mm | 1.3m (monofásico)').cantidad, 12);
igual('dos ramas: dos tapones', porNombre(r, 'Tapón de terminación para cable 1-phase').cantidad, 2);
comprueba('Gateway y dos toroidales en el 05', porNombre(r, 'IQ Gateway Metered').seccion === '05 · Monitorización, medida y control' && porNombre(r, 'CT Transformador de núcleo partido 200A').cantidad === 2);
igual('sin strings', r.variables.n_strings, 0);
comprueba('sin cable DC ni MC4', !linea(r, 'FV-06-001') && !linea(r, 'FV-06-002'));
comprueba('el cuadro sale, pero sin caja DC, SPD DC ni fusibles', !!linea(r, 'CUADRO_PROT') && !desgDe(r, 'CUADRO_PROT', 'FV-07-001') && !desgDe(r, 'CUADRO_PROT', 'FV-07-004') && !desgDe(r, 'CUADRO_PROT', 'FV-07-002'));
igual('solo las cuatro de AC', linea(r, 'CUADRO_PROT').origen_inputs.desglose.length, 4);
comprueba('sin cable bus aparte (FV-06-004 retirada)', !linea(r, 'FV-06-004'));
igual('la manguera AC cubre cubierta → cuadro: ⌈(15 + 10) × 1,10⌉', cant(r, 'FV-06-003'), 28);
comprueba('ni rastro de Fronius', !tiene(r, 'Fronius') && !tiene(r, 'FRONIUS'));

titulo('trifásico con BYD de 10 kWh y backup parcial');
r = calcular('solar', con({ suministro: 'trifasico', baterias: 'si', baterias_kwh: 10, backup: true, backup_tipo: 'parcial' }), config);
comprueba('Symo Plus', tiene(r, 'Fronius Symo GEN24 SC 5.0 Plus'));
igual('4 módulos HVS en el 04', porNombre(r, 'BYD Premium HVS 2.56').cantidad, 4);
igual('capítulo 04', porNombre(r, 'BYD Premium HVS 2.56').seccion, '04 · Almacenamiento');
comprueba('BCU, PV Point Comfort (el Backup Switch solo a mano, 26-10-2026), soporte y cuadro de cargas críticas', tiene(r, 'BCU+Base') && tiene(r, 'Pv Point') && !tiene(r, 'Backup Switch') && cant(r, 'FV-04-004') === 1 && cant(r, 'FV-04-006') === 1);
comprueba('sin ampliación a toda la vivienda', !linea(r, 'FV-14-004'));
igual('2 días + 0,5 batería + 0,5 backup', r.variables.dias_obra, 3);

titulo('backup total');
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 10, backup: true, backup_tipo: 'total' }), config);
comprueba('ampliación en opcionales y sin cuadro de cargas críticas', seccionDe(r, 'FV-14-004') === '14 · Opcionales' && !linea(r, 'FV-04-006'));

titulo('sin paneles a mano: salen del consumo');
r = calcular('solar', con({ paneles_manual: 0, consumo_anual_kwh: 6000 }), config);
igual('⌈6000 / 1500 × 1000 / 510⌉ = 8 paneles', r.variables.n_paneles, 8);

titulo('batería sin kWh: del consumo nocturno');
r = calcular('solar', con({ baterias: 'si', consumo_anual_kwh: 6000, perfil_consumo: 'nocturno' }), config);
igual('6000 × 0,6 / (365 × 0,9) ≈ 11 kWh', r.variables.bat_kwh, 11);
igual('5 módulos HVS', porNombre(r, 'BYD Premium HVS 2.56').cantidad, 5);
comprueba('sin avisos de coeficiente por defecto', !r.incidencias.some(function (i) { return i.codigo === 'coeficiente_por_defecto'; }));

titulo('recorrido enterrado con 8 m de zanja');
r = calcular('solar', con({ recorrido_cableado: 'tubo_enterrado', zanja_m: 8 }), config);
igual('tubo: (25 − 8) × 1,10', desgDe(r, 'PEQ_MAT', 'FV-06-007'), 19);
igual('tubo enterrado 8 m', cant(r, 'FV-06-009'), 8);
igual('zanja 8 m en obra civil', cant(r, 'FV-09-001'), 8);
igual('un día más', r.variables.dias_obra, 3);

titulo('recorrido interior: bandeja');
r = calcular('solar', con({ recorrido_cableado: 'interior' }), config);
igual('bandeja 25 × 1,10', cant(r, 'FV-06-008'), 28);
comprueba('sin tubo ni abrazaderas en el pequeño material', !desgDe(r, 'PEQ_MAT', 'FV-06-007') && !desgDe(r, 'PEQ_MAT', 'FV-06-011'));

titulo('medios auxiliares');
r = calcular('solar', con({ medio_elevacion: 'andamio', via_publica: true }), config);
igual('andamio: días de obra + 1', cant(r, 'FV-10-001'), 3);
igual('vía pública', cant(r, 'FV-10-005'), 1);
r = calcular('solar', con({ medio_elevacion: 'escalera', plantas: 2 }), config);
comprueba('dos plantas con escalera: el elevador antiguo ya no sale (va en el presupuestador v2 a 65 €/h, Ramón 13-10-2026)', !linea(r, 'FV-10-003'));
igual('pero sí medio día más', r.variables.dias_obra, 2.5);
r = calcular('solar', con({ medio_elevacion: 'grua' }), config);
comprueba('grúa marcada sin horas: no sale la línea, solo el aviso (Enzo, 26-10-2026)', !linea(r, 'FV-10-002') && aviso(r, 'sin horas'));
r = calcular('solar', con({ medio_elevacion: 'grua', grua_horas: 4 }), config);
igual('camión grúa: las horas que se pongan', cant(r, 'FV-10-002'), 4);
comprueba('y se llama camión grúa', /Camión grúa/.test(linea(r, 'FV-10-002').descripcion));
igual('a 65 € de coste la hora', linea(r, 'FV-10-002').precio_coste, 65);
igual('y 75 € de venta', linea(r, 'FV-10-002').precio_tarifa, 75);
r = calcular('solar', con({ medio_elevacion: 'plataforma' }), config);
comprueba('la plataforma elevadora no se usa: no sale nada', !linea(r, 'FV-10-002') && !linea(r, 'FV-10-003'));

titulo('líneas añadidas a mano desde el catálogo (16-10-2026): el catálogo FV es coste');
var weco = refDe('WECO 5K3 EVO 5,22KWH 48V WIFI+BLUETOOTH');
var lm = lineaManual({ producto_ref: weco, descripcion: 'WECO 5K3 EVO', cantidad: 1, precio_tarifa: fv.productos[weco].precio_tarifa, precio_catalogo: fv.productos[weco].precio_tarifa }, fv.productos[weco], fv.lookup);
igual('WECO: coste = catálogo 1.020', lm.precio_coste, 1020);
igual('y venta = coste × 2 = 2.040 (WECO y Deye al 50 % sobre venta, 20-10-2026)', lm.precio_tarifa, 2040);
var pw = refDe('TESLA Powerwall 3 | 13.5 kWh/11 kW');
var lt = lineaManual({ producto_ref: pw, descripcion: 'PW3', cantidad: 1, precio_tarifa: fv.productos[pw].precio_tarifa }, fv.productos[pw], fv.lookup);
igual('Tesla a mano: 35 % de margen mínimo (7.218,50 → 11.105,39)', lt.precio_tarifa, 11105.39);
var le = lineaManual({ producto_ref: weco, descripcion: 'WECO', cantidad: 2, precio_tarifa: 1300, precio_catalogo: 1020 }, fv.productos[weco], fv.lookup);
comprueba('si la persona escribe otro precio, ese es la venta y el coste sigue siendo el del catálogo', le.precio_tarifa === 1300 && le.precio_coste === 1020 && le.cantidad === 2 && le.origen_inputs.precio_escrito === 1300);
var ll = lineaManual({ descripcion: 'Concepto libre', cantidad: 1, precio_tarifa: 500 }, null, fv.lookup);
comprueba('un concepto libre: venta lo escrito, coste desconocido', ll.precio_tarifa === 500 && ll.precio_coste === null && ll.origen === 'manual');
var cable = lineaManual({ producto_ref: 'FV-06-001', descripcion: 'cable', cantidad: 10, precio_tarifa: 3.95 }, fv.productos['FV-06-001'], fv.lookup);
comprueba('material de partida: coste × 1,10 (CDC) × 1,30 (' + cable.precio_coste + ' → ' + cable.precio_tarifa + ')', cable.precio_coste === 4.35 && cable.precio_tarifa === 5.66);

titulo('backup automático o manual (Ramón, 13-10-2026)');
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 10, backup: true, backup_modo: 'automatico' }), config);
comprueba('automático = full backup: PV Point Comfort (el Backup Switch se añade a mano, 26-10-2026), toda la vivienda, sin cuadro de cargas críticas', tiene(r, 'Pv Point') && !tiene(r, 'Backup Switch') && !!linea(r, 'FV-14-004') && !linea(r, 'FV-04-006'));
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 10, backup: true, backup_modo: 'manual' }), config);
comprueba('manual: PV Point Comfort y cuadro de cargas críticas, sin Backup Switch', tiene(r, 'Pv Point Comfort') && !tiene(r, 'Backup Switch') && cant(r, 'FV-04-006') === 1 && !linea(r, 'FV-14-004'));
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla', backup: true, backup_modo: 'manual' }), config);
comprueba('Tesla con manual: Gateway 2 igualmente y aviso', tiene(r, 'Backup Gateway 2') && aviso(r, 'siempre automático'));
comprueba('el repetidor WiFi tiene precio (60 €, Ramón)', P('Repetidor WiFi o kit PLC') === 60);

titulo('cuadro antiguo, sin tierra, WiFi mala, inversor fuera, instalación vieja');
r = calcular('solar', con({ estado_cuadro: 'antiguo', toma_tierra: 'no_existe', wifi_inversor: 'mala', inversor_exterior: true, instalacion_existente: true, perforaciones: 3 }), config);
comprueba('adecuación de cuadro y pica', cant(r, 'FV-07-010') === 1 && cant(r, 'FV-07-011') === 1);
comprueba('repetidor y tejadillo', cant(r, 'FV-05-005') === 1 && cant(r, 'FV-03-008') === 1);
comprueba('desmontaje y 3 perforaciones', cant(r, 'FV-09-005') === 1 && cant(r, 'FV-09-002') === 3);
igual('prensaestopas 3 + 2', desgDe(r, 'PEQ_MAT', 'FV-06-012'), 5);

titulo('trámites: 20 paneles, subvención, sin excedentes');
r = calcular('solar', con({ paneles_manual: 20, subvencion: true, bonificacion_ibi: true, excedentes: 'sin_excedentes' }), config);   // la ficha antigua aún puede traer la casilla
comprueba('10,2 kWp: proyecto y no memoria', cant(r, 'FV-13-002') === 1 && !linea(r, 'FV-13-001'));
igual('proyecto a precio declarado', linea(r, 'FV-13-002').precio_tarifa, 1800);
comprueba('certificado energético, y nada de subvención (6-11-2026) ni de bonificación IBI / ICIO (23-11-2026)', !linea(r, 'FV-13-006') && cant(r, 'FV-13-010') === 1 && !linea(r, 'FV-13-007'));
r = calcular('solar', con({ paneles_manual: 20, inversor_kw: 8 }), config);
comprueba('20 paneles (10,2 kWp) con inversor de 8 kW: sin proyecto técnico', !linea(r, 'FV-13-002') && r.variables.proyecto === 0);
r = calcular('solar', con({ paneles_manual: 12, inversor_kw: 10 }), config);
comprueba('12 paneles con inversor de 10 kW: proyecto', cant(r, 'FV-13-002') === 1 && !linea(r, 'FV-13-001'));
r = calcular('solar', con({ paneles_manual: 20, subvencion: true, excedentes: 'sin_excedentes' }), config);
comprueba('sin gestión de excedentes', !linea(r, 'FV-13-008'));
comprueba('avisa del antivertido', aviso(r, 'límite de inyección'));
igual('3 días base para 20 paneles', r.variables.dias_obra, 3);
r = calcular('solar', con({ paneles_manual: 30 }), config);
igual('30 paneles: 3 + 1 día', r.variables.dias_obra, 4);
comprueba('y avisa del oficial adicional', aviso(r, 'oficial adicional'));

titulo('opcionales y avisos');
r = calcular('solar', con({ cargas_previstas: ['vehiculo_electrico'] }), config);
comprueba('prevé coche y no pide cargador: aviso', aviso(r, 'ofrecerlo como opcional'));
r = calcular('solar', con({ cargador_ve: true, excedentes_gestion: 'termo' }), config);
comprueba('cargador y derivador en opcionales', seccionDe(r, 'FV-14-001') === '14 · Opcionales' && cant(r, 'FV-14-002') === 1);
comprueba('y ya no avisa', !aviso(r, 'ofrecerlo como opcional'));
r = calcular('solar', con({ tipo_cubierta: 'pergola' }), config);
comprueba('pérgola: estructura especial a 0 y aviso', cant(r, 'FV-02-015') === 1 && aviso(r, 'presupuesto aparte') && !linea(r, 'FV-02-001'));
r = calcular('solar', { paneles_manual: 10, tipo_cubierta: 'teja_arabe' }, config);
comprueba('sin metros: avisa de continua y alterna', aviso(r, 'paneles → inversor') && aviso(r, 'inversor → cuadro'));
comprueba('y no pone cable', !linea(r, 'FV-06-001') && !linea(r, 'FV-06-003'));
r = calcular('solar', con({ estado_cubierta: 'malo', fibrocemento: true, sombras: 'parcial' }), config);
comprueba('cubierta mala: reparación a 0 y aviso', cant(r, 'FV-09-004') === 1 && aviso(r, 'mal estado'));
comprueba('fibrocemento: aviso', aviso(r, 'fibrocemento'));
comprueba('sombras: aviso de optimizadores', aviso(r, 'optimizadores'));

titulo('Tesla: el Powerwall es la batería Y el inversor (09-10-2026)');
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla' }), config);
igual('el inversor va en la batería', r.variables.inversor_en_bateria, 1);
comprueba('Powerwall 3 en el 04, uno', porNombre(r, 'Powerwall 3 | 13.5').cantidad === 1 && porNombre(r, 'Powerwall 3 | 13.5').seccion === '04 · Almacenamiento');
comprueba('ni rastro de Fronius: sin inversor ni Smart Meter', !tiene(r, 'Fronius') && !tiene(r, 'FRONIUS'));
comprueba('y lo explica', aviso(r, 'lleva el inversor dentro'));
comprueba('sin backup no hay Gateway', !tiene(r, 'Backup Gateway'));
comprueba('los paneles van en continua al Powerwall: cable DC, MC4 y caja DC siguen', cant(r, 'FV-06-001') === 33 && cant(r, 'FV-06-002') === 4 && desgDe(r, 'CUADRO_PROT', 'FV-07-001') === 1);
igual('coste confirmado 7.218,50', porNombre(r, 'Powerwall 3 | 13.5').precio_coste, 7218.5);
igual('venta = coste × 1,538462 (35 % de margen mínimo, Enzo 16-10-2026) = 11.105,39', porNombre(r, 'Powerwall 3 | 13.5').precio_tarifa, 11105.39);
igual('medio día más por la batería', r.variables.dias_obra, 2.5);
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla', backup: true, backup_tipo: 'parcial' }), config);
comprueba('con backup: Backup Gateway 2 y cuadro de cargas críticas', tiene(r, 'Backup Gateway 2') && cant(r, 'FV-04-006') === 1);
comprueba('y sigue sin Fronius', !tiene(r, 'Fronius') && !tiene(r, 'FRONIUS'));
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 27, bateria_marca: 'tesla', suministro: 'trifasico' }), config);
comprueba('trifásico: Powerwall 3P', tiene(r, 'Powerwall 3P') && !tiene(r, 'Powerwall 3 | 13.5'));
igual('27 kWh: una expansión', porNombre(r, 'Expansión Powerwall 3').cantidad, 1);
comprueba('sin Symo ni Smart Meter trifásico', !tiene(r, 'Symo') && !tiene(r, 'Smart Meter'));
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla', inversor_marca: 'enphase' }), config);
comprueba('con micros Enphase el inversor son los micros: Powerwall acoplado en alterna, Gateway de Enphase sigue', r.variables.inversor_en_bateria === 0 && tiene(r, 'IQ 8HC') && tiene(r, 'Powerwall 3 | 13.5') && tiene(r, 'IQ Gateway'));
r = calcular('solar', con({ paneles_manual: 45, wp_manual: 540, baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla' }), config);
comprueba('24,3 kWp con un Powerwall: avisa de la entrada solar', aviso(r, 'admite un Powerwall 3'));
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla', paneles_manual: 10 }), config);
comprueba('5,1 kWp: sin ese aviso', !aviso(r, 'admite un Powerwall 3'));
r = calcular('solar', con({ baterias: 'si', baterias_kwh: 10, bateria_marca: 'byd' }), config);
comprueba('BYD sigue con su Fronius Plus y su Smart Meter', tiene(r, 'GEN24 SC 5.0 Plus') && tiene(r, 'Smart Meter') && r.variables.inversor_en_bateria === 0);
igual('módulo HVS 2,56 a 1.007,54 de coste', porNombre(r, 'BYD Premium HVS 2.56').precio_coste, 1007.54);
igual('y 1.291,72 de venta (baterías al 22 % sobre venta, 26-10-2026)', porNombre(r, 'BYD Premium HVS 2.56').precio_tarifa, 1291.72);

titulo('combinaciones que no van');
r = calcular('solar', con({ inversor_marca: 'enphase', baterias: 'si', bateria_marca: 'byd' }), config);
comprueba('Enphase con BYD: no pone batería y avisa', !tiene(r, 'BYD') && aviso(r, 'Enphase solo va con'));
r = calcular('solar', con({ baterias: 'no', backup: true }), config);
comprueba('backup sin batería: no lo pone y avisa', !tiene(r, 'Backup') && aviso(r, 'El backup necesita batería'));

titulo('10 × JA 540, trifásico, sin batería · arranque por kWp (TAREA 09-10-2026)');
var KWP = { kwp_objetivo: 5, wp_manual: 540, suministro: 'trifasico', inversor_marca: 'fronius', baterias: 'no',
  distancia_cubierta_inversor_m: 15, distancia_inversor_cuadro_m: 5, distancia_cuadro_contador_m: 3, recorrido_cableado: 'fachada',
  medio_elevacion: 'escalera', plantas: 1, estado_cuadro: 'bien', toma_tierra: 'existe', wifi_inversor: 'buena', excedentes: 'sin_excedentes' };
var conKwp = function (extra) { var d = {}; for (var k in KWP) d[k] = KWP[k]; for (var j in extra) d[j] = extra[j]; return d; };
r = calcular('solar', conKwp({ tipo_cubierta: 'teja' }), config);
igual('n_paneles = ⌈5 × 1000 / 540⌉', r.variables.n_paneles, 10);
igual('kwp 5,40', r.variables.kwp, 5.4);
igual('kw_inversor 4,8 (5,4 ÷ 1,125)', r.variables.kw_inversor, 4.8);
igual('n_filas', r.variables.n_filas, 1);
igual('l_filas', eur2(r.variables.l_filas), '11.89');
igual('n_barras', r.variables.n_barras, 5);
igual('m_rail', r.variables.m_rail, 24);
igual('n_uniones', r.variables.n_uniones, 3);
igual('n_ganchos', r.variables.n_ganchos, 26);
igual('n_triangulos', r.variables.n_triangulos, 11);
igual('n_strings', r.variables.n_strings, 1);
igual('dias_obra', r.variables.dias_obra, 2);
comprueba('el JA de 540 Wp, no el genérico', cant(r, 'FV-01-001-JA540') === 10 && !linea(r, 'FV-01-001'));
comprueba('Symo GEN24 SC 5.0, sin Plus', !!linea(r, 'FV-FRONIUS-SYMO-GEN24-SC-5.0') && !tiene(r, 'Plus'));
comprueba('Smart Meter TS 65A-3', tiene(r, 'Smart Meter TS 65A-3'));
var et = linea(r, 'ESTR_TEJA');
comprueba('TEJA: una línea ESTR_TEJA × 10, confirmada', !!et && et.cantidad === 10 && et.unidad === 'ud' && et.confirmada === true);
comprueba('coste ≈ 39,7 €/ud (salió ' + et.precio_coste + ')', Math.abs(et.precio_coste - 39.7) <= 0.06);
comprueba('venta ≈ 51,7 €/ud (salió ' + et.precio_tarifa + ')', Math.abs(et.precio_tarifa - 51.7) <= 0.06);
comprueba('con su desglose', et.origen_inputs.desglose.length === 8);
igual('ninguna FV-02 suelta', sueltasEstr(r).join(','), '');
var ja = linea(r, 'FV-01-001-JA540');
comprueba('TAREA 4 · paneles: 10 × 80 coste, 10 × 115 venta, 350 de beneficio', ja.precio_coste === 80 && ja.precio_tarifa === 115 && ja.beneficio_ud * ja.cantidad === 350);
var symo = linea(r, 'FV-FRONIUS-SYMO-GEN24-SC-5.0');
comprueba('Symo 5.0: 1.256,49 → 1.507,79, beneficio 251,30', symo.precio_coste === 1256.49 && symo.precio_tarifa === 1507.79 && symo.beneficio_ud === 251.3);
var sm = porNombre(r, 'Smart Meter TS 65A-3');
comprueba('Smart Meter TS 65A-3: tarifa × 1,20 (salió ' + sm.precio_coste + ' → ' + sm.precio_tarifa + ')', sm.precio_coste === P('FRONIUS Smart Meter TS 65A-3') && sm.precio_tarifa === Math.round(sm.precio_coste * 120 + 1e-7) / 100);
comprueba('resumen.margen_pct entre 0,20 y 0,30 (salió ' + r.resumen.margen_pct + ')', r.resumen.margen_pct >= 0.2 && r.resumen.margen_pct <= 0.3);
comprueba('descuento máximo para mantener el 15 % > 0 (salió ' + r.resumen.descuento_max_pct_para_margen['15'] + ')', r.resumen.descuento_max_pct_para_margen['15'] > 0);
comprueba('06 suelto: DC 33 · MC4 4 · AC 6 · comunicación 4 · tierra 20', cant(r, 'FV-06-001') === 33 && cant(r, 'FV-06-002') === 4 && cant(r, 'FV-06-003') === 6 && cant(r, 'FV-06-005') === 4 && cant(r, 'FV-06-006') === 20);
cp = linea(r, 'CUADRO_PROT');
comprueba('07: Cuadro de protecciones × 1, confirmada', !!cp && cp.cantidad === 1 && cp.confirmada === true);
igual('dentro: cuadro AC, magneto, diferencial, SPD AC, caja DC y 2 SPD DC (6 renglones)', cp.origen_inputs.desglose.length, 6);
comprueba('coste ≈ 227,6 (salió ' + cp.precio_coste + ')', Math.abs(cp.precio_coste - 227.6) <= 0.5);
comprueba('venta ≈ 295,9 (salió ' + cp.precio_tarifa + ')', Math.abs(cp.precio_tarifa - 295.9) <= 0.5);
pm = linea(r, 'PEQ_MAT');
comprueba('08: Pequeño material × 1, confirmada', !!pm && pm.cantidad === 1 && pm.confirmada === true);
comprueba('dentro: 22 m tubo, 3 cajas, 3 bolsas, 2 prensas, etiquetado, consumibles', desgDe(r, 'PEQ_MAT', 'FV-06-007') === 22 && desgDe(r, 'PEQ_MAT', 'FV-06-010') === 3 && desgDe(r, 'PEQ_MAT', 'FV-06-011') === 3 && desgDe(r, 'PEQ_MAT', 'FV-06-012') === 2 && pm.origen_inputs.desglose.length === 6);
comprueba('coste ≈ 76,4 (salió ' + pm.precio_coste + ')', Math.abs(pm.precio_coste - 76.4) <= 0.5);
comprueba('venta ≈ 99,3 (salió ' + pm.precio_tarifa + ')', Math.abs(pm.precio_tarifa - 99.3) <= 0.5);
comprueba('ninguna de las dos agrupadas a 0 €', cp.precio_coste > 0 && pm.precio_coste > 0);
comprueba('10 y 12: nada (escalera, una planta)', !r.lineas.some(function (l) { return /^FV-1[02]-/.test(String(l.producto_ref)); }));
comprueba('13: solo legalización (sin excedentes, sin subvención, ≤ 10 kWp)', r.lineas.filter(function (l) { return /^FV-13-/.test(String(l.producto_ref)); }).map(function (l) { return l.producto_ref; }).join(',') === 'FV-13-003');
igual('ninguna línea de las siete que salen ni de las trece agrupadas', sueltasT2(r).join(','), '');
r = calcular('solar', conKwp({ tipo_cubierta: 'chapa_sandwich' }), config);
ec = linea(r, 'ESTR_CHAPA');
comprueba('CHAPA: una línea ESTR_CHAPA × 10, sin confirmar', !!ec && ec.cantidad === 10 && ec.confirmada === false);
comprueba('por el soporte de chapa a 0', r.incidencias.some(function (i) { return i.codigo === 'precio_pendiente' && i.mensaje.indexOf('FV-02-004') > -1; }));
igual('40 soportes y 40 fijaciones', desgDe(r, 'ESTR_CHAPA', 'FV-02-004') + desgDe(r, 'ESTR_CHAPA', 'FV-02-010'), 80);
igual('4 cartuchos de sellador', desgDe(r, 'ESTR_CHAPA', 'FV-02-011'), 4);
igual('dias_obra', r.variables.dias_obra, 2);
igual('ninguna FV-02 suelta', sueltasEstr(r).join(','), '');
r = calcular('solar', conKwp({ tipo_cubierta: 'plana_transitable' }), config);
ep = linea(r, 'ESTR_PLANA');
comprueba('PLANA: una línea ESTR_PLANA × 10, sin confirmar', !!ep && ep.cantidad === 10 && ep.confirmada === false);
igual('11 triángulos', desgDe(r, 'ESTR_PLANA', 'FV-02-007'), 11);
igual('33 lastres', desgDe(r, 'ESTR_PLANA', 'FV-02-008'), 33);
comprueba('aviso de lastre', aviso(r, 'cálculo de viento'));
comprueba('sin anclajes', !desgDe(r, 'ESTR_PLANA', 'FV-02-009'));
igual('dias_obra: 2 + 0,5 de lastre', r.variables.dias_obra, 2.5);
igual('ninguna FV-02 suelta', sueltasEstr(r).join(','), '');
r = calcular('solar', conKwp({ tipo_cubierta: 'teja', inversor_marca: 'enphase' }), config);
comprueba('ENPHASE: no sale FV-06-004', !linea(r, 'FV-06-004'));
comprueba('ENPHASE: el cuadro sin caja DC ni SPD DC', !!linea(r, 'CUADRO_PROT') && !desgDe(r, 'CUADRO_PROT', 'FV-07-001') && !desgDe(r, 'CUADRO_PROT', 'FV-07-004'));
igual('ENPHASE: nada suelto ni fuera', sueltasT2(r).join(','), '');
igual('FV-06-003 = ⌈(15 + 5) × 1,10⌉', cant(r, 'FV-06-003'), 22);
comprueba('los paneles mandan sobre los kWp', calcular('solar', conKwp({ tipo_cubierta: 'teja', paneles_manual: 12 }), config).variables.n_paneles === 12);
comprueba('y los kWp sobre el consumo', calcular('solar', conKwp({ tipo_cubierta: 'teja', consumo_anual_kwh: 9000 }), config).variables.n_paneles === 10);

titulo('sin paneles no hay presupuesto');
r = calcular('solar', {}, config);
igual('ninguna línea', r.lineas.length, 0);
comprueba('y lo dice', r.incidencias.some(function (i) { return i.codigo === 'sin_lineas'; }));

resultado();

titulo('inversor elegido a mano con batería (Enzo, 26-10-2026): sustituye al Plus automático');
load(RUTA_TMP + '/fv.js'); load(RUTA_TMP + '/hibrido.js');
var modeloFVmano = JSON.parse(read(RUTA_TARIFAS + '/modelo_fv.json'));
var modMano = { id: 'm', version: 'prueba', datos: modeloFVmano };
var rAuto = presupuestarFV(con({ baterias: 'si', baterias_kwh: 10, bateria_marca: 'byd', paneles_manual: 10 }), modMano, config);
var rMano = presupuestarFV(con({ baterias: 'si', baterias_kwh: 10, bateria_marca: 'byd', paneles_manual: 10, inversor_modelo: 'Fronius Primo GEN24 SC 4.6' }), modMano, config);
var refsInv = function (r) { return r.lineas.map(function (l) { return String(l.producto_ref || ''); }).filter(function (x) { return /FRONIUS-(PRIMO|SYMO)-GEN24.*PLUS/.test(x); }); };
comprueba('automático: un Fronius Plus por kW (' + refsInv(rAuto).join(',') + ')', refsInv(rAuto).length === 1 && refsInv(rAuto)[0] !== 'FV-FRONIUS-PRIMO-GEN24-SC-4.6-PLUS');
comprueba('a mano: el 4.6 Plus en su lugar', refsInv(rMano).length === 1 && refsInv(rMano)[0] === 'FV-FRONIUS-PRIMO-GEN24-SC-4.6-PLUS');
comprueba('y lo dice en las incidencias', rMano.incidencias.some(function (i) { return /Inversor elegido a mano/.test(i.mensaje); }));

titulo('inversores del catálogo en el v2 (Enzo, 4-11-2026): con batería, el Plus lo pone el v2');
var catInv = [
  { referencia: 'FV-FRONIUS-VERTO-20.0-PLUS-SPD', nombre: 'Fronius Verto 20.0 Plus - (SPD 1+2)', precio_tarifa: 3206.56, descuento_proveedor: 0 },
  { referencia: 'FV-FRONIUS-VERTO-20.0-SPD', nombre: 'Fronius Verto 20.0 - (SPD 1+2)', precio_tarifa: 2224.95, descuento_proveedor: 0 },
  { referencia: 'FV-FRONIUS-PRIMO-GEN24-SC-5.0-PLUS', nombre: 'Fronius Primo GEN24 SC 5.0 Plus', precio_tarifa: 1252.8, descuento_proveedor: 0 },
];
var modCat = { id: 'm', version: 'prueba', datos: conInversoresDelCatalogo(modeloFVmano, catInv) };
var rCat = presupuestarFV(con({ baterias: 'si', baterias_kwh: 10, bateria_marca: 'byd', paneles_manual: 10 }), modCat, config);
igual('10 paneles mono con batería: el v2 elige el Primo 5.0 Plus', rCat.fv2.mod_inv, 'Fronius Primo GEN24 SC 5.0 Plus');
comprueba('la línea del inversor va dentro del v2 (no del motor por capítulos)', rCat.fv2.partidas.some(function (x) { return x.partida === 'Inversor' && x.cantidad === 1; }) && refsInv(rCat).length === 0);
comprueba('y lo avisa', rCat.incidencias.some(function (i) { return /inversor híbrido Fronius Primo GEN24 SC 5.0 Plus/.test(i.mensaje); }));
comprueba('la batería sigue saliendo del motor por capítulos', rCat.lineas.some(function (l) { return /^FV-/.test(String(l.producto_ref || '')) && /BYD|bater/i.test(String(l.descripcion || '')); }));
igual('con batería ya no hay un día más de montaje dentro de la llave en mano (17-12-2026): 10 paneles, 2 jornadas', rCat.fv2.jornadas, 2);
comprueba('la mano de obra de la batería no sale de aquí: la pone la función detrás (acompanan.js)', !rCat.lineas.some(function (l) { return /mano de obra/i.test(String(l.descripcion || '')) && /bater/i.test(String(l.descripcion || '')); }));
var r40cat = presupuestarFV(con({ baterias: 'si', baterias_kwh: 10, bateria_marca: 'byd', paneles_manual: 40, suministro: 'trifasico', filas_paneles: [{ paneles: 10 }, { paneles: 10 }, { paneles: 10 }, { paneles: 10 }] }), modCat, config);
igual('40 paneles trifásico con batería: Verto 20.0 Plus', r40cat.fv2.mod_inv, 'Fronius Verto 20.0 Plus');
var rTesla = presupuestarFV(con({ baterias: 'si', baterias_kwh: 13.5, bateria_marca: 'tesla', paneles_manual: 10 }), modCat, config);
comprueba('con Tesla no hay inversor del v2 (lo lleva el Powerwall)', !rTesla.fv2.partidas.some(function (x) { return x.partida === 'Inversor' && x.cantidad > 0; }));
titulo('más de 22 paneles con la ficha en monofásico: el presupuesto pasa a trifásico (Enzo, 11-11-2026)');
var r23 = presupuestarFV(con({ paneles_manual: 23, suministro: 'monofasico' }), modCat, config);
igual('23 paneles sin batería: Symo de 12 kW y con precio', r23.fv2.mod_inv + '/' + r23.fv2.entrada.sumi + '/' + r23.fv2.bloqueo, 'Fronius Symo GEN24 SC 12.0/Trifásico/0');
comprueba('el aviso sale en el presupuesto, y no como error', r23.incidencias.some(function (i) { return /se presupuesta en TRIFÁSICO con Fronius Symo GEN24 SC 12\.0/.test(i.mensaje) && i.nivel === 'aviso'; }));
comprueba('ya no sale el «A MEDIDA»', !r23.incidencias.some(function (i) { return /A MEDIDA/.test(i.mensaje); }));
comprueba('la línea de la instalación está confirmada y con importe', r23.lineas[0].confirmada !== false && r23.lineas[0].precio_tarifa > 0);
var r22s = presupuestarFV(con({ paneles_manual: 22, suministro: 'monofasico' }), modCat, config);
igual('22 paneles: sigue en monofásico', r22s.fv2.entrada.sumi, 'Monofásico');

// Huawei (23-11-2026)
titulo('la batería LUNA2000-S1: módulos y una base por cada tres');
var luna7 = { referencia: 'FV-HUAWEI-LUNA2000-7-S1-MODULO-DE-BATERIA', atributos: { marca: 'huawei', capacidad_kwh: 6.9, modulos_por_base: 3, base_ref: 'FV-HUAWEI-LUNA2000-S1-BASE-Y-MODULO-DE-CONTROL' } };
var luna5 = { referencia: 'x', atributos: { marca: 'huawei', capacidad_kwh: 5, modulos_por_base: 3, base_ref: 'B' } };
var modBase = function (p, k) { var r = bateriaDeCatalogo(p, k); return r.modulos + '+' + r.bases; };
igual('7 kWh: un módulo de 6,9 y su base', modBase(luna7, 6.9), '1+1');
igual('10 kWh con módulos de 6,9: dos módulos, una base', modBase(luna7, 10), '2+1');
igual('20,7 kWh: tres módulos, una base', modBase(luna7, 20.7), '3+1');
igual('25 kWh: cuatro módulos, ya dos bases', modBase(luna7, 25), '4+2');
igual('10 kWh con módulos de 5: dos y una base', modBase(luna5, 10), '2+1');
igual('la base que hay que añadir', bateriaDeCatalogo(luna7, 10).base_ref, 'FV-HUAWEI-LUNA2000-S1-BASE-Y-MODULO-DE-CONTROL');
igual('una WECO o una Deye no llevan base', modBase({ atributos: { marca: 'weco', capacidad_kwh: 5.12 } }, 10), '2+0');
igual('sin kWh, un módulo', modBase(luna7, 0), '1+1');

/* --- Solo batería (Enzo, 24-11-2026): el cliente ya tiene placas --- */
titulo('solo batería: batería, backup, instalación y legalización, sin instalación fotovoltaica');
var SOLO = function (extra) { var d = { solo_bateria: true, inversor_marca: 'fronius', suministro: 'monofasico', backup_modo: 'automatico', backup_tipo: 'total' }; for (var k in extra) d[k] = extra[k]; return d; };
var refsDe = function (r) { return r.lineas.map(function (l) { return l.cantidad + '×' + l.producto_ref; }).join(' | '); };
comprueba('se reconoce la casilla, de la ficha o del presupuesto sin visita', esSoloBateria({ solo_bateria: true }) && esSoloBateria({ solo_bateria: 'true' }) && !esSoloBateria({ solo_bateria: false }) && !esSoloBateria({}) && !esSoloBateria(null));
var sByd = presupuestarSoloBateria(SOLO({ bateria_marca: 'byd', baterias_kwh: 10 }), config);
igual('BYD 10 kWh con Fronius: 4 módulos HVS y su BCU con base, nada más', refsDe(sByd), '4×FV-BYD-PREMIUM-HVS-2.56 | 1×FV-BYD-BATTERY-BOX-PREMIUM-HVS-HVM-BCU-PLUS-BASE');
comprueba('ni paneles, ni inversor, ni estructura, ni cable, ni trámites de instalación', !sByd.lineas.some(function (l) { return /^FV-0[1-3]-|^FV-0[5-9]-|^FV-1\d-|FRONIUS-PRIMO|FRONIUS-SYMO|ESTR_|SMART-METER/.test(String(l.producto_ref)); }));
comprueba('el soporte de la batería no entra: va en la instalación', !linea(sByd, 'FV-04-004'));
comprueba('todo en «Almacenamiento» y con su precio', sByd.lineas.every(function (l) { return l.seccion === 'Almacenamiento' && l.precio_tarifa > 0 && l.confirmada; }));
comprueba('avisa de que hay que mirar el inversor que tiene, y de nada de la instalación', sByd.incidencias.length === 1 && sByd.incidencias[0].codigo === 'solo_bateria' && sByd.incidencias[0].mensaje.indexOf('admite esta batería') > 0);
comprueba('la versión del motor lo dice', /solo batería$/.test(sByd.motor_version) && sByd.variables.solo_bateria === 1);
igual('y del catálogo entran la instalación y la legalización', extrasSoloBateria(SOLO({ bateria_marca: 'byd', baterias_kwh: 10 })).map(function (x) { return x.producto_ref + ':' + x.seccion; }).join(' | '),
  'SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5:Instalación y legalización | SY-LEGALIZACION-8837:Instalación y legalización');
var sBk = presupuestarSoloBateria(SOLO({ bateria_marca: 'byd', baterias_kwh: 10, backup: true, backup_modo: 'manual', backup_tipo: 'parcial' }), config);
comprueba('con backup manual de Fronius: PV Point y cuadro de cargas críticas', !!linea(sBk, 'FV-FRONIUS-PV-POINT-COMFORT') && !!linea(sBk, 'FV-04-006'));
var sTes = presupuestarSoloBateria(SOLO({ bateria_marca: 'tesla', baterias_kwh: 27, suministro: 'trifasico', backup: true }), config);
comprueba('Tesla 27 kWh trifásico con backup: Powerwall 3P, una expansión y el Gateway, y nada más', sTes.lineas.length === 3 && cant(sTes, 'FV-TESLA-POWERWALL-3P-13.5-KWH-15.4-KW') === 1 && cant(sTes, 'FV-TESLA-EXPANSION-POWERWALL-3-13.5-KWH') === 1 && cant(sTes, 'FV-TESLA-BACKUP-GATEWAY-2') === 1);
var sEnp = presupuestarSoloBateria(SOLO({ inversor_marca: 'enphase', bateria_marca: 'enphase', baterias_kwh: 10 }), config);
igual('Enphase 10 kWh: dos IQ Battery 5P', refsDe(sEnp), '2×FV-ENPHASE-IQ-BATTERY-5P');
var sFro = presupuestarSoloBateria(SOLO({ bateria_marca: 'fronius', baterias_kwh: 6 }), config);
comprueba('Fronius Reserva 6 kWh: 2 módulos y su BMS con base', cant(sFro, 'FV-FRONIUS-BATERIA-RESERVA-MODULO-3-15-KWH') === 2 && cant(sFro, 'FV-FRONIUS-BATERIA-RESERVA-BMS-Y-BASE') === 1 && sFro.lineas.length === 2);
// Huawei: como el presupuesto 894 de Enzo (2 módulos LUNA2000-5-S1, base, cable, SmartGuard, instalación y legalización),
// menos el Smart Dongle: con SmartGuard no va (manual de Huawei: solo uno de los dos).
var dHua = SOLO({ inversor_marca: 'huawei', bateria_marca: 'huawei', baterias_kwh: 10, backup: true });
var sHua = presupuestarSoloBateria(dHua, config);
comprueba('Huawei: el motor por capítulos no pone nada (la batería es del catálogo) y pide elegir el modelo', sHua.lineas.length === 0 && sHua.incidencias.some(function (i) { return i.campo === 'bateria_ref' && i.mensaje.indexOf('LUNA2000') > 0; }));
comprueba('con el modelo elegido ya no lo pide', !presupuestarSoloBateria(SOLO({ inversor_marca: 'huawei', bateria_marca: 'huawei', baterias_kwh: 10, bateria_ref: 'FV-HUAWEI-LUNA2000-5-S1-MODULO-DE-BATERIA' }), config).incidencias.some(function (i) { return i.campo === 'bateria_ref'; }));
igual('Huawei monofásico con backup: cable, SmartGuard S0, instalación y legalización, en ese orden y sin dongle', extrasSoloBateria(dHua).map(function (x) { return x.producto_ref; }).join(' | '),
  'FV-HUAWEI-ACCESORIO-SMARTGUARD-CABLE-DE-COMUNICACION | FV-HUAWEI-SMARTGUARD-63A-S0 | SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5 | SY-LEGALIZACION-8837');
comprueba('y avisa de por qué no va el dongle', sHua.incidencias.some(function (i) { return i.campo === 'backup' && i.mensaje.indexOf('no el Smart Dongle') > 0 && i.mensaje.indexOf('63A-S0') > 0; }));
comprueba('en trifásico, el SmartGuard T0', extrasSoloBateria(SOLO({ inversor_marca: 'huawei', bateria_marca: 'huawei', baterias_kwh: 10, backup: true, suministro: 'trifasico' })).some(function (x) { return x.producto_ref === 'FV-HUAWEI-SMARTGUARD-63A-T0'; }));
igual('sin backup, el Smart Dongle y ni SmartGuard ni cable', extrasSoloBateria(SOLO({ inversor_marca: 'huawei', bateria_marca: 'huawei', baterias_kwh: 10 })).map(function (x) { return x.producto_ref; }).join(' | '),
  'FV-HUAWEI-SMART-DONGLE-WLAN-FE-SUPPORTING-WLAN-HOTSPOT | SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5 | SY-LEGALIZACION-8837');
comprueba('los módulos del 894: 10 kWh con la LUNA2000-5-S1 son 2 y una base', modBase({ atributos: { capacidad_kwh: 5, base_ref: 'FV-HUAWEI-LUNA2000-S1-BASE-Y-MODULO-DE-CONTROL', modulos_por_base: 3 } }, 10) === '2+1');
comprueba('todo lo añadido es una unidad y va marcado como del motor', extrasSoloBateria(dHua).every(function (x) { return x.cantidad === 1 && x._auto === 'solo_bateria'; }));
// Backup con Huawei en una instalación completa (Enzo, 17-12-2026): el SmartGuard del suministro, con su cable.
var bkH = function (extra, tri) { var d = { baterias: 'si', baterias_kwh: 10, inversor_marca: 'huawei', bateria_marca: 'huawei', backup: true, suministro: 'monofasico' }; for (var k in extra) d[k] = extra[k]; return extrasBackupHuawei(d, tri).map(function (x) { return x.producto_ref; }).join(' | '); };
igual('instalación completa Huawei con backup, monofásica: cable y SmartGuard 63A-S0', bkH({}), 'FV-HUAWEI-ACCESORIO-SMARTGUARD-CABLE-DE-COMUNICACION | FV-HUAWEI-SMARTGUARD-63A-S0');
igual('trifásica: el 63A-T0', bkH({ suministro: 'trifasico' }), 'FV-HUAWEI-ACCESORIO-SMARTGUARD-CABLE-DE-COMUNICACION | FV-HUAWEI-SMARTGUARD-63A-T0');
igual('ficha en monofásico que el presupuestador pasa a trifásico: el 63A-T0', bkH({}, true), 'FV-HUAWEI-ACCESORIO-SMARTGUARD-CABLE-DE-COMUNICACION | FV-HUAWEI-SMARTGUARD-63A-T0');
igual('sin backup, nada', bkH({ backup: false }), '');
igual('sin batería, nada aunque diga backup', bkH({ baterias: 'no', baterias_kwh: 0 }), '');
igual('con otra marca (Fronius y BYD), nada: su backup sale de las reglas', bkH({ inversor_marca: 'fronius', bateria_marca: 'byd' }), '');
comprueba('una unidad de cada, en «Almacenamiento» y marcadas como del motor', extrasBackupHuawei({ baterias: 'si', bateria_marca: 'huawei', backup: true }).every(function (x) { return x.cantidad === 1 && x.seccion === 'Almacenamiento' && x._auto === 'huawei_backup'; }));
var sSin = presupuestarSoloBateria(SOLO({ bateria_marca: 'byd' }), config);
comprueba('sin kWh avisa y pone la capacidad por defecto', sSin.lineas.length > 0 && sSin.incidencias.some(function (i) { return i.campo === 'baterias_kwh'; }));
comprueba('WECO con backup: avisa de que el backup no entra solo', presupuestarSoloBateria(SOLO({ inversor_marca: 'deye', bateria_marca: 'weco', baterias_kwh: 10, backup: true, bateria_ref: 'X' }), config).incidencias.some(function (i) { return i.campo === 'backup'; }));
comprueba('una instalación completa no cambia: sigue sin ser solo batería', !esSoloBateria(con({ baterias: 'si', baterias_kwh: 10 })));


/* --- Solo paneles (Enzo, 26-11-2026): se añaden paneles a una instalación que ya existe --- */
titulo('solo paneles: paneles, estructura, montaje y pequeño material, sin instalación nueva');
var modAmp = { id: 'm-amp', version: 'prueba', datos: JSON.parse(read(RUTA_TARIFAS + '/modelo_fv.json')) };
var PA = function (k) { return modAmp.datos.parametros[k].valor; };
var PAN = function (extra) { var d = { solo_paneles: true, tipo_cubierta: 'teja_arabe' }; for (var k in extra) d[k] = extra[k]; return d; };
var lin = function (r, t) { return r.lineas.filter(function (l) { return l.descripcion.indexOf(t) > -1; })[0]; };
var totalDe = function (r) { return Math.round(r.lineas.reduce(function (s, l) { return s + l.cantidad * l.precio_tarifa; }, 0) * 100) / 100; };
comprueba('se reconoce la casilla, de la ficha o del presupuesto sin visita', esSoloPaneles({ solo_paneles: true }) && esSoloPaneles({ solo_paneles: 'true' }) && !esSoloPaneles({ solo_paneles: false }) && !esSoloPaneles({}) && !esSoloPaneles(null));
igual('los paneles que se añaden: los puestos a mano o, en la visita, los que caben', panelesAmpliacion({ paneles_manual: 4, modulos_estimados: 30 }) + '|' + panelesAmpliacion({ modulos_estimados: 6 }) + '|' + panelesAmpliacion({}), '4|6|0');
igual('jornadas de la pareja: una por cada 8 paneles, o las puestas a mano de media en media', [1, 8, 9, 16, 17].map(function (n) { return jornadasAmpliacion(n, modAmp.datos, 0); }).join(',') + '|' + jornadasAmpliacion(4, modAmp.datos, 0.5) + '|' + jornadasAmpliacion(4, modAmp.datos, 3), '1,1,2,2,3|0.5|3');
var a4 = presupuestarSoloPaneles(PAN({ paneles_manual: 4 }), modAmp, config);
igual('4 paneles en teja: tres líneas (paneles, estructura y montaje)', a4.lineas.map(function (l) { return l.cantidad + ' ' + l.unidad; }).join(' | '), '4 ud | 1 ud | 1 jornada');
var lp = lin(a4, 'Módulo fotovoltaico'), le = lin(a4, 'Estructura coplanar'), lm = lin(a4, 'Montaje de los paneles');
comprueba('el panel, a su coste del modelo con el margen del modelo', lp.precio_coste === PA('coste_panel') && Math.abs(lp.precio_tarifa - PA('coste_panel') / (1 - PA('margen_obj'))) < 0.006 && lp.detalle_tecnico.indexOf('2,04 kWp') > -1);
var costeEst = Math.round(le.origen_inputs.desglose.reduce(function (s, x) { return s + x.coste; }, 0) * 100) / 100;
comprueba('la estructura en una línea con su desglose: su coste es la suma y su venta lleva el margen del modelo', le.cantidad === 1 && le.precio_coste === costeEst && costeEst > 0 && Math.abs(le.precio_tarifa - costeEst / (1 - PA('margen_obj'))) < 0.006);
comprueba('en teja: perfiles, presores y anclajes, y nada de lastres', le.origen_inputs.desglose.some(function (x) { return x.nombre === 'Perfil G1 4,8 m'; }) && le.origen_inputs.desglose.some(function (x) { return /Pincho/.test(x.nombre); }) && !le.origen_inputs.desglose.some(function (x) { return /Lastre/.test(x.nombre); }));
comprueba('sin filas apuntadas, una sola fila (el modelo contaría dos) y lo avisa', le.detalle_tecnico.indexOf('1 filas') > -1 && a4.incidencias.some(function (i) { return i.campo === 'filas_paneles'; }));
comprueba('el montaje: una jornada de la pareja a 450 € (no los 880 € de una instalación completa) y a su coste', lm.cantidad === 1 && lm.precio_tarifa === 450 && VENTA_JORNADA_AMPLIACION === 450 && PA('venta_jornada') === 880 && lm.precio_coste === Math.round(PA('horas_jornada') * (PA('eur_h_oficial') + PA('eur_h_peon')) * 100) / 100);
comprueba('ni inversor, ni medidor, ni cable, ni cuadros, ni trámites, ni elevador', a4.lineas.length === 3 && !a4.lineas.some(function (l) { return /nversor|Smart Meter|Cable|Cuadro|Legaliz|Document|Elevador|llave en mano/.test(l.descripcion); }));
comprueba('todo en «Ampliación de paneles», con precio y marcado como del motor', a4.lineas.every(function (l) { return l.seccion === 'Ampliación de paneles' && l.precio_tarifa > 0 && l.confirmada && l.origen_inputs.auto === 'solo_paneles'; }));
comprueba('avisa de comprobar el inversor y el string, de las jornadas y de la legalización; ningún error', a4.incidencias.every(function (i) { return i.nivel === 'aviso'; }) && a4.incidencias.some(function (i) { return i.mensaje.indexOf('admiten 4 paneles más') > 0; })
  && a4.incidencias.some(function (i) { return i.campo === 'jornadas_montaje'; }) && a4.incidencias.some(function (i) { return i.mensaje.indexOf('Sin trámites') === 0; }));
comprueba('no avisa de metros de cable ni de km: aquí no cuentan', !a4.incidencias.some(function (i) { return /metros|km/.test(i.mensaje); }));
comprueba('la versión del motor lo dice, con el modelo', /solo paneles · FV v2 prueba$/.test(a4.motor_version) && a4.modelo_id === 'm-amp' && a4.variables.solo_paneles === 1 && a4.variables.amp_n_pan === 4 && a4.variables.amp_kwp === 2.04);
igual('del catálogo entra el pequeño material, uno por panel', extrasSoloPaneles(PAN({ paneles_manual: 4 })).map(function (x) { return x.cantidad + '×' + x.producto_ref + ':' + x.seccion + ':' + x._auto; }).join(' | '), '4×' + SOLO_PANELES.pequeno_material + ':Ampliación de paneles:solo_paneles');
var a10 = presupuestarSoloPaneles(PAN({ paneles_manual: 10, filas_paneles: [{ paneles: 5 }, { paneles: 5 }] }), modAmp, config);
comprueba('10 paneles en dos filas: dos jornadas, estructura de dos filas y sin aviso de filas', lin(a10, 'Montaje').cantidad === 2 && lin(a10, 'Estructura coplanar').detalle_tecnico.indexOf('2 filas') > -1 && !a10.incidencias.some(function (i) { return i.campo === 'filas_paneles'; }));
var modAmp500 = JSON.parse(JSON.stringify(modAmp)); modAmp500.datos.parametros.venta_jornada_ampliacion = { valor: 500, ud: '€' };
comprueba('si el modelo trae su precio de jornada de solo paneles, manda ese', lin(presupuestarSoloPaneles(PAN({ paneles_manual: 4 }), modAmp500, config), 'Montaje').precio_tarifa === 500);
comprueba('una instalación completa sigue a su jornada: el parámetro nuevo no la toca', calcularFV({ paneles_forzado: 10 }, modAmp500.datos, {}).mo_tabla.venta_jornada === 880);
comprueba('con los días de montaje a mano, esos', lin(presupuestarSoloPaneles(PAN({ paneles_manual: 10, jornadas_montaje: 1.5 }), modAmp, config), 'Montaje').cantidad === 1.5);
var aPl = presupuestarSoloPaneles(PAN({ paneles_manual: 6, tipo_cubierta: 'plana_transitable' }), modAmp, config);
var lePl = lin(aPl, 'Estructura con lastres');
comprueba('en plana: lastres Sun Ballast (paneles + 1 en una fila), sin perfiles ni pinchos', !!lePl && lePl.origen_inputs.desglose.filter(function (x) { return /^Lastre/.test(x.nombre); })[0].cantidad === 7 && !lePl.origen_inputs.desglose.some(function (x) { return /Perfil|Pincho/.test(x.nombre); }));
comprueba('y el elevador mínimo del modelo, aparte, con su aviso', !!lin(aPl, 'Elevador de carga') && lin(aPl, 'Elevador de carga').cantidad === PA('horas_elev_plana') && lin(aPl, 'Elevador de carga').precio_tarifa === PA('pvp_elev') && aPl.incidencias.some(function (i) { return i.campo === 'horas_elevador'; }));
comprueba('en suelo, igual que en plana', !!lin(presupuestarSoloPaneles(PAN({ paneles_manual: 6, tipo_cubierta: 'suelo' }), modAmp, config), 'Estructura con lastres'));
comprueba('en teja con horas de elevador apuntadas, entran', lin(presupuestarSoloPaneles(PAN({ paneles_manual: 4, horas_elevador: 2 }), modAmp, config), 'Elevador de carga').cantidad === 2);
// Sin el precio del microrail en el modelo, la chapa sigue saliendo de las reglas antiguas.
var modSinMr = JSON.parse(JSON.stringify(modAmp)); delete modSinMr.datos.precios.microrail_s61;
var aCh = presupuestarSoloPaneles(PAN({ paneles_manual: 5, tipo_cubierta: 'chapa_sandwich' }), modSinMr, config);
comprueba('en chapa: la estructura sale de las reglas del capítulo 02 y avisa de revisarla', aCh.lineas.some(function (l) { return /chapa/i.test(l.descripcion) && l.seccion === 'Ampliación de paneles'; }) && aCh.incidencias.some(function (i) { return i.campo === 'tipo_cubierta' && i.mensaje.indexOf('reglas antiguas') > 0; })
  && !!lin(aCh, 'Módulo fotovoltaico') && !!lin(aCh, 'Montaje'));
comprueba('en chapa tampoco entra nada del resto de la instalación', !aCh.lineas.some(function (l) { return /^FV-0[13-9]-|^FV-1\d-|FRONIUS|SMART-METER/.test(String(l.producto_ref)); }));
// Con él (Enzo, 22-12-2026): microrails Sunfer S61 y presores, en una línea como la de teja.
var modMr = JSON.parse(JSON.stringify(modAmp)); modMr.datos.precios.microrail_s61 = { coste: 3, proveedor: null };
var aMr = presupuestarSoloPaneles(PAN({ paneles_manual: 5, tipo_cubierta: 'chapa_sandwich', filas_paneles: [{ paneles: 5 }] }), modMr, config), leMr = lin(aMr, 'Estructura coplanar de aluminio para chapa o panel sándwich');
comprueba('en chapa con el microrail en el modelo: una línea de estructura «para chapa o panel sándwich (5 paneles)»', !!leMr && /\(5 paneles\)/.test(leMr.descripcion) && /microrails Sunfer S61/.test(leMr.detalle_tecnico));
igual('con 12 microrails (2 × (5 + 1)), 4 presores finales, 8 intermedios y 5 conectores de tierra', leMr.origen_inputs.desglose.map(function (x) { return x.cantidad; }).join(), '12,4,8,5');
comprueba('sin perfiles ni pinchos, y ya no sale nada de las reglas antiguas', !leMr.origen_inputs.desglose.some(function (x) { return /Perfil|Pincho|Taco/.test(x.nombre); }) && !aMr.lineas.some(function (l) { return /^FV-02-/.test(String(l.producto_ref)); }) && !aMr.incidencias.some(function (i) { return /reglas antiguas/.test(i.mensaje); }));
comprueba('avisa de cómo ha contado los microrails, para revisar', aMr.incidencias.some(function (i) { return i.campo === 'tipo_cubierta' && /12 microrails/.test(i.mensaje); }));
igual('y el coste de la línea: 12 × 3 + lo demás del modelo', leMr.precio_coste, Math.round((12 * 3 + 4 * modMr.datos.precios.presor_final.coste + 8 * modMr.datos.precios.presor_intermedio.coste + 5 * modMr.datos.precios.conector_tierra_sunfer.coste) * 100) / 100);
var fMr = presupuestarFV(con({ paneles_manual: 10, tipo_cubierta: 'chapa_sandwich' }), modMr, config), fSin = presupuestarFV(con({ paneles_manual: 10, tipo_cubierta: 'chapa_sandwich' }), modSinMr, config);
comprueba('instalación completa en chapa: con el microrail no sale el capítulo 02 antiguo; sin él, sí', !fMr.lineas.some(function (l) { return /^02 · /.test(String(l.seccion)); }) && fSin.lineas.some(function (l) { return /^02 · /.test(String(l.seccion)); }));
comprueba('ni el aviso de «el modelo v2 no la cubre»', !fMr.incidencias.some(function (i) { return /no la cubre/.test(i.mensaje); }) && fSin.incidencias.some(function (i) { return /no la cubre/.test(i.mensaje); }));
var aSin = presupuestarSoloPaneles(PAN({}), modAmp, config);
comprueba('sin paneles: ninguna línea y un error que lo dice', aSin.lineas.length === 0 && aSin.incidencias.length === 1 && aSin.incidencias[0].nivel === 'error' && aSin.incidencias[0].campo === 'paneles_manual' && extrasSoloPaneles(PAN({})).length === 0);
comprueba('con Enphase apuntado avisa de los microinversores', presupuestarSoloPaneles(PAN({ paneles_manual: 2, inversor_marca: 'enphase' }), modAmp, config).incidencias.some(function (i) { return i.mensaje.indexOf('microinversores Enphase') > 0; }));
igual('el total de 4 paneles en teja es la suma de sus tres líneas', totalDe(a4), Math.round((4 * lp.precio_tarifa + le.precio_tarifa + lm.precio_tarifa) * 100) / 100);

titulo('batería y paneles a la vez en una instalación existente');
var dAmb = SOLO({ solo_paneles: true, paneles_manual: 4, tipo_cubierta: 'teja_arabe', bateria_marca: 'byd', baterias_kwh: 10 });
var rAmb = presupuestarAmpliacion(dAmb, modAmp, config);
igual('primero la batería y después los paneles', rAmb.lineas.map(function (l) { return l.seccion; }).filter(function (s, i, a) { return a.indexOf(s) === i; }).join(' > '), 'Almacenamiento > Ampliación de paneles');
comprueba('las líneas son las de las dos cosas por separado', rAmb.lineas.length === sByd.lineas.length + a4.lineas.length && totalDe(rAmb) === Math.round((totalDe(sByd) + totalDe(a4)) * 100) / 100);
comprueba('la versión lo dice y no avisa de «sin trámites»: la legalización entra con la batería', /batería y paneles · FV v2 prueba$/.test(rAmb.motor_version) && !rAmb.incidencias.some(function (i) { return i.mensaje.indexOf('Sin trámites') === 0; }) && rAmb.incidencias.some(function (i) { return i.mensaje.indexOf('Batería en una instalación que ya existe') === 0; }));
igual('del catálogo: el pequeño material de los paneles y, al final, la instalación y la legalización de la batería', extrasAmpliacion(dAmb).map(function (x) { return x.cantidad + '×' + x.producto_ref; }).join(' | '),
  '4×' + SOLO_PANELES.pequeno_material + ' | 1×SY-MANO-DE-OBRA-Y-MATERIAL-BATE-A8C5 | 1×SY-LEGALIZACION-8837');
comprueba('solo batería sigue igual por este camino', JSON.stringify(presupuestarAmpliacion(SOLO({ bateria_marca: 'byd', baterias_kwh: 10 }), modAmp, config).lineas) === JSON.stringify(sByd.lineas) && extrasAmpliacion(SOLO({ bateria_marca: 'byd', baterias_kwh: 10 })).length === 2);
comprueba('y solo paneles, igual que su función', JSON.stringify(presupuestarAmpliacion(PAN({ paneles_manual: 4 }), modAmp, config).lineas) === JSON.stringify(a4.lineas) && extrasAmpliacion(PAN({ paneles_manual: 4 })).length === 1);


resultado();
