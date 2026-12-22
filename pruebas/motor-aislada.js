/* Fotovoltaica aislada (Enzo, 2-12-2026): supabase/functions/presupuestar/aislada.js.
 *
 * Los paneles, su estructura y su montaje son los de la rama de red; el inversor
 * Victron, el regulador MPPT con sus strings, la batería de 48 V y el resto del
 * material entran del catálogo por su referencia. Plantillas: los presupuestos
 * 929 (monofásica) y 930 (trifásica) de la obra de Campos.
 * Aquí no hay precios de proveedor: se comprueban cantidades, strings y avisos. */
load(RUTA_TMP + '/formulas.js');
load(RUTA_TMP + '/motor.js');
load(RUTA_TMP + '/cadena.js');
load(RUTA_TMP + '/fv.js'); load(RUTA_TMP + '/hibrido.js'); load(RUTA_TMP + '/aislada.js');

var fvA = JSON.parse(read(RUTA_TARIFAS + '/fotovoltaica-reglas.json'));
var cfgA = { variables: fvA.variables, lookup: fvA.lookup, reglas: fvA.reglas, productos: fvA.productos, partidas: fvA.partidas, manoObra: [], dtoLinea: [] };
var modA = { id: 'm-ais', version: 'prueba', datos: JSON.parse(read(RUTA_TARIFAS + '/modelo_fv.json')) };
var RS = MPPT_AISLADA.SCC145120512, M250 = MPPT_AISLADA.SCC125110412;
var reparto = function (s) { return s.strings.map(function (x) { return x.cantidad + '×' + x.paneles; }).join('+') + ' · ' + s.seguidores + ' seg · ' + s.unidades + ' ud'; };
var cantidades = function (ex) { var o = {}; ex.forEach(function (x) { o[x.producto_ref] = (o[x.producto_ref] || 0) + x.cantidad; }); return o; };
var D = function (extra) { var d = { aislada: true, paneles_manual: 24, tipo_cubierta: 'suelo', suministro: 'monofasico', aislada_inversor_ref: 'PMC483200400', aislada_bateria_uds: 3, aislada_grupo_ref: 'AGWF-22M' }; for (var k in extra) d[k] = extra[k]; return d; };

titulo('aislada: se reconoce el alcance');
comprueba('la casilla, y nada más', esAislada({ aislada: true }) && esAislada({ aislada: 'true' }) && !esAislada({ aislada: false }) && !esAislada({ solo_paneles: true }) && !esAislada(null));

titulo('aislada: strings en el MPPT RS 450/200 (4 seguidores, 20 A de cortocircuito por seguidor)');
(function () {
  var s = stringsAislada(24, RS, { flotacion_v: 55 });
  // 40,6 V × (1 + 0,24 % × 35 °C) = 44,01 V en frío; 8 × 55 V de flotación = 440 V → 9 paneles en serie como mucho.
  igual('tensión del panel a −10 °C', s.voc_frio_panel, 44.01);
  igual('máximo de tensión: 8 × la flotación de la batería (55 V), no los 450 V', s.voc_limite, 440);
  igual('en serie, de 4 a 9 paneles', s.serie_min + '-' + s.serie_max, '4-9');
  igual('un string por seguidor: 15,93 A de cortocircuito no caben dos veces en 20 A', s.paralelo_max, 1);
  igual('24 paneles: 3 strings de 8, un regulador', reparto(s), '3×8 · 3 seg · 1 ud');
  igual('con su tensión en frío', s.voc_frio_max, 352.08);
  igual('y dicho en claro', s.texto, '3 strings de 8 en serie, uno por seguidor');
  comprueba('12,24 kWp sobre 11,52 kW de carga: avisa del recorte', s.avisos.length === 1 && /12,24 kWp/.test(s.avisos[0]) && /11,52 kW/.test(s.avisos[0]));
  igual('con la flotación por defecto de Victron (55,2 V), 441,6 V: 10 paneles en serie', stringsAislada(20, RS, {}).serie_max + '|' + reparto(stringsAislada(20, RS, {})), '10|2×10 · 2 seg · 1 ud');
  igual('9 paneles: un string', reparto(stringsAislada(9, RS, { flotacion_v: 55 })), '1×9 · 1 seg · 1 ud');
  igual('10 paneles: dos strings de 5', reparto(stringsAislada(10, RS, { flotacion_v: 55 })), '2×5 · 2 seg · 1 ud');
  igual('23 paneles (no hay reparto igual): 2 de 8 y 1 de 7, cada uno en su seguidor', reparto(stringsAislada(23, RS, { flotacion_v: 55 })), '2×8+1×7 · 3 seg · 1 ud');
  igual('36 paneles: 4 strings de 9, los 4 seguidores', reparto(stringsAislada(36, RS, { flotacion_v: 55 })), '4×9 · 4 seg · 1 ud');
  igual('40 paneles: no caben en 4 seguidores, dos reguladores', reparto(stringsAislada(40, RS, { flotacion_v: 55 })), '5×8 · 5 seg · 2 ud');
  var s3 = stringsAislada(3, RS, { flotacion_v: 55 });
  comprueba('3 paneles no llegan al arranque (120 V): no hay reparto y lo dice', !s3.ok && s3.avisos.length === 1 && /de 4 a 9/.test(s3.avisos[0]));
  comprueba('sin paneles, nada', !stringsAislada(0, RS, {}).ok && stringsAislada(0, RS, {}).avisos.length === 0);
})();

titulo('aislada: strings en el MPPT 250/100 (un seguidor, 70 A de cortocircuito)');
(function () {
  var s = stringsAislada(20, M250, { flotacion_v: 55 });
  igual('250 V como mucho: 5 paneles en serie', s.serie_max, 5);
  igual('70 A ÷ 15,93 A: 4 strings en paralelo', s.paralelo_max, 4);
  igual('20 paneles: 4 strings de 5 en paralelo, un regulador', reparto(s) + ' | ' + s.texto, '4×5 · 1 seg · 1 ud | 4 strings de 5 en serie, en paralelo');
  igual('24 paneles: no caben en uno; dos reguladores', stringsAislada(24, M250, {}).unidades, 2);
  igual('12 paneles: 3 strings de 4, iguales (en paralelo no valen distintos)', reparto(stringsAislada(12, M250, {})), '3×4 · 1 seg · 1 ud');
})();

titulo('aislada: jornadas de los equipos (regla de los presupuestos 831, 929 y 930, confirmada por Enzo el 2-12-2026)');
igual('5 kVA sin grupo: 1', diasEquiposAislada({ va_total: 5000 }), 1);
igual('10 kVA sin grupo: 1', diasEquiposAislada({ va_total: 10000 }), 1);
igual('20 kVA con grupo: 3', diasEquiposAislada({ va_total: 20000, grupo: true }), 3);
igual('30 kVA en trifásico con grupo: 3', diasEquiposAislada({ va_total: 30000, grupo: true }), 3);
igual('a mano mandan, de media en media', diasEquiposAislada({ va_total: 30000, grupo: true, a_mano: '4,5' }), 4.5);

titulo('aislada monofásica: el material del presupuesto 929');
(function () {
  var ex = extrasAislada(D()), c = cantidades(ex);
  igual('lo mismo que la plantilla', JSON.stringify(c), JSON.stringify({
    'SY-PEQUENO-MATERIAL-ELECTRICO-AMPLIACION-PANELES': 24,
    PMC483200400: 1, 'FV-BYD-PREMIUM-LVL-15.4': 3, 'BYD-1003-02': 1, SCC145120512: 1,
    LYN060102010: 1, LYN020102010: 1, BPP900451100: 1, ASS030710150: 1, ASS030064981: 2, ASS030530230: 1,
    CIP138500020: 1, CIP138225020: 1, 'AGWF-22M': 1,
    'SY-AISLADA-PEQUENO-MATERIAL': 1, 'SY-AISLADA-CABLEADO-PROTECCIONES': 1,
    'FV-13-002': 1,   // el proyecto técnico: no iba en la plantilla; entra desde el 22-12-2026 porque el inversor es de 20 kVA
  }));
  comprueba('todo marcado como puesto por el motor y con su sección', ex.every(function (x) { return x._auto === 'aislada' && !!x.seccion; }));
  var mppt = ex.filter(function (x) { return x.producto_ref === 'SCC145120512'; })[0];
  comprueba('el regulador lleva los strings en su detalle', /3 strings de 8 en serie/.test(mppt.detalle_tecnico));
  var p = planAislada(D(), 24);
  igual('resumen', p.resumen.inversor.unidades + '|' + p.resumen.inversor.va_total + '|' + p.resumen.mppt.unidades + '|' + p.resumen.bateria.modulos + '|' + p.resumen.bateria.kwh + '|' + p.resumen.dias_equipos, '1|20000|1|3|46.2|3');
  comprueba('sin errores', !p.incidencias.some(function (i) { return i.nivel === 'error'; }));
  comprueba('avisa de que el MultiPlus 48/20k no está en la tabla de BYD', p.incidencias.some(function (i) { return /no trae ese inversor/.test(i.mensaje); }));
  comprueba('y de que los fusibles salen de la oferta, no de ficha', p.incidencias.some(function (i) { return /akuPalma/.test(i.mensaje) && /MultiPlus 48\/20k/.test(i.mensaje); }));
})();

titulo('aislada trifásica: el material del presupuesto 930');
(function () {
  var d = D({ suministro: 'trifasico', aislada_inversor_ref: 'QUA481030010', aislada_grupo_ref: 'ALF-1002-07' });
  var c = cantidades(extrasAislada(d));
  igual('tres Quattro, 4 RJ45 y tres fusibles de 400 A', c.QUA481030010 + '|' + c.ASS030064981 + '|' + c.CIP138400020 + '|' + c.CIP138225020 + '|' + (c.CIP138500020 || 0) + '|' + c['ALF-1002-07'], '3|4|3|1|0|1');
  igual('cuatro fusibles: un Lynx Distributor', c.LYN060102010, 1);
  var p = planAislada(d, 24);
  igual('30 kVA', p.resumen.inversor.va_total, 30000);
  comprueba('3 módulos LVL: el mínimo de Victron y BYD para 3 × 10 kVA, sin aviso de mínimo', p.resumen.bateria.modulos === 3 && !p.incidencias.some(function (i) { return /el mínimo es/.test(i.mensaje); }));
  comprueba('y dice los 4 de las cargas de arranque', p.incidencias.some(function (i) { return /arranque fuerte/.test(i.mensaje) && / 4 módulos/.test(i.mensaje); }));
  var p2 = planAislada(D({ suministro: 'trifasico', aislada_inversor_ref: 'QUA481030010', aislada_bateria_uds: 1 }), 24);
  comprueba('con 1 módulo pedido sube a 3 y lo avisa', p2.resumen.bateria.modulos === 3 && p2.incidencias.some(function (i) { return /el mínimo es de 3 módulos/.test(i.mensaje); }));
  var p3 = planAislada(D({ aislada_inversor_ref: 'PMP483105000', aislada_bateria_uds: 0, aislada_bateria_kwh: 30, aislada_grupo_ref: '' }), 24);
  igual('por kWh: 30 kWh son 2 módulos de 15,4', p3.resumen.bateria.modulos, 2);
  igual('15,4 kWh pedidos es 1 módulo, no 2', planAislada(D({ aislada_inversor_ref: 'PMP483105000', aislada_bateria_uds: 0, aislada_bateria_kwh: 15.4, aislada_grupo_ref: '' }), 24).resumen.bateria.modulos, 1);
  igual('y 16 kWh, 2', planAislada(D({ aislada_inversor_ref: 'PMP483105000', aislada_bateria_uds: 0, aislada_bateria_kwh: 16, aislada_grupo_ref: '' }), 24).resumen.bateria.modulos, 2);
  igual('10 kVA sin grupo: 1 jornada de equipos', p3.resumen.dias_equipos, 1);
  // El proyecto técnico (Enzo, 22-12-2026): «no me sale en aislada el proyecto si es más de 10 kW el inversor; igual a 10 no es necesario nunca».
  var cuantos = function (datos) { return cantidades(extrasAislada(datos))['FV-13-002'] || 0; };
  igual('proyecto: con 10 kVA justos, no', cuantos(D({ aislada_inversor_ref: 'PMP483105000', aislada_grupo_ref: '' })) + '|' + p3.resumen.proyecto, '0|false');
  comprueba('y el aviso dice desde cuándo entra', presupuestarAislada(D({ aislada_inversor_ref: 'PMP483105000', aislada_grupo_ref: '' }), modA, cfgA).incidencias.some(function (i) { return /^Aislada: sin trámites ni legalización \(el proyecto técnico solo entra si los inversores pasan de 10 kVA\)/.test(i.mensaje); }));
  igual('proyecto: con 5 kVA, no', cuantos(D({ aislada_inversor_ref: 'SY-INVERSOR-VICTRON-MULTIPLUS-I-6B1A', aislada_grupo_ref: '' })), 0);
  igual('proyecto: con 20 kVA, sí, uno, en su sección', (function () { var x = extrasAislada(D()).filter(function (e) { return e.producto_ref === 'FV-13-002'; }); return x.length + '|' + x[0].cantidad + '|' + x[0].seccion + '|' + x[0]._auto; })(), '1|1|Ingeniería y trámites|aislada');
  igual('proyecto: tres de 10 kVA en trifásico (30 kVA), sí', cuantos(d) + '|' + p.resumen.proyecto, '1|true');
  igual('proyecto: tres de 5 kVA en trifásico (15 kVA), sí', cuantos(D({ suministro: 'trifasico', aislada_inversor_ref: 'SY-INVERSOR-VICTRON-MULTIPLUS-I-6B1A', aislada_grupo_ref: '' })), 1);
  igual('proyecto: la regla, más de 10 kVA', [proyectoAislada(10000), proyectoAislada(10001), proyectoAislada(0), proyectoAislada('')].join(), 'false,true,false,false');
  igual('proyecto: sin inversor elegido, no', cuantos(D({ aislada_inversor_ref: '' })), 0);
  igual('y va al final, detrás de la instalación', ordenarAislada([{ seccion: 'Ingeniería y trámites', d: 'proy' }, { seccion: 'Instalación', d: 'mo' }, { seccion: 'Campo fotovoltaico', d: 'pan' }]).map(function (x) { return x.d; }).join(','), 'pan,mo,proy');
  var p4 = planAislada(D({ aislada_inversor_ref: 'FV-VICTRON-MULTIPLUS-II-48-15000' }), 24);
  comprueba('MultiPlus-II 48/15000: su fusible de 600 A no está en el catálogo; no entra y se avisa', !cantidades(p4.extras).CIP138500020 && p4.incidencias.some(function (i) { return /600 A/.test(i.mensaje) && /no está en el catálogo/.test(i.mensaje); }));
  var p5 = planAislada(D({ aislada_inversor_ref: '' }), 24);
  comprueba('sin inversor elegido: error, y no entra ninguno', p5.incidencias.some(function (i) { return i.nivel === 'error' && i.campo === 'aislada_inversor_ref'; }) && !p5.resumen.inversor);
  var p6 = planAislada(D({ aislada_grupo_ref: 'ALF-1002-07' }), 24);
  comprueba('grupo trifásico en una monofásica: avisa', p6.incidencias.some(function (i) { return /es trifásico y la instalación, monofásica/.test(i.mensaje); }));
  var p7 = planAislada(D({ aislada_bateria_ref: 'FV-TESLA-POWERWALL-3' }), 24);
  comprueba('una batería que no está en el catálogo: error', p7.incidencias.some(function (i) { return i.nivel === 'error' && i.campo === 'aislada_bateria_ref' && /no está en el catálogo/.test(i.mensaje); }));
})();

titulo('aislada: baterías del catálogo fuera de la lista de Victron (Enzo, 2-12-2026: «baterías de las marcas que tenemos»)');
(function () {
  var cat = function (ref, nombre, marca, kwh) { return { bateria: { ref: ref, nombre: nombre, marca: marca, kwh: kwh } }; };
  var d = D({ aislada_inversor_ref: 'PMP483105000', aislada_bateria_ref: 'FV-FRONIUS-RESERVA', aislada_bateria_uds: 0, aislada_bateria_kwh: 12, aislada_grupo_ref: '' });
  var p = planAislada(d, 24, cat('FV-FRONIUS-RESERVA', 'Fronius Reserva 3,15', 'fronius', 3.15));
  var c = cantidades(p.extras);
  igual('entra por kWh: 12 kWh son 4 módulos de 3,15', c['FV-FRONIUS-RESERVA'] + '|' + p.resumen.bateria.modulos + '|' + p.resumen.bateria.kwh + '|' + p.resumen.bateria.en_lista_victron, '4|4|12.6|false');
  comprueba('sin la BMU ni el cable de BYD', !c['BYD-1003-02'] && !c.ASS030710150);
  comprueba('sin error, y avisando de que no está en la lista de Victron', !p.incidencias.some(function (i) { return i.nivel === 'error'; }) && p.incidencias.some(function (i) { return /Fronius Reserva 3,15 no está entre las baterías de 48 V que Victron da por compatibles/.test(i.mensaje) && i.campo === 'aislada_bateria_ref'; }));
  comprueba('sin mínimos de Victron y BYD que no son suyos', !p.incidencias.some(function (i) { return /tabla de Victron y BYD|arranque fuerte/.test(i.mensaje); }));
  igual('los strings: sin flotación conocida se toma la de una batería de 48 V (55,2 V × 8)', p.resumen.strings.voc_limite, 441.6);
  igual('las extras del catálogo, las mismas', JSON.stringify(cantidades(extrasAislada(d, cat('FV-FRONIUS-RESERVA', 'Fronius Reserva 3,15', 'fronius', 3.15)))['FV-FRONIUS-RESERVA']), '4');
  var sinKwh = planAislada(D({ aislada_bateria_ref: 'FV-ENPHASE-5P', aislada_bateria_uds: 0, aislada_bateria_kwh: 10 }), 24, cat('FV-ENPHASE-5P', 'Enphase IQ Battery 5P', 'enphase', 0));
  comprueba('sin capacidad en el catálogo: 1 unidad y lo avisa', sinKwh.resumen.bateria.modulos === 1 && sinKwh.incidencias.some(function (i) { return /no tiene la capacidad apuntada/.test(i.mensaje); }));
  var conUds = planAislada(D({ aislada_bateria_ref: 'FV-FRONIUS-RESERVA', aislada_bateria_uds: 5 }), 24, cat('FV-FRONIUS-RESERVA', 'Fronius Reserva 3,15', 'fronius', 3.15));
  igual('las unidades a mano mandan', conUds.resumen.bateria.modulos, 5);
  ['tesla', 'Deye', 'WECO'].forEach(function (m) {
    var t = planAislada(D({ aislada_bateria_ref: 'FV-X' }), 24, cat('FV-X', 'Batería X', m, 13.5));
    comprueba(m + ': no se usa en aislada, error y no entra', t.incidencias.some(function (i) { return i.nivel === 'error' && /no se usan Tesla, Deye ni WECO/.test(i.mensaje); }) && !cantidades(t.extras)['FV-X'] && !t.resumen.bateria);
  });
  var lvl = planAislada(D(), 24, cat('FV-BYD-PREMIUM-LVL-15.4', 'BYD Premium LVL 15.4', 'byd', 15.4));
  comprueba('una de la lista, con el catálogo delante: igual que sin él', JSON.stringify(cantidades(lvl.extras)) === JSON.stringify(cantidades(planAislada(D(), 24).extras)) && lvl.resumen.bateria.en_lista_victron === true);
  comprueba('el catálogo de otra batería no cuenta', planAislada(D(), 24, cat('FV-OTRA', 'Otra', 'tesla', 13.5)).resumen.bateria.modulos === 3);
})();

titulo('aislada: grúa y elevador solo con horas escritas (Enzo, 2-12-2026: «suele ser en suelo, las grúas agregar manualmente»)');
(function () {
  var c0 = cantidades(extrasAislada(D()));
  comprueba('sin horas: sin camión grúa', !c0['FV-10-002']);
  var ex = extrasAislada(D({ aislada_grua_horas: 3.5 })), g = ex.filter(function (x) { return x.producto_ref === 'FV-10-002'; })[0];
  comprueba('con horas: el camión grúa del catálogo, en «Medios auxiliares»', !!g && g.cantidad === 3.5 && g.seccion === 'Medios auxiliares' && g._auto === 'aislada');
  var r = presupuestarAislada(D(), modA, cfgA);
  comprueba('en suelo con lastres no entra el elevador solo', !r.lineas.some(function (l) { return /Elevador/.test(l.descripcion); }) && !r.incidencias.some(function (i) { return /entran .* h de elevador|Cubierta plana: entran/.test(i.mensaje); }));
  comprueba('y se avisa de que no hay grúa ni elevador', r.incidencias.some(function (i) { return /^Sin grúa ni elevador/.test(i.mensaje); }));
  var r2 = presupuestarAislada(D({ horas_elevador: 2 }), modA, cfgA), el = r2.lineas.filter(function (l) { return /Elevador/.test(l.descripcion); })[0];
  comprueba('con 2 h escritas: 2 h de elevador, y sin el aviso', !!el && el.cantidad === 2 && el.descripcion === 'Elevador de carga (2 h)' && el.seccion === 'Medios auxiliares' && !r2.incidencias.some(function (i) { return /^Sin grúa ni elevador/.test(i.mensaje); }));
  comprueba('con grúa tampoco se avisa', !presupuestarAislada(D({ aislada_grua_horas: 4 }), modA, cfgA).incidencias.some(function (i) { return /^Sin grúa ni elevador/.test(i.mensaje); }));
  var red = presupuestarSoloPaneles({ solo_paneles: true, paneles_manual: 24, tipo_cubierta: 'suelo' }, modA, cfgA);
  comprueba('al añadir paneles a una de red, el elevador de la cubierta plana sigue entrando solo', red.lineas.some(function (l) { return /^Elevador de carga \(4 h\)$/.test(l.descripcion); }));
})();

titulo('aislada: el presupuesto (paneles como en la rama de red, y las jornadas de los equipos)');
(function () {
  var r = presupuestarAislada(D(), modA, cfgA);
  var por = function (t) { return r.lineas.filter(function (l) { return l.descripcion.indexOf(t) > -1; })[0]; };
  var ref = presupuestarSoloPaneles({ solo_paneles: true, paneles_manual: 24, tipo_cubierta: 'suelo' }, modA, cfgA);
  var refPor = function (t) { return ref.lineas.filter(function (l) { return l.descripcion.indexOf(t) > -1; })[0]; };
  comprueba('los paneles, al mismo precio y coste que al añadir paneles', por('Módulo fotovoltaico').cantidad === 24 && por('Módulo fotovoltaico').precio_tarifa === refPor('Módulo fotovoltaico').precio_tarifa && por('Módulo fotovoltaico').precio_coste === refPor('Módulo fotovoltaico').precio_coste);
  comprueba('y dicen cómo van conectados', /12,24 kWp\), conectados en 3 strings de 8 en serie/.test(por('Módulo fotovoltaico').detalle_tecnico));
  comprueba('la estructura, la misma', por('Estructura').precio_tarifa === refPor('Estructura').precio_tarifa && por('Estructura').precio_coste === refPor('Estructura').precio_coste);
  comprueba('el montaje de los paneles: 3 jornadas al precio de añadir paneles, con otro texto', por('Montaje de la estructura').cantidad === 3 && por('Montaje de la estructura').precio_tarifa === refPor('Montaje').precio_tarifa && !/existente/.test(por('Montaje de la estructura').detalle_tecnico));
  var mo = por('Instalación de los equipos');
  var jornada = modA.datos.parametros.horas_jornada.valor * (modA.datos.parametros.eur_h_oficial.valor + modA.datos.parametros.eur_h_peon.valor);
  comprueba('los equipos: 3 jornadas a la jornada del modelo, con su coste', mo.cantidad === 3 && mo.unidad === 'jornada' && mo.precio_tarifa === (modA.datos.parametros.venta_jornada ? modA.datos.parametros.venta_jornada.valor : 880) && Math.abs(mo.precio_coste - jornada) < 0.01 && mo.seccion === 'Instalación');
  comprueba('todo lo de los paneles en «Campo fotovoltaico» y marcado como de la aislada', ['Módulo fotovoltaico', 'Estructura', 'Montaje de la estructura'].every(function (t) { return por(t).seccion === 'Campo fotovoltaico' && por(t).origen_inputs.auto === 'aislada'; }));
  comprueba('sin los avisos de «instalación existente»', !r.incidencias.some(function (i) { return /existente|Añadir paneles/.test(i.mensaje); }));
  comprueba('la regla de los días ya no se dice provisional', !r.incidencias.some(function (i) { return /provisional/.test(i.mensaje); }) && r.incidencias.some(function (i) { return /Instalación de los equipos: 3 jornadas/.test(i.mensaje); }));
  comprueba('con el de los strings y el de los trámites', r.incidencias.some(function (i) { return /^Strings: 3 strings de 8/.test(i.mensaje); }) && r.incidencias.some(function (i) { return /^Proyecto técnico: entra porque el inversor es de 20 kVA, más de 10/.test(i.mensaje); }));
  igual('la versión y las variables', r.motor_version.replace(/^[\d.]+/, 'N') + '|' + r.variables.aislada + '|' + r.variables.ais_n_pan + '|' + r.variables.ais_kwp + '|' + r.variables.ais_n_strings + '|' + r.variables.ais_dias_equipos + '|' + (r.variables.solo_paneles === undefined), 'N · aislada · FV v2 prueba|1|24|12.24|3|3|true');
  comprueba('el resumen va en la respuesta', r.aislada && r.aislada.strings.ok && r.aislada.bateria.modulos === 3);
  igual('con las jornadas de equipos a mano', presupuestarAislada(D({ aislada_dias_equipos: 5 }), modA, cfgA).lineas.filter(function (l) { return /Instalación de los equipos/.test(l.descripcion); })[0].cantidad, 5);
  var sin = presupuestarAislada(D({ paneles_manual: 0 }), modA, cfgA);
  comprueba('sin paneles: error y ninguna línea', sin.lineas.length === 0 && sin.incidencias.some(function (i) { return i.nivel === 'error' && i.mensaje === 'Faltan los paneles.'; }));
  igual('el título', tituloAislada(D(), 12.24) + ' | ' + tituloAislada(D({ suministro: 'trifasico' }), 12.24), 'Aislada monofásica 24 paneles (12,24 kWp) | Aislada trifásica 24 paneles (12,24 kWp)');
})();

titulo('aislada: el orden de las líneas');
(function () {
  var l = [{ seccion: 'Instalación', d: 'mo' }, { seccion: 'Equipos', d: 'a mano' }, { seccion: 'Grupo electrógeno', d: 'grupo' }, { seccion: 'Control y protecciones', d: 'lynx' },
    { seccion: 'Almacenamiento', d: 'bat' }, { seccion: 'Inversor y regulador', d: 'inv' }, { seccion: 'Campo fotovoltaico', d: 'pan' }, { seccion: 'Instalación', d: 'cable' }, { seccion: 'Medios auxiliares', d: 'elev' }];
  igual('campo, medios, inversor, batería, control, grupo, lo añadido a mano e instalación', ordenarAislada(l).map(function (x) { return x.d; }).join(','), 'pan,elev,inv,bat,lynx,grupo,a mano,mo,cable');
})();

titulo('aislada: lo que ofrece el formulario es lo que conoce el motor');
igual('inversores', AISLADA_INVERSORES.map(function (x) { return x[0] + ':' + x[2]; }).sort().join(','), Object.keys(INVERSORES_AISLADA).map(function (k) { return k + ':' + INVERSORES_AISLADA[k].va; }).sort().join(','));
igual('reguladores', AISLADA_MPPT.map(function (x) { return x[0]; }).sort().join(','), Object.keys(MPPT_AISLADA).sort().join(','));
igual('baterías, con su capacidad', AISLADA_BATERIAS.map(function (x) { return x[0] + ':' + x[2]; }).sort().join(','), Object.keys(BATERIAS_AISLADA).map(function (k) { return k + ':' + BATERIAS_AISLADA[k].kwh; }).sort().join(','));
igual('grupos', AISLADA_GRUPOS.map(function (x) { return x[0]; }).filter(Boolean).sort().join(','), Object.keys(GRUPOS_AISLADA).sort().join(','));
comprueba('lo que sale por defecto en el formulario es lo que toma el motor por defecto', presuNuevoVacio().ais_mppt === MPPT_AISLADA_DEFECTO && presuNuevoVacio().ais_bateria === BATERIA_AISLADA_DEFECTO);

titulo('la rama de red no cambia: añadir paneles sale como antes');
(function () {
  var r = presupuestarSoloPaneles({ solo_paneles: true, paneles_manual: 4, tipo_cubierta: 'teja_arabe' }, modA, cfgA);
  comprueba('sección, textos, marca y avisos de siempre', r.lineas.every(function (l) { return l.seccion === 'Ampliación de paneles' && l.origen_inputs.auto === 'solo_paneles'; })
    && r.lineas.some(function (l) { return l.descripcion === 'Montaje de los paneles y conexión a la instalación existente'; })
    && /que se añaden a la instalación existente$/.test(r.lineas[0].detalle_tecnico)
    && r.incidencias.some(function (i) { return /^Añadir paneles: sin inversor/.test(i.mensaje); }) && r.incidencias.some(function (i) { return /^Sin trámites/.test(i.mensaje); }) && r.incidencias.some(function (i) { return /^Montaje: /.test(i.mensaje); }));
})();

resultado();
