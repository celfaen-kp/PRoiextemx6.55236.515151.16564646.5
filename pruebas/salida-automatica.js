/* Dos cosas de la gente de obra (Enzo, 1-12-2026):
 *  1 · «si no se ficha la salida hasta las 18 hs, automáticamente se haga la salida a
 *      todos, así luego no estén como 24 hs de trabajo»: la pone la base (sql/etapa133)
 *      y la app lo dice.
 *  2 · «las actualizaciones que no afecten a los usuarios de jefe de obra y ayudante,
 *      que no les den actualizar hasta última hora del día, a las 18». */
var a = function (h, m) { var d = new Date(); d.setHours(h, m || 0, 0, 0); return d; };
var haceDias = function (n, h) { var d = a(h); d.setDate(d.getDate() - n); return d; };
S.users = [{ id: 'u1', nombre: 'Toni', rol: 'operario', activo: true }, { id: 'u2', nombre: 'Jaime', rol: 'jefe', activo: true },
  { id: 'u3', nombre: 'Marga', rol: 'admin', activo: true }, { id: 'u4', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }];
nombrePorEmpId = { e1: 'Toni', e2: 'Jaime' }; empIdPorNombre = { Toni: 'e1', Jaime: 'e2' };
S.obras = []; S.partes = [];

titulo('la salida que puso sola la base');
var fila = function (extra) { return Object.assign({ id: 'f1', empleado_id: 'e1', obra_id: null, entrada: a(8).toISOString(), salida: a(18).toISOString(), salida_lugar: 'automatica' }, extra); };
comprueba('se reconoce por la marca de la base', mapFichajeDeDB(fila()).auto === true);
comprueba('una salida fichada por la persona no lo es', mapFichajeDeDB(fila({ salida_lugar: 'Obra Son Vida' })).auto === false && mapFichajeDeDB(fila({ salida_lugar: null })).auto === false);
comprueba('ni la que fichó Administración por él', mapFichajeDeDB(fila({ salida_lugar: 'administracion' })).auto === false);
comprueba('uno abierto nunca', mapFichajeDeDB(fila({ salida: null })).auto === false);

titulo('la app lo dice');
V.user = { id: 'u1' };
S.fichajes = [mapFichajeDeDB(fila())];
igual('el día cuenta sus horas hasta las 18:00', minutosDia('u1', hoyISO()), 600);
comprueba('no queda como jornada abierta', !fichajeAbierto('u1'));
var hoyH = vHoy();
comprueba('a quien le pasó, la pantalla Hoy se lo cuenta', hoyH.indexOf('Salida puesta sola') > -1 && hoyH.indexOf('No fichaste la salida de hoy') > -1 && hoyH.indexOf('<b>18:00</b>') > -1);
comprueba('y le dice a quién avisar', hoyH.indexOf('díselo a Administración para que la corrija') > -1);
S.fichajes = [mapFichajeDeDB(fila({ entrada: haceDias(1, 8).toISOString(), salida: haceDias(1, 18).toISOString() }))];
comprueba('al día siguiente lo sigue diciendo, con la fecha', vHoy().indexOf('No fichaste la salida del ') > -1);
S.fichajes.push(mapFichajeDeDB({ id: 'f2', empleado_id: 'e1', entrada: a(7).toISOString(), salida: null }));
comprueba('en cuanto vuelve a fichar, el aviso se quita', vHoy().indexOf('Salida puesta sola') < 0);
S.fichajes = [mapFichajeDeDB(fila({ entrada: haceDias(9, 8).toISOString(), salida: haceDias(9, 18).toISOString() }))];
comprueba('una de hace más de tres días ya no se recuerda', vHoy().indexOf('Salida puesta sola') < 0);
S.fichajes = [mapFichajeDeDB(fila({ salida_lugar: null }))];
comprueba('si fichó él la salida no sale nada', vHoy().indexOf('Salida puesta sola') < 0);

V.user = { id: 'u2' };
S.fichajes = [mapFichajeDeDB(fila())];
comprueba('el jefe lo ve en «Equipo hoy»', vHoy().indexOf('· fuera · salida automática') > -1);
var pl = planillaMes('u1', hoyISO().slice(0, 7));
var dia = pl.dias.filter(function (x) { return x.fecha === hoyISO(); })[0];
igual('en el registro de jornada el día lo dice', dia.estado, 'Trabajado · salida automática');
comprueba('y sigue contando sus horas', dia.min === 600 && dia.auto === true);
S.fichajes = [mapFichajeDeDB(fila({ salida_lugar: null }))];
igual('un día normal sigue igual', planillaMes('u1', hoyISO().slice(0, 7)).dias.filter(function (x) { return x.fecha === hoyISO(); })[0].estado, 'Trabajado');

titulo('la base: cuándo cierra y qué deja');
var sql = read(RUTA_TMP + '/etapa133.sql');
comprueba('cierra a las 18:00 de Madrid lo que entró antes', sql.indexOf("time '18:00') at time zone 'Europe/Madrid'") > -1 && sql.indexOf('when entrada < a_las_18 then a_las_18 else medianoche') > -1);
comprueba('solo los que siguen abiertos y cuya hora de cierre ya pasó', sql.indexOf('where salida is null') > -1 && sql.indexOf('c.cierre <= now() and f.salida is null') > -1);
comprueba('deja la marca que lee la app', sql.indexOf("salida_lugar = 'automatica'") > -1);
comprueba('al corregirla Administración deja de ser automática', sql.indexOf("old.salida_lugar = 'automatica' and new.salida_lugar = 'automatica' and new.salida is distinct from old.salida") > -1);
comprueba('nadie la puede llamar desde la app', sql.indexOf('revoke all on function public.cerrar_fichajes_olvidados() from public, anon, authenticated') > -1);
comprueba('va por cron cada 10 minutos', sql.indexOf("cron.schedule('cierre-fichajes', '*/10 * * * *'") > -1);

titulo('el cartel de actualizar espera a las 18:00 para la gente de obra');
igual('versiones: 35.1 es mayor que 35.0', cmpVersion('35.1', '35.0'), 1);
igual('y 34.9 menor que 35.0', cmpVersion('34.9', '35.0'), -1);
igual('36.0 mayor que 35.9', cmpVersion('36.0', '35.9'), 1);
igual('iguales', cmpVersion('35.1', '35.1'), 0);
comprueba('lo nuevo afecta a obra si su último cambio es posterior a lo que tengo', versionAfectaObra({ version: '36.0', obra: '36.0' }, '35.1') === true);
comprueba('y no afecta si ese cambio ya lo tengo', versionAfectaObra({ version: '36.0', obra: '35.1' }, '35.1') === false && versionAfectaObra({ version: '36.0', obra: '34.2' }, '35.1') === false);
comprueba('si no se sabe (sin red, archivo raro), como si afectara: sale el cartel', versionAfectaObra(null, '35.1') === true && versionAfectaObra({}, '35.1') === true && versionAfectaObra({ obra: 'hola' }, '35.1') === true);
var noAfecta = { version: '99.0', obra: '1.0' }, afecta = { version: '99.0', obra: '99.0' };
V.user = { id: 'u1' };
comprueba('operario, por la mañana, cambio que no le toca: espera', actualizacionEspera(noAfecta, a(10)) === true);
comprueba('a las 17:59 todavía espera', actualizacionEspera(noAfecta, a(17, 59)) === true);
comprueba('a las 18:00 ya no', actualizacionEspera(noAfecta, a(18)) === false);
comprueba('si el cambio le toca, no espera', actualizacionEspera(afecta, a(10)) === false);
V.user = { id: 'u2' };
comprueba('el jefe de obra, igual que el operario', actualizacionEspera(noAfecta, a(10)) === true && actualizacionEspera(afecta, a(10)) === false);
V.user = { id: 'u3' };
comprueba('Administración actualiza al momento', actualizacionEspera(noAfecta, a(10)) === false);
V.user = { id: 'u4' };
comprueba('presupuestos también', actualizacionEspera(noAfecta, a(10)) === false);
V.user = null;
comprueba('sin nadie dentro (pantalla de entrada), al momento', actualizacionEspera(noAfecta, a(10)) === false);

titulo('lo publicado va a la par');
var pub = JSON.parse(read(RUTA_TMP + '/version.json'));
igual('version.json dice la versión de la app', pub.version, APP_VERSION);
comprueba('y la última que cambió algo para obra, que no es posterior', /^\d+\.\d$/.test(pub.obra) && cmpVersion(pub.obra, pub.version) <= 0);
var swT = read(RUTA_TMP + '/sw.js');
igual('la caché del service worker lleva ese número', (/const CACHE = '([^']+)'/.exec(swT) || [])[1], 'ch-v' + APP_VERSION.replace('.', '-'));
comprueba('version.json se pide siempre a la red', swT.indexOf('(html|js|json|webmanifest)') > -1);
var fuente = read(RUTA_TMP + '/app.js');
comprueba('el cartel mira version.json antes de salir y vuelve a mirar al llegar otra versión', fuente.indexOf("fetch('version.json', { cache: 'no-store' })") > -1 && fuente.indexOf('publicada = undefined; cartelActualizar();') > -1);
comprueba('y pone un reloj para las 18:00', fuente.indexOf('a18.setHours(HORA_ACTUALIZAR_OBRA, 0, 5, 0)') > -1);

resultado();
