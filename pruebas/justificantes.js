/* El certificado médico en la planilla de horas (Enzo, 4-12-2026: «quiero poder adjuntar
 * certificado médico en las planillas de horas, un + o algo al lado del día u horas, que
 * puedan adjuntarlo el mismo empleado o desde admin»).
 * Es un dato de salud: aquí se comprueba, sobre todo, quién lo ve y quién no. */
S.users = [{ id: 'u1', nombre: 'Toni', rol: 'operario', activo: true }, { id: 'u2', nombre: 'Jaime', rol: 'jefe', activo: true },
  { id: 'u3', nombre: 'Marga', rol: 'admin', activo: true }];
nombrePorEmpId = { e1: 'Toni', e2: 'Jaime', e3: 'Marga' }; empIdPorNombre = { Toni: 'e1', Jaime: 'e2', Marga: 'e3' };
S.obras = []; S.partes = []; S.fichajes = []; S.ausencias = []; S.festivos = [];
var MES = hoyISO().slice(0, 7), D5 = MES + '-05', D6 = MES + '-06';
var fila = function (x) { return Object.assign({ id: 'j1', empleado_id: 'e1', fecha: D5, ruta: 'e1/' + D5 + '/1-abc.pdf', nombre: 'Parte de baja.pdf', mime: 'application/pdf', bytes: 300000, es_imagen: false, subido_por: 'e1', creado_en: D5 + 'T09:30:00Z', visto_en: null }, x); };

titulo('lo que llega de la base');
var j = mapJustificanteDeDB(fila());
igual('de quién es', j.userId, 'u1');
comprueba('lo subió la propia persona', j.propio === true);
comprueba('y está sin ver', j.visto === null);
comprueba('el que sube Administración por ella no cuenta como propio', mapJustificanteDeDB(fila({ subido_por: 'e3' })).propio === false);
comprueba('ni el que se queda sin autor', mapJustificanteDeDB(fila({ subido_por: null })).propio === false);

titulo('qué se puede adjuntar');
igual('un PDF', justPega('baja.pdf', 'application/pdf', 300000), '');
igual('una foto', justPega('IMG_0012.JPG', 'image/jpeg', 6000000), '');
igual('una foto grande también: se reduce antes de subir', justPega('foto.heic', 'image/heic', 14 * 1048576), '');
igual('un PDF sin tipo, por la extensión', justPega('baja.PDF', '', 300000), '');
comprueba('un Word no', /foto o un PDF/.test(justPega('baja.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 3000)));
comprueba('algo que dice ser PDF por el nombre pero no por el tipo, tampoco', /foto o un PDF/.test(justPega('baja.pdf', 'text/html', 3000)));
comprueba('un PDF de más de 10 MB no', /10 MB/.test(justPega('baja.pdf', 'application/pdf', 11 * 1048576)));
comprueba('vacío, no', /vacío/.test(justPega('baja.pdf', 'application/pdf', 0)));

titulo('quién puede');
S.justificantes = [mapJustificanteDeDB(fila()), mapJustificanteDeDB(fila({ id: 'j2', fecha: D6, ruta: 'e1/' + D6 + '/2-def.jpg', nombre: 'Foto.jpg', es_imagen: true, subido_por: 'e3' })),
  mapJustificanteDeDB(fila({ id: 'j3', visto_en: D5 + 'T12:00:00Z' }))];
V.user = { id: 'u1' };
comprueba('la persona, en su planilla', puedeJustificar('u1'));
comprueba('pero no en la de otro', !puedeJustificar('u2'));
comprueba('borra lo que subió ella y nadie ha visto', justPuedeBorrar(S.justificantes[0]));
comprueba('no lo que subió Administración', !justPuedeBorrar(S.justificantes[1]));
comprueba('ni lo que Administración ya abrió', !justPuedeBorrar(S.justificantes[2]));
V.user = { id: 'u2' };
comprueba('un jefe de obra no entra en el de otro', !puedeJustificar('u1'));
comprueba('y sí en el suyo', puedeJustificar('u2'));
V.user = { id: 'u3' };
comprueba('Administración, en el de cualquiera', puedeJustificar('u1') && puedeJustificar('u2'));
comprueba('y borra cualquiera', S.justificantes.every(justPuedeBorrar));
igual('por ver: solo lo que subió la persona y nadie ha abierto', justPorVer('u1').map(function (x) { return x.id; }).join(), 'j1');
igual('de un día', justificantesDe('u1', D5).length + '/' + justificantesDe('u1', D6).length + '/' + justificantesDe('u2', D5).length, '2/1/0');

titulo('la planilla del empleado');
V.user = { id: 'u1' }; V.planEmp = 'u1'; V.planMes = MES; V.sheet = null;
var h = vPlanilla();
comprueba('cada día tiene su casilla', (h.match(/data-a="justAbrir"/g) || []).length === planillaMes('u1', MES).dias.length);
comprueba('con el clip donde hay algo', h.indexOf('data-a="justAbrir" data-fecha="' + D5 + '"') > 0 && h.split('data-fecha="' + D5 + '"')[1].slice(0, 400).indexOf('<svg') > 0);
comprueba('y el + donde no', h.split('data-fecha="' + MES + '-07"')[1].slice(0, 500).indexOf('>+</span>') > 0);
comprueba('le explica para qué es y quién lo ve', h.indexOf('Solo lo veis tú y Administración') > 0);
comprueba('sigue sin poder tocar sus horas', h.indexOf('data-a="planDia"') < 0);
A.justAbrir(D5);
igual('al tocar se abre la hoja de ese día', V.sheet && V.sheet.tipo + ' ' + V.sheet.userId + ' ' + V.sheet.fecha, 'justificantes u1 ' + D5);
var hoja = sheet();
comprueba('con lo adjunto', hoja.indexOf('Parte de baja.pdf') > 0 && hoja.indexOf('Lo subiste tú') > 0);
comprueba('dice si Administración lo ha visto', hoja.indexOf('Administración aún no lo ha visto') > 0 && hoja.indexOf('visto por Administración') > 0);
igual('un solo «Borrar»: el que aún no han visto', (hoja.match(/data-a="justBorrar"/g) || []).length, 1);
comprueba('y el botón de adjuntar', hoja.indexOf('data-a="justAdjuntar"') > 0 && hoja.indexOf('+ Adjuntar foto o PDF') > 0);
A.justCerrar();
igual('cerrar la quita', V.sheet, null);
V.planEmp = 'u2'; A.justAbrir(D5);
igual('no se abre la de otro aunque se intente', V.sheet, null);

titulo('Administración');
V.user = { id: 'u3' }; V.planEmp = 'u1'; V.sheet = null;
h = vPlanilla();
comprueba('ve el aviso de que hay uno por ver, con su día', h.indexOf('Un certificado médico por ver') > 0);
comprueba('el día sigue abriendo la corrección de horas', h.indexOf('data-a="planDia" data-fecha="' + D5 + '"') > 0);
comprueba('y la casilla va aparte', h.indexOf('data-a="justAbrir" data-fecha="' + D6 + '"') > 0);
V.view = 'empleados';
comprueba('en la lista de empleados sale quién tiene uno por ver', vEmpleados().indexOf('Certificado médico por ver') > 0);
A.planDia(D5); hoja = sheet();
comprueba('la hoja del día lo enseña', hoja.indexOf('Certificado médico') > 0 && hoja.indexOf('Hay 2 adjuntos a este día.') > 0);
A.justAbrir(D5);
comprueba('desde ahí se abre', V.sheet.tipo === 'justificantes' && V.sheet.vuelve === true && V.sheet.userId === 'u1');
hoja = sheet();
comprueba('con el nombre de la persona', hoja.indexOf('Toni · ') > 0 && hoja.indexOf('Lo subió Toni') > 0 && hoja.indexOf('Solo lo ven Toni y Administración.') > 0);
igual('puede borrar los dos', (hoja.match(/data-a="justBorrar"/g) || []).length, 2);
A.justCerrar();
igual('al cerrar vuelve a la hoja del día', V.sheet && V.sheet.tipo + ' ' + V.sheet.fecha, 'diaFichajes ' + D5);
S.justificantes = []; V.sheet = null;
comprueba('sin nada por ver, sin aviso', vPlanilla().indexOf('por ver') < 0 && vEmpleados().indexOf('por ver') < 0);

titulo('los mensajes');
comprueba('si falta la tabla, dice qué SQL', /etapa143/.test(mensajeJustificante(new Error('relation "public.justificantes" does not exist'))));
comprueba('ya visto: no se borra', /ya lo ha visto/.test(mensajeJustificante(new Error('NO_BORRABLE'))));
comprueba('un tipo que el almacén no admite', /foto o un PDF/.test(mensajeJustificante(new Error('mime type image/heic is not supported'))));
comprueba('sin permiso', /No tienes permiso/.test(mensajeJustificante(new Error('new row violates row-level security policy'))));

titulo('los permisos, en la base');
var sql = read(RUTA_TMP + '/etapa143.sql');
comprueba('el almacén es privado, de fotos y PDF, 10 MB', /values \('justificantes', 'justificantes', false, 10485760, array\['image\/jpeg', 'image\/png', 'image\/webp', 'application\/pdf'\]\)/.test(sql));
var pol = function (n) { var m = sql.match(new RegExp('create policy ' + n + ' on [^;]+;')); return m ? m[0] : ''; };
comprueba('ver: la persona y Administración', /using \(public\.es_admin\(\) or empleado_id = public\.empleado_id_actual\(\)\)/.test(pol('justificantes_select')));
comprueba('nada de jefes: en todo el SQL no se concede nada a es_jefe', sql.replace(/^--.*$/gm, '').indexOf('es_jefe') < 0);
comprueba('subir: a lo suyo, firmando con su nombre y sin nacer visto', /es_admin\(\) or empleado_id = public\.empleado_id_actual\(\)\)\s+and subido_por = public\.empleado_id_actual\(\)\s+and visto_en is null/.test(pol('justificantes_insert')));
comprueba('marcar como visto: solo Administración', /using \(public\.es_admin\(\)\) with check \(public\.es_admin\(\)\)/.test(pol('justificantes_update')));
comprueba('borrar: Administración, o la persona lo suyo sin ver', /subido_por = public\.empleado_id_actual\(\) and visto_en is null/.test(pol('justificantes_delete')));
['select', 'insert', 'delete'].forEach(function (c) {
  comprueba('los archivos (' + c + '): cada uno en su carpeta', /bucket_id = 'justificantes'\s+and \(public\.es_admin\(\)\s+or \(?\(storage\.foldername\(name\)\)\[1\] = public\.empleado_id_actual\(\)::text/.test(pol('justificantes_archivos_' + c)));
});
comprueba('la fila solo apunta a la carpeta de esa persona', sql.indexOf("check (ruta like empleado_id::text || '/%')") > 0);
var db = read(RUTA_TMP + '/supabase-db.js');
comprueba('la app guarda en <empleado>/<fecha>/…', db.indexOf('const ruta = `${empleadoId}/${fecha}/${Date.now()}') > 0);
comprueba('si el servidor no deja borrar la fila, el archivo no se toca', db.indexOf("if (!data || !data.length) throw new Error('NO_BORRABLE');") > 0 && db.indexOf("throw new Error('NO_BORRABLE');") < db.indexOf('storage.from(BUCKET_JUST).remove([ruta]);\n  return true;'));
comprueba('el enlace para verlo caduca en diez minutos', db.indexOf('urlJustificante(ruta, segundos = 600)') > 0);

titulo('y que esté enganchado');
var app = read(RUTA_TMP + '/app.js');
['justAbrir', 'justCerrar', 'justAdjuntar', 'justVer', 'justBorrar'].forEach(function (a) { comprueba(a, app.indexOf("if (a === '" + a + "')") > 0); });
comprueba('no se guarda en el móvil', app.indexOf('ausencias: [], justificantes: [], festivos: []') > 0);
comprueba('a la gente de obra le toca: el cartel de actualizar no espera a las 18:00', JSON.parse(read(RUTA_TMP + '/version.json')).obra === JSON.parse(read(RUTA_TMP + '/version.json')).version || cmpVersion(JSON.parse(read(RUTA_TMP + '/version.json')).obra, '36.1') >= 0);

resultado();
