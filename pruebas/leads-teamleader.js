/* La recogida desde Teamleader (teamleader-leads) cuando los clientes entran
 * primero en la app (crear-lead): que un contacto del CRM que ya es una ficha
 * de la app se enlace en vez de repetirse, y qué se manda al CRM para crear al
 * que entró por la app. La regla es la de crear_lead (sql/etapa114). */
load(RUTA_TMP + '/leads-teamleader.js');
var tlTel = LEADS_TL.telClave, tlFicha = LEADS_TL.fichaSinAlta, tlAlta = LEADS_TL.altaCRM;

titulo('el teléfono se compara por sus nueve últimas cifras');
igual('con prefijo y espacios', tlTel('+34 600 11 22 33'), '600112233');
igual('con 0034', tlTel('0034600112233'), '600112233');
igual('vacío', tlTel(null), '');

titulo('un contacto del CRM que ya es una ficha de la app');
var FICHAS = [
  { id: 'a', nombre: 'Marta Riera', telefono: '600 11 22 33', email: 'marta@ejemplo.es' },
  { id: 'b', nombre: 'Joan Pons', telefono: null, email: 'Joan@Ejemplo.es' },
  { id: 'c', nombre: 'Sin datos', telefono: '123', email: null },
  { id: 'd', nombre: 'Marta (otra ficha)', telefono: '+34600112233', email: null },
];
igual('por teléfono, con otro formato', tlFicha(FICHAS, ['+34 600112233'], []).id, 'a');
igual('por correo, sin mirar mayúsculas', tlFicha(FICHAS, [], [' joan@ejemplo.ES ']).id, 'b');
igual('por el segundo teléfono del contacto', tlFicha(FICHAS, ['971000000', '600112233'], []).id, 'a');
igual('si hay dos, la que coincide en las dos cosas', tlFicha([FICHAS[3], FICHAS[0]], ['600112233'], ['marta@ejemplo.es']).id, 'a');
igual('otro teléfono y otro correo: no es nadie', tlFicha(FICHAS, ['699999999'], ['otro@ejemplo.es']), null);
igual('un teléfono corto no enlaza a nadie', tlFicha(FICHAS, ['123'], []), null);
igual('contacto sin teléfono ni correo', tlFicha(FICHAS, [], []), null);
igual('con valores vacíos del CRM', tlFicha(FICHAS, [undefined, ''], [null]), null);
igual('sin fichas pendientes', tlFicha([], ['600112233'], []), null);
igual('el mismo nombre no basta', tlFicha([{ id: 'x', nombre: 'Marta Riera', telefono: null, email: null }], ['600112233'], ['marta@ejemplo.es']), null);

titulo('lo que se manda al CRM: un particular');
var a = tlAlta({ nombre: '  Marta   Riera Pons ', tipo: 'particular', telefono: '+34 600 11 22 33', email: ' Marta@Ejemplo.es ',
  direccion: 'Calle Mayor 1', poblacion: 'Palma', nif: '43000000X', origen: 'web', motivo_web: 'Interés: Placas solares\nFactura al mes: 120 €' });
igual('es un contacto', a.metodo, 'contacts.add');
igual('se busca en contactos', a.lista, 'contacts.list');
igual('nombre de pila', a.cuerpo.first_name, 'Marta');
igual('apellidos', a.cuerpo.last_name, 'Riera Pons');
igual('correo en minúsculas', a.cuerpo.emails[0].email, 'marta@ejemplo.es');
igual('correo para buscarlo', a.email, 'marta@ejemplo.es');
igual('teléfono móvil', a.cuerpo.telephones[0].type + ' ' + a.cuerpo.telephones[0].number, 'mobile +34 600 11 22 33');
igual('dirección', a.cuerpo.addresses[0].address.line_1, 'Calle Mayor 1');
igual('población', a.cuerpo.addresses[0].address.city, 'Palma');
igual('NIF', a.cuerpo.national_identification_number, '43000000X');
igual('lleva la etiqueta de la app (para que la recogida no lo vuelva a traer)', a.cuerpo.tags.join(), 'sysefen-app');
igual('las observaciones dicen por dónde entró', a.cuerpo.remarks.split('\n')[0], 'Alta desde la app de Sysefen: entró por la web.');
igual('y qué pidió', a.cuerpo.remarks.indexOf('Factura al mes: 120 €') > 0, true);

titulo('lo que se manda al CRM: casos sueltos');
var s = tlAlta({ nombre: 'Cher', tipo: 'particular', telefono: '600000000', origen: 'meta' });
igual('un solo nombre va de apellido', s.cuerpo.last_name, 'Cher');
igual('y sin nombre de pila', s.cuerpo.first_name, undefined);
igual('sin correo no se manda correo', s.cuerpo.emails, undefined);
igual('sin correo no se busca por correo', s.email, '');
igual('sin dirección no se manda dirección', s.cuerpo.addresses, undefined);
igual('Meta por su nombre', s.cuerpo.remarks, 'Alta desde la app de Sysefen: entró por Meta.');
igual('correo roto: no se manda', tlAlta({ nombre: 'Ana Pons', email: 'ana@' }).cuerpo.emails, undefined);
igual('origen desconocido: no se inventa', tlAlta({ nombre: 'Ana Pons', origen: 'feria' }).cuerpo.remarks, 'Alta desde la app de Sysefen.');
igual('solo población: va también de dirección', tlAlta({ nombre: 'Ana Pons', poblacion: 'Inca' }).cuerpo.addresses[0].address.line_1, 'Inca');
var e = tlAlta({ nombre: 'Hotel Sol S.L.', tipo: 'empresa', telefono: '971000000', nif: 'B00000000', origen: 'saunier' });
igual('una empresa es una empresa', e.metodo, 'companies.add');
igual('con su nombre entero', e.cuerpo.name, 'Hotel Sol S.L.');
igual('su CIF', e.cuerpo.vat_number, 'B00000000');
igual('teléfono fijo', e.cuerpo.telephones[0].type, 'phone');
igual('Saunier Duval por su nombre', e.cuerpo.remarks, 'Alta desde la app de Sysefen: entró por Saunier Duval.');
igual('una comunidad también es empresa', tlAlta({ nombre: 'CP Mar 3', tipo: 'comunidad' }).metodo, 'companies.add');
igual('observaciones sin pasarse', tlAlta({ nombre: 'Ana Pons', motivo_web: new Array(5000).join('x') }).cuerpo.remarks.length, 3000);

titulo('el contacto con el idioma y las etiquetas de la web');
var w = tlAlta({ nombre: 'Hans Meier', tipo: 'particular', telefono: '600000000', origen: 'web' }, { idioma: 'de', etiquetas: ['web', 'web-de', 'sysefen-app', 'web'] });
igual('idioma del contacto', w.cuerpo.language, 'de');
igual('etiquetas: la de la app primero y sin repetir', w.cuerpo.tags.join(), 'sysefen-app,web,web-de');
igual('un idioma raro: español', tlAlta({ nombre: 'Ana Pons' }, { idioma: 'xx' }).cuerpo.language, 'es');
igual('sin nada: español y solo la etiqueta de la app', tlAlta({ nombre: 'Ana Pons' }, null).cuerpo.language + ' ' + tlAlta({ nombre: 'Ana Pons' }, null).cuerpo.tags.join(), 'es sysefen-app');

titulo('la oportunidad que pidió la entrada');
var tlOp = LEADS_TL.oportunidadCRM, tlCuerpo = LEADS_TL.cuerpoOportunidad, tlUsuario = LEADS_TL.usuarioCRM;
igual('una entrada sin oportunidad no abre nada', tlOp({ fuente: 'web', nombre: 'Ana Pons' }), null);
igual('ni una entrada de antes, sin lo del CRM', tlOp({ fuente: 'meta', nombre: 'Ana Pons', crm: { idioma: 'es' } }), null);
igual('ni sin datos', tlOp(null), null);
var ENT = { fuente: 'web', nombre: 'Marta Riera', telefono: '600112233', poblacion: 'Palma', motivo: 'Interés: Placas solares vivienda\nFactura al mes: 120 €',
  crm: { idioma: 'ca', oportunidad: { titulo: '[A] Estudio solar 4,5 kWp – Marta Riera (Palma)', embudo: 'fotovoltaica', fuente: 'meta', valor: 12915, probabilidad: 0.6, comercial: 'Sysefen' } } };
var op = tlOp(ENT);
igual('título', op.titulo, '[A] Estudio solar 4,5 kWp – Marta Riera (Palma)');
igual('embudo', op.embudo, 'fotovoltaica');
igual('la fuente, con su nombre de Teamleader', op.fuente, 'Meta');
igual('valor', op.valor, 12915);
igual('probabilidad', op.probabilidad, 0.6);
igual('el resumen empieza por dónde entró', op.resumen.split('\n')[0], 'Solicitud recibida en la app de Sysefen: entró por la web.');
igual('lleva municipio, teléfono e idioma', op.resumen.split('\n').slice(1, 4).join(' | '), 'Municipio: Palma | Teléfono: 600112233 | Idioma: ca');
igual('y lo que pidió', op.resumen.indexOf('Factura al mes: 120 €') > 0, true);
var min = tlOp({ fuente: 'web', nombre: 'Ana Pons', crm: { oportunidad: {} } });
igual('lo mínimo: título con el nombre', min.titulo, 'Solicitud – Ana Pons');
igual('lo mínimo: a OTROS', min.embudo, 'otros');
igual('lo mínimo: fuente web', min.fuente, 'web');
igual('lo mínimo: sin valor ni probabilidad', String(min.valor) + ' ' + String(min.probabilidad), 'null null');
igual('si la entrada trae su resumen, es ése', tlOp({ fuente: 'web', nombre: 'Ana Pons', crm: { oportunidad: { resumen: 'Solicitud desde la web\nServicio: Aerotermia' } } }).resumen, 'Solicitud desde la web\nServicio: Aerotermia');
igual('una probabilidad fuera de 0 a 1 no se manda', tlOp({ fuente: 'web', nombre: 'Ana', crm: { oportunidad: { probabilidad: 60 } } }).probabilidad, null);
igual('fuente Saunier por su nombre', tlOp({ fuente: 'saunier', nombre: 'Ana', crm: { oportunidad: {} } }).fuente, 'Saunier Duval');

titulo('lo que se manda a Teamleader para abrirla');
var cu = tlCuerpo(op, { tipo: 'contact', id: 'c-1' }, { fase: 'f-1', fuente: 's-1', comercial: 'u-1' });
igual('el cliente', cu.lead.customer.type + ' ' + cu.lead.customer.id, 'contact c-1');
igual('fase', cu.phase_id, 'f-1');
igual('fuente', cu.source_id, 's-1');
igual('comercial', cu.responsible_user_id, 'u-1');
igual('valor en euros', cu.estimated_value.amount + ' ' + cu.estimated_value.currency, '12915 EUR');
igual('probabilidad', cu.estimated_probability, 0.6);
var cu2 = tlCuerpo(min, { tipo: 'company', id: 'e-1' }, { fase: null, fuente: '', comercial: '' });
igual('sin fase segura no se manda fase', 'phase_id' in cu2, false);
igual('sin fuente ni comercial, no se mandan', ('source_id' in cu2) || ('responsible_user_id' in cu2), false);
igual('sin valor ni probabilidad, no se mandan', ('estimated_value' in cu2) || ('estimated_probability' in cu2), false);
igual('una empresa es una empresa', cu2.lead.customer.type, 'company');

titulo('quién es el comercial');
var US = [{ id: 'u1', first_name: 'Sysefen', last_name: 'Oficina', email: 'Oficina@Ejemplo.es', status: 'active' },
  { id: 'u2', first_name: 'Xavier', last_name: 'Pons', email: 'xavier@ejemplo.es', status: 'active' },
  { id: 'u3', first_name: 'Antiguo', last_name: 'Uno', email: 'antiguo@ejemplo.es', status: 'deactivated' }];
igual('por correo, sin mirar mayúsculas', tlUsuario(US, ' oficina@ejemplo.ES ').id, 'u1');
igual('por nombre de pila', tlUsuario(US, 'xavier').id, 'u2');
igual('por nombre entero', tlUsuario(US, 'Xavier Pons').id, 'u2');
igual('uno que ya no está activo no vale', tlUsuario(US, 'antiguo@ejemplo.es'), null);
igual('uno que no existe', tlUsuario(US, 'Marta'), null);
igual('sin comercial', tlUsuario(US, ''), null);

titulo('la función, por dentro');
var TS = read(RUTA_TMP + '/teamleader-leads.ts');
igual('pocos por pasada', LEADS_TL.MAX_ALTAS <= 10, true);
igual('no reintenta para siempre', LEADS_TL.DIAS_REINTENTO <= 7, true);
igual('solo sube los que entraron por crear-lead', /from\('lead_entradas'\)[\s\S]{0,200}eq\('resultado', 'nuevo'\)/.test(TS), true);
igual('y solo los que siguen sin CRM', /\.is\('tl_id', null\)\.eq\('pendiente_alta', true\)/.test(TS), true);
igual('enlaza antes de subir (si no, saldría dos veces)', TS.indexOf('for (const e of enlazar)') < TS.indexOf('for (const c of await leadsPorSubir(sb, []))'), true);
igual('y no enlaza encima de otro enlace', /eq\('id', e\.id\)\.is\('tl_id', null\)/.test(TS), true);
igual('solo ver no toca nada: sale antes de enlazar', TS.indexOf('if (soloVer) {\n      const porSubir') < TS.indexOf('for (const e of enlazar)'), true);
igual('si falla, el motivo queda en la ficha', /update\(\{ tl_error: msg \}\)\.eq\('id', c\.id\)/.test(TS), true);
igual('no cambia el motivo de las que nacieron en la app', /if \(deLaApp\.has\(String\(c\.id\)\)\) continue;/.test(TS), true);
igual('pocas oportunidades por pasada', LEADS_TL.MAX_OPORTUNIDADES <= 10, true);
igual('las oportunidades, después de las altas (el que acaba de subir ya la tiene)', TS.indexOf('for (const c of await leadsPorSubir(sb, []))') < TS.indexOf('for (const x of porAbrir)'), true);
igual('solo de clientes que ya están en el CRM', /from\('clientes_cache'\)\.select\('id, nombre, tl_id, tl_tipo'\)\.in\('id', ids\)\.not\('tl_id', 'is', null\)/.test(TS), true);
igual('se reserva antes de abrirla (dos pasadas a la vez no abren dos)', TS.indexOf(".or('tl_deal_at.is.null") > 0 && TS.indexOf(".or('tl_deal_at.is.null") < TS.indexOf("crm(token, 'deals.create', cuerpo)"), true);
igual('queda apuntada en la entrada', /update\(\{ tl_deal_id: dealId/.test(TS), true);
igual('si falla, el motivo queda en la entrada', /update\(\{ tl_deal_error: msg \}\)\.eq\('id', en\.id\)/.test(TS), true);
igual('solo ver tampoco abre oportunidades', TS.indexOf('abriria_oportunidades') > 0 && TS.indexOf('abriria_oportunidades') < TS.indexOf('for (const e of enlazar)'), true);
igual('si el filtro de fases no filtra, no se manda fase', /suyas\.length < todas\.length/.test(TS), true);
resultado();
