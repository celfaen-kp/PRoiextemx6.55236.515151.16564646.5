/* Al modificar un presupuesto guardado (Enzo, 2-12-2026):
 *  · «quiero poder mover de lugar las partidas»: al guardar, cada línea que queda
 *    recibe su número de orden nuevo;
 *  · «no veo el incremento oculto en modificar un presupuesto existente»: el campo
 *    está también ahí; los precios de las líneas se enseñan y se escriben sin el
 *    incremento, y el servidor lo pone (o lo cambia, o lo quita) al sumar. */
load(RUTA_TMP + '/cadena.js');

var fila = function (id, orden, desc, sec, precio, mas) { return Object.assign({ id: id, orden: orden, descripcion: desc, seccion: sec, cantidad: 1, unidad: 'ud', precio_tarifa: precio, precio_venta: precio, dto_linea_pct: 0, origen: 'manual' }, mas || {}); };
var conInc = function (base, pct) { return { precio_tarifa: precioIncrementado(base, pct), origen_inputs: { catalogo: base, incremento: { pct: pct, base: base } } }; };
V.user = { id: 'u9' }; S.users = [{ id: 'u9', nombre: 'Ramon', rol: 'presupuestos', activo: true }];
V.presuLista = V.presuLista || { filas: [] };

titulo('el incremento oculto al modificar uno guardado');
var datos = { id: 'p1', categoria: 'aerotermia', titulo: 'Aerotermia · Casa', created_at: new Date().toISOString(), dto_global_pct: 0, total_venta: 1485, motor_version: '1.4', incidencias: [],
  lineas: [fila('l1', 1, 'Bomba', 'Equipos', 0, conInc(1000, 10)), fila('l2', 2, 'Depósito', 'Equipos', 0, conInc(250, 10)), fila('l3', 3, 'Montaje', 'Instalación', 0, conInc(100, 10))] };
datos.lineas.forEach(function (l) { l.precio_venta = l.precio_tarifa; });
V.presuVer = { id: 'p1', cargando: false, error: null, datos: datos };
A.presuEditar();
var e = V.presuEdit;
igual('se abre con el incremento que lleva', e.inc, 10);
var h = presuLineasEditHTML(datos);
comprueba('con su campo', h.indexOf('data-f="presuEditInc" value="10"') >= 0 && h.indexOf('Incremento oculto') >= 0);
comprueba('el precio de la línea, sin el incremento', h.indexOf('data-id="l1" data-k="precio_tarifa" value="1000"') >= 0 && h.indexOf('value="1100"') < 0);
comprueba('la suma de abajo sí lo lleva', previaEditHTML(datos).indexOf(eur(1485)) >= 0);
comprueba('y lo dice, por dentro', previaEditHTML(datos).indexOf('+10 % oculto') >= 0);
A.presuEditInc('20');
igual('se cambia', e.inc, 20);
comprueba('y la suma lo sigue', previaEditHTML(datos).indexOf(eur(1620)) >= 0);
A.presuEditInc('-5'); igual('nunca por debajo de cero', e.inc, 0);
A.presuEditInc('999'); igual('ni por encima de 200', e.inc, 200);
A.presuEditInc('12,5'); igual('con coma', e.inc, 12.5);
comprueba('sin incremento, la suma es la de los precios de antes', (A.presuEditInc('0'), previaEditHTML(datos).indexOf(eur(1350)) >= 0));
var deTL = Object.assign({}, datos, { motor_version: 'teamleader' });
comprueba('a una oferta hecha en Teamleader no se le ofrece', presuLineasEditHTML(deTL).indexOf('presuEditInc') < 0);
var sinInc = Object.assign({}, datos, { lineas: [fila('s1', 1, 'Bomba', 'Equipos', 1000)] });
V.presuVer = { id: 'p1', datos: sinInc }; A.presuEditar();
igual('uno sin incremento se abre a cero', V.presuEdit.inc, 0);
comprueba('y con el campo para ponérselo', presuLineasEditHTML(sinInc).indexOf('data-f="presuEditInc" value="0"') >= 0);

titulo('el servidor: el incremento en una línea ya guardada');
var g = function (precio, oi) { return { precio_tarifa: precio, origen_inputs: oi === undefined ? null : oi }; };
igual('sin incremento antes ni ahora, no se toca', incrementoEnGuardada(g(100), 0), null);
igual('ponérselo a una que no llevaba', JSON.stringify(incrementoEnGuardada(g(100), 10)), '{"precio_tarifa":110,"origen_inputs":{"incremento":{"pct":10,"base":100}}}');
igual('conserva lo demás que tenía apuntado', JSON.stringify(incrementoEnGuardada(g(100, { catalogo: 80 }), 10).origen_inputs), '{"catalogo":80,"incremento":{"pct":10,"base":100}}');
igual('con el mismo que ya lleva, no se toca', incrementoEnGuardada(g(110, { incremento: { pct: 10, base: 100 } }), 10), null);
igual('cambiarlo: parte del precio de antes, no del ya subido', JSON.stringify(incrementoEnGuardada(g(110, { incremento: { pct: 10, base: 100 } }), 20)), '{"precio_tarifa":120,"origen_inputs":{"incremento":{"pct":20,"base":100}}}');
igual('quitarlo: vuelve a su precio y no deja apunte', JSON.stringify(incrementoEnGuardada(g(110, { incremento: { pct: 10, base: 100 } }), 0)), '{"precio_tarifa":100,"origen_inputs":null}');
igual('quitarlo conservando lo demás', JSON.stringify(incrementoEnGuardada(g(110, { catalogo: 80, incremento: { pct: 10, base: 100 } }), 0)), '{"precio_tarifa":100,"origen_inputs":{"catalogo":80}}');
igual('una línea con el precio recién escrito (sin apunte) lo recibe sobre lo escrito', incrementoEnGuardada(g(300, { catalogo: 250 }), 15).precio_tarifa, 345);
igual('al céntimo', incrementoEnGuardada(g(3.33), 12.5).precio_tarifa, precioIncrementado(3.33, 12.5));
igual('si el precio guardado no cuadra con su apunte, se corrige', incrementoEnGuardada(g(999, { incremento: { pct: 10, base: 100 } }), 10).precio_tarifa, 110);
igual('un número que no vale es «sin incremento»', incrementoEnGuardada(g(100), 'abc'), null);
// Ida y vuelta: poner y quitar deja la línea como estaba.
var puesta = incrementoEnGuardada(g(1234.56, { catalogo: 1 }), 7.5);
igual('poner y quitar deja el precio de antes', incrementoEnGuardada(puesta, 0).precio_tarifa, 1234.56);

titulo('guardar: precio escrito, incremento y orden');
V.presuVer = { id: 'p1', cargando: false, error: null, datos: datos };
A.presuEditar(); e = V.presuEdit;
var hechos = { cambios: [], borradas: [], recalculo: null };
visitasDB = {
  guardarLineaPresupuesto: function (id, c) { hechos.cambios.push([id, c]); return Promise.resolve({}); },
  borrarLineaPresupuesto: function (id) { hechos.borradas.push(id); return Promise.resolve({}); },
  apuntarCorreccion: function () { return Promise.resolve({}); },
  recalcularPresupuesto: function (id, dto, nuevas, inc) { hechos.recalculo = [id, dto, inc]; return Promise.resolve({ ok: true }); },
  listarPresupuestos: function () { return Promise.resolve([]); },
  verPresupuesto: function () { return Promise.resolve(V.presuVer.datos); },
};
A.presuLineaCampo('l2', 'precio_tarifa', '300');     // precio nuevo, escrito sin el incremento
A.presuEditInc('15');
A.presuEditMover('l2', '-1');                         // el depósito, delante de la bomba
A.presuEditMoverSeccion('Instalación', '-1');         // y la instalación, arriba
A.presuGuardarCambios().then(function () {
  var de = function (id) { return hechos.cambios.filter(function (x) { return x[0] === id; }).map(function (x) { return x[1]; }); };
  var precio = de('l2').filter(function (c) { return c.precio_tarifa != null; })[0];
  comprueba('el precio escrito se guarda tal cual (sin incremento)', !!precio && precio.precio_tarifa === 300);
  comprueba('y la línea deja su apunte del incremento, para que el servidor lo ponga de nuevo', !!precio && !!precio.origen_inputs && !('incremento' in precio.origen_inputs) && precio.origen_inputs.catalogo === 250);
  comprueba('una línea sin tocar no se guarda con otro precio', de('l1').every(function (c) { return c.precio_tarifa == null; }));
  var orden = {}; hechos.cambios.forEach(function (x) { if (x[1].orden != null) orden[x[0]] = x[1].orden; });
  // Queda: instalación (1), depósito (2), bomba (3). El depósito ya era el 2: esa no se toca.
  igual('el orden nuevo, solo en las que cambian de puesto', ['l3', 'l2', 'l1'].map(function (id) { return id + ':' + orden[id]; }).join(), 'l3:1,l2:undefined,l1:3');
  comprueba('el orden no se apunta junto a otros cambios', hechos.cambios.filter(function (x) { return x[1].orden != null; }).every(function (x) { return Object.keys(x[1]).length === 1; }));
  igual('y se pide al servidor que sume con el incremento nuevo', JSON.stringify(hechos.recalculo), '["p1",0,15]');
  comprueba('al acabar se sale del modo edición', !V.presuEdit);

  // Sin mover nada, no se toca el orden; y a una oferta de Teamleader no se le manda incremento.
  hechos = { cambios: [], borradas: [], recalculo: null };
  V.presuVer = { id: 'p1', cargando: false, error: null, datos: Object.assign({}, datos, { motor_version: 'teamleader' }) };
  A.presuEditar();
  return A.presuGuardarCambios();
}).then(function () {
  igual('sin mover nada, ninguna línea cambia de orden', hechos.cambios.length, 0);
  igual('a una oferta de Teamleader no se le manda incremento', hechos.recalculo[2], undefined);
  resultado();
}).catch(function (err) { print('ERROR: ' + err + '\n' + (err.stack || '')); });
