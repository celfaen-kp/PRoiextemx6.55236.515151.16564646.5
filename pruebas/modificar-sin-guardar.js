/* No salir de «Modificar» con cambios sin guardar (Enzo, 18-12-2026): «si modifico un
 * presupuesto y no guardé los cambios, que no me deje ir a otra sección en la misma
 * pestaña… a veces voy al cliente y el presupuesto queda en modificación y no se guarda
 * ni nada». Nombres inventados. */
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }];
V.user = { id: 'u0' }; V.agenda.cargado = true;
var ahora = new Date().toISOString();
var PRESU = function (mas) { return Object.assign({ id: 'p1', categoria: 'aire_acondicionado', titulo: 'Ana · Aire', created_at: ahora, cliente_id: 'c1',
  total_venta: 1000, total_coste: 600, total_bruto: 1000, total_dto_linea: 0, dto_global_pct: 0, motor_version: '1.0', incidencias: [], cliente: { id: 'c1', nombre: 'Ana Ferrer' },
  lineas: [{ id: 'l1', orden: 1, descripcion: 'Split', cantidad: 1, unidad: 'ud', precio_tarifa: 1000, precio_venta: 1000, precio_coste: 600, dto_linea_pct: 0, iva: 21 }] }, mas || {}); };
var guardadas = [], recalculos = 0, falla = false;
visitasDB = {
  verPresupuesto: function (id) { return Promise.resolve(PRESU({ id: id })); },
  guardarLineaPresupuesto: function (id, c) { if (falla) return Promise.reject(new Error('sin red')); guardadas.push(id + ':' + JSON.stringify(c)); return Promise.resolve({}); },
  borrarLineaPresupuesto: function () { return Promise.resolve(true); },
  recalcularPresupuesto: function () { recalculos++; return Promise.resolve({}); },
  listarPresupuestos: function () { return Promise.resolve([]); },
  facturasDePresupuesto: function () { return Promise.resolve([]); },
  visitasDeCliente: function () { return Promise.resolve([]); },
};
A.cargarAgenda = function () { return Promise.resolve(); };
A.cargarDocsCliente = function () { return Promise.resolve(); };
var abrir = function () { V.sheet = null; V.presuEdit = null; V.volverPila = []; V.volverA = null; V.presuVer = { id: 'p1', cargando: false, error: null, datos: PRESU(), idioma: 'es' }; V.view = 'presupuestoVer'; };
var estado = function () { return V.view + '|' + (V.presuEdit ? 'editando' : 'sin editar') + '|' + (V.sheet ? V.sheet.tipo : '-'); };

titulo('sin estar modificando, nada cambia');
abrir();
comprueba('la barra de abajo no se para', presuEditGuardia('ir', { v: 'clientes' }) === false && !V.sheet);

titulo('modificando, pero sin haber cambiado nada');
abrir(); A.presuEditar();
comprueba('se deja salir sin preguntar', presuEditGuardia('ir', { v: 'clientes' }) === false && !V.sheet);
comprueba('y «Modificar» se cierra: no se queda abierto a la vuelta', V.presuEdit === null);
abrir(); A.presuEditar();
comprueba('lo que no saca de la pantalla no toca nada', presuEditGuardia('presuQuitarLinea', { id: 'l1' }) === false && !!V.presuEdit);

titulo('con cambios sin guardar');
abrir(); A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '2' };
comprueba('hay algo pendiente', presuEditSinGuardar());
comprueba('la barra de abajo se para', presuEditGuardia('ir', { v: 'clientes' }) === true);
igual('sigue en el presupuesto, modificando, y pregunta', estado(), 'presupuestoVer|editando|presuEditSalir');
var hs = sheet();
comprueba('la hoja ofrece guardar, salir sin guardar o seguir', hs.indexOf('Tienes cambios sin guardar') > -1 && hs.indexOf('data-a="presuEditSalirGuardar"') > -1 && hs.indexOf('data-a="presuEditSalirDescartar"') > -1 && hs.indexOf('data-a="cerrarSheet"') > -1);
A.cerrarSheet();
igual('«Seguir modificando» deja todo como estaba', estado() + '|' + V.presuEdit.cambios.l1.cantidad, 'presupuestoVer|editando|-|2');
['volverA', 'presuCambiarDatos', 'presuNuevo', 'presuIrCliente'].forEach(function (a) { V.sheet = null; comprueba('también se para «' + a + '»', presuEditGuardia(a, {}) === true && V.sheet.pendiente.a === a); });
V.sheet = null;
comprueba('y abrir otro presupuesto', presuEditGuardia('presuAbrir', { id: 'p2' }) === true);
V.sheet = null;
comprueba('quitar una línea, guardar o cancelar no se paran', ['presuQuitarLinea', 'presuGuardarCambios', 'presuEditarCancelar', 'presuLineaNueva', 'abrirAparte'].every(function (a) { return presuEditGuardia(a, {}) === false; }) && !V.sheet);
V.presuEdit.cambios = {}; V.presuEdit.dto = 5;
comprueba('un descuento cambiado también cuenta', presuEditSinGuardar());
V.presuEdit.dto = 0; V.presuEdit.nuevas = [{ descripcion: 'Rejilla', cantidad: '2', precio_tarifa: '85' }];
comprueba('y una línea añadida', presuEditSinGuardar());

titulo('salir sin guardar');
abrir(); A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '2' };
presuEditGuardia('ir', { v: 'clientes' });
A.presuEditSalirDescartar();
igual('va a donde se iba, sin «Modificar» abierto', estado(), 'clientes|sin editar|-');
igual('y no se ha guardado nada', guardadas.length + '|' + recalculos, '0|0');

titulo('del presupuesto a su cliente, sin guardar');
abrir(); A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '3' };
V.agenda.clientes = [{ id: 'c1', nombre: 'Ana Ferrer', citas: [], visitas: [], presupuestos: [] }];
presuEditGuardia('volverA', {});
igual('pregunta antes de volver', estado(), 'presupuestoVer|editando|presuEditSalir');

titulo('un «Modificar» ajeno no se arrastra a otro presupuesto');
abrir(); A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '2' };

abrirPresuSinOrigen('p2').then(function () {
  igual('al abrir otro, no está en modificación', V.presuVer.id + '|' + (V.presuEdit ? 'editando' : 'sin editar'), 'p2|sin editar');

  titulo('guardar y salir');
  abrir(); V.view = 'clienteVer'; V.clienteVerId = 'c1'; recordarOrigen(); V.view = 'presupuestoVer';
  A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '2' };
  presuEditGuardia('ir', { v: 'clientes' });
  return A.presuEditSalirGuardar();
}).then(function () {
  igual('se guarda la línea cambiada', guardadas.join(' '), 'l1:{"cantidad":2}');
  igual('el servidor vuelve a sumar', recalculos, 1);
  igual('y después va a donde se iba', estado(), 'clientes|sin editar|-');

  titulo('tras guardar, «volver» sigue llevando a donde se vino');
  abrir(); V.view = 'clienteVer'; V.clienteVerId = 'c1'; recordarOrigen(); V.view = 'presupuestoVer';
  A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '4' };
  return A.presuGuardarCambios();
}).then(function () {
  igual('un solo «volver» pendiente, al cliente', V.volverPila.length + '|' + (V.volverA && V.volverA.view), '1|clienteVer');

  titulo('si no se puede guardar, no se sale');
  abrir(); A.presuEditar(); V.presuEdit.cambios.l1 = { cantidad: '5' };
  falla = true;
  presuEditGuardia('ir', { v: 'clientes' });
  return A.presuEditSalirGuardar();
}).then(function () {
  igual('se queda en el presupuesto, con los cambios', estado() + '|' + V.presuEdit.cambios.l1.cantidad, 'presupuestoVer|editando|-|5');
  falla = false;
  V.user = null; V.view = 'login'; V.presuVer = null; V.presuEdit = null; V.sheet = null; V.volverPila = []; V.volverA = null;
  resultado();
}).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
