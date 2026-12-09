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

titulo('las medidas a mano: un faldón rectangular (Enzo, 9-12-2026)');
var mR = ES.medidasRect(RECT, 0);
cerca('el alero mide 10', mR.largo, 10, 1e-9);
cerca('y el fondo, 6', mR.fondo, 6, 1e-9);
cerca('con el alero en un lado corto, al revés', ES.medidasRect(RECT, 1).largo, 6, 1e-9);
comprueba('girado sigue siendo rectángulo', Math.abs(ES.medidasRect(GIR, 0).largo - 10) < 1e-9);
igual('con cinco esquinas no lo es', ES.medidasRect([[0, 0], [10, 0], [10, 6], [5, 7], [0, 6]], 0), null);
igual('torcido (un trapecio) tampoco', ES.medidasRect([[0, 0], [10, 0], [9, 6], [0, 6]], 0), null);
comprueba('con un grado de error al dibujarlo, sí', !!ES.medidasRect([[0, 0], [10, 0], [10.1, 6], [0, 6]], 0));
var R8 = ES.rectangulo(8, 5, 0);
cerca('un rectángulo de 8 × 5: 40 m²', ES.areaPoligono(R8), 40, 1e-9);
igual('mirando al sur', ES.azimutDeAlero(R8, 0), 0);
comprueba('en sentido antihorario', ES.areaConSigno(R8) > 0);
igual('uno mirando 34° al oeste', ES.azimutDeAlero(ES.rectangulo(7.8, 6.3, 34), 0), 34);
cerca('con sus medidas', ES.medidasRect(ES.rectangulo(7.8, 6.3, 34), 0).fondo, 6.3, 1e-9);
// Cambiar las medidas de un faldón guardado (coordenadas del mapa).
var fR = { puntos: geo, alero: 0 }, oR = ES.centroDe(geo);
var n1 = ES.cambiarMedidas(fR, 12, 6), p1 = n1.map(function (q) { return ES.aLocal(q, oR); }), m1r = ES.medidasRect(p1, 0);
cerca('alero de 10 a 12 m', m1r.largo, 12, 1e-4);
cerca('el fondo no cambia', m1r.fondo, 6, 1e-4);
cerca('crece por los dos lados: un metro por cada uno', p1[0][0], -6, 1e-4);
cerca('el alero sigue en su línea', p1[0][1], -3, 1e-4);
var n2 = ES.cambiarMedidas(fR, 10, 4.5), p2 = n2.map(function (q) { return ES.aLocal(q, oR); });
cerca('fondo de 6 a 4,5 m', ES.medidasRect(p2, 0).fondo, 4.5, 1e-4);
cerca('el alero no se mueve', p2[0][1], -3, 1e-4);
cerca('la cumbrera baja', p2[2][1], 1.5, 1e-4);
var n3 = ES.cambiarMedidas({ puntos: geo, alero: 1 }, 8, 10), p3 = n3.map(function (q) { return ES.aLocal(q, oR); });
cerca('con el alero en el lado este: el alero pasa a 8', ES.medidasRect(p3, 1).largo, 8, 1e-4);
cerca('y el fondo no se toca', ES.medidasRect(p3, 1).fondo, 10, 1e-4);
cerca('ese alero sigue al este', p3[1][0], 5, 1e-4);
var geoH = geo.slice().reverse(), n4 = ES.cambiarMedidas({ puntos: geoH, alero: 2 }, 12, 6);
comprueba('dibujado en el otro sentido también sale un rectángulo', !!ES.medidasRect(n4.map(function (q) { return ES.aLocal(q, oR); }), 2));
cerca('de 12 de alero', ES.medidasRect(n4.map(function (q) { return ES.aLocal(q, oR); }), 2).largo, 12, 1e-4);
igual('una medida disparatada se recorta', Math.round(ES.medidasRect(ES.cambiarMedidas(fR, 0.01, 6).map(function (q) { return ES.aLocal(q, oR); }), 0).largo * 10), 5);
igual('un faldón que no es rectángulo no se toca', ES.cambiarMedidas({ puntos: geo.concat([[39.5701, 2.6499]]), alero: 0 }, 5, 5), null);
// Pasar a rectángulo un faldón dibujado a mano.
var trap = [[0, 0], [10, 0], [9, 6], [1, 5.5]].map(function (q) { return [39.57 + q[1] / kk.lat, 2.65 + q[0] / kk.lng]; });
var hr = ES.hacerRectangulo({ puntos: trap, alero: 0 }), oT = ES.centroDe(trap), pH = hr.puntos.map(function (q) { return ES.aLocal(q, oT); }), mH = ES.medidasRect(pH, 0);
comprueba('el trapecio pasa a rectángulo', !!mH && hr.alero === 0);
cerca('de 10 de alero', mH.largo, 10, 1e-3);
cerca('y 6 de fondo (lo envuelve)', mH.fondo, 6, 1e-3);
igual('mirando igual que antes', ES.azimutDeAlero(pH, 0), 0);

titulo('girar y mover el faldón entero');
var fG = { puntos: geo, obstaculos: [[[39.57002, 2.65002], [39.57003, 2.65002], [39.57003, 2.65004]]], quitados: [[39.57001, 2.65001]], sueltos: [[39.57002, 2.65003]] };
var g34 = ES.girarFaldon(fG, 34), oG = ES.centroDe(geo), polG = g34.puntos.map(function (q) { return ES.aLocal(q, ES.centroDe(g34.puntos)); });
igual('girado 34°: mira 34° al oeste', ES.azimutDeAlero(polG, 0), 34);
cerca('con las mismas medidas', ES.medidasRect(polG, 0).largo, 10, 1e-4);
cerca('y el mismo centro', ES.centroDe(g34.puntos)[0], oG[0], 1e-9);
igual('−20°: hacia el este', ES.azimutDeAlero(ES.girarFaldon(fG, -20).puntos.map(function (q) { return ES.aLocal(q, oG); }), 0), -20);
var dist = function (a, b) { var x = ES.aLocal(a, oG), y = ES.aLocal(b, oG); return Math.hypot(x[0] - y[0], x[1] - y[1]); };
cerca('el panel suelto gira con el tejado (misma distancia a la esquina)', dist(g34.sueltos[0], g34.puntos[0]), dist(fG.sueltos[0], fG.puntos[0]), 1e-6);
cerca('y el obstáculo', dist(g34.obstaculos[0][2], g34.puntos[1]), dist(fG.obstaculos[0][2], fG.puntos[1]), 1e-6);
cerca('y los quitados', dist(g34.quitados[0], g34.puntos[2]), dist(fG.quitados[0], fG.puntos[2]), 1e-6);
var ida34 = ES.girarFaldon(g34, -34);
cerca('ida y vuelta: queda donde estaba', dist(ida34.puntos[0], geo[0]), 0, 1e-6);
var tr = ES.trasladarFaldon(fG, 0.0001, -0.0002);
cerca('movido: la latitud', tr.puntos[0][0], geo[0][0] + 0.0001, 1e-12);
cerca('movido: la longitud', tr.puntos[0][1], geo[0][1] - 0.0002, 1e-12);
cerca('el suelto se mueve con él', tr.sueltos[0][1], 2.65003 - 0.0002, 1e-12);
cerca('y el obstáculo', tr.obstaculos[0][0][0], 39.57002 + 0.0001, 1e-12);
igual('sin nada, no revienta', ES.trasladarFaldon({}, 1, 1).puntos.length + ES.girarFaldon({}, 10).sueltos.length, 0);

titulo('paneles puestos a mano');
// «A mano»: la rejilla no pone ninguno, pero sigue de guía.
var aMano = ES.colocarPaneles(RECT, Object.assign({}, base, { manual: true }));
igual('a mano y sin poner ninguno: cero paneles', aMano.n, 0);
comprueba('pero se puede poner (hay guía)', !!aMano.marco && aMano.filas === 0);
var guia = ES.sitioDeSuelto(aMano, [5.5, 3.05], -1, 0.3);
comprueba('en un faldón vacío cabe donde se toque', guia.cabe);
comprueba('y se alinea con la guía', r.paneles.some(function (x) { return Math.hypot(x.centro[0] - guia.centro[0], x.centro[1] - guia.centro[1]) < 1e-6; }));
var cM = Object.assign({}, aMano, { origen: ORI }), pm1 = ES.ponerPanel({ quitados: [], sueltos: [] }, cM, guia.centro);
igual('queda apuntado como suelto', pm1.sueltos.length, 1);
var conUno = ES.colocarPaneles(RECT, Object.assign({}, base, { manual: true, sueltos: pm1.sueltos.map(aL) }));
igual('un panel', conUno.n, 1);
igual('una fila de uno', conUno.filas + '-' + conUno.columnas, '1-1');
comprueba('encima del que hay no cabe otro', !ES.sitioDeSuelto(conUno, guia.centro, -1, 0).cabe);
comprueba('al lado sí', ES.sitioDeSuelto(conUno, [guia.centro[0] + conUno.huella.pasoU, guia.centro[1]], -1, 0).cabe);
// Todos los de la rejilla pasados a «a mano»: queda igual.
var todos = ES.colocarPaneles(RECT, Object.assign({}, base, { manual: true, sueltos: r.paneles.map(function (x) { return x.centro; }) }));
igual('los 24 de la rejilla, puestos a mano: 24', todos.n, 24);
igual('en las mismas 3 filas de 8', todos.filas + '-' + todos.columnas, '3-8');
igual('y se cablean igual', ES.ordenSerpiente(todos.paneles, 'abajo-izq').map(function (x) { return x.fila + '.' + x.col; }).join(' '), ES.ordenSerpiente(r.paneles, 'abajo-izq').map(function (x) { return x.fila + '.' + x.col; }).join(' '));
// En automático: añadir uno en un hueco vacío de la rejilla lo devuelve; fuera de ella, queda suelto.
var pm2 = ES.ponerPanel(fH, cH, huecoAlto.centro);
igual('en un hueco de la rejilla: vuelve ese hueco', pm2.quitados.length + '-' + pm2.sueltos.length, '7-0');
var pm3 = ES.ponerPanel(fH, cH, [huecoAlto.centro[0] + 0.3, huecoAlto.centro[1]]);
igual('fuera de la rejilla: uno suelto', pm3.quitados.length + '-' + pm3.sueltos.length, '8-1');
igual('y es un panel más', ES.colocarPaneles(RECT, Object.assign({}, base, { quitados: pm3.quitados.map(aL), sueltos: pm3.sueltos.map(aL) })).n, 17);
resultado();
