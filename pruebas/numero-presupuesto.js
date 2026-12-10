/* El número del presupuesto (Enzo, 23-11-2026: «en los presupuestos que envío no
 * se manda el número; lo necesito en todos»). Lo da Teamleader en el nombre de
 * la oferta («Presupuesto 895») o, si se lo cambiaron, en la referencia de su
 * oportunidad. Aquí, lo que lo saca; y que la app lo ponga en el PDF, en el
 * nombre del archivo y no deje mandar un presupuesto sin él. */
load(RUTA_TMP + '/numero-presupuesto.js');
var numeroDeNombre = NUMERO.numeroDeNombre, numerosDeOportunidad = NUMERO.numerosDeOportunidad;

titulo('del nombre de la oferta en Teamleader');
igual('Presupuesto 895', numeroDeNombre('Presupuesto 895'), '895');
igual('otra oferta de la oportunidad', numeroDeNombre('Presupuesto 864-1'), '864-1');
igual('en alemán', numeroDeNombre('Angebot 846-1'), '846-1');
igual('en inglés', numeroDeNombre(' Quotation 844 '), '844');
igual('con algo escrito detrás ya no es el nombre de Teamleader', numeroDeNombre('Presupuesto 795-FV Deye'), '');
igual('nombre puesto a mano', numeroDeNombre('Presupuesto aislada 5 kw 15KWH BATERIAS'), '');
igual('otro nombre', numeroDeNombre('Batería Sonnen sB10 - 5.5kWh'), '');
igual('un decimal no es un número de oferta', numeroDeNombre('Presupuesto 7,14'), '');
igual('vacío', numeroDeNombre(null), '');

titulo('y si no, de la oportunidad, sin repetir');
var of = function (id, name, f) { return { id: id, name: name, created_at: '2026-11-' + f + 'T10:00:00+00:00' }; };
igual('una sola, con el nombre cambiado: la referencia', numerosDeOportunidad('845', [of('a', 'Batería Sonnen', '01')]).a, '845');
var tres = numerosDeOportunidad('795', [of('c', 'Presupuesto 795-FV Tesla', '03'), of('a', 'Presupuesto 795-FV Deye', '01'), of('b', 'Presupuesto 795-FV Fronius', '02')]);
igual('tres con el nombre cambiado: por orden de creación', [tres.a, tres.b, tres.c].join(' '), '795 795-1 795-2');
var mez = numerosDeOportunidad('439', [of('a', 'Instalación de 12 kWp', '01'), of('b', 'Presupuesto 439', '02'), of('c', 'Instalación con batería', '03')]);
igual('el nombre de Teamleader manda y los demás no lo repiten', [mez.a, mez.b, mez.c].join(' '), '439-1 439 439-2');
var dup = numerosDeOportunidad('500', [of('a', 'Presupuesto 500', '01'), of('b', 'Presupuesto 500', '02')]);
igual('dos con el mismo nombre: la segunda cambia', [dup.a, dup.b].join(' '), '500 500-1');
igual('sin referencia, solo las que lo llevan en el nombre', JSON.stringify(numerosDeOportunidad(null, [of('a', 'Presupuesto 12', '01'), of('b', 'Otra', '02')])), '{"a":"12"}');
igual('una referencia rara no vale', JSON.stringify(numerosDeOportunidad('A-12', [of('a', 'Otra', '01')])), '{}');

titulo('la app');
igual('el número de un presupuesto', numPresu({ tl_numero: ' 895 ' }), '895');
igual('sin número', numPresu({}), '');
igual('el archivo lleva el número', nombrePdfPresu({ titulo: 'Ana Riera · Fotovoltaica 5 kWp', tl_numero: '895' }), 'Presupuesto 895 · Ana Riera · Fotovoltaica 5 kWp.pdf');
igual('sin repetir «Presupuesto»', nombrePdfPresu({ titulo: 'Presupuesto Ana Riera', tl_numero: '864-1' }), 'Presupuesto 864-1 · Ana Riera.pdf');
igual('en alemán', nombrePdfPresu({ titulo: 'Ana Riera', tl_numero: '846' }, 'de'), 'Angebot 846 · Ana Riera.pdf');
igual('sin número, como antes', nombrePdfPresu({ titulo: 'Ana Riera' }), 'Presupuesto Ana Riera.pdf');
igual('«Nº» en los cuatro idiomas del PDF', ['es', 'en', 'ca', 'de'].map(function (k) { return idiomas.PDF[k].num; }).join(' '), 'Nº No. Núm. Nr.');
var fuente = read(RUTA_TMP + '/app.js');
comprueba('el PDF lleva el número en la cabecera', fuente.indexOf("esc(T.presupuesto)}${numPresu(d) ? ' · ' + esc(T.num || 'Nº') + ' ' + esc(numPresu(d)) : ''}") > 0);
comprueba('no se manda al cliente sin número', fuente.indexOf('no tiene número y no se manda sin él') > 0 && fuente.indexOf('await presuAsegurarNumero(d)') > 0);
comprueba('al subir, primero la oferta y después el PDF con su número', fuente.indexOf('primera = await visitasDB.presupuestoATeamleader(id, false, null)') > 0);

titulo('el descuento al pie, a la vista en Teamleader');
// Enzo, 9-12-2026: 18 ofertas con descuento llevaban semanas sin actualizarse («Discount not found»): el descuento iba con
// un nombre que no existe en la cuenta. Enzo, 10-12-2026: «el descuento que se aplica en el presupuesto luego no se aprecia
// en el Teamleader… aparece el total y ya». Ahora va aparte, con el nombre de allí, y las líneas por lo que valían antes.
var sumaV = function (l) { return Math.round(l.reduce(function (t, x) { return t + x.precio_venta * 100; }, 0)) / 100; };
var LIN = [{ cantidad: 1, precio_tarifa: 1000, precio_venta: 900 }, { cantidad: 2, precio_tarifa: 250, precio_venta: 450 }];
var o = NUMERO.ofertaParaTl({ dto_global_pct: 10, total_venta: 1350 }, LIN);
igual('el descuento va aparte, con el nombre que tiene en Teamleader', JSON.stringify(o.discounts), '[{"type":"percentage","value":10,"description":"dto"}]');
igual('y las líneas, por lo que valían antes del descuento', o.lineas.map(function (l) { return l.precio_venta; }).join(' '), '1000 500');
igual('las líneas de la app no se tocan', LIN.map(function (l) { return l.precio_venta; }).join(' '), '900 450');
igual('la reserva: como se mandaba antes, con el descuento dentro y sin descuento aparte', o.reserva.discounts.length + ' ' + sumaV(o.reserva.lineas), '0 1350');
igual('sin descuento, las líneas como están', JSON.stringify(NUMERO.ofertaParaTl({ dto_global_pct: 0, total_venta: 1350 }, LIN).discounts) + ' ' + sumaV(NUMERO.ofertaParaTl({ dto_global_pct: 0, total_venta: 1350 }, LIN).lineas), '[] 1350');
// Lo que hace Teamleader con lo que se le manda: quita el descuento al precio de una unidad, lo redondea y lo multiplica por la cantidad.
var comoTl = function (o) {
  var pb = Math.round(o.discounts[0].value * 100);
  return o.lineas.reduce(function (t, l) {
    var f = l.tl_una ? [1, l.precio_venta] : NUMERO.tlComoSeManda(l.cantidad, l.precio_venta);
    return t + Math.round(Math.round(f[0] * 1000) * NUMERO.tlPct(Math.round(f[1] * 100), 10000 - pb) / 1000);
  }, 0) / 100;
};
igual('Teamleader llega al mismo total', comoTl(o), 1350);
// El céntimo del redondeo: 8.699,75 × 0,90 = 7.829,775 → 7.829,78 (el caso de cadena.js).
o = NUMERO.ofertaParaTl({ dto_global_pct: 10, total_venta: 7829.78 }, [{ cantidad: 1, precio_tarifa: 8699.75, precio_venta: 7829.78 }]);
igual('una línea que acaba en medio céntimo', o.lineas[0].precio_venta + ' → ' + comoTl(o), '8699.75 → 7829.78');
// Visto el 10-12-2026 en una oferta real: 2 × 1.058,13 al 10 % le daba a Teamleader 1.904,64 (952,32 × 2) y no 1.904,63.
o = NUMERO.ofertaParaTl({ dto_global_pct: 10, total_venta: 2080.13 }, [{ cantidad: 2, precio_tarifa: 1058.13, precio_venta: 1904.63 }, { cantidad: 3, precio_tarifa: 65, precio_venta: 175.5 }]);
igual('la línea que por unidades no da su importe va como una sola unidad', o.lineas.map(function (l) { return (l.tl_una ? '1 × ' : l.cantidad + ' × ') + l.precio_venta; }).join(' · ') + ' → ' + comoTl(o), '1 × 2116.26 · 3 × 195 → 2080.13');
// Con descuento de línea: se manda lo que queda después de él y antes del descuento al pie.
o = NUMERO.ofertaParaTl({ dto_global_pct: 10, total_venta: 765 }, [{ cantidad: 1, precio_tarifa: 1000, dto_linea_pct: 15, precio_venta: 765 }]);
igual('con descuento de línea, lo que queda tras él', o.lineas[0].precio_venta + ' → ' + comoTl(o), '850 → 765');
// Una línea tocada a mano, que no sale de su tarifa: el importe más cercano que da su precio.
o = NUMERO.ofertaParaTl({ dto_global_pct: 15, total_venta: 1234.56 }, [{ cantidad: 3, precio_tarifa: 999, precio_venta: 1234.56 }]);
igual('una línea que no sale de su tarifa', comoTl(o), 1234.56);
o = NUMERO.ofertaParaTl({ dto_global_pct: 12.5, total_venta: 100.01 }, [{ precio_venta: 100.01 }]);
igual('sin tarifa ni cantidad', comoTl(o), 100.01);
o = NUMERO.ofertaParaTl({ dto_global_pct: 10, total_venta: 810 }, [{ cantidad: 1, precio_tarifa: 1000, precio_venta: 900 }, { cantidad: 1, precio_tarifa: -100, precio_venta: -90 }]);
igual('una línea en negativo', o.lineas[1].precio_venta + ' → ' + comoTl(o), '-100 → 810');
// Muchas líneas con céntimos raros: Teamleader tiene que llegar siempre al total de la app.
var raras = [], total = 0;
for (var k = 1; k <= 400; k++) { var v = Math.round((k * 37.13 + (k % 7) * 0.01) * 100) / 100; raras.push({ cantidad: (k % 5) + 1, precio_tarifa: k * 3.33, precio_venta: v }); total += Math.round(v * 100); }
[5, 7.5, 10, 15, 18, 20, 33.33, 50].forEach(function (pct) {
  var x = NUMERO.ofertaParaTl({ dto_global_pct: pct, total_venta: total / 100 }, raras);
  igual('400 líneas al ' + pct + ' %: mismo total', x.discounts.length + ' ' + comoTl(x), '1 ' + total / 100);
});
igual('un descuento del 100 % no se puede deshacer: va como antes', NUMERO.ofertaParaTl({ dto_global_pct: 100, total_venta: 0 }, [{ precio_venta: 0 }]).discounts.length, 0);
igual('con dos decimales', NUMERO.ofertaParaTl({ dto_global_pct: 7.456, total_venta: 1350 }, LIN).discounts[0].value, 7.46);
// Una oferta hecha en Teamleader que aquí no se ha recalculado: sus líneas vienen sin el descuento dentro.
var bruto = NUMERO.ofertaParaTl({ dto_global_pct: 10, total_venta: 1215 }, LIN);
igual('líneas sin el descuento dentro: van como están, con su descuento aparte', bruto.discounts[0].value + ' ' + bruto.discounts[0].description + ' ' + sumaV(bruto.lineas) + ' ' + bruto.reserva, '10 dto 1350 null');
igual('sin líneas, nada que mandar aparte', NUMERO.ofertaParaTl({ dto_global_pct: 5, total_venta: 0 }, null).discounts.length, 0);

titulo('los cambios hechos en Teamleader: una oferta sin tocar no cambia nada');
// 10-12-2026: un presupuesto con el 10 % al pie perdió el descuento porque la sincronización lo tomó por cambiado en
// Teamleader: comparaba el precio por unidad de allí (con el descuento dentro) con el precio de tarifa de aquí.
var APP = [{ descripcion: 'Instalación', cantidad: 1, precio_tarifa: 9700, dto_linea_pct: 0, precio_venta: 8730 },
           { descripcion: 'Elevador', cantidad: 4, precio_tarifa: 65, dto_linea_pct: 0, precio_venta: 234 },
           { descripcion: 'Batería', cantidad: 1, precio_tarifa: 3130, dto_linea_pct: 0, precio_venta: 2817 }];
var tl = function (filas) { return filas.map(function (f) { return { descripcion: f[0], cantidad: f[1], precio_tarifa: f[2], dto_linea_pct: f[3] || 0 }; }); };
var DENTRO = tl([['Instalación', 1, 8730], ['Elevador', 4, 58.5], ['Batería', 1, 2817]]);
var APARTE = tl([['Instalación', 1, 9700], ['Elevador', 4, 65], ['Batería', 1, 3130]]);
var tipos = function (c) { return c.pares.map(function (x) { return x.tipo || '-'; }).join(' '); };
var c = NUMERO.cambiosDeTl(APP, DENTRO, 10, 0);
igual('mandada con el descuento dentro (como hasta hoy): nada que traer', c.hay + ' · ' + tipos(c), 'false · dentro dentro dentro');
c = NUMERO.cambiosDeTl(APP, APARTE, 10, 10);
igual('mandada con el descuento aparte: nada que traer', c.hay + ' · ' + tipos(c), 'false · igual igual igual');
c = NUMERO.cambiosDeTl([{ descripcion: 'Con dto', cantidad: 2, precio_tarifa: 100, dto_linea_pct: 15, precio_venta: 153 }], tl([['Con dto', 2, 85]]), 10, 10);
igual('con descuento de línea, que va dentro del precio: tampoco', c.hay + ' · ' + tipos(c), 'false · igual');
c = NUMERO.cambiosDeTl([{ descripcion: 'Con dto', cantidad: 2, precio_tarifa: 100, dto_linea_pct: 15, precio_venta: 170 }], tl([['Con dto', 2, 85]]), 0, 0);
igual('y sin descuento al pie', c.hay + ' · ' + tipos(c), 'false · dentro');
c = NUMERO.cambiosDeTl([{ descripcion: 'Tercios', cantidad: 3, precio_tarifa: 33.33, dto_linea_pct: 0, precio_venta: 100 }], tl([['Tercios', 1, 100]]), 0, 0);
igual('una línea que fue como una sola unidad porque no se repartía al céntimo', c.hay + ' · ' + tipos(c), 'false · dentro');
igual('cómo se manda: 3 a 33,33 no da 100', NUMERO.tlComoSeManda(3, 100).join(' × ') + ' · ' + NUMERO.tlComoSeManda(4, 234).join(' × '), '1 × 100 · 4 × 58.5');
var larga = 'Descripción muy larga '; while (larga.length < 400) larga += 'con muchos detalles ';
c = NUMERO.cambiosDeTl([{ descripcion: larga, cantidad: 1, precio_tarifa: 50, precio_venta: 50 }], tl([[larga.slice(0, 255), 1, 50]]), 0, 0);
igual('una descripción de más de 255 letras (allí llega cortada) sigue siendo la misma línea', c.hay + ' ' + c.quitadas.length + ' ' + c.nuevas.length, 'false 0 0');

titulo('los cambios hechos en Teamleader: los de verdad');
var otra = tl([['Instalación', 1, 8730], ['Elevador', 5, 58.5], ['Batería', 1, 2817]]);
c = NUMERO.cambiosDeTl(APP, otra, 10, 0);
igual('una cantidad cambiada allí', c.hay + ' · ' + tipos(c) + ' · ' + c.dtoCambia, 'true · dentro - dentro · false');
c = NUMERO.cambiosDeTl(APP, tl([['Instalación', 1, 9000], ['Elevador', 4, 65], ['Batería', 1, 3130]]), 10, 10);
igual('un precio cambiado allí, con el descuento aparte', c.hay + ' · ' + tipos(c), 'true · - igual igual');
c = NUMERO.cambiosDeTl(APP, APARTE, 10, 15);
igual('el descuento al pie cambiado allí', c.hay + ' ' + c.dtoCambia, 'true true');
c = NUMERO.cambiosDeTl(APP, APARTE, 10, 0);
igual('el descuento al pie quitado allí', c.hay + ' ' + c.dtoCambia, 'true true');
c = NUMERO.cambiosDeTl(APP, DENTRO, 10, 5);
igual('un descuento puesto allí encima de los precios netos', c.hay + ' ' + c.dtoCambia, 'true true');
c = NUMERO.cambiosDeTl(APP, tl([['Instalación', 1, 8730], ['Batería', 1, 2817], ['Otra cosa', 2, 10]]), 10, 0);
igual('una línea quitada y otra nueva', c.hay + ' ' + c.quitadas.map(function (l) { return l.descripcion; }) + ' ' + c.nuevas.map(function (t) { return t.descripcion; }), 'true Elevador Otra cosa');
c = NUMERO.cambiosDeTl(APP, tl([['Instalación', 1, 9700, 10], ['Elevador', 4, 65], ['Batería', 1, 3130]]), 10, 10);
igual('un descuento de línea puesto allí', c.hay + ' · ' + tipos(c), 'true · - igual igual');
igual('el importe de una línea de allí, con el descuento al pie quitado', NUMERO.tlTotalDeLinea({ cantidad: 4, precio_tarifa: 65 }, 10) + ' ' + NUMERO.tlTotalDeLinea({ cantidad: 1, precio_tarifa: 8699.75 }, 10) + ' ' + NUMERO.tlTotalDeLinea({ cantidad: 2, precio_tarifa: 100, dto_linea_pct: 15 }, 10) + ' ' + NUMERO.tlTotalDeLinea({ cantidad: 4, precio_tarifa: 58.5 }, 0), '234 7829.78 153 234');
c = NUMERO.cambiosDeTl([{ descripcion: 'Dos', cantidad: 2, precio_tarifa: 1058.13, dto_linea_pct: 0, precio_venta: 1904.63 }], tl([['Dos', 1, 2116.26]]), 10, 10);
igual('la línea mandada como una sola unidad con el descuento aparte tampoco es un cambio', c.hay + ' · ' + tipos(c), 'false · igual');
