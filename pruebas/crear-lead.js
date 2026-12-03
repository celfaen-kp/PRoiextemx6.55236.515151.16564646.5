/* La puerta de los agentes (crear-lead, sql/etapa114): lo que se revisa antes
 * de llegar a la base, y que la app llame a cada origen por su nombre. La regla
 * de duplicados vive en la base (crear_lead) y se prueba allí. */
load(RUTA_TMP + '/crear-lead.js');
var preparar = LEAD.preparar, FUENTES = LEAD.FUENTES;
var AHORA = Date.parse('2026-11-18T10:00:00Z');
var bien = function (extra) { return Object.assign({ fuente: 'vaillant', nombre: 'Marta Riera', telefono: '+34 600 11 22 33' }, extra || {}); };

titulo('lo que no pasa');
igual('sin cuerpo', !!preparar(null, AHORA).error, true);
igual('una lista no vale', !!preparar([], AHORA).error, true);
igual('fuente que no existe', preparar(bien({ fuente: 'tiktok' }), AHORA).campo, 'fuente');
igual('sin fuente', preparar(bien({ fuente: '' }), AHORA).campo, 'fuente');
igual('sin nombre', preparar(bien({ nombre: ' ' }), AHORA).campo, 'nombre');
igual('sin teléfono ni correo', preparar({ fuente: 'meta', nombre: 'Ana' }, AHORA).campo, 'telefono');
igual('teléfono corto', preparar(bien({ telefono: '12345' }), AHORA).campo, 'telefono');
igual('teléfono con letras', preparar(bien({ telefono: '600112233 ext' }), AHORA).campo, 'telefono');
igual('correo roto', preparar(bien({ email: 'marta@' }), AHORA).campo, 'email');
igual('tipo raro', preparar(bien({ tipo: 'autonomo' }), AHORA).campo, 'tipo');
igual('fecha que no es fecha', preparar(bien({ recibido_at: 'ayer' }), AHORA).campo, 'recibido_at');

titulo('lo que pasa, limpio');
var r = preparar(bien({ fuente: ' Vaillant ', nombre: '  Marta   Riera ', email: ' Marta@Ejemplo.ES ', ref: ' V-1 ', nif: '43000000x', poblacion: ' Palma ' }), AHORA).p;
igual('fuente en minúsculas', r.fuente, 'vaillant');
igual('con su nombre para la app', r.fuente_nombre, 'Vaillant');
igual('nombre sin espacios de más', r.nombre, 'Marta Riera');
igual('correo en minúsculas', r.email, 'marta@ejemplo.es');
igual('teléfono como llegó', r.telefono, '+34 600 11 22 33');
igual('ref', r.ref, 'V-1');
igual('NIF en mayúsculas', r.nif, '43000000X');
igual('población', r.poblacion, 'Palma');
igual('particular si no se dice', r.tipo, 'particular');
igual('sin fecha, la pone la base', r.recibido_at, null);
igual('solo con correo vale', preparar({ fuente: 'meta', nombre: 'Ana Pons', email: 'ana@ejemplo.es' }, AHORA).p.telefono, null);
igual('saunier se llama Saunier Duval', preparar(bien({ fuente: 'saunier' }), AHORA).p.fuente_nombre, 'Saunier Duval');
igual('empresa', preparar(bien({ tipo: 'Empresa' }), AHORA).p.tipo, 'empresa');
igual('fecha pasada se respeta', preparar(bien({ recibido_at: '2026-11-17T08:30:00Z' }), AHORA).p.recibido_at, '2026-11-17T08:30:00.000Z');
igual('fecha futura se queda en ahora', preparar(bien({ recibido_at: '2027-01-01T00:00:00Z' }), AHORA).p.recibido_at, '2026-11-18T10:00:00.000Z');

titulo('qué pidió');
igual('nada', preparar(bien(), AHORA).p.motivo, null);
igual('interés, mensaje y formulario',
  preparar(bien({ interes: 'Aerotermia', mensaje: 'Quiere cambiar\n\n\nla caldera  de gasoil', respuestas: { '¿Vivienda habitual?': 'Sí', 'Vacía': '' } }), AHORA).p.motivo,
  'Interés: Aerotermia\nQuiere cambiar\n\nla caldera de gasoil\n¿Vivienda habitual?: Sí');
igual('respuestas en lista', preparar(bien({ respuestas: [{ pregunta: 'Tejado', respuesta: 'Plano' }, { name: 'Potencia', value: ['3 kW', '5 kW'] }] }), AHORA).p.motivo, 'Tejado: Plano\nPotencia: 3 kW, 5 kW');
comprueba('no pasa de largo', preparar(bien({ mensaje: new Array(900).join('palabra ') }), AHORA).p.motivo.length <= 3000);

titulo('lo del CRM: idioma, etiquetas y oportunidad (lo que hacía la web en Teamleader)');
var web = function (extra) { return Object.assign({ fuente: 'web', nombre: 'Marta Riera', telefono: '600112233', poblacion: 'Palma', interes: 'Placas solares vivienda' }, extra || {}); };
igual('sin nada de eso, la entrada va como siempre', preparar(web(), AHORA).p.crm, undefined);
igual('y sin avisos', preparar(web(), AHORA).avisos.length, 0);
var c = preparar(web({ idioma: ' DE ', etiquetas: ['web', 'Web-DE', 'web', ' con factura ', 'sysefen-app', ''] }), AHORA);
igual('idioma en minúsculas', c.p.crm.idioma, 'de');
igual('etiquetas limpias, sin repetir y sin la de la app', c.p.crm.etiquetas.join(), 'web,web-de,con-factura');
igual('sin oportunidad si no se pide', c.p.crm.oportunidad, undefined);
igual('etiquetas en un texto con comas', preparar(web({ etiquetas: 'web, fotopar-2027' }), AHORA).p.crm.etiquetas.join(), 'web,fotopar-2027');
var malo = preparar(web({ idioma: 'fr' }), AHORA);
igual('un idioma que no vale no tira el lead', !!malo.p && !malo.error, true);
igual('se queda sin idioma', malo.p.crm, undefined);
igual('y se avisa', /idioma/.test(malo.avisos[0]), true);
igual('etiquetas de más: se cortan y se avisa', preparar(web({ etiquetas: 'a,b,c,d,e,f,g,h,i,j,k,l,m,n' }), AHORA).p.crm.etiquetas.length, 12);

var o = preparar(web({ oportunidad: {} }), AHORA).p.crm.oportunidad;
igual('oportunidad vacía: título con el servicio, el nombre y el municipio', o.titulo, 'Placas solares vivienda – Marta Riera (Palma)');
igual('embudo por el servicio', o.embudo, 'fotovoltaica');
igual('fuente, la de la entrada', o.fuente, 'web');
igual('sin valor', o.valor, undefined);
igual('sin probabilidad', o.probabilidad, undefined);
igual('«true» vale como vacía', preparar(web({ oportunidad: true }), AHORA).p.crm.oportunidad.embudo, 'fotovoltaica');
igual('sin servicio ni municipio', preparar({ fuente: 'web', nombre: 'Ana Pons', email: 'ana@ejemplo.es', oportunidad: {} }, AHORA).p.crm.oportunidad.titulo, 'Solicitud – Ana Pons');
o = preparar(web({ oportunidad: { titulo: ' [A] Estudio solar 4,5 kWp – Marta Riera (Palma) ', embudo: 'Fotovoltaica', fuente: 'META', valor: '12915,50', probabilidad: 0.6, comercial: ' oficina@ejemplo.es ', resumen: 'Línea 1\r\n\r\n\r\nLínea 2' } }), AHORA).p.crm.oportunidad;
igual('título tal cual', o.titulo, '[A] Estudio solar 4,5 kWp – Marta Riera (Palma)');
igual('embudo dicho', o.embudo, 'fotovoltaica');
igual('fuente dicha', o.fuente, 'meta');
igual('valor con coma', o.valor, 12915.5);
igual('probabilidad', o.probabilidad, 0.6);
igual('comercial', o.comercial, 'oficina@ejemplo.es');
igual('resumen con sus saltos', o.resumen, 'Línea 1\n\nLínea 2');
var raro = preparar(web({ oportunidad: { embudo: 'cargadores', fuente: 'tiktok', valor: '12.915 €', probabilidad: 60 } }), AHORA);
igual('embudo que no existe: el del servicio', raro.p.crm.oportunidad.embudo, 'fotovoltaica');
igual('fuente que no existe: la de la entrada', raro.p.crm.oportunidad.fuente, 'web');
igual('valor con símbolo: fuera', raro.p.crm.oportunidad.valor, undefined);
igual('probabilidad en tanto por ciento: fuera (no se adivina)', raro.p.crm.oportunidad.probabilidad, undefined);
igual('cuatro avisos, uno por cosa', raro.avisos.length, 4);
igual('una oportunidad que no es un objeto no se abre', preparar(web({ oportunidad: 'sí' }), AHORA).p.crm, undefined);
igual('«false» es que no', preparar(web({ oportunidad: false }), AHORA).avisos.length, 0);
igual('valor cero vale', preparar(web({ oportunidad: { valor: 0 } }), AHORA).p.crm.oportunidad.valor, 0);

titulo('a qué embudo va cada servicio de la web (como lo hacía ella)');
[['Estudio solar online', 'fotovoltaica'], ['FOTOPAR 2027 (placas y baterías)', 'fotovoltaica'], ['Placas solares vivienda', 'fotovoltaica'],
 ['Baterías (Tesla, Fronius, BYD…)', 'fotovoltaica'], ['Fotovoltaica empresa', 'fotovoltaica'], ['Aerotermia (Vaillant, Saunier Duval)', 'aerotermia'],
 ['Cargador coche eléctrico', 'otros'], ['Otro / varios', 'otros'], ['Subvenciones', 'otros'], ['Ingeniería y legalización', 'otros'], ['', 'otros']]
  .forEach(function (x) { igual(x[0] || '(sin servicio)', LEAD.embudoDe(x[0]), x[1]); });

titulo('la función, por dentro');
var TSL = read(RUTA_TMP + '/crear-lead.ts');
igual('lo del CRM se guarda con la entrada', /if \(c\.crm\) p\.crm = c\.crm;/.test(TSL), true);
igual('la respuesta dice qué irá al CRM', /fuera\.crm = /.test(TSL), true);
igual('con la clave de la web solo entra la fuente web', /esLaWeb && r\.p\.fuente !== 'web'/.test(TSL), true);
igual('sin clave de la web, la de siempre', /if \(!esLaWeb && !mismaClave\(dada, CLAVE\)\)/.test(TSL), true);

titulo('la app llama a cada origen por su nombre');
igual('meta', origenNombre({ origen: 'meta' }), 'Meta');
igual('saunier', origenNombre({ origen: 'saunier' }), 'Saunier Duval');
igual('vaillant', origenNombre({ origen: 'vaillant' }), 'Vaillant');
igual('web', origenNombre({ origen: 'web' }), 'Web');
igual('uno que no está en la lista sale tal cual', origenNombre({ origen: 'feria' }), 'feria');
igual('sin origen', origenNombre({}), '');
comprueba('web y Teamleader son «de la web»', origenEsWeb({ origen: 'web' }) && origenEsWeb({ origen: 'crm' }) && origenEsWeb({}));
comprueba('los de los agentes no', !origenEsWeb({ origen: 'vaillant' }) && !origenEsWeb({ origen: 'meta' }));
comprueba('las fuentes de la función están en la lista de la app', Object.keys(FUENTES).every(function (k) { return AG_ORIGENES.some(function (o) { return o[0] === k; }); }));
resultado();
