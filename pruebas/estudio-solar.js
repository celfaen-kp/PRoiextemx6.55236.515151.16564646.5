/* El estudio solar: la geometría del tejado (estudio-solar.js).
 * Colocar paneles en un faldón dibujado sobre la ortofoto, con márgenes, obstáculos e
 * inclinación; hacia dónde mira un faldón según su alero; y el orden de cableado. */
var ES = MODULOS['estudio-solar.js'];
function cerca(nombre, a, b, tol) { comprueba(nombre + ' (' + a + ' ≈ ' + b + ')', Math.abs(a - b) <= (tol == null ? 0.01 : tol)); }
var JA = { largo: 1.762, ancho: 1.134 };
// Un faldón de 10 m de alero por 6 m de fondo, con el alero abajo (al sur). Antihorario.
var RECT = [[0, 0], [10, 0], [10, 6], [0, 6]];

titulo('de grados a metros');
var k = ES.metrosPorGrado(39.57);
cerca('un grado de latitud en Palma', k.lat, 111020, 60);
cerca('un grado de longitud en Palma', k.lng, 85900, 150);
var o = [39.57, 2.65], ida = ES.aLocal([39.5701, 2.6502], o), vuelta = ES.aGeo(ida, o);
cerca('ida y vuelta, latitud', vuelta[0], 39.5701, 1e-9);
cerca('ida y vuelta, longitud', vuelta[1], 2.6502, 1e-9);
cerca('superficie de 10 × 6', ES.areaPoligono(RECT), 60);

titulo('hacia dónde mira el faldón');
igual('alero abajo: mira al sur', ES.azimutDeAlero(RECT, 0), 0);
igual('alero a la derecha: mira al este', ES.azimutDeAlero(RECT, 1), -90);
igual('alero arriba: mira al norte', Math.abs(ES.azimutDeAlero(RECT, 2)), 180);
igual('alero a la izquierda: mira al oeste', ES.azimutDeAlero(RECT, 3), 90);
igual('dibujado al revés (horario) sale igual', ES.azimutDeAlero(RECT.slice().reverse(), 2), 0);
igual('el alero de un azimut', ES.aleroDeAzimut(RECT, -90), 1);
igual('el lado más cercano a un punto', ES.ladoMasCercano(RECT, [9.6, 3]), 1);
igual('nombre: sur', ES.nombreOrientacion(8), 'Sur');
igual('nombre: sureste', ES.nombreOrientacion(-50), 'Sureste');
igual('nombre: oeste', ES.nombreOrientacion(95), 'Oeste');

titulo('paneles en un faldón inclinado');
var base = { azimut: 0, inclinacion: 30, tipo: 'inclinada', largo: JA.largo, ancho: JA.ancho, orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02 };
var r = ES.colocarPaneles(RECT, base);
// A lo ancho: (9,4 + 0,02) / 1,154 = 8 columnas. Cuesta arriba, visto en planta: 1,762 × cos 30° = 1,526 m por panel → 3 filas en 5,4 m.
igual('8 columnas', r.columnas, 8);
igual('3 filas', r.filas, 3);
igual('24 paneles', r.n, 24);
cerca('en planta el panel mide de fondo 1,762 × cos 30°', r.huella.fv, 1.762 * Math.cos(Math.PI / 6), 1e-6);
var dentro = r.paneles.every(function (p) { return p.esquinas.every(function (q) { return q[0] >= 0.3 - 1e-6 && q[0] <= 9.7 + 1e-6 && q[1] >= 0.3 - 1e-6 && q[1] <= 5.7 + 1e-6; }); });
comprueba('ninguno pisa el margen', dentro);
var xs = r.paneles.map(function (p) { return p.centro[0]; }), medio = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
cerca('quedan centrados en el faldón', medio, 5, 0.01);
igual('tumbados entran otros', ES.colocarPaneles(RECT, Object.assign({}, base, { orientacion: 'horizontal' })).n, 5 * 5);
igual('sin inclinación caben menos filas', ES.colocarPaneles(RECT, Object.assign({}, base, { inclinacion: 0 })).filas, 3);
igual('con 45° cabe una fila más', ES.colocarPaneles(RECT, Object.assign({}, base, { inclinacion: 45 })).filas, 4);
igual('con más margen, menos', ES.colocarPaneles(RECT, Object.assign({}, base, { margen: 1 })).n, 6 * 2);
igual('un faldón minúsculo: ninguno', ES.colocarPaneles([[0, 0], [1, 0], [1, 1], [0, 1]], base).n, 0);
igual('sin medidas de panel: ninguno', ES.colocarPaneles(RECT, Object.assign({}, base, { largo: 0 })).n, 0);

titulo('girado: el faldón no está alineado con el norte');
var giro = 37 * Math.PI / 180, GIR = RECT.map(function (p) { return [p[0] * Math.cos(giro) - p[1] * Math.sin(giro), p[0] * Math.sin(giro) + p[1] * Math.cos(giro)]; });
var az = ES.azimutDeAlero(GIR, 0);
igual('el alero girado 37° mira 37° hacia el este', az, -37);
igual('y caben los mismos 24', ES.colocarPaneles(GIR, Object.assign({}, base, { azimut: az })).n, 24);
comprueba('alineados con el sur caben menos en ese faldón', ES.colocarPaneles(GIR, base).n < 24);

titulo('obstáculos y paneles quitados a mano');
var chim = [[4.6, 2.6], [5.4, 2.6], [5.4, 3.4], [4.6, 3.4]];
var conChim = ES.colocarPaneles(RECT, Object.assign({}, base, { obstaculos: [chim], margen_obst: 0.2 }));
comprueba('la chimenea quita paneles', conChim.n < 24 && conChim.n >= 20);
comprueba('ninguno toca la chimenea', conChim.paneles.every(function (p) { return !ES.puntoDentro(p.centro, chim); }));
var uno = r.paneles[5], sinUno = ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: [uno.centro] }));
igual('uno quitado a mano: 23', sinUno.n, 23);
igual('pero sigue dibujado para poder devolverlo', sinUno.paneles.length, 24);
igual('y es ese', sinUno.paneles.filter(function (p) { return p.quitado; })[0].col, uno.col);

titulo('un faldón en L');
var ELE = [[0, 0], [10, 0], [10, 3], [5, 3], [5, 6], [0, 6]];
var l = ES.colocarPaneles(ELE, Object.assign({}, base, { inclinacion: 0, margen: 0.2 }));
comprueba('todos dentro de la L', l.paneles.every(function (p) { return p.esquinas.every(function (q) { return ES.puntoDentro([q[0] * 0.999 + 0.001, q[1] * 0.999 + 0.001], ELE); }); }));
comprueba('y ninguno en el hueco', l.paneles.every(function (p) { return !(p.centro[0] > 5 && p.centro[1] > 3); }));
comprueba('caben menos que en el rectángulo entero', l.n > 0 && l.n < ES.colocarPaneles(RECT, Object.assign({}, base, { inclinacion: 0, margen: 0.2 })).n);

titulo('cubierta plana: filas separadas');
var plana = Object.assign({}, base, { tipo: 'plana', inclinacion: 15, sep_fila: 0.8, orientacion: 'horizontal' });
var p = ES.colocarPaneles(RECT, plana);
// Tumbado, 1,134 × cos 15° = 1,095 m de fondo + 0,8 m de pasillo: 5,4 → 3 filas; a lo ancho 9,4 / 1,782 → 5.
igual('3 filas con pasillo', p.filas, 3);
igual('5 por fila', p.columnas, 5);
cerca('lo que levanta el panel', p.huella.alto, 1.134 * Math.sin(15 * Math.PI / 180), 1e-6);
comprueba('con el pasillo doble caben menos', ES.colocarPaneles(RECT, Object.assign({}, plana, { sep_fila: 1.6 })).filas < 3);

cerca('el factor del IDAE a 39° de latitud (tabla VII: 2,475)', ES.pasilloEntreFilas(39, 1), 2.475, 0.001);
cerca('y a 41° (2,747)', ES.pasilloEntreFilas(41, 1), 2.747, 0.001);
cerca('en Palma, un panel tumbado a 15°: 0,29 m de alto → 0,75 m de pasillo', ES.pasilloEntreFilas(39.57, p.huella.alto), 0.748, 0.005);
igual('sin altura, nada', ES.pasilloEntreFilas(39.57, 0), 0);

titulo('el orden de cableado, en serpiente');
var ord = ES.ordenSerpiente(r.paneles, 'abajo-izq');
igual('empieza abajo a la izquierda', ord[0].fila + '-' + ord[0].col, '0-0');
igual('acaba la fila a la derecha', ord[7].fila + '-' + ord[7].col, '0-7');
igual('y sube justo encima', ord[8].fila + '-' + ord[8].col, '1-7');
igual('empezando arriba a la derecha', (function (x) { return x.fila + '-' + x.col; })(ES.ordenSerpiente(r.paneles, 'arriba-der')[0]), '2-7');
igual('los quitados no se cablean', ES.ordenSerpiente(sinUno.paneles, 'abajo-izq').length, 23);
var rep = ES.repartirEnStrings(ord, [12, 10]);
igual('12 en el primero', rep.filter(function (x) { return x.string === 0; }).length, 12);
igual('10 en el segundo', rep.filter(function (x) { return x.string === 1; }).length, 10);
igual('2 se quedan sin string', rep.filter(function (x) { return x.string === -1; }).length, 2);
igual('numerados dentro del string', rep[11].puesto, 12);

titulo('un faldón tal como se guarda');
var kk = ES.metrosPorGrado(39.57), geo = RECT.map(function (q) { return [39.57 + q[1] / kk.lat, 2.65 + q[0] / kk.lng]; });
var cf = ES.calcularFaldon({ puntos: geo, azimut: 0, inclinacion: 30, tipo: 'inclinada', orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02 }, { largo_m: 1.762, ancho_m: 1.134, wp: 540 });
igual('los mismos 24', cf.n, 24);
cerca('12,96 kWp', cf.kwp, 12.96, 1e-9);
cerca('60 m² en planta', cf.area_planta, 60, 0.05);
cerca('69,3 m² de faldón', cf.area_real, 60 / Math.cos(Math.PI / 6), 0.06);
igual('sin puntos, nada', ES.calcularFaldon({ puntos: [] }, { largo_m: 1.7, ancho_m: 1.1, wp: 500 }).n, 0);
resultado();
