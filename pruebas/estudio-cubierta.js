/* El estudio solar: la forma de la cubierta y el presupuesto que sale del estudio (V38.7).
 * Enzo, 22-12-2026: «en solar, quiero que se pueda elegir entre cubierta plana, dos aguas y así las opciones
 * necesarias, para no estar siempre eligiendo el alero» y «tener la opción de crear presupuesto en base al estudio
 * solar». Primero la geometría (estudio-solar.js) y después lo que hace la app con ella. Nombres y marcas, inventados. */
var ES = MODULOS['estudio-solar.js'];
function cerca(nombre, a, b, tol) { comprueba(nombre + ' (' + a + ' ≈ ' + b + ')', Math.abs(a - b) <= (tol == null ? 0.01 : tol)); }
// Una planta de 12 m (de oeste a este) por 8 m (de sur a norte). Antihorario, con el lado largo abajo.
var PLANTA = [[0, 0], [12, 0], [12, 8], [0, 8]];
function mira(parte) { return ES.azimutDeAlero(parte.pol, parte.alero); }
function largoAlero(parte) { var a = parte.pol[parte.alero], b = parte.pol[(parte.alero + 1) % parte.pol.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }
function areas(l) { return l.map(function (x) { return Math.round(ES.areaPoligono(x.pol) * 100) / 100; }); }
function nombres(l) { return l.map(function (x) { return ES.nombreOrientacion(mira(x)); }).sort().join(','); }

titulo('un agua y plana: el contorno tal cual');
var una = ES.partirCubierta(PLANTA, 'un_agua');
igual('un solo faldón', una.length, 1);
igual('con el alero en el lado que mira al sur', mira(una[0]), 0);
igual('y los mismos puntos', JSON.stringify(una[0].pol), JSON.stringify(PLANTA));
igual('plana: igual, uno y mirando al sur', ES.partirCubierta(PLANTA, 'plana').length + '|' + mira(ES.partirCubierta(PLANTA, 'plana')[0]), '1|0');
igual('una forma que no existe se trata como un agua', ES.partirCubierta(PLANTA, 'mansarda').length, 1);
igual('sin contorno, nada', ES.partirCubierta([[0, 0], [1, 1]], 'dos_aguas').length, 0);

titulo('dos aguas');
var dos = ES.partirCubierta(PLANTA, 'dos_aguas');
igual('dos faldones', dos.length, 2);
igual('la cumbrera por el medio, a lo largo: uno mira al sur y otro al norte', nombres(dos), 'Norte,Sur');
igual('cada uno con la mitad de la planta', areas(dos).join(), '48,48');
igual('y el alero es el lado largo de fuera, entero', dos.map(function (x) { return Math.round(largoAlero(x) * 100) / 100; }).join(), '12,12');
comprueba('el alero del sur está en y = 0 y el del norte en y = 8', dos.every(function (x) { var a = x.pol[x.alero]; return Math.abs(a[1] - (Math.abs(mira(x)) < 1 ? 0 : 8)) < 1e-6; }));
comprueba('son rectángulos: se les pueden escribir las medidas', dos.every(function (x) { var m = ES.medidasRect(x.pol, x.alero); return m && Math.abs(m.largo - 12) < 1e-6 && Math.abs(m.fondo - 4) < 1e-6; }));
var gir = ES.partirCubierta(PLANTA, 'dos_aguas', true);
igual('girada: la cumbrera a lo ancho, uno al este y otro al oeste', nombres(gir), 'Este,Oeste');
igual('con aleros de 8 m', gir.map(function (x) { return Math.round(largoAlero(x) * 100) / 100; }).join(), '8,8');
igual('dibujada al revés (horario) sale lo mismo', nombres(ES.partirCubierta(PLANTA.slice().reverse(), 'dos_aguas')), 'Norte,Sur');
// Girada 30° en planta: los aleros siguen al contorno, no a los puntos cardinales.
var rot = function (g) { var t = g * Math.PI / 180; return PLANTA.map(function (p) { return [p[0] * Math.cos(t) - p[1] * Math.sin(t), p[0] * Math.sin(t) + p[1] * Math.cos(t)]; }); };
var d30 = ES.partirCubierta(rot(30), 'dos_aguas').map(mira).sort(function (a, b) { return a - b; });
cerca('una casa girada 30°: un faldón mira 30° al este del sur', d30.filter(function (a) { return Math.abs(a) < 90; })[0], -30, 0.2);
cerca('y el otro, justo al contrario', Math.abs(d30.filter(function (a) { return Math.abs(a) > 90; })[0]), 150, 0.2);
// Un contorno que no es un rectángulo perfecto (una esquina metida): se respeta lo dibujado.
var raro = [[0, 0], [12, 0], [12, 8], [3, 8], [0, 6]];
var dr = ES.partirCubierta(raro, 'dos_aguas');
cerca('la suma de los dos faldones es la planta dibujada', areas(dr).reduce(function (a, b) { return a + b; }, 0), ES.areaPoligono(raro), 0.02);

titulo('cuatro aguas');
var cua = ES.partirCubierta(PLANTA, 'cuatro_aguas');
igual('cuatro faldones', cua.length, 4);
igual('uno a cada lado', nombres(cua), 'Este,Norte,Oeste,Sur');
igual('dos trapecios y dos triángulos', cua.map(function (x) { return x.pol.length; }).sort().join(), '3,3,4,4');
// Limas a 45°: testeros de 8 × 4 / 2 = 16 m²; faldones largos de (12 + 4) / 2 × 4 = 32 m².
igual('con sus superficies', areas(cua).sort(function (a, b) { return a - b; }).join(), '16,16,32,32');
cerca('que suman la planta', areas(cua).reduce(function (a, b) { return a + b; }, 0), 96);
igual('cada alero es el lado de fuera, entero', cua.map(function (x) { return Math.round(largoAlero(x)); }).sort(function (a, b) { return a - b; }).join(), '8,8,12,12');
igual('una planta cuadrada: cuatro triángulos iguales', areas(ES.partirCubierta([[0, 0], [8, 0], [8, 8], [0, 8]], 'cuatro_aguas')).join(), '16,16,16,16');
igual('dibujada con el lado largo de pie: la cumbrera sigue por el largo', areas(ES.partirCubierta([[0, 0], [8, 0], [8, 12], [0, 12]], 'cuatro_aguas')).sort(function (a, b) { return a - b; }).join(), '16,16,32,32');

/* ---------- en la app ---------- */
S.users = [{ id: 'u5', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e5' }, { id: 'u6', nombre: 'Pedro', rol: 'colaborador', activo: true, empId: 'e6' }];
V.user = { id: 'u5' };
render = function () {};
var avisos = [];
toast = function (m) { avisos.push(m); }; avisar = function (m) { avisos.push(m); };
var kk = ES.metrosPorGrado(39.57), geo = function (l) { return l.map(function (q) { return [39.57 + q[1] / kk.lat, 2.65 + q[0] / kk.lng]; }); };
var PANEL = { clave: 'p', marca: 'Solar Ejemplo', modelo: 'SE-540', wp: 540, largo_m: 1.762, ancho_m: 1.134, vmpp: 33.7, impp: 15.14, isc: 15.93, fuente: 'ficha de ejemplo' };
var E = esEstado();
E.cat = { paneles: [PANEL], panel_defecto: 'p', inversores: [], temperaturas: { minima: -10, celula_max: 70 }, perdidas_pct: 14, economia: { perfiles: [], precio_kwh_motor: 0.25 } };
esCargarCatalogo = function () {}; esPintarMapa = function () {}; esRefrescarLado = function () {};
var guardados = [], fallaGuardar = false;
visitasDB = { estudioSolar: function () { return Promise.resolve({}); }, guardarEstudio: function (f) { if (fallaGuardar) return Promise.reject(new Error('sin red')); guardados.push(f); return Promise.resolve({ id: f.id || 's9' }); },
  leerEstudio: function (id) { return Promise.resolve({ id: id, nombre: 'Casa Vidal', datos: { panel: 'p', faldones: [] } }); } };
A.cargarAgenda = function () { return Promise.resolve(); };
function nuevo() { esAbrirDatos(null); E.forma = null; E.sucio = false; }

titulo('la forma se elige antes de dibujar');
nuevo();
var lado = esLadoHTML();
comprueba('las cuatro formas, y «Un agua» de entrada', ['un_agua', 'dos_aguas', 'cuatro_aguas', 'plana'].every(function (k) { return lado.indexOf('data-a="es_forma" data-v="' + k + '"') > -1; }) && /class="chip on" data-a="es_forma" data-v="un_agua"/.test(lado));
comprueba('con un agua el botón sigue siendo «+ Dibujar faldón»', lado.indexOf('+ Dibujar faldón') > -1);
A.es('es_forma', { v: 'dos_aguas' });
lado = esLadoHTML();
comprueba('al elegir dos aguas: «+ Dibujar cubierta» y se explica que se dibuja el contorno entero', /class="chip on" data-a="es_forma" data-v="dos_aguas"/.test(lado) && lado.indexOf('+ Dibujar cubierta') > -1 && lado.indexOf('contorno entero del tejado') > -1);

titulo('dibujar a dos aguas');
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
igual('salen dos faldones de un solo dibujo', E.d.faldones.length, 2);
igual('uno al sur y otro al norte, sin tocar ningún alero', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).sort().join(), 'Norte,Sur');
igual('con sus nombres', E.d.faldones.map(function (f) { return f.nombre; }).join(), 'Faldón 1,Faldón 2');
comprueba('inclinados, con los valores de siempre', E.d.faldones.every(function (f) { return f.tipo === 'inclinada' && f.inclinacion === 25 && f.margen === 0.3; }));
comprueba('caben paneles en los dos', E.d.faldones.every(function (f) { return E.calc[f.id].n > 0; }));
comprueba('queda elegido el primero y el estudio por guardar', E.sel === E.d.faldones[0].id && E.sucio);
comprueba('se ofrece girar la cumbrera', esFaldonHTML(E.d.faldones[0], 0).indexOf('data-a="es_cumbrera"') > -1 && esFaldonHTML(E.d.faldones[0], 0).indexOf('cumbrera a lo largo') > -1);
E.d.faldones[0].inclinacion = 18;
A.es('es_cumbrera', {});
igual('al girarla: uno al este y otro al oeste', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).sort().join(), 'Este,Oeste');
igual('siguen siendo dos, con lo que se les había cambiado', E.d.faldones.length + '|' + E.d.faldones[0].inclinacion + '|' + E.d.faldones[0].nombre, '2|18|Faldón 1');
comprueba('y se puede volver a girar', esFaldonHTML(E.d.faldones[0], 0).indexOf('cumbrera a lo ancho') > -1);
// En cuanto se toca uno (se mueve una esquina), ya no se ofrece: rehacerlos tiraría el cambio.
var f0 = E.d.faldones[0], movido = f0.puntos.map(function (p, i) { return i ? p : [p[0] + 0.00001, p[1]]; });
ES_ESCUCHA.alEditar(f0.id, movido);
comprueba('con un faldón retocado ya no se ofrece girar', esFaldonHTML(E.d.faldones[0], 0).indexOf('es_cumbrera') < 0);
var antes = JSON.stringify(E.d.faldones);
A.es('es_cumbrera', {});
igual('y pedirlo no hace nada', JSON.stringify(E.d.faldones), antes);

titulo('las otras formas');
nuevo(); A.es('es_forma', { v: 'cuatro_aguas' });
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
igual('cuatro aguas: cuatro faldones, uno a cada lado', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).sort().join(), 'Este,Norte,Oeste,Sur');
comprueba('a cuatro aguas no se ofrece girar la cumbrera', esFaldonHTML(E.d.faldones[0], 0).indexOf('es_cumbrera') < 0);
nuevo(); A.es('es_forma', { v: 'plana' });
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
igual('plana: una cubierta, plana, con los paneles a 15° y tumbados', E.d.faldones.length + '|' + E.d.faldones[0].tipo + '|' + E.d.faldones[0].inclinacion + '|' + E.d.faldones[0].orientacion, '1|plana|15|horizontal');
nuevo();
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
igual('un agua: como siempre, un faldón inclinado al sur', E.d.faldones.length + '|' + E.d.faldones[0].tipo + '|' + E.d.faldones[0].azimut + '|' + (E.d.faldones[0].cub === undefined), '1|inclinada|0|true');
// Un obstáculo sigue yendo al faldón elegido, sea cual sea la forma puesta.
A.es('es_forma', { v: 'dos_aguas' });
ES_ESCUCHA.alDibujar('obstaculo', geo([[4, 2], [5, 2], [5, 3], [4, 3]]));
igual('un obstáculo no crea faldones', E.d.faldones.length + '|' + E.d.faldones[0].obstaculos.length, '1|1');

titulo('por medidas');
var M = MODULOS['estudio-solar.js'];
nuevo();
// Sin mapa en las pruebas: se monta lo mismo que hace «+ Por medidas» con el centro del mapa.
var porMedidas = function (forma, med) { return esFaldonesDe(M.rectangulo(med[0], med[1], 0).map(function (q) { return M.aGeo(q, [39.57, 2.65]); }), forma, false, 0); };
var pm = porMedidas('dos_aguas', [10, 8]);
comprueba('dos aguas: dos rectángulos de 10 × 4, a los que se les pueden escribir las medidas', pm.length === 2 && pm.every(function (f) { var o = M.centroDe(f.puntos), m = M.medidasRect(f.puntos.map(function (p) { return M.aLocal(p, o); }), f.alero); return m && Math.abs(m.largo - 10) < 0.01 && Math.abs(m.fondo - 4) < 0.01; }));
igual('cuatro aguas: cuatro faldones', porMedidas('cuatro_aguas', [10, 8]).length, 4);

titulo('el alero, por los faldones de al lado (V39.1)');
// «A dos aguas me sigue dando el alero en un lateral y la casa queda como una rampa»: dos faldones dibujados uno a uno
// que se tocan. La cumbrera va de sur a norte (x = 6): uno cae al oeste y otro al este; ninguno al sur.
var IZQ = [[0, 0], [6, 0], [6, 8], [0, 8]], DER = [[6, 0], [12, 0], [12, 8], [6, 8]];
igual('el lado que comparten es uno, el de la cumbrera, entero', JSON.stringify(ES.ladosCompartidos(IZQ, [DER])), JSON.stringify([{ lado: 1, largo: 8 }]));
igual('y el alero del de la izquierda, el de enfrente: mira al oeste', ES.nombreOrientacion(ES.azimutDeAlero(IZQ, ES.aleroPorVecinos(IZQ, [DER]))), 'Oeste');
igual('el de la derecha, al este', ES.nombreOrientacion(ES.azimutDeAlero(DER, ES.aleroPorVecinos(DER, [IZQ]))), 'Este');
igual('dibujado al revés (horario), lo mismo', ES.nombreOrientacion(ES.azimutDeAlero(IZQ.slice().reverse(), ES.aleroPorVecinos(IZQ.slice().reverse(), [DER]))), 'Oeste');
igual('un faldón solo no tiene vecinos', ES.aleroPorVecinos(IZQ, []), -1);
igual('ni cuenta uno que está separado (a 2 m)', ES.aleroPorVecinos(IZQ, [DER.map(function (q) { return [q[0] + 2, q[1]]; })]), -1);
igual('ni uno que solo se toca en una esquina', ES.aleroPorVecinos(IZQ, [[[6, 8], [12, 8], [12, 14], [6, 14]]]), -1);
igual('dibujados a ojo, con 30 cm de hueco entre los dos, se toman por vecinos', ES.nombreOrientacion(ES.azimutDeAlero(IZQ, ES.aleroPorVecinos(IZQ, [DER.map(function (q) { return [q[0] + 0.3, q[1]]; })]))), 'Oeste');
igual('con más hueco que eso (80 cm), no', ES.aleroPorVecinos(IZQ, [DER.map(function (q) { return [q[0] + 0.8, q[1]]; })]), -1);
// La casa de la captura: un contorno torcido y la cumbrera fuera del medio. Cada alero, el lado de fuera (el de 7,4 m), no el de abajo.
var CAP = function (l) { return l.map(function (q) { return [q[0] / 35, -q[1] / 35]; }); };
var C1 = CAP([[123, 484], [263, 436], [347, 688], [182, 737]]), C2 = CAP([[263, 436], [402, 380], [488, 655], [347, 688]]);
var largoDe = function (pol, i) { var a = pol[i], b = pol[(i + 1) % pol.length]; return Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 10) / 10; };
igual('de entrada (un agua) el alero era el lado de abajo, el de 4,9 m', largoDe(C1, ES.aleroDeAzimut(C1, 0)), 4.9);
igual('por el vecino: el lateral de fuera, de 7,4 m', largoDe(C1, ES.aleroPorVecinos(C1, [C2])), 7.4);
igual('y en el otro, el suyo, de 8,2 m', largoDe(C2, ES.aleroPorVecinos(C2, [C1])), 8.2);
// A cuatro aguas dibujada a mano: un trapecio comparte la cumbrera y las dos limas; le queda libre el alero.
var TRA = [[0, 0], [12, 0], [8, 4], [4, 4]], TRB = [[12, 8], [0, 8], [4, 4], [8, 4]], TE1 = [[0, 8], [0, 0], [4, 4]], TE2 = [[12, 0], [12, 8], [8, 4]];
igual('cuatro aguas a mano: el trapecio del sur mira al sur', ES.nombreOrientacion(ES.azimutDeAlero(TRA, ES.aleroPorVecinos(TRA, [TRB, TE1, TE2]))), 'Sur');
igual('y el testero del oeste, al oeste', ES.nombreOrientacion(ES.azimutDeAlero(TE1, ES.aleroPorVecinos(TE1, [TRA, TRB, TE2]))), 'Oeste');

nuevo(); avisos.length = 0;
ES_ESCUCHA.alDibujar('faldon', geo(IZQ));
igual('en la app, un faldón solo (un agua): el alero, al sur, como siempre', ES.nombreOrientacion(E.d.faldones[0].azimut), 'Sur');
ES_ESCUCHA.alDibujar('faldon', geo(DER));
igual('al dibujar el segundo pegado al primero: uno al oeste y otro al este', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).join(), 'Oeste,Este');
comprueba('se avisa, y no son una cubierta partida (no se ofrece girar la cumbrera)', avisos.some(function (m) { return /cumbrera donde se juntan/.test(m); }) && !E.d.faldones[0].cub && esFaldonHTML(E.d.faldones[0], 0).indexOf('es_cumbrera') < 0);
comprueba('caben paneles en los dos', E.d.faldones.every(function (f) { return E.calc[f.id].n > 0; }));
// Un tercero lejos no cambia nada de los dos primeros.
ES_ESCUCHA.alDibujar('faldon', geo(IZQ.map(function (q) { return [q[0] + 40, q[1]]; })));
igual('un tercero suelto, lejos: al sur, y los otros igual', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).join(), 'Oeste,Este,Sur');
// El alero elegido a mano se respeta al dibujar al lado…
nuevo();
ES_ESCUCHA.alDibujar('faldon', geo(IZQ));
ES_ESCUCHA.alAlero(E.d.faldones[0].id, 2);
igual('alero puesto a mano en el norte', ES.nombreOrientacion(E.d.faldones[0].azimut), 'Norte');
ES_ESCUCHA.alDibujar('faldon', geo(DER));
igual('al dibujar el vecino, el puesto a mano no se toca; el nuevo sí toma el suyo', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).join(), 'Norte,Este');
// …pero al elegir «Dos aguas» manda la forma.
avisos.length = 0; E.sucio = false;
A.es('es_forma', { v: 'dos_aguas' });
igual('al elegir «Dos aguas» con los dos ya dibujados: oeste y este', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).join(), 'Oeste,Este');
comprueba('se avisa y el estudio queda por guardar', avisos.length === 1 && /alero/.test(avisos[0]) && E.sucio);
// El caso de la captura: un estudio de antes, con los dos faldones mirando al sur («como una rampa»).
nuevo();
E.d.faldones = [IZQ, DER].map(function (pol, i) { return Object.assign({ id: 'v' + i, nombre: 'Faldón ' + (i + 1), puntos: geo(pol), alero: 0, azimut: 0, obstaculos: [], quitados: [], sueltos: [] }, ES_FALDON); });
E.sel = 'v0'; esRecalcular(); avisos.length = 0;
A.es('es_forma', { v: 'un_agua' });
igual('elegir «Un agua» no cambia lo dibujado', E.d.faldones.map(function (f) { return f.alero; }).join(), '0,0');
A.es('es_forma', { v: 'dos_aguas' });
igual('un estudio de antes con los dos al sur: al elegir «Dos aguas», oeste y este', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).join(), 'Oeste,Este');
igual('el aviso nombra los dos', avisos.join('|'), '2 faldones que se tocan: la cumbrera donde se juntan y cada alero en su borde');
avisos.length = 0;
A.es('es_forma', { v: 'dos_aguas' });
igual('elegirla otra vez ya no cambia ni avisa', E.d.faldones.map(function (f) { return ES.nombreOrientacion(f.azimut); }).join() + '|' + avisos.length, 'Oeste,Este|0');
// Una cubierta partida de un contorno (ya nace bien) y una plana no se tocan.
nuevo(); A.es('es_forma', { v: 'dos_aguas' });
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
var deAntes = E.d.faldones.map(function (f) { return f.alero + ':' + f.azimut; }).join();
A.es('es_forma', { v: 'cuatro_aguas' });
igual('los que salieron de partir un contorno se quedan como están', E.d.faldones.map(function (f) { return f.alero + ':' + f.azimut; }).join(), deAntes);
nuevo(); A.es('es_forma', { v: 'plana' });
ES_ESCUCHA.alDibujar('faldon', geo(IZQ)); ES_ESCUCHA.alDibujar('faldon', geo(DER));
A.es('es_forma', { v: 'dos_aguas' });
igual('dos cubiertas planas pegadas siguen mirando al sur', E.d.faldones.map(function (f) { return f.tipo + ':' + ES.nombreOrientacion(f.azimut); }).join(), 'plana:Sur,plana:Sur');
nuevo(); A.es('es_forma', { v: 'dos_aguas' });
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
comprueba('«Girar la cumbrera» está a la vista, como botón', /class="pill" data-a="es_cumbrera"[^>]*>Girar la cumbrera</.test(esFaldonHTML(E.d.faldones[0], 0)));
comprueba('la explicación de «Dos aguas» cuenta que vale para lo ya dibujado', esLadoHTML().indexOf('ya están dibujados y se tocan') > -1);

titulo('del estudio al presupuesto');
nuevo(); A.es('es_forma', { v: 'dos_aguas' });
ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
E.d.nombre = 'Casa Vidal'; E.d.cliente_id = 'c7'; E.d.cliente_nombre = 'Marga Vidal'; E.d.fases = 3;
var total = esTotales().n;
var dp = esDatosPresupuesto();
igual('fotovoltaica, con el motor, con los paneles del estudio y sus vatios', dp.cat + '|' + dp.libre + '|' + dp.paneles + '|' + dp.wp, 'solar|false|' + total + '|540');
igual('trifásico, cubierta inclinada, paneles en vertical y el cliente', dp.fases + '|' + dp.cubierta + '|' + dp.orientacion + '|' + dp.clienteId + '|' + dp.cliente, 'trifasico|teja_arabe|vertical|c7|Marga Vidal');
comprueba('sin inversor calculado no se pone marca: queda la del formulario', dp.inversor === undefined);
comprueba('sin consumo ni batería escritos, no se inventan', dp.consumo === undefined && dp.bateria === undefined);
E.d.eco.consumo = '4.800'; E.d.eco.bateria = '10';
dp = esDatosPresupuesto();
igual('con consumo y batería en la parte de ahorro, van también', dp.consumo + '|' + dp.bateria, '4800|10');
E.d.resultado = { firma: esFirma(), inversor: { marca: 'huawei', nombre: 'Inversor Ejemplo 8K' }, reparto: null };
igual('con el inversor ya elegido en el estudio, su marca', esDatosPresupuesto().inversor, 'huawei');
E.d.resultado.inversor.marca = 'otra';
comprueba('una marca que el presupuestador no lleva no se pasa', esDatosPresupuesto().inversor === undefined);
E.d.resultado.inversor.marca = 'huawei';
lado = esLadoHTML();
comprueba('el botón, con lo que se lleva', lado.indexOf('data-a="es_presupuesto"') > -1 && lado.indexOf('Crear el presupuesto con este estudio') > -1 && lado.indexOf(total + ' paneles de 540 Wp') > -1 && lado.indexOf('inversor Huawei') > -1 && lado.indexOf('para Marga Vidal') > -1);
V.user = { id: 'u6' };
comprueba('un colaborador no tiene el botón', esLadoHTML().indexOf('es_presupuesto') < 0);
V.user = { id: 'u5' };
fallaGuardar = true; avisos = [];
A.es('es_presupuesto', {}).then(function () {
  igual('si no se puede guardar el estudio, no se sale de él', V.view + '|' + !!E.d + '|' + /No se pudo guardar/.test(avisos.join()), 'estudio|true|true');
  fallaGuardar = false;
  return A.es('es_presupuesto', {});
}).then(function () {
  igual('se guarda el estudio antes de salir', guardados.length + '|' + guardados[0].nombre, '1|Casa Vidal');
  igual('y se abre el presupuesto nuevo', V.view + '|' + V.suelto.cat + '|' + V.suelto.paneles + '|' + V.suelto.wp + '|' + V.suelto.inversor + '|' + V.suelto.fases, 'presuNuevo|solar|' + total + '|540|huawei|trifasico');
  igual('con su cliente y apuntando al estudio', V.suelto.clienteId + '|' + V.suelto.cliente + '|' + V.suelto.estudio_id, 'c7|Marga Vidal|s9');
  igual('lo demás, como en un presupuesto nuevo cualquiera', V.suelto.anclaje + '|' + V.suelto.medio + '|' + V.suelto.aislada + '|' + V.presu.datos, 'lastre|escalera|false|null');
  var hp = vPresuNuevo();
  comprueba('la pantalla dice de qué estudio vienen los datos y deja volver a él', hp.indexOf('Datos del estudio solar «Casa Vidal»') > -1 && hp.indexOf('data-a="es_abrir" data-id="s9"') > -1);
  comprueba('y enseña los campos de fotovoltaica ya rellenos', hp.indexOf('data-k="paneles" value="' + total + '"') > -1 && hp.indexOf('data-k="wp" value="540"') > -1);
  igual('el estado que se guarda con el presupuesto lleva el estudio', presuEstadoApp(V.presu).suelto.estudio_id, 's9');
  A.presuNuevo();
  comprueba('un presupuesto nuevo normal no arrastra el aviso', vPresuNuevo().indexOf('Datos del estudio solar') < 0);
  // Todo plano: cubierta plana en el presupuesto.
  nuevo(); A.es('es_forma', { v: 'plana' });
  ES_ESCUCHA.alDibujar('faldon', geo(PLANTA));
  igual('una cubierta plana pasa como plana, con los paneles tumbados', esDatosPresupuesto().cubierta + '|' + esDatosPresupuesto().orientacion, 'plana_transitable|horizontal');
  resultado();
});
