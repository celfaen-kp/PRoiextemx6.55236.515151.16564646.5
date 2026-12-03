/* El descuento al pie se ve abajo y no en las partidas, el incremento oculto y
 * la búsqueda del catálogo sin acentos ni espacios (Enzo, 2-12-2026).
 *
 *  1. «Cuando hago un descuento, todas las partidas disminuyen; quiero verlo
 *     abajo, el descuento restado del total, no en las partidas.»
 *  2. «Quiero poder incrementar el presupuesto en todas las partidas, camuflado.»
 *  3. «Al buscar un producto no me deja si hay cualquier diferencia: un espacio,
 *     un acento o cualquier cosa.» */
load(RUTA_TMP + '/cadena.js');
load(RUTA_TMP + '/busqueda.js');

var LINEAS = [
  { orden: 1, seccion: 'Equipos', descripcion: 'Inversor', cantidad: 1, unidad: 'ud', precio_tarifa: 8699.75, dto_linea_pct: 0 },
  { orden: 2, seccion: 'Equipos', descripcion: 'Panel', cantidad: 12, unidad: 'ud', precio_tarifa: 129.99, dto_linea_pct: 15 },
  { orden: 3, seccion: 'Instalación', descripcion: 'Cable', cantidad: 37.5, unidad: 'm', precio_tarifa: 3.333, dto_linea_pct: 0 },
  { orden: 4, seccion: 'Instalación', descripcion: 'Mano de obra', cantidad: 2, unidad: 'jornada', precio_tarifa: 880, dto_linea_pct: 0 },
];
var conDto = cadenaPrecios(LINEAS, 10);
var guardadas = LINEAS.map(function (l, i) { return Object.assign({}, l, { precio_venta: conDto.lineas[i].total }); });

titulo('el importe de la línea sin el descuento al pie');
LINEAS.forEach(function (l, i) { igual(l.descripcion + ': igual que la cadena del servidor', netoLinea(l), conDto.lineas[i].neto); });
igual('sin cantidad, una unidad', netoLinea({ precio_tarifa: 50 }), 50);
igual('una línea vacía vale cero', netoLinea({}), 0);

titulo('con descuento al pie: suma, descuento y total');
var pie = pieConDescuento(guardadas, 10, conDto.total);
comprueba('hay pie', !!pie);
igual('la suma es la de antes del descuento', pie.suma, conDto.subtotal);
igual('lo descontado es lo que resta el servidor', pie.descuento, -conDto.total_dto_global);
igual('suma − descuento = total', Math.round((pie.suma - pie.descuento) * 100) / 100, conDto.total);
igual('las líneas, sin el descuento', pie.netos.join(), conDto.lineas.map(function (x) { return x.neto; }).join());
comprueba('y son más que lo guardado con el descuento dentro', pie.netos[0] > guardadas[0].precio_venta);
igual('sin descuento no hay pie', pieConDescuento(guardadas, 0, cadenaPrecios(LINEAS, 0).total), null);
igual('si el total guardado no casa con las líneas, se deja como estaba', pieConDescuento(guardadas, 10, 5000), null);
igual('sin total, tampoco', pieConDescuento(guardadas, 10, null), null);
igual('sin líneas, tampoco', pieConDescuento([], 10, 0), null);

titulo('el incremento oculto: las cuentas');
igual('lo escrito con coma', incrementoValido('2,5'), 2.5);
igual('negativo: sin incremento', incrementoValido(-3), 0);
igual('texto: sin incremento', incrementoValido('x'), 0);
igual('vacío: sin incremento', incrementoValido(undefined), 0);
igual('tope de 200', incrementoValido(500), 200);
igual('100 € + 10 %', precioIncrementado(100, 10), 110);
igual('al céntimo, hacia arriba', precioIncrementado(33.33, 7.5), 35.83);
igual('1.218,92 € + 30 %', precioIncrementado(1218.92, 30), 1584.6);
igual('con 0 % no cambia', precioIncrementado(129.99, 0), 129.99);
var subidas = LINEAS.map(function (l) { return Object.assign({}, l, { precio_tarifa: precioIncrementado(l.precio_tarifa, 5), origen_inputs: { incremento: { pct: 5, base: l.precio_tarifa } } }); });
var conInc = cadenaPrecios(subidas, 10), sinInc = cadenaPrecios(LINEAS, 10);
comprueba('el total sube más o menos un 5 %', Math.abs(conInc.total / sinInc.total - 1.05) < 0.0005);
comprueba('todas las líneas suben', subidas.every(function (l, i) { return l.precio_tarifa > LINEAS[i].precio_tarifa; }));

titulo('el incremento oculto: lo que sabe la app');
var inc = incrementoDe(subidas);
igual('el porcentaje', inc.pct, 5);
igual('lo que suma, antes del descuento al pie', inc.importe, Math.round((conInc.subtotal - sinInc.subtotal) * 100) / 100);
igual('sin incremento, nada', incrementoDe(LINEAS), null);
igual('el precio que se vuelve a mandar es el de antes', precioSinIncremento(subidas[0]), 8699.75);
igual('y sin incremento, el suyo', precioSinIncremento(LINEAS[0]), 8699.75);
(function () {
  var extra = [{ producto_ref: 'INV-1', precio_tarifa: 1218.92, precio_catalogo: 1218.92 }];
  presuReflejarVenta(extra, [{ origen: 'manual', producto_ref: 'INV-1', precio_tarifa: precioIncrementado(1584.6, 5), origen_inputs: { catalogo: 1218.92, incremento: { pct: 5, base: 1584.6 } } }]);
  igual('lo añadido del catálogo no se queda con el precio incrementado', extra[0].precio_tarifa, 1584.6);
})();

titulo('la pantalla de generar');
(function () {
  var antes = V.presu, uAntes = V.user;
  S.users = [{ id: 'u0', nombre: 'Admin', rol: 'admin', activo: true }]; V.user = { id: 'u0' };
  var lin = subidas.map(function (l, i) { return Object.assign({}, l, { origen: 'regla', confirmada: true, importe: conInc.lineas[i].total, importe_bruto: conInc.lineas[i].bruto, importe_neto: conInc.lineas[i].neto }); });
  V.presu = { cat: 'aire_acondicionado', cargando: false, error: null, dto: 10, inc: 5, extra: [], quitadas: [], ajustes: {}, fusion: {}, buscar: '', resultados: [],
    datos: { incidencias: [], dto_global_pct: 10, incremento_pct: 5, lineas: lin,
      totales: { bruto: conInc.total_bruto, dto_linea: conInc.total_dto_linea, subtotal: conInc.subtotal, dto_global: conInc.total_dto_global, total: conInc.total, incremento: 700, coste: 0, lineas_sin_coste: 4 } } };
  var h = presuPanelHTML();
  comprueba('la partida sale sin el descuento al pie', h.indexOf(eur(conInc.lineas[0].neto)) > -1);
  comprueba('y no con él', h.indexOf('>' + eur(conInc.lineas[0].total) + '<') < 0);
  comprueba('abajo, el descuento restado', h.indexOf('Descuento −10 %') > -1 && h.indexOf(eur(conInc.total_dto_global)) > -1);
  comprueba('el total es el de después del descuento', h.indexOf(eur(conInc.total)) > -1);
  comprueba('hay donde poner el incremento oculto', h.indexOf('data-f="presuInc"') > -1 && h.indexOf('value="5"') > -1);
  comprueba('y dice por dentro lo que lleva', h.indexOf('+5 % oculto') > -1);
  A.presuInc('7,5'); igual('el campo acepta coma', V.presu.inc, 7.5);
  A.presuInc('-4'); igual('negativo es cero', V.presu.inc, 0);
  A.presuInc('900'); igual('tope de 200', V.presu.inc, 200);
  V.presu.inc = 5;
  igual('el incremento se guarda con el estado de la pantalla', presuEstadoApp(V.presu).inc, 5);
  V.presu = antes; V.user = uAntes;
})();

titulo('el presupuesto guardado y su PDF');
(function () {
  var uAntes = V.user, verAntes = V.presuVer, editAntes = V.presuEdit;
  S.users = [{ id: 'u0', nombre: 'Admin', rol: 'admin', activo: true }]; V.user = { id: 'u0' };
  var filas = subidas.map(function (l, i) { return Object.assign({ id: 'l' + i, origen: 'regla', confirmada: true, precio_coste: 1 }, l, { precio_venta: conInc.lineas[i].total }); });
  var d = { id: 'p1', categoria: 'aire_acondicionado', titulo: 'Prueba', created_at: '2026-12-02T10:00:00Z', estado: 'generado', motor_version: '1.4', incidencias: [],
    total_bruto: conInc.total_bruto, total_dto_linea: conInc.total_dto_linea, dto_global_pct: 10, total_venta: conInc.total, total_coste: 100, lineas: filas };
  V.presuVer = { id: 'p1', cargando: false, error: null, datos: d, idioma: 'es' }; V.presuEdit = null;
  var h = vPresupuestoVer();
  comprueba('la ficha: la partida sin el descuento', h.indexOf(eur(conInc.lineas[0].neto)) > -1);
  comprueba('la ficha: suma, descuento y total', h.indexOf('>Suma<') > -1 && h.indexOf('Descuento −10 %') > -1 && h.indexOf(eur(conInc.subtotal)) > -1 && h.indexOf(eur(conInc.total)) > -1);
  comprueba('la ficha: por dentro, el incremento', h.indexOf('+5 % oculto') > -1);
  comprueba('ya no dice «Incluye −10 % al pie»', h.indexOf('Incluye −10 % al pie') < 0);

  var impreso = { innerHTML: '' }, q = document.querySelector;
  document.querySelector = function (s) { return s === '#print' ? impreso : q(s); };
  imprimirPresupuestoHTML(d);
  var pdf = impreso.innerHTML.split('data-salto')[0];
  comprueba('el PDF: la partida sin el descuento', pdf.indexOf(eur(conInc.lineas[0].neto)) > -1 && pdf.indexOf(eur(conInc.lineas[0].total)) < 0);
  comprueba('el PDF: suma y descuento restado', pdf.indexOf('>Suma<') > -1 && pdf.indexOf(eur(conInc.subtotal)) > -1 && pdf.indexOf('Descuento −10 %') > -1 && pdf.indexOf('−' + eur(-conInc.total_dto_global)) > -1);
  comprueba('el PDF: el total, el de después del descuento', pdf.indexOf(eur(conInc.total)) > -1);
  comprueba('el PDF no dice nada del incremento', pdf.indexOf('oculto') < 0 && pdf.toLowerCase().indexOf('incremento') < 0);
  comprueba('ni enseña el precio de antes', pdf.indexOf(eur(8699.75)) < 0);
  imprimirPresupuestoHTML(d, 'en', function (x) { return x; });
  comprueba('en inglés', impreso.innerHTML.indexOf('Discount −10 %') > -1 && impreso.innerHTML.indexOf('>Subtotal<') > -1);
  imprimirPresupuestoHTML(d, 'de', function (x) { return x; });
  comprueba('en alemán', impreso.innerHTML.indexOf('Rabatt −10 %') > -1);
  imprimirPresupuestoHTML(d, 'ca', function (x) { return x; });
  comprueba('en catalán', impreso.innerHTML.indexOf('Descompte −10 %') > -1);
  imprimirPresupuestoHTML(Object.assign({}, d, { dto_global_pct: 0, total_venta: conInc.subtotal, lineas: filas.map(function (l, i) { return Object.assign({}, l, { precio_venta: conInc.lineas[i].neto }); }) }));
  comprueba('sin descuento, el PDF como siempre', impreso.innerHTML.indexOf('>Suma<') < 0 && impreso.innerHTML.indexOf('Descuento') < 0);
  document.querySelector = q; V.user = uAntes; V.presuVer = verAntes; V.presuEdit = editAntes;
})();

titulo('buscar en el catálogo sin acentos, espacios ni guiones');
var cb = BUSQUEDA.claveBusqueda, pb = BUSQUEDA.palabrasBusqueda;
igual('acentos', cb('Batería'), 'bateria');
igual('eñe y cedilla', cb('Añadir Façana'), 'anadirfacana');
igual('diéresis alemana', cb('Lüftung'), 'luftung');
igual('guiones y barras', cb('MultiPlus-II 48/3000'), 'multiplusii483000');
igual('mayúsculas y espacios', cb('  Powerwall  3 '), 'powerwall3');
igual('nada', cb(null), '');
igual('cada palabra, en limpio', pb(' Power  wall 3 ').palabras.join(), 'power,wall,3');
igual('todo junto, por si es una referencia', pb('FV-BYD premium').ref, 'fvbydpremium');
igual('una cifra suelta no se busca como referencia', pb('8').ref, null);
igual('palabras repetidas, una vez', pb('byd BYD').palabras.join(), 'byd');
igual('solo signos: nada que buscar', pb(' - / ').palabras.length, 0);

titulo('pendiente de confirmar: se va al corregir el precio antes de guardar (Enzo, 3-12-2026)');
(function () {
  var pend = { confirmada: false, precio_tarifa: 0, precio_coste: 0 };
  comprueba('con precio puesto, confirmada', quedaConfirmada(pend, { precio_tarifa: 685, precio_coste: 0 }) === true);
  comprueba('solo texto o cantidad (precio a cero): sigue pendiente', quedaConfirmada(pend, { precio_tarifa: 0, precio_coste: 0 }) === false);
  comprueba('solo el coste, sin precio: sigue pendiente', quedaConfirmada(pend, { precio_tarifa: 0, precio_coste: 300 }) === false);
  var parcial = { confirmada: false, precio_tarifa: 120, precio_coste: 80 };
  comprueba('una partida con precio parcial que no se toca: sigue pendiente', quedaConfirmada(parcial, { precio_tarifa: 120, precio_coste: 80 }) === false);
  comprueba('si se le cambia el precio, confirmada', quedaConfirmada(parcial, { precio_tarifa: 150, precio_coste: 80 }) === true);
  comprueba('o el coste, con precio', quedaConfirmada(parcial, { precio_tarifa: 120, precio_coste: 95 }) === true);
  comprueba('quitar el coste (en blanco) también cuenta como cambio', quedaConfirmada(parcial, { precio_tarifa: 120, precio_coste: null }) === true);
  comprueba('la que ya estaba confirmada, sigue', quedaConfirmada({ confirmada: true, precio_tarifa: 10 }, { precio_tarifa: 10 }) === true && quedaConfirmada({ precio_tarifa: 10 }, { precio_tarifa: 0 }) === true);
  var inc = [
    { nivel: 'aviso', codigo: 'precio_pendiente', mensaje: 'Falta el precio de FV-14-004 · Subcuadro para backup: pendiente de confirmar.' },
    { nivel: 'aviso', codigo: 'precio_pendiente', mensaje: 'Falta el precio de FV-14-0041 · Otro: pendiente de confirmar.' },
    { nivel: 'aviso', codigo: 'precio_pendiente', mensaje: 'Falta el precio de FV-09-001 (dentro de Zanja): pendiente de confirmar.' },
    { nivel: 'aviso', codigo: 'otro', mensaje: 'Falta el precio de FV-14-004 · no es de este tipo' },
  ];
  var q = sinAvisosDePrecioPuesto(inc, ['FV-14-004']);
  igual('se va el aviso amarillo de esa referencia y solo ese', q.length + '|' + q.map(function (i) { return i.codigo; }).join(','), '3|precio_pendiente,precio_pendiente,otro');
  comprueba('otra referencia que empieza igual no se toca', q[0].mensaje.indexOf('FV-14-0041') > -1);
  igual('sin referencias, la lista igual', sinAvisosDePrecioPuesto(inc, []).length, 4);
})();
