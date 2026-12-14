/* Seguimiento por cliente (sql/etapa71): aplazados, próxima acción y el
 * tablero por fases. */

var hoy = hoyISO();
function dias(n) { var d = new Date(); d.setDate(d.getDate() + n); return fechaLocal(d); }
igual('aplazado manda sobre todo lo pendiente', agEstadoCliente({ citas: [], visitas: [], aplazado_hasta: dias(60), aplazado_motivo: 'Subvención de enero' }).k, 'aplazado');
igual('…y también sobre un presupuesto aceptado (16-10-2026: una obra aceptada que se pospone)', agEstadoCliente({ citas: [], visitas: [], aplazado_hasta: dias(60), presupuestos: [{ id: 'p', created_at: '1', respuesta_cliente: 'aceptado' }] }).k, 'aplazado');
igual('un aplazamiento ya vencido no cuenta', agEstadoCliente({ citas: [], visitas: [], aplazado_hasta: dias(-1) }).k, 'sin_cita');
comprueba('el texto lleva el motivo', agEstadoCliente({ citas: [], visitas: [], aplazado_hasta: dias(10), aplazado_motivo: 'Subvención de enero' }).txt.indexOf('Subvención de enero') > -1);

var cols = tableroColumnas([
  { id: 'a', nombre: 'Ana', citas: [], visitas: [] },
  { id: 'b', nombre: 'Bea', citas: [{ estado: 'pendiente', inicio: new Date(Date.now() + 86400000).toISOString() }], visitas: [] },
  { id: 'c', nombre: 'Cai', citas: [], visitas: [], aplazado_hasta: dias(30) },
  { id: 'd', nombre: 'Dani', citas: [], visitas: [], presupuestos: [{ id: 'p1', created_at: '1', estado: 'enviado', enviado_cliente_at: '2026-10-01' }] },
  { id: 'e', nombre: 'Eva', citas: [], visitas: [], sin_cita_motivo: 'Ya tiene obra' },
]);
var por = {}; cols.forEach(function (c) { por[c.k] = c.clientes.map(function (x) { return x.c.nombre; }).join(','); });
igual('nuevos sin cita', por.sin_cita, 'Ana');
igual('citados', por.citado, 'Bea');
igual('aplazados', por.aplazado, 'Cai');
igual('esperando respuesta', por.esperando, 'Dani');
igual('resueltos sin cita', por.sin_cita_ok, 'Eva');
igual('doce columnas siempre (No responden, Finalizados y Otros, V26.2)', cols.length, 12);
comprueba('ya no hay columna «En Teamleader»', !cols.some(function (c) { return c.k === 'teamleader'; }));
igual('«se presupuesta sin visita» va con los visitados', agEstadoCliente({ citas: [], visitas: [], sin_cita_motivo: SIN_VISITA }).k, 'visitado');
igual('y lo dice', agEstadoCliente({ citas: [], visitas: [], sin_cita_motivo: SIN_VISITA }).txt, 'Por presupuestar · sin visita');
// El caso de Inma (16-10-2026): una cita pendiente ya pasada que nadie cerró no
// debe dejar al cliente clavado en «citado» si se dice que se presupuesta sin
// visita, ni si la cita se marca visitada (visita hecha fuera de la app).
var ayer = (function () { var t = new Date(); t.setDate(t.getDate() - 1); return fechaLocal(t.toISOString()) + 'T10:00:00'; })();
var manana = (function () { var t = new Date(); t.setDate(t.getDate() + 1); return fechaLocal(t.toISOString()) + 'T10:00:00'; })();
igual('cita pasada sin cerrar + «sin visita» = visitado', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: ayer }], visitas: [], sin_cita_motivo: SIN_VISITA }).k, 'visitado');
igual('pero una cita FUTURA gana: citado', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: manana }], visitas: [], sin_cita_motivo: SIN_VISITA }).k, 'citado');
var hoyT = agHoy() + 'T18:00:00';
igual('una cita pendiente de HOY ya no lo retiene: visitado', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: hoyT }], visitas: [], sin_cita_motivo: SIN_VISITA }).k, 'visitado');
var vis = agEstadoCliente({ citas: [{ estado: 'visitada', inicio: ayer }], visitas: [] });
comprueba('cita marcada visitada sin ficha = visitado, por presupuestar', vis.k === 'visitado' && /sin ficha/.test(vis.txt));
// Enzo, 14-12-2026: «una visita cuando ya pase el día ese cliente pase a Visitados por
// presupuestar, así no se nos olvida si es que la visita no se cerró manualmente».
var caducada = agEstadoCliente({ citas: [{ id: 'ct1', estado: 'pendiente', inicio: ayer }], visitas: [] });
igual('cita pasada pendiente sin más: pasa a visitados', caducada.k, 'visitado');
comprueba('y dice que la cita está sin cerrar', /^Cita del .+ sin cerrar · por presupuestar$/.test(caducada.txt));
igual('y cuál es', caducada.cita_sin_cerrar, 'ct1');
igual('la cita de HOY aún no ha pasado: citado', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: hoyT }], visitas: [] }).k, 'citado');
var conNueva = agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: ayer }, { estado: 'pendiente', inicio: manana }], visitas: [] });
igual('una vieja sin cerrar y otra cita nueva: citado', conNueva.k, 'citado');
igual('con la fecha de la nueva, no la de la vieja', conNueva.txt, 'Citado · ' + fechaCorta(manana) + ' ' + agHora(manana));
igual('una vieja sin cerrar y otra de hoy: citado, hoy', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: ayer }, { estado: 'pendiente', inicio: hoyT }], visitas: [] }).txt.slice(0, 12), 'Citado · hoy');
igual('si se marca «no estaba», deja de estar en visitados', agEstadoCliente({ citas: [{ estado: 'no_estaba', inicio: ayer }], visitas: [] }).k, 'sin_cita');
igual('anulada, tampoco', agEstadoCliente({ citas: [{ estado: 'anulada', inicio: ayer }], visitas: [] }).k, 'sin_cita');
igual('aplazado sigue mandando sobre la cita sin cerrar', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: ayer }], visitas: [], aplazado_hasta: dias(20) }).k, 'aplazado');
igual('en el tablero cae en «Visitados · por presupuestar»', tableroColumnas([{ id: 'z', nombre: 'Zoe', citas: [{ estado: 'pendiente', inicio: ayer }], visitas: [] }]).filter(function (c) { return c.k === 'visitado'; })[0].clientes.length, 1);
igual('visitado manda sobre una cita posterior', agEstadoCliente({ citas: [{ estado: 'pendiente', inicio: new Date(Date.now() + 86400000).toISOString() }], visitas: [{ id: 'v', estado: 'completada' }] }).k, 'visitado');
comprueba('las tarjetas del tablero se pueden arrastrar y tienen «⋯»', (function () { V.agenda.clientes = [{ id: 'a', nombre: 'Ana', citas: [], visitas: [] }]; V.agenda.buscar = ''; var h = tableroHTML(); return h.indexOf('draggable="true"') >= 0 && h.indexOf('data-a="tbMoverAbrir"') >= 0 && h.indexOf('data-col="sin_cita"') >= 0; })());

titulo('el buscador de clientes (V21.6)');
var rous = { nombre: 'Rostislava Rousová', telefono: '+34 641 85 00 25', poblacion: 'Sant Llorenç', email: 'r@post.cz' };
comprueba('sin tildes', clienteCasa(rous, 'rousova'));
comprueba('mayúsculas y población con ç', clienteCasa(rous, 'LLORENC'));
comprueba('palabras en cualquier orden', clienteCasa(rous, 'llorenc rostislava'));
comprueba('teléfono sin espacios', clienteCasa(rous, '6418500'));
comprueba('teléfono con espacios tal cual', clienteCasa(rous, '641 85'));
comprueba('lo que no está, no', !clienteCasa(rous, 'manacor'));

titulo('hacer la visita desde la ficha, sin cita (V21.10)');
S.users = [{ id: 'u5', nombre: 'Ramon', rol: 'presupuestos', activo: true }]; V.user = { id: 'u5' };
V.agenda.clientes = [{ id: 'cv', nombre: 'Marga Salom', telefono: '600 1', direccion: 'Major 3', poblacion: 'Manacor', citas: [], visitas: [] }];
try { localStorage.removeItem('visita_borrador'); } catch (e) { /* sin localStorage */ }
agEmpezarVisitaCliente('cv');
comprueba('se abre la visita nueva en el paso 2 (el cliente ya viene puesto)', V.view === 'visitaNueva' && V.visitaPaso === 2);
comprueba('con el cliente y su dirección', V.visitaDraft && V.visitaDraft._cliente && V.visitaDraft._cliente.id === 'cv' && V.visitaDraft.direccion === 'Major 3' && V.visitaDraft.poblacion === 'Manacor');
comprueba('y sin cita colgando', !V.visitaDraft.cita_id);
V.visitaDraft = null; try { localStorage.removeItem('visita_borrador'); } catch (e) { /* nada */ }
V.view = 'clientes';

titulo('el camino del cliente (V20.9; desde la V32.5, con la factura al final para quien ve facturas)');
var camino = function (c) { return caminoCliente(c).map(function (x) { return x.k + ':' + x.estado; }).join(' '); };
var sinTocar = { id: 'k1', nombre: 'Nuevo', citas: [], visitas: [] };
igual('recién llegado: toca el contacto', camino(sinTocar), 'contacto:ahora cita:pendiente visita:pendiente presupuesto:pendiente enviado:pendiente respuesta:pendiente obra:pendiente factura:pendiente');
igual('contactado: toca la cita', caminoCliente({ id: 'k2', nombre: 'B', contacto_estado: 'contactado', citas: [], visitas: [] })[1].estado, 'ahora');
var conPresu = { id: 'k3', nombre: 'C', citas: [], visitas: [], presupuestos: [{ id: 'q', created_at: '2026-10-01', respuesta_cliente: 'pendiente' }] };
igual('con presupuesto sin visita: contacto, cita y visita quedan cubiertos (saltados), toca enviarlo',
  camino(conPresu), 'contacto:saltado cita:saltado visita:saltado presupuesto:hecho enviado:ahora respuesta:pendiente obra:pendiente factura:pendiente');
var enviado = { id: 'k4', nombre: 'D', citas: [{ id: 'x' }], visitas: [{ id: 'v' }], presupuestos: [{ id: 'q', created_at: '2026-10-01', enviado_cliente_at: '2026-10-02', respuesta_cliente: 'pendiente' }] };
comprueba('enviado: espera respuesta', caminoCliente(enviado)[4].estado === 'hecho' && caminoCliente(enviado)[5].estado === 'ahora');
var aceptado = { id: 'k5', nombre: 'E', citas: [], visitas: [], presupuestos: [{ id: 'q', created_at: '2026-10-01', enviado_cliente_at: '2026-10-02', respuesta_cliente: 'aceptado', obra_id: 'o1' }] };
comprueba('aceptado con obra: todo hecho hasta la obra, y toca facturar', caminoCliente(aceptado).slice(0, 7).every(function (x) { return x.estado === 'hecho' || x.estado === 'saltado'; }) && caminoCliente(aceptado)[7].estado === 'ahora');
var rechazado = { id: 'k6', nombre: 'F', citas: [], visitas: [], presupuestos: [{ id: 'q', created_at: '2026-10-01', enviado_cliente_at: '2026-10-02', respuesta_cliente: 'rechazado' }] };
comprueba('rechazado: se para en la respuesta y la obra no queda pendiente', caminoCliente(rechazado)[5].estado === 'parado' && caminoCliente(rechazado)[6].estado === 'pendiente' && !caminoCliente(rechazado).some(function (x) { return x.estado === 'ahora'; }));
var aplazado = { id: 'k7', nombre: 'G', contacto_estado: 'contactado', aplazado_hasta: '2099-01-15', citas: [], visitas: [] };
comprueba('aplazado: el paso que tocaba se marca parado y dice Aplazado', caminoCliente(aplazado)[1].estado === 'parado' && caminoCliente(aplazado)[1].titulo === 'Aplazado');
comprueba('sin cita resuelto cuenta la cita como hecha', caminoCliente({ id: 'k8', nombre: 'H', sin_cita_motivo: 'ya tiene obra', citas: [], visitas: [] })[1].estado === 'hecho');
var html = caminoHTML(conPresu);
comprueba('se pinta con sus ocho pasos', (html.match(/class="p /g) || []).length === 8 && html.indexOf('Presup.') >= 0 && html.indexOf('Facturar') >= 0);
V.bitacora['k2'] = [{ tipo: 'llamada', texto: 'Pide que le llamemos mañana', at: '2026-10-07T10:00:00Z', por: null }];
var res = seguimientoResumenHTML({ id: 'k2', nombre: 'B', proxima_accion: 'Llamar', proxima_accion_at: '2026-10-08', citas: [], visitas: [] });
comprueba('el resumen lleva la próxima acción y lo último que se habló', res.indexOf('→ Llamar') >= 0 && res.indexOf('Pide que le llamemos') >= 0);
igual('sin nada que contar, nada', seguimientoResumenHTML({ id: 'k9', citas: [], visitas: [] }), '');
V.bitacora['k10'] = [{ tipo: 'nota', texto: 'Sysefen: Lead Meta Ads – Formulario FV_BATERIA: ¿Eres propietario? Sí…', at: '2026-10-07T12:00:00Z' }, { tipo: 'llamada', texto: 'Llamar el jueves', at: '2026-10-07T10:00:00Z' }];
igual('el formulario de la web no cuenta como última nota', ultimaNota({ id: 'k10', motivo_web: 'Sysefen: Lead Meta Ads – Formulario FV_BATERIA: ¿Eres propietario? Sí…' }).texto, 'Llamar el jueves');


titulo('lo que apunta un agente (apuntar-seguimiento, sql/etapa115)');
V.bitacora.k11 = [{ tipo: 'sistema', texto: 'Obra creada', at: '2026-11-19T10:00:00Z' }, { tipo: 'agente', texto: 'Se le recordó el presupuesto', at: '2026-11-18T10:00:00Z' }];
igual('cuenta como lo último hablado, por delante de lo que apunta la app sola', ultimaNota({ id: 'k11' }).texto, 'Se le recordó el presupuesto');
igual('en la ficha se llama Agente', BIT_TIPOS.agente, 'Agente');

// Alta de cliente: el botón de guardar se llama así (Enzo, 1-12-2026: «necesito un botón
// de guardar cliente… luego que lo contacte le daré o no cita»).
titulo('alta de cliente: guardar sin cita');
V.clienteDraft = { id: null, nombre: 'Marga Salom', tipo: 'particular', telefono: '', email: '', nif: '', direccion: '', poblacion: '', origen: null, nota: '' };
var altaH = vClienteNuevo();
comprueba('hay un botón «Guardar cliente» que guarda sin pasar por la cita', />Guardar cliente<\/button>/.test(altaH) && /data-a="ag_guardarCliente" >Guardar cliente</.test(altaH));
comprueba('el otro guarda y pasa a la cita', /data-a="ag_guardarCliente" data-cita="1" >Guardar y dar cita</.test(altaH));
comprueba('ya no se llaman «Sin cita» ni «Siguiente: la cita»', altaH.indexOf('>Sin cita<') < 0 && altaH.indexOf('Siguiente: la cita') < 0 && altaH.indexOf('Paso 1 de 2') < 0);
comprueba('la pantalla dice dónde queda y que la cita va después', altaH.indexOf('lo deja en «Nuevos · sin cita»') > -1 && altaH.indexOf('la cita se le da ahora o más adelante') > -1);
V.clienteDraft = { id: 'k1', nombre: 'Marga Salom', tipo: 'particular', telefono: '', email: '', nif: '', direccion: '', poblacion: '', origen: null, nota: '' };
var editH = vClienteNuevo();
comprueba('al editar uno que ya existe sigue habiendo un solo «Guardar»', />Guardar<\/button>/.test(editH) && editH.indexOf('Guardar y dar cita') < 0 && editH.indexOf('Nuevos · sin cita') < 0);
V.clienteDraft = null;

resultado();
