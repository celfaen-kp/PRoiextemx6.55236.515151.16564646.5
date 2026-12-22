/* Legalizaciones fotovoltaicas, encendidas otra vez (V38.1). Enzo, 21-12-2026: «la quiero de regreso tal
 * como estaba, con posibilidad de exportar y todo». Estuvieron apagadas de la V32.0 a la V38.0 con el
 * interruptor LEGALIZACIONES; aquí se comprueba que vuelven todas sus entradas y que la ficha tiene sus
 * dos documentos y el envío. Nombres inventados. */
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }, { id: 'u2', nombre: 'Admin', rol: 'admin', activo: true, empId: 'e2' },
  { id: 'u3', nombre: 'Jefe', rol: 'jefe', activo: true, empId: 'e3' }, { id: 'u4', nombre: 'Pau', rol: 'operario', activo: true, empId: 'e4' }, { id: 'u5', nombre: 'Pedro', rol: 'colaborador', activo: true, empId: 'e5' }];
// Al arrancar, la app comprueba la sesión y, como aquí no hay, la cierra un instante después: se repone en cada paso.
var yoSoy = function (id) { V.user = { id: id || 'u0' }; empIdPorNombre = { Fabrizio: 'e0', Admin: 'e2', Jefe: 'e3', Pau: 'e4', Pedro: 'e5' }; };
S.obras = [{ id: 'o1', numero: 7, titulo: 'Casa Can Prova', cliente: 'Familia Prova', dir: 'Camí de Prova 12', estado: 'en_curso', categorias: ['fv'] }];
S.partes = S.partes || []; S.fichajes = S.fichajes || [];
S.leg = { email_legalizaciones: 'legaliza@ejemplo.test', instalador_razon_social: 'Instalaciones de Prueba SL' };
var LEG = function (mas) { return Object.assign({ id: 'L1', obra_id: 'o1', cliente_id: null, estado: 'borrador', created_at: hoyISO() + 'T09:00:00Z', updated_at: hoyISO() + 'T10:00:00Z',
  obra: { id: 'o1', nombre: 'Casa Can Prova', cliente: 'Familia Prova' }, datos: { cliente_nombre: 'Clienta de Prueba', inst_direccion: 'Camí de Prova 12' } }, mas || {}); };
var creadas = [], guardadas = [], borradas = [], enviadas = [];
visitasDB = {
  listarLegalizaciones: function () { return Promise.resolve([LEG(), LEG({ id: 'L2', estado: 'enviada', enviada_a: 'legaliza@ejemplo.test', enviada_at: hoyISO() + 'T12:00:00Z' })]); },
  guardarLegalizacion: function (f) { if (f.id) { guardadas.push(JSON.parse(JSON.stringify(f))); return Promise.resolve(Object.assign(LEG({ id: f.id }), f, { updated_at: hoyISO() + 'T11:00:00Z' })); }
    creadas.push(JSON.parse(JSON.stringify(f))); return Promise.resolve(Object.assign(LEG({ id: 'L9' }), f)); },
  borrarLegalizacion: function (id) { borradas.push(id); return Promise.resolve(); },
  enviarLegalizacion: function (id, cert, datos) { enviadas.push([id, cert, datos]); return Promise.resolve({ para: 'legaliza@ejemplo.test', cc: [], carpeta: 'Casa Can Prova' }); },
  obtenerEmpresa: function () { return Promise.resolve(S.leg); },
};
var avisos = []; avisar = function (t) { avisos.push(String(t)); };

titulo('el interruptor y quién lo ve');
comprueba('está encendido', LEGALIZACIONES === true);
yoSoy('u0'); comprueba('presupuestos: sí', verLegalizaciones());
yoSoy('u3'); comprueba('jefe de obra: sí', verLegalizaciones());
yoSoy('u2'); comprueba('Administración: sí', verLegalizaciones());
yoSoy('u4'); comprueba('operario: no', !verLegalizaciones());
yoSoy('u5'); comprueba('colaborador: no', !verLegalizaciones());

titulo('las entradas');
yoSoy('u0');
// V38.7 (Enzo, 22-12-2026): «la pestaña Legalización la dejemos debajo de + Nueva en la sección de Obra».
comprueba('presupuestos: ya no es pestaña de la barra', nav('agenda').indexOf('data-v="legalizaciones"') < 0 && nav('agenda').indexOf('Legaliz.') < 0 && nav('agenda').indexOf('data-v="ajustes"') === -1);
comprueba('presupuestos: la barra sigue con Solar, Facturas y Obras', ['estudios', 'facturas', 'obras'].every(function (v) { return nav('agenda').indexOf('data-v="' + v + '"') > -1; }));
// V38.9 (Enzo, 22-12-2026): «abajo dejemos Solar y Facturas a la derecha y pasa Obra al medio».
comprueba('presupuestos: Obras va al medio, y Solar y Facturas a la derecha', (function () { var h = nav('agenda'), p = function (v) { return h.indexOf('data-v="' + v + '"'); }; return p('agenda') < p('clientes') && p('clientes') < p('presupuestos') && p('presupuestos') < p('obras') && p('obras') < p('estudios') && p('estudios') < p('facturas'); })());
V.view = 'obras';
comprueba('en Obras, el botón «Legalizaciones» debajo de «+ Nueva»', /data-a="nuevaObra"[^>]*>\+ Nueva<\/button>\s*<button class="pill" data-a="legDesdeObras"[^>]*>Legalizaciones<\/button>/.test(vObras()));
A.legDesdeObras();
igual('lleva a la lista', V.view, 'legalizaciones');
comprueba('que vuelve a Obras', vLegalizaciones().indexOf('data-a="ir" data-v="obras">‹ Obras') > -1);
comprueba('y dentro queda encendida la pestaña Obras', nav('legalizaciones').indexOf('class="on" data-a="ir" data-v="obras"') > -1 && nav('legalizacion').indexOf('class="on" data-a="ir" data-v="obras"') > -1);
yoSoy('u2'); V.view = 'obras';
comprueba('Administración: también lo tiene en Obras', vObras().indexOf('data-a="legDesdeObras"') > -1);
A.legDesdeObras();
comprueba('y vuelve a Obras si entró por ahí', vLegalizaciones().indexOf('‹ Obras') > -1 && nav('legalizaciones').indexOf('class="on" data-a="ir" data-v="obras"') > -1);
A.abrirLegalizaciones('ajustes');
comprueba('desde Ajustes sigue volviendo a Ajustes', vLegalizaciones().indexOf('‹ Ajustes') > -1 && vLegalizaciones().indexOf('‹ Obras') < 0);
yoSoy('u5'); V.view = 'obras';
comprueba('un colaborador no lo tiene', vObras().indexOf('legDesdeObras') < 0);
yoSoy('u4'); comprueba('ni un operario', vObras().indexOf('legDesdeObras') < 0);
V.legDesde = null; yoSoy('u0');
comprueba('las dos pantallas llevan la barra de navegación', VISTAS_CON_NAV.indexOf('legalizaciones') > -1 && VISTAS_CON_NAV.indexOf('legalizacion') > -1);
yoSoy('u5');
comprueba('colaborador: sin pestaña y sin tarjeta', nav('agenda').indexOf('legalizaciones') < 0 && vAjustes().indexOf('abrirLegalizaciones') < 0);
yoSoy('u3');
comprueba('jefe: Legalizaciones tiene su «‹ Perfil» para volver (ya no hay pestaña de Perfil, V38.5)', nav('legalizaciones').indexOf('data-v="ajustes"') === -1 && /class="volver" data-a="ir" data-v="ajustes">‹ Perfil</.test(vLegalizaciones()));
comprueba('jefe: tarjeta en su perfil, sin los datos fijos', vAjustes().indexOf('abrirLegalizaciones') > -1 && vAjustes().indexOf('legGuardarEmpresa') < 0);
V.obraId = 'o1'; V.view = 'obra';
comprueba('jefe: botón «Legalización fotovoltaica» en la ficha de la obra', /data-a="legNueva" data-id="o1"/.test(vObra()) && vObra().indexOf('Legalización fotovoltaica') > -1);
yoSoy('u4');
comprueba('operario: ni tarjeta ni botón en la obra', vAjustes().indexOf('abrirLegalizaciones') < 0 && vObra().indexOf('legNueva') < 0);
yoSoy('u2'); V.view = 'ajustes';
comprueba('Administración: tarjeta y datos fijos del instalador', vAjustes().indexOf('abrirLegalizaciones') > -1 && vAjustes().indexOf('Legalizaciones · datos fijos') > -1 && vAjustes().indexOf('legGuardarEmpresa') > -1 && vAjustes().indexOf('data-k="aparato_verificador"') > -1);

titulo('la lista');
yoSoy('u0'); V.view = 'agenda'; V.legLista = { cargado: false, cargando: false, error: null, filas: [] };
A.abrirLegalizaciones();
comprueba('la acción lleva a la lista', V.view === 'legalizaciones');
Promise.resolve().then(function () { return new Promise(function (ok) { setTimeout(ok, 0); }); }).then(function () {
  yoSoy('u0');
  igual('trae las de la base', V.legLista.filas.length + '|' + V.legLista.cargado, '2|true');
  var h = vLegalizaciones();
  comprueba('cada una con su estado y su cliente', h.indexOf('Borrador') > -1 && h.indexOf('Enviada') > -1 && h.indexOf('Clienta de Prueba') > -1);
  comprueba('con «+ Nueva» y a quién van', /data-a="legNueva"/.test(h) && h.indexOf('legaliza@ejemplo.test') > -1);

  titulo('una nueva, desde la lista y desde la obra');
  A.legNueva();
  comprueba('sin obra: pregunta de qué obra es', V.sheet && V.sheet.tipo === 'legObra');
  return A.legNueva('o1');
}).then(function () {
  yoSoy('u0');
  comprueba('se crea para esa obra, con lo que la obra ya sabe', creadas.length === 1 && creadas[0].obra_id === 'o1' && creadas[0].datos.cliente_nombre === 'Familia Prova' && creadas[0].datos.inst_direccion === 'Camí de Prova 12' && creadas[0].autor_id === 'e0');
  comprueba('y se abre su ficha', V.view === 'legalizacion' && V.legVer && V.legVer.id === 'L9' && V.sheet === null);

  titulo('la ficha: los datos, exportar y enviar');
  A.legAbrir(LEG());
  var f = vLegalizacion();
  comprueba('las seis secciones del Modelo 034', LEGAL_SECCIONES.length === 6 && LEGAL_SECCIONES.every(function (s) { return f.indexOf(s.titulo) > -1; }));
  comprueba('exportar: «Ver certificado» y «Ver hoja de datos»', /data-a="legVerCertificado"/.test(f) && /data-a="legVerDatos"/.test(f) && typeof A.legVerCertificado === 'function' && typeof A.legVerDatos === 'function');
  comprueba('y enviar a Drive y al correo de legalizaciones', /data-a="legEnviar"/.test(f) && f.indexOf('Enviar a Drive y a legalizaciones') > -1 && f.indexOf('08-Legalizaciones') > -1);
  comprueba('en borrador se puede borrar', /data-a="legBorrar"/.test(f));
  A.legPaso('verificacion'); A.legVerif();
  comprueba('con las medidas: los armónicos del orden 2 al 25, por fase', V.legVer.datos.verif_hecha === true && /data-k="verif_h2_l1"/.test(vLegalizacion()) && /data-k="verif_h25_l3"/.test(vLegalizacion()));
  A.legOpcion('inst_modalidad', 'sin_excedentes');
  igual('una opción se marca al tocarla', V.legVer.datos.inst_modalidad, 'sin_excedentes');
  A.legOpcion('inst_modalidad', 'sin_excedentes');
  igual('y se quita al tocarla otra vez', V.legVer.datos.inst_modalidad, '');
  return A.legEnviar();
}).then(function () {
  yoSoy('u0');
  comprueba('sin los datos imprescindibles no se envía, y dice cuáles faltan', enviadas.length === 0 && /^Falta: /.test(V.legErr || '') && V.legErr.indexOf('DNI / NIF') > -1 && V.legErr.indexOf('CUPS') > -1 && V.legErr.indexOf('Potencia de producción instalada (kW)') > -1);
  comprueba('lo que ya está no lo pide', V.legErr.indexOf('Nombre completo') < 0 && V.legErr.indexOf('Dirección del emplazamiento') < 0);
  A.legAbrir(LEG({ estado: 'enviada', enviada_a: 'legaliza@ejemplo.test' }));
  var e = vLegalizacion();
  comprueba('una enviada: no se borra, se puede volver a enviar y sus campos no se tocan', !/data-a="legBorrar"/.test(e) && e.indexOf('Volver a enviar') > -1 && e.indexOf('Enviada a legaliza@ejemplo.test') > -1);
  // la ficha se abre con la sección del cliente desplegada
  comprueba('ni cambiar el cliente', V.legPaso === 'cliente' && vLegalizacion().indexOf('legElegirCliente') < 0 && / readonly/.test(vLegalizacion()));
  A.legAbrir(LEG());
  comprueba('en un borrador sí: «Elegir de la lista o del CRM»', vLegalizacion().indexOf('legElegirCliente') > -1 && !/ readonly/.test(vLegalizacion()));

  titulo('la barra no se pierde (lección de la V37.8)');
  V.view = 'legalizaciones';
  comprueba('desde la lista se puede ir a cualquier otra pestaña', ['agenda', 'clientes', 'presupuestos', 'estudios', 'obras'].every(function (v) { return nav('legalizaciones').indexOf('data-v="' + v + '"') > -1; }));   // (al perfil, por la foto de la Agenda: V38.5)
  V.user = null; V.view = 'login'; V.sheet = null; V.legVer = null; V.legErr = null;
  resultado();
}).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
