/* La mascota del asistente (V38.3). Enzo, 21-12-2026: «Vamos a producción dentro de la app, en el asistente:
 * que sea el muñequito del logotipo y que esté dentro del chat también», con acciones «como escribiendo cuando
 * se escriba en el asistente». Aquí se prueba lo que pinta la app y qué acción toca en cada momento; el muñeco
 * en sí (mascota.js, 3D) solo se puede ver en un navegador. Nombres inventados. */
(function () {
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }, { id: 'u3', nombre: 'Pau', rol: 'operario', activo: true, empId: 'e3' }];
// Al arrancar, la app comprueba la sesión y, como aquí no hay, la cierra un instante después: se repone en cada paso.
var yoSoy = function (u) { V.user = { id: u || 'u0' }; empIdPorNombre = { Fabrizio: 'e0', Pau: 'e3' }; };
var limpio = function () { yoSoy(); V.sheet = null; V.view = 'asistente'; V.asis = { conv: null, hilo: [], pendiente: null, enviando: false, borrador: '', error: '', desde: null, sobre: null, oyendo: false, sinVoz: false }; };
var veces = function (t, trozo) { return t.split(trozo).length - 1; };
var C1 = '11111111-1111-4111-8111-111111111111';
V.agenda.cargado = true; V.agenda.clientes = []; V.agenda.citas = []; V.tareas.cargado = true; V.tareas.filas = [];

titulo('la cara del asistente en los botones es la mascota');
limpio(); V.view = 'presupuestos';
var b = asisBotonHTML(false);
comprueba('el botón de las cabeceras lleva la mascota y ya no la estrella', b.indexOf('mascota-icono.png') > -1 && b.indexOf('<svg') === -1);
comprueba('y es solo el muñequito, sin la palabra «Asistente» a la vista (V38.5)', />Asistente</.test(b) === false && /aria-label="Sysi, el asistente"><span class="as-masc"><img src="mascota-icono.png" alt=""><\/span><\/span>$/.test(b));
comprueba('el de las fichas también', asisAquiHTML('cliente', C1, 'Marina Coll', false).indexOf('<span class="as-masc"><img src="mascota-icono.png"') > -1);
V.view = 'agenda';
comprueba('en la barra de la pantalla principal va el hueco del muñeco que se mueve, con su imagen fija de entrada (V38.5)', asisBarraHTML(false).indexOf('<div class="as-vivo b" id="as-vivo"><img src="mascota-icono.png" alt=""></div><span>Pregunta o pide algo') > -1);
comprueba('ahí curiosea, no hace las acciones del chat', asisMascotaEnBarra() === 'curioso' && veces(vAgenda(), 'id="as-vivo"') === 1);
yoSoy('u3');
comprueba('quien no tiene asistente sigue sin ver nada', asisBotonHTML(false) === '' && asisBarraHTML(false) === '');

titulo('dentro del chat');
limpio();
var h = vAsistente();
comprueba('con el chat vacío sale grande, una sola vez, encima de su presentación', veces(h, 'id="as-vivo"') === 1 && h.indexOf('<div class="as-vivo" id="as-vivo"><img src="mascota.png"') > -1
  && h.indexOf('id="as-vivo"') < h.indexOf('class="as-hola"') && h.indexOf('id="as-vivo"') > h.indexOf('class="as-vacio"'));
V.asis.hilo = [{ de: 'yo', texto: '¿Qué tengo hoy?' }, { de: 'as', texto: 'Nada pendiente.' }];
h = vAsistente();
comprueba('con conversación pasa a la cabecera, en pequeño, y sigue siendo una sola', veces(h, 'id="as-vivo"') === 1 && h.indexOf('<div class="as-vivo p" id="as-vivo">') > -1 && h.indexOf('id="as-vivo"') < h.indexOf('id="as-hilo"'));
comprueba('cada respuesta del asistente lleva su cara al lado; lo que escribe la persona, no', veces(h, 'class="as-fila"') === 1
  && h.indexOf('<div class="as-fila"><span class="as-masc"><img src="mascota-icono.png" alt=""></span><div class="as-msg as">') > -1 && h.indexOf('<div class="as-msg yo">¿Qué tengo hoy?</div>') > -1);
V.asis.enviando = true;
comprueba('mientras contesta, los puntos también llevan la cara', veces(vAsistente(), 'class="as-fila"') === 2 && /<div class="as-fila"><span class="as-masc">.*?<\/span><div class="as-puntos">/.test(vAsistente()));

titulo('se llama Sysi y se presenta (V38.6)');
limpio();
h = vAsistente();
comprueba('al abrir el chat se presenta: «¡Hola! Soy Sysi. Pídeme lo que necesites.»', ASIS_NOMBRE === 'Sysi' && h.indexOf('<div class="as-hola">¡Hola! Soy Sysi.<br>Pídeme lo que necesites.</div>') > -1);
comprueba('el chat se titula con su nombre', h.indexOf('<div class="h1" style="margin-top:10px">Sysi</div>') > -1 && h.indexOf('>Asistente<') < 0);
V.asis.hilo = [{ de: 'yo', texto: 'Hola' }, { de: 'as', texto: 'Dime.' }];
comprueba('con la conversación empezada ya no se vuelve a presentar', vAsistente().indexOf('as-hola') < 0 && vAsistente().indexOf('>Sysi</div>') > -1);
V.view = 'agenda';
comprueba('la barra de la pantalla principal dice «Pregunta o pide algo a Sysi…»', asisBarraHTML(false).indexOf('<span>Pregunta o pide algo a Sysi…</span>') > -1);
V.view = 'presupuestos';
comprueba('y el muñequito de las cabeceras lleva su nombre para quien usa lector de pantalla', asisBotonHTML(false).indexOf('aria-label="Sysi, el asistente"') > -1);

titulo('qué hace la mascota en cada momento');
limpio();
comprueba('sin nada: descansa', asisMascotaEstado() === 'reposo');
V.asis.abierto = Date.now();
comprueba('recién abierto: saluda', asisMascotaEstado() === 'saludo');
V.asis.abierto = Date.now() - 6000;
comprueba('y a los pocos segundos deja de saludar', asisMascotaEstado() === 'reposo');
V.asis.abierto = Date.now(); V.asis.tecleo = Date.now();
comprueba('mientras se escribe: teclea (aunque acabe de abrirse)', asisMascotaEstado() === 'escribiendo');
V.asis.tecleo = Date.now() - 4000; V.asis.abierto = 0;
comprueba('al dejar de escribir vuelve a descansar', asisMascotaEstado() === 'reposo');
V.asis.tecleo = Date.now(); V.asis.enviando = true;
comprueba('esperando la respuesta: piensa', asisMascotaEstado() === 'pensando');
V.asis.oyendo = true;
comprueba('con el micrófono abierto: escucha, por delante de todo', asisMascotaEstado() === 'escuchando');

titulo('al abrir y al pintar');
limpio(); V.view = 'presupuestos'; V.asis.abierto = 0;
A.asisAbrir();
comprueba('abrir el asistente apunta el momento, para el saludo', V.view === 'asistente' && Date.now() - V.asis.abierto < 2000 && asisMascotaEstado() === 'saludo');
var antes = V.asis.abierto = Date.now() - 9000;
A.asisAbrir();
comprueba('abrirlo estando ya dentro no vuelve a saludar', V.asis.abierto === antes);
var fallo = null; try { asisMascotaPon(); asisTrasPintar(); } catch (e) { fallo = e; }
comprueba('sin hueco donde ponerla (o sin navegador) no falla ni carga nada', fallo === null && asisMasc === null && asisMascCarga === null);

V.user = null; V.view = 'login'; V.sheet = null;
resultado();
})();
