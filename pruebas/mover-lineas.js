/* Mover las líneas de sitio (Enzo, 2-12-2026): «quiero poder mover de lugar las
 * partidas, o sea subir o bajar de renglón».
 *
 * El presupuesto se enseña por bloques (Equipos, Instalación…), cada uno donde
 * aparece su primera línea: una línea sube y baja dentro de su bloque y el
 * bloque entero se mueve aparte. Al generar, el orden viaja al servidor como
 * lista de claves y vuelve en cada cálculo; en uno guardado, cambia el número
 * de orden de cada línea. */
load(RUTA_TMP + '/cadena.js');

var nombres = function (ls) { return (ls || []).map(function (l) { return l.descripcion; }).join(','); };
var L = function (d, sec, mas) { return Object.assign({ descripcion: d, seccion: sec, producto_ref: d.toUpperCase() }, mas || {}); };
var claveSrv = function (l) { return l.clave; };

titulo('el servidor: el orden elegido');
var nat = [L('a', 'Equipos'), L('b', 'Equipos'), L('c', 'Instalación'), L('d', 'Instalación')].map(function (l) { return Object.assign(l, { clave: l.producto_ref + '|' + l.descripcion }); });
igual('sin lista, como venían', nombres(ordenarLineas(nat, [], claveSrv)), 'a,b,c,d');
igual('sin lista (nada), como venían', nombres(ordenarLineas(nat, null, claveSrv)), 'a,b,c,d');
igual('con la lista, en ese orden', nombres(ordenarLineas(nat, ['B|b', 'A|a', 'D|d', 'C|c'], claveSrv)), 'b,a,d,c');
igual('no cambia la lista que recibe', nombres(nat), 'a,b,c,d');
var conNueva = nat.slice(0, 2).concat([Object.assign(L('x', 'Equipos'), { clave: 'X|x' })], nat.slice(2));
igual('una línea que no está en la lista se queda detrás de la que tenía delante', nombres(ordenarLineas(conNueva, ['B|b', 'A|a', 'D|d', 'C|c'], claveSrv)), 'b,x,a,d,c');
var alPrincipio = [Object.assign(L('x', 'Equipos'), { clave: 'X|x' })].concat(nat);
igual('si no tenía ninguna delante, se queda la primera', nombres(ordenarLineas(alPrincipio, ['B|b', 'A|a', 'D|d', 'C|c'], claveSrv)), 'x,b,a,d,c');
var alFinal = nat.concat([Object.assign(L('x', 'Otros'), { clave: 'X|x' })]);
igual('la añadida al final sigue detrás de la que era la última', nombres(ordenarLineas(alFinal, ['D|d', 'C|c', 'B|b', 'A|a'], claveSrv)), 'd,x,c,b,a');
var dobles = [Object.assign(L('a', 'Equipos'), { clave: 'K', n: 1 }), Object.assign(L('b', 'Equipos'), { clave: 'Z' }), Object.assign(L('a2', 'Equipos'), { clave: 'K', n: 2 })];
igual('dos con la misma clave van juntas y en el orden en que venían', nombres(ordenarLineas(dobles, ['Z', 'K'], claveSrv)), 'b,a,a2');
igual('una clave de la lista que ya no existe no estorba', nombres(ordenarLineas(nat, ['NO|está', 'D|d', 'C|c', 'B|b', 'A|a'], claveSrv)), 'd,c,b,a');

titulo('la clave de una línea: la de antes de retocarla');
igual('la que manda el servidor', claveDeLinea({ clave: 'INV|Inversor', producto_ref: 'INV', descripcion: 'Inversor con otro texto' }), 'INV|Inversor');
igual('sin ella, referencia y descripción', claveDeLinea({ producto_ref: 'INV', descripcion: 'Inversor' }), 'INV|Inversor');
igual('una línea suelta', claveDeLinea({ descripcion: 'Trabajo' }), '|Trabajo');

titulo('mover una línea dentro de su bloque');
var a = L('a', 'Equipos'), b = L('b', 'Equipos'), c = L('c', 'Instalación'), d = L('d', 'Instalación'), e = L('e', 'Equipos'), sin = L('s', null);
var lista = [a, b, c, d];
igual('bajar la primera', nombres(moverLinea(lista, a, 1)), 'b,a,c,d');
igual('subir la segunda', nombres(moverLinea(lista, b, -1)), 'b,a,c,d');
igual('subir la primera de su bloque no se puede', moverLinea(lista, a, -1), null);
igual('bajar la última de su bloque no se puede (no salta a otro)', moverLinea(lista, b, 1), null);
igual('subir la primera del segundo bloque tampoco', moverLinea(lista, c, -1), null);
igual('una que no está', moverLinea(lista, e, 1), null);
igual('no cambia la lista que recibe', nombres(lista), 'a,b,c,d');
// Una del mismo bloque que quedó detrás de otro bloque (lo añadido a mano): se ve junto a las suyas.
var partida = [a, c, e, d];
igual('los bloques, por su primera línea', lineasPorSeccion(partida).map(function (s) { return s.nombre + ':' + nombres(s.lineas); }).join(' '), 'Equipos:a,e Instalación:c,d');
igual('subirla la cambia con la de su bloque, y la lista queda por bloques', nombres(moverLinea(partida, e, -1)), 'e,a,c,d');
igual('sin bloque, va a «Otros»', lineasPorSeccion([sin, L('o', 'Otros')]).map(function (s) { return s.nombre + ':' + s.lineas.length; }).join(), 'Otros:2');

titulo('mover un bloque entero');
igual('bajar el primero', nombres(moverSeccion(lista, 'Equipos', 1)), 'c,d,a,b');
igual('subir el segundo', nombres(moverSeccion(lista, 'Instalación', -1)), 'c,d,a,b');
igual('subir el primero no se puede', moverSeccion(lista, 'Equipos', -1), null);
igual('bajar el último no se puede', moverSeccion(lista, 'Instalación', 1), null);
igual('un bloque que no existe', moverSeccion(lista, 'Nada', 1), null);

titulo('las flechas');
var fl = flechasMoverHTML('presuMover', 'data-n="3"', true, false);
comprueba('la que se puede usar lleva su acción', fl.indexOf('data-a="presuMover" data-n="3" data-dir="-1"') >= 0);
comprueba('la que no, no lleva acción', fl.indexOf('data-dir="1"') < 0);
comprueba('salen las dos', fl.indexOf('▲') >= 0 && fl.indexOf('▼') >= 0);
comprueba('colores por variable (tema oscuro)', !/#[0-9a-f]{3,6}/i.test(fl));

titulo('en la pantalla de generar');
(function () {
  var antes = V.presu;
  var lin = function (ref, desc, sec, mas) { return Object.assign({ producto_ref: ref, descripcion: desc, seccion: sec, cantidad: 1, unidad: 'ud', precio_tarifa: 100, importe: 100, importe_neto: 100, origen: 'regla', clave: ref + '|' + desc }, mas || {}); };
  var lineas = [
    lin('INV', 'Inversor', 'Equipos'),
    lin('PAN', 'Panel', 'Equipos'),
    lin('MO', 'Montaje', 'Instalación'),
    lin('BAT', 'Batería retocada', 'Equipos', { origen: 'manual', clave: 'BAT|Batería', extra_n: 0, origen_inputs: { catalogo: 1, ajustada: ['descripcion'] } }),
  ];
  V.presu = { cat: 'aerotermia', cargando: false, guardando: false, datos: { lineas: lineas, totales: { bruto: 400, dto_linea: 0, subtotal: 400, dto_global: 0, total: 400 }, incidencias: [] },
    dto: 0, extra: [{ producto_ref: 'BAT', descripcion: 'Batería', cantidad: 1, precio_tarifa: 80, precio_catalogo: 80 }], quitadas: [], ajustes: { 'BAT|Batería': { clave: 'BAT|Batería', descripcion: 'Batería retocada' } }, fusion: {}, guardado: { id: 'x' }, buscar: '', resultados: [] };
  var p = V.presu;
  var h = presuPanelHTML();
  comprueba('cada línea de un bloque de varias lleva flechas', (h.match(/data-a="presuMover"/g) || []).length === 4);   // Equipos: 3 líneas → 4 flechas vivas; Instalación: 1 → ninguna
  comprueba('con dos bloques, cada bloque lleva las suyas', (h.match(/data-a="presuMoverSeccion"/g) || []).length === 2);
  comprueba('la retocada se reconoce por su clave de antes', h.indexOf('Editada ✎') >= 0);
  comprueba('«Editar» y «Quitar» apuntan a la clave de antes', h.indexOf('data-a="presuQuitarCalculada" data-clave="BAT|Batería"') >= 0);
  A.presuAjustarAbrir('BAT|Batería');
  comprueba('volver a editarla abre la misma línea', V.sheet && V.sheet.tipo === 'presuAjuste' && V.sheet.yaAjustada === true && V.sheet.original === lineas[3]);
  V.sheet = null;

  A.presuMover('3', '-1');
  igual('subir la añadida: pasa delante del panel', nombres(p.datos.lineas), 'Inversor,Batería retocada,Panel,Montaje');
  igual('el orden queda apuntado por claves', p.orden.join(' / '), 'INV|Inversor / BAT|Batería / PAN|Panel / MO|Montaje');
  igual('hay que volver a guardar', p.guardado, null);
  igual('la añadida sigue siendo la misma aunque haya cambiado de sitio', presuExtraDeLinea(p.extra, p.datos.lineas, 1), 0);
  igual('la del motor no es una añadida', presuExtraDeLinea(p.extra, p.datos.lineas, 2), -1);
  A.presuMover('0', '-1');
  igual('la primera no sube', nombres(p.datos.lineas), 'Inversor,Batería retocada,Panel,Montaje');
  A.presuMoverSeccion('Instalación', '-1');
  igual('subir el bloque', nombres(p.datos.lineas), 'Montaje,Inversor,Batería retocada,Panel');
  igual('y el orden lo sigue', p.orden[0], 'MO|Montaje');
  igual('el orden viaja con el presupuesto guardado', presuEstadoApp(p).orden.join(' / '), 'MO|Montaje / INV|Inversor / BAT|Batería / PAN|Panel');
  p.cargando = true; A.presuMover('1', '1'); p.cargando = false;
  igual('mientras calcula no se mueve nada', nombres(p.datos.lineas), 'Montaje,Inversor,Batería retocada,Panel');

  // El precio de venta vuelve a su añadida aunque las líneas hayan cambiado de sitio.
  var ex = [{ producto_ref: 'A', precio_tarifa: 10, precio_catalogo: 10 }, { producto_ref: 'B', precio_tarifa: 20, precio_catalogo: 20 }];
  presuReflejarVenta(ex, [{ origen: 'manual', producto_ref: 'B', precio_tarifa: 26, extra_n: 1 }, { origen: 'regla', producto_ref: 'M', precio_tarifa: 1 }, { origen: 'manual', producto_ref: 'A', precio_tarifa: 13, extra_n: 0 }]);
  igual('cada añadida recibe su venta, no la de la vecina', ex.map(function (x) { return x.precio_tarifa; }).join(), '13,26');
  ex = [{ producto_ref: 'A', precio_tarifa: 10, precio_catalogo: 10 }, { producto_ref: 'B', precio_tarifa: 20, precio_catalogo: 20 }];
  presuReflejarVenta(ex, [{ origen: 'manual', producto_ref: 'B', precio_tarifa: 26, extra_n: 1 }]);
  igual('si una no vuelve, la otra recibe la suya', ex.map(function (x) { return x.precio_tarifa; }).join(), '10,26');
  igual('una del presupuesto conjunto no es una añadida', presuExtraDeLinea([{ producto_ref: 'A' }], [{ origen: 'manual', producto_ref: 'A', descripcion: 'x', extra_n: 3 }], 0), -1);
  V.presu = antes;
})();

titulo('al modificar un presupuesto guardado');
(function () {
  var antesVer = V.presuVer, antesEd = V.presuEdit;
  var fila = function (id, orden, desc, sec) { return { id: id, orden: orden, descripcion: desc, seccion: sec, cantidad: 1, unidad: 'ud', precio_tarifa: 100, precio_venta: 100, dto_linea_pct: 0 }; };
  var datos = { id: 'p1', categoria: 'aerotermia', dto_global_pct: 0, lineas: [fila('l3', 3, 'Montaje', 'Instalación'), fila('l1', 1, 'Bomba', 'Equipos'), fila('l2', 2, 'Depósito', 'Equipos'), fila('l4', 4, 'Válvula', 'Equipos')] };
  V.presuVer = { datos: datos };
  V.presuEdit = { dto: 0, cambios: {}, quitadas: [], nuevas: [], orden: null, buscar: '', resultados: [], guardando: false };
  var ed = V.presuEdit;
  igual('se enseñan por bloques, como el PDF', nombres(presuEditLineas(datos, ed)), 'Bomba,Depósito,Válvula,Montaje');
  var h = presuLineasEditHTML(datos);
  comprueba('con flechas en las líneas', h.indexOf('data-a="presuEditMover" data-id="l2" data-dir="-1"') >= 0);
  comprueba('la primera de su bloque no sube', h.indexOf('data-a="presuEditMover" data-id="l1" data-dir="-1"') < 0);
  comprueba('el bloque de una sola línea no lleva flechas de línea', h.indexOf('data-id="l3" data-dir') < 0);
  comprueba('y con las del bloque', h.indexOf('data-a="presuEditMoverSeccion" data-sec="Instalación" data-dir="-1"') >= 0);
  A.presuEditMover('l4', '-1');
  igual('subir la válvula', nombres(presuEditLineas(datos, ed)), 'Bomba,Válvula,Depósito,Montaje');
  igual('queda apuntado por id, sin guardar aún', ed.orden.join(), 'l1,l4,l2,l3');
  igual('lo guardado no se ha tocado', datos.lineas.map(function (l) { return l.id + ':' + l.orden; }).join(), 'l3:3,l1:1,l2:2,l4:4');
  A.presuEditMoverSeccion('Instalación', '-1');
  igual('subir el bloque', nombres(presuEditLineas(datos, ed)), 'Montaje,Bomba,Válvula,Depósito');
  A.presuEditMover('l1', '-1');
  igual('la primera de su bloque se queda', nombres(presuEditLineas(datos, ed)), 'Montaje,Bomba,Válvula,Depósito');
  // Al guardar como presupuesto nuevo, el orden pasa a las líneas de la copia.
  var copia = edicionALaCopia({ cambios: {}, quitadas: [], orden: ['l3', 'l1', 'l4', 'l2'] }, { l1: 'n1', l2: 'n2', l3: 'n3', l4: 'n4' });
  igual('el orden, con los ids de la copia', copia.orden.join(), 'n3,n1,n4,n2');
  igual('sin orden elegido, nada', edicionALaCopia({ cambios: {}, quitadas: [], orden: null }, {}).orden, null);
  V.presuVer = antesVer; V.presuEdit = antesEd;
})();

resultado();
