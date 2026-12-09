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

titulo('agarrar un panel y arrastrarlo (Enzo, 9-12-2026)');
// El faldón de 10 × 6 con sus 24 paneles (8 × 3) y la fila de arriba quitada: queda sitio para mover.
var filaAlta = r.paneles.filter(function (x) { return x.fila === 2; }).map(function (x) { return x.centro; });
var conHueco = ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: filaAlta }));
igual('con la fila de arriba quitada quedan 16', conHueco.n, 16);
comprueba('el cálculo trae lo que hace falta para mover', !!conHueco.marco && conHueco.marco.P.length === 4);
var hh = conHueco.huella, iM = conHueco.paneles.findIndex(function (x) { return x.fila === 1 && x.col === 3; }), pM = conHueco.paneles[iM];
// Se sube a la zona de la fila quitada, 30 cm a la derecha y 20 cm más arriba de la rejilla.
var destino = [pM.centro[0] + 0.3, pM.centro[1] + hh.pasoV + 0.2];
var s0 = ES.sitioDeSuelto(conHueco, destino, iM, 0);
comprueba('ahí cabe', s0.cabe);
cerca('sin imán se queda donde se suelta (x)', s0.centro[0], destino[0], 1e-9);
cerca('sin imán se queda donde se suelta (y)', s0.centro[1], destino[1], 1e-9);
igual('trae sus cuatro esquinas', s0.esquinas.length, 4);
var s1 = ES.sitioDeSuelto(conHueco, destino, iM, 0.25);
cerca('con imán de 25 cm se pega a la fila (estaba a 20)', s1.centro[1], pM.centro[1] + hh.pasoV, 1e-9);
cerca('pero no a la columna (estaba a 30)', s1.centro[0], destino[0], 1e-9);
comprueba('y sigue cabiendo', s1.cabe);
var vecino = conHueco.paneles.find(function (x) { return x.fila === 1 && x.col === 4; });
comprueba('encima de otro panel no cabe', !ES.sitioDeSuelto(conHueco, vecino.centro, iM, 0).cabe);
comprueba('a medio panel de otro tampoco', !ES.sitioDeSuelto(conHueco, [vecino.centro[0] - hh.pasoU / 2, vecino.centro[1]], iM, 0).cabe);
comprueba('en su propio sitio sí (no se estorba a sí mismo)', ES.sitioDeSuelto(conHueco, pM.centro, iM, 0).cabe);
comprueba('fuera del faldón no cabe', !ES.sitioDeSuelto(conHueco, [12, 3], iM, 0).cabe);
comprueba('pisando el margen del borde tampoco', !ES.sitioDeSuelto(conHueco, [pM.centro[0], 6 - 0.3 - hh.fv / 2 + 0.05], iM, 0).cabe);
comprueba('justo en el margen sí', ES.sitioDeSuelto(conHueco, [pM.centro[0], 6 - 0.3 - hh.fv / 2 - 0.001], iM, 0).cabe);
var conChimH = ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: filaAlta, obstaculos: [[[4.6, 4.4], [5.4, 4.4], [5.4, 5.2], [4.6, 5.2]]], margen_obst: 0.2 }));
comprueba('encima de un obstáculo no cabe', !ES.sitioDeSuelto(conChimH, [5, 4.8], 0, 0).cabe);
comprueba('sin cálculo, no cabe', !ES.sitioDeSuelto({ paneles: [] }, [1, 1], 0, 0).cabe);

// Lo que se apunta al soltarlo. Aquí las coordenadas guardadas son [lat, lng]: se usa un origen cualquiera.
var ORI = [39.57, 2.65], aG = function (q) { return ES.aGeo(q, ORI); }, aL = function (q) { return ES.aLocal(q, ORI); };
var cH = Object.assign({}, conHueco, { origen: ORI }), fH = { quitados: filaAlta.map(aG), sueltos: [] };
var m1 = ES.moverPanel(fH, cH, iM, s0.centro);
igual('el hueco que deja queda quitado', m1.quitados.length, 9);
igual('y el panel queda suelto', m1.sueltos.length, 1);
var despues = ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: m1.quitados.map(aL), sueltos: m1.sueltos.map(aL) }));
igual('siguen siendo 16 paneles: ni uno más ni uno menos', despues.n, 16);
var elSuelto = despues.paneles.find(function (x) { return x.suelto === 0; });
comprueba('el suelto está donde se dejó', !!elSuelto && Math.hypot(elSuelto.centro[0] - s0.centro[0], elSuelto.centro[1] - s0.centro[1]) < 1e-6);
comprueba('cuenta como puesto', !elSuelto.quitado && !elSuelto.nocabe);
igual('y entra en el cableado, en la fila de arriba', ES.ordenSerpiente(despues.paneles, 'abajo-izq').filter(function (x) { return x.suelto === 0 && x.fila === 2; }).length, 1);
igual('se cablean los 16', ES.ordenSerpiente(despues.paneles, 'abajo-izq').length, 16);
// Moverlo otra vez: cambia de sitio, no se duplica.
var cD = Object.assign({}, despues, { origen: ORI }), fD = { quitados: m1.quitados, sueltos: m1.sueltos }, iS = despues.paneles.indexOf(elSuelto);
var m2 = ES.moverPanel(fD, cD, iS, [s0.centro[0] + 1, s0.centro[1]]);
igual('moverlo otra vez: sigue habiendo un suelto', m2.sueltos.length, 1);
igual('y los mismos huecos', m2.quitados.length, 9);
// Devolverlo a su hueco de la rejilla: deja de estar suelto y el hueco se llena.
var m3 = ES.moverPanel(fD, cD, iS, pM.centro);
igual('devuelto a su hueco: ningún suelto', m3.sueltos.length, 0);
igual('y un hueco menos', m3.quitados.length, 8);
igual('vuelve a estar como al principio', ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: m3.quitados.map(aL), sueltos: [] })).n, 16);
// Soltar uno de la rejilla en otro hueco de la rejilla (con el imán): cambia de hueco, sin sueltos.
var huecoAlto = conHueco.paneles.find(function (x) { return x.fila === 2 && x.col === 6; });
var m4 = ES.moverPanel(fH, cH, iM, huecoAlto.centro);
igual('de un hueco a otro de la rejilla: ningún suelto', m4.sueltos.length, 0);
igual('los mismos 8 huecos, uno cambiado', m4.quitados.length, 8);
var r4 = ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: m4.quitados.map(aL) }));
comprueba('el de origen queda vacío y el de destino, puesto', r4.paneles.find(function (x) { return x.fila === 1 && x.col === 3; }).quitado && !r4.paneles.find(function (x) { return x.fila === 2 && x.col === 6; }).quitado);
// Soltarlo donde estaba no cambia nada.
var m5 = ES.moverPanel(fH, cH, iM, pM.centro);
igual('soltarlo donde estaba: nada cambia', m5.quitados.length + '-' + m5.sueltos.length, '8-0');

titulo('los paneles sueltos y la rejilla');
// Un suelto entre dos de la rejilla: manda él, y los dos que pisa no se ponen.
var p03 = r.paneles.find(function (x) { return x.fila === 0 && x.col === 3; });
var entre = ES.colocarPaneles(RECT, Object.assign({}, base, { sueltos: [[p03.centro[0] + r.huella.pasoU / 2, p03.centro[1]]] }));
igual('24 − 2 que pisa + él = 23', entre.n, 23);
igual('los que pisa desaparecen', entre.paneles.length, 23);
// Si se agranda el margen y ya no cabe donde estaba, se enseña pero no cuenta.
var fuera = ES.colocarPaneles(RECT, Object.assign({}, base, { margen: 1, sueltos: [[5, 5.7 - r.huella.fv / 2]] }));
var elFuera = fuera.paneles.find(function (x) { return x.suelto === 0; });
comprueba('el que ya no cabe sale marcado', !!elFuera && elFuera.nocabe && elFuera.quitado);
igual('y no cuenta', fuera.n, 12);
igual('ni se cablea', ES.ordenSerpiente(fuera.paneles, 'abajo-izq').length, 12);
// Dos sueltos en el mismo sitio: el segundo no cabe.
var dos = ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: filaAlta, sueltos: [s0.centro, [s0.centro[0] + 0.1, s0.centro[1]]] }));
igual('dos sueltos encimados: solo cuenta el primero', dos.paneles.filter(function (x) { return x.suelto != null && !x.nocabe; }).length, 1);
// En un faldón girado, el panel suelto va girado como los demás.
var rG = ES.colocarPaneles(GIR, Object.assign({}, base, { azimut: az })), pG = rG.paneles[0];
var sG = ES.sitioDeSuelto(rG, pG.centro, 0, 0.1), lado = function (e) { return [e[1][0] - e[0][0], e[1][1] - e[0][1]]; };
cerca('el suelto sale con el mismo giro (x)', lado(sG.esquinas)[0], lado(pG.esquinas)[0], 1e-9);
cerca('el suelto sale con el mismo giro (y)', lado(sG.esquinas)[1], lado(pG.esquinas)[1], 1e-9);
// Tal como se guarda, con las coordenadas del mapa.
var cfS = ES.calcularFaldon({ puntos: geo, azimut: 0, inclinacion: 30, tipo: 'inclinada', orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02 }, { largo_m: 1.762, ancho_m: 1.134, wp: 540 });
var altos = cfS.paneles.filter(function (x) { return x.fila === 2; }), iC = cfS.paneles.findIndex(function (x) { return x.fila === 1 && x.col === 3; });
var fC = { puntos: geo, azimut: 0, inclinacion: 30, tipo: 'inclinada', orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02, quitados: altos.map(function (x) { return ES.aGeo(x.centro, cfS.origen); }), sueltos: [] };
var cC = ES.calcularFaldon(fC, { largo_m: 1.762, ancho_m: 1.134, wp: 540 }), iC2 = cC.paneles.findIndex(function (x) { return x.fila === 1 && x.col === 3; });
var mC = ES.moverPanel(fC, cC, iC2, [cC.paneles[iC2].centro[0] + 0.3, cC.paneles[iC2].centro[1] + cC.huella.pasoV + 0.2]);
var cC2 = ES.calcularFaldon(Object.assign({}, fC, mC), { largo_m: 1.762, ancho_m: 1.134, wp: 540 });
igual('guardado y vuelto a calcular: los mismos 16', cC2.n, 16);
igual('con su panel suelto', cC2.paneles.filter(function (x) { return x.suelto != null && !x.nocabe; }).length, 1);
cerca('y la misma potencia', cC2.kwp, 16 * 0.54, 1e-9);
resultado();
