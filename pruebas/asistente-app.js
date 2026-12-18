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
  V.user = null; V.view = 'login'; V.sheet = null; V.volverPila = []; V.volverA = null; V.presuVer = null;
  resultado();
}).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
})();
