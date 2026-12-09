/* El estudio solar: agarrar un panel y arrastrarlo, y las flechas del azimut, en la app.
 * Enzo, 9-12-2026: «quiero poder agarrar y arrastrar un panel... y en azimut poder subir y bajar los grados con dos
 * flechitas para ver en real cómo se rota».
 * La geometría (dónde cabe, el imán, qué se apunta) está en pruebas/estudio-solar.js; aquí, lo que hace la app con ello. */
var ES = MODULOS['estudio-solar.js'];
S.users = [{ id: 'u5', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }];
V.user = { id: 'u5' };
render = function () {};
var avisos = [];
toast = function (m) { avisos.push(m); };
var kk = ES.metrosPorGrado(39.57), geo = function (l) { return l.map(function (q) { return [39.57 + q[1] / kk.lat, 2.65 + q[0] / kk.lng]; }); };
var PANEL = { clave: 'p', marca: 'Solar Ejemplo', modelo: 'SE-540', wp: 540, largo_m: 1.762, ancho_m: 1.134, vmpp: 33.7, impp: 15.14, isc: 15.93, fuente: 'ficha de ejemplo' };
var SUR = { id: 'S', nombre: 'Faldón sur', puntos: geo([[0, 0], [10, 0], [10, 6], [0, 6]]), azimut: 0, alero: 0, obstaculos: [], quitados: [], tipo: 'inclinada', inclinacion: 30, orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02, margen_obst: 0.2 };
var E = esEstado();
E.cat = { paneles: [PANEL], panel_defecto: 'p', inversores: [], temperaturas: { minima: -10, celula_max: 70 }, perdidas_pct: 14, economia: { perfiles: [], precio_kwh_motor: 0.25 } };
esCargarCatalogo = function () {};
visitasDB = { estudioSolar: function () { return Promise.resolve({}); }, guardarEstudio: function () { return Promise.resolve({ id: 's1' }); } };
function abrir() { esAbrirDatos({ id: 's1', nombre: 'Casa Vidal', direccion: 'Inca', lat: 39.57, lng: 2.65, datos: { panel: 'p', faldones: [JSON.parse(JSON.stringify(SUR))] } }); E.sel = 'S'; esRecalcular(); E.sucio = false; }
function f() { return E.d.faldones[0]; }
function c() { return E.calc.S; }
function indice(fila, col) { return c().paneles.findIndex(function (x) { return x.suelto == null && x.fila === fila && x.col === col; }); }

titulo('un estudio de antes, sin paneles movidos');
abrir();
igual('24 paneles', c().n, 24);
comprueba('el faldón no trae «sueltos» y no pasa nada', f().sueltos === undefined);
comprueba('la ficha dice que se pueden arrastrar', /arrástralo para moverlo/.test(esCuentaHTML(f())));
comprueba('sin nada a mano, no se ofrece deshacer', esCuentaHTML(f()).indexOf('es_reponer') < 0);

titulo('arrastrar un panel');
// Se quita la fila de arriba tocando sus ocho paneles, y se sube uno de la fila de en medio.
c().paneles.filter(function (x) { return x.fila === 2; }).map(function (x) { return ES.aGeo(x.centro, c().origen); }).forEach(function (g) { ES_ESCUCHA.alPanel('S', g, false, null); });
igual('quedan 16', c().n, 16);
E.sucio = false;
var i13 = indice(1, 3), p13 = c().paneles[i13], destino = [p13.centro[0] + 0.3, p13.centro[1] + c().huella.pasoV + 0.2];
ES_ESCUCHA.alArrastrar('S', i13, destino);
igual('siguen siendo 16 paneles', c().n, 16);
igual('uno queda suelto', f().sueltos.length, 1);
igual('y su hueco, vacío', f().quitados.length, 9);
comprueba('el estudio queda por guardar', E.sucio);
var suelto = c().paneles.find(function (x) { return x.suelto === 0; });
comprueba('el panel está donde se soltó', !!suelto && Math.hypot(suelto.centro[0] - destino[0], suelto.centro[1] - destino[1]) < 1e-6);
comprueba('la ficha lo cuenta: 1 movido y 8 quitados', /1 movido y 8 quitados a mano/.test(esCuentaHTML(f())));
igual('los kWp no cambian', Math.round(c().kwp * 100), 864);
igual('el mapa recibe el panel suelto', esEstadoMapa().faldones[0].calculo.paneles.filter(function (x) { return x.suelto === 0; }).length, 1);
igual('y el 3D lo pinta con los demás', ES.escena3D(E.d.faldones, E.calc).bloques[0].paneles.length, 16);

titulo('soltarlo donde no cabe');
ES_ESCUCHA.alNoCabe('S');
comprueba('se avisa', avisos.length === 1 && /no cabe/.test(avisos[0]));
igual('y no cambia nada', f().sueltos.length + '-' + f().quitados.length, '1-9');

titulo('tocar el panel movido lo quita');
ES_ESCUCHA.alPanel('S', ES.aGeo(suelto.centro, c().origen), false, 0);
igual('un panel menos', c().n, 15);
igual('ningún suelto', f().sueltos.length, 0);
comprueba('la ficha: 9 quitados', /9 quitados a mano/.test(esCuentaHTML(f())) && !/movido/.test(esCuentaHTML(f())));
// Y tocando su hueco de la rejilla vuelve, como cualquier quitado.
ES_ESCUCHA.alPanel('S', ES.aGeo(p13.centro, c().origen), true, null);
igual('tocando su hueco vuelve', c().n, 16);

titulo('de un hueco de la rejilla a otro');
var i12 = indice(1, 2), hueco = c().paneles.find(function (x) { return x.fila === 2 && x.col === 6; });
ES_ESCUCHA.alArrastrar('S', i12, hueco.centro);
igual('no queda suelto', f().sueltos.length, 0);
igual('16 paneles', c().n, 16);
comprueba('el destino queda puesto y el origen vacío', !c().paneles.find(function (x) { return x.fila === 2 && x.col === 6; }).quitado && c().paneles.find(function (x) { return x.fila === 1 && x.col === 2; }).quitado);

titulo('dejarlos como salieron');
ES_ESCUCHA.alArrastrar('S', indice(1, 4), [c().paneles[indice(1, 4)].centro[0] + 0.3, c().paneles[indice(1, 4)].centro[1] + c().huella.pasoV + 0.2]);
igual('hay uno suelto', f().sueltos.length, 1);
A.es('es_reponer', {});
igual('vuelven los 24', c().n, 24);
igual('sin sueltos ni quitados', f().sueltos.length + f().quitados.length, 0);

titulo('un panel movido que deja de caber');
ES_ESCUCHA.alPanel('S', ES.aGeo(c().paneles[indice(2, 3)].centro, c().origen), false, null);
var i23 = indice(1, 3), arriba = [c().paneles[i23].centro[0], 3 - 0.3 - c().huella.fv / 2 - 0.01];   // en metros desde el centro del faldón (10 × 6)
comprueba('pegado al margen de arriba cabe', ES.sitioDeSuelto(c(), arriba, i23, 0).cabe);
ES_ESCUCHA.alArrastrar('S', i23, arriba);
var antes = c().n;
f().margen = 0.6; esRecalcular();
var malo = c().paneles.find(function (x) { return x.suelto === 0; });
comprueba('con más margen ya no cabe ahí: sale marcado', !!malo && malo.nocabe);
comprueba('y no cuenta', c().n < antes && c().paneles.filter(function (x) { return !x.quitado; }).length === c().n);
comprueba('la ficha lo dice', /movido que ya no cabe/.test(esCuentaHTML(f())) && esCuentaHTML(f()).indexOf('es_reponer') > 0);

titulo('lo que se guarda y se vuelve a abrir');
abrir();
ES_ESCUCHA.alPanel('S', ES.aGeo(c().paneles[indice(2, 5)].centro, c().origen), false, null);
var i15 = indice(1, 5);
ES_ESCUCHA.alArrastrar('S', i15, [c().paneles[i15].centro[0], c().paneles[i15].centro[1] + c().huella.pasoV + 0.1]);
igual('23 paneles antes de guardar', c().n, 23);
var copia = JSON.parse(JSON.stringify(E.d.faldones));
igual('el panel suelto va en los datos del faldón', copia[0].sueltos.length, 1);
esAbrirDatos({ id: 's1', nombre: 'Casa Vidal', lat: 39.57, lng: 2.65, datos: { panel: 'p', faldones: copia } }); E.sel = 'S'; esRecalcular();
igual('al abrirlo, los mismos 23', c().n, 23);
igual('con su panel movido', c().paneles.filter(function (x) { return x.suelto != null && !x.nocabe; }).length, 1);

titulo('las flechas del azimut');
abrir();
E.tabF = 'paneles';
comprueba('la casilla del azimut trae sus dos flechas', /data-espaso="az:-1"/.test(esFaldonHTML(f(), 0)) && /data-espaso="az:1"/.test(esFaldonHTML(f(), 0)) && /data-f="es:azimut"/.test(esFaldonHTML(f(), 0)));
E.tabF = 'tejado';
E.sucio = false;
esAzPaso(1);
igual('un toque arriba: 1°', f().azimut, 1);
comprueba('queda como azimut a mano y por guardar', f().az_mano === true && E.sucio);
esAzPaso(1); esAzPaso(1);
igual('tres toques: 3°', f().azimut, 3);
var e3 = c().paneles[0].esquinas, ang = Math.atan2(e3[1][1] - e3[0][1], e3[1][0] - e3[0][0]) * 180 / Math.PI;
comprueba('los paneles giran con él (3° ≈ ' + ang.toFixed(2) + '°)', Math.abs(Math.abs(ang) - 3) < 1e-6);
esAzPaso(-1); esAzPaso(-1); esAzPaso(-1); esAzPaso(-1);
igual('cuatro abajo: −1°', f().azimut, -1);
f().azimut = '12,4'; esAzPaso(1);
igual('desde un valor con decimales, al grado entero siguiente', f().azimut, 13);
f().azimut = 180; esAzPaso(1);
igual('pasado el norte, da la vuelta: 180 + 1 = −179', f().azimut, -179);
f().azimut = -179; esAzPaso(-1);
igual('y al revés: −179 − 1 = 180', f().azimut, 180);
f().azimut = 89; f().alero = 0; esAzPaso(1); esAzPaso(1);
igual('al girar hacia el oeste, el alero pasa al lado que mira allí', f().alero, 3);
comprueba('y la ficha lo dice', /Mira al <b>oeste<\/b> \(azimut a mano\)/.test(esMiraHTML(f())));
// Los strings de antes dejan de valer cuando cambia el azimut.
abrir();
E.d.resultado = { firma: esFirma(), reparto: null };
comprueba('con el resultado recién calculado, vale', !!esResultado());
esAzPaso(1);
comprueba('tras girar un grado, hay que volver a calcular', !esResultado());
E.sel = null;
esAzPaso(1);
igual('sin faldón elegido no hace nada', E.d.faldones[0].azimut, 1);

titulo('la ficha del faldón, en dos pestañas (Enzo, 9-12-2026)');
abrir();
E.tabF = null;
var hT = esFaldonHTML(f(), 0);
comprueba('se abre en «Tejado»', /class="on" data-a="es_tab" data-t="tejado"/.test(hT) && /data-a="es_tab" data-t="paneles"/.test(hT));
comprueba('con las medidas del rectángulo: 10 de alero', /data-f="es:largo" value="10,00"/.test(hT));
comprueba('6 de fondo en planta', /data-f="es:fondo" value="6,00"/.test(hT));
comprueba('y 6,93 sobre el tejado (6 / cos 30°)', /data-f="es:fondo_real" value="6,93"/.test(hT));
comprueba('el giro del tejado, con sus flechas', /data-espaso="giro:-1"/.test(hT) && /data-f="es:giro" value="0"/.test(hT) && /data-espaso="giro:1"/.test(hT));
comprueba('la inclinación del tejado y la altura del alero', /data-f="es:inclinacion"/.test(hT) && /data-f="es:altura"/.test(hT));
comprueba('cada casilla con su unidad', /<i>m<\/i>/.test(hT) && /<i>°<\/i>/.test(hT));
comprueba('y no lo de los paneles', !/data-f="es:margen"/.test(hT) && !/es_ponerPanel/.test(hT));
A.es('es_tab', { t: 'paneles' });
var hP = esFaldonHTML(f(), 0);
comprueba('en «Paneles»: azimut, márgenes y separaciones', /data-f="es:azimut"/.test(hP) && /data-f="es:margen"/.test(hP) && /data-f="es:sep_col"/.test(hP) && /data-f="es:sep_fila"/.test(hP));
comprueba('la colocación, automática de salida', /class="chip on" data-a="es_colocacion" data-m="auto"/.test(hP) && /class="chip" data-a="es_colocacion" data-m="mano"/.test(hP));
comprueba('y el botón de añadir panel', /data-a="es_ponerPanel"/.test(hP) && /\+ Añadir panel/.test(hP));
comprueba('la cuenta de paneles está en las dos', /id="es-cuenta"/.test(hT) && /id="es-cuenta"/.test(hP));
comprueba('la lista de faldones ofrece hacerlo por medidas', /data-a="es_porMedidas"/.test(esLadoHTML()));

titulo('escribir las medidas');
abrir(); E.tabF = 'tejado'; E.sucio = false;
function mide() { return ES.medidasRect(esPolDe(f()), f().alero); }
A.esCampo('largo', '1');
igual('a medio escribir no se toca el tejado', Math.round(mide().largo * 100), 1000);
A.esCampo('largo', '12,5');
igual('sigue sin tocarse hasta salir de la casilla', Math.round(mide().largo * 100), 1000);
comprueba('al salir, se aplica', esAplicarMedidas() === true);
esRecalcular();
igual('el alero pasa a 12,5 m', Math.round(mide().largo * 100), 1250);
igual('el fondo sigue en 6', Math.round(mide().fondo * 100), 600);
comprueba('caben más paneles que antes', c().n > 24 && E.sucio);
A.esCampo('fondo', '4'); esAplicarMedidas(); esRecalcular();
igual('fondo en planta a 4 m', Math.round(mide().fondo * 100), 400);
A.esCampo('fondo_real', '5'); esAplicarMedidas(); esRecalcular();
igual('5 m medidos sobre el tejado a 30° son 4,33 en planta', Math.round(mide().fondo * 100), 433);
comprueba('y la ficha enseña los 5,00', /data-f="es:fondo_real" value="5,00"/.test(esFaldonHTML(f(), 0)));
avisos = [];
A.esCampo('largo', '0,1'); esAplicarMedidas();
comprueba('una medida imposible no se aplica y avisa', Math.round(mide().largo * 100) === 1250 && avisos.length === 1 && /entre 0,5 y 300/.test(avisos[0]));
A.esCampo('largo', 'abc'); esAplicarMedidas();
igual('letras tampoco', Math.round(mide().largo * 100), 1250);
igual('sin nada escrito no hace nada', esAplicarMedidas(), false);

titulo('girar el tejado entero');
abrir(); E.tabF = 'tejado';
ES_ESCUCHA.alPanel('S', ES.aGeo(c().paneles[indice(2, 3)].centro, c().origen), false, null);
var iG = indice(1, 3);
ES_ESCUCHA.alArrastrar('S', iG, [c().paneles[iG].centro[0], c().paneles[iG].centro[1] + c().huella.pasoV + 0.1]);
igual('23 paneles, uno movido a mano', c().n + '-' + f().sueltos.length, '23-1');
function giroDe() { return ES.azimutDeAlero(esPolDe(f()), f().alero); }
esPaso('giro:1');
igual('una flecha: el alero mira 1° al oeste', giroDe(), 1);
igual('los paneles giran con el tejado', f().azimut, 1);
comprueba('no queda como azimut a mano', !f().az_mano);
igual('y no se pierde ninguno: el movido gira con él', c().n, 23);
igual('las medidas no cambian', Math.round(mide().largo * 100) + '-' + Math.round(mide().fondo * 100), '1000-600');
for (var g = 0; g < 33; g++) esPaso('giro:1');
igual('hasta 34°', giroDe(), 34);
igual('siguen los 23', c().n, 23);
A.esCampo('giro', '-20'); esAplicarMedidas(); esRecalcular();
igual('escrito a mano: −20°', giroDe(), -20);
igual('y los paneles, con él', f().azimut, -20);
igual('23 paneles', c().n, 23);
// Con los paneles girados aparte (azimut a mano), el giro del tejado conserva la diferencia.
esPaso('az:1'); esPaso('az:1'); esPaso('az:1');
igual('paneles 3° más al oeste que el tejado', f().azimut - giroDe(), 3);
esPaso('giro:-1');
igual('al girar el tejado, la diferencia se mantiene', f().azimut - giroDe(), 3);
igual('y el tejado está en −21°', giroDe(), -21);

titulo('mover el faldón entero');
abrir();
ES_ESCUCHA.alPanel('S', ES.aGeo(c().paneles[indice(2, 3)].centro, c().origen), false, null);
var iT = indice(1, 3);
ES_ESCUCHA.alArrastrar('S', iT, [c().paneles[iT].centro[0], c().paneles[iT].centro[1] + c().huella.pasoV + 0.1]);
var p0 = f().puntos[0].slice(); E.sucio = false;
ES_ESCUCHA.alTrasladar('S', 0.0001, -0.0003);
comprueba('los puntos se desplazan', Math.abs(f().puntos[0][0] - p0[0] - 0.0001) < 1e-12 && Math.abs(f().puntos[0][1] - p0[1] + 0.0003) < 1e-12);
igual('y los paneles van con él, también el movido', c().n + '-' + f().sueltos.length, '23-1');
comprueba('queda por guardar', E.sucio);

titulo('pasar a rectángulo un faldón dibujado a mano');
abrir(); E.tabF = 'tejado';
f().puntos = geo([[0, 0], [10, 0], [9, 6], [1, 5.5]]); esRecalcular();
var hL = esFaldonHTML(f(), 0);
comprueba('de forma libre no hay casillas de medidas', !/data-f="es:largo"/.test(hL) && /forma libre/.test(hL) && /data-a="es_rect"/.test(hL));
comprueba('pero sí el giro', /data-f="es:giro"/.test(hL));
A.es('es_rect', {});
comprueba('primero pregunta', E.rectSeguro === 'S' && f().puntos.length === 4 && !mide());
A.es('es_rect', {});
comprueba('a la segunda, lo hace', !!mide() && Math.round(mide().largo * 10) === 100 && Math.round(mide().fondo * 10) === 60);
comprueba('y ya salen las casillas', /data-f="es:largo" value="10,00"/.test(esFaldonHTML(f(), 0)));

titulo('añadir paneles a mano');
abrir(); E.tabF = 'paneles'; E.sucio = false;
// En automático, con un hueco: tocar en él lo devuelve.
var cen = c().paneles[indice(1, 4)].centro.slice();
ES_ESCUCHA.alPanel('S', ES.aGeo(cen, c().origen), false, null);
igual('quitado uno: 23', c().n, 23);
ES_ESCUCHA.alPonerPanel('S', cen);
igual('añadido en su hueco: 24 y nada suelto', c().n + '-' + (f().sueltos || []).length + '-' + f().quitados.length, '24-0-0');
avisos = [];
ES_ESCUCHA.alNoCabe('S'); ES_ESCUCHA.alNoCabe(null);
comprueba('si no cabe, avisa; sin faldón elegido, lo dice', /no cabe/.test(avisos[0]) && /Elige antes el faldón/.test(avisos[1]));
// A mano: se quedan los que hay.
A.es('es_colocacion', { m: 'mano' });
comprueba('pasa a «A mano» con los mismos 24', f().manual === true && c().n === 24 && f().sueltos.length === 24 && f().quitados.length === 0);
comprueba('la ficha lo dice', /Colocados a mano/.test(esCuentaHTML(f())) && esCuentaHTML(f()).indexOf('es_reponer') < 0);
comprueba('y marca «A mano»', /class="chip on" data-a="es_colocacion" data-m="mano"/.test(esFaldonHTML(f(), 0)));
f().margen = 0.25; esRecalcular();
igual('al cambiar el margen ya no se recolocan solos', c().n, 24);
var uno = c().paneles.find(function (x) { return x.fila === 2 && x.col === 0; });
ES_ESCUCHA.alPanel('S', ES.aGeo(uno.centro, c().origen), false, uno.suelto);
igual('un toque quita uno: 23', c().n, 23);
igual('y no deja hueco apuntado', f().quitados.length, 0);
var sit = ES.sitioDeSuelto(c(), uno.centro, -1, 0);
comprueba('en ese sitio vuelve a caber', sit.cabe);
ES_ESCUCHA.alPonerPanel('S', sit.centro);
igual('añadido otra vez: 24', c().n, 24);
igual('se cablean los 24', ES.ordenSerpiente(c().paneles, 'abajo-izq').length, 24);
// Volver a automática: pregunta, y luego recoloca.
A.es('es_colocacion', { m: 'auto' });
comprueba('volver a «Automática» pregunta antes', f().manual === true && E.autoSeguro === 'S' && /Sí, volver/.test(esFaldonHTML(f(), 0)));
A.es('es_colocacion', { m: 'auto' });
comprueba('y a la segunda vuelve: sin nada a mano', !f().manual && f().sueltos.length === 0 && c().n === 24);
// Un faldón vacío, llenado a mano.
A.es('es_colocacion', { m: 'mano' });
f().sueltos = []; esRecalcular();
igual('a mano y vacío: 0 paneles', c().n, 0);
comprueba('aun así se puede añadir', !!c().marco);
var s1 = ES.sitioDeSuelto(c(), [0, 0], -1, 0.3);
ES_ESCUCHA.alPonerPanel('S', s1.centro);
igual('un panel puesto a mano', c().n, 1);
igual('con su potencia', Math.round(c().kwp * 100), 54);

titulo('el modo de añadir paneles');
abrir(); E.tabF = 'paneles';
comprueba('el botón, apagado de salida', /\+ Añadir panel/.test(esFaldonHTML(f(), 0)));
igual('sin mapa no entra en el modo', (A.es('es_ponerPanel', {}), E.modo), null);
resultado();
