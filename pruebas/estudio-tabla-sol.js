/* El estudio solar: la tabla de sol de reserva y el precio del kWh por defecto (V39.5).
 * Enzo, 23-12-2026: «empieza por la tabla de sol, el ahorro y los gráficos». PVGIS, de donde sale la producción,
 * estuvo caído ese día y el estudio se quedaba sin nada. Aquí, las cuentas del servidor (función estudio-solar):
 * el punto más cercano, la interpolación entre planos, la posición del sol y la forma del año. Datos inventados. */
load(RUTA_TMP + '/estudio-servidor.js');
var fn = read(RUTA_TMP + '/estudio-servidor.ts'), sql = read(RUTA_TMP + '/etapa158.sql');
function cerca(nombre, a, b, tol) { comprueba(nombre + ' (' + (Math.round(a * 100) / 100) + ' ≈ ' + b + ')', Math.abs(a - b) <= (tol == null ? 0.01 : tol)); }
function suma(l) { return l.reduce(function (a, b) { return a + b; }, 0); }
var doce = function (v) { var a = []; for (var i = 0; i < 12; i++) a.push(v); return a; };

titulo('el punto más cercano');
var PUNTOS = [{ punto: '39.6_2.8', lat: 39.6, lng: 2.8 }, { punto: '39.6_3.0', lat: 39.6, lng: 3.0 }, { punto: '39.0_1.4', lat: 39.0, lng: 1.4 }];
cerca('un grado de latitud son unos 111 km', ESTUDIO.solKm(39, 2.8, 40, 2.8), 111.2, 0.3);
cerca('y 0,2° de longitud a esta latitud, unos 17', ESTUDIO.solKm(39.6, 2.8, 39.6, 3.0), 17.1, 0.3);
var c = ESTUDIO.solCercano(PUNTOS, 39.62, 2.86);
igual('coge el de al lado', c.punto, '39.6_2.8');
comprueba('y dice a cuántos km queda', c.km > 4 && c.km < 7);
igual('entre dos, el que está más cerca', ESTUDIO.solCercano(PUNTOS, 39.6, 2.95).punto, '39.6_3.0');
comprueba('lejos de todos (Madrid), ninguno', ESTUDIO.solCercano(PUNTOS, 40.4, -3.7) === null);
comprueba('con la tabla vacía, ninguno', ESTUDIO.solCercano([], 39.6, 2.8) === null && ESTUDIO.solCercano(null, 39.6, 2.8) === null);
igual('el tope son 30 km', ESTUDIO.SOL_KM_MAX, 30);

titulo('entre dos planos de la rejilla');
var PL = { inc: [0, 30, 60], az: [-180, -90, 0, 90], mes: { '0_0': doce(100), '30_-180': doce(60), '30_-90': doce(110), '30_0': doce(130), '30_90': doce(110), '60_-180': doce(30), '60_-90': doce(90), '60_0': doce(120), '60_90': doce(90) } };
var p = ESTUDIO.solInterpolar(PL, 30, 0);
igual('en un plano de la rejilla, lo suyo', p.kwh_kwp + ' · ' + p.mensual[0], '1560 · 130');
igual('a medio camino entre dos orientaciones, la media', ESTUDIO.solInterpolar(PL, 30, 45).mensual[5], 120);
igual('a medio camino entre dos inclinaciones, la media', ESTUDIO.solInterpolar(PL, 45, 0).mensual[5], 125);
igual('en diagonal, entre los cuatro', ESTUDIO.solInterpolar(PL, 45, 45).mensual[5], 112.5);
igual('en horizontal la orientación da igual', ESTUDIO.solInterpolar(PL, 0, 77).kwh_kwp, 1200);
igual('entre horizontal e inclinado', ESTUDIO.solInterpolar(PL, 15, 0).mensual[0], 115);
igual('el norte cierra la vuelta: entre 90 y −180', ESTUDIO.solInterpolar(PL, 30, 135).mensual[0], 85);
igual('180 y −180 son lo mismo', ESTUDIO.solInterpolar(PL, 30, 180).mensual[0], 60);
igual('más inclinado que la rejilla: su extremo', ESTUDIO.solInterpolar(PL, 80, 0).mensual[0], 120);
comprueba('si falta un plano de los cuatro, no se inventa', ESTUDIO.solInterpolar({ inc: [0, 30], az: [0, 90], mes: { '0_0': doce(100), '30_0': doce(130) } }, 20, 45) === null);
comprueba('sin tabla, nada', ESTUDIO.solInterpolar(null, 30, 0) === null && ESTUDIO.solInterpolar({}, 30, 0) === null);

titulo('las pérdidas');
igual('con las mismas pérdidas, igual', ESTUDIO.solPerdidas(p, 14, 14).kwh_kwp, 1560);
cerca('la tabla al 14 % y el estudio al 10 %', ESTUDIO.solPerdidas(p, 14, 10).kwh_kwp, 1560 * 0.90 / 0.86, 1);
comprueba('sin dato, nada', ESTUDIO.solPerdidas(null, 14, 14) === null);

titulo('dónde está el sol (Palma)');
var LAT = 39.57, LNG = 2.65, G = 180 / Math.PI, hora = function (dia, h) { return (dia - 1) * 24 + h; };
// Mediodía solar en Palma: las 12:00 UTC menos 2,65° × 4 min = 11:49, más o menos la ecuación del tiempo.
var jun = ESTUDIO.solPosicion(LAT, LNG, hora(172, 11.85)), dic = ESTUDIO.solPosicion(LAT, LNG, hora(355, 11.8));
cerca('el 21 de junio a mediodía, a 73,9° de altura', jun.elev * G, 90 - LAT + 23.44, 0.6);
cerca('y al sur', jun.azim * G, 0, 3);
cerca('el 21 de diciembre a mediodía, a 27°', dic.elev * G, 90 - LAT - 23.44, 0.6);
comprueba('por la mañana, al este (azimut negativo)', ESTUDIO.solPosicion(LAT, LNG, hora(172, 7)).azim < -1);
comprueba('por la tarde, al oeste (positivo)', ESTUDIO.solPosicion(LAT, LNG, hora(172, 16)).azim > 1);
comprueba('de noche, bajo el horizonte', ESTUDIO.solPosicion(LAT, LNG, hora(172, 0)).sen < 0);
cerca('en el equinoccio sale casi por el este', ESTUDIO.solPosicion(LAT, LNG, hora(80, 6.2)).azim * G, -88, 6);

titulo('la forma del año en un plano inclinado');
// Un año de cielo despejado de mentira: directa y difusa según la altura del sol.
var DIR = [], DIF = [];
for (var k = 0; k < 8760; k++) { var s = ESTUDIO.solPosicion(LAT, LNG, k + 10 / 60); DIR.push(s.sen > 0 ? Math.round(800 * s.sen) : 0); DIF.push(s.sen > 0 ? Math.round(100 * s.sen) : 0); }
var plano = ESTUDIO.solHorario(DIR, DIF, LAT, LNG, 0, 0, 10), sur = ESTUDIO.solHorario(DIR, DIF, LAT, LNG, 30, 0, 10), este = ESTUDIO.solHorario(DIR, DIF, LAT, LNG, 30, -90, 10), oeste = ESTUDIO.solHorario(DIR, DIF, LAT, LNG, 30, 90, 10), norte = ESTUDIO.solHorario(DIR, DIF, LAT, LNG, 30, 180, 10);
igual('8760 horas', sur.length, 8760);
var d0 = hora(15, 0), medio = d0 + 12;
comprueba('en horizontal sale la directa más la difusa (con el sol por encima de 5°)', plano[medio] === DIR[medio] + DIF[medio]);
comprueba('en enero, a mediodía, el plano al sur recibe más que el horizontal', sur[medio] > plano[medio] * 1.3);
comprueba('y el que mira al norte, menos', norte[medio] < plano[medio] * 0.7);
var deDia = function (serie, dia, a, b) { var t = 0; for (var h = a; h < b; h++) t += serie[hora(dia, h)]; return t; };
comprueba('el plano al este recibe más por la mañana que por la tarde', deDia(este, 172, 5, 11) > deDia(este, 172, 12, 19) * 1.2);
comprueba('y el del oeste, al revés', deDia(oeste, 172, 12, 19) > deDia(oeste, 172, 5, 11) * 1.2);
cerca('este y oeste, en el año, casi lo mismo', suma(este) / suma(oeste), 1, 0.03);
comprueba('en el año, el sur a 30° recibe más que el horizontal', suma(sur) > suma(plano) * 1.05 && suma(sur) < suma(plano) * 1.35);
comprueba('de noche, nada', sur[d0 + 1] === 0 && sur[d0 + 23] === 0);
comprueba('con el sol rozando el horizonte no se dispara', Math.max.apply(null, sur) < 1300);
comprueba('si la serie no está entera, no se inventa', ESTUDIO.solHorario(DIR.slice(0, 100), DIF, LAT, LNG, 30, 0, 10) === null && ESTUDIO.solHorario(null, DIF, LAT, LNG, 30, 0, 10) === null);

titulo('la producción con la tabla');
var PANEL = { wp: 500 }, FALD = [{ id: 'a', nombre: 'Sur', n: 10, azimut: 0, inclinacion: 30 }, { id: 'b', nombre: 'Este', n: 4, azimut: -90, inclinacion: 30 }];
var rA = Object.assign(ESTUDIO.solInterpolar(PL, 30, 0), { horario: sur, origen: 'tabla', km: 6.2 }), rB = Object.assign(ESTUDIO.solInterpolar(PL, 30, -90), { horario: este, origen: 'tabla', km: 6.2 });
var P = ESTUDIO.produccion(FALD, PANEL, { a: rA, b: rB });
igual('los kWh salen de la tabla', P.kwh, 5 * 1560 + 2 * 1320);
igual('y dice de dónde y a cuántos km', P.origen + ' · ' + P.tabla_km, 'tabla · 6');
var P2 = ESTUDIO.produccion(FALD, PANEL, { a: { kwh_kwp: 1560, mensual: doce(130), origen: 'pvgis' }, b: { kwh_kwp: 1320, mensual: doce(110) } });
igual('con PVGIS, lo dice también', P2.origen + ' · ' + P2.tabla_km, 'pvgis · null');
igual('si un solo faldón sale de la tabla, cuenta como tabla', ESTUDIO.produccion(FALD, PANEL, { a: rA, b: { kwh_kwp: 1320, mensual: doce(110), origen: 'pvgis' } }).origen, 'tabla');
var H = ESTUDIO.produccionHoraria(FALD, PANEL, { a: rA, b: rB }, 2023);
comprueba('hora a hora, con la forma de la tabla', H && H.length === 8760);
var porMes = doce(0); H.forEach(function (v, h) { porMes[ESTUDIO.MES_DE_HORA[h]] += v; });
cerca('cada mes suma lo que dice la tabla de planos', porMes[0], 5 * 130 + 2 * 110, 0.5);
cerca('también en verano', porMes[6], 5 * 130 + 2 * 110, 0.5);
cerca('y el año entero', suma(H), P.kwh, 2);
comprueba('sin la forma de algún faldón, no hay balance', ESTUDIO.produccionHoraria(FALD, PANEL, { a: rA, b: Object.assign({}, rB, { horario: null }) }, 2023) === null);

titulo('el precio del kWh cuando no se escribe');
igual('en el modelo va como { valor, ud, origen }', ESTUDIO.precioRef({ precio_kwh: { valor: 0.31, ud: '€/kWh', origen: 'ejemplo' } }), 0.31);
igual('o como un número suelto', ESTUDIO.precioRef({ precio_kwh: 0.28 }), 0.28);
igual('si no está o no es un precio, 0', ESTUDIO.precioRef({}) + ESTUDIO.precioRef(null) + ESTUDIO.precioRef({ precio_kwh: { valor: 'x' } }) + ESTUDIO.precioRef({ precio_kwh: -1 }) + ESTUDIO.precioRef({ precio_kwh: 40 }), 0);
var BAL = { mensual: [] }; for (var m = 0; m < 12; m++) BAL.mensual.push({ prod: 500, cons: 400, auto: 200, exc: 300, red: 200 });
var eco = function (x) { return ESTUDIO.entradaEco(Object.assign({ consumo: 4800, coste: 6000, iva_pct: 0 }, x)); };
var conRef = ESTUDIO.ahorro(BAL, eco({}), 0.31), conSuyo = ESTUDIO.ahorro(BAL, eco({ precio: 0.2 }), 0.31);
igual('sin precio escrito se usa el del presupuestador, y se dice', conRef.precio + ' · ' + conRef.precio_de, '0.31 · presupuestador');
cerca('y el ahorro sale: 2.400 kWh aprovechados a 0,31 €', conRef.ahorro, 744, 0.01);
igual('con el precio de la factura, manda ése', conSuyo.precio + ' · ' + conSuyo.precio_de, '0.2 · factura');
comprueba('sin ninguno de los dos, no hay euros', ESTUDIO.ahorro(BAL, eco({}), 0) === null && ESTUDIO.ahorro(BAL, eco({})) === null);

titulo('la función: cuándo entra la tabla');
var iCache = fn.indexOf("await sb.from('pvgis_cache').select(conHoras"), iPvgis = fn.indexOf('base = esPvgisLeer(await pedir(esPvgisUrl('), iTabla = fn.indexOf('base = p ? esSolPerdidas(esSolInterpolar(p.planos, inc, az), p.perdidas_pct, ES_PERDIDAS_PCT) : null;');
comprueba('primero la caché, luego PVGIS y, si no contesta, la tabla', iCache > 0 && iPvgis > iCache && iTabla > iPvgis);
comprueba('lo que sale de la tabla no se apunta en la caché: la próxima vez se vuelve a pedir a PVGIS', fn.indexOf("if (base) await sb.from('pvgis_cache').upsert(") > 0 && fn.slice(iTabla, iTabla + 200).indexOf('upsert') < 0);
comprueba('la forma del año, de la radiación guardada si PVGIS no la da', fn.indexOf('horario = h ? esSolHorario(h.directa, h.difusa, p.lat, p.lng, inc, az, h.minuto) : null;') > 0);
comprueba('solo si es del mismo año que el balance', fn.indexOf('Number(data.anio) === ES_ANIO_METEO') > 0);
comprueba('la tabla se lee una vez por cálculo, no por faldón', fn.indexOf('const sol = tablaSol(sb, e.lat, e.lng);') > 0 && fn.indexOf('elPunto || (elPunto =') > 0);
comprueba('y la app se entera: aviso de que es una aproximación', fn.indexOf("else if (produccion.origen === 'tabla') avisos.push('PVGIS no contesta ahora: la producción sale de la tabla de sol guardada") > 0);
comprueba('si tampoco la tabla lo cubre, lo dice', fn.indexOf('y la tabla de sol guardada no cubre este punto') > 0);
comprueba('el precio del presupuestador solo se busca si no se ha escrito otro', fn.indexOf('const precioRef = e.eco.precio > 0 ? 0 : Number((await datosEconomia(sb)).precio_kwh_motor) || 0;') > 0);
comprueba('y el catálogo lo manda ya bien leído', fn.indexOf('const precio = esPrecioRef(modelo && modelo[0] && modelo[0].datos && modelo[0].datos.parametros);') > 0);

titulo('la base (sql/etapa158)');
comprueba('la tabla, un punto por fila', /create table if not exists public\.sol_tabla/.test(sql) && /punto\s+text primary key/.test(sql));
comprueba('con los planos y la radiación hora a hora', /planos\s+jsonb not null/.test(sql) && /directa\s+jsonb/.test(sql) && /difusa\s+jsonb/.test(sql));
comprueba('cerrada: solo entra la función', /enable row level security/.test(sql) && !/create policy/i.test(sql));

resultado();
