/* Correo a clientes por fases (V39.4). Enzo, 23-12-2026: «necesito enviar un correo a cada cliente nuevo, hasta los
 * pendientes de enviar presupuesto; a los que se les envió y lo que sea les mandaremos otro de saludo. Creamos primero
 * el de los nuevos; los que no tengan email en su ficha quedan excluidos». Y después: «un saludo por Navidad y Año Nuevo».
 * Aquí: lo que decide la función (el trozo PURO de correo-clientes, cargado tal cual), sus permisos y la pantalla de
 * la app, con el servidor de mentira. Nombres y direcciones inventados. */
(function () {
var fn = read(RUTA_TMP + '/correo-clientes.ts'), sql = read(RUTA_TMP + '/etapa157.sql'), fnP = read(RUTA_TMP + '/presupuesto-cliente.ts');
var trozo = function (t, marca) { var a = t.indexOf('// --- PURO: inicio (' + marca + ')'), b = t.indexOf('// --- PURO: fin (' + marca + ')'); return a > -1 && b > a ? t.slice(a, b).replace(/: any\b/g, '') : ''; };
var F = new Function(trozo(fn, 'correo a clientes') + '\n return { MAX: CC_MAX_TANDA, esEmail: ccEsEmail, asunto: ccAsunto, mensaje: ccMensaje, valida: ccValida, parrafos: ccParrafos, fuera: ccMotivoFuera, MOTIVOS: CC_MOTIVO_TXT, texto: ccTexto, BAJA: CC_BAJA, logo: ccLogo };')();
var remitente = new Function(trozo(fn, 'remitente del correo a clientes') + '\n return remitenteCliente;')();

titulo('la función: el asunto y el mensaje');
igual('el asunto, en una línea', F.asunto('  Feliz   Navidad \n Sysefen '), 'Feliz Navidad Sysefen');
igual('el mensaje, sin líneas en blanco de más', F.mensaje('Hola \r\n\r\n\r\n\r\nadiós  \n'), 'Hola\n\nadiós');
igual('sin asunto no sale', F.valida('', 'Un mensaje suficientemente largo.'), 'Falta el asunto.');
igual('sin mensaje tampoco', F.valida('Feliz Navidad', 'Hola'), 'Falta el mensaje.');
comprueba('ni con un asunto o un mensaje desmedidos', /demasiado largo/.test(F.valida(new Array(200).join('a'), 'Un mensaje suficientemente largo.')) && /demasiado largo/.test(F.valida('Feliz Navidad', new Array(4100).join('a'))));
igual('con los dos, sale', F.valida('Feliz Navidad', 'Un mensaje suficientemente largo.'), '');
igual('los párrafos se separan por una línea en blanco', F.parrafos('Uno\ndos\n\nTres').join('|'), 'Uno<br>dos|Tres');
igual('lo que se escriba no se cuela como HTML', F.parrafos('<b>hola</b> & "adiós"')[0], '&lt;b&gt;hola&lt;/b&gt; &amp; &quot;adiós&quot;');
igual('el texto llano lleva el saludo, la despedida y cómo darse de baja', F.texto('Marina Coll', 'Feliz Navidad.', '+34 600 000 000', true),
  'Hola Marina Coll:\n\nFeliz Navidad.\n\nUn saludo,\nEl equipo de Sysefen\nSysefen · Eficiencia Energética · +34 600 000 000\n\n(Si prefiere no recibir más correos como este, responda a este mensaje y dejaremos de escribirle.)');
comprueba('sin buzón al que contestar, la baja es por teléfono', /llámenos al \+34 600 000 000 y dejaremos de escribirle/.test(F.texto('Marina', 'Feliz Navidad.', '+34 600 000 000', false)));

titulo('la función: la cabecera, con el logo de siempre o el de Navidad');
igual('sin pedirlo, el logo de siempre', F.logo(undefined).archivo + ' ' + F.logo(false).ancho, 'logo-email.png 150');
igual('si se pide, el de Navidad, algo más ancho', F.logo(true).archivo + ' ' + F.logo(true).ancho, 'logo-email-navidad.png 210');
comprueba('solo con un sí de verdad', F.logo('true').archivo === 'logo-email.png' && F.logo(1).archivo === 'logo-email.png');
comprueba('lo pide la app en cada llamada y llega a la plantilla', fn.indexOf('const navidad = b.navidad === true;') > -1 && fn.indexOf('html: correoHTML(nombre, asunto, mensaje, !!buzon, navidad) }') > -1 && fn.indexOf('const logo = ccLogo(navidad);') > -1);
comprueba('la imagen sale de la web de la app, con su ancho', fn.indexOf('<img src="${ccEsc(APP_URL + logo.archivo)}" width="${logo.ancho}" alt="Sysefen"') > -1);
comprueba('el texto llano no cambia con la Navidad', F.texto.length === 4);

titulo('la función: a quién no se le escribe');
var ya = { ids: { c9: true }, emails: { 'repe@ejemplo.com': true } };
igual('sin email en la ficha', F.fuera({ id: 'c1', email: null }, ya), 'sin_email');
igual('con algo que no es un email', F.fuera({ id: 'c1', email: 'no tiene' }, ya), 'sin_email');
igual('quien pidió no recibir correos', F.fuera({ id: 'c1', email: 'a@ejemplo.com', sin_correos: true }, ya), 'baja');
igual('quien ya recibió ese asunto', F.fuera({ id: 'c9', email: 'otra@ejemplo.com' }, ya), 'ya_enviado');
igual('o lo recibió en esa misma dirección, desde otra ficha', F.fuera({ id: 'c2', email: ' Repe@Ejemplo.com ' }, ya), 'ya_enviado');
igual('una ficha que ya no existe', F.fuera(undefined, ya), 'no_existe');
igual('al resto, sí', F.fuera({ id: 'c3', email: 'marina@ejemplo.com', sin_correos: false }, ya), '');
comprueba('cada motivo tiene su explicación', ['no_existe', 'sin_email', 'baja', 'ya_enviado'].every(function (k) { return !!F.MOTIVOS[k]; }));

titulo('la función: quién puede y qué deja apuntado');
comprueba('solo Presupuestos y Administración', fn.indexOf("!['presupuestos', 'admin'].includes(String(yo.rol))") > -1 && fn.indexOf("return json({ error: 'Solo Presupuestos y Administración escriben a los clientes.' }, 403);") > -1);
comprueba('con sesión: sin ella no hace nada', fn.indexOf("if (!autorizacion) return json({ error: 'Falta la sesión.' }, 401);") > -1 && fn.indexOf("if (!user) return json({ error: 'Sesión no válida.' }, 401);") > -1);
comprueba('por tandas cortas', F.MAX === 25 && fn.indexOf('if (ids.length > CC_MAX_TANDA && !soloVer)') > -1);
comprueba('mira lo ya enviado con ese asunto antes de mandar', fn.indexOf(".from('correos_clientes').select('cliente_id, email').eq('asunto', asunto).eq('estado', 'enviado')") > -1);
comprueba('«solo ver» no manda nada', fn.indexOf('if (soloVer) { enviados.push(id); continue; }') > -1 && fn.indexOf('if (soloVer) { enviados.push(id); continue; }') < fn.indexOf('await mandar(email,'));
comprueba('cada correo queda apuntado, y en la bitácora del cliente', fn.indexOf("estado: 'enviado', enviado_por: yo.id })") > -1 && fn.indexOf(".from('cliente_bitacora').insert({ cliente_id: id, tipo: 'email', texto: 'Correo enviado: «' + asunto + '»', por: yo.id })") > -1);
comprueba('el que falla también, como error, y se puede reintentar', fn.indexOf("estado: 'error', error: msg.slice(0, 300)") > -1 && fn.indexOf('delete ya.ids[id]; delete ya.emails[email.toLowerCase()];') > -1);
comprueba('la prueba va solo al correo de quien la pide', fn.indexOf('await mandar(mio, String(b.nombre_prueba') > -1 && fn.indexOf('if (prueba) {') < fn.indexOf("const ids = Array.isArray(b.cliente_ids)"));
comprueba('sale del buzón de contacto y se responde a él', fn.indexOf("buzon ? { reply_to: buzon } : {}") > -1 && fn.indexOf('const de = remitenteCliente(buzon);') > -1);
igual('con la misma regla de remitente que el presupuesto', [remitente('contacto@sysefen.com'), remitente('x@gmail.com'), remitente('')].join('|'), 'Sysefen <contacto@sysefen.com>||');
comprueba('las dos funciones llevan el mismo trozo', trozo(fnP, 'remitente').split('\n').slice(-5).join('\n') === trozo(fn, 'remitente del correo a clientes').split('\n').slice(-5).join('\n'));
comprueba('va despacio, que Resend admite pocos por segundo', fn.indexOf('if (!primero) await espera(600);') > -1);

titulo('la base (sql/etapa157)');
comprueba('la tabla de apuntes, con sus permisos', /create table if not exists public\.correos_clientes/.test(sql) && /enable row level security/.test(sql));
comprueba('la leen Presupuestos y Administración', /for select to authenticated using \(public\.es_motor\(\)\)/.test(sql));
comprueba('y nadie escribe en ella desde la app', !/for (insert|update|delete|all)/i.test(sql));
comprueba('la marca de «no escribirle» nace apagada', /add column if not exists sin_correos boolean not null default false/.test(sql));
comprueba('no toca ningún dato', !/\bupdate\s+public\.|\bdelete\s+from\b|\binsert\s+into\b/i.test(sql));

titulo('la app: a quién le toca');
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }, { id: 'u1', nombre: 'Marta', rol: 'admin', activo: true, empId: 'e1' },
  { id: 'u2', nombre: 'Toni', rol: 'jefe', activo: true, empId: 'e2' }, { id: 'u4', nombre: 'Cola', rol: 'colaborador', activo: true, empId: 'e4' }];
var yoSoy = function (u) { V.user = { id: u || 'u0' }; empIdPorNombre = { Fabrizio: 'e0', Marta: 'e1', Toni: 'e2', Cola: 'e4' }; };
yoSoy();
var manana = new Date(Date.now() + 3 * 86400000).toISOString();
var cli = function (id, nombre, email, mas) { return Object.assign({ id: id, nombre: nombre, email: email, citas: [], visitas: [], presupuestos: [] }, mas || {}); };
V.agenda.cargado = true;
V.agenda.clientes = [
  cli('c1', 'Ana Nueva', 'ana@ejemplo.com'),                                                              // sin_cita
  cli('c2', 'Biel Sin Correo', null),                                                                     // sin_cita, sin email
  cli('c3', 'Carla Citada', 'carla@ejemplo.com', { citas: [{ id: 'x1', inicio: manana, estado: 'pendiente' }] }),   // citado
  cli('c4', 'Dani Visitado', 'dani@ejemplo.com', { citas: [{ id: 'x2', inicio: '2026-01-10T09:00:00Z', estado: 'visitada' }] }),   // visitado
  cli('c5', 'Eva No Coge', 'eva@ejemplo.com', { contacto_estado: 'no_contesta', contacto_intentos: 2 }),  // no_responde
  cli('c6', 'Fina Baja', 'fina@ejemplo.com', { sin_correos: true }),                                      // sin_cita, pidió no recibir
  cli('c7', 'Gori Repetido', ' ANA@ejemplo.com '),                                                        // sin_cita, misma dirección que c1
  cli('c8', 'Hugo Otros', 'hugo@ejemplo.com', { tablero_col: 'otros' }),                                  // otros
  cli('c9', 'Iris Rechazada', 'iris@ejemplo.com', { tablero_col: 'rechazado' }),                          // rechazado
];
comprueba('las fases de «nuevo» llegan hasta el presupuesto por enviar', CORREO_CLI_NUEVOS.join(',') === 'sin_cita,no_responde,citado,visitado,presupuestado' && CORREO_CLI_NUEVOS.indexOf('esperando') < 0 && CORREO_CLI_NUEVOS.indexOf('aceptado') < 0);
comprueba('y todas son columnas del tablero', CORREO_CLI_NUEVOS.every(function (k) { return TABLERO_COLS.some(function (c) { return c[0] === k; }); }));
correoCliAbrir();
comprueba('la pantalla se abre con las fases de los nuevos marcadas', V.view === 'correoClientes' && V.correoCli.cols.join(',') === CORREO_CLI_NUEVOS.join(','));
comprueba('y con el saludo de Navidad y Año Nuevo propuesto', /Navidad/.test(V.correoCli.asunto) && /Año Nuevo/.test(V.correoCli.mensaje) && correoCliFalta(V.correoCli) === '');
var d = correoCliDestinos(V.correoCli);
igual('van los que tienen email', d.van.map(function (x) { return x.c.id; }).join(','), 'c1,c3,c4,c5');
igual('sin email, fuera', d.sinEmail.map(function (x) { return x.c.id; }).join(','), 'c2');
igual('quien pidió no recibir, fuera', d.baja.map(function (x) { return x.c.id; }).join(','), 'c6');
igual('dos fichas con la misma dirección cuentan una', d.repetidos.map(function (x) { return x.c.id; }).join(','), 'c7');
comprueba('los de otras fases no entran', !d.van.concat(d.sinEmail, d.baja, d.repetidos).some(function (x) { return x.c.id === 'c8' || x.c.id === 'c9'; }));
yoSoy();
var h = vCorreoClientes();
comprueba('dice cuántos lo recibirán y cuántos quedan fuera', h.indexOf('4 clientes lo recibirán') > -1 && h.indexOf('1 sin email en su ficha') > -1 && h.indexOf('1 pidieron no recibir correos') > -1);
comprueba('el botón dice a cuántos sale', h.indexOf('>Enviar a 4 clientes</button>') > -1);
comprueba('enseña cómo queda, con el nombre del primero', h.indexOf('Hola, Ana Nueva') > -1 && h.indexOf('El equipo de Sysefen') > -1);
comprueba('y deja mandarse una prueba', h.indexOf('data-a="ag_ccPrueba"') > -1 && h.indexOf('Enviarme una prueba a mi correo') > -1);
comprueba('y dice que ese nombre es de ejemplo', h.indexOf('El nombre es el del primero de la lista, de ejemplo: a cada cliente le llega con el suyo.') > -1);

titulo('la app: el logo de Navidad en la cabecera');
comprueba('sale marcado del 1 de diciembre al 6 de enero', correoCliEsNavidad(new Date(2026, 11, 1)) && correoCliEsNavidad(new Date(2026, 11, 23)) && correoCliEsNavidad(new Date(2027, 0, 6)));
comprueba('y el resto del año, no', !correoCliEsNavidad(new Date(2026, 10, 30)) && !correoCliEsNavidad(new Date(2027, 0, 7)) && !correoCliEsNavidad(new Date(2027, 5, 15)));
comprueba('al abrir la pantalla va según la fecha de hoy', V.correoCli.navidad === correoCliEsNavidad(new Date()));
V.correoCli.navidad = true; yoSoy(); h = vCorreoClientes();
comprueba('marcado: la casilla y el logo con gorro en «Así lo verá»', /class="chip sel" data-a="ag_ccNavidad"/.test(h) && /id="ag-cc-logo"[^>]*><img src="logo-email-navidad\.png\?v=1"/.test(h) && h.indexOf('El correo sale con el logo de Navidad arriba.') > -1);
comprueba('sobre fondo claro en los dos temas', /id="ag-cc-logo" style="background:var\(--masc\)/.test(h));
V.correoCli.confirmar = 4; A.ag('ag_ccNavidad', {}); yoSoy(); h = vCorreoClientes();
comprueba('se quita de un toque: vuelve el logo de siempre', V.correoCli.navidad === false && /class="chip " data-a="ag_ccNavidad"/.test(h) && /id="ag-cc-logo"[^>]*><img src="logo-email\.png"/.test(h) && h.indexOf('logo-email-navidad') < 0);
comprueba('y si estaba en «¿Seguro?», vuelve a preguntar', V.correoCli.confirmar === null);
V.correoCli.busy = true; A.ag('ag_ccNavidad', {}); comprueba('mientras envía no se cambia', V.correoCli.navidad === false); V.correoCli.busy = false;
A.ag('ag_ccNavidad', {}); yoSoy(); comprueba('y se vuelve a poner', V.correoCli.navidad === true);
A.ag('ag_ccLista', {}); yoSoy();
A.ag('ag_ccQuitar', { id: 'c3' }); yoSoy();
d = correoCliDestinos(V.correoCli);
igual('a uno se le puede quitar a mano', d.van.map(function (x) { return x.c.id; }).join(',') + '|' + d.quitados.map(function (x) { return x.c.id; }).join(','), 'c1,c4,c5|c3');
comprueba('y la lista lo enseña tachado, para volver a ponerlo', /text-decoration:line-through[^>]*>Carla Citada/.test(vCorreoClientes()) && vCorreoClientes().indexOf('Volver a poner') > -1);
A.ag('ag_ccQuitar', { id: 'c3' }); yoSoy();
A.ag('ag_ccCol', { k: 'rechazado' }); yoSoy();
comprueba('al marcar otra fase entran los suyos', correoCliDestinos(V.correoCli).van.some(function (x) { return x.c.id === 'c9'; }));
A.ag('ag_ccNinguna', {}); yoSoy();
comprueba('sin fases no hay a quién escribir', correoCliDestinos(V.correoCli).van.length === 0 && /disabled[^>]*>Nadie a quien escribir/.test(vCorreoClientes()));
A.ag('ag_ccNuevos', {}); yoSoy();
V.correoCli.asunto = ''; yoSoy();
comprueba('sin asunto, el botón no deja enviar', /disabled[^>]*>Falta el asunto\./.test(vCorreoClientes()));
A.ag('ag_ccPropuesto', {}); yoSoy();
comprueba('«volver al texto propuesto» lo repone', /Navidad/.test(V.correoCli.asunto));

titulo('la app: quién ve la pantalla');
comprueba('Presupuestos tiene el botón en Clientes', (V.view = 'clientes', yoSoy('u0'), vClientes().indexOf('data-a="ag_ccAbrir"') > -1));
comprueba('Administración también', (yoSoy('u1'), puedeEscribirClientes()));
comprueba('un colaborador no', (yoSoy('u4'), !puedeEscribirClientes() && vClientes().indexOf('data-a="ag_ccAbrir"') < 0));
comprueba('un jefe de obra tampoco', (yoSoy('u2'), !puedeEscribirClientes()));
yoSoy('u0');

titulo('la ficha del cliente: no escribirle');
agEditarCliente('c1'); yoSoy();
comprueba('al editar sale la casilla, apagada', V.clienteDraft && V.clienteDraft.sin_correos === false && vClienteNuevo().indexOf('data-a="ag_cliSinCorreos"') > -1);
A.ag('ag_cliSinCorreos', {}); yoSoy();
comprueba('se marca', V.clienteDraft.sin_correos === true && /class="chip sel" data-a="ag_cliSinCorreos"/.test(vClienteNuevo()));
agNuevoCliente(); yoSoy();
comprueba('en un cliente nuevo no sale', vClienteNuevo().indexOf('ag_cliSinCorreos') < 0);
V.clienteDraft = null;

titulo('la app: el envío');
var pedidos = [], dbAntes = visitasDB, falla = false;
visitasDB = new Proxy({}, { get: function (t, k) {
  if (k !== 'correoClientes') return function () { return Promise.resolve(); };
  return function (c) {
    pedidos.push(JSON.parse(JSON.stringify(c)));
    if (c.prueba) return Promise.resolve({ prueba: true, para: 'yo@ejemplo.com' });
    if (falla) return Promise.reject(new Error('sin conexión'));
    return Promise.resolve({ enviados: c.cliente_ids.filter(function (id) { return id !== 'c5'; }), fuera: c.cliente_ids.indexOf('c5') > -1 ? [{ id: 'c5', motivo: 'ya_enviado', texto: 'ya recibió este correo' }] : [], errores: [], avisos: [] });
  };
} });
correoCliAbrir(); V.correoCli.navidad = true; yoSoy();
var todo = Promise.resolve().then(function () {
  return correoCliEnviar();
}).then(function () {
  yoSoy();
  comprueba('el primer toque no envía: pregunta', pedidos.length === 0 && V.correoCli.confirmar === 4 && vCorreoClientes().indexOf('¿Seguro? Toca otra vez: sale a 4 clientes') > -1);
  A.ag('ag_ccCol', { k: 'rechazado' }); yoSoy();
  comprueba('si cambia la lista, vuelve a preguntar', V.correoCli.confirmar === null);
  A.ag('ag_ccCol', { k: 'rechazado' }); yoSoy();
  return correoCliEnviar();
}).then(function () { yoSoy(); return correoCliEnviar(); }).then(function () {
  yoSoy();
  comprueba('el segundo toque envía, solo a los que van', pedidos.length === 1 && pedidos[0].cliente_ids.join(',') === 'c1,c3,c4,c5' && !pedidos[0].prueba && !pedidos[0].solo_ver);
  comprueba('con el asunto y el mensaje de la pantalla', pedidos[0].asunto === V.correoCli.asunto && pedidos[0].mensaje === V.correoCli.mensaje);
  comprueba('y con el logo de Navidad, que estaba marcado', pedidos[0].navidad === true);
  var r = V.correoCli.resultado;
  comprueba('y cuenta lo que ha pasado', r && r.enviados === 3 && r.ya === 1 && r.total === 4 && !V.correoCli.busy);
  var h2 = vCorreoClientes();
  comprueba('lo enseña: enviados y los que ya lo tenían', h2.indexOf('Enviado a 3 clientes de 4') > -1 && h2.indexOf('1 ya lo había recibido') > -1);
  // Muchos clientes: por tandas.
  V.agenda.clientes = Array.from({ length: 23 }, function (_, i) { return cli('m' + i, 'Cliente ' + (i < 10 ? '0' : '') + i, 'm' + i + '@ejemplo.com'); });
  pedidos = []; correoCliAbrir(); yoSoy(); V.correoCli.confirmar = 23;
  return correoCliEnviar();
}).then(function () {
  yoSoy();
  igual('23 clientes salen en tres tandas', pedidos.map(function (p) { return p.cliente_ids.length; }).join(','), '10,10,3');
  comprueba('sin repetir a nadie', pedidos.reduce(function (a, p) { return a.concat(p.cliente_ids); }, []).filter(function (x, i, l) { return l.indexOf(x) === i; }).length === 23);
  falla = true; pedidos = []; correoCliAbrir(); yoSoy(); V.correoCli.confirmar = 23;
  return correoCliEnviar();
}).then(function () {
  yoSoy(); falla = false;
  comprueba('si se corta, lo dice y no sigue', pedidos.length === 1 && V.correoCli.resultado && /sin conexión/.test(V.correoCli.resultado.corte) && vCorreoClientes().indexOf('Vuelve a pulsar Enviar: solo saldrán los que falten') > -1);
  pedidos = []; V.correoCli.navidad = false;
  return correoCliPrueba();
}).then(function () {
  yoSoy();
  comprueba('la prueba no lleva clientes: va a quien la pide', pedidos.length === 1 && pedidos[0].prueba === true && !pedidos[0].cliente_ids && pedidos[0].nombre_prueba === 'Cliente 00');
  comprueba('y lleva la cabecera que haya en la pantalla: aquí, la de siempre', pedidos[0].navidad === false);
  visitasDB = dbAntes;
  comprueba('la app llama a la función correo-clientes', read(RUTA_TMP + '/visitas-db.js').indexOf("return invocar('correo-clientes', cuerpo);") > -1);
  V.user = null; V.view = 'login'; V.correoCli = null;
  resultado();
}).catch(function (e) { visitasDB = dbAntes; print('ERROR: ' + e + '\n' + (e.stack || '')); });
})();
