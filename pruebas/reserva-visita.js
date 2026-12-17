/* La reserva de visita por enlace (Ramón, 15-12-2026; sql/etapa149): qué huecos
 * se ofrecen, la hora de Mallorca, lo que se revisa de lo que manda la página y
 * de lo que mandan los agentes. Que la cita no se pise con otra en el último
 * momento lo mira la base (reserva_confirmar) y se prueba allí. */
load(RUTA_TMP + '/reserva-visita.js');
load(RUTA_TMP + '/crear-enlace-reserva.js');
var RV = RESERVA;
var EA = 'aaaaaaaa-0000-0000-0000-000000000001', EB = 'bbbbbbbb-0000-0000-0000-000000000002';
var CFG = RV.config({ franjas: ['09:00-13:00', '15:00-18:00'], duracion_min: 60, margen_min: 30, paso_min: 30, antelacion_h: 24, dias_max: 30 });
// Jueves 17-12-2026 a las 10:00 de Mallorca.
var AHORA = Date.parse('2026-12-17T09:00:00Z');
var horasDe = function (dias, dia) { var d = dias.filter(function (x) { return x.dia === dia; })[0]; return d ? d.horas.map(function (h) { return h.h; }).join(' ') : ''; };
var quienDe = function (dias, dia, hora) { var d = dias.filter(function (x) { return x.dia === dia; })[0]; var h = d ? d.horas.filter(function (x) { return x.h === hora; })[0] : null; return h ? h.e.join(',') : ''; };

titulo('horas');
igual('9:30', RV.minutos('9:30'), 570);
igual('09:30', RV.minutos('09:30'), 570);
igual('una hora que no existe', isNaN(RV.minutos('25:00')), true);
igual('minutos de más', isNaN(RV.minutos('10:75')), true);
igual('texto', isNaN(RV.minutos('mañana')), true);
igual('de vuelta', RV.hhmm(570), '09:30');

titulo('el ajuste');
igual('franjas en minutos', JSON.stringify(CFG.franjas), '[[540,780],[900,1080]]');
igual('sin ajuste, lo de siempre', JSON.stringify(RV.config(null).franjas), '[[540,780],[900,1080]]');
igual('sin ajuste, una hora', RV.config(null).duracion_min, 60);
igual('franja al revés se descarta', JSON.stringify(RV.config({ franjas: ['13:00-09:00', '16:00-18:00'] }).franjas), '[[960,1080]]');
igual('todas mal, las de siempre', JSON.stringify(RV.config({ franjas: ['x'] }).franjas), '[[540,780],[900,1080]]');
igual('franjas ordenadas', JSON.stringify(RV.config({ franjas: ['15:00-18:00', '09:00-13:00'] }).franjas), '[[540,780],[900,1080]]');
igual('duración disparatada', RV.config({ duracion_min: 5000 }).duracion_min, 60);
igual('margen cero vale', RV.config({ margen_min: 0 }).margen_min, 0);
igual('número como texto', RV.config({ dias_max: '14' }).dias_max, 14);

titulo('la hora de Mallorca');
igual('invierno, una hora por delante', RV.desfase(Date.parse('2026-12-22T12:00:00Z')), 60);
igual('verano, dos', RV.desfase(Date.parse('2027-07-01T12:00:00Z')), 120);
igual('las 10:00 de diciembre', new Date(RV.instante('2026-12-22', 600)).toISOString(), '2026-12-22T09:00:00.000Z');
igual('las 10:00 de julio', new Date(RV.instante('2027-07-01', 600)).toISOString(), '2027-07-01T08:00:00.000Z');
igual('el día del cambio de hora, ya en verano', new Date(RV.instante('2027-03-28', 600)).toISOString(), '2027-03-28T08:00:00.000Z');
igual('el viernes de antes, en invierno', new Date(RV.instante('2027-03-26', 600)).toISOString(), '2027-03-26T09:00:00.000Z');
igual('de instante a día', RV.diaDe(Date.parse('2026-12-22T23:30:00Z')), '2026-12-23');
igual('de instante a minuto', RV.minDe(Date.parse('2026-12-22T09:00:00Z')), 600);

titulo('los huecos');
var libre = RV.huecos(CFG, AHORA, { empleados: [EA], ocupadas: [], festivos: [], ausencias: [] });
igual('el primero, mañana (24 h de margen)', libre[0].dia, '2026-12-18');
igual('mañana, desde la misma hora de hoy', horasDe(libre, '2026-12-18'), '10:00 10:30 11:00 11:30 12:00 15:00 15:30 16:00 16:30 17:00');
igual('un día entero: acaba dentro de la franja', horasDe(libre, '2026-12-21'), '09:00 09:30 10:00 10:30 11:00 11:30 12:00 15:00 15:30 16:00 16:30 17:00');
igual('sin sábados', horasDe(libre, '2026-12-19'), '');
igual('sin domingos', horasDe(libre, '2026-12-20'), '');
igual('Navidad, aunque no esté en la tabla', horasDe(libre, '2026-12-25'), '');
igual('Año Nuevo', horasDe(libre, '2027-01-01'), '');
igual('Reyes', horasDe(libre, '2027-01-06'), '');
igual('el último, a 30 días', libre[libre.length - 1].dia, '2027-01-15');
igual('días que salen', libre.length, 18);
igual('sin nadie que visite, nada', RV.huecos(CFG, AHORA, { empleados: [], ocupadas: [] }).length, 0);

var conCita = RV.huecos(CFG, AHORA, { empleados: [EA], ocupadas: [{ e: EA, i: '2026-12-21T09:00:00Z', d: 60 }], festivos: ['2026-12-23'], ausencias: [{ e: EA, f: '2026-12-22' }] });
igual('una cita a las 10 deja la mañana desde las 11:30', horasDe(conCita, '2026-12-21'), '11:30 12:00 15:00 15:30 16:00 16:30 17:00');
igual('día de vacaciones, nada', horasDe(conCita, '2026-12-22'), '');
igual('festivo de la tabla, nada', horasDe(conCita, '2026-12-23'), '');
igual('el día siguiente, entero', horasDe(conCita, '2026-12-24').split(' ').length, 12);
var tarde = RV.huecos(CFG, AHORA, { empleados: [EA], ocupadas: [{ e: EA, i: '2026-12-21T15:00:00Z', d: 30 }] });
igual('una cita de media hora a las 16', horasDe(tarde, '2026-12-21'), '09:00 09:30 10:00 10:30 11:00 11:30 12:00 17:00');
var sinMargen = RV.huecos(RV.config({ margen_min: 0 }), AHORA, { empleados: [EA], ocupadas: [{ e: EA, i: '2026-12-21T09:00:00Z', d: 60 }] });
igual('sin margen, pegadas', horasDe(sinMargen, '2026-12-21').slice(0, 17), '09:00 11:00 11:30');
var anulada = RV.huecos(CFG, AHORA, { empleados: [EA], ocupadas: [{ e: EB, i: '2026-12-21T09:00:00Z', d: 60 }] });
igual('la cita de otra persona no estorba', horasDe(anulada, '2026-12-21').slice(0, 5), '09:00');

var dos = RV.huecos(CFG, AHORA, { empleados: [EA, EB], ocupadas: [{ e: EA, i: '2026-12-21T09:00:00Z', d: 60 }], ausencias: [{ e: EA, f: '2026-12-22' }] });
igual('con dos, la hora sigue saliendo', horasDe(dos, '2026-12-21').slice(0, 11), '09:00 09:30');
igual('y va quien está libre', quienDe(dos, '2026-12-21', '10:00'), EB);
igual('libres los dos, por orden', quienDe(dos, '2026-12-21', '12:00'), EA + ',' + EB);
igual('uno de vacaciones, va el otro', quienDe(dos, '2026-12-22', '10:00'), EB);

titulo('de qué va la visita');
igual('aerotermia', RV.categorias('Interés: Aerotermia\nQuiero cambiar la caldera').join(), 'aerotermia');
igual('solar y baterías', RV.categorias('Interés: Placas solares con batería').join(), 'solar');
igual('manda la línea de interés', RV.categorias('Interés: Aire acondicionado\nTengo placas solares y pago mucha electricidad').join(), 'aire_acondicionado');
igual('dos cosas', RV.categorias('Interés: Solar y aerotermia').join(), 'aerotermia,solar');
igual('sin línea de interés, el texto', RV.categorias('Me interesa el autoconsumo').join(), 'solar');
igual('electricidad, si no hay otra cosa', RV.categorias('Interés: Cargador de coche eléctrico').join(), 'electricidad');
igual('la factura de electricidad no cuenta si hay otra', RV.categorias('Quiero placas, pago mucho de electricidad').join(), 'solar');
igual('nada', RV.categorias('').join(), '');
igual('sin dato', RV.categorias(null).join(), '');

titulo('el saludo');
igual('nombre de pila', RV.nombrePila('Marta Riera Pons', 'particular'), 'Marta');
igual('ficha en mayúsculas', RV.nombrePila('MARTA RIERA', 'particular'), 'Marta');
igual('ficha en minúsculas', RV.nombrePila('marta riera', null), 'Marta');
igual('a una empresa no', RV.nombrePila('Hotel Sol SL', 'empresa'), '');
igual('a una comunidad no', RV.nombrePila('Comunidad Mar 4', 'comunidad'), '');
igual('un teléfono por nombre no', RV.nombrePila('600112233', 'particular'), '');
igual('sin nombre', RV.nombrePila('', 'particular'), '');

titulo('lo que manda la página');
var T64 = 'a1b2c3d4'.repeat(8);
var buena = function (extra) { return Object.assign({ accion: 'reservar', t: T64, dia: '2026-12-22', hora: '10:30', direccion: 'Carrer de la Mar 4, 2n', poblacion: 'Palma' }, extra || {}); };
igual('ver, con token', RV.entrada({ accion: 'ver', t: T64 }).accion, 'ver');
igual('sin acción es ver', RV.entrada({ t: T64 }).accion, 'ver');
igual('token corto', RV.entrada({ t: 'abc' }).codigo, 'no_valido');
igual('token con cosas raras', RV.entrada({ t: T64.slice(0, 60) + "';--" }).codigo, 'no_valido');
igual('sin cuerpo', !!RV.entrada(null).error, true);
igual('acción que no existe', RV.entrada({ accion: 'borrar', t: T64 }).campo, 'accion');
igual('reserva buena', RV.entrada(buena()).hora, '10:30');
igual('la hora, en limpio', RV.entrada(buena({ hora: '9:00' })).hora, '09:00');
igual('y en minutos', RV.entrada(buena()).min, 630);
igual('sin hora', RV.entrada(buena({ hora: '' })).campo, 'hora');
igual('día mal escrito', RV.entrada(buena({ dia: '22/12/2026' })).campo, 'hora');
igual('sin dirección', RV.entrada(buena({ direccion: ' ' })).campo, 'direccion');
igual('sin población', RV.entrada(buena({ poblacion: '' })).campo, 'poblacion');
igual('teléfono corto', RV.entrada(buena({ telefono: '1234' })).campo, 'telefono');
igual('teléfono bueno', RV.entrada(buena({ telefono: '+34 600 11 22 33' })).telefono, '+34 600 11 22 33');
igual('la nota se recorta', RV.entrada(buena({ nota: 'x'.repeat(2000) })).nota.length, 600);
igual('espacios de más fuera', RV.entrada(buena({ direccion: '  Carrer   de la Mar 4 ' })).direccion, 'Carrer de la Mar 4');

titulo('lo que queda escrito');
igual('la nota de la cita', RV.nota({ telefono: '600112233', nota: 'Timbre roto' }), 'Reservada por el cliente desde el enlace · Teléfono para ese día: 600112233\nTimbre roto');
igual('sin nada más', RV.nota({ telefono: '', nota: '' }), 'Reservada por el cliente desde el enlace');
igual('el seguimiento', RV.bitacora('2026-12-22', '10:30'), 'Cita puesta: 22 dic a las 10:30 · reservada por el cliente desde el enlace');

titulo('lo que mandan los agentes');
var ID = '11111111-2222-3333-4444-555555555555';
igual('por cliente_id', ENLACE.preparar({ cliente_id: ID.toUpperCase() }).p.cliente_id, ID);
igual('cliente_id que no es un id', ENLACE.preparar({ cliente_id: '123' }).campo, 'cliente_id');
igual('por contacto de Teamleader', ENLACE.preparar({ tl_id: ' abc-1 ' }).p.tl_id, 'abc-1');
igual('por oportunidad', ENLACE.preparar({ tl_oportunidad: 'op-9' }).p.tl_oportunidad, 'op-9');
igual('por teléfono y nombre', JSON.stringify(ENLACE.preparar({ nombre: 'Marta Riera', telefono: '600 11 22 33' }).p), '{"origen":"agentes","telefono":"600 11 22 33","nombre":"Marta Riera"}');
igual('por correo', ENLACE.preparar({ email: ' Marta@Ejemplo.ES ' }).p.email, 'marta@ejemplo.es');
igual('el id manda sobre el teléfono', ENLACE.preparar({ cliente_id: ID, telefono: '600112233' }).p.telefono, undefined);
igual('teléfono corto', ENLACE.preparar({ telefono: '12345' }).campo, 'telefono');
igual('correo roto', ENLACE.preparar({ email: 'marta@' }).campo, 'email');
igual('solo el nombre no basta', ENLACE.preparar({ nombre: 'Marta Riera' }).campo, 'cliente_id');
igual('sin cuerpo', !!ENLACE.preparar(null).error, true);
igual('idioma', ENLACE.preparar({ cliente_id: ID, idioma: 'DE' }).p.idioma, 'de');
igual('idioma raro: aviso y sigue', ENLACE.preparar({ cliente_id: ID, idioma: 'fr' }).avisos.length, 1);
igual('idioma raro: sin idioma', ENLACE.preparar({ cliente_id: ID, idioma: 'fr' }).p.idioma, undefined);
igual('el enlace, en la web de firma', ENLACE.url(ENLACE.base('', 'https://firma.sysefen.es/', 'https://x.io/app/'), 'abc'), 'https://firma.sysefen.es/reservar/?t=abc');
igual('si firma es un .html, en la app', ENLACE.base('', 'https://x.io/app/firmar.html', 'https://x.io/app/'), 'https://x.io/app/sitio-firma/reservar/');
igual('si se dice dónde, ahí', ENLACE.base('https://citas.ejemplo.es/', 'https://firma.sysefen.es/', ''), 'https://citas.ejemplo.es/');

titulo('las piezas, en su sitio');
var fnR = read(RUTA_TMP + '/reserva-visita.ts'), fnE = read(RUTA_TMP + '/crear-enlace-reserva.ts'), fnL = read(RUTA_TMP + '/agentes-leer.ts');
var sql = read(RUTA_TMP + '/etapa149.sql'), pag = read(RUTA_TMP + '/reservar.html');
igual('la función pública no lleva clave', fnR.indexOf("req.headers.get('x-clave')"), -1);
igual('la de los agentes sí', fnE.indexOf("Deno.env.get('RESERVA_CLAVE')") > 0, true);
igual('y no abre CORS', fnE.indexOf('Access-Control-Allow-Origin'), -1);
igual('el token no sale suelto', fnE.indexOf('delete d.token') > 0, true);
igual('la cita se crea con candado', sql.indexOf('pg_advisory_xact_lock') > 0, true);
igual('las anuladas no ocupan', sql.split("ci.estado <> 'anulada'").length >= 3, true);
igual('nadie con sesión toca la tabla', sql.indexOf('revoke all on public.reserva_enlaces from anon, authenticated') > 0, true);
igual('ni las funciones', sql.split('from public, anon, authenticated').length, 5);
igual('el correo de confirmación, al momento', fnR.indexOf("/functions/v1/recordatorio-citas") > 0, true);
igual('agentes-leer sabe leer citas', fnL.indexOf("'fases-plantillas', 'citas']") > 0 && fnL.indexOf("sb.rpc('agentes_citas', { p })") > 0, true);
igual('a los agentes, sin direcciones', /ci\.direccion|c\.direccion|c\.telefono|c\.email/.test(sql.slice(sql.indexOf('function public.agentes_citas'), sql.indexOf('revoke all on function'))), false);
igual('la página llama a su función', pag.indexOf("/functions/v1/reserva-visita'") > 0, true);
var textos = eval('(' + /var TXT = (\{[\s\S]*?\n  \});/.exec(pag)[1] + ')');
var claves = Object.keys(textos.es).sort().join();
['ca', 'en', 'de'].forEach(function (i) { igual('la página en ' + i + ' tiene todos los textos', Object.keys(textos[i]).sort().join(), claves); });
igual('y ninguno vacío', ['es', 'ca', 'en', 'de'].every(function (i) { return Object.keys(textos[i]).every(function (k) { return !!textos[i][k]; }); }), true);
