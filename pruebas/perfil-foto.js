/* La foto de perfil en las cabeceras (V38.4). Enzo, 21-12-2026: «La foto de perfil debe tener la opción de ir al
 * perfil; debe aparecer en cada página principal de cada pestaña (en Presupuestos, pero no entrando a un
 * presupuesto o creando uno; en Clientes, pero no dentro de un cliente), y así eliminamos abajo la pestaña de
 * Perfil, que ya tenemos muchas.» Nombres inventados. */
(function () {
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }, { id: 'u1', nombre: 'Marta', rol: 'admin', activo: true, empId: 'e1' },
  { id: 'u2', nombre: 'Toni', rol: 'jefe', activo: true, empId: 'e2' }, { id: 'u3', nombre: 'Pau', rol: 'operario', activo: true, empId: 'e3' }, { id: 'u4', nombre: 'Cola', rol: 'colaborador', activo: true, empId: 'e4' }];
// Al arrancar, la app comprueba la sesión y, como aquí no hay, la cierra un instante después: se repone en cada paso.
var yoSoy = function (u) { V.user = { id: u || 'u0' }; V.sheet = null; };
var veces = function (t, trozo) { return t.split(trozo).length - 1; };
var FOTO = 'data-a="menuUsuario"';
var C1 = '11111111-1111-4111-8111-111111111111';
V.agenda.cargado = true; V.agenda.clientes = [{ id: C1, nombre: 'Marina Coll', poblacion: 'Sóller', citas: [], visitas: [], presupuestos: [] }]; V.agenda.citas = [];
V.presuLista.cargado = true; V.presuLista.filas = [];
V.tareas.cargado = true; V.tareas.filas = [];

titulo('la foto, en la cabecera de cada pantalla principal');
yoSoy(); V.view = 'presupuestos';
var m = marcaSysefen(false);
comprueba('la marca de la cabecera lleva la foto, una sola vez, y se puede tocar', veces(m, FOTO) === 1 && m.indexOf('class="av"') > -1);
comprueba('va a la derecha del botón del asistente', m.indexOf('asisAbrir') > -1 && m.indexOf('asisAbrir') < m.indexOf(FOTO) && m.indexOf('margin-left:auto') < 0);
V.view = 'agenda';
comprueba('donde no hay botón del asistente, se va ella sola a la derecha', marcaSysefen(false).indexOf('asisAbrir') < 0 && marcaSysefen(false).indexOf('margin-left:auto') > -1);
comprueba('en las cabeceras oscuras, con su color claro', marcaSysefen(true).indexOf('rgba(255,255,255,.16)') > -1);
[['agenda', vAgenda], ['clientes', vClientes], ['presupuestos', vPresupuestos], ['tareas', vTareas]].forEach(function (x) {
  V.view = x[0];
  comprueba('está en ' + x[0] + ', una sola vez', veces(x[1](), FOTO) === 1);
});
V.user = null;
comprueba('sin nadie dentro no se pinta', marcaSysefen(false).indexOf(FOTO) < 0);

titulo('el menú de la foto lleva al perfil');
yoSoy(); V.view = 'presupuestos';
A.menuUsuario();
comprueba('al tocarla se abre el menú, con «Ir a mi perfil»', V.sheet && V.sheet.tipo === 'menuUsuario' && /data-a="irPerfil"[^>]*>Ir a mi perfil</.test(sheet()));
comprueba('y sigue lo que ya tenía: la foto, el aspecto y salir', sheet().indexOf('data-a="abrirAvatar"') > -1 && sheet().indexOf('data-a="ponerTema"') > -1 && sheet().indexOf('data-a="salir"') > -1);
A.irPerfil();
comprueba('lleva al perfil y cierra el menú', V.view === 'ajustes' && V.sheet === null);
comprueba('del perfil se sale por la barra de abajo, que sigue ahí', VISTAS_CON_NAV.indexOf('ajustes') > -1 && nav('ajustes').indexOf('data-v="agenda"') > -1);
yoSoy('u1'); V.sheet = { tipo: 'menuUsuario' };
comprueba('a Administración le dice «Ir a Ajustes»', /data-a="irPerfil"[^>]*>Ir a Ajustes</.test(sheet()));
yoSoy('u3'); V.sheet = { tipo: 'menuUsuario' };
comprueba('a un operario, «Ir a mi perfil»', /data-a="irPerfil"[^>]*>Ir a mi perfil</.test(sheet()));

titulo('la barra de abajo');
yoSoy(); V.view = 'agenda';
comprueba('Presupuestos ya no tiene la pestaña Perfil', nav('agenda').indexOf('data-v="ajustes"') < 0 && nav('agenda').indexOf('Perfil') < 0);
comprueba('y conserva las demás', ['agenda', 'clientes', 'presupuestos', 'tareas', 'estudios', 'facturas', 'obras'].every(function (k) { return nav('agenda').indexOf('data-v="' + k + '"') > -1; }));
yoSoy('u4');
comprueba('los colaboradores tampoco', nav('agenda').indexOf('data-v="ajustes"') < 0 && veces(nav('agenda'), 'data-a="ir"') === 3);
yoSoy('u3');
comprueba('los operarios conservan su Perfil abajo', nav('hoy').indexOf('data-v="ajustes"') > -1 && nav('hoy').indexOf('Perfil') > -1);
yoSoy('u2');
comprueba('los jefes de obra, sus Ajustes', nav('hoy').indexOf('data-v="ajustes"') > -1);
yoSoy('u1');
comprueba('y Administración, los suyos', nav('hoy').indexOf('data-v="ajustes"') > -1 && nav('hoy').indexOf('Ajustes') > -1);

V.user = null; V.view = 'login'; V.sheet = null;
resultado();
})();
