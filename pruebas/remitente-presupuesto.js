/* De quién sale el correo del presupuesto y a quién se le contesta (Enzo, 18-12-2026):
 * «¿por qué los correos de respuesta de los presupuestos se siguen respondiendo al que lo
 * mandó? ¿Se puede mandar directamente de contacto?» Con el buzón de respuestas puesto
 * (ajustes.correo_respuestas), el correo sale de él y se responde a él. */
var fnP = read(RUTA_TMP + '/presupuesto-cliente.ts');
var fnR = read(RUTA_TMP + '/recordatorio-citas.ts');
var trozo = function (t, marca) { var a = t.indexOf('// --- PURO: inicio (' + marca + ')'), b = t.indexOf('// --- PURO: fin (' + marca + ')'); return a > -1 && b > a ? t.slice(a, b).replace(/: any\b/g, '') : ''; };
var hacer = function (t, marca) { return new Function(trozo(t, marca) + '\n return remitenteCliente;')(); };
var deP = hacer(fnP, 'remitente'), deR = hacer(fnR, 'remitente del aviso');

titulo('el remitente');
igual('con el buzón de contacto, sale de él', deP('contacto@sysefen.com'), 'Sysefen <contacto@sysefen.com>');
igual('aunque venga con espacios o mayúsculas', deP('  Contacto@Sysefen.com '), 'Sysefen <contacto@sysefen.com>');
igual('un buzón de otro dominio no puede ser remitente: el de siempre', deP('alguien@gmail.com'), '');
igual('ni un subdominio parecido', deP('contacto@sysefen.com.otro.es'), '');
igual('sin buzón, el de siempre', deP(''), '');
igual('ni con algo que no es un correo', deP('contacto'), '');
igual('ni con nombre y dirección pegados', deP('Pepe <contacto@sysefen.com>'), '');
igual('ni dos direcciones', deP('a@sysefen.com,b@sysefen.com'), '');
igual('el aviso de vencimiento usa la misma regla', [deR('contacto@sysefen.com'), deR('x@gmail.com'), deR('')].join('|'), 'Sysefen <contacto@sysefen.com>||');
comprueba('las dos funciones llevan el mismo trozo', trozo(fnP, 'remitente').split('\n').slice(-5).join('\n') === trozo(fnR, 'remitente del aviso').split('\n').slice(-5).join('\n'));

titulo('el correo de envío y la copia firmada');
var envio = fnP.slice(fnP.indexOf('const buzon = await buzonRespuestas(sb);'), fnP.indexOf("const NOMBRE_IDIOMA"));
comprueba('el envío lee el buzón de respuestas', envio.length > 100);
comprueba('se responde al buzón antes que a la oficina o a quien lo envía', envio.indexOf('let replyTo = buzon;') > -1 && envio.indexOf('let replyTo = buzon;') < envio.indexOf('correo_oficina') && envio.indexOf('correo_oficina') < envio.indexOf('yo.email_avisos'));
comprueba('y sale de ese buzón', envio.indexOf('remitenteCliente(buzon) || undefined);') > -1);
comprueba('la copia firmada al cliente, igual', fnP.indexOf('let replyTo = buzonF;') > -1 && fnP.indexOf('remitenteCliente(buzonF) || undefined);') > -1);
comprueba('el aviso a la oficina no cambia de remitente', /await mandar\(RESEND, \{ to: paraOf,[^\n]*\n[^\n]*\n[^\n]*\}\);/.test(fnP) || fnP.indexOf("if (paraOf.length) await mandar(RESEND, { to: paraOf,") > -1);
comprueba('si Resend rechaza el remitente, sale del de siempre', fnP.indexOf("r = await enviar(REMITENTE);") > -1 && fnR.indexOf('r = await enviarAviso(REMITENTE);') > -1);
comprueba('el aviso de vencimiento sale del buzón de respuestas', fnR.indexOf('const deAviso = remitenteCliente(correoRespuestas);') > -1);

titulo('todo lo que va al cliente, desde contacto («todo a contacto», 18-12-2026)');
var fnF = read(RUTA_TMP + '/teamleader-factura.ts'), fnV = read(RUTA_TMP + '/correo-visita.ts');
var deF = hacer(fnF, 'remitente de la factura'), deV = hacer(fnV, 'remitente de la visita');
igual('la factura y el correo de visita usan la misma regla', [deF('contacto@sysefen.com'), deF('x@gmail.com'), deV('contacto@sysefen.com'), deV('')].join('|'), 'Sysefen <contacto@sysefen.com>||Sysefen <contacto@sysefen.com>|');
comprueba('la factura se responde al buzón antes que a la oficina o a quien la envía', fnF.indexOf('let replyTo = buzon;') > -1 && fnF.indexOf('de: remitenteCliente(buzon) || undefined') > -1);
comprueba('y si Resend rechaza el remitente, sale del de siempre', fnF.indexOf('r = await enviar(REMITENTE);') > -1 && fnV.indexOf('r = await enviar(REMITENTE);') > -1);
comprueba('el correo de visita se responde al buzón', fnV.indexOf('buzon ? { reply_to: buzon } : {}') > -1 && fnV.indexOf('responder: !!buzon') > -1);
comprueba('y entonces ya no pide que no se responda', fnV.indexOf('d.responder ? PIE_RESPONDA : PIE_NO_RESPONDA') > -1 && fnV.split('no responda a esta dirección').length === 2);
comprueba('los correos de cita al cliente llevan remitente y respuesta de contacto', fnR.indexOf("m.quien === 'cliente'); okU++") > -1 && fnR.indexOf('m.html, true); clientesOk++') > -1 && fnR.indexOf('alCliente && buzonCli ? { reply_to: buzonCli } : {}') > -1);
comprueba('los de los técnicos no cambian', fnR.indexOf('try { await enviarCorreo(m.para, m.asunto, m.texto, m.html); tecnicosOk++; }') > -1);
comprueba('el pie de la cita depende de si hay buzón', fnR.indexOf('hayBuzonCli = !!buzonCli;') > -1 && fnR.indexOf('pieCita(d.idioma, hayBuzonCli)') > -1 && fnR.split('no responda a esta dirección').length === 2);
comprueba('el envío del presupuesto deja copia oculta en el buzón, sin repetirlo si ya va en el correo', envio.indexOf('{ bcc: [buzon] }') > -1 && envio.indexOf('toLowerCase() === buzon.toLowerCase()') > -1);
resultado();
