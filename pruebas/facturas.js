/* Facturas (Enzo, 11-11-2026): lo que la app compone y enseña. La emisión es de
 * Teamleader (función teamleader-factura); aquí se prueba la parte de la app:
 * estados, lo ya facturado, la base de cada modo y que las pantallas pintan. */
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }, { id: 'u1', nombre: 'Colabora', rol: 'colaborador', activo: true }, { id: 'u2', nombre: 'Admin', rol: 'admin', activo: true }];
var HOY = hoyISO();
var dia = function (n) { var d = new Date(HOY + 'T12:00'); d.setDate(d.getDate() + n); return fechaLocal(d); };
var F1 = { id: 'f1', tipo: 'factura', tl_id: 't1', numero: '2026 / 113', estado: 'pagada', pagada: true, fecha: dia(-30), vence: dia(-30), cliente_nombre: 'Ana Pons', entidad: 'SYSEFEN GROUP 2024 SL', base: 5634, iva: 1183.14, total: 6817.14, pendiente: 0, impuestos: [{ pct: 21, base: 5634, cuota: 1183.14 }], lineas: [{ seccion: null, descripcion: 'Anticipo', cantidad: 1, precio: 5634, importe: 5634, iva_pct: 21 }], cobros: [{ importe: 6817.14, fecha: dia(-28) }], hito: { modo: 'porcentaje', pct: 50 }, origen: 'app', presupuesto_id: 'p1' };
var F2 = { id: 'f2', tipo: 'factura', tl_id: 't2', numero: '2026 / 129', estado: 'pendiente', pagada: false, fecha: dia(-10), vence: dia(-5), cliente_nombre: 'Yuri B.', entidad: 'SYSEFEN GROUP 2024 SL', base: 300, iva: 63, total: 363, pendiente: 363, impuestos: [{ pct: 21, base: 300, cuota: 63 }], lineas: [{ descripcion: 'Adelanto', cantidad: 1, precio: 300, importe: 300, iva_pct: 21 }], cobros: [], origen: 'teamleader' };
var F3 = { id: 'f3', tipo: 'factura', tl_id: 't3', numero: null, estado: 'borrador', pagada: false, fecha: HOY, vence: null, cliente_nombre: 'Ana Pons', entidad: 'SYSEFEN GROUP 2024 SL', base: 1000, iva: 210, total: 1210, pendiente: 1210, impuestos: [{ pct: 21, base: 1000, cuota: 210 }], lineas: [{ seccion: 'Equipos', descripcion: 'Bomba', cantidad: 1, precio: 1000, importe: 1000, iva_pct: 21 }], cobros: [], origen: 'app', presupuesto_id: 'p1' };
var F4 = { id: 'f4', tipo: 'factura', tl_id: 't4', numero: '2026 / 90', estado: 'pagada', pagada: true, fecha: dia(-60), vence: dia(-60), cliente_nombre: 'Marc', entidad: 'de San Miguel Sistemas de Eficiencia Energética SLU', base: 2000, iva: 420, total: 2420, pendiente: 0, impuestos: [{ pct: 21, base: 2000, cuota: 420 }], lineas: [{ descripcion: 'Trabajos', cantidad: 1, precio: 2000, importe: 2000, iva_pct: 21 }], cobros: [], origen: 'teamleader' };
var A4 = { id: 'a4', tipo: 'abono', tl_id: 'ta4', numero: 'R2026 / 9', estado: 'emitido', fecha: dia(-50), cliente_nombre: 'Marc', entidad: 'de San Miguel Sistemas de Eficiencia Energética SLU', base: 2000, iva: 420, total: 2420, tl_factura_abonada_id: 't4', impuestos: [{ pct: 21, base: 2000, cuota: 420 }], lineas: [{ descripcion: 'ABONO', cantidad: 1, precio: 2000, importe: 2000, iva_pct: 21 }], cobros: [], origen: 'teamleader' };
var F5 = { id: 'f5', tipo: 'factura', tl_id: 't5', numero: '2026 / 131', estado: 'pendiente', pagada: false, fecha: HOY, vence: dia(20), cliente_nombre: 'Luz', entidad: 'SYSEFEN GROUP 2024 SL', base: 100, iva: 10, total: 110, pendiente: 110, impuestos: [{ pct: 10, base: 100, cuota: 10 }], lineas: [], cobros: [], origen: 'app' };
var TODAS = [F3, F5, F2, F1, A4, F4];

titulo('quién factura');
V.user = { id: 'u1' };
comprueba('un colaborador no', !puedeFacturar() && vAjustes().indexOf('data-a="fac_abrir"') < 0);
V.user = { id: 'u2' };
comprueba('Administración sí', puedeFacturar() && vAjustes().indexOf('data-a="fac_abrir"') > 0);
V.user = { id: 'u0' };
comprueba('presupuestos sí, con su pestaña «Facturas» en la barra de abajo', puedeFacturar() && /data-v="facturas"/.test(nav('facturas')) && nav('facturas').indexOf('Facturas') > 0);
comprueba('y ya no va dentro de Presupuestos ni en su perfil', vPresupuestos().indexOf('fac_abrir') < 0 && vAjustes().indexOf('data-a="fac_abrir"') < 0);
V.user = { id: 'u1' };
comprueba('el colaborador no tiene la pestaña', !/data-v="facturas"/.test(nav('agenda')));
V.user = { id: 'u0' };

titulo('los estados, como en Teamleader');
var ab = facAbonadas(TODAS);
igual('las abonadas, por su id de Teamleader', JSON.stringify(ab), '{"t4":2000}');
igual('borrador', facEstado(F3, ab).k, 'borrador');
igual('pagada', facEstado(F1, ab).txt, 'Pagado');
igual('con el vencimiento pasado, vencida con sus días', facEstado(F2, ab).txt, 'Vencido (5 d)');
igual('sin vencer, por cobrar', facEstado(F5, ab).k, 'pendiente');
igual('la que tiene un abono por todo, abonada', facEstado(F4, ab).k, 'abonada');
igual('y se rotula «anulada», que «abonada» se leía como «pagada»', facEstado(F4, ab).txt, 'Anulada · abono');
igual('un abono parcial no la da por abonada', facEstado(F4, { t4: 500 }).k, 'pagada');
igual('el abono', facEstado(A4, ab).k, 'abono');

titulo('la lista');
V.fac = null; var FF = facEstadoBase(); FF.lista = TODAS; V.view = 'facturas';
var hl = vFacturas();
comprueba('salen todas con su número, y el borrador como tal', hl.indexOf('2026 / 113') > 0 && hl.indexOf('>Borrador<') > 0 && hl.indexOf('R2026 / 9') > 0);
comprueba('dice lo que queda por cobrar', hl.indexOf('por cobrar 473,00') > 0);
comprueba('la otra empresa se nombra; SYSEFEN GROUP no hace falta', hl.indexOf('de San Miguel') > 0 && hl.indexOf('SYSEFEN GROUP 2024 SL</div>') < 0);
FF.filtro = 'pendiente';
igual('«por cobrar» incluye las vencidas', facFiltradas().map(function (f) { return f.id; }).join(','), 'f5,f2');
FF.filtro = 'vencida'; igual('vencidas', facFiltradas().map(function (f) { return f.id; }).join(','), 'f2');
FF.filtro = 'abono'; igual('abonos', facFiltradas().map(function (f) { return f.id; }).join(','), 'a4');
FF.filtro = 'todas'; FF.buscar = 'pons';
igual('el buscador mira el cliente', facFiltradas().map(function (f) { return f.id; }).join(','), 'f3,f1');
FF.buscar = '129'; igual('y el número', facFiltradas().map(function (f) { return f.id; }).join(','), 'f2');
FF.buscar = '';

titulo('lo ya facturado de un presupuesto');
igual('cuentan las que tienen número, no los borradores', facFacturado([F1, F3]), 5634);
igual('y se restan los abonos', facFacturado([F4, A4]), 0);
V.presuVer = { id: 'p1', facturas: [F1, F3] };
var card = facPresuHTML({ id: 'p1', respuesta_cliente: 'aceptado', total_venta: 11268 });
comprueba('la tarjeta del presupuesto: facturado, lo que queda y el borrador pendiente', card.indexOf('Facturado 5634,00 € de 11.268,00 €') > 0 && card.indexOf('(50 %)') > 0 && card.indexOf('quedan 5634,00') > 0 && card.indexOf('1 borrador sin contabilizar') > 0 && card.indexOf('data-a="fac_nueva" data-pid="p1"') > 0);
comprueba('sin aceptar y sin facturas, no sale', facPresuHTML({ id: 'p1', respuesta_cliente: 'pendiente', total_venta: 100 }) === '' || (V.presuVer.facturas = []) && facPresuHTML({ id: 'p1', respuesta_cliente: 'pendiente', total_venta: 100 }) === '');
V.presuVer.facturas = [F1, F3];
V.user = { id: 'u1' };
comprueba('un colaborador no ve la tarjeta', facPresuHTML({ id: 'p1', respuesta_cliente: 'aceptado', total_venta: 11268 }) === '');
V.user = { id: 'u0' };

titulo('hacer una factura desde un presupuesto');
var OP = { entidades: [{ id: 'e1', nombre: 'SYSEFEN GROUP 2024 SL' }, { id: 'e2', nombre: 'San Miguel' }], entidad_id: 'e1',
  ivas: { e1: [{ id: 'i0', nombre: 'Ventas 0% IVA', pct: 0 }, { id: 'iue', nombre: 'Ventas dentro de la UE', pct: 0 }, { id: 'i10', nombre: 'Ventas 10% IVA', pct: 10 }, { id: 'i21', nombre: 'Ventas 21% IVA', pct: 21 }], e2: [{ id: 'j21', nombre: 'Ventas 21% IVA', pct: 21 }] },
  formas_pago: [{ type: 'cash', days: 0 }, { type: 'after_invoice_date', days: 30 }],
  cliente: { id: 'c1', nombre: 'Ana Pons', nif: '43000000A', en_teamleader: true },
  presupuesto: { id: 'p1', titulo: 'Batería Tesla', numero: '2026/712', total: 11268, aceptado: true, en_teamleader: true },
  lineas: [{ id: 'l1', seccion: 'Equipos', descripcion: 'BATERIA TESLA POWERWALL 3', cantidad: 1, precio_venta: 9405 }, { id: 'l2', seccion: 'Equipos', descripcion: 'Accesorios', cantidad: 3, precio_venta: 900 }, { id: 'l3', seccion: 'Instalación', descripcion: 'Mano de obra', cantidad: 1, precio_venta: 963 }],
  facturas: [F1, F3] };
var nueva = function (v) { var s = { tipo: 'facNueva', presupuestoId: 'p1', cargando: false, op: OP, err: null, busy: false,
  v: Object.assign({ entidad: 'e1', modo: 'porcentaje', pct: '50', importe: '', concepto: '', iva: '', fecha: HOY, pago: 'cash:0', nota: '', partidas: { l1: { on: true, cant: '1' }, l2: { on: true, cant: '3' }, l3: { on: true, cant: '1' } }, descontar: {}, lineas: [{ descripcion: '', cantidad: '1', precio: '' }] }, v || {}) };
  if (!s.v.iva) s.v.iva = facIvaPorDefecto(s); return s; };
var s1 = nueva();
igual('el IVA por defecto es el 21 %', s1.v.iva, 'i21');
igual('los tipos, del mayor al menor', facIvasDe(s1).map(function (i) { return i.pct; }).join(','), '21,10,0,0');
igual('50 % del presupuesto', JSON.stringify(facBase(s1)), '{"bruto":5634,"resta":0,"base":5634}');
igual('un importe', facBase(nueva({ modo: 'importe', importe: '1.234,5'.replace('.', '') })).base, 1234.5);
igual('partidas: solo lo marcado y la cantidad puesta', facBase(nueva({ modo: 'partidas', partidas: { l1: { on: false, cant: '1' }, l2: { on: true, cant: '2' }, l3: { on: true, cant: '1' } } })).base, 1563);
igual('no deja facturar más cantidad de la que hay', facBase(nueva({ modo: 'partidas', partidas: { l1: { on: false, cant: '1' }, l2: { on: true, cant: '9' }, l3: { on: false, cant: '1' } } })).base, 900);
igual('los anticipos que se pueden restar: con número y de una línea', facAnticipos(s1).map(function (f) { return f.numero; }).join(','), '2026 / 113');
var sR = nueva({ modo: 'resto', descontar: { f1: true } });
igual('lo que queda: todo menos el anticipo', JSON.stringify(facBase(sR)), '{"bruto":11268,"resta":5634,"base":5634}');
igual('sin restar, todo', facBase(nueva({ modo: 'resto' })).base, 11268);
var hn = facNuevaSheetHTML(sR);
comprueba('la hoja: modos, anticipo a restar, IVA y previa', hn.indexOf('Todo / lo que queda') > 0 && hn.indexOf('Restar anticipos ya facturados') > 0 && hn.indexOf('2026 / 113') > 0 && hn.indexOf('>21 %<') > 0 && hn.indexOf('dentro de la UE (0 %)') > 0 && hn.indexOf('Crear borrador') > 0);
comprueba('la previa: base, IVA, total y lo que lleva facturado', facPreviaHTML(sR).indexOf('5634,00') > 0 && facPreviaHTML(sR).indexOf('1183,14') > 0 && facPreviaHTML(sR).indexOf('6817,14') > 0 && facPreviaHTML(sR).indexOf('(100 %)') > 0);
comprueba('avisa si se pasa del presupuesto', facPreviaHTML(nueva({ modo: 'resto' })).indexOf('pasa del presupuesto') > 0);
comprueba('al 10 % cambia la cuota', facPreviaHTML(nueva({ iva: 'i10' })).indexOf('563,40') > 0);
comprueba('por partidas enseña cada línea con su casilla', facNuevaSheetHTML(nueva({ modo: 'partidas' })).indexOf('data-f="fac:p:l2:cant"') > 0);
var sNo = nueva(); sNo.op = Object.assign({}, OP, { presupuesto: Object.assign({}, OP.presupuesto, { aceptado: false }), cliente: Object.assign({}, OP.cliente, { en_teamleader: false, nif: '' }) });
var hno = facNuevaSheetHTML(sNo);
comprueba('avisa si no está aceptado, si el cliente no está en Teamleader o no tiene NIF', hno.indexOf('todavía no está aceptado') > 0 && hno.indexOf('no está en Teamleader') > 0 && hno.indexOf('no tiene NIF') > 0);
var sL = nueva({ modo: 'libre', lineas: [{ descripcion: 'Legalización', cantidad: '2', precio: '250' }, { descripcion: 'Visita', cantidad: '1', precio: '75,5' }] }); sL.op = Object.assign({}, OP, { presupuesto: null, lineas: [], facturas: [] });
igual('factura libre: suma de sus líneas', facBase(sL).base, 575.5);
comprueba('y su hoja con las líneas editables', facNuevaSheetHTML(sL).indexOf('data-f="fac:l:1:precio"') > 0 && facNuevaSheetHTML(sL).indexOf('Qué se factura') < 0);

titulo('ver una factura');
var ver = function (f, extra) { return facVerSheetHTML(Object.assign({ tipo: 'facVer', id: f.id, f: f, busy: false, confirmar: '', v: { fecha: HOY, importe: '', concepto: '' }, abonadas: {} }, extra || {})); };
var hb = ver(F3);
comprueba('un borrador: contabilizar, PDF y borrar; ni cobro ni abono', hb.indexOf('data-k="contabilizar"') > 0 && hb.indexOf('data-a="fac_pdf"') > 0 && hb.indexOf('data-k="borrar"') > 0 && hb.indexOf('data-k="cobro"') < 0 && hb.indexOf('data-k="abonar"') < 0);
comprueba('con la plantilla de la factura: banda verde, contenidos y totales', hb.indexOf('background:#76923c') > 0 && hb.indexOf('Descripción') > 0);
comprueba('con sus contenidos y totales', hb.indexOf('Equipos') > 0 && /Total IVA excl\.<\/span><span>1000,00/.test(hb) && /IVA 21%<\/span><span>210,00/.test(hb) && /Cantidad total<\/span><span>1210,00/.test(hb));
var hc = ver(F3, { confirmar: 'contabilizar' });
comprueba('contabilizar pide confirmación y avisa de que no se deshace', hc.indexOf('ya no se puede cambiar ni borrar') > 0 && hc.indexOf('data-a="fac_contabilizar"') > 0);
var hp = ver(F2);
comprueba('una por cobrar: apuntar cobro y abonar, no borrar', hp.indexOf('data-k="cobro"') > 0 && hp.indexOf('data-k="abonar"') > 0 && hp.indexOf('data-k="borrar"') < 0 && hp.indexOf('Por cobrar: 363,00') > 0);
var hpg = ver(F1);
comprueba('una pagada enseña el cobro y deja abonar', hpg.indexOf('Cobrado 6817,14') > 0 && hpg.indexOf('data-k="abonar"') > 0 && hpg.indexOf('data-k="cobro"') < 0);
comprueba('una ya abonada no se abona otra vez', ver(F4, { abonadas: { t4: 2000 } }).indexOf('data-k="abonar"') < 0);
comprueba('un abono tiene su PDF y no se abona ni se cobra', ver(A4).indexOf('data-a="fac_pdf"') > 0 && ver(A4).indexOf('data-k="abonar"') < 0 && ver(A4).indexOf('data-k="cobro"') < 0 && ver(A4).indexOf('data-k="quitarCobro"') < 0 && ver(A4).indexOf('Abono R2026 / 9') > 0);

titulo('marcar como pagada, quitar el cobro y no confundir el abono (Enzo, 23-12-2026)');
comprueba('el botón dice «Marcar como pagada»', />Marcar como pagada<\/button>/.test(hp) && hp.indexOf('Apuntar cobro') < 0);
var hk = ver(F2, { confirmar: 'cobro', v: { fecha: HOY, importe: '363,00', concepto: '' } });
comprueba('y su hoja explica que es apuntar el cobro, entero o una parte', hk.indexOf('Marcar como pagada</div>') > 0 && hk.indexOf('con una parte, sigue por cobrar el resto') > 0 && /data-a="fac_cobro"[^>]*>Marcar como pagada</.test(hk));
comprueba('una por cobrar no tiene cobro que quitar', hp.indexOf('data-k="quitarCobro"') < 0);
comprueba('una pagada sí: «Quitar el cobro»', hpg.indexOf('data-k="quitarCobro"') > 0 && />Quitar el cobro<\/button>/.test(hpg));
var hq = ver(F1, { confirmar: 'quitarCobro' });
comprueba('pide confirmación y dice lo que hace', hq.indexOf('la deja <b>por cobrar</b>') > 0 && /data-a="fac_quitarCobro"[^>]*>Quitar el cobro</.test(hq) && hq.indexOf('Dejarlo como está') > 0);
var FP = Object.assign({}, F2, { cobros: [{ importe: 100, fecha: HOY }, { importe: 50, fecha: HOY }] });
comprueba('una cobrada a medias: se puede acabar de pagar o quitar lo apuntado', ver(FP).indexOf('data-k="cobro"') > 0 && ver(FP).indexOf('data-k="quitarCobro"') > 0 && ver(FP, { confirmar: 'quitarCobro' }).indexOf('los 2 cobros apuntados') > 0);
comprueba('un borrador, ni lo uno ni lo otro', hb.indexOf('data-k="quitarCobro"') < 0 && hb.indexOf('Marcar como pagada') < 0);
var F6 = Object.assign({}, F5, { id: 'f6', tl_id: 't6', numero: '2026 / 145' });
var h6 = ver(F6, { abonadas: { t6: 100 } });
comprueba('una con un abono puesto por error se puede marcar como pagada igualmente', h6.indexOf('Anulada · abono') > 0 && h6.indexOf('data-k="cobro"') > 0 && h6.indexOf('data-k="abonar"') < 0);
comprueba('el botón del abono ya no se llama «Abonar»', />Hacer abono \(rectificativa\)<\/button>/.test(hp) && !/>Abonar<\/button>/.test(hp));
var ha = ver(F2, { confirmar: 'abonar' });
comprueba('y su hoja avisa de que no es marcarla como pagada', /id="fac-abono-ojo"[^>]*><b>Esto no es marcarla como pagada\.<\/b>/.test(ha) && ha.indexOf('desde la app no se puede borrar') > 0 && ha.indexOf('data-a="fac_abonar"') > 0);
comprueba('un abono contabilizado tiene «Borrar este abono»', ver(A4).indexOf('data-k="borrarAbono"') > 0 && ver(F1).indexOf('data-k="borrarAbono"') < 0);
var hx = ver(A4, { confirmar: 'borrarAbono' });
comprueba('que explica que se borra en la web de Teamleader, solo el último, y luego se comprueba', hx.indexOf('solo desde su web') > 0 && hx.indexOf('<b>último</b> de su serie') > 0 && /data-a="fac_refrescar"[^>]*>Ya lo he borrado allí</.test(hx));
var fnT = read(RUTA_TMP + '/teamleader-factura.ts');
var trozoT = (function () { var a = fnT.indexOf('// --- PURO: inicio (cobros y borrados)'), b = fnT.indexOf('// --- PURO: fin (cobros y borrados)'); return fnT.slice(a, b).replace(/: any\b/g, ''); })();
var FT = new Function(trozoT + '\n return { tieneCobro: tieneCobro, yaNoExiste: yaNoExiste };')();
comprueba('la función: tiene cobro la pagada y la cobrada a medias', FT.tieneCobro({ pagada: true }) && FT.tieneCobro({ estado: 'pagada' }) && FT.tieneCobro({ estado: 'pendiente', cobros: [{ importe: 1 }] }));
comprueba('y no la que está por cobrar', !FT.tieneCobro({ estado: 'pendiente', pagada: false, cobros: [] }) && !FT.tieneCobro(null));
comprueba('quitar el cobro llama a invoices.removePayments, mirando antes en Teamleader', /if \(a === 'quitar_cobro'\) \{[\s\S]{0,420}const hoy = await otraVez\(\);\s+if \(!tieneCobro\(hoy\)\) throw new Aviso[\s\S]{0,160}await crm\(token, 'invoices\.removePayments', \{ id: f\.tl_id \}\);/.test(fnT));
comprueba('un documento que Teamleader ya no tiene: solo con su 404 y su texto', FT.yaNoExiste(404, 'creditNotes.info: No CreditNote found for id: x') && FT.yaNoExiste(404, 'invoices.info: No Invoice found for id: x'));
comprueba('un 404 de ruta, un 500 o un corte no borran nada', !FT.yaNoExiste(404, 'creditNotes.info: 404 page not found') && !FT.yaNoExiste(500, 'No Invoice found') && !FT.yaNoExiste(undefined, 'Failed to fetch') && !FT.yaNoExiste(429, ''));
comprueba('al actualizar, lo que ya no está en Teamleader se quita del espejo', /if \(a === 'refrescar'\) \{[\s\S]{0,420}if \(!yaNoExiste\(\(e as any\)\.status, \(e as Error\)\.message\)\) throw e;\s+await sb\.from\('facturas'\)\.delete\(\)\.eq\('id', f\.id\);[\s\S]{0,260}borrada: true/.test(fnT));
comprueba('la función no intenta borrar abonos en Teamleader: su API no lo tiene', fnT.indexOf('creditNotes.delete') < 0);
titulo('editar un borrador');
var sE = { tipo: 'facEditar', id: 'f3', cargando: false, err: null, busy: false, f: F3, ivas: [{ id: 'i21', nombre: 'Ventas 21% IVA', pct: 21 }, { id: 'i10', nombre: 'Ventas 10% IVA', pct: 10 }, { id: 'iue', nombre: 'Ventas dentro de la UE', pct: 0 }], pagos: [{ type: 'cash', days: 0 }, { type: 'after_invoice_date', days: 30 }],
  v: { fecha: HOY, pago: 'cash:0', nota: '', lineas: [{ seccion: 'Equipos', descripcion: 'Bomba', detalle: 'Detalle largo', cantidad: '2', precio: '500', dto: '10', iva: 'i21' }, { seccion: 'Equipos', descripcion: 'Montaje', detalle: '', cantidad: '1', precio: '100', dto: '', iva: 'i10' }] } };
var he = facEditarSheetHTML(sE);
comprueba('cada línea con su concepto, cantidad, precio, descuento e IVA', he.indexOf('data-f="fac:e:0:descripcion"') > 0 && he.indexOf('data-f="fac:e:1:precio"') > 0 && he.indexOf('data-f="fac:e:0:dto"') > 0 && he.indexOf('IVA dentro de la UE (0 %)') > 0 && he.indexOf('data-a="fac_edGuardar"') > 0);
comprueba('la sección solo se pide donde cambia', (he.match(/fac:e:\d+:seccion/g) || []).length === 1);
comprueba('los totales cuentan el descuento y el IVA de cada línea', facEditarTotales(sE).indexOf('1000,00') > 0 && facEditarTotales(sE).indexOf('199,00') > 0 && facEditarTotales(sE).indexOf('1199,00') > 0);
comprueba('un borrador se puede editar desde su hoja; una contabilizada no', ver(F3).indexOf('data-a="fac_editar"') > 0 && ver(F2).indexOf('data-a="fac_editar"') < 0);

titulo('ver el PDF y enviarla al cliente');
comprueba('el botón dice «Ver PDF»', ver(F1).indexOf('>Ver PDF<') > 0);
comprueba('una contabilizada se puede enviar; un borrador no', ver(F2).indexOf('data-a="fac_correoAbrir"') > 0 && ver(F3).indexOf('fac_correoAbrir') < 0);
var hco = ver(F2, { confirmar: 'correo', v: { fecha: HOY, importe: '', concepto: '', para: 'cliente@correo.com', cc: '', asunto: 'Factura 2026 / 129 · Sysefen', texto: 'Hola:\n\nTe adjuntamos la factura.' } });
comprueba('el correo: para, copia, asunto y mensaje editables, y de dónde sale', hco.indexOf('data-f="fac:v:para"') > 0 && hco.indexOf('value="cliente@correo.com"') > 0 && hco.indexOf('data-f="fac:v:texto"') > 0 && hco.indexOf('contacto@sysefen.com') > 0 && hco.indexOf('noreply@') < 0 && hco.indexOf('data-a="fac_correo"') > 0);
comprueba('si ya se envió, lo dice y ofrece volver a enviar', ver(Object.assign({}, F2, { enviada_app_at: '2026-11-11T09:00:00Z', enviada_app_a: 'cliente@correo.com' })).indexOf('Enviada por correo a cliente@correo.com el 11/11/2026') > 0 && ver(Object.assign({}, F2, { enviada_app_at: '2026-11-11T09:00:00Z' })).indexOf('Volver a enviar') > 0);

titulo('el paquete de la gestoría');
igual('un trimestre', JSON.stringify(facPeriodo('2026', 'T4')), '{"desde":"2026-10-01","hasta":"2026-12-31","etiqueta":"2026-T4","nombre":"4.º trimestre de 2026"}');
igual('un mes, con su último día', JSON.stringify(facPeriodo('2024', '2')), '{"desde":"2024-02-01","hasta":"2024-02-29","etiqueta":"2024-02","nombre":"febrero de 2024"}');
igual('el año entero', facPeriodo('2026', 'anio').desde + '/' + facPeriodo('2026', 'anio').hasta, '2026-01-01/2026-12-31');
var LG = [{ tipo: 'factura', numero: '2026 / 1', fecha: '2026-10-05', entidad: 'SYSEFEN GROUP 2024 SL', base: 1000, iva: 210, total: 1210 }, { tipo: 'factura', numero: '2026 / 2', fecha: '2026-11-06', entidad: 'SYSEFEN GROUP 2024 SL', base: 300, iva: 30, total: 330 },
  { tipo: 'abono', numero: 'R2026 / 1', fecha: '2026-11-08', entidad: 'SYSEFEN GROUP 2024 SL', base: 200, iva: 42, total: 242 }, { tipo: 'factura', numero: null, fecha: '2026-11-09', entidad: 'SYSEFEN GROUP 2024 SL', base: 999, iva: 0, total: 999 },
  { tipo: 'factura', numero: '2026 / 9', fecha: '2026-11-09', entidad: 'San Miguel', base: 50, iva: 10.5, total: 60.5 }, { tipo: 'factura', numero: '2026 / 0', fecha: '2026-09-30', entidad: 'SYSEFEN GROUP 2024 SL', base: 7, iva: 1.47, total: 8.47 }];
var rg = facDelPeriodo(LG, facPeriodo('2026', 'T4'), 'SYSEFEN GROUP 2024 SL');
igual('solo las contabilizadas del periodo y de esa empresa; los abonos restan', rg.facturas + '/' + rg.abonos + '/' + rg.base + '/' + rg.iva + '/' + rg.total, '2/1/1100/198/1298');
igual('un mes', facDelPeriodo(LG, facPeriodo('2026', '11'), 'SYSEFEN GROUP 2024 SL').fs.length, 2);
V.fac = null; facEstadoBase().lista = LG;
var hg = facGestoriaSheetHTML({ tipo: 'facGestoria', anio: '2026', k: 'T4', entidad: 'SYSEFEN GROUP 2024 SL', empresas: ['SYSEFEN GROUP 2024 SL', 'San Miguel'], busy: false, txt: '' });
comprueba('la hoja: empresa, año, trimestres, meses y el resumen del periodo', hg.indexOf('data-a="fac_gesEmp"') > 0 && hg.indexOf('data-k="T4"') > 0 && hg.indexOf('data-k="11"') > 0 && hg.indexOf('2 facturas y 1 abono') > 0 && hg.indexOf('1100,00') > 0 && hg.indexOf('Descargar el ZIP') > 0);
comprueba('sin facturas en el periodo no deja descargar', /fac_gesDescargar"[^>]*disabled/.test(facGestoriaSheetHTML({ tipo: 'facGestoria', anio: '2026', k: 'T1', entidad: 'SYSEFEN GROUP 2024 SL', empresas: ['SYSEFEN GROUP 2024 SL'], busy: false, txt: '' })));
comprueba('la lista tiene el botón de la gestoría', (V.view = 'facturas', vFacturas().indexOf('data-a="fac_gestoria"') > 0));
titulo('marcar como pagada y quitar el cobro: lo que se le pide al servidor');
var pedF = [], dbF = visitasDB, respF = null;
visitasDB = new Proxy({}, { get: function (t, k) {
  if (k !== 'facturar') return function () { return Promise.resolve([]); };
  return function (c) { pedF.push(JSON.parse(JSON.stringify(c))); return typeof respF === 'function' ? respF(c) : Promise.resolve(respF); };
} });
var hoja = function (f, confirmar, v) { V.user = { id: 'u0' }; V.view = 'facturas'; V.sheet = { tipo: 'facVer', id: f.id, f: f, err: null, busy: false, confirmar: confirmar || '', v: Object.assign({ fecha: HOY, importe: '', concepto: '' }, v || {}), abonadas: {} }; return V.sheet; };
V.user = { id: 'u0' }; V.view = 'facturas';
hoja(F1, 'quitarCobro'); respF = { ok: true, factura: Object.assign({}, F1, { estado: 'pendiente', pagada: false, pendiente: 6817.14, cobros: [] }) };
var finF = A.fac('fac_quitarCobro', {}).then(function () {
  comprueba('quitar el cobro pide «quitar_cobro» de esa factura', pedF.length === 1 && pedF[0].accion === 'quitar_cobro' && pedF[0].id === 'f1');
  comprueba('y la hoja queda con la factura por cobrar, lista para marcarla otra vez', V.sheet && V.sheet.f.pagada === false && V.sheet.confirmar === '' && facVerSheetHTML(V.sheet).indexOf('data-k="cobro"') > 0 && facVerSheetHTML(V.sheet).indexOf('data-k="quitarCobro"') < 0);
  pedF = []; hoja(F2, 'cobro', { importe: '363,00' }); respF = { ok: true, factura: Object.assign({}, F2, { estado: 'pagada', pagada: true, pendiente: 0, cobros: [{ importe: 363, fecha: HOY }] }) };
  return A.fac('fac_cobro', {});
}).then(function () {
  comprueba('marcar como pagada pide «cobro» con el importe y la fecha', pedF.length === 1 && pedF[0].accion === 'cobro' && pedF[0].id === 'f2' && pedF[0].importe === '363,00' && pedF[0].fecha === HOY);
  comprueba('y después se puede quitar', facVerSheetHTML(V.sheet).indexOf('data-k="quitarCobro"') > 0);
  pedF = []; hoja(A4, 'borrarAbono'); respF = { ok: true, borrada: true, tipo: 'abono', numero: 'R2026 / 9' };
  return A.fac('fac_refrescar', {});
}).then(function () {
  comprueba('«ya lo he borrado allí» lo comprueba con Teamleader', pedF.length === 1 && pedF[0].accion === 'refrescar' && pedF[0].id === 'a4');
  comprueba('y si ya no está, la hoja se cierra', V.sheet === null);
  pedF = []; hoja(A4, 'borrarAbono'); respF = { ok: true, factura: A4 };
  return A.fac('fac_refrescar', {});
}).then(function () {
  comprueba('si Teamleader lo sigue teniendo, la hoja sigue abierta con el abono', V.sheet && V.sheet.f.id === 'a4' && V.sheet.confirmar === '');
  visitasDB = dbF; V.sheet = null;
  V.user = null; V.fac = null; V.presuVer = null; V.view = 'login';
  resultado();
}).catch(function (e) { visitasDB = dbF; print('ERROR: ' + e + '\n' + (e.stack || '')); });
