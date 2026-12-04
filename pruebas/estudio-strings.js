/* El estudio solar: los strings y la producción (función estudio-solar del servidor).
 * Cuántos paneles en serie admite un inversor con un panel, cómo se reparten los faldones
 * en sus seguidores y cómo se suma la producción de PVGIS. Los inversores de estas pruebas
 * son inventados, con números redondos; los de verdad se comprueban al final contra su ficha. */
load(RUTA_TMP + '/estudio-servidor.js');
function cerca(nombre, a, b, tol) { comprueba(nombre + ' (' + a + ' ≈ ' + b + ')', Math.abs(a - b) <= (tol == null ? 0.01 : tol)); }
var TRINA = ESTUDIO.PANELES['TSM-510NEG18R.28'];
// Un monofásico de dos seguidores (uno más grande) y un trifásico de dos iguales con dos entradas.
var MONO = { clave: 'mono', nombre: 'Mono 6', marca: 'x', kw: 6, fases: 1, vdc_max: 600, v_mpp_min: 65, v_mpp_max: 530, v_arranque: 80, wp_max: 9000,
  mppt: [{ entradas: 2, idc_max: 22, isc_max: 33 }, { entradas: 1, idc_max: 12, isc_max: 18 }] };
var TRI = { clave: 'tri', nombre: 'Tri 10', marca: 'x', kw: 10, fases: 3, vdc_max: 1000, v_mpp_min: 200, v_mpp_max: 850, v_arranque: 200, wp_max: 15000,
  mppt: [{ entradas: 2, idc_max: 30, isc_max: 40 }, { entradas: 2, idc_max: 30, isc_max: 40 }] };

titulo('el panel, en frío y en caliente');
var x = ESTUDIO.extremos(TRINA);
cerca('tensión en vacío a −10 °C: 40,6 × (1 + 0,24 % × 35)', x.voc_frio, 40.6 * 1.084, 1e-9);
cerca('máxima potencia con la célula a 70 °C: 33,7 × (1 − 0,29 % × 45)', x.vmpp_calor, 33.7 * (1 - 0.1305), 1e-9);
cerca('cortocircuito en caliente', x.isc_calor, 15.93 * 1.018, 1e-9);
igual('las temperaturas de la aislada', ESTUDIO.TEMPERATURAS.minima + '/' + ESTUDIO.TEMPERATURAS.celula_max, '-10/70');

titulo('cuántos en serie y en paralelo');
var lm = ESTUDIO.limites(TRINA, MONO);
igual('600 V / 44,01 V = 13 en serie como mucho', lm.serie_max, 13);
igual('y 3 como poco (65 V / 29,3 V)', lm.serie_min, 3);
igual('en el seguidor grande, dos en paralelo (33 A / 16,2 A)', lm.mppt[0].paralelo, 2);
igual('en el pequeño, uno', lm.mppt[1].paralelo, 1);
var lt = ESTUDIO.limites(TRINA, TRI);
igual('1.000 V: 22 en serie', lt.serie_max, 22);
igual('arranque a 200 V: 7 como poco', lt.serie_min, 7);
igual('un panel de 600 V de sistema no pasa de ahí', ESTUDIO.limites(Object.assign({}, TRINA, { v_sistema: 600 }), TRI).serie_max, 13);
igual('una sola entrada no admite dos strings aunque la corriente dé', ESTUDIO.limites(TRINA, { vdc_max: 600, mppt: [{ entradas: 1, isc_max: 40 }] }).mppt[0].paralelo, 1);

titulo('un faldón');
var r = ESTUDIO.reparto([{ id: 'a', nombre: 'Sur', n: 12 }], TRINA, MONO);
comprueba('12 paneles entran', r.ok && r.conectados === 12);
igual('en un solo string', r.strings.length, 1);
igual('de 12', r.strings[0].paneles, 12);
igual('en el seguidor 1', r.strings[0].mppt, 1);
cerca('tensión en vacío en frío del string', r.mppt[0].voc_frio, 12 * 40.6 * 1.084, 0.06);
igual('relación paneles / inversor', r.ratio, 1.02);
r = ESTUDIO.reparto([{ id: 'a', nombre: 'Sur', n: 20 }], TRINA, MONO);
comprueba('20 paneles: entran', r.ok);
igual('en dos strings', r.strings.length, 2);
igual('uno por seguidor, mejor que dos en paralelo', r.mppt[0].strings + '/' + r.mppt[1].strings, '1/1');
igual('parejos: 10 y 10', r.mppt[0].paneles + '+' + r.mppt[1].paneles, '10+10');
comprueba('el seguidor pequeño recorta (15,14 A en una entrada de 12 A)', r.mppt[1].recorta && r.avisos.some(function (a) { return /recorta/.test(a); }));
comprueba('y avisa de que pasan de la potencia de la ficha', r.avisos.some(function (a) { return /admite 9,00 kWp/.test(a); }));
r = ESTUDIO.reparto([{ id: 'a', nombre: 'Sur', n: 39 }], TRINA, MONO);
comprueba('39 paneles: 3 strings de 13', r.ok && r.strings.length === 3 && r.strings.every(function (s) { return s.paneles === 13; }));
igual('dos en paralelo en el grande, con su etiqueta', r.strings.map(function (s) { return s.etiqueta; }).join(' '), '1.1 1.2 2');
r = ESTUDIO.reparto([{ id: 'a', nombre: 'Sur', n: 41 }], TRINA, MONO);
comprueba('41 no entran', !r.ok);
igual('se conectan 39', r.conectados, 39);
comprueba('y lo dice', r.sobran === 2 && /2 de Sur/.test(r.avisos[0]));
r = ESTUDIO.reparto([{ id: 'a', nombre: 'Sur', n: 2 }], TRINA, MONO);
comprueba('2 paneles no llegan a la tensión mínima', !r.ok && r.conectados === 0);

titulo('varios faldones: cada seguidor, una orientación');
r = ESTUDIO.reparto([{ id: 'e', nombre: 'Este', n: 8 }, { id: 'o', nombre: 'Oeste', n: 9 }], TRINA, MONO);
comprueba('este y oeste entran', r.ok);
igual('cada uno en su seguidor', r.mppt.map(function (m) { return m.faldon + ':' + m.paneles; }).sort().join(' '), 'e:8 o:9');
r = ESTUDIO.reparto([{ id: 'e', n: 8 }, { id: 'o', n: 9 }, { id: 's', nombre: 'Sur', n: 6 }], TRINA, MONO);
comprueba('tres orientaciones en dos seguidores: no', !r.ok);
comprueba('y dice por qué', /3 orientaciones y este inversor tiene 2 seguidores/.test(r.avisos[0]));
igual('conecta las dos mayores', r.conectados, 17);
r = ESTUDIO.reparto([{ id: 's', nombre: 'Sur', n: 30 }, { id: 'o', nombre: 'Oeste', n: 14 }], TRINA, TRI);
comprueba('30 al sur y 14 al oeste en el trifásico', r.ok);
igual('el sur, dos strings de 15 en paralelo', r.mppt.filter(function (m) { return m.faldon === 's'; }).map(function (m) { return m.strings + '×' + m.paneles; }).join(), '2×15');
igual('el oeste, uno de 14', r.mppt.filter(function (m) { return m.faldon === 'o'; }).map(function (m) { return m.strings + '×' + m.paneles; }).join(), '1×14');
comprueba('un faldón sin paneles no cuenta', ESTUDIO.reparto([{ id: 's', n: 12 }, { id: 'v', n: 0 }], TRINA, MONO).ok);
igual('sin paneles, nada', ESTUDIO.reparto([], TRINA, MONO).total, 0);
var GRANDE = { clave: 'g', nombre: 'Grande', kw: 50, fases: 3, vdc_max: 1100, v_mpp_min: 200, v_arranque: 200, mppt: [1, 2, 3, 4, 5, 6, 7, 8].map(function () { return { entradas: 2, idc_max: 30, isc_max: 40 }; }) };
r = ESTUDIO.reparto([{ id: 'a', n: 120 }, { id: 'b', n: 60 }, { id: 'c', n: 37 }], TRINA, GRANDE);
comprueba('ocho seguidores y tres faldones: se resuelve y entra todo', r.ok && r.conectados === 217);

titulo('qué inversores sirven');
var c = ESTUDIO.candidatos([{ id: 'a', n: 20 }], TRINA, [TRI, MONO], {});
igual('salen los dos', c.length, 2);
igual('primero el más ajustado a los paneles (10,2 kWp)', c[0].clave, 'tri');
igual('solo monofásicos', ESTUDIO.candidatos([{ id: 'a', n: 20 }], TRINA, [TRI, MONO], { fases: 1 }).map(function (q) { return q.clave; }).join(), 'mono');
igual('los que no conectan todo, al final', ESTUDIO.candidatos([{ id: 'a', n: 41 }], TRINA, [MONO, TRI], {}).map(function (q) { return q.clave + (q.ok ? '' : '!'); }).join(), 'tri,mono!');

titulo('lo que llega de la app');
var e = ESTUDIO.entrada({ lat: 39.57, lng: 2.65, panel: 'TSM-510NEG18R.28', faldones: [{ id: 'a', n: '12', azimut: 270, inclinacion: 24.6 }], fases: 3 });
igual('el azimut se lleva a −180…180', e.faldones[0].azimut, -90);
igual('la inclinación, a grados enteros', e.faldones[0].inclinacion, 25);
igual('las fases', e.fases, 3);
function falla(b) { try { ESTUDIO.entrada(b); return ''; } catch (err) { return String(err.message); } }
comprueba('sin coordenadas, no', /coordenadas/.test(falla({ faldones: [{ n: 1 }] })));
comprueba('sin faldones, no', /ningún faldón/.test(falla({ lat: 39, lng: 2, faldones: [] })));
comprueba('inclinación imposible, no', /Inclinación/.test(falla({ lat: 39, lng: 2, faldones: [{ n: 4, inclinacion: 120 }] })));

titulo('PVGIS');
igual('la clave de la caché, con las coordenadas a 3 decimales', ESTUDIO.pvgisClave(39.56961, 2.65021, 25, -45, 14), '39.570_2.650_25_-45_14');
comprueba('la dirección que se pide', /api\/v5_3\/PVcalc\?lat=39\.570&lon=2\.650&peakpower=1&loss=14&angle=25&aspect=-45&outputformat=json$/.test(ESTUDIO.pvgisUrl(39.56961, 2.65021, 25, -45, 14)));
var meses = []; for (var i = 12; i >= 1; i--) meses.push({ month: i, E_m: 100 + i });
var leido = ESTUDIO.pvgisLeer({ outputs: { totals: { fixed: { E_y: 1612.34 } }, monthly: { fixed: meses } } });
igual('lo anual', leido.kwh_kwp, 1612.3);
igual('los meses, en orden', leido.mensual[0] + '…' + leido.mensual[11], '101…112');
igual('una respuesta sin datos no vale', ESTUDIO.pvgisLeer({ outputs: {} }), null);
var pr = ESTUDIO.produccion([{ id: 'a', nombre: 'Sur', n: 10, azimut: 0, inclinacion: 25 }, { id: 'b', nombre: 'Este', n: 10, azimut: -90, inclinacion: 25 }], TRINA,
  { a: { kwh_kwp: 1600, mensual: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }, b: { kwh_kwp: 1300, mensual: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] } });
igual('5,1 kWp × 1.600 + 5,1 kWp × 1.300', pr.kwh, 14790);
igual('la media por kWp', pr.kwh_kwp, 1450);
igual('enero: 5,1 × 1 + 5,1 × 1', pr.mensual[0], 10);
var pr2 = ESTUDIO.produccion([{ id: 'a', n: 10 }, { id: 'b', n: 10 }], TRINA, { a: { kwh_kwp: 1600, mensual: null } });
comprueba('si falta un faldón no se da un total a medias', pr2.kwh === null && !pr2.completa);

titulo('la función, por dentro');
var TS = read(RUTA_TMP + '/estudio-servidor.ts');
comprueba('solo presupuestos y Administración', /\['presupuestos', 'admin'\]\.includes\(String\(yo\.rol\)\)/.test(TS));
comprueba('la producción se guarda en la caché', /from\('pvgis_cache'\)\.upsert/.test(TS));
comprueba('cada panel con su ficha', Object.keys(ESTUDIO.PANELES).every(function (k) { return /ficha/.test(ESTUDIO.PANELES[k].fuente); }));
comprueba('el panel de 510 mide 1,961 × 1,134 m', TRINA.largo_m === 1.961 && TRINA.ancho_m === 1.134);
resultado();
