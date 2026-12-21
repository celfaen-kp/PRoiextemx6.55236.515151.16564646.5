/* El asistente de la oficina, en la app (V37.7). Enzo, 18-12-2026: «una IA dentro para hablarle y que haga lo
 * que le pidamos dentro». La pantalla: el botón, el hilo, los enlaces a las fichas, la tarjeta de «Confirmar»
 * y lo que pasa después de que el asistente deje algo hecho. El servidor va de mentira. Nombres inventados. */
(function () {
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }, { id: 'u1', nombre: 'Marta', rol: 'admin', activo: true, empId: 'e1' },
  { id: 'u2', nombre: 'Toni', rol: 'jefe', activo: true, empId: 'e2' }, { id: 'u3', nombre: 'Pau', rol: 'operario', activo: true, empId: 'e3' }, { id: 'u4', nombre: 'Cola', rol: 'colaborador', activo: true, empId: 'e4' }];
// Al arrancar, la app comprueba la sesión y, como aquí no hay, la cierra un instante después: se repone en cada paso.
var yoSoy = function (u) { V.user = { id: u || 'u0' }; empIdPorNombre = { Fabrizio: 'e0', Marta: 'e1', Toni: 'e2', Pau: 'e3', Cola: 'e4' }; };
yoSoy();
var C1 = '11111111-1111-4111-8111-111111111111', P1 = '55555555-5555-4555-8555-555555555555', T1 = '66666666-6666-4666-8666-666666666666', X1 = '44444444-4444-4444-8444-444444444444';
V.agenda.cargado = true;
V.agenda.clientes = [{ id: C1, nombre: 'Marina Coll', poblacion: 'Sóller', citas: [], visitas: [], presupuestos: [] }];
V.agenda.citas = [{ id: X1, cliente_id: C1, inicio: hoyISO() + 'T10:00:00Z', duracion_min: 60, estado: 'pendiente', categorias: [], cliente: { id: C1, nombre: 'Marina Coll' } }];
V.presuLista.cargado = true; V.presuLista.filas = [];
V.tareas.cargado = true; V.tareas.filas = [{ id: T1, titulo: 'Llamar a Marina', tipo: 'pendiente', fecha: null, para: 'e0', notas: null, cliente_id: C1, presupuesto_id: null, obra_id: null, hecha_at: null, created_at: hoyISO() + 'T09:00:00Z' }];
var pedidos = [], respuestas = [], avisadas = [], cargas = { tareas: 0, agenda: 0 };
var avisos = [], recs = [], falloAlAbrir = false;
toast = function (m) { avisos.push(String(m)); };
visitasDB = {
  asistente: function (c) { pedidos.push(JSON.parse(JSON.stringify(c))); var r = respuestas.shift(); return r instanceof Error ? Promise.reject(r) : Promise.resolve(r); },
  avisarCita: function (id) { avisadas.push(id); return Promise.resolve({ enviados: 1, tipo: 'nueva' }); },
  listarTareas: function () { cargas.tareas++; return Promise.resolve(V.tareas.filas); },
  visitasDeCliente: function () { return Promise.resolve([]); }, verPresupuesto: function (id) { return Promise.resolve({ id: id, categoria: 'aerotermia', titulo: 'x', lineas: [], incidencias: [], cliente_id: C1, cliente: { id: C1, nombre: 'Marina Coll' }, created_at: hoyISO() }); },
  facturasDePresupuesto: function () { return Promise.resolve([]); }, listarPresupuestos: function () { return Promise.resolve([]); },
};
A.cargarAgenda = function () { cargas.agenda++; return Promise.resolve(); }; A.cargarDocsCliente = function () { return Promise.resolve(); }; A.verObra = function (id) { V.obraId = id; V.view = 'obra'; };
var limpio = function () { yoSoy(); V.sheet = null; V.presuEdit = null; V.volverPila = []; V.volverA = null; V.view = 'agenda'; V.asis = { conv: null, hilo: [], pendiente: null, enviando: false, borrador: '', error: '', desde: null }; pedidos = []; respuestas = []; };
limpio();

titulo('quién lo tiene');
V.view = 'presupuestos';   // en la Agenda (y en la portada de Administración) va la barra, no el botón: se prueba más abajo
comprueba('Presupuestos lo ve en la cabecera de sus pantallas', verAsistente() && marcaSysefen(false).indexOf('data-a="asisAbrir"') > -1 && /Asistente<\/span>/.test(marcaSysefen(false)));
comprueba('también en las cabeceras oscuras', marcaSysefen(true).indexOf('as-boton osc') > -1);
yoSoy('u1'); comprueba('Administración también', verAsistente() && marcaSysefen(false).indexOf('asisAbrir') > -1);
yoSoy('u2'); comprueba('un jefe de obra no', !verAsistente() && marcaSysefen(false).indexOf('asisAbrir') < 0);
yoSoy('u3'); comprueba('un operario no', !verAsistente() && marcaSysefen(false).indexOf('asisAbrir') < 0);
yoSoy('u4'); comprueba('un colaborador no', !verAsistente() && marcaSysefen(false).indexOf('asisAbrir') < 0);
V.user = null; comprueba('sin sesión no', marcaSysefen(false).indexOf('asisAbrir') < 0);
yoSoy();

titulo('abrir y cerrar');
V.view = 'clientes'; A.asisAbrir();
igual('se abre encima de donde se estaba', V.view + '|' + V.asis.desde, 'asistente|clientes');
var h = vAsistente();
comprueba('vacío: explica qué hace y propone ejemplos', /Pregúntame o pídeme algo/.test(h) && /Antes de guardar nada te enseño lo que voy a hacer/.test(h) && (h.match(/data-a="asisEjemplo"/g) || []).length === 4);
comprueba('con su caja y su botón de enviar', /id="as-caja" data-f="asisTexto"/.test(h) && /data-a="asisEnviar"/.test(h));
comprueba('dentro del asistente no sale su propio botón', marcaSysefen(false).indexOf('asisAbrir') < 0);
comprueba('vacío no ofrece «Conversación nueva»', h.indexOf('asisNueva') < 0);
A.asisCerrar();
igual('«Volver» lleva a donde se estaba', V.view + '|' + V.asis.desde, 'clientes|null');
A.asisAbrir(); A.asisAbrir();
igual('abrirlo dos veces no pierde de dónde se venía', V.asis.desde, 'clientes');
comprueba('con un presupuesto a medio modificar, antes pregunta por los cambios', PRESU_EDIT_SALEN.indexOf('asisAbrir') > -1);
yoSoy('u2'); V.view = 'obras'; A.asisAbrir();
igual('quien no lo tiene no entra', V.view, 'obras');
limpio();

titulo('lo que dice el asistente, a la pantalla');
var t1 = asisTextoHTML('El de [[cliente:' + C1 + '|Marina Coll]] es el 600 111 222.');
comprueba('un enlace pasa a botón que abre la ficha', t1.indexOf('<span class="as-enl" data-a="asisIr" data-k="cliente" data-id="' + C1 + '">Marina Coll</span>') > -1 && t1.indexOf('[[') < 0 && /es el 600 111 222\./.test(t1));
var t2 = asisTextoHTML('Tienes dos:\n- [[tarea:' + T1 + '|Llamar a Marina]]\n- [[cita:' + X1 + '|Visita del lunes]]\n\nNada más.');
comprueba('las líneas con guion salen como lista', (t2.match(/class="li"/g) || []).length === 2 && /<p>Tienes dos:<\/p>/.test(t2) && /<p>Nada más\.<\/p>/.test(t2) && t2.indexOf('- [[') < 0);
comprueba('con sus enlaces dentro', /data-k="tarea"/.test(t2) && /data-k="cita"/.test(t2));
var t3 = asisTextoHTML('<img src=x onerror=alert(1)> [[cliente:' + C1 + '|<b>Malo</b>]]');
comprueba('nada de lo que diga se pinta como HTML', t3.indexOf('<img') < 0 && t3.indexOf('<b>') < 0 && /&lt;img/.test(t3) && /&lt;b&gt;Malo/.test(t3));
var t4 = asisTextoHTML('Mira [[cliente:no-es-un-id|Pepe]] y [[borrar:' + C1 + '|todo]] y [[cliente:' + C1 + '" onclick="x|Ana]]');
comprueba('un enlace mal hecho se queda en su texto, sin botón y sin id', t4.indexOf('as-enl') < 0 && /Mira Pepe y todo y Ana/.test(t4) && t4.indexOf('onclick="x') < 0);
igual('sin texto no pinta nada', asisTextoHTML('') + asisTextoHTML(null), '');

var todo = Promise.resolve().then(function () {
  titulo('preguntar');
  yoSoy(); V.view = 'asistente'; V.asis.borrador = '  ¿Qué teléfono tiene Marina?  ';
  respuestas = [{ conversacion_id: 'conv-1', texto: 'El de [[cliente:' + C1 + '|Marina Coll]] es el 600 111 222.', pendiente: null, hechos: [] }];
  var p = A.asisEnviar();
  comprueba('mientras contesta: el mensaje ya está, la caja vacía y los puntos', V.asis.enviando && V.asis.hilo.length === 1 && V.asis.borrador === '' && /as-puntos/.test(vAsistente()) && /data-a="asisEnviar" disabled/.test(vAsistente()));
  return p;
}).then(function () {
  yoSoy();
  igual('se manda lo escrito, sin conversación la primera vez', JSON.stringify(pedidos[0]), '{"texto":"¿Qué teléfono tiene Marina?"}');
  igual('y queda la respuesta en el hilo', V.asis.hilo.map(function (m) { return m.de; }).join() + '|' + V.asis.conv + '|' + V.asis.enviando, 'yo,as|conv-1|false');
  var h2 = vAsistente();
  comprueba('lo mío a un lado y lo suyo al otro, con el enlace', /class="as-msg yo">¿Qué teléfono tiene Marina\?</.test(h2) && /class="as-msg as"><p>El de <span class="as-enl"/.test(h2));
  comprueba('ya ofrece «Conversación nueva»', h2.indexOf('asisNueva') > -1);
  V.asis.borrador = 'otra';
  respuestas = [{ conversacion_id: 'conv-1', texto: 'Vale.', pendiente: null, hechos: [] }];
  return A.asisEnviar();
}).then(function () {
  yoSoy();
  igual('el siguiente mensaje sigue la misma conversación', JSON.stringify(pedidos[1]), '{"conversacion_id":"conv-1","texto":"otra"}');
  V.asis.borrador = '   ';
  return A.asisEnviar();
}).then(function () {
  yoSoy();
  igual('un mensaje vacío no se manda', pedidos.length, 2);

  titulo('la tarjeta de confirmar');
  V.asis.borrador = 'ponme una visita con Marina el martes a las 10';
  respuestas = [{ conversacion_id: 'conv-1', texto: '', pendiente: [{ titulo: 'Poner una cita', lineas: ['Cliente: Marina Coll', 'martes 22 de diciembre de 2026, a las 10:00 (60 min)', 'Va: Fabrizio'], aviso: 'Al confirmar, el cliente recibe el correo de la cita.' }], hechos: [] }];
  return A.asisEnviar();
}).then(function () {
  yoSoy();
  var h3 = vAsistente();
  comprueba('sale lo que se va a hacer, renglón a renglón', /class="as-tarjeta"/.test(h3) && /class="tit">Poner una cita</.test(h3) && /class="lin">Cliente: Marina Coll</.test(h3) && /a las 10:00 \(60 min\)/.test(h3));
  comprueba('con el aviso del correo al cliente', /class="avi">Al confirmar, el cliente recibe el correo de la cita\.</.test(h3));
  comprueba('y los dos botones', /data-a="asisDecidir" data-d="confirmar"[^>]*>Confirmar</.test(h3) && /data-a="asisDecidir" data-d="cancelar"/.test(h3));
  comprueba('una respuesta sin texto no deja un globo vacío', V.asis.hilo.filter(function (m) { return m.de === 'as'; }).length === 2);
  igual('todavía no se ha avisado a nadie ni recargado nada', avisadas.length + '|' + cargas.agenda, '0|0');
  respuestas = [{ conversacion_id: 'conv-1', texto: 'Puesta.', pendiente: null, hechos: [{ tipo: 'cita', id: X1, cliente_id: C1 }] }];
  V.bitacora[C1] = [{ id: 'b0' }];
  return A.asisDecidir('confirmar');
}).then(function () {
  yoSoy();
  igual('«Confirmar» manda la decisión, no texto', JSON.stringify(pedidos[pedidos.length - 1]), '{"conversacion_id":"conv-1","decision":"confirmar"}');
  var notas = V.asis.hilo.filter(function (m) { return m.de === 'nota'; });
  igual('en el hilo queda lo que se confirmó', notas.length + '|' + notas[0].texto + '|' + notas[0].ok, '1|Confirmado: Poner una cita|true');
  igual('sale el correo de la cita, como al guardarla a mano, y se recarga la agenda', avisadas.join() + '|' + cargas.agenda, X1 + '|1');
  comprueba('y el historial del cliente se volverá a leer', V.bitacora[C1] === undefined);
  comprueba('la tarjeta desaparece', V.asis.pendiente === null && vAsistente().indexOf('as-tarjeta') < 0);

  V.asis.borrador = 'apunta dos tareas';
  respuestas = [{ conversacion_id: 'conv-1', texto: 'Te las preparo.', pendiente: [{ titulo: 'Apuntar una tarea', lineas: ['Una'] }, { titulo: 'Apuntar una tarea', lineas: ['Dos'] }], hechos: [] }];
  return A.asisEnviar();
}).then(function () {
  yoSoy();
  comprueba('con varias, un solo botón para todas', (vAsistente().match(/class="as-tarjeta"/g) || []).length === 2 && />Confirmar las 2</.test(vAsistente()));
  respuestas = [{ conversacion_id: 'conv-1', texto: 'No apunto nada.', pendiente: null, hechos: [] }];
  return A.asisDecidir('cancelar');
}).then(function () {
  yoSoy();
  var n = V.asis.hilo.filter(function (m) { return m.de === 'nota'; }).pop();
  igual('«Cancelar» también queda dicho', pedidos[pedidos.length - 1].decision + '|' + n.texto + '|' + !!n.ok, 'cancelar|Sin hacer: Apuntar una tarea · Apuntar una tarea|false');
  igual('y no recarga las tareas', cargas.tareas, 0);
  V.asis.borrador = 'ahora sí';
  respuestas = [{ conversacion_id: 'conv-1', texto: '', pendiente: [{ titulo: 'Apuntar una tarea', lineas: ['Una'] }], hechos: [] }, { conversacion_id: 'conv-1', texto: 'Apuntada.', pendiente: null, hechos: [{ tipo: 'tarea', id: T1 }] }];
  return A.asisEnviar();
}).then(function () { yoSoy(); return A.asisDecidir('confirmar'); }).then(function () {
  yoSoy();
  igual('una tarea hecha recarga las tareas', cargas.tareas, 1);
  return A.asisDecidir('confirmar');
}).then(function () {
  yoSoy();
  comprueba('sin tarjeta, «Confirmar» no manda nada', pedidos[pedidos.length - 1].decision === 'confirmar' && pedidos.filter(function (p) { return p.decision === 'confirmar'; }).length === 2);

  titulo('escribir con una tarjeta delante');
  V.asis.pendiente = [{ titulo: 'Poner una cita', lineas: ['x'] }];
  comprueba('la caja lo dice', /placeholder="O escribe el cambio…"/.test(vAsistente()));
  V.asis.borrador = 'mejor a las 11';
  respuestas = [{ conversacion_id: 'conv-1', texto: '', pendiente: [{ titulo: 'Poner una cita', lineas: ['a las 11'] }], hechos: [] }];
  return A.asisEnviar();
}).then(function () {
  yoSoy();
  var ult = V.asis.hilo.slice(-2);
  igual('la primera queda sin hacer y se manda lo escrito', pedidos[pedidos.length - 1].texto + '|' + ult[0].de + ':' + ult[0].texto + '|' + ult[1].de, 'mejor a las 11|nota:Sin hacer: Poner una cita|yo');
  comprueba('y sale la tarjeta nueva', V.asis.pendiente[0].lineas[0] === 'a las 11');

  titulo('cuando no sale');
  var largo = V.asis.hilo.length;
  respuestas = [new Error('no se pudo llamar a la función asistente')];
  return A.asisDecidir('confirmar').then(function () {
    yoSoy();
    comprueba('se dice, y la tarjeta sigue ahí para repetirlo', /No ha salido: no se pudo llamar/.test(V.asis.error) && V.asis.pendiente && V.asis.hilo.length === largo && !V.asis.enviando && /No ha salido/.test(vAsistente()));
    V.asis.pendiente = null; V.asis.borrador = 'hola';
    respuestas = [new Error('Claude no ha contestado')];
    return A.asisEnviar();
  }).then(function () {
    yoSoy();
    igual('lo escrito vuelve a la caja para mandarlo otra vez', V.asis.borrador + '|' + V.asis.hilo.length, 'hola|' + largo);
    respuestas = [{ conversacion_id: 'conv-2', reiniciada: true, texto: 'Dime.', pendiente: null, hechos: [] }];
    return A.asisEnviar();
  });
}).then(function () {
  yoSoy();
  var tres = V.asis.hilo.slice(-3);
  igual('si la conversación ya no estaba abierta, se avisa y se sigue en otra', tres.map(function (m) { return m.de; }).join() + '|' + /sigo en una nueva/.test(tres[0].texto) + '|' + V.asis.conv, 'nota,yo,as|true|conv-2');
  comprueba('el error se quita al salir bien', V.asis.error === '');

  titulo('conversación nueva');
  A.asisNueva();
  igual('empieza de cero', V.asis.hilo.length + '|' + V.asis.conv + '|' + V.asis.pendiente, '0|null|null');
  A.asisEjemplo(2);
  igual('un ejemplo a medias se queda en la caja para terminarlo', V.asis.borrador + '|' + pedidos.filter(function (p) { return /Busca/.test(p.texto || ''); }).length, 'Busca el teléfono y la dirección de|0');
  respuestas = [{ conversacion_id: 'conv-3', texto: 'Nada.', pendiente: null, hechos: [] }];
  return A.asisEjemplo(1);
}).then(function () {
  return Promise.resolve();
}).then(function () {
  yoSoy();
  igual('uno completo se manda tal cual, sin la conversación vieja', JSON.stringify(pedidos[pedidos.length - 1]), '{"texto":"¿Qué citas hay mañana?"}');

  titulo('del hilo a la ficha, y vuelta');
  V.view = 'asistente'; V.volverPila = []; V.volverA = null;
  return A.asisIr('cliente', C1);
}).then(function () {
  yoSoy();
  igual('abre la ficha del cliente', V.view + '|' + V.clienteVerId + '|' + V.volverA.label, 'clienteVer|' + C1 + '|Asistente');
  A.volverA();
  igual('y «‹ Asistente» vuelve al hilo, que sigue ahí', V.view + '|' + V.asis.hilo.length, 'asistente|2');
  return A.asisIr('cita', X1);
}).then(function () {
  yoSoy();
  igual('una cita', V.view + '|' + V.citaVerId + '|' + V.volverA.label, 'citaVer|' + X1 + '|Asistente');
  A.volverA();
  return A.asisIr('tarea', T1);
}).then(function () {
  yoSoy();
  igual('una tarea se abre en su hoja, sin salir del hilo', V.view + '|' + (V.sheet && V.sheet.tipo) + '|' + (V.sheet && V.sheet.id), 'asistente|tarea|' + T1);
  V.sheet = null;
  return A.asisIr('tarea', '99999999-9999-4999-8999-999999999999');
}).then(function () {
  yoSoy();
  comprueba('una que ya no está no abre nada', V.sheet === null && V.view === 'asistente');
  return A.asisIr('presupuesto', P1);
}).then(function () {
  yoSoy();
  igual('un presupuesto', V.view + '|' + (V.volverA && V.volverA.label), 'presupuestoVer|Asistente');

  // ----------------------------------------------------------------- V37.9: hablarle y tenerlo en más sitios
  titulo('la ficha de la que se le habla');
  limpio(); V.view = 'clienteVer'; V.clienteVerId = C1;
  comprueba('en la ficha del cliente hay un acceso que lleva su id y su nombre', asisAquiHTML('cliente', C1, 'Marina Coll', true).indexOf('data-a="asisAbrir" data-k="cliente" data-id="' + C1 + '" data-n="Marina Coll"') > -1);
  comprueba('y la ficha lo pinta', vClienteVer().indexOf('data-a="asisAbrir" data-k="cliente" data-id="' + C1 + '"') > -1);
  comprueba('el nombre no puede romper la pantalla', asisAquiHTML('cliente', C1, '"><img src=x>', true).indexOf('<img src=x') < 0);   // (el único <img> que queda es el de la mascota)
  yoSoy('u2'); igual('quien no tiene asistente no ve el acceso', asisAquiHTML('cliente', C1, 'Marina Coll', true), ''); yoSoy();
  A.asisAbrir('cliente', C1, 'Marina Coll');
  igual('se abre sabiendo de quién se habla', V.view + '|' + JSON.stringify(V.asis.sobre) + '|' + V.asis.desde, 'asistente|{"tipo":"cliente","id":"' + C1 + '","nombre":"Marina Coll"}|clienteVer');
  var hs = vAsistente();
  comprueba('lo dice encima de la caja, con su aspa para quitarlo', /class="as-sobre"><span>Sobre este cliente:<\/span><b>Marina Coll<\/b><i data-a="asisSinSobre"/.test(hs));
  comprueba('y propone cosas de un cliente', /¿Qué se habló la última vez\?/.test(hs) && /Ponle una visita el…/.test(hs) && !/¿Qué citas hay mañana\?/.test(hs));
  V.asis.borrador = 'ponle una nota: llamar por la tarde';
  respuestas = [{ conversacion_id: 'conv-9', texto: 'Vale.', pendiente: null, hechos: [] }];
  return A.asisEnviar();
}).then(function () {
  yoSoy();
  igual('al servidor van el tipo y el id, nunca el nombre', JSON.stringify(pedidos[pedidos.length - 1]), '{"texto":"ponle una nota: llamar por la tarde","sobre":{"tipo":"cliente","id":"' + C1 + '"}}');
  A.asisSinSobre();
  comprueba('con el aspa se habla en general', V.asis.sobre === null && vAsistente().indexOf('as-sobre') < 0);
  A.asisCerrar(); V.view = 'agenda'; A.asisAbrir();
  comprueba('desde la cabecera o la barra se abre en general', V.asis.sobre === null);
  A.asisCerrar(); A.asisAbrir('cliente', 'c5', 'Uno sin id de verdad');
  comprueba('sin un id de verdad no se dice de quién se habla', V.asis.sobre === null && V.view === 'asistente');
  A.asisCerrar(); A.asisAbrir('empleado', C1, 'Otra cosa');
  comprueba('ni con un tipo que no es una ficha', V.asis.sobre === null);
  A.asisCerrar(); V.view = 'presupuestoVer'; A.asisAbrir('presupuesto', P1, 'Nº 2026/641 · Aerotermia');
  comprueba('abrirlo desde otra ficha no borra la conversación que había', V.asis.hilo.length === 2);
  A.asisNueva();
  igual('un presupuesto', V.asis.sobre.tipo + '|' + /Sobre este presupuesto:/.test(vAsistente()) + '|' + /¿Cómo va este presupuesto\?/.test(vAsistente()), 'presupuesto|true|true');
  V.view = 'asistente';
  return A.asisIr('cliente', C1);
}).then(function () {
  yoSoy(); A.volverA();
  comprueba('ir a una ficha desde el hilo y volver no cambia de qué se hablaba', V.view === 'asistente' && V.asis.sobre && V.asis.sobre.tipo === 'presupuesto');
  A.asisNueva();
  comprueba('ni empezar una conversación nueva', V.asis.sobre && V.asis.sobre.tipo === 'presupuesto');

  titulo('en la pantalla principal y en más sitios');
  limpio();
  comprueba('la barra del asistente, para Presupuestos', /class="as-barra"><div class="caja" data-a="asisAbrir">/.test(asisBarraHTML(false)) && /Pregunta o pide algo al asistente…/.test(asisBarraHTML(false)));
  comprueba('está en la Agenda, que es su pantalla principal', vAgenda().indexOf('class="as-barra"') > -1);
  V.view = 'clientes'; comprueba('y en la cabecera de Clientes, como en las demás (V38.4)', /class="as-boton" data-a="asisAbrir"/.test(vClientes()) && vClientes().indexOf('as-boton solo') < 0); V.view = 'agenda';
  V.view = 'agenda'; comprueba('donde está la barra no se repite el botón de la cabecera', marcaSysefen(false).indexOf('asisAbrir') < 0); V.view = 'tareas'; comprueba('en las demás pantallas sigue', marcaSysefen(false).indexOf('asisAbrir') > -1);
  yoSoy('u1'); comprueba('Administración la tiene en su portada', vHoyAdmin(yo()).indexOf('class="as-barra osc"') > -1);
  yoSoy('u2'); igual('un jefe de obra no la ve', asisBarraHTML(false), '');
  yoSoy();

  titulo('hablarle');
  limpio(); V.view = 'asistente';
  delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
  comprueba('donde el navegador no reconoce la voz no sale el micrófono', !asisVozHay() && vAsistente().indexOf('data-a="asisVoz"') < 0 && asisBarraHTML(false).indexOf('asisVozAbrir') < 0 && /placeholder="Escribe o dicta…"/.test(vAsistente()));
  A.asisVoz();
  comprueba('y si se intenta, lo dice y no pasa nada', !V.asis.oyendo && /no deja hablarle/.test(avisos.join('|')));
  window.webkitSpeechRecognition = function () { var yo2 = this; recs.push(this);
    this.start = function () { if (falloAlAbrir) throw new Error('no'); yo2.abierto = true; };
    this.stop = function () { yo2.parado = true; if (yo2.onend) yo2.onend(); };
    this.abort = function () { yo2.abortado = true; }; };
  comprueba('donde sí, sale en la caja y en la barra', asisVozHay() && /class="mic" data-a="asisVoz"/.test(vAsistente()) && /class="mic" data-a="asisVozAbrir"/.test(asisBarraHTML(false)) && /placeholder="Escribe o háblame…"/.test(vAsistente()));
  A.asisVoz();
  var r1 = recs[recs.length - 1];
  igual('al tocarlo se pone a escuchar, en español', r1.abierto + '|' + r1.lang + '|' + r1.interimResults + '|' + V.asis.oyendo, 'true|es-ES|true|true');
  comprueba('y se ve que escucha', /class="mic oye" data-a="asisVoz"/.test(vAsistente()) && /placeholder="Te escucho…"/.test(vAsistente()));
  r1.onresult({ results: [[{ transcript: 'qué citas ' }]] });
  igual('lo que va oyendo sale en la caja, sin mandarse', V.asis.borrador + '|' + pedidos.length, 'qué citas|0');
  r1.onresult({ results: [[{ transcript: 'qué citas hay ' }], [{ transcript: ' mañana' }]] });
  igual('y se va completando', V.asis.borrador, 'qué citas hay mañana');
  respuestas = [{ conversacion_id: 'conv-v', texto: 'Dos.', pendiente: null, hechos: [] }];
  r1.onend();
  return new Promise(function (ok) { setTimeout(ok, 0); });
}).then(function () {
  yoSoy();
  igual('al callar se manda solo, diciendo que fue de viva voz', JSON.stringify(pedidos[pedidos.length - 1]) + '|' + V.asis.oyendo, '{"texto":"qué citas hay mañana","voz":true}|false');
  igual('y llega la respuesta', V.asis.hilo.map(function (m) { return m.de; }).join(), 'yo,as');

  V.asis.borrador = 'apúntame';
  A.asisVoz(); var r2 = recs[recs.length - 1];
  r2.onresult({ results: [[{ transcript: 'llamar a Marina' }]] });
  igual('lo dicho se añade a lo que ya había escrito', V.asis.borrador, 'apúntame llamar a Marina');
  respuestas = [{ conversacion_id: 'conv-v', texto: 'Vale.', pendiente: null, hechos: [] }];
  A.asisVoz();
  comprueba('un segundo toque deja de escuchar', r2.parado === true);
  return new Promise(function (ok) { setTimeout(ok, 0); });
}).then(function () {
  yoSoy();
  igual('y manda lo dicho', pedidos[pedidos.length - 1].texto + '|' + pedidos[pedidos.length - 1].voz, 'apúntame llamar a Marina|true');

  var n0 = pedidos.length;
  A.asisVoz(); var r3 = recs[recs.length - 1];
  r3.onerror({ error: 'no-speech' }); r3.onend();
  igual('si no se dice nada, no se manda nada', (pedidos.length - n0) + '|' + V.asis.oyendo, '0|false');

  V.asis.pendiente = [{ titulo: 'Poner una cita', lineas: ['x'] }]; avisos = [];
  A.asisVoz(); var r4 = recs[recs.length - 1];
  r4.onresult({ results: [[{ transcript: ' Sí, confirmar. ' }]] }); r4.onend();
  comprueba('con una tarjeta delante, decir «confirmar» no confirma: sigue haciendo falta el botón', pedidos.length === n0 && V.asis.pendiente && V.asis.borrador === '' && /pulsa «Confirmar»/.test(avisos.join('|')));
  A.asisVoz(); var r5 = recs[recs.length - 1];
  r5.onresult({ results: [[{ transcript: 'cancela' }]] }); r5.onend();
  comprueba('ni «cancela» cancela', pedidos.length === n0 && !!V.asis.pendiente);
  respuestas = [{ conversacion_id: 'conv-v', texto: '', pendiente: [{ titulo: 'Poner una cita', lineas: ['a las 11'] }], hechos: [] }];
  A.asisVoz(); var r6 = recs[recs.length - 1];
  r6.onresult({ results: [[{ transcript: 'mejor a las once' }]] }); r6.onend();
  return new Promise(function (ok) { setTimeout(ok, 0); });
}).then(function () {
  yoSoy();
  igual('un cambio de viva voz sí se manda, como si se escribiera', pedidos[pedidos.length - 1].texto + '|' + V.asis.pendiente[0].lineas[0], 'mejor a las once|a las 11');
  V.asis.pendiente = null;

  var n1 = pedidos.length;
  A.asisVoz(); var r7 = recs[recs.length - 1];
  r7.onresult({ results: [[{ transcript: 'esto no debe salir' }]] });
  A.asisCerrar();
  r7.onend();
  comprueba('salir del asistente mientras escucha corta el micrófono y no manda nada', r7.abortado === true && pedidos.length === n1 && !V.asis.oyendo);

  V.view = 'asistente'; V.asis.borrador = '';
  A.asisVoz(); var r8 = recs[recs.length - 1];
  r8.onresult({ results: [[{ transcript: 'busca a Pons' }]] });
  respuestas = [{ conversacion_id: 'conv-v', texto: 'Aquí está.', pendiente: null, hechos: [] }];
  var pe = A.asisEnviar();
  r8.onend();
  return pe;
}).then(function () {
  yoSoy();
  var ult = pedidos[pedidos.length - 1];
  comprueba('si se le da a «Enviar» mientras escucha, se manda una sola vez y deja de escuchar', ult.texto === 'busca a Pons' && pedidos.filter(function (p) { return p.texto === 'busca a Pons'; }).length === 1 && recs[recs.length - 1].abortado === true);

  avisos = [];
  A.asisVoz(); var r9 = recs[recs.length - 1];
  r9.onerror({ error: 'not-allowed' }); r9.onend();
  comprueba('si el aparato niega el micrófono, se dice y el botón deja de salir', V.asis.sinVoz === true && /no está permitido/.test(avisos.join('|')) && vAsistente().indexOf('data-a="asisVoz"') < 0 && asisBarraHTML(false).indexOf('asisVozAbrir') < 0);
  V.asis.sinVoz = false; falloAlAbrir = true; avisos = [];
  A.asisVoz();
  comprueba('si el micrófono no abre, no se queda escuchando en falso', !V.asis.oyendo && /No se ha podido abrir el micrófono/.test(avisos.join('|')));
  falloAlAbrir = false;

  A.asisCerrar(); V.view = 'agenda';
  A.asisVozAbrir();
  comprueba('el micrófono de la barra abre el asistente y se pone a escuchar con el mismo toque', V.view === 'asistente' && V.asis.oyendo && recs[recs.length - 1].abierto === true && V.asis.sobre === null);
  A.asisCerrar();
  comprueba('con un presupuesto a medio modificar, ese micrófono también pregunta antes por los cambios', PRESU_EDIT_SALEN.indexOf('asisVozAbrir') > -1);
  delete window.webkitSpeechRecognition;
  V.user = null; V.view = 'login'; V.sheet = null; V.volverPila = []; V.volverA = null; V.presuVer = null;
  resultado();
}).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
})();
