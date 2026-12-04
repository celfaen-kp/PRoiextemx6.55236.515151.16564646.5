/* Adjuntos extra en el correo del presupuesto (Enzo, 4-12-2026: «habilítame poder
 * adjuntar un archivo en un correo con los presupuestos, para adjuntar algo extra»).
 * La app deja elegirlos en la hoja de envío y la función presupuesto-cliente los
 * comprueba otra vez antes de mandarlos. Aquí: que las dos partes digan lo mismo
 * (tipos y topes) y que lo que no vale se pare antes de tocar nada. */
load(RUTA_TMP + '/adjuntos-extra.js');
var extras = ADJUNTOS.extrasDelCorreo;
var b64 = function (n) { var s = ''; while (s.length < n) s += 'AAAA'; return s.slice(0, n - (n % 4)); };
var mb = function (m) { return b64(Math.ceil(m * 1048576 * 4 / 3)); };

titulo('la app y la función, a la par');
igual('los mismos tipos', PE_EXTRA_TIPOS.join(' '), ADJUNTOS.TIPOS.join(' '));
igual('el mismo número de archivos', PE_EXTRA_MAX, ADJUNTOS.MAX);
igual('el mismo peso entre todos', PE_EXTRA_BYTES, ADJUNTOS.BYTES);
comprueba('nada ejecutable en la lista', ['exe', 'bat', 'cmd', 'js', 'vbs', 'ps1', 'msi', 'sh', 'html', 'htm', 'svg', 'zip'].every(function (x) { return ADJUNTOS.TIPOS.indexOf(x) < 0; }));

titulo('lo que comprueba la función');
igual('sin adjuntos, nada que mandar', JSON.stringify(extras(undefined)), '{"adjuntos":[],"bytes":0}');
igual('lo que no es una lista, como si no hubiera', extras('x').adjuntos.length, 0);
var uno = extras([{ nombre: 'Ficha técnica panel.pdf', base64: b64(400) }]);
igual('un PDF entra con su nombre', uno.adjuntos[0].filename, 'Ficha técnica panel.pdf');
igual('y su peso', uno.bytes, 300);
igual('con la cabecera «data:» delante también', extras([{ nombre: 'foto.JPG', base64: 'data:image/jpeg;base64,' + b64(40) }]).adjuntos[0].content, b64(40));
igual('con relleno al final', extras([{ nombre: 'a.txt', base64: 'QQ==' }]).adjuntos.length, 1);
igual('las barras del nombre no pasan', extras([{ nombre: '../../etc/plano:1.dwg', base64: b64(40) }]).adjuntos[0].filename, '.._.._etc_plano_1.dwg');
comprueba('un ejecutable no', /no se admite/.test(extras([{ nombre: 'instalar.exe', base64: b64(40) }]).error || ''));
comprueba('ni disfrazado de PDF por delante', /no se admite/.test(extras([{ nombre: 'factura.pdf.js', base64: b64(40) }]).error || ''));
comprueba('sin extensión, tampoco', /no se admite/.test(extras([{ nombre: 'archivo', base64: b64(40) }]).error || ''));
comprueba('ni solo la extensión', /no se admite/.test(extras([{ nombre: '.pdf', base64: b64(40) }]).error || ''));
comprueba('sin nombre, tampoco', /no se admite/.test(extras([{ base64: b64(40) }]).error || ''));
comprueba('vacío, no', /vacío o dañado/.test(extras([{ nombre: 'a.pdf', base64: '' }]).error || ''));
comprueba('con algo que no es Base64, no', /vacío o dañado/.test(extras([{ nombre: 'a.pdf', base64: 'esto no <es> base64' }]).error || ''));
comprueba('sin contenido, no', /vacío o dañado/.test(extras([{ nombre: 'a.pdf' }]).error || ''));
comprueba('un elemento nulo, no', !!extras([null]).error);
var seis = [1, 2, 3, 4, 5, 6].map(function (i) { return { nombre: 'f' + i + '.png', base64: b64(40) }; });
comprueba('seis son demasiados', /demasiados/.test(extras(seis).error || ''));
igual('cinco, sí', extras(seis.slice(0, 5)).adjuntos.length, 5);
igual('7,9 MB en uno, sí', extras([{ nombre: 'plano.pdf', base64: mb(7.9) }]).adjuntos.length, 1);
comprueba('8,2 MB en uno, no', /pesan demasiado/.test(extras([{ nombre: 'plano.pdf', base64: mb(8.2) }]).error || ''));
comprueba('ni entre dos de 4,2 MB', /pesan demasiado/.test(extras([{ nombre: 'a.pdf', base64: mb(4.2) }, { nombre: 'b.pdf', base64: mb(4.2) }]).error || ''));
igual('un nombre larguísimo se queda en 100, con su extensión', (function () { var n = ''; while (n.length < 180) n += 'x'; var r = extras([{ nombre: n + '.pdf', base64: b64(40) }]).adjuntos[0].filename; return r.length + ' ' + r.slice(-4); })(), '100 .pdf');

titulo('lo que deja elegir la app');
igual('un PDF pequeño', peExtraPega('ficha.pdf', 300000, []), '');
igual('la extensión, en mayúsculas', peExtraPega('IMG_0012.JPG', 300000, []), '');
comprueba('un tipo que no', /no se puede adjuntar/.test(peExtraPega('macro.xlsm', 1000, [])));
comprueba('sin extensión', /no se puede adjuntar/.test(peExtraPega('archivo', 1000, [])));
comprueba('vacío', /vacío/.test(peExtraPega('a.pdf', 0, [])));
var cinco = [1, 2, 3, 4, 5].map(function () { return { bytes: 1000 }; });
comprueba('el sexto', /Como mucho 5/.test(peExtraPega('a.pdf', 1000, cinco)));
comprueba('el que ya no cabe', /no cabe/.test(peExtraPega('b.pdf', 3 * 1048576, [{ bytes: 6 * 1048576 }])));
igual('el que cabe justo', peExtraPega('b.pdf', 2 * 1048576, [{ bytes: 6 * 1048576 }]), '');
igual('el peso, en KB', pesoTxt(300000), '293 KB');
igual('y en MB', pesoTxt(2621440), '2,5 MB');

titulo('y que estén enganchados');
var app = read(RUTA_TMP + '/app.js'), fn = read(RUTA_TMP + '/presupuesto-cliente.ts');
comprueba('la hoja tiene el botón de adjuntar', app.indexOf('data-a="presuEnviarAdjuntar"') > 0 && app.indexOf("if (a === 'presuEnviarAdjuntar') return A.presuEnviarAdjuntar();") > 0);
comprueba('y el de quitar', app.indexOf('data-a="presuEnviarQuitarAdj"') > 0 && app.indexOf("if (a === 'presuEnviarQuitarAdj') return A.presuEnviarQuitarAdj(d.id);") > 0);
comprueba('se mandan con el correo', app.indexOf('extras: (s.extras || []).map((x) => ({ nombre: x.nombre, base64: x.base64 }))') > 0);
comprueba('y se ven antes de confirmar', app.indexOf("'Y un adjunto extra'") > 0);
comprueba('si el servidor no los admite, se avisa', app.indexOf('SIN los adjuntos extra') > 0);
comprueba('la función los comprueba antes de marcar nada como enviado', fn.indexOf('const ex: any = extrasDelCorreo(b.extras);') > 0 && fn.indexOf('const ex: any = extrasDelCorreo(b.extras);') < fn.indexOf('for (const p of ordenados) {'));
comprueba('y van detrás de los PDF', fn.indexOf('adjuntos.concat(extras)') > 0);
comprueba('la función dice cuántos ha mandado', fn.indexOf('adjuntos_extra: extras.length') > 0);
comprueba('y queda en la bitácora del cliente', fn.indexOf("' · Adjuntos: ' + extras.map((x) => x.filename)") > 0);

resultado();
