/* El estudio solar: consumo, autoconsumo, ahorro y amortización (función estudio-solar del servidor).
 * El balance va hora a hora, las 8760 del año en hora oficial. Aquí los perfiles y las series
 * son inventados, con números redondos, para poder hacer la cuenta a mano. */
load(RUTA_TMP + '/estudio-servidor.js');
function cerca(nombre, a, b, tol) { comprueba(nombre + ' (' + a + ' ≈ ' + b + ')', Math.abs(a - b) <= (tol == null ? 0.01 : tol)); }
function suma(l) { return l.reduce(function (a, b) { return a + b; }, 0); }
function lleno(v) { var a = []; for (var i = 0; i < 8760; i++) a.push(typeof v === 'function' ? v(i % 24, Math.floor(i / 24), i) : v); return a; }
var DIAS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

titulo('el cambio de hora');
var v23 = ESTUDIO.verano(2023), v26 = ESTUDIO.verano(2026);
// 26-3-2023 es el día 85 del año (31 + 28 + 26): a la 1:00 UTC son 84 × 24 + 1 horas desde el 1 de enero.
igual('2023: empieza el 26 de marzo a la 1:00 UTC', v23[0], 84 * 24 + 1);
igual('2023: acaba el 29 de octubre a la 1:00 UTC', v23[1], (31 + 28 + 31 + 30 + 31 + 30 + 31 + 31 + 30 + 28) * 24 + 1);
igual('2026: empieza el 29 de marzo', v26[0], 87 * 24 + 1);
igual('2026: acaba el 25 de octubre', v26[1], (31 + 28 + 31 + 30 + 31 + 30 + 31 + 31 + 30 + 24) * 24 + 1);
// Un pico a las 11:00 UTC: en enero son las 12 oficiales, en julio las 13.
var pico = lleno(function (h) { return h === 11 ? 100 : 0; }), ofi = ESTUDIO.horaOficial(pico, 2023);
igual('en invierno, las 11 UTC son las 12', ofi[10 * 24 + 12], 100);
igual('y a las 11 oficiales no hay nada', ofi[10 * 24 + 11], 0);
igual('en verano, las 11 UTC son las 13', ofi[190 * 24 + 13], 100);
igual('no se pierde nada al pasar de hora', suma(ofi), suma(pico));
igual('cada hora sabe de qué mes es: la última de enero', ESTUDIO.MES_DE_HORA[31 * 24 - 1], 0);
igual('y la primera de febrero', ESTUDIO.MES_DE_HORA[31 * 24], 1);
igual('son 8760', ESTUDIO.MES_DE_HORA.length, 8760);

titulo('la producción hora a hora');
var PANEL = { wp: 500 };
// 1 kWp que da 1000 W de 11 a 13 UTC todos los días: 2 kWh al día, 730 al año.
var serie = lleno(function (h) { return h === 11 || h === 12 ? 1000 : 0; });
var F = [{ id: 'a', n: 4 }];   // 4 paneles de 500 Wp = 2 kWp
var ph = ESTUDIO.produccionHoraria(F, PANEL, { a: { kwh_kwp: 730, mensual: null, horario: serie } }, 2023);
cerca('sin meses, la suma es la del año: 2 kWp × 730', suma(ph), 1460, 1e-6);
// Con los meses de PVGIS, cada mes se lleva a su media: enero el doble de lo que dio ese año.
var men = DIAS.map(function (d) { return d * 2; }); men[0] = 124;
var ph2 = ESTUDIO.produccionHoraria(F, PANEL, { a: { kwh_kwp: 792, mensual: men, horario: serie } }, 2023);
cerca('enero queda en su media de muchos años: 2 kWp × 124', suma(ph2.slice(0, 31 * 24)), 248, 1e-6);
cerca('y febrero en la suya', suma(ph2.slice(31 * 24, 59 * 24)), 2 * 56, 1e-6);
comprueba('produce a mediodía y no de noche', ph2[12] > 0 && ph2[3] === 0);
comprueba('si a un faldón le falta la serie, no hay balance', ESTUDIO.produccionHoraria(F, PANEL, { a: { kwh_kwp: 730, mensual: null, horario: null } }, 2023) === null);
comprueba('un faldón sin paneles no cuenta', suma(ESTUDIO.produccionHoraria([{ id: 'a', n: 4 }, { id: 'b', n: 0 }], PANEL, { a: { kwh_kwp: 730, mensual: null, horario: serie } }, 2023)) > 0);

titulo('el consumo hora a hora');
var plano = lleno(1), ch = ESTUDIO.consumoHorario(plano, 8760, null);
cerca('perfil plano y 8760 kWh: 1 kWh cada hora', ch[1234], 1, 1e-9);
var meses = DIAS.map(function () { return 100; }), cm = ESTUDIO.consumoHorario(plano, 0, meses);
cerca('con los doce meses, enero suma lo suyo', suma(cm.slice(0, 31 * 24)), 100, 1e-6);
cerca('y febrero, con menos días, también 100', suma(cm.slice(31 * 24, 59 * 24)), 100, 1e-6);
comprueba('un perfil que no tiene 8760 horas no vale', ESTUDIO.consumoHorario([1, 2, 3], 1000, null) === null);

titulo('el balance: lo que se aprovecha, lo que sobra y lo que se compra');
// Cada día: 4 kWh de producción a las 12 y a las 13, y 1 kWh de consumo cada hora (24 al día).
var prod = lleno(function (h) { return h === 12 || h === 13 ? 4 : 0; }), cons = lleno(1);
var b = ESTUDIO.balance(prod, cons, 0);
igual('producción del año: 8 al día', b.anual.prod, 8 * 365);
igual('consumo del año', b.anual.cons, 8760);
igual('al momento se aprovechan 2 kWh al día', b.anual.auto, 2 * 365);
igual('se vierten 6', b.anual.exc, 6 * 365);
igual('y se compran 22', b.anual.red, 22 * 365);
igual('autoconsumo sobre la producción: 25 %', b.autoconsumo_pct, 25);
cerca('cobertura del consumo: 2 de 24', b.cobertura_pct, 8.3, 0.05);
igual('enero: 31 días', b.mensual[0].auto + '/' + b.mensual[0].exc + '/' + b.mensual[0].red, '62/186/682');
comprueba('en cada mes, consumo = autoconsumo + red', b.mensual.every(function (m) { return m.cons === m.auto + m.red; }));
comprueba('y sin batería, producción = autoconsumo + excedentes', b.mensual.every(function (m) { return m.prod === m.auto + m.exc; }));
// Con batería de 3 kWh útiles: de los 6 que sobran entran 3 / √0,9 y salen 3 × √0,9.
var r = Math.sqrt(ESTUDIO.BAT_RENDIMIENTO), bb = ESTUDIO.balance(prod, cons, 3);
cerca('la batería devuelve 3 × √0,9 al día', bb.anual.auto, Math.round((2 + 3 * r) * 365), 12);
cerca('y se vierte lo que no cabe: 6 − 3 / √0,9', bb.anual.exc, Math.round((6 - 3 / r) * 365), 12);
comprueba('con batería se compra menos', bb.anual.red < b.anual.red);
comprueba('y se pierde algo por el camino: producción > autoconsumo + excedentes', bb.anual.prod > bb.anual.auto + bb.anual.exc);
// Una batería enorme no saca más de lo que sobra: 6 × 0,9 al día.
var bg = ESTUDIO.balance(prod, cons, 1000);
cerca('la batería no da más de lo que le entra', bg.anual.auto, Math.round((2 + 6 * ESTUDIO.BAT_RENDIMIENTO) * 365), 12);
cerca('y entonces no se vierte nada', bg.anual.exc, 0, 12);
// Nunca se aprovecha más de lo que se consume.
var bm = ESTUDIO.balance(lleno(5), lleno(1), 0);
igual('si sobra a todas horas, el autoconsumo es el consumo', bm.anual.auto, 8760);
igual('y no se compra nada', bm.anual.red, 0);
igual('cobertura del 100 %', bm.cobertura_pct, 100);

titulo('los euros del primer año');
var a = ESTUDIO.ahorro(b, { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', coste: 5000, iva_pct: 0, ayudas: 0 });
cerca('antes: 8760 kWh a 0,20', a.gasto_antes, 1752);
cerca('ahorro por lo que no se compra: 730 × 0,20', a.ahorro_auto, 146);
cerca('ahorro por excedentes: 2190 × 0,05', a.ahorro_exc, 109.5);
cerca('total', a.ahorro, 255.5);
cerca('lo que queda de factura de energía', a.gasto_despues, 1752 - 255.5);
igual('aquí se compensa todo', a.exc_sin_compensar, 0);
cerca('amortización: 5000 / 255,5', a.amortizacion, 19.6, 0.05);
igual('se mira a 25 años', a.anios, 25);
cerca('ahorro en 25 años', a.ahorro_total, 255.5 * 25);
cerca('lo que queda después de pagar la instalación', a.beneficio, 255.5 * 25 - 5000);
igual('un flujo por año', a.flujo.length, 25);
// La rentabilidad anual (18-12-2026): la simple y la TIR de los 25 años.
cerca('rentabilidad anual: 255,5 / 5000', a.rentabilidad_pct, 5.1, 0.001);
var valorHoy = function (pct, anual, n) { var s = 0; for (var y = 1; y <= n; y++) s += anual / Math.pow(1 + pct / 100, y); return s; };
comprueba('la TIR es el interés al que 25 años de ahorro valen hoy lo que cuesta', Math.abs(valorHoy(a.tir_pct, 255.5, 25) - 5000) < 40 && a.tir_pct > 1.9 && a.tir_pct < 2.1);
comprueba('y queda por debajo de la simple: la instalación se paga con ese ahorro', a.tir_pct < a.rentabilidad_pct);
comprueba('sin precio del kWh no hay euros', ESTUDIO.ahorro(b, { precio: 0, coste: 5000 }) === null);
// Sin excedentes (antivertido): lo que sobra no vale nada.
var a0 = ESTUDIO.ahorro(b, { precio: 0.2, precio_exc: 0.05, excedentes: 'sin', coste: 5000 });
cerca('sin excedentes solo cuenta el autoconsumo', a0.ahorro, 146);
igual('y no se habla de compensar', a0.exc_sin_compensar, null);

titulo('el tope de la compensación');
// Sobra mucho y casi no se compra: lo que se cobra por excedentes no pasa de lo comprado ese mes.
var bt = ESTUDIO.balance(lleno(function (h) { return h === 12 ? 30 : 0; }), lleno(function (h) { return h === 12 || h === 20 ? 1 : 0; }), 0);
igual('se compra 1 kWh al día', bt.anual.red, 365);
igual('y se vierten 29', bt.anual.exc, 29 * 365);
var at = ESTUDIO.ahorro(bt, { precio: 0.2, precio_exc: 0.1, excedentes: 'compensacion', coste: 0 });
cerca('la compensación se queda en lo comprado: 365 × 0,20', at.ahorro_exc, 73);
cerca('y la factura de energía queda a cero, no en negativo', at.gasto_despues, 0);
igual('los kWh vertidos que no se cobran', at.exc_sin_compensar, 29 * 365 - 730);
comprueba('sin coste no hay amortización', at.amortizacion === null && at.beneficio === null);
comprueba('ni rentabilidad', at.rentabilidad_pct === null && at.tir_pct === null);

titulo('el coste, el IVA y las ayudas');
var ai = ESTUDIO.ahorro(b, { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', coste: 5000, iva_pct: 21, ayudas: 1050 });
cerca('coste con IVA', ai.coste, 6050);
cerca('menos las ayudas', ai.coste_neto, 5000);
cerca('misma amortización que con 5000 limpios', ai.amortizacion, 19.6, 0.05);
var caro = ESTUDIO.ahorro(b, { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', coste: 50000 });
comprueba('si no se paga en 25 años, se dice', caro.amortizacion === null && caro.beneficio < 0);
comprueba('y la rentabilidad de los 25 años sale negativa', caro.tir_pct < 0 && caro.rentabilidad_pct > 0);
cerca('con IVA y ayudas, la rentabilidad va sobre lo que se paga de verdad', ai.rentabilidad_pct, 5.1, 0.001);

titulo('los años siguientes');
var as = ESTUDIO.ahorro(b, { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', coste: 5000, subida_pct: 3 });
cerca('con la luz subiendo un 3 %, el segundo año ahorra un 3 % más', as.flujo[1] - as.flujo[0], 255.5 * 1.03, 0.01);
comprueba('y se amortiza antes', as.amortizacion < a.amortizacion);
comprueba('y rinde más en los 25 años, con la misma rentabilidad del primero', as.tir_pct > a.tir_pct && as.rentabilidad_pct === a.rentabilidad_pct);
cerca('el primer año no cambia', as.ahorro, 255.5);
var ad = ESTUDIO.ahorro(b, { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', coste: 5000, degradacion_pct: 1 });
cerca('con los paneles perdiendo un 1 %, el segundo año ahorra un 1 % menos', ad.flujo[1] - ad.flujo[0], 255.5 * 0.99, 0.01);
comprueba('y se amortiza después', ad.amortizacion > a.amortizacion);
comprueba('y rinde menos en los 25 años', ad.tir_pct < a.tir_pct);

titulo('lo que llega de la app');
comprueba('sin consumo no hay parte económica', ESTUDIO.entradaEco({ consumo: '', precio: '0,2' }) === null && ESTUDIO.entradaEco(null) === null);
var e = ESTUDIO.entradaEco({ consumo: '4.200', precio: '0,19', precio_exc: '0,06', perfil: 'otra', bateria: '5', coste: '7000', iva_pct: 21, excedentes: 'sin', subida_pct: '99' });
igual('las comas de los decimales', e.precio + '/' + e.precio_exc, '0.19/0.06');
igual('«4.200» escrito así es 4,2: la app manda el número ya limpio', e.consumo, 4.2);
igual('un perfil que no existe pasa al de casa', e.perfil, '2.0TD');
igual('la subida de la luz tiene tope', e.subida_pct, 20);
igual('sin excedentes', e.excedentes, 'sin');
var em = ESTUDIO.entradaEco({ consumo: 1, mensual: [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100] });
igual('con los doce meses, el año es su suma', em.consumo, 1200);
comprueba('doce ceros no son doce meses', ESTUDIO.entradaEco({ consumo: 3000, mensual: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }).mensual === null);

resultado();
