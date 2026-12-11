/* Los precios del catálogo, al día en un presupuesto guardado (Enzo, 11-12-2026):
 * «actualicé los precios con un margen de 40, ¿puedes repetir el presu con esos
 * márgenes? ¿o puedes darme una opción de refresh de precios según catálogo… por
 * si se cambiaron los precios y quiero actualizar ese presu?».
 *  · el servidor (lineaAlDia, motor.js): qué línea cambia, cuál está al día, cuál
 *    tiene el precio puesto a mano y cuál no sale del catálogo;
 *  · la app: la tarjeta de «Modificar», lo que enseña antes de tocar nada y lo
 *    que pide al aplicar. */
load(RUTA_TMP + '/formulas.js');
load(RUTA_TMP + '/motor.js');
load(RUTA_TMP + '/cadena.js');

// Marcas y precios inventados: el repo es público.
var LOOKUP = [{ clave: 'recargo_sobre_coste', entrada: 'defecto', valor: 1.3 }, { clave: 'costes_complementarios_pct', entrada: 'defecto', valor: 0 }];
var prod = function (mas) { return Object.assign({ referencia: 'EM-90', nombre: 'Emisor L090', familia: 'equipo', unidad: 'ud', precio_tarifa: 2000, descuento_proveedor: 20, recargo: 1.25, aplica_cdc: false, activo: true, atributos: {} }, mas || {}); };
// Una línea tal como la guarda el servidor al añadirla del catálogo.
var guardada = function (p, mas) { var m = lineaManual({ producto_ref: p.referencia, descripcion: p.nombre, cantidad: 2, precio_tarifa: p.precio_tarifa, precio_catalogo: p.precio_tarifa }, p, LOOKUP); return Object.assign({ id: 'l1' }, m, mas || {}); };

titulo('el servidor: una línea del catálogo vuelve a mirar su producto');
var l = guardada(prod());
igual('nace con la venta y el coste del catálogo', l.precio_tarifa + '|' + l.precio_coste + '|' + l.origen_inputs.recargo, '2000|1600|1.25');
igual('con el catálogo como estaba, ya está al día', lineaAlDia(l, prod(), LOOKUP).estado, 'al_dia');
var r = lineaAlDia(l, prod({ recargo: 1.666667 }), LOOKUP);
igual('sube el margen al 40 %: cambia', r.estado, 'cambia');
igual('de la venta de antes a la de hoy, con el mismo coste', r.antes + ' → ' + r.despues + ' · ' + r.coste_antes + ' → ' + r.coste, '2000 → 2666.67 · 1600 → 1600');
igual('y apunta de dónde sale ahora', JSON.stringify(r.origen_inputs), '{"catalogo":2000,"recargo":1.6667,"precio_escrito":null}');
var puesta = Object.assign({}, l, { precio_tarifa: r.despues, precio_coste: r.coste, origen_inputs: r.origen_inputs });
igual('una vez puesta, vuelve a estar al día', lineaAlDia(puesta, prod({ recargo: 1.666667 }), LOOKUP).estado, 'al_dia');
igual('y si el margen cambia otra vez, se deja cambiar otra vez', lineaAlDia(puesta, prod({ recargo: 1.25 }), LOOKUP).estado, 'cambia');
r = lineaAlDia(l, prod({ precio_tarifa: 2077 }), LOOKUP);
igual('sube la tarifa: cambian la venta y el coste', r.estado + ' ' + r.despues + ' ' + r.coste + ' ' + r.origen_inputs.catalogo, 'cambia 2077 1661.6 2077');
r = lineaAlDia(l, prod({ descuento_proveedor: 30, recargo: 1.428571 }), LOOKUP);
igual('mismo precio y otro coste: también cambia (lo que se gana)', r.estado + ' ' + r.antes + ' ' + r.despues + ' ' + r.coste, 'cambia 2000 2000 1400');
var sinRecargo = prod({ recargo: null });
igual('sin recargo propio manda el de la categoría', lineaAlDia(l, sinRecargo, LOOKUP).despues, 2080);
var centimos = guardada(prod({ referencia: 'R-16', precio_tarifa: 0.28, descuento_proveedor: 0, recargo: 1.3 }));
igual('en precios de céntimos tampoco se confunde', lineaAlDia(centimos, prod({ referencia: 'R-16', precio_tarifa: 0.28, descuento_proveedor: 0, recargo: 1.3 }), LOOKUP).estado, 'al_dia');

titulo('el servidor: lo que no se pisa');
var escrita = lineaManual({ producto_ref: 'EM-90', descripcion: 'Emisor', cantidad: 1, precio_tarifa: 1900, precio_catalogo: 2000 }, prod(), LOOKUP);
r = lineaAlDia(escrita, prod({ recargo: 1.666667 }), LOOKUP);
igual('el precio se escribió al añadirla: a mano', r.estado + ' ' + r.antes + ' ' + r.despues, 'a_mano 1900 2666.67');
r = lineaAlDia(Object.assign({}, l, { precio_tarifa: 2100 }), prod({ recargo: 1.666667 }), LOOKUP);
igual('el precio se cambió después, en «Modificar»: a mano', r.estado, 'a_mano');
igual('el coste se cambió después: a mano', lineaAlDia(Object.assign({}, l, { precio_coste: 1500 }), prod({ recargo: 1.666667 }), LOOKUP).estado, 'a_mano');
igual('el coste se corrigió al añadirla: a mano', lineaAlDia(Object.assign({}, l, { origen_inputs: Object.assign({}, l.origen_inputs, { coste_escrito: 1600 }) }), prod({ recargo: 1.666667 }), LOOKUP).estado, 'a_mano');
igual('a mano, pero igual que el catálogo de hoy: al día', lineaAlDia(Object.assign({}, l, { precio_tarifa: 2666.67, origen_inputs: Object.assign({}, l.origen_inputs, { precio_escrito: 2666.67 }) }), prod({ recargo: 1.666667 }), LOOKUP).estado, 'al_dia');
igual('la que propuso el motor no es de aquí', lineaAlDia(Object.assign({}, l, { origen: 'regla', origen_regla_id: 'r1' }), prod(), LOOKUP).estado, 'ajena');
igual('ni la que puso sola la batería o la aislada', lineaAlDia(Object.assign({}, l, { origen_inputs: { auto: 'bateria', ref: 'EM-90' } }), prod(), LOOKUP).estado, 'ajena');
igual('ni una línea libre', lineaAlDia({ id: 'x', origen: 'manual', producto_ref: null, descripcion: 'Andamio', cantidad: 1, precio_tarifa: 300, origen_inputs: null }, null, LOOKUP).estado, 'ajena');
igual('ni una de las de antes, sin apunte del catálogo', lineaAlDia(Object.assign({}, l, { origen_inputs: null }), prod(), LOOKUP).estado, 'ajena');
igual('el producto ya no está: se dice', lineaAlDia(l, null, LOOKUP).estado, 'sin_producto');
igual('o está inactivo', lineaAlDia(l, prod({ activo: false }), LOOKUP).estado, 'sin_producto');

titulo('el servidor: con incremento oculto');
var conInc = Object.assign({}, l, { precio_tarifa: precioIncrementado(2000, 10), origen_inputs: Object.assign({}, l.origen_inputs, { incremento: { pct: 10, base: 2000 } }) });
igual('con el catálogo como estaba, al día', lineaAlDia(conInc, prod(), LOOKUP).estado, 'al_dia');
r = lineaAlDia(conInc, prod({ recargo: 1.666667 }), LOOKUP);
igual('se compara y se devuelve sin el incremento', r.estado + ' ' + r.antes + ' ' + r.despues + ' ' + r.incremento_pct, 'cambia 2000 2666.67 10');
comprueba('y el apunte que queda no lo lleva: lo repone quien guarda', !('incremento' in r.origen_inputs));

titulo('la app: la tarjeta al modificar');
var fila = function (id, desc, precio, mas) { return Object.assign({ id: id, orden: 1, descripcion: desc, seccion: 'Equipos', cantidad: 2, unidad: 'ud', precio_tarifa: precio, precio_venta: precio * 2, precio_coste: precio * 0.8, dto_linea_pct: 0, origen: 'manual', producto_ref: 'EM-' + id, origen_inputs: { catalogo: precio, recargo: 1.25, precio_escrito: null } }, mas || {}); };
V.user = { id: 'u9' }; S.users = [{ id: 'u9', nombre: 'Ramon', rol: 'presupuestos', activo: true }, { id: 'u3', nombre: 'Colabora', rol: 'colaborador', activo: true }];
V.presuLista = { filas: [], cargado: true }; V.view = 'presupuestoVer';
var datos = { id: 'p1', categoria: 'aerotermia', titulo: 'Aerotermia · Obra', created_at: new Date().toISOString(), dto_global_pct: 0, total_venta: 5000, total_coste: 4000, motor_version: 'libre', incidencias: [], cliente_id: 'c1', cliente: { id: 'c1', nombre: 'Familia Gil' },
  lineas: [fila('l1', 'Emisor L090', 2000), fila('l2', 'Cabezal', 500, { origen_inputs: { catalogo: 500, recargo: 1.25, precio_escrito: 450 }, precio_tarifa: 450 }), fila('l3', 'Mano de obra', 0, { origen: 'regla', producto_ref: null, origen_inputs: null })] };
V.presuVer = { id: 'p1', cargando: false, error: null, datos: datos };
A.presuEditar();
var h = presuAlDiaHTML(datos, true);
comprueba('sale con su botón', h.indexOf('data-a="presuAlDiaMirar"') > 0 && h.indexOf('Actualizar precios del catálogo') > 0);
comprueba('y dice que primero enseña y no toca nada', h.indexOf('no toca nada hasta que lo aceptes') > 0);
comprueba('está en la pantalla de modificar', vPresupuestoVer().indexOf('data-a="presuAlDiaMirar"') > 0);
comprueba('en uno sin líneas del catálogo no sale', presuAlDiaHTML(Object.assign({}, datos, { lineas: [datos.lineas[2]] }), true) === '');
comprueba('ni en una oferta hecha en Teamleader', presuAlDiaHTML(Object.assign({}, datos, { motor_version: 'teamleader' }), true) === '');
comprueba('sin nada a medias, no hay cambios pendientes', presuEditPendiente(datos, V.presuEdit) === false);
A.presuLineaCampo('l1', 'cantidad', '2');
comprueba('escribir lo mismo que había no cuenta', presuEditPendiente(datos, V.presuEdit) === false);
A.presuLineaCampo('l1', 'cantidad', '3');
comprueba('con una cantidad cambiada, sí', presuEditPendiente(datos, V.presuEdit) === true);

var pedidos = [], avisos = [], notas = [], tl = [];
var RESP = function (o) {
  var forzada = (o.forzar || []).indexOf('l2') >= 0;
  return { ok: true, presupuesto_id: 'p1', aplicado: o.aplicar === true, ajenas: 1, cambian: forzada ? 2 : 1, dto_global_pct: 0,
    lineas: [{ id: 'l1', descripcion: 'Emisor L090', producto_ref: 'EM-l1', cantidad: 2, unidad: 'ud', estado: 'cambia', cambia: true, antes: 2000, despues: 2666.67, solo_coste: false, coste_antes: 1600, coste: 1600 },
      { id: 'l2', descripcion: 'Cabezal', producto_ref: 'EM-l2', cantidad: 2, unidad: 'ud', estado: 'a_mano', cambia: forzada, antes: 450, despues: 666.67, solo_coste: false, coste_antes: 400, coste: 400 }],
    totales: { antes: 4900, despues: forzada ? 6666.68 : 6233.34 }, coste: { antes: 4000, despues: 4000 } };
};
visitasDB = {
  preciosAlDia: function (id, o) { pedidos.push({ id: id, o: o }); return Promise.resolve(RESP(o || {})); },
  verPresupuesto: function () { return Promise.resolve(datos); },
  actualizarPresupuestoEnTeamleader: function (id) { tl.push(id); return Promise.resolve({ ok: true }); },
  listarPresupuestos: function () { return Promise.resolve([]); },
};
A.cargarPresupuestos = function () {};
anotar = function (c, tipo, texto) { notas.push([c, tipo, texto]); };
avisar = function (m) { avisos.push(m); };

A.presuAlDiaMirar().then(function () {
  comprueba('con cambios a medias no pregunta al servidor, y lo dice', pedidos.length === 0 && avisos.length === 1 && avisos[0].indexOf('Guarda antes') === 0);
  A.presuEditar();                                   // se descartan
  return A.presuAlDiaMirar();
}).then(function () {
  igual('pregunta sin aplicar', JSON.stringify(pedidos[0]), '{"id":"p1","o":{"forzar":[]}}');
  V.user = { id: 'u9' };                            // el arranque de la app, que no encuentra sesión, lo deja en blanco
  var t = presuAlDiaHTML(datos, true);
  comprueba('enseña la línea que cambia, antes y después', t.indexOf('Cambia 1 línea') > 0 && t.indexOf(eur(2000) + ' → <b>' + eur(2666.67)) > 0);
  comprueba('la de precio a mano se queda, con lo que daría el catálogo', t.indexOf('Con el precio puesto a mano') > 0 && t.indexOf('el catálogo da ' + eur(666.67)) > 0 && t.indexOf('data-a="presuAlDiaForzar" data-id="l2"') > 0);
  comprueba('dice que las del motor no se tocan', t.indexOf('1 línea no sale del catálogo') > 0);
  comprueba('el total, antes y después', t.indexOf(eur(4900) + ' → <b>' + eur(6233.34)) > 0);
  comprueba('y por dentro, el coste y el margen', t.indexOf('Interno · coste') > 0 && t.indexOf('18,4 % → 35,8 %') > 0);
  comprueba('con sus dos botones', t.indexOf('data-a="presuAlDiaAplicar"') > 0 && t.indexOf('Dejarlo como está') > 0);
  comprueba('sin oferta en Teamleader ni envío, no avisa de ellos', t.indexOf('Teamleader') < 0 && t.indexOf('ya se le envió') < 0);
  var env = Object.assign({}, datos, { tl_quotation_id: 'q1', enviado_correo_at: '2026-12-01' });
  comprueba('si ya se envió o está en Teamleader, lo avisa', presuAlDiaHTML(env, true).indexOf('ya se le envió al cliente') > 0 && presuAlDiaHTML(env, true).indexOf('La oferta de Teamleader se actualiza también') > 0);
  V.user = { id: 'u3' };
  comprueba('a un colaborador no se le enseña el coste', presuAlDiaHTML(datos, true).indexOf('Interno') < 0);
  V.user = { id: 'u9' };
  return A.presuAlDiaForzar('l2');
}).then(function () {
  igual('marcar una de precio a mano vuelve a preguntar, con ella', JSON.stringify(pedidos[1].o), '{"forzar":["l2"]}');
  var t = presuAlDiaHTML(datos, true);
  comprueba('ahora cambian las dos', t.indexOf('Cambian 2 líneas') > 0 && t.indexOf('tenía el precio puesto a mano') > 0 && t.indexOf('Dejar a «Cabezal» el precio que tenía') > 0);
  return A.presuAlDiaForzar('l2');
}).then(function () {
  igual('y desmarcarla la devuelve a su sitio', JSON.stringify(pedidos[2].o), '{"forzar":[]}');
  return A.presuAlDiaAplicar();
}).then(function () {
  igual('aplicar lo pide con «aplicar»', JSON.stringify(pedidos[3].o), '{"aplicar":true,"forzar":[]}');
  comprueba('al acabar se sale de modificar y la tarjeta se cierra', !V.presuEdit && !V.presuAlDia);
  comprueba('queda apuntado en la ficha del cliente, con los dos totales', notas.length === 1 && notas[0][0] === 'c1' && notas[0][2].indexOf(eur(4900) + ' → ' + eur(6233.34)) > 0);
  igual('sin oferta en Teamleader, allí no se toca nada', tl.length, 0);

  // Con oferta en Teamleader, se actualiza allí; y «Dejarlo como está» no pide nada.
  datos = Object.assign({}, datos, { tl_quotation_id: 'q1', tl_numero: '901' });
  V.presuVer = { id: 'p1', cargando: false, error: null, datos: datos };
  A.presuEditar();
  return A.presuAlDiaMirar();
}).then(function () {
  var n = pedidos.length;
  A.presuAlDiaCerrar();
  comprueba('«Dejarlo como está» cierra sin pedir nada', !V.presuAlDia && pedidos.length === n && !!V.presuEdit);
  return A.presuAlDiaMirar();
}).then(function () {
  return A.presuAlDiaAplicar();
}).then(function () {
  igual('con oferta en Teamleader, se actualiza allí', tl.join(), 'p1');
  comprueba('y la nota lleva el número', notas[notas.length - 1][2].indexOf('nº 901') > 0);
  resultado();
}).catch(function (err) { print('ERROR: ' + err + '\n' + (err.stack || '')); print('Exception: ' + err); });
