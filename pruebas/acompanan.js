/* Lo que acompaña a un equipo (Enzo, 17-12-2026; presupuestar · acompanan.js):
 * la mano de obra de la batería (una; dos con más de 6 baterías) y las dos
 * rejillas por cada aire de conductos, entre el equipo por el motor o a mano.
 * Marcas, nombres y precios de aquí son inventados. */
load(RUTA_TMP + '/formulas.js');
load(RUTA_TMP + '/motor.js');
load(RUTA_TMP + '/cadena.js');
load(RUTA_TMP + '/fv.js'); load(RUTA_TMP + '/hibrido.js');
load(RUTA_TMP + '/acompanan.js');

var MO = ACOMPANAN.bateria_mo, REJ = ACOMPANAN.rejilla;
var PRODS = {
  'BAT-A': { referencia: 'BAT-A', nombre: 'Acme Torre 5', familia: 'bateria' },
  'BAT-BASE': { referencia: 'BAT-BASE', nombre: 'Acme Torre base y control', familia: 'accesorio' },
  'SY-BAT-MARCADA': { referencia: 'SY-BAT-MARCADA', nombre: 'ACME Reserva - Módulo 3 kWh', familia: 'equipo', atributos: { propio: true, es_bateria: true } },
  'SY-BAT-NOMBRE': { referencia: 'SY-BAT-NOMBRE', nombre: 'Batería de litio Acme 5 kWh', familia: 'equipo', atributos: { propio: true } },
  'SY-RADIADOR': { referencia: 'SY-RADIADOR', nombre: 'Batería de radiador de aluminio de 12 elementos', familia: 'equipo' },
  'SY-CABLE': { referencia: 'SY-CABLE', nombre: 'Cableado de potencia AC y batería', familia: 'equipo' },
  'SY-INST-VIEJA': { referencia: 'SY-INST-VIEJA', nombre: 'INSTALACIÓN BATERIA Y PEQUEÑO MATERIAL', familia: 'equipo' },
  'COND-25': { referencia: 'COND-25', nombre: 'ZTJ-09', familia: 'aire_interior_conductos' },
  'COND-PACK': { referencia: 'COND-PACK', nombre: 'Conducto climaFrío 050 + termo 150', familia: 'termo' },
  'MURAL-25': { referencia: 'MURAL-25', nombre: 'EZ-09 mural', familia: 'aire_interior' },
  'EXT-M': { referencia: 'EXT-M', nombre: 'M2O-14', familia: 'aire_exterior_multi' },
  'VALV': { referencia: 'VALV', nombre: 'Válvula 3 vías para conductos', familia: 'accesorio' },
};
PRODS[MO] = { referencia: MO, nombre: 'MANO DE OBRA Y MATERIAL BATERIAS', familia: 'mano_obra' };
PRODS[REJ] = { referencia: REJ, nombre: 'Rejilla de impulsión o retorno para conductos', familia: 'material' };
var L = function (ref, cantidad, extra) { var l = { producto_ref: ref, descripcion: ref && PRODS[ref] ? PRODS[ref].nombre : '', cantidad: cantidad, seccion: 'Equipos' }; for (var k in (extra || {})) l[k] = extra[k]; return l; };
var auto = function (por) { return { origen_inputs: { auto: 'acompana', por: por } }; };
var pon = function (r) { return r.poner.map(function (x) { return x.cantidad + '×' + x.producto_ref + '@' + x.despues_de + ':' + x.seccion; }).join(' | '); };

titulo('qué es una batería y qué no');
comprueba('la familia «bateria» del catálogo', esBateriaProducto(PRODS['BAT-A']));
comprueba('la marcada a mano en el catálogo propio (es_bateria)', esBateriaProducto(PRODS['SY-BAT-MARCADA']));
comprueba('la creada a mano que se llama «Batería…»', esBateriaProducto(PRODS['SY-BAT-NOMBRE']) && esBateriaProducto({ nombre: 'BATERIA' }) && esBateriaProducto({ nombre: 'Sistema de baterías Acme 16' }));
comprueba('la batería de radiador no', !esBateriaProducto(PRODS['SY-RADIADOR']));
comprueba('ni la base, ni el cableado, ni la instalación', !esBateriaProducto(PRODS['BAT-BASE']) && !esBateriaProducto(PRODS['SY-CABLE']) && !esBateriaProducto(PRODS['SY-INST-VIEJA']) && !esBateriaProducto(PRODS[MO]));
comprueba('la instalación de antes y la mano de obra cuentan como mano de obra de batería', esManoObraBateria('SY-INST-VIEJA', 'INSTALACIÓN BATERIA Y PEQUEÑO MATERIAL') && esManoObraBateria(MO, '') && esManoObraBateria('', 'Protección e instalación de Baterias'));
comprueba('una instalación fotovoltaica o el montaje de paneles, no', !esManoObraBateria('', 'Instalación fotovoltaica llave en mano (10 paneles, 5,10 kWp, monofásico)') && !esManoObraBateria('', 'Montaje de los paneles y conexión a la instalación existente'));
igual('una mano de obra hasta 6 baterías, dos desde 7', [1, 2, 6, 7, 12].map(manosObraBateria).join(','), '1,1,1,2,2');

titulo('batería: entra su mano de obra, una vez');
var r1 = acompanantes([L(null, 1, { descripcion: 'Instalación fotovoltaica llave en mano' }), L('BAT-A', 4, { seccion: '04 · Almacenamiento' }), L('BAT-BASE', 1, { seccion: '04 · Almacenamiento' })], PRODS);
igual('4 módulos y su base: una mano de obra, detrás de la batería y en su sección', pon(r1), '1×' + MO + '@1:04 · Almacenamiento');
igual('cuenta 4 baterías (la base no es batería)', r1.baterias, 4);
comprueba('y lo avisa', /una vez aunque sean varias/.test(r1.poner[0].aviso));
igual('7 módulos: dos', pon(acompanantes([L('BAT-A', 7)], PRODS)), '2×' + MO + '@0:Equipos');
igual('dos líneas de batería que suman 7 (4 + 3): dos, detrás de la última', pon(acompanantes([L('BAT-A', 4), L('SY-BAT-MARCADA', 3)], PRODS)), '2×' + MO + '@1:Equipos');
igual('una batería escrita a mano, sin producto', pon(acompanantes([L(null, 1, { descripcion: 'Batería Acme de segunda mano' })], PRODS)), '1×' + MO + '@0:Equipos');
igual('sin batería, nada', pon(acompanantes([L('SY-RADIADOR', 2), L('SY-CABLE', 1), L('MURAL-25', 1)], PRODS)), '');
igual('la aislada no mira la batería', pon(acompanantes([L('BAT-A', 2)], PRODS, { bateria: false })), '');

titulo('batería: si ya hay mano de obra, no se dobla');
var rYa = acompanantes([L('BAT-A', 2), L('SY-INST-VIEJA', 1)], PRODS);
comprueba('con la instalación puesta a mano no entra otra ni se toca', rYa.poner.length === 0 && rYa.ajustar.length === 0);
var rMia = acompanantes([L('BAT-A', 8), L(MO, 1)], PRODS);
comprueba('la mano de obra puesta a mano tampoco se toca, aunque sean 8', rMia.poner.length === 0 && rMia.ajustar.length === 0);
var rAuto = acompanantes([L('BAT-A', 8), L(MO, 1, { origen_inputs: { auto: 'solo_bateria' } })], PRODS);
igual('la que puso el motor sí sigue a las baterías: 8 → 2', JSON.stringify(rAuto.ajustar), '[{"indice":1,"cantidad":2}]');
comprueba('y avisa de por qué son dos', rAuto.avisos.length === 1 && /Más de 6 baterías \(8\)/.test(rAuto.avisos[0]));
var rBaja = acompanantes([L('BAT-A', 3), L(MO, 2, auto('bateria'))], PRODS);
igual('y vuelve a una si se quitan baterías', JSON.stringify(rBaja.ajustar), '[{"indice":1,"cantidad":1}]');
comprueba('si ya está bien, no hay nada que hacer', acompanantes([L('BAT-A', 3), L(MO, 1, auto('bateria'))], PRODS).ajustar.length === 0);

titulo('aire de conductos: dos rejillas por máquina');
comprueba('la familia de conductos y el pack que se llama «Conducto…»', esConductosProducto(PRODS['COND-25']) && esConductosProducto(PRODS['COND-PACK']));
comprueba('ni el mural, ni la exterior, ni una válvula «para conductos», ni «Conductos y rejillas»', !esConductosProducto(PRODS['MURAL-25']) && !esConductosProducto(PRODS['EXT-M']) && !esConductosProducto(PRODS['VALV']) && !esConductosProducto({ nombre: 'CONDUCTOS Y REJILLAS' }));
var c1 = acompanantes([L('COND-25', 1), L('EXT-M', 1), L(null, 1, { descripcion: 'Instalación por unidad de aire', seccion: 'Instalación' })], PRODS);
igual('una máquina: 2 rejillas, detrás de ella', pon(c1), '2×' + REJ + '@0:Equipos');
igual('tres máquinas en dos líneas (2 + 1): 6, detrás de la última', pon(acompanantes([L('COND-25', 2), L('EXT-M', 1), L('COND-PACK', 1)], PRODS)), '6×' + REJ + '@2:Equipos');
comprueba('y lo avisa con la cuenta', /entran 2 rejillas \(2 por cada máquina/.test(c1.poner[0].aviso));
igual('un mural no lleva rejillas', pon(acompanantes([L('MURAL-25', 3), L('EXT-M', 1)], PRODS)), '');
var cYa = acompanantes([L('COND-25', 2), L(null, 1, { descripcion: 'CONDUCTOS Y REJILLAS' })], PRODS);
comprueba('con «Conductos y rejillas» puesto a mano no entran', cYa.poner.length === 0 && cYa.ajustar.length === 0);
igual('las del motor siguen a las máquinas: de 2 a 3 máquinas, 6', JSON.stringify(acompanantes([L('COND-25', 3), L(REJ, 4, auto('conductos'))], PRODS).ajustar), '[{"indice":1,"cantidad":6}]');
comprueba('las puestas a mano del catálogo no se tocan', acompanantes([L('COND-25', 3), L(REJ, 4)], PRODS).ajustar.length === 0);

titulo('las dos cosas a la vez (presupuesto conjunto escrito a mano)');
igual('batería y conductos: cada cosa detrás de lo suyo', pon(acompanantes([L('BAT-A', 2), L('COND-25', 1)], PRODS)), '1×' + MO + '@0:Equipos | 2×' + REJ + '@1:Equipos');

titulo('al añadir líneas a un presupuesto ya guardado');
var G = function (id, ref, cantidad, extra) { var l = L(ref, cantidad, extra); l.id = id; return l; };
var n1 = acompanantesNuevas([G('a', null, 1, { descripcion: 'Instalación fotovoltaica llave en mano' })], [L('BAT-A', 2)], PRODS);
igual('se añade una batería y no había mano de obra: entra', n1.poner.map(function (x) { return x.cantidad + '×' + x.producto_ref; }).join('|'), '1×' + MO);
igual('si ya la tenía, no', acompanantesNuevas([G('a', 'BAT-A', 2), G('b', MO, 1)], [L('BAT-A', 1)], PRODS).poner.length, 0);
igual('si se añade ella misma a mano en el mismo guardado, tampoco', acompanantesNuevas([], [L('BAT-A', 1), L(MO, 1)], PRODS).poner.length, 0);
igual('5 que había y 2 que entran, sin mano de obra: dos', acompanantesNuevas([G('a', 'BAT-A', 5)], [L('BAT-A', 2)], PRODS).poner[0].cantidad, 2);
comprueba('modificar otra cosa en uno con batería y sin mano de obra no le mete nada', acompanantesNuevas([G('a', 'BAT-A', 2)], [L('SY-CABLE', 1)], PRODS).poner.length === 0);
var n2 = acompanantesNuevas([G('a', 'MURAL-25', 1)], [L('COND-25', 2)], PRODS);
igual('se añaden dos de conductos: 4 rejillas', n2.poner.map(function (x) { return x.cantidad + '×' + x.producto_ref; }).join('|'), '4×' + REJ);
var n3 = acompanantesNuevas([G('a', 'COND-25', 1), G('r', REJ, 2, auto('conductos'))], [L('COND-25', 1)], PRODS);
igual('si ya tenía las rejillas del motor, se le suben: de 2 a 4', JSON.stringify(n3), '{"poner":[],"ajustar":[{"id":"r","cantidad":4}]}');
var n4 = acompanantesNuevas([G('a', null, 1, { descripcion: 'CONDUCTOS Y REJILLAS' })], [L('COND-25', 1)], PRODS);
comprueba('con «Conductos y rejillas» ya en el presupuesto, nada', n4.poner.length === 0 && n4.ajustar.length === 0);
comprueba('y si las rejillas se añaden a mano en el mismo guardado, nada', acompanantesNuevas([], [L('COND-25', 1), L(REJ, 3)], PRODS).poner.length === 0);

titulo('solo batería: la instalación es la mano de obra de la batería');
igual('la referencia de «solo batería» es la misma que acompaña a toda batería', SOLO_BATERIA.instalacion, MO);
comprueba('y sigue saliendo con la legalización, al final', extrasSoloBateria({ solo_bateria: true, bateria_marca: 'byd' }).map(function (x) { return x.producto_ref; }).join('|') === MO + '|' + SOLO_BATERIA.legalizacion);
