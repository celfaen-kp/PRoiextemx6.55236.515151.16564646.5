/* Los correos de la cita en el idioma del cliente (V39.3). Enzo, 23-12-2026: «quiero enviar los correos de las
 * citas en otros idiomas; las modificaciones y la cancelación deben ir en el idioma en que se envió el primero…
 * y a los técnicos, que nos lleguen en español». El idioma se guarda en la cita (citas.idioma, sql/etapa156).
 * Aquí: los textos del servidor (el trozo PURO de recordatorio-citas y el de cita-ics, cargados tal cual) y el
 * formulario de la app. Nombres y direcciones inventados. */
(function () {
var fnR = read(RUTA_TMP + '/recordatorio-citas.ts'), fnI = read(RUTA_TMP + '/cita-ics.ts'), sql = read(RUTA_TMP + '/etapa156.sql');
var trozo = function (t, marca) { var a = t.indexOf('// --- PURO: inicio (' + marca + ')'), b = t.indexOf('// --- PURO: fin (' + marca + ')'); return a > -1 && b > a ? t.slice(a, b).replace(/: any\b/g, '') : ''; };
var C = new Function(trozo(fnR, 'idioma de la cita') + '\n return { IDIOMAS: IDIOMAS_CITA, NOMBRE: NOMBRE_IDIOMA_CITA, TXT: TXT_CITA, idioma: idiomaCita, mayus: mayusCita, categorias: categoriasCita,' +
  ' motivo: motivoCita, dia: diaLargoCita, cuando: cuandoCita, cuandoCorto: cuandoCortoCita, duracion: duracionCita, asunto: asuntoCitaCliente, texto: textoCitaCliente, pie: pieCita };')();
var I = new Function(trozo(fnI, 'idioma del calendario') + '\n return { IDIOMAS: ICS_IDIOMAS, TXT: ICS_TXT, idioma: icsIdioma, categorias: icsCategorias, cliente: icsCliente };')();
var TEL = '+34 600 000 000';
var MIE = '2026-09-16T08:00:00Z';   // miércoles 16 de septiembre, 10:00 en Mallorca
var ABR = '2027-04-01T08:00:00Z';   // jueves 1 de abril

titulo('qué idioma lleva la cita');
igual('los cuatro del presupuesto', C.IDIOMAS.join(','), 'es,en,ca,de');
igual('uno que no existe, español', C.idioma('fr'), 'es');
igual('sin idioma (las citas de antes, el enlace de reserva), español', [C.idioma(null), C.idioma(undefined), C.idioma('')].join(','), 'es,es,es');
igual('con mayúsculas o espacios, vale', C.idioma(' EN '), 'en');
comprueba('la columna nace en español y solo admite los cuatro', /add column if not exists idioma text not null default 'es'/.test(sql) && sql.indexOf("check (idioma in ('es', 'en', 'ca', 'de'))") > -1);
comprueba('el SQL no toca ninguna cita', !/\bupdate\s+public\.citas\b|\bdelete\b/i.test(sql));

titulo('el día y la hora, escritos en cada idioma');
igual('español, como salía', C.dia(MIE, 'es'), 'miércoles, 16 de septiembre');
igual('igual que lo que daba el servidor', C.dia(MIE, 'es'), new Date(MIE).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' }));
igual('inglés', C.dia(MIE, 'en'), 'Wednesday 16 September');
igual('catalán', C.dia(MIE, 'ca'), 'dimecres, 16 de setembre');
igual('catalán, con el mes apostrofado', C.dia(ABR, 'ca'), "dijous, 1 d'abril");
igual('alemán', C.dia(MIE, 'de'), 'Mittwoch, 16. September');
igual('el día es el de Mallorca, no el de Londres', C.dia('2026-09-16T22:30:00Z', 'en'), 'Thursday 17 September');
var AHORA = new Date('2026-09-15T10:00:00Z');
igual('hoy', ['es', 'en', 'ca', 'de'].map(function (k) { return C.cuando('2026-09-15T15:00:00Z', AHORA, k); }).join('|'), 'hoy|today|avui|heute');
igual('mañana, con su día', C.cuando(MIE, AHORA, 'de'), 'morgen, Mittwoch, 16. September');
igual('en el asunto, solo «mañana»', ['es', 'en', 'ca', 'de'].map(function (k) { return C.cuandoCorto(MIE, AHORA, k); }).join('|'), 'mañana|tomorrow|demà|morgen');
igual('y más adelante, el día', C.cuandoCorto('2026-09-18T08:00:00Z', AHORA, 'en'), 'Friday 18 September');
igual('la duración en español, como salía', [60, 120, 90, 45].map(function (m) { return C.duracion(m, 'es'); }).join('|'), '1 hora|2 horas|1 h 30 min|45 minutos');
igual('en inglés', [60, 120, 90, 45].map(function (m) { return C.duracion(m, 'en'); }).join('|'), '1 hour|2 hours|1 h 30 min|45 minutes');
igual('en catalán', [60, 120, 45].map(function (m) { return C.duracion(m, 'ca'); }).join('|'), '1 hora|2 hores|45 minuts');
igual('en alemán', [60, 120, 90, 45].map(function (m) { return C.duracion(m, 'de'); }).join('|'), '1 Stunde|2 Stunden|1 Std. 30 Min.|45 Minuten');

titulo('el motivo');
igual('español, como salía', C.motivo(['solar', 'aire_acondicionado'], 'es'), 'instalación de paneles solares y aire acondicionado');
igual('tres categorías', C.motivo(['aerotermia', 'solar', 'electricidad'], 'es'), 'instalación de aerotermia, paneles solares y electricidad');
igual('inglés', C.motivo(['solar', 'aire_acondicionado'], 'en'), 'installation of solar panels and air conditioning');
igual('catalán', C.motivo(['solar', 'electricidad'], 'ca'), 'instal·lació de plaques solars i electricitat');
igual('catalán, apostrofado', C.motivo(['aerotermia'], 'ca'), "instal·lació d'aerotèrmia");
igual('alemán', C.motivo(['solar', 'aire_acondicionado'], 'de'), 'Photovoltaik und Klimaanlage');
igual('sin categorías, no hay motivo', C.motivo([], 'en') + '|' + C.motivo(null, 'de'), '|');
igual('una categoría que no está en la lista sale tal cual', C.motivo(['otra'], 'en'), 'installation of otra');

titulo('en español, el correo dice lo mismo que decía');
var X = { nombre: 'Marina Coll', motivo: C.motivo(['solar'], 'es'), dia: 'Miércoles, 16 de septiembre', hora: '10:00', donde: 'Carrer de la Lluna 3, Sóller', tecnico: 'Fabrizio', tel: TEL, pie: C.pie('es', true) };
igual('el asunto de la confirmación', C.asunto('es', 'nueva', { motivo: X.motivo, cuando: X.dia, hora: '10:00' }), 'Cita confirmada para la instalación de paneles solares · Miércoles, 16 de septiembre a las 10:00');
igual('el del cambio', C.asunto('es', 'cambio', { motivo: X.motivo, cuando: 'mañana', hora: '10:00' }), 'Cambio de cita para la instalación de paneles solares · mañana a las 10:00');
igual('el de la anulación, sin el motivo', C.asunto('es', 'anulada', { motivo: X.motivo, cuando: X.dia, hora: '10:00' }), 'Cita anulada · Miércoles, 16 de septiembre a las 10:00');
igual('el del recordatorio', C.asunto('es', 'recordatorio', { motivo: X.motivo, cuando: 'mañana', hora: '10:00' }), 'Su cita para la instalación de paneles solares · mañana a las 10:00');
igual('y sin motivo', C.asunto('es', 'recordatorio', { motivo: '', cuando: 'hoy', hora: '10:00' }), 'Recordatorio de su cita con Sysefen · hoy a las 10:00');
igual('la confirmación', C.texto('es', 'nueva', X),
  'Hola Marina Coll:\n\nHemos agendado su cita para la instalación de paneles solares: Miércoles, 16 de septiembre, a las 10:00, en Carrer de la Lluna 3, Sóller.\nLe atenderá Fabrizio.\n\n' +
  'Le enviaremos un recordatorio el día antes.\nSi usted lo desea, puede cambiar su cita contactando con nosotros en el ' + TEL + '.\n\nUn saludo,\nSysefen · Eficiencia Energética\n\n(Si necesita cualquier cosa, puede responder a este correo.)');
igual('el cambio', C.texto('es', 'cambio', Object.assign({}, X, { antesDia: 'Lunes, 14 de septiembre', antesHora: '09:00' })),
  'Hola Marina Coll:\n\nLe informamos de que su cita para la instalación de paneles solares ha cambiado de día y hora.\nAntes era: Lunes, 14 de septiembre, a las 09:00.\n' +
  'Queda así: Miércoles, 16 de septiembre, a las 10:00, en Carrer de la Lluna 3, Sóller.\nLe atenderá Fabrizio.\n\nSi usted lo desea, puede cambiar su cita contactando con nosotros en el ' + TEL + '.\n\n' +
  'Un saludo,\nSysefen · Eficiencia Energética\n\n(Si necesita cualquier cosa, puede responder a este correo.)');
igual('la anulación', C.texto('es', 'anulada', Object.assign({}, X, { motivo: '', pie: C.pie('es', false) })),
  'Hola Marina Coll:\n\nLe informamos de que su cita con Sysefen del Miércoles, 16 de septiembre a las 10:00 ha quedado anulada. Disculpe las molestias.\n\n' +
  'Si desea concertar una nueva cita, puede llamarnos al ' + TEL + '.\n\nUn saludo,\nSysefen · Eficiencia Energética\n\n(Este correo se envía automáticamente. Por favor, no responda a esta dirección.)');
igual('el recordatorio, sin dirección ni quien va', C.texto('es', 'recordatorio', Object.assign({}, X, { dia: 'mañana, miércoles, 16 de septiembre', donde: '', tecnico: '' })),
  'Hola Marina Coll:\n\nLe recordamos su cita para la instalación de paneles solares: mañana, miércoles, 16 de septiembre, a las 10:00.\n\n' +
  'Si usted lo desea, puede cambiar su cita contactando con nosotros en el ' + TEL + '.\n\nUn saludo,\nSysefen · Eficiencia Energética\n\n(Si necesita cualquier cosa, puede responder a este correo.)');

titulo('en los otros idiomas');
var en = function (tipo, mas) { return C.texto('en', tipo, Object.assign({ nombre: 'John Smith', motivo: C.motivo(['solar'], 'en'), dia: C.mayus(C.dia(MIE, 'en')), hora: '10:00', donde: 'Carrer de la Lluna 3, Sóller', tecnico: 'Fabrizio', tel: TEL, pie: C.pie('en', true) }, mas || {})); };
igual('la confirmación en inglés', en('nueva'),
  'Hello John Smith,\n\nWe have scheduled your appointment for the installation of solar panels: Wednesday 16 September at 10:00, at Carrer de la Lluna 3, Sóller.\nFabrizio will be assisting you.\n\n' +
  'We will send you a reminder the day before.\nIf you wish, you can change your appointment by contacting us on ' + TEL + '.\n\nKind regards,\nSysefen · Eficiencia Energética\n\n(If you need anything, you can reply to this email.)');
igual('el asunto en inglés', C.asunto('en', 'nueva', { motivo: C.motivo(['solar'], 'en'), cuando: 'Wednesday 16 September', hora: '10:00' }), 'Appointment confirmed for the installation of solar panels · Wednesday 16 September at 10:00');
igual('el asunto en alemán', C.asunto('de', 'cambio', { motivo: C.motivo(['solar'], 'de'), cuando: 'morgen', hora: '10:00' }), 'Terminänderung: Photovoltaik · morgen um 10:00 Uhr');
igual('el asunto en catalán', C.asunto('ca', 'anulada', { motivo: C.motivo(['solar'], 'ca'), cuando: 'Dimecres, 16 de setembre', hora: '10:00' }), 'Cita anul·lada · Dimecres, 16 de setembre a les 10:00');
var espanol = /\b(Hola|cita|Le |usted|saludo|mañana|día|anulada|recordatorio|atenderá)\b/;
['nueva', 'cambio', 'anulada', 'recordatorio'].forEach(function (tipo) {
  ['en', 'de'].forEach(function (k) {
    var t = C.texto(k, tipo, { nombre: 'Anna', motivo: C.motivo(['solar', 'aerotermia'], k), dia: C.mayus(C.dia(MIE, k)), hora: '10:00', donde: 'Palma', tecnico: 'Fabrizio', antesDia: C.mayus(C.dia(ABR, k)), antesHora: '09:00', tel: TEL, pie: C.pie(k, true) });
    comprueba(tipo + ' en ' + k + ': no queda nada en español', !espanol.test(t.replace('Sysefen · Eficiencia Energética', '')) && t.indexOf('undefined') < 0 && t.indexOf(TEL) > -1);
    comprueba(tipo + ' en ' + k + ': el asunto tampoco', !espanol.test(C.asunto(k, tipo, { motivo: C.motivo(['solar'], k), cuando: C.cuandoCorto(MIE, AHORA, k), hora: '10:00' })));
  });
  var c = C.texto('ca', tipo, { nombre: 'Aina', motivo: C.motivo(['solar'], 'ca'), dia: C.mayus(C.dia(MIE, 'ca')), hora: '10:00', donde: 'Palma', tecnico: 'Fabrizio', antesDia: 'Dijous, 1 d\'abril', antesHora: '09:00', tel: TEL, pie: C.pie('ca', true) });
  comprueba(tipo + ' en catalán: va de «vostè» y sin castellano', /seva cita/.test(c) && !/\b(usted|Le |saludo|mañana|día|atenderá|Queda así)\b/.test(c) && c.indexOf('undefined') < 0);
});
comprueba('el cambio en alemán dice la fecha de antes y la nueva', /Bisher: Donnerstag, 1\. April, um 09:00 Uhr\.\nNeu: Mittwoch, 16\. September, um 10:00 Uhr, Palma\./.test(C.texto('de', 'cambio', { nombre: 'Anna', motivo: '', dia: 'Mittwoch, 16. September', hora: '10:00', donde: 'Palma', antesDia: 'Donnerstag, 1. April', antesHora: '09:00', tel: TEL, pie: '' })));
comprueba('cada idioma tiene todos los textos del español', C.IDIOMAS.every(function (k) { return Object.keys(C.TXT.es).every(function (c) { return typeof C.TXT[k][c] === typeof C.TXT.es[c]; }); }));
comprueba('y ninguno se ha quedado igual que el español por descuido', ['en', 'ca', 'de'].every(function (k) { return ['tRecordaremos', 'pieResponda', 'pieNoResponda', 'bAnadir', 'bQuitar', 'cNueva', 'cCambiar', 'lDuracion', 'suCita'].every(function (c) { return C.TXT[k][c] !== C.TXT.es[c]; }); }));
igual('el pie, según haya buzón al que contestar', C.pie('en', true) + '|' + C.pie('en', false), 'If you need anything, you can reply to this email.|This email is sent automatically. Please do not reply to this address.');

titulo('el servidor lee el idioma de la cita');
var unaCita = fnR.slice(fnR.indexOf('const avisarDeUnaCita = async'), fnR.indexOf('// La planificación de mañana') > -1 ? fnR.indexOf('// La planificación de mañana') : fnR.length);
comprueba('la confirmación, el cambio y la anulación salen en el idioma guardado', unaCita.indexOf('const idi = idiomaCita(c.idioma);') > -1 && unaCita.indexOf('asuntoCitaCliente(idi, tipo,') > -1 && unaCita.indexOf('textoCitaCliente(idi, tipo,') > -1);
comprueba('y el correo con formato, también', unaCita.indexOf('html: correoClienteHTML({\n          idioma: idi,') > -1);
var dia24 = fnR.slice(fnR.lastIndexOf("const aClientes = citas.filter"));
comprueba('el recordatorio del día antes lee el idioma de cada cita', fnR.indexOf('poblacion, cambio_desde, idioma,') > -1 && dia24.indexOf('const idi = idiomaCita(c.idioma);') > -1 && dia24.indexOf("asuntoCitaCliente(idi, tipoCli,") > -1);
comprueba('el correo con formato usa los textos del idioma', fnR.indexOf('const T = TXT_CITA[idiomaCita(d.idioma)];') > -1 && fnR.indexOf('<html lang="${idiomaCita(idioma)}">') > -1);
comprueba('no queda ningún texto fijo en español en el correo del cliente', (function () {
  var a = fnR.indexOf('function correoClienteHTML'), b = fnR.indexOf(' * Correo a quien va.');
  return a > -1 && b > a && !/Hola|Le informamos|Le recordamos|Hemos agendado|Dirección|Añadir a mi calendario|Antes era/.test(fnR.slice(a, b));
})());
comprueba('el pie depende de si hay buzón y del idioma', fnR.indexOf('hayBuzonCli = !!buzonCli;') > -1 && fnR.indexOf('pie: escHtml(pieCita(d.idioma, hayBuzonCli))') > -1);

titulo('a quien va, en español');
comprueba('el asunto del técnico sigue en español', unaCita.indexOf("'Cita anulada' : tipo === 'cambio' ? 'Cita cambiada' : 'Cita nueva'") > -1);
comprueba('y su texto', unaCita.indexOf("'Se ha anulado esta cita. Ya no tienes que ir.") > -1 && unaCita.indexOf("'Se te ha asignado una cita nueva:") > -1);
comprueba('el motivo del técnico no pasa por el idioma del cliente', unaCita.indexOf("const motivoU = c.categorias?.length ? 'instalación de ' + listaCategorias(c.categorias) : '';") > -1 && unaCita.indexOf('motivo: mayus(motivoU),') > -1);
comprueba('se le dice en qué idioma recibe los correos el cliente', unaCita.indexOf("idi !== 'es' ? `\\n  El cliente recibe los correos en ${NOMBRE_IDIOMA_CITA[idi]}.` : ''") > -1 && unaCita.indexOf("idiomaCliente: idi !== 'es' ? NOMBRE_IDIOMA_CITA[idi] : ''") > -1);
igual('con su nombre en español', C.IDIOMAS.map(function (k) { return C.NOMBRE[k]; }).join(','), 'español,inglés,catalán,alemán');
comprueba('el recordatorio a los técnicos no cambia', dia24.indexOf('`Hola ${t.nombre}, ${t.citas.length === 1 ? \'tienes esta cita\' : \'tienes estas citas\'} en las próximas horas:') > -1);

titulo('el calendario del cliente');
igual('los mismos idiomas en las dos funciones', I.IDIOMAS.join(','), C.IDIOMAS.join(','));
comprueba('y las mismas categorías, palabra por palabra', C.IDIOMAS.every(function (k) { return JSON.stringify(I.TXT[k].cats) === JSON.stringify(C.TXT[k].cats) && I.TXT[k].y === C.TXT[k].y; }));
igual('en español, como salía', JSON.stringify(I.cliente('es', ['solar', 'electricidad'], 'Fabrizio', TEL)), JSON.stringify({ titulo: 'Visita de Sysefen · Paneles solares y electricidad', detalle: 'Paneles solares y electricidad\nLe atenderá Fabrizio\nSysefen · ' + TEL }));
igual('en inglés', JSON.stringify(I.cliente('en', ['solar'], 'Fabrizio', TEL)), JSON.stringify({ titulo: 'Sysefen visit · Solar panels', detalle: 'Solar panels\nFabrizio will be assisting you\nSysefen · ' + TEL }));
igual('en alemán, sin categorías ni quien va', JSON.stringify(I.cliente('de', [], '', TEL)), JSON.stringify({ titulo: 'Besuch von Sysefen', detalle: 'Sysefen · ' + TEL }));
igual('sin idioma, español', I.cliente(null, ['solar'], '', TEL).titulo, 'Visita de Sysefen · Paneles solares');
comprueba('la del cliente usa el idioma de la cita y la de quien va no', fnI.indexOf('nota, estado, idioma,') > -1 && fnI.indexOf('const delCliente = icsCliente(c.idioma, c.categorias,') > -1 && fnI.indexOf(": delCliente.titulo;") > -1 &&
  fnI.indexOf("? (anulada ? 'ANULADA · ' : '') + (limpio(c.cliente?.nombre) || 'Cliente') + (motivo ? ' · ' + mayus(motivo) : '')") > -1);

titulo('la app: el idioma se elige al poner la cita');
S.users = [{ id: 'u0', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e0' }];
var yoSoy = function () { V.user = { id: 'u0' }; empIdPorNombre = { Fabrizio: 'e0' }; };
yoSoy();
var C1 = '11111111-1111-4111-8111-111111111111', C2 = '22222222-2222-4222-8222-222222222222', X1 = '44444444-4444-4444-8444-444444444444', X2 = '55555555-5555-4555-8555-555555555555';
V.agenda.cargado = true;
V.agenda.clientes = [{ id: C1, nombre: 'Marina Coll', poblacion: 'Sóller', citas: [], visitas: [], presupuestos: [] }, { id: C2, nombre: 'John Smith', poblacion: 'Palma', citas: [], visitas: [], presupuestos: [] }];
V.agenda.citas = [
  { id: X1, cliente_id: C2, inicio: '2026-09-01T08:00:00Z', duracion_min: 60, estado: 'visitada', categorias: [], idioma: 'es', created_at: '2026-08-20T08:00:00Z' },
  { id: X2, cliente_id: C2, inicio: '2026-12-28T09:00:00Z', duracion_min: 60, estado: 'pendiente', categorias: ['solar'], idioma: 'en', created_at: '2026-12-20T08:00:00Z', cliente: { id: C2, nombre: 'John Smith' } },
];
agNuevaCita(C1);
igual('un cliente sin citas empieza en español', V.citaDraft && V.citaDraft.idioma, 'es');
yoSoy();
var h = vCitaNueva();
comprueba('el formulario ofrece los cuatro idiomas', ['es', 'en', 'ca', 'de'].every(function (k) { return h.indexOf('data-a="ag_citaIdioma" data-k="' + k + '"') > -1; }) && h.indexOf('Idioma de los correos al cliente') > -1);
comprueba('con el español marcado', /class="chip sel" data-a="ag_citaIdioma" data-k="es"/.test(h) && !/class="chip sel" data-a="ag_citaIdioma" data-k="en"/.test(h));
comprueba('y dice que a quien va le llega en español', h.indexOf('A quien va, siempre en español.') > -1);
agNuevaCita(C2);
igual('a quien ya se le escribió en inglés, se le sigue en inglés (su última cita)', V.citaDraft && V.citaDraft.idioma, 'en');
yoSoy();
agEditarCita(X2);
igual('al cambiar una cita, se queda el idioma con que se mandó', V.citaDraft && V.citaDraft.idioma, 'en');
yoSoy();
comprueba('y sale marcado en el formulario', /class="chip sel" data-a="ag_citaIdioma" data-k="en"/.test(vCitaNueva()));
var guardadas = [], dbAntes = visitasDB;
visitasDB = new Proxy({}, { get: function (t, k) { return k === 'guardarCita' ? function (f) { guardadas.push(f); return Promise.resolve(Object.assign({ id: X2 }, f)); } : function () { return Promise.resolve(); }; } });
V.agBusy = false; V.agConfirmar = null;
agGuardarCita();
visitasDB = dbAntes;
igual('al guardar, el idioma va con la cita', guardadas.length && guardadas[0].idioma, 'en');
V.citaDraft = { id: null, clienteId: C1, dia: '2027-01-11', horaMin: 600, duracion: 60, categorias: [], empleadoId: 'e0', direccion: '', poblacion: '', nota: '', idioma: 'xx' };
guardadas = []; visitasDB = new Proxy({}, { get: function (t, k) { return k === 'guardarCita' ? function (f) { guardadas.push(f); return Promise.resolve(Object.assign({ id: 'x9' }, f)); } : function () { return Promise.resolve(); }; } });
V.agBusy = false; yoSoy(); agGuardarCita();
visitasDB = dbAntes;
igual('un idioma que no existe se guarda como español', guardadas.length && guardadas[0].idioma, 'es');
V.agBusy = false; V.citaDraft = null; yoSoy();
V.citaVerId = X2;
var ficha = vCitaVer();
comprueba('la ficha de la cita dice en qué idioma van los correos', ficha.indexOf('Correos al cliente') > -1 && ficha.indexOf('En English') > -1);
V.citaVerId = X1; yoSoy();
comprueba('y en español no añade la fila', vCitaVer().indexOf('Correos al cliente') < 0);
comprueba('la app lee el idioma de cada cita', read(RUTA_TMP + '/visitas-db.js').indexOf('created_at, updated_at, idioma\n`;') > -1);
comprueba('anular no toca el idioma: el servidor lo lee de la cita', read(RUTA_TMP + '/app.js').indexOf("await visitasDB.guardarCita({ id: s.id, estado: 'anulada' });") > -1);
resultado();
})();
