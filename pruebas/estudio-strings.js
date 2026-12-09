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

titulo('dos en paralelo, al seguidor que los aguanta');
// Seguidores distintos (como el Huawei de 50 kW): si hay que poner dos strings juntos, en el de más corriente.
var DESIGUAL = { clave: 'd', nombre: 'Desigual', kw: 30, fases: 3, vdc_max: 1100, v_mpp_min: 200, v_arranque: 200, mppt: [{ entradas: 2, idc_max: 30, isc_max: 40 }, { entradas: 2, idc_max: 33, isc_max: 44 }] };
r = ESTUDIO.reparto([{ id: 'a', n: 60 }], TRINA, DESIGUAL);
igual('tres strings de 20: uno en el de 30 A y dos en el de 33 A', r.mppt.map(function (m) { return m.strings + '×' + m.paneles; }).join(' '), '1×20 2×20');
comprueba('y así no recorta (2 × 15,14 A = 30,28 A)', !r.mppt.some(function (m) { return m.recorta; }));

titulo('los inversores cargados, contra su ficha');
var INV = ESTUDIO.INVERSORES, inv = function (k) { return INV.filter(function (i) { return i.clave === k; })[0]; };
var unicos = function (l) { return l.filter(function (v, i) { return l.indexOf(v) === i; }).length; };
var DE_STRINGS = INV.filter(function (i) { return i.tipo !== 'micro'; }), MICROS = INV.filter(function (i) { return i.tipo === 'micro'; });
comprueba('cada uno con su tensión, sus seguidores, su referencia del catálogo y su ficha', DE_STRINGS.every(function (i) { return i.kw > 0 && (i.fases === 1 || i.fases === 3) && i.vdc_max > 0 && i.mppt && i.mppt.length && i.refs && i.refs.length && /\S/.test(i.fuente || ''); }));
comprueba('y cada micro con su potencia, su entrada, sus ramales, su referencia y su ficha', MICROS.length === 5 && MICROS.every(function (i) { return i.va > 0 && i.p_dc_max > i.va && i.vdc_max > 0 && i.v_mpp_min < i.v_mpp_max && i.idc_max > 0 && i.isc_modulo === 20 && i.i_ca > 0 && i.ramal.length === 2 && i.ramal[1] === 3 * i.ramal[0] && i.cable.length === 2 && i.refs.length && /p\. 2/.test(i.fuente); }));
igual('sin claves repetidas', unicos(INV.map(function (i) { return i.clave; })), INV.length);
igual('ni referencias repetidas', unicos([].concat.apply([], INV.map(function (i) { return i.refs; }))), [].concat.apply([], INV.map(function (i) { return i.refs; })).length);
var HW = INV.filter(function (i) { return i.marca === 'huawei'; });
igual('los 24 Huawei del catálogo, con su referencia', HW.map(function (i) { return i.refs.join('+').replace('FV-HUAWEI-SUN2000-', ''); }).join(' '),
  '3K-LB0 3.68K-LB0 4K-LB0 4.6K-LB0 5K-LB0 6K-LB0 8K-LC0 10K-LC0 5K-MAP0 6K-MAP0 8K-MAP0 10K-MAP0 12K-MAP0 12K-MB0 15K-MB0 17K-MB0 20K-MB0 25K-MB0 3KTL-M1-HIGH-CURRENT-VERSION 8KTL-M1-HIGH-CURRENT-VERSION 10KTL-M1-HIGH-CURRENT-VERSION 30K-MC0 40K-MC0 50K-MC0');
comprueba('en Huawei, cada seguidor con sus amperios y su cortocircuito', HW.every(function (i) { return i.mppt.every(function (m) { return m.entradas >= 1 && m.idc_max > 0 && m.isc_max >= m.idc_max; }); }));
comprueba('Huawei no lleva el factor de Fronius: se compara con el cortocircuito en caliente', HW.every(function (i) { return !i.isc_factor; }));
comprueba('la potencia FV de la ficha, por encima de la nominal (el MC0 no la da)', HW.every(function (i) { return /MC0/.test(i.nombre) ? i.wp_max === null : i.wp_max >= i.kw * 1000; }));
comprueba('híbridos todos menos el MC0', HW.every(function (i) { return i.hibrido === !/MC0/.test(i.nombre); }));
var h = inv('huawei-sun2000-6k-lb0');
igual('6K-LB0: monofásico, 600 V, de 40 a 560 V, arranca a 50 V', [h.fases, h.vdc_max, h.v_mpp_min, h.v_mpp_max, h.v_arranque].join(' '), '1 600 40 560 50');
igual('dos seguidores de una entrada, 16 A y 20 A de cortocircuito', h.mppt.map(function (m) { return m.entradas + '/' + m.idc_max + '/' + m.isc_max; }).join(' '), '1/16/20 1/16/20');
igual('admite 9 kWp', h.wp_max, 9000);
r = ESTUDIO.reparto([{ id: 'a', nombre: 'Sur', n: 14 }], TRINA, h);
comprueba('14 paneles de 510: dos strings de 7, sin avisos', r.ok && r.mppt.map(function (m) { return m.strings + '×' + m.paneles; }).join(' ') === '1×7 1×7' && !r.avisos.length);
igual('de 2 a 13 por string', r.serie_min + '-' + r.serie_max, '2-13');
igual('el LC0 de 10 kW tiene tres seguidores', inv('huawei-sun2000-10k-lc0').mppt.length, 3);
h = inv('huawei-sun2000-10k-map0');
igual('10K-MAP0: trifásico, 1.100 V, de 160 a 1.000 V, 18 kWp', [h.fases, h.vdc_max, h.v_mpp_min, h.v_mpp_max, h.wp_max].join(' '), '3 1100 160 1000 18000');
igual('con el panel de 510, de 6 a 24 por string', ESTUDIO.limites(TRINA, h).serie_min + '-' + ESTUDIO.limites(TRINA, h).serie_max, '6-24');
h = inv('huawei-sun2000-20k-mb0');
igual('20K-MB0: dos seguidores de dos entradas, 30 A y 40 A', h.mppt.map(function (m) { return m.entradas + '/' + m.idc_max + '/' + m.isc_max; }).join(' '), '2/30/40 2/30/40');
igual('caben dos strings en paralelo por seguidor', ESTUDIO.limites(TRINA, h).mppt[0].paralelo, 2);
h = inv('huawei-sun2000-10ktl-m1');
igual('10KTL-M1: 13,5 A por seguidor y arranque a 200 V', h.mppt[0].idc_max + ' ' + h.v_arranque + ' ' + h.v_mpp_min + ' ' + h.v_mpp_max, '13.5 200 140 980');
r = ESTUDIO.reparto([{ id: 'a', n: 20 }], TRINA, h);
comprueba('con el panel de 510 (15,14 A) entra, pero recorta corriente y lo dice', r.ok && r.mppt[0].recorta && r.avisos.some(function (a) { return /recorta/.test(a); }));
h = inv('huawei-sun2000-50k-mc0');
igual('50K-MC0: cuatro seguidores, los del centro con más corriente', h.mppt.map(function (m) { return m.idc_max + '/' + m.isc_max; }).join(' '), '30/40 33/44 33/44 30/40');
r = ESTUDIO.reparto([{ id: 'a', n: 100 }], TRINA, h);
comprueba('100 paneles: cinco strings de 20, los dos juntos en un seguidor de 33 A, sin recortar', r.ok && r.strings.length === 5 && !r.mppt.some(function (m) { return m.recorta; }) && r.mppt.filter(function (m) { return m.strings === 2; })[0].idc_max === 33);
igual('30K-MC0: 27 A por seguidor', inv('huawei-sun2000-30k-mc0').mppt.map(function (m) { return m.idc_max; }).join(' '), '27 27 27 27');
var cq = ESTUDIO.candidatos([{ id: 'a', n: 14 }], TRINA, INV, { fases: 1 });
comprueba('para 14 paneles en monofásico salen las dos marcas', cq.some(function (q) { return q.marca === 'huawei' && q.ok; }) && cq.some(function (q) { return q.marca === 'fronius' && q.ok; }));
igual('y con el filtro, solo Huawei', unicos(ESTUDIO.candidatos([{ id: 'a', n: 14 }], TRINA, INV, { fases: 1, marca: 'huawei' }).map(function (q) { return q.marca; })), 1);

titulo('Deye: los híbridos del catálogo, contra su ficha');
var DY = INV.filter(function (i) { return i.marca === 'deye'; });
igual('17 de los 18 del catálogo (el SUN-80K-SG01HP3-EU-BM4 no tiene ficha de Deye)', DY.length, 17);
comprueba('ninguno es el de 80 kW', !DY.some(function (i) { return /80K/.test(i.clave.toUpperCase()); }));
comprueba('todos híbridos, con la referencia del catálogo', DY.every(function (i) { return i.hibrido && /^FV-DEYE-SUN-/.test(i.refs[0]); }));
comprueba('la potencia FV de la ficha («Max. PV access power») es el doble de la nominal', DY.every(function (i) { return i.wp_max === i.kw * 2000; }));
var d = inv('deye-sun-5k-sg05lp1-eu-am2-p');
igual('5K-SG05LP1: monofásico, 500 V, arranque 125 V, de 150 a 425 V', [d.fases, d.vdc_max, d.v_arranque, d.v_mpp_min, d.v_mpp_max].join(' '), '1 500 125 150 425');
igual('dos seguidores de una entrada, 18 A y 27 A de cortocircuito', d.mppt.map(function (m) { return m.entradas + '/' + m.idc_max + '/' + m.isc_max; }).join(' '), '1/18/27 1/18/27');
lim = ESTUDIO.limites(TRINA, d, ESTUDIO.TEMPERATURAS);
igual('con el panel de 510, de 6 a 11 por string (150 V / 29,3 V en caliente; 500 V / 44,0 V en frío)', lim.serie_min + '-' + lim.serie_max, '6-11');
r = ESTUDIO.reparto([{ id: 'A', nombre: 'Sur', n: 16 }], TRINA, d, ESTUDIO.TEMPERATURAS);
igual('16 paneles: dos strings de 8, uno por seguidor', r.mppt.map(function (m) { return m.strings + '×' + m.paneles; }).join(' '), '1×8 1×8');
d = inv('deye-sun-8k-sg05lp1-eu-am2-p');
igual('8K-SG05LP1: dos seguidores de dos entradas, 32 A y 48 A', d.mppt.map(function (m) { return m.entradas + '/' + m.idc_max + '/' + m.isc_max; }).join(' '), '2/32/48 2/32/48');
igual('caben dos strings en paralelo por seguidor (48 A / 16,2 A)', ESTUDIO.limites(TRINA, d, ESTUDIO.TEMPERATURAS).mppt[0].paralelo, 2);
d = inv('deye-sun-10k-sg05lp3-eu-sm2');
igual('10K-SG05LP3: trifásico, 800 V, de 200 a 650 V, 26 A por seguidor', [d.fases, d.vdc_max, d.v_mpp_min, d.v_mpp_max, d.mppt[0].idc_max].join(' '), '3 800 200 650 26');
r = ESTUDIO.reparto([{ id: 'A', nombre: 'Sur', n: 60 }], TRINA, d, ESTUDIO.TEMPERATURAS);
comprueba('con dos strings en paralelo (30,28 A) pasa de los 26 A y lo dice', r.mppt.some(function (m) { return m.recorta; }) && r.avisos.some(function (a) { return /recorta corriente/.test(a); }));
igual('los de 15 y 20 kW empiezan a 160 V', inv('deye-sun-15k-sg05lp3-eu-sm2').v_mpp_min + ' ' + inv('deye-sun-20k-sg05lp3-eu-sm2').v_mpp_min, '160 160');
d = inv('deye-sun-50k-sg01hp3-eu-bm4');
igual('50K-SG01HP3: 1.000 V, arranque 180 V, cuatro seguidores de 36 A y 55 A', [d.vdc_max, d.v_arranque, d.mppt.length, d.mppt[0].idc_max, d.mppt[0].isc_max].join(' '), '1000 180 4 36 55');
d = inv('deye-sun-100k-sg02hp3-eu-gm10');
igual('100K-SG02HP3: diez seguidores de dos entradas, 42 A y 63 A', d.mppt.length + ' ' + d.mppt[0].entradas + ' ' + d.mppt[0].idc_max + ' ' + d.mppt[0].isc_max, '10 2 42 63');
var doce = []; for (var q = 0; q < 12; q++) doce.push({ id: 'F' + q, nombre: 'F' + q, n: 30, azimut: q * 15 - 90, inclinacion: 20 });
var t0 = Date.now(); r = ESTUDIO.reparto(doce, TRINA, d, ESTUDIO.TEMPERATURAS);
comprueba('con doce faldones no se queda pensando (menos de medio segundo)', Date.now() - t0 < 500);
igual('y conecta diez de los doce: un faldón por seguidor', r.conectados + ' ' + r.sobran, '300 60');

titulo('Enphase: un micro por panel');
var m8 = inv('enphase-iq8ac');
igual('IQ 8AC: 360 W, 530 W de entrada, 60 V, de 28 a 45 V, 14 A, 1,59 A de salida', [m8.va, m8.p_dc_max, m8.vdc_max, m8.v_mpp_min, m8.v_mpp_max, m8.idc_max, m8.i_ca].join(' '), '360 530 60 28 45 14 1.59');
igual('11 por circuito de 20 A en monofásico y 33 en trifásico; 8 y 18 por tramo de cable', m8.ramal.join('/') + ' ' + m8.cable.join('/'), '11/33 8/18');
igual('IQ 8HC: 380 W, de 29,5 a 45 V, 10/30', [inv('enphase-iq8hc').va, inv('enphase-iq8hc').v_mpp_min, inv('enphase-iq8hc').ramal.join('/')].join(' '), '380 29.5 10/30');
igual('IQ 8P: 475 W, 65 V, de 36 a 55 V, 8/24', [inv('enphase-iq8p').va, inv('enphase-iq8p').vdc_max, inv('enphase-iq8p').v_mpp_min, inv('enphase-iq8p').v_mpp_max, inv('enphase-iq8p').ramal.join('/')].join(' '), '475 65 36 55 8/24');
igual('IQ 9N: 427 W, 600 W de entrada, 16 A, arranque a 21 V, 8/24 (lo de la ficha)', [inv('enphase-iq9n').va, inv('enphase-iq9n').p_dc_max, inv('enphase-iq9n').idc_max, inv('enphase-iq9n').v_arranque, inv('enphase-iq9n').ramal.join('/')].join(' '), '427 600 16 21 8/24');
igual('IQ 7+: 290 W, 440 W de entrada, 12 A, 12/36', [inv('enphase-iq7plus').va, inv('enphase-iq7plus').p_dc_max, inv('enphase-iq7plus').idc_max, inv('enphase-iq7plus').ramal.join('/')].join(' '), '290 440 12 12/36');
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 14 }, { id: 'B', nombre: 'Este', n: 9 }], TRINA, m8, ESTUDIO.TEMPERATURAS, null);
comprueba('23 paneles de 510 con IQ 8AC: valen y entran todos', r.ok && r.conectados === 23 && r.unidades === 23 && r.tipo === 'micro');
cerca('potencia de salida: 23 × 360 W', r.kw_ca, 8.28);
cerca('panel / micro: 510 / 360', r.ratio, 1.42);
igual('tres ramales parejos (11 como mucho): 8, 8 y 7', r.ramales.map(function (x) { return x.n; }).join(' '), '8 8 7');
cerca('8 micros dan 8 × 1,59 A', r.ramales[0].i_ca, 12.72);
igual('el segundo ramal acaba el faldón sur y empieza el este', r.ramales[1].faldones.map(function (x) { return x.nombre + ' ' + x.n; }).join(', '), 'Sur 6, Este 2');
igual('para pintarlos: un trozo por ramal y faldón, con el mismo color si es el mismo ramal', r.strings.map(function (x) { return x.etiqueta + ':' + x.faldon + ':' + x.paneles + ':' + x.grupo; }).join(' '), 'R1:A:8:0 R2:A:6:1 R2:B:2:1 R3:B:7:2');
comprueba('avisa de que el panel da más corriente (15,1 A) de la que aprovecha la entrada (14 A)', r.avisos.length === 1 && /15,1 A/.test(r.avisos[0]) && /14 A/.test(r.avisos[0]));
comprueba('y dice que se ha contado en monofásico sin que nadie lo pidiera', r.fases === 1 && r.fases_supuestas === true);
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 23 }], TRINA, m8, ESTUDIO.TEMPERATURAS, 3);
igual('en trifásico caben los 23 en un circuito (33)', r.ramales.length + ' ' + r.ramal_max + ' ' + r.fases, '1 33 3');
cerca('y por fase van 8 micros como mucho: 8 × 1,59 A', r.ramales[0].i_ca, 12.72);
comprueba('con más de 18 en el ramal, dice que el cable se alimenta por el centro', r.avisos.some(function (a) { return /por el centro/.test(a) && /18/.test(a); }));
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 10 }], TRINA, inv('enphase-iq8p'), ESTUDIO.TEMPERATURAS, 1);
comprueba('el IQ 8P no encaja con el panel de 510: trabaja a 33,7 V y el micro empieza en 36 V', !r.ok && r.sobran === 10 && /33,7 V/.test(r.avisos[0]) && /36/.test(r.avisos[0]));
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 10 }], TRINA, inv('enphase-iq8hc'), ESTUDIO.TEMPERATURAS, 1);
comprueba('el IQ 8HC vale, y avisa de que en caliente (29,3 V) baja de su rango (29,5 V)', r.ok && r.avisos.some(function (a) { return /29,3 V/.test(a) && /29,5 V/.test(a); }));
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 10 }], TRINA, inv('enphase-iq7plus'), ESTUDIO.TEMPERATURAS, 1);
comprueba('el IQ 7+ vale, pero el panel (510 Wp) pasa de sus 440 W de entrada y lo dice', r.ok && r.avisos.some(function (a) { return /440 W/.test(a); }));
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 10 }], TRINA, inv('enphase-iq9n'), ESTUDIO.TEMPERATURAS, 1);
igual('el IQ 9N (16 A de entrada) lo lleva sin avisos, en dos ramales de 5', r.avisos.length + ' ' + r.ramales.map(function (x) { return x.n; }).join('+'), '0 5+5');
var frio = { voc: 58, vmpp: 40, isc: 14, impp: 13, coef_voc: -0.25, coef_pmax: -0.3, coef_isc: 0.04, wp: 500 };
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 4 }], frio, m8, ESTUDIO.TEMPERATURAS, 1);
comprueba('un panel que en frío pasa de 60 V no vale (58 V × 1,0875 = 63,1 V)', !r.ok && /63,1 V/.test(r.avisos[0]));
r = ESTUDIO.repartoMicro([{ id: 'A', nombre: 'Sur', n: 4 }], { voc: 40, vmpp: 33, isc: 21, impp: 19, coef_voc: -0.25, coef_pmax: -0.3, coef_isc: 0.04, wp: 500 }, m8, ESTUDIO.TEMPERATURAS, 1);
comprueba('ni uno con más de 20 A de cortocircuito', !r.ok && /cortocircuito/.test(r.avisos[0]));
var c = ESTUDIO.candidatos([{ id: 'A', nombre: 'Sur', n: 16 }], TRINA, INV, { fases: 3 }, ESTUDIO.TEMPERATURAS);
comprueba('con el filtro de trifásico los micros siguen saliendo (valen para una fase o para tres)', c.filter(function (x) { return x.tipo === 'micro'; }).length === 5);
var c8 = c.filter(function (x) { return x.clave === 'enphase-iq8ac'; })[0];
igual('y en la lista van con sus micros, su potencia y sus ramales', [c8.unidades, c8.kw, c8.n_ramales, c8.fases, c8.ok, c8.supera].join(' '), '16 5.76 1 3 true false');
comprueba('el IQ 7+ sale como «panel grande para el micro» y el IQ 8P como que no vale', c.filter(function (x) { return x.clave === 'enphase-iq7plus'; })[0].supera && !c.filter(function (x) { return x.clave === 'enphase-iq8p'; })[0].ok);
c = ESTUDIO.candidatos([{ id: 'A', nombre: 'Sur', n: 16 }], TRINA, INV, { marca: 'enphase' }, ESTUDIO.TEMPERATURAS);
igual('con el filtro de marca, solo Enphase', c.length + ' ' + c.every(function (x) { return x.marca === 'enphase'; }), '5 true');

titulo('la función, por dentro');
var TS = read(RUTA_TMP + '/estudio-servidor.ts');
comprueba('solo presupuestos y Administración', /\['presupuestos', 'admin'\]\.includes\(String\(yo\.rol\)\)/.test(TS));
comprueba('la producción se guarda en la caché', /from\('pvgis_cache'\)\.upsert/.test(TS));
comprueba('cada panel con su ficha', Object.keys(ESTUDIO.PANELES).every(function (k) { return /ficha/.test(ESTUDIO.PANELES[k].fuente); }));
comprueba('el panel de 510 mide 1,961 × 1,134 m', TRINA.largo_m === 1.961 && TRINA.ancho_m === 1.134);
var APP = read(RUTA_TMP + '/app.js');
comprueba('y no enseña de entrada el inversor con más del doble de potencia que los paneles', APP.indexOf('const sobra = (c) => c.ok && !c.supera && c.ratio != null && c.ratio < 0.5;') > 0 && APP.indexOf('cand.filter((c) => c.ok && !c.supera && !sobra(c))') > 0);
comprueba('la app deja mirar una sola marca', APP.indexOf('data-a="es_marca"') > 0 && APP.indexOf("if (a === 'es_marca') { E.marca = d.m || ''; return esRefrescarLado(); }") > 0);
resultado();
