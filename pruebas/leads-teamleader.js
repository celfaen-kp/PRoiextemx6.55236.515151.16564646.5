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
