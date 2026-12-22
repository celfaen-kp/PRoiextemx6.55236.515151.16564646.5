/* Tareas de la oficina (V37.6, sql/etapa152). Enzo, 18-12-2026: «un apartado de tareas… anotar lo que
 * se pone en el contacto como aplazado, o cualquier cosa que comentemos en reuniones… como un calendario…
 * designarlo como visita, presupuesto, cosas pendientes, materiales, obras» y «al tocarla, que lleve a la
 * ficha del cliente o al presupuesto mismo». Nombres inventados. */
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }, { id: 'u1', nombre: 'Marta', rol: 'admin', activo: true, empId: 'e1' },
  { id: 'u2', nombre: 'Toni', rol: 'jefe', activo: true, empId: 'e2' }, { id: 'u3', nombre: 'Pau', rol: 'operario', activo: true, empId: 'e3' }];
// Al arrancar, la app comprueba la sesión y, como aquí no hay, la cierra un instante después: se repone en cada paso.
var yoSoy = function () { V.user = { id: 'u0' }; empIdPorNombre = { Fabrizio: 'e0', Marta: 'e1', Toni: 'e2', Pau: 'e3' }; };
yoSoy();
var hoyT = hoyISO(), dia = function (n) { return agSumaDias(hoyT, n); };
V.agenda.cargado = true;
V.agenda.clientes = [
  { id: 'c1', nombre: 'Ana Ferrer', poblacion: 'Sóller', citas: [], visitas: [], presupuestos: [] },
  { id: 'c2', nombre: 'Biel Mas', citas: [], visitas: [], presupuestos: [], aplazado_hasta: dia(20), aplazado_motivo: 'Subvención de enero' },
  { id: 'c3', nombre: 'Carla Pons', citas: [], visitas: [], presupuestos: [], proxima_accion: 'Llamar por la batería', proxima_accion_at: dia(-1), proxima_accion_por: 'e1' },
  { id: 'c4', nombre: 'Dani Roig', citas: [], visitas: [], presupuestos: [], aplazado_hasta: dia(-3) },
];
V.presuLista.cargado = true;
V.presuLista.filas = [{ id: 'p1', cliente_id: 'c1', tl_numero: '2026/641', titulo: 'Aerotermia · Sóller', categoria: 'aerotermia', created_at: hoyT + 'T09:00:00Z' },
  { id: 'p2', cliente_id: 'c3', titulo: 'Paneles', categoria: 'solar', created_at: hoyT + 'T09:00:00Z' }];
S.obras = [{ id: 'o1', titulo: 'Nave Vidal', estado: 'en_curso' }, { id: 'o2', titulo: 'Vieja', estado: 'cerrada' }];
var T = function (id, mas) { return Object.assign({ id: id, titulo: 'Tarea ' + id, tipo: 'pendiente', fecha: null, para: null, notas: null, cliente_id: null, presupuesto_id: null, obra_id: null, hecha_at: null, created_at: hoyT + 'T0' + id.slice(1) + ':00:00Z' }, mas || {}); };
var lasDeBase = function () { return [T('t1', { titulo: 'Pedir cable de 6 mm', tipo: 'material', fecha: dia(-2), obra_id: 'o1' }), T('t2', { titulo: 'Mandar presupuesto corregido', tipo: 'presupuesto', fecha: hoyT, para: 'e0', cliente_id: 'c1', presupuesto_id: 'p1' }),
  T('t3', { titulo: 'Visita de repaso', tipo: 'visita', fecha: dia(3), para: 'e1', cliente_id: 'c1' }), T('t4', { titulo: 'Revisar tarifas', fecha: dia(40) }), T('t5', { titulo: 'Hablar del almacén' }),
  T('t6', { titulo: 'Ya hecha', fecha: dia(-5), hecha_at: hoyT + 'T08:00:00Z', hecha_por: 'e0' })]; };
var guardadas = [], borradas = [], falla = false, n = 0;
visitasDB = {
  listarTareas: function () { return Promise.resolve(lasDeBase()); },
  guardarTarea: function (f) { if (falla) return Promise.reject(new Error('sin red')); guardadas.push(JSON.parse(JSON.stringify(f))); var ya = f.id && V.tareas.filas.find(function (x) { return x.id === f.id; });
    return Promise.resolve(Object.assign({}, ya || { id: 'n' + (++n), created_at: hoyT + 'T23:00:0' + n + 'Z', hecha_at: null, notas: null, cliente_id: null, presupuesto_id: null, obra_id: null, fecha: null, para: null }, f)); },
  borrarTarea: function (id) { borradas.push(id); return Promise.resolve([{ id: id }]); },
  verPresupuesto: function (id) { return Promise.resolve({ id: id, categoria: 'aerotermia', titulo: 'x', lineas: [], incidencias: [], cliente_id: 'c1', cliente: { id: 'c1', nombre: 'Ana Ferrer' }, created_at: hoyT }); },
  facturasDePresupuesto: function () { return Promise.resolve([]); }, visitasDeCliente: function () { return Promise.resolve([]); }, listarPresupuestos: function () { return Promise.resolve(V.presuLista.filas); },
};
A.cargarAgenda = function () { return Promise.resolve(); }; A.verObra = function (id) { V.obraId = id; V.view = 'obra'; };   // la de verdad refresca los datos de obra
 A.cargarDocsCliente = function () { return Promise.resolve(); };
var empezar = function () { yoSoy(); V.sheet = null; V.presuEdit = null; V.volverPila = []; V.volverA = null; V.view = 'tareas'; Object.assign(V.tareas, { filas: lasDeBase(), cargado: true, error: null, quien: 'todas', tipo: '', vista: 'lista', mes: null, dia: null, verHechas: false, rapida: '' }); };

titulo('quién las ve');
// V38.7: Tareas deja de ser pestaña; se llevan desde la Agenda, que queda encendida en la pantalla de todas las tareas.
comprueba('Presupuestos y Administración', verTareas() && nav('tareas').indexOf('data-v="tareas"') < 0 && nav('tareas').indexOf('class="on" data-a="ir" data-v="agenda"') > -1);
V.user = { id: 'u1' }; comprueba('Administración también, desde su Agenda', verTareas() && nav('tareas').indexOf('data-v="tareas"') < 0 && nav('tareas').indexOf('class="on" data-a="ir" data-v="agenda"') > -1 && nav('hoy').indexOf('>Agenda<') > -1);
V.user = { id: 'u2' }; comprueba('un jefe de obra, no', !verTareas() && nav('hoy').indexOf('data-v="tareas"') < 0);
V.user = { id: 'u3' }; comprueba('un operario, tampoco', !verTareas() && nav('hoy').indexOf('data-v="tareas"') < 0);
// La V37.6 salió con la pestaña en la barra pero sin la barra en la pantalla: de Tareas no se podía ir a ningún sitio.
var sinBarra = [];
['u0', 'u1', 'u2', 'u3'].forEach(function (u) {
  V.user = { id: u };
  (nav('x').match(/data-v="[a-z]+"/gi) || []).forEach(function (m) { var v = m.slice(8, -1); if (VISTAS_CON_NAV.indexOf(v) < 0) sinBarra.push(u + ':' + v); });
});
igual('toda pestaña de la barra lleva la barra en su pantalla, para poder salir de ella', sinBarra.join(), '');
comprueba('y Tareas, en concreto', VISTAS_CON_NAV.indexOf('tareas') > -1);
V.user = { id: 'u0' };
igual('se le pueden poner a la gente de la oficina', tareasGente().map(function (u) { return u.nombre; }).join(','), 'Fabrizio,Marta');

titulo('lo que sale de las fichas de los clientes');
empezar();
var df = tareasDeClientes();
igual('el aplazado que aún espera y la próxima acción', df.map(function (x) { return x.de + ':' + x.cliente_id + ':' + x.fecha; }).join(' '), 'aplazado:c2:' + dia(20) + ' accion:c3:' + dia(-1));
comprueba('un aplazamiento ya pasado no sale: el cliente ha vuelto a los pendientes', !df.some(function (x) { return x.cliente_id === 'c4'; }));
igual('la próxima acción, con su responsable', df[1].titulo + '|' + df[1].para, 'Llamar por la batería|e1');

titulo('la lista, por cuándo toca');
var g = tareasGrupos(tareasFiltradas());
igual('atrasadas (la acción vencida primero no: por fecha)', g.atrasadas.map(function (x) { return x.id; }).join(','), 't1,acc:c3');
igual('hoy', g.hoy.map(function (x) { return x.id; }).join(','), 't2');
igual('esta semana', g.semana.map(function (x) { return x.id; }).join(','), 't3');
igual('más adelante', g.despues.map(function (x) { return x.id; }).join(','), 'apl:c2,t4');
igual('sin fecha', g.sinfecha.map(function (x) { return x.id; }).join(','), 't5');
igual('hechas', g.hechas.map(function (x) { return x.id; }).join(','), 't6');
var h = vTareas();
comprueba('la pantalla: anotar, vista y filtros', h.indexOf('data-f="tareaRapida"') > -1 && h.indexOf('data-a="tareasVista" data-v="calendario"') > -1 && h.indexOf('De clientes') > -1 && h.indexOf('Materiales') > -1);
comprueba('con sus grupos', h.indexOf('Atrasadas · 2') > -1 && h.indexOf('Hoy · 1') > -1 && h.indexOf('Sin fecha · 1') > -1);
comprueba('las hechas, recogidas hasta que se piden', h.indexOf('Ver las 1 hechas') > -1 && h.indexOf('Ya hecha') < 0);
A.tareasVerHechas(); comprueba('y se ven al pedirlas', vTareas().indexOf('Ya hecha') > -1);

titulo('una tarea en la lista');
var c2 = tareaCardHTML(V.tareas.filas[1]);
comprueba('tocarla la abre, y el círculo la da por hecha', c2.indexOf('data-a="tareaAbrir" data-id="t2"') > -1 && c2.indexOf('data-a="tareaHecha" data-id="t2"') > -1);
comprueba('dice qué es, para cuándo y de quién', c2.indexOf('Presupuesto</span>') > -1 && c2.indexOf('>Hoy<') > -1 && c2.indexOf('Fabrizio') > -1);
comprueba('lleva a su presupuesto, con su número y su nombre', c2.indexOf('data-a="tareaIr" data-k="presupuesto" data-id="p1"') > -1 && c2.indexOf('Nº 2026/641 Aerotermia · Sóller') > -1);
comprueba('y a su cliente', c2.indexOf('data-a="tareaIr" data-k="cliente" data-id="c1"') > -1 && c2.indexOf('Ana Ferrer ›') > -1);
comprueba('la de materiales, a su obra', tareaCardHTML(V.tareas.filas[0]).indexOf('data-a="tareaIr" data-k="obra" data-id="o1"') > -1);
comprueba('una atrasada se ve en rojo', tareaCardHTML(V.tareas.filas[0]).indexOf('color:var(--rojo)') > -1);
var ca = tareaCardHTML(df[0]);
comprueba('la que sale de un cliente no se edita aquí: lleva a su ficha', ca.indexOf('data-a="tareaIr" data-k="cliente" data-id="c2"') > -1 && ca.indexOf('tareaAbrir') < 0 && ca.indexOf('tareaHecha') < 0 && ca.indexOf('Aplazado · Subvención de enero') > -1);

titulo('los filtros');
A.tareasQuien('mias');
igual('mías: las mías y las de todos', tareasFiltradas().filter(function (x) { return !x.hecha_at; }).map(function (x) { return x.id; }).sort().join(','), 'apl:c2,t1,t2,t4,t5');
A.tareasQuien('todas'); A.tareasTipo('material');
igual('por tipo', tareasFiltradas().map(function (x) { return x.id; }).join(','), 't1');
A.tareasTipo('cliente');
igual('solo lo de los clientes', tareasFiltradas().map(function (x) { return x.id; }).join(','), 'apl:c2,acc:c3');
A.tareasTipo('');

titulo('el calendario');
A.tareasVista('calendario');
var cal = vTareas();
comprueba('el mes, con la semana empezando en lunes', cal.indexOf('ta-mes') > -1 && cal.indexOf('<span>L</span>') > -1 && cal.indexOf('data-a="tareasDia" data-d="' + hoyT + '"') > -1);
comprueba('hoy, marcado y con lo suyo debajo', cal.indexOf('ta-dia hoy on') > -1 && cal.indexOf('Mandar presupuesto corregido') > -1);
comprueba('las atrasadas y las sin fecha no se pierden: se avisa', cal.indexOf('sin fecha: verlas en la lista') > -1);
A.tareasMes(1);
comprueba('al pasar de mes no queda ningún día elegido', V.tareas.dia === null && V.tareas.mes === fechaLocal(new Date(Number(hoyT.slice(0, 4)), Number(hoyT.slice(5, 7)), 1, 12)).slice(0, 7));
A.tareasMes(0);
igual('y se vuelve a hoy', V.tareas.mes + '|' + V.tareas.dia, hoyT.slice(0, 7) + '|' + hoyT);
A.tareasVista('lista');

titulo('la hoja de una tarea');
A.tareaAbrir('t2');
var hs = sheet();
comprueba('lo que es, para cuándo, de quién', hs.indexOf('data-f="tarea:titulo"') > -1 && hs.indexOf('data-k="ttipo" data-v="material"') > -1 && hs.indexOf('data-f="tarea:fecha"') > -1 && hs.indexOf('data-k="para" data-v="e1"') > -1);
comprueba('su cliente, con «Abrir» y «quitar»', hs.indexOf('Ana Ferrer') > -1 && hs.indexOf('data-a="tareaIr" data-k="cliente" data-id="c1"') > -1 && hs.indexOf('data-k="cliente_id" data-v=""') > -1);
comprueba('los presupuestos de ese cliente, y el suyo marcado', hs.indexOf('Nº 2026/641 · Aerotermia · Sóller') > -1 && hs.indexOf('Paneles') < 0 && hs.indexOf('Abrir el presupuesto') > -1);
comprueba('las obras abiertas', hs.indexOf('Nave Vidal') > -1 && hs.indexOf('Vieja') < 0);
comprueba('hecha y borrar', hs.indexOf('data-a="tareaHecha" data-id="t2"') > -1 && hs.indexOf('data-a="tareaBorrar"') > -1);
A.tareaSet('cliente_id', 'c3');
igual('al cambiar de cliente, el presupuesto del otro se suelta', V.sheet.cliente_id + '|' + V.sheet.presupuesto_id, 'c3|null');
A.tareaSet('cliente_id', '');
V.sheet.cli = 'ferr';
comprueba('sin cliente, se busca por el nombre', sheet().indexOf('data-f="tarea:cli"') > -1 && tareaClientesHTML(V.sheet).indexOf('Ana Ferrer') > -1 && tareaClientesHTML(V.sheet).indexOf('Biel') < 0);
A.cerrarSheet();

titulo('una nueva, desde la ficha de un presupuesto');
A.tareaNueva({ k: 'presupuesto', id: 'p1' });
igual('viene con su presupuesto, su cliente y su tipo', V.sheet.presupuesto_id + '|' + V.sheet.cliente_id + '|' + V.sheet.ttipo, 'p1|c1|presupuesto');
A.cerrarSheet();
A.tareaNueva({ k: 'cliente', id: 'c2' });
igual('desde la de un cliente, con el cliente', V.sheet.cliente_id + '|' + V.sheet.ttipo, 'c2|pendiente');
A.cerrarSheet();
V.view = 'clienteVer'; V.clienteVerId = 'c1';
var bc = tareasDeHTML('cliente', 'c1');
comprueba('en la ficha del cliente: sus tareas pendientes y «+ Tarea»', bc.indexOf('Tareas · 2') > -1 && bc.indexOf('data-a="tareaNueva" data-k="cliente" data-id="c1"') > -1 && bc.indexOf('Visita de repaso') > -1);
comprueba('sin repetir el enlace a sí mismo, pero sí al presupuesto', bc.indexOf('data-k="cliente" data-id="c1">') < 0 && bc.indexOf('data-k="presupuesto" data-id="p1"') > -1);
comprueba('en la del presupuesto, las suyas', tareasDeHTML('presupuesto', 'p1').indexOf('Mandar presupuesto corregido') > -1 && tareasDeHTML('presupuesto', 'p2').indexOf('ta-card') < 0);
V.user = { id: 'u2' }; comprueba('quien no ve las tareas no ve el bloque', tareasDeHTML('cliente', 'c1') === ''); V.user = { id: 'u0' };

titulo('de la tarea a lo enlazado, y vuelta');
empezar();
A.tareaIr('cliente', 'c1');
igual('abre la ficha del cliente', V.view + '|' + V.clienteVerId, 'clienteVer|c1');
igual('y «volver» lleva a Tareas', (V.volverA && V.volverA.view) + '|' + (V.volverA && V.volverA.label), 'tareas|Tareas');
comprueba('la ficha enseña ese volver', vClienteVer().indexOf('data-a="volverA"') > -1 && vClienteVer().indexOf('‹ Tareas') > -1);
A.volverA();
igual('de vuelta en Tareas', V.view + '|' + V.volverPila.length, 'tareas|0');
A.tareaIr('obra', 'o1');
igual('a la obra', V.view + '|' + V.obraId, 'obra|o1');

titulo('la Agenda avisa de lo de hoy y lo atrasado');
empezar(); V.view = 'agenda';
var ha = vAgenda();
// V38.7 (Enzo, 22-12-2026): «los pendientes sean las tareas que se van anotando… que la sección de tareas y agenda esté
// unificada… y se pueda escribir».
comprueba('ya no hay sección «Pendiente»: es «Tareas», con las que quedan por hacer', ha.indexOf('class="ag-sec">Pendiente<') < 0 && ha.indexOf('<div class="ag-sec">Tareas · 7</div>') > -1);
comprueba('con la caja para anotar y «+ Tarea»', ha.indexOf('id="tarea-rapida" data-f="tareaRapida"') > -1 && ha.indexOf('data-a="tareaRapida"') > -1 && ha.indexOf('data-a="tareaNueva"') > -1);
comprueba('lo anotado, las atrasadas, las de hoy y las de la semana, cada una en su grupo', ['Anotado · 1', 'Atrasadas · 2', 'Hoy · 1', 'Esta semana · 1'].every(function (t) { return ha.indexOf(t) > -1; }));
// V38.8 (Enzo, 22-12-2026): «las tareas que anoto yo se van al último… déjame lo que se anota de los clientes y lo que yo apunto, arriba».
comprueba('lo anotado va lo primero de la lista, antes que las atrasadas', ha.indexOf('Anotado · 1') < ha.indexOf('Atrasadas · 2') && ha.indexOf('Hablar del almacén') < ha.indexOf('Pedir cable de 6 mm'));
comprueba('las de las fichas de los clientes también son tareas', ha.indexOf('Llamar por la batería') > -1 && ha.indexOf('data-a="tareaIr" data-k="cliente" data-id="c3"') > -1);
comprueba('lo de más adelante, plegado', ha.indexOf('Ver las 2 de más adelante') > -1 && ha.indexOf('Revisar tarifas') < 0);
A.ag('ag_verDespues', {});
comprueba('y se despliega al pedirlo', vAgenda().indexOf('Revisar tarifas') > -1 && vAgenda().indexOf('Ocultar lo de más adelante') > -1);
A.ag('ag_verDespues', {});
comprueba('las hechas, también plegadas', ha.indexOf('Ver las 1 hechas') > -1 && ha.indexOf('Ya hecha') < 0);
comprueba('los avisos de la app ya no ocupan la lista: una línea plegada al final', ha.indexOf('Por resolver') < 0 && ha.indexOf('Ver 3 avisos de la app') > ha.indexOf('Esta semana · 1'));
var nCerr = ha.split('data-a="ag_abrirCliente"').length;
A.ag('ag_verAvisos', {});
comprueba('y se despliegan al pedirlo', vAgenda().indexOf('Ocultar los avisos de la app') > -1 && vAgenda().length > ha.length + 200);
A.ag('ag_verAvisos', {});
comprueba('la cabecera cuenta lo que se ve: las atrasadas y las de hoy', ha.indexOf('0 citas hoy · 3 pendientes') > -1);
comprueba('y se llega a la pantalla de todas las tareas', ha.indexOf('data-a="ir" data-v="tareas"') > -1);
comprueba('que vuelve a la Agenda', vTareas().indexOf('data-a="ir" data-v="agenda">‹ Agenda') > -1);
comprueba('en el mes, los días con tareas llevan su punto: ámbar hoy, rojo el atrasado', new RegExp('data-dia="' + hoyT + '"><b>\\d+</b><em><u class="t"></u></em>').test(ha) && (dia(-2).slice(0, 7) !== hoyT.slice(0, 7) && ha.indexOf('data-dia="' + dia(-2) + '"') < 0 || new RegExp('data-dia="' + dia(-2) + '"><b>\\d+</b><em><u class="t r"></u></em>').test(ha)));
V.agenda.filtro = 'mias'; ha = vAgenda();
comprueba('con «Lo mío»: las mías y las de nadie, no las de otro', ha.indexOf('Mandar presupuesto corregido') > -1 && ha.indexOf('Pedir cable de 6 mm') > -1 && ha.indexOf('Visita de repaso') < 0 && ha.indexOf('Llamar por la batería') < 0);
V.agenda.filtro = 'todas';
A.ag('ag_dia', { dia: dia(3) }); ha = vAgenda();
comprueba('con un día elegido: solo las tareas de ese día', ha.indexOf('Tareas de ese día') > -1 && ha.indexOf('Visita de repaso') > -1 && ha.indexOf('Pedir cable de 6 mm') < 0 && ha.indexOf('data-a="tareaNueva" data-d="' + dia(3) + '"') > -1);
V.tareas.rapida = 'Llevar el contador';
var enAgenda = A.tareaRapida().then(function () {
  yoSoy();
  igual('lo que se anota con un día elegido va a ese día', JSON.stringify(guardadas.pop()), '{"titulo":"Llevar el contador","tipo":"pendiente","fecha":"' + dia(3) + '","para":null}');
  A.tareaNueva({ d: dia(3) });
  igual('y «+ Tarea» abre la hoja con ese día', V.sheet.tipo + '|' + V.sheet.fecha + '|' + V.sheet.ttipo, 'tarea|' + dia(3) + '|pendiente');
  V.sheet = null; V.agenda.dia = null; V.agenda.filtro = 'mias'; V.view = 'agenda'; V.tareas.tipo = 'obra'; V.tareas.rapida = 'Revisar el correo';
  return A.tareaRapida();
}).then(function () {
  yoSoy();
  igual('con «Lo mío», lo anotado es mío; los filtros de la otra pantalla no cuentan aquí', JSON.stringify(guardadas.pop()), '{"titulo":"Revisar el correo","tipo":"pendiente","fecha":null,"para":"e0"}');
  V.agenda.filtro = 'todas'; V.tareas.tipo = '';
  V.user = { id: 'u2' }; V.view = 'hoy';
});

enAgenda.then(function () {
empezar();
V.tareas.rapida = '  Pedir oferta de inversores  ';
return A.tareaRapida(); }).then(function () {
  yoSoy();
  titulo('apuntar rápido');
  igual('se guarda como pendiente, sin fecha y de todos', JSON.stringify(guardadas[0]), '{"titulo":"Pedir oferta de inversores","tipo":"pendiente","fecha":null,"para":null}');
  igual('queda la primera de las sin fecha y la casilla limpia', tareasGrupos(tareasFiltradas()).sinfecha[0].titulo + '|' + V.tareas.rapida, 'Pedir oferta de inversores|');
  V.tareas.rapida = '   '; return A.tareaRapida();
}).then(function () {
  yoSoy();
  igual('en blanco no apunta nada', guardadas.length, 1);
  A.tareasVista('calendario'); A.tareasDia(dia(2)); A.tareasTipo('obra'); A.tareasQuien('mias');
  V.tareas.rapida = 'Replanteo'; return A.tareaRapida();
}).then(function () {
  yoSoy();
  igual('en el calendario, para el día elegido; con el filtro, de ese tipo y mía', JSON.stringify(guardadas[1]), '{"titulo":"Replanteo","tipo":"obra","fecha":"' + dia(2) + '","para":"e0"}');
  empezar();

  titulo('guardar la hoja');
  A.tareaNueva({});
  return A.tareaGuardar();
}).then(function () {
  yoSoy();
  comprueba('sin texto no se guarda', V.sheet && V.sheet.tipo === 'tarea' && guardadas.length === 2);
  V.sheet.titulo = 'Llamar al gestor'; A.tareaSet('ttipo', 'visita'); A.tareaSet('fecha', dia(1)); A.tareaSet('para', 'e1'); A.tareaSet('cliente_id', 'c1'); A.tareaSet('presupuesto_id', 'p1'); V.sheet.obra_id = 'o1'; V.sheet.notas = ' de la reunión ';
  return A.tareaGuardar();
}).then(function () {
  yoSoy();
  igual('va con todo lo puesto', JSON.stringify(guardadas[2]), JSON.stringify({ titulo: 'Llamar al gestor', notas: 'de la reunión', tipo: 'visita', fecha: dia(1), para: 'e1', cliente_id: 'c1', presupuesto_id: 'p1', obra_id: 'o1' }));
  comprueba('y la hoja se cierra con la tarea en la lista', V.sheet === null && V.tareas.filas[0].titulo === 'Llamar al gestor');
  A.tareaAbrir('t5'); V.sheet.titulo = 'Hablar del almacén nuevo';
  return A.tareaGuardar();
}).then(function () {
  yoSoy();
  igual('cambiar una que ya existe la cambia, no la duplica', guardadas[3].id + '|' + V.tareas.filas.filter(function (x) { return x.id === 't5'; }).length + '|' + V.tareas.filas.find(function (x) { return x.id === 't5'; }).titulo, 't5|1|Hablar del almacén nuevo');

  titulo('hecha y pendiente otra vez');
  return A.tareaHecha('t1');
}).then(function () {
  yoSoy();
  var x = V.tareas.filas.find(function (q) { return q.id === 't1'; });
  comprueba('queda hecha, por mí', !!x.hecha_at && x.hecha_por === 'e0' && guardadas[4].id === 't1' && !!guardadas[4].hecha_at);
  return A.tareaHecha('t1');
}).then(function () {
  yoSoy();
  comprueba('y se puede deshacer', V.tareas.filas.find(function (q) { return q.id === 't1'; }).hecha_at === null && guardadas[5].hecha_at === null);
  falla = true; return A.tareaHecha('t1');
}).then(function () {
  yoSoy();
  comprueba('si no se puede guardar, vuelve a como estaba', V.tareas.filas.find(function (q) { return q.id === 't1'; }).hecha_at === null);
  falla = false;

  titulo('borrar');
  A.tareaAbrir('t4');
  return A.tareaBorrar();
}).then(function () {
  yoSoy();
  comprueba('la primera vez solo pregunta', borradas.length === 0 && V.sheet.borrar === true && sheet().indexOf('¿Seguro? Borrar') > -1);
  return A.tareaBorrar();
}).then(function () {
  yoSoy();
  comprueba('la segunda la borra', borradas.join() === 't4' && V.sheet === null && !V.tareas.filas.some(function (x) { return x.id === 't4'; }));

  titulo('cargar');
  V.tareas.cargado = false; V.tareas.filas = [];
  return A.cargarTareas();
}).then(function () {
  yoSoy();
  igual('las trae de la base', V.tareas.filas.length + '|' + V.tareas.cargado, '6|true');
  V.user = null; V.view = 'login'; V.sheet = null; V.volverPila = []; V.volverA = null;
  resultado();
}).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
