/* La foto de perfil y el Perfil (V38.4 y V38.5). Enzo, 21-12-2026: «La foto de perfil debe tener la opción de ir
 * al perfil […] y así eliminamos abajo la pestaña de Perfil, que ya tenemos muchas.» Y, el mismo día: «La foto de
 * perfil y perfil déjala solo en la primera pestaña que tenemos en todos los perfiles: Agenda en presupuestos y
 * la que sea de los otros.» Nombres inventados. */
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

titulo('la foto, solo en la primera pestaña de cada uno');
yoSoy(); V.view = 'agenda';
var m = marcaSysefen(false);
comprueba('Presupuestos: en la Agenda, una sola vez, y se puede tocar', primeraPestana() === 'agenda' && veces(m, FOTO) === 1 && m.indexOf('class="av"') > -1 && veces(vAgenda(), FOTO) === 1);
comprueba('se va ella sola a la derecha (ahí no hay botón del asistente: va la barra)', m.indexOf('asisAbrir') < 0 && m.indexOf('margin-left:auto') > -1);
[['clientes', vClientes], ['presupuestos', vPresupuestos], ['tareas', vTareas]].forEach(function (x) {
  V.view = x[0];
  comprueba('en ' + x[0] + ' ya no sale', veces(x[1](), FOTO) === 0 && marcaSysefen(false).indexOf(FOTO) < 0);
});
yoSoy('u4'); V.view = 'agenda';
comprueba('colaboradores: también en la Agenda', primeraPestana() === 'agenda' && veces(vAgenda(), FOTO) === 1);
yoSoy('u3'); V.view = 'hoy';
comprueba('operarios: en Hoy, con su color para la cabecera oscura', primeraPestana() === 'hoy' && veces(marcaSysefen(true), FOTO) === 1 && marcaSysefen(true).indexOf('rgba(255,255,255,.16)') > -1);
V.view = 'obras'; comprueba('y no en Obras ni en Horas', marcaSysefen(false).indexOf(FOTO) < 0 && (V.view = 'horas', marcaSysefen(false).indexOf(FOTO) < 0));
yoSoy('u2'); V.view = 'hoy'; comprueba('jefes de obra: en Hoy', veces(marcaSysefen(true), FOTO) === 1);
yoSoy('u1'); V.view = 'hoy'; comprueba('Administración: en Hoy', veces(marcaSysefen(true), FOTO) === 1);
V.view = 'agenda'; comprueba('y no en sus Citas, que no es su primera pestaña', marcaSysefen(false).indexOf(FOTO) < 0);
V.user = null; V.view = 'hoy';
comprueba('sin nadie dentro no se pinta', marcaSysefen(false).indexOf(FOTO) < 0);

titulo('el menú de la foto lleva al perfil');
yoSoy(); V.view = 'agenda';
A.menuUsuario();
comprueba('al tocarla se abre el menú, con «Ir a mi perfil»', V.sheet && V.sheet.tipo === 'menuUsuario' && /data-a="irPerfil"[^>]*>Ir a mi perfil</.test(sheet()));
comprueba('y sigue lo que ya tenía: la foto, el aspecto y salir', sheet().indexOf('data-a="abrirAvatar"') > -1 && sheet().indexOf('data-a="ponerTema"') > -1 && sheet().indexOf('data-a="salir"') > -1);
A.irPerfil();
comprueba('lleva al perfil y cierra el menú', V.view === 'ajustes' && V.sheet === null);
comprueba('del perfil se sale por la barra de abajo, que sigue ahí', VISTAS_CON_NAV.indexOf('ajustes') > -1 && nav('ajustes').indexOf('data-v="agenda"') > -1);
yoSoy('u1'); V.sheet = { tipo: 'menuUsuario' };
comprueba('a Administración le dice «Ir a Ajustes»', /data-a="irPerfil"[^>]*>Ir a Ajustes</.test(sheet()));
yoSoy('u2'); V.sheet = { tipo: 'menuUsuario' };
comprueba('a un jefe de obra también', /data-a="irPerfil"[^>]*>Ir a Ajustes</.test(sheet()));
yoSoy('u3'); V.sheet = { tipo: 'menuUsuario' };
comprueba('a un operario, «Ir a mi perfil»', /data-a="irPerfil"[^>]*>Ir a mi perfil</.test(sheet()));

titulo('la barra de abajo: nadie tiene ya Perfil ni Ajustes');
var pestanas = function (v) { return (nav(v).match(/data-v="([a-z]+)"/g) || []).map(function (x) { return x.slice(8, -1); }).join(' '); };
yoSoy(); igual('Presupuestos', pestanas('agenda').replace(' legalizaciones', ''), 'agenda clientes presupuestos obras estudios facturas');   // V38.9 (Enzo): Obras al medio; Solar y Facturas, a la derecha
yoSoy('u4'); igual('colaboradores', pestanas('agenda'), 'agenda clientes presupuestos');
yoSoy('u3'); igual('operarios', pestanas('hoy'), 'hoy obras horas');
yoSoy('u2'); igual('jefes de obra', pestanas('hoy'), 'hoy obras partes horas');
yoSoy('u1'); igual('Administración', pestanas('hoy'), 'hoy empleados obras partes horas agenda');
['u0', 'u1', 'u2', 'u3', 'u4'].forEach(function (u) {
  yoSoy(u);
  comprueba('la primera pestaña de ' + rolNombre(yo().rol) + ' es la que lleva la foto', pestanas(primeraPestana()).split(' ')[0] === primeraPestana());
});

V.user = null; V.view = 'login'; V.sheet = null;
resultado();
})();
