/* El estudio solar: consumo, ahorro y amortización, en la app.
 * Enzo, 9-12-2026: «me falta la amortización, según presupuesto, factura de luz y ahorro de energía y todo».
 * Las cuentas las hace el servidor (pruebas/estudio-economia.js); aquí, lo que la app recoge, manda y enseña. */
var ES = MODULOS['estudio-solar.js'];
S.users = [{ id: 'u5', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }];
V.user = { id: 'u5' };
render = function () {};
var kk = ES.metrosPorGrado(39.57), geo = function (l) { return l.map(function (q) { return [39.57 + q[1] / kk.lat, 2.65 + q[0] / kk.lng]; }); };
var PANEL = { clave: 'p', marca: 'Solar Ejemplo', modelo: 'SE-510', wp: 510, largo_m: 1.961, ancho_m: 1.134, vmpp: 33.7, impp: 15.14, isc: 15.93, fuente: 'ficha de ejemplo' };
var SUR = { id: 'S', nombre: 'Faldón sur', puntos: geo([[0, 0], [10, 0], [10, 4], [0, 4]]), azimut: 0, alero: 0, obstaculos: [], quitados: [], tipo: 'inclinada', inclinacion: 30, orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02, margen_obst: 0.2 };
var E = esEstado();
E.cat = { paneles: [PANEL], panel_defecto: 'p', inversores: [], temperaturas: { minima: -10, celula_max: 70 }, perdidas_pct: 14, economia: { perfiles: [], precio_kwh_motor: 0.25, anio_meteo: 2023, bateria_rendimiento: 0.9, anios: 25 } };
esCargarCatalogo = function () {};
var pedido = null, guardado = null;
var BAL = { mensual: [], anual: { prod: 12000, cons: 6000, auto: 2600, exc: 9400, red: 3400 }, autoconsumo_pct: 21.7, cobertura_pct: 43.3, consumo: 6000, con_meses: false, perfil: '2.0TD', perfil_anio: 2026, anio_meteo: 2023, bateria: 0, bateria_rendimiento: 0.9 };
for (var i = 0; i < 12; i++) BAL.mensual.push({ prod: 1000, cons: 500, auto: 217, exc: 783, red: 283 });
var AHO = { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', gasto_antes: 1200, gasto_despues: 210, ahorro_auto: 520, ahorro_exc: 470, ahorro: 990, exc_sin_compensar: 0, coste: 10890, iva_pct: 21, ayudas: 0, coste_neto: 10890,
  amortizacion: 11, anios: 25, subida_pct: 0, degradacion_pct: 0, ahorro_total: 24750, beneficio: 13860, flujo: [] };
visitasDB = {
  estudioSolar: function (c) { pedido = c; return Promise.resolve({ panel: PANEL, temperaturas: E.cat.temperaturas, perdidas_pct: 14, avisos: [], candidatos: [], inversor: null, reparto: null,
    produccion: { faldones: [], kwp: 6.12, kwh: 12000, kwh_kwp: 1500, mensual: null, completa: true }, balance: c.economia ? BAL : null, ahorro: c.economia && c.economia.precio > 0 ? AHO : null }); },
  guardarEstudio: function (fila) { guardado = fila; return Promise.resolve({ id: 's9' }); },
  presupuestosDeClienteId: function (id) { return Promise.resolve([{ id: 'p1', titulo: 'Fotovoltaica 6 kWp', categoria: 'solar', tl_numero: '2026/118', total_venta: 9000.5, respuesta_cliente: 'aceptado', created_at: '2026-12-02T10:00:00Z' }]); },
};
function abrir(economia) { esAbrirDatos({ id: 's1', nombre: 'Casa Vidal', cliente_id: 'c1', cliente: { id: 'c1', nombre: 'Pep Vidal' }, direccion: 'Inca', lat: 39.57, lng: 2.65, datos: { panel: 'p', faldones: [SUR], economia: economia } }); }

titulo('los números escritos a la española');
igual('«4.200» son cuatro mil doscientos', esMiles('4.200'), 4200);
igual('«7.345,50» lleva decimales', esMiles('7.345,50'), 7345.5);
igual('«4200» también', esMiles('4200'), 4200);
igual('«9000,5»', esMiles('9000,5'), 9000.5);
igual('«12.345.678»', esMiles('12.345.678'), 12345678);
igual('con el símbolo del euro', esMiles('1.250 €'), 1250);
igual('letras o vacío: cero', esMiles('abc') + esMiles(''), 0);
igual('el precio del kWh no pasa por ahí: «0,195» es 0,195', esDec('0,195'), 0.195);

titulo('un estudio de antes, sin parte económica');
abrir(undefined);
comprueba('se abre con las casillas vacías', E.d.eco.consumo === '' && E.d.eco.perfil === '2.0TD' && E.d.eco.excedentes === 'compensacion');
igual('sin consumo no se manda nada', esEcoEnvio(), null);
igual('ni hay firma', esFirmaEco(), '');
comprueba('el botón no habla de ahorro', esLadoHTML().indexOf('Calcular strings y producción<') > 0);
comprueba('las casillas están', /data-f="es:eco_consumo"/.test(esEcoHTML()) && /data-f="es:eco_precio"/.test(esEcoHTML()) && /data-f="es:eco_coste"/.test(esEcoHTML()) && /data-f="es:eco_bateria"/.test(esEcoHTML()));
comprueba('con el precio del presupuestador cargado, se ofrece la factura media', /data-f="es:eco_factura"/.test(esEcoHTML()));
E.d.eco = undefined;
comprueba('y si a un estudio le faltan, se le ponen al mirar', esEcoHTML().indexOf('Consumo y ahorro') > 0 && E.d.eco.perfil === '2.0TD');

titulo('de dónde sale el consumo');
A.esCampo('eco_factura', '100');
igual('solo con la factura: 100 € × 12 / 0,25', esEcoConsumo().kwh + ' ' + esEcoConsumo().de, '4800 factura');
comprueba('y se dice cómo se ha estimado', /factura × 12 \/ 0,25 €/.test(esEcoHTML()) && esEcoHTML().indexOf('<b>4800 kWh al año</b>') > 0);
A.esCampo('eco_consumo', '6.000');
igual('con los kWh escritos, mandan los kWh', esEcoConsumo().kwh + ' ' + esEcoConsumo().de, '6000 kwh');
A.es('es_ecoMeses', {});
comprueba('«Poner los doce meses» abre doce casillas', (esEcoHTML().match(/data-f="es:eco_m\d+"/g) || []).length === 12);
igual('vacías, sigue mandando el total', esEcoConsumo().de, 'kwh');
for (var k = 0; k < 12; k++) A.esCampo('eco_m' + k, k < 6 ? '400' : '1.000');
igual('con los meses, el año es su suma', esEcoConsumo().kwh + ' ' + esEcoConsumo().de, '8400 meses');
igual('y se mandan los doce', esEcoEnvio().mensual.join(','), '400,400,400,400,400,400,1000,1000,1000,1000,1000,1000');
A.es('es_ecoMeses', {});
igual('«Poner solo el total» vuelve a los kWh del año', esEcoConsumo().kwh + ' ' + (esEcoEnvio().mensual === null), '6000 true');
E.cat.economia.precio_kwh_motor = null; E.d.eco.consumo = '';
igual('sin el precio del presupuestador, la factura no vale para estimar', esEcoConsumo().kwh, 0);
comprueba('y la casilla no sale', !/data-f="es:eco_factura"/.test(esEcoHTML()));
E.cat.economia.precio_kwh_motor = 0.25; E.d.eco.consumo = '6.000';

titulo('lo que se manda al servidor');
A.esCampo('eco_precio', '0,20'); A.esCampo('eco_precio_exc', '0,05'); A.esCampo('eco_coste', '9.000'); A.esCampo('eco_bateria', '5,5'); A.esCampo('eco_subida', '2'); A.esCampo('eco_degradacion', '0,4'); A.esCampo('eco_ayudas', '1.000');
var env = esEcoEnvio();
igual('consumo, tarifa y batería', env.consumo + ' ' + env.perfil + ' ' + env.bateria, '6000 2.0TD 5.5');
igual('precios', env.precio + ' ' + env.precio_exc + ' ' + env.excedentes, '0.2 0.05 compensacion');
igual('coste sin IVA, el IVA aparte, y las ayudas', env.coste + ' ' + env.iva_pct + ' ' + env.ayudas, '9000 21 1000');
igual('los años siguientes', env.subida_pct + ' ' + env.degradacion_pct, '2 0.4');
A.es('es_ecoIva', { x: '0' });
igual('«Sin IVA»', esEcoEnvio().iva_pct, 0);
A.es('es_ecoIva', { x: '1' });
A.es('es_ecoPerfil', { p: '3.0TD' });
igual('la tarifa 3.0TD', esEcoEnvio().perfil, '3.0TD');
A.es('es_ecoPerfil', { p: '2.0TD' });
A.es('es_ecoExc', { x: 'sin' });
comprueba('sin excedentes no se pregunta lo que pagan el kWh', esEcoEnvio().excedentes === 'sin' && !/data-f="es:eco_precio_exc"/.test(esEcoHTML()));
A.es('es_ecoExc', { x: 'compensacion' });
A.esCampo('eco_ayudas', ''); A.esCampo('eco_subida', ''); A.esCampo('eco_degradacion', ''); A.esCampo('eco_bateria', '');
A.esCampo('eco_otra_cosa', 'x');
comprueba('una casilla que no existe no se apunta', !('otra_cosa' in E.d.eco));
comprueba('el botón dice que también calcula el ahorro', esLadoHTML().indexOf('Calcular strings, producción y ahorro') > 0);

titulo('el importe de un presupuesto');
A.es('es_ecoPresus', {});
drainMicrotasks();
comprueba('salen los presupuestos del cliente, con su total sin IVA', E.ecoPresus.length === 1 && /2026\/118/.test(esEcoHTML()) && esEcoHTML().indexOf('· sin IVA') > 0);
A.es('es_ecoPresu', { id: 'p1' });
drainMicrotasks();
igual('al tocarlo, su total pasa al coste', E.d.eco.coste + ' → ' + esEcoEnvio().coste, '9000,5 → 9000.5');
comprueba('y queda dicho de qué presupuesto es', E.d.eco.presu_id === 'p1' && /Importe de: Presupuesto 2026\/118/.test(esEcoHTML()));
igual('la lista se cierra', E.ecoPresus, null);
A.esCampo('eco_coste', '9.000');
comprueba('si luego se escribe a mano, deja de decirlo', E.d.eco.presu_id === null && esEcoHTML().indexOf('Importe de:') < 0);
var sinCliente = E.d.cliente_id; E.d.cliente_id = null; var avisado = ''; var avisarDeVerdad = avisar; avisar = function (t) { avisado = t; };
A.es('es_ecoPresus', {}); drainMicrotasks();
comprueba('sin cliente, pide ponerlo antes', /Pon antes el cliente/.test(avisado) && E.ecoPresus === null);
avisar = avisarDeVerdad; E.d.cliente_id = sinCliente;

titulo('calcular y enseñar');
esCalcular(); drainMicrotasks();
igual('la economía va con el cálculo', pedido.economia.consumo + ' ' + pedido.economia.precio + ' ' + pedido.economia.coste, '6000 0.2 9000');
var r = esResultado();
comprueba('y vuelve el balance, firmado con lo que se mandó', !!r.balance && r.firma_eco === esFirmaEco());
var h = esAhorroHTML(r);
comprueba('la energía: consumo, producción, autoconsumo, excedentes y red', h.indexOf('6000 kWh') > 0 && h.indexOf('12.000 kWh') > 0 && h.indexOf('2600 kWh') > 0 && h.indexOf('9400 kWh') > 0 && h.indexOf('3400 kWh') > 0);
comprueba('con sus porcentajes', h.indexOf('21,7 % de lo que se produce') > 0 && h.indexOf('cubren el 43,3 % del consumo') > 0);
comprueba('los euros: lo que paga, lo que ahorra y lo que pagará', h.indexOf('1200,00 €') > 0 && h.indexOf('990,00 €') > 0 && h.indexOf('210,00 €') > 0);
comprueba('el coste con su IVA y los años en que se paga', h.indexOf('10.890,00 €') > 0 && h.indexOf('con IVA del 21 %') > 0 && h.indexOf('11,0 años') > 0);
comprueba('y a 25 años', h.indexOf('Ahorro en 25 años') > 0 && h.indexOf('24.750,00 €') > 0 && h.indexOf('13.860,00 €') > 0);
comprueba('dice de dónde sale: PVGIS 2023 y el perfil de Red Eléctrica de 2026', h.indexOf('(2023)') > 0 && h.indexOf('Red Eléctrica para 2026') > 0 && h.indexOf('tarifa 2.0TD') > 0);
comprueba('sin batería no habla de ella', h.indexOf('ida y vuelta') < 0);
comprueba('en la pantalla no va la tabla de meses; en el informe sí', h.indexOf('<th>Autoconsumo</th>') < 0 && esAhorroHTML(r, true).indexOf('<th>Autoconsumo</th>') > 0 && esAhorroHTML(r, true).indexOf('<td>Dic</td>') > 0);
comprueba('sale en la columna de resultados', esResultadoHTML().indexOf('Ahorro y amortización') > 0);

titulo('si cambia algo, hay que volver a calcular');
A.esCampo('eco_precio', '0,25');
comprueba('con otro precio, el ahorro de antes ya no se enseña', esAhorroHTML(esResultado()).indexOf('vuelve a calcular') > 0 && esAhorroHTML(esResultado()).indexOf('990,00') < 0);
comprueba('los strings y la producción siguen valiendo', !!esResultado());
comprueba('y en el informe no sale un ahorro viejo', esAhorroHTML(esResultado(), true) === '');
A.esCampo('eco_precio', '0,20');
comprueba('al volver al precio de antes, vuelve', esAhorroHTML(esResultado()).indexOf('990,00 €') > 0);

titulo('lo que falta por poner');
var sinPrecio = Object.assign({}, r, { ahorro: null });
comprueba('sin precio del kWh: la energía sí, los euros no', esAhorroHTML(sinPrecio).indexOf('Pon el precio del kWh') > 0 && esAhorroHTML(sinPrecio).indexOf('Consumo y autoconsumo') > 0);
var sinCoste = Object.assign({}, r, { ahorro: Object.assign({}, AHO, { coste: 0, coste_neto: 0, amortizacion: null, beneficio: null }) });
comprueba('sin coste: el ahorro sí, la amortización no', esAhorroHTML(sinCoste).indexOf('Pon el coste de la instalación') > 0 && esAhorroHTML(sinCoste).indexOf('Se paga en') < 0);
comprueba('sin coste tampoco hay rentabilidad', esAhorroHTML(Object.assign({}, r, { ahorro: Object.assign({}, AHO, { coste: 0, coste_neto: 0, amortizacion: null, beneficio: null, rentabilidad_pct: null, tir_pct: null }) })).indexOf('Rentabilidad') < 0);
var conRent = esAhorroHTML(Object.assign({}, r, { ahorro: Object.assign({}, AHO, { rentabilidad_pct: 9.1, tir_pct: 7.6 }) }));
comprueba('con coste, la rentabilidad anual', conRent.indexOf('Rentabilidad anual') > 0 && conRent.indexOf('<b>9,1 %</b>') > 0);
comprueba('y la de los 25 años', conRent.indexOf('Rentabilidad en 25 años (TIR)') > 0 && conRent.indexOf('7,6 % al año') > 0);
comprueba('un estudio calculado antes de esto no la inventa', esAhorroHTML(r).indexOf('Rentabilidad') < 0 || AHO.rentabilidad_pct != null);
var lento = Object.assign({}, r, { ahorro: Object.assign({}, AHO, { amortizacion: null }) });
comprueba('si no se paga en 25 años, se dice así', esAhorroHTML(lento).indexOf('más de 25 años') > 0);
var conBat = Object.assign({}, r, { balance: Object.assign({}, BAL, { bateria: 10 }) });
comprueba('con batería, se dice cómo se ha contado', esAhorroHTML(conBat).indexOf('batería de 10,0 kWh') > 0 && esAhorroHTML(conBat).indexOf('ida y vuelta del 90 %') > 0);
var tope = Object.assign({}, r, { ahorro: Object.assign({}, AHO, { exc_sin_compensar: 3500 }) });
comprueba('si hay excedentes que no se cobran, se avisa', esAhorroHTML(tope).indexOf('3500 kWh no se cobran') > 0);

titulo('los gráficos (V39.5)');
var cuenta = function (txt, trozo) { return txt.split(trozo).length - 1; };
var e1 = esEscala(1000), e2 = esEscala(23), e3 = esEscala(10890), e4 = esEscala(0);
igual('la escala del eje, en números redondos', e1.tope + ' · ' + e1.marcas.join(' '), '1000 · 0 250 500 750 1000');
igual('nunca se queda corta', e2.tope >= 23 && e3.tope >= 10890, true);
igual('ni con ceros se rompe', e4.tope > 0 && e4.marcas.length >= 2, true);
var FL = []; for (var a = 1; a <= 25; a++) FL.push(990 * a);
var conGraf = Object.assign({}, r, { ahorro: Object.assign({}, AHO, { flujo: FL }) }), hg = esAhorroHTML(conGraf);
comprueba('el reparto del año: lo que se aprovecha y lo que se vierte', hg.indexOf('De lo que producen los paneles · 12.000 kWh') > 0 && hg.indexOf('se aprovecha · <b style="color:var(--tinta)">22 %</b>') > 0 && hg.indexOf('se vierte · <b style="color:var(--tinta)">78 %</b>') > 0);
comprueba('y de lo que consume, cuánto ponen los paneles', hg.indexOf('De lo que consume el cliente · ' + esCifra(6000) + ' kWh') > 0 && hg.indexOf('sale de los paneles · <b style="color:var(--tinta)">43 %</b>') > 0 && hg.indexOf('se compra a la red · <b style="color:var(--tinta)">57 %</b>') > 0);
comprueba('sin batería no se pinta «se pierde en la batería»', hg.indexOf('se pierde en la batería') < 0);
var mesesG = hg.slice(hg.indexOf('es-graf-meses'), hg.indexOf('</svg>', hg.indexOf('es-graf-meses')));
igual('el de los meses: cuatro trozos por mes (aprovechado, sobrante, de los paneles, de la red)', cuenta(mesesG, '<rect'), 48);
comprueba('cada trozo dice lo que es al pasar por encima', mesesG.indexOf('<title>Ene · se aprovecha: 217 kWh</title>') > 0 && mesesG.indexOf('<title>Dic · de la red: 283 kWh</title>') > 0);
comprueba('con su leyenda', hg.indexOf('Se compra a la red') > 0 && hg.indexOf('Sobra (se vierte o va a la batería)') > 0);
comprueba('un solo eje, en kWh', cuenta(mesesG, 'text-anchor="end"') === esEscala(1000).marcas.length);
var ahoG = hg.slice(hg.indexOf('es-graf-ahorro'), hg.indexOf('</svg>', hg.indexOf('es-graf-ahorro')));
igual('el del ahorro: una barra por año', cuenta(ahoG, '<rect'), 25);
comprueba('con la raya de lo que cuesta la instalación', ahoG.indexOf('stroke-dasharray') > 0 && ahoG.indexOf('Coste: 10.890 €') > 0);
igual('los años sin recuperar, en gris: diez (9.900 € no llegan a 10.890)', cuenta(ahoG, 'fill:var(--t3)"><title>'), 10);
igual('y los ya recuperados, en verde: quince', cuenta(ahoG, 'fill:var(--verde)"><title>'), 15);
comprueba('la leyenda dice a los cuántos años', hg.indexOf('Recuperada: a los 11,0 años') > 0);
comprueba('los colores van por variable del tema, ninguno a mano', !/#[0-9a-f]{3,6}/i.test(mesesG + ahoG));
var sinCosteG = esAhorroHTML(Object.assign({}, r, { ahorro: Object.assign({}, AHO, { flujo: FL, coste: 0, coste_neto: 0, amortizacion: null }) }));
comprueba('sin coste: el ahorro acumulado sí, la raya del coste no', sinCosteG.indexOf('es-graf-ahorro') > 0 && sinCosteG.indexOf('stroke-dasharray') < 0);
comprueba('un estudio de antes, sin los años guardados, no pinta ese gráfico', esAhorroHTML(r).indexOf('es-graf-ahorro') < 0 && esAhorroHTML(r).indexOf('es-graf-meses') > 0);
comprueba('sin precio, los dos de energía siguen saliendo', esAhorroHTML(sinPrecio).indexOf('es-graf-meses') > 0 && esAhorroHTML(sinPrecio).indexOf('es-reparto') > 0);
var conBatG = esAhorroHTML(Object.assign({}, r, { balance: Object.assign({}, BAL, { bateria: 10, anual: { prod: 12000, cons: 6000, auto: 4000, exc: 7600, red: 2000 } }) }));
comprueba('con batería, lo que se pierde en ella también se ve', conBatG.indexOf('se pierde en la batería · <b style="color:var(--tinta)">3 %</b>') > 0);

titulo('de dónde sale la producción (V39.5)');
var rTabla = { perdidas_pct: 14, produccion: { faldones: [{ id: 'S', nombre: 'Faldón sur', n: 12, kwp: 6.12, azimut: 0, inclinacion: 30, kwh_kwp: 1500, kwh: 9180 }], kwp: 6.12, kwh: 9180, kwh_kwp: 1500, mensual: [400, 500, 700, 850, 950, 1000, 1050, 980, 800, 650, 450, 350], completa: true, origen: 'tabla', tabla_km: 6 } };
comprueba('con la tabla de sol, el rótulo lo dice', esProduccionHTML(rTabla).indexOf('Producción (tabla de sol guardada, datos de PVGIS, pérdidas del 14 %)') > 0);
comprueba('con PVGIS, como siempre', esProduccionHTML(Object.assign({}, rTabla, { produccion: Object.assign({}, rTabla.produccion, { origen: 'pvgis' }) })).indexOf('Producción (PVGIS, pérdidas del 14 %)') > 0);
comprueba('y un estudio de antes, que no lo trae, también', esProduccionHTML(Object.assign({}, rTabla, { produccion: Object.assign({}, rTabla.produccion, { origen: undefined }) })).indexOf('Producción (PVGIS, pérdidas del 14 %)') > 0);
comprueba('el pie del balance dice de dónde salen las horas', esAhorroHTML(Object.assign({}, r, { balance: Object.assign({}, BAL, { horas_de: 'tabla' }) })).indexOf('la producción de la tabla de sol guardada (datos de PVGIS) en un año real') > 0);

titulo('guardar y el informe');
esGuardar(); drainMicrotasks();
igual('las casillas se guardan con el estudio', guardado.datos.economia.consumo + ' · ' + guardado.datos.economia.precio + ' · ' + guardado.datos.economia.coste, '6.000 · 0,20 · 9.000');
comprueba('y el resultado, con su balance', !!guardado.resultado.balance && !!guardado.resultado.ahorro);
abrir(guardado.datos.economia); E.d.resultado = guardado.resultado;
comprueba('al abrirlo otro día, el ahorro sigue ahí', esAhorroHTML(esResultado()).indexOf('990,00 €') > 0);
var inf = esInformeHTML({ plano: '', vista: '' });
comprueba('el informe lleva el autoconsumo, el ahorro y la amortización arriba', inf.indexOf('Autoconsumo') > 0 && inf.indexOf('990,00 € el primer año') > 0 && inf.indexOf('11,0 años') > 0);
comprueba('la tabla mes a mes', inf.indexOf('<th>De la red</th>') > 0);
comprueba('y avisa de que es una estimación, no una oferta', inf.indexOf('no son una oferta ni una garantía') > 0);
E.d.eco.precio = '0,30';
comprueba('con el ahorro sin recalcular, el informe no lo lleva', esInformeHTML({ plano: '', vista: '' }).indexOf('el primer año') < 0);

titulo('el precio cuando no se escribe y lo que falta (V39.5)');
var rHoy = Object.assign({}, r, { firma_eco: esFirmaEco() });   // el último paso de arriba cambió el precio: se pone al día
var supuesto = esAhorroHTML(Object.assign({}, rHoy, { ahorro: Object.assign({}, AHO, { precio: 0.25, precio_de: 'presupuestador' }) }));
comprueba('si el precio es el del presupuestador, se dice que es un supuesto', supuesto.indexOf('precio supuesto, el del presupuestador') > 0 && supuesto.indexOf('pon el de su factura') > 0);
comprueba('con el de la factura, no', esAhorroHTML(Object.assign({}, rHoy, { ahorro: Object.assign({}, AHO, { precio_de: 'factura' }) })).indexOf('precio supuesto') < 0);
abrir(null);
igual('sin consumo: una sola falta, la que lo para todo', esEcoFaltas().join(' | '), 'Sin el consumo del cliente no se calcula el autoconsumo ni el ahorro.');
comprueba('y bajo la producción se dice qué hay que poner', esAhorroHTML({ produccion: { kwh: 1 } }).indexOf('pon el consumo del cliente en «Consumo y ahorro»') > 0);
E.d.eco.consumo = '6.000';
var faltas = esEcoFaltas();
igual('con consumo y nada más: precio, excedentes y coste', faltas.length, 3);
comprueba('el precio que se usará, a la vista', faltas[0].indexOf('se usa el del presupuestador (0,25 €/kWh, un supuesto)') > 0);
comprueba('los excedentes, a 0 €', faltas[1].indexOf('los excedentes cuentan 0 €') > 0);
comprueba('y sin coste no hay años', faltas[2].indexOf('Sin el coste de la instalación') === 0);
comprueba('la casilla del precio enseña el del presupuestador de fondo', esEcoHTML().indexOf('data-f="es:eco_precio" value="" inputmode="decimal" placeholder="0,25"') > 0 && esEcoHTML().indexOf('id="es-eco-faltas"') > 0);
comprueba('con consumo escrito y sin calcular, se avisa', esAhorroHTML({ produccion: { kwh: 1 } }).indexOf('este cálculo no lo lleva') > 0);
E.d.eco.precio = '0,20'; E.d.eco.precio_exc = '0,05'; E.d.eco.coste = '9.000';
igual('con todo puesto, no falta nada', esEcoFaltas().length, 0);
comprueba('y la lista desaparece', esEcoHTML().indexOf('id="es-eco-faltas"') < 0);
E.d.eco.excedentes = 'sin'; E.d.eco.precio_exc = '';
igual('sin compensación no se pide el precio de los excedentes', esEcoFaltas().length, 0);
E.cat.economia.precio_kwh_motor = null; E.d.eco.precio = '';
comprueba('si el presupuestador no tiene precio, se pide', esEcoFaltas()[0].indexOf('Falta el precio del kWh') === 0);
E.cat.economia.precio_kwh_motor = 0.25;

resultado();
