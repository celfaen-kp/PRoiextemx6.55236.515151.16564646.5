/* Del presupuesto a su cliente, y el nombre del presupuesto en el historial (Enzo, 17-12-2026):
 * «quiero que en un presupuesto tenga algún botón que me lleve al cliente del mismo» y «en el
 * cliente, donde se va al historial, los presupuestos dicen aerotermia o paneles, pero yo
 * quiero leer el nombre del presupuesto». Nombres inventados. */
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }];
V.user = { id: 'u0' };
V.agenda.cargado = true;
var cargas = 0;
A.cargarAgenda = function () { cargas++; return Promise.resolve(); };
A.cargarDocsCliente = function () { return Promise.resolve(); };
visitasDB = { visitasDeCliente: function () { return Promise.resolve([]); }, verPresupuesto: function (id) { return Promise.resolve(PRESU({ id: id })); } };
var ahora = new Date().toISOString();
var PRESU = function (mas) { return Object.assign({ id: 'p1', categoria: 'aerotermia', titulo: 'Aerotermia chalet de Ana', created_at: ahora, cliente_id: 'c1',
  total_venta: 1000, total_coste: 600, total_bruto: 1000, total_dto_linea: 0, dto_global_pct: 0, motor_version: '1.0', incidencias: [], cliente: { id: 'c1', nombre: 'Ana Ferrer' },
  lineas: [{ id: 'l1', orden: 1, descripcion: 'Bomba de calor', cantidad: 1, unidad: 'ud', precio_tarifa: 1000, precio_venta: 1000, precio_coste: 600, dto_linea_pct: 0, iva: 21 }] }, mas || {}); };
V.agenda.clientes = [{ id: 'c1', nombre: 'Ana Ferrer', tipo: 'particular', citas: [], visitas: [], created_at: ahora, presupuestos: [
  { id: 'p1', categoria: 'aerotermia', titulo: 'Aerotermia chalet de Ana', tl_numero: '901', total_venta: 1000, created_at: ahora },
  { id: 'p2', categoria: 'solar', titulo: null, total_venta: 2000, created_at: ahora },
] }];
V.agenda.citas = [];

titulo('el historial del cliente dice el nombre del presupuesto');
V.view = 'clienteVer'; V.clienteVerId = 'c1'; V.volverPila = []; V.volverA = null;
var hc = vClienteVer();
comprueba('sale el nombre', hc.indexOf('Aerotermia chalet de Ana') > -1);
comprueba('con su número', hc.indexOf('Nº 901') > -1);
comprueba('y la categoría queda debajo, en pequeño', hc.indexOf('Aerotermia · ') > -1);
comprueba('el que no tiene nombre sigue con la categoría', hc.indexOf('Paneles solares') > -1);
comprueba('sin venir de un presupuesto, se vuelve a Clientes', hc.indexOf('‹ Clientes') > -1 && hc.indexOf('‹ Presupuesto') === -1);

titulo('del presupuesto a su cliente');
V.view = 'presupuestos'; V.volverPila = []; V.volverA = null;
V.presuVer = { id: 'p1', cargando: false, error: null, datos: PRESU(), idioma: 'es' }; V.presuEdit = null; V.view = 'presupuestoVer';
var hp = vPresupuestoVer();
comprueba('arriba sale el cliente, y lleva a su ficha', hp.indexOf('class="presu-cli" data-a="presuIrCliente"') > -1 && hp.indexOf('<b>Ana Ferrer</b>') > -1);
V.presuVer.datos = PRESU({ cliente: null, cliente_id: null });
comprueba('sin cliente no hay botón', vPresupuestoVer().indexOf('presuIrCliente') === -1);
V.presuVer.datos = PRESU();
A.presuIrCliente();
igual('abre la ficha del cliente', V.view + '|' + V.clienteVerId, 'clienteVer|c1');
comprueba('y refresca la agenda', cargas === 1);
hc = vClienteVer();
comprueba('desde ahí se vuelve al presupuesto', hc.indexOf('data-a="volverA"') > -1 && hc.indexOf('‹ Presupuesto') > -1);
A.volverA();
igual('y vuelve al mismo', V.view + '|' + V.presuVer.id, 'presupuestoVer|p1');

titulo('si se vino de la ficha de ese cliente, se vuelve a ella sin apilar');
V.view = 'clienteVer'; V.clienteVerId = 'c1'; V.volverPila = []; V.volverA = null;
recordarOrigen();
V.presuVer = { id: 'p1', cargando: false, error: null, datos: PRESU(), idioma: 'es' }; V.view = 'presupuestoVer';
A.presuIrCliente();
igual('está en el cliente', V.view + '|' + V.clienteVerId, 'clienteVer|c1');
igual('sin nada pendiente de volver', V.volverPila.length, 0);
comprueba('y la ficha vuelve a Clientes', vClienteVer().indexOf('‹ Clientes') > -1);

titulo('al cambiar el nombre, el historial lo enseña');
agPresuActualizar('p2', { titulo: 'Paneles del garaje' });
comprueba('sale el nombre nuevo', vClienteVer().indexOf('Paneles del garaje') > -1);

V.user = null; V.view = 'login'; V.presuVer = null; V.volverPila = []; V.volverA = null;
resultado();
