/* El estudio solar: el cliente, la vista en 3D y el informe para imprimir.
 * Enzo, 9-12-2026: «necesitaría poder asignar un cliente al estudio solar… y más variedad de inversores, no veo los
 * Enphase»; «necesito poder exportarlo o imprimir, y vista en 3D». */
var ES = MODULOS['estudio-solar.js'];
function cerca(nombre, a, b, tol) { comprueba(nombre + ' (' + a + ' ≈ ' + b + ')', Math.abs(a - b) <= (tol == null ? 0.01 : tol)); }
S.users = [{ id: 'u5', nombre: 'Fabrizio', rol: 'presupuestos', activo: true }, { id: 'u2', nombre: 'Jaime', rol: 'jefe', activo: true }];
V.user = { id: 'u5' };

// Un tejado a dos aguas de 10 × 8 m: el faldón sur (alero abajo) y el norte (alero arriba), con la cumbrera en medio.
var kk = ES.metrosPorGrado(39.57), geo = function (l) { return l.map(function (q) { return [39.57 + q[1] / kk.lat, 2.65 + q[0] / kk.lng]; }); };
var PANEL = { clave: 'p', marca: 'Solar Ejemplo', modelo: 'SE-510', wp: 510, largo_m: 1.961, ancho_m: 1.134, vmpp: 33.7, impp: 15.14, isc: 15.93, fuente: 'ficha de ejemplo' };
var faldon = function (id, nombre, pts, az, extra) { return Object.assign({ id: id, nombre: nombre, puntos: geo(pts), azimut: az, alero: 0, obstaculos: [], quitados: [], tipo: 'inclinada', inclinacion: 30, orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02, margen_obst: 0.2 }, extra || {}); };
var SUR = faldon('S', 'Faldón sur', [[0, 0], [10, 0], [10, 4], [0, 4]], 0), NORTE = faldon('N', 'Faldón norte', [[0, 4], [10, 4], [10, 8], [0, 8]], 180);

titulo('la escena en 3D');
var calc = { S: ES.calcularFaldon(SUR, PANEL), N: ES.calcularFaldon(NORTE, PANEL) };
var e = ES.escena3D([SUR, NORTE], calc);
igual('un bloque por faldón', e.bloques.length, 2);
var bs = e.bloques[0], bn = e.bloques[1], zs = bs.techo.map(function (p) { return p[2]; }), zn = bn.techo.map(function (p) { return p[2]; });
igual('sin decir nada, el alero está a 3 m', Math.min.apply(null, zs), 3);
cerca('y a 4 m de fondo con 30° sube 4 × tan 30° = 2,31 m', Math.max.apply(null, zs) - 3, 4 * Math.tan(Math.PI / 6), 0.02);
cerca('los dos faldones se juntan en la cumbrera, a la misma altura', Math.max.apply(null, zs), Math.max.apply(null, zn), 0.02);
comprueba('el lado alto del sur es el del norte (y = 4) y el del norte también', bs.techo.filter(function (p) { return p[2] > 5; }).every(function (p) { return Math.abs(p[1]) < 0.1; }) && bn.techo.filter(function (p) { return p[2] > 5; }).every(function (p) { return Math.abs(p[1]) < 0.1; }));
igual('los paneles puestos, todos', bs.paneles.length + bn.paneles.length, calc.S.n + calc.N.n);
comprueba('cada panel, pegado a su cubierta (6 cm por encima)', bs.paneles.every(function (p) { return p.pts.every(function (q) { var z = bs.plano.z0 + (q[0] * bs.plano.v[0] + q[1] * bs.plano.v[1] - bs.plano.vmin) * bs.plano.tan; return Math.abs(q[2] - z - 0.06) < 1e-6; }); }));
var alto = ES.escena3D([Object.assign({}, SUR, { altura: '6,5' }), NORTE], calc);
igual('la altura del alero se escribe en cada faldón (con coma)', Math.min.apply(null, alto.bloques[0].techo.map(function (p) { return p[2]; })), 6.5);
igual('y el otro sigue en 3 m', alto.bloques[1].altura, 3);
igual('una altura absurda no rompe el dibujo', ES.escena3D([Object.assign({}, SUR, { altura: 'abc' })], calc).bloques[0].altura, 3);
igual('sin faldones no hay escena', ES.escena3D([], {}), null);
var quit = ES.calcularFaldon(Object.assign({}, SUR, { quitados: [ES.aGeo(calc.S.paneles[0].centro, calc.S.origen)] }), PANEL);
igual('un panel quitado a mano no sale', ES.escena3D([SUR], { S: quit }).bloques[0].paneles.length, calc.S.n - 1);
var PLANA = faldon('P', 'Cubierta', [[0, 0], [10, 0], [10, 8], [0, 8]], 0, { tipo: 'plana', inclinacion: 15, sep_fila: 1.2 }), cp = ES.calcularFaldon(PLANA, PANEL), ep = ES.escena3D([PLANA], { P: cp });
comprueba('cubierta plana: el techo es horizontal', ep.bloques[0].techo.every(function (p) { return p[2] === 3; }));
var pp = ep.bloques[0].paneles[0].pts.map(function (q) { return q[2]; });
cerca('y cada panel va levantado: 1,961 m × sen 15° = 0,51 m', Math.max.apply(null, pp) - Math.min.apply(null, pp), 1.961 * Math.sin(15 * Math.PI / 180), 0.01);
var CHIM = Object.assign({}, SUR, { obstaculos: [geo([[4, 1], [5, 1], [5, 2], [4, 2]])] });
igual('un obstáculo sale como un bloque sobre la cubierta', ES.escena3D([CHIM], { S: ES.calcularFaldon(CHIM, PANEL) }).bloques[0].obstaculos.length, 1);

titulo('la cámara y el orden de pintado');
var arriba = ES.camara3D(0, 90), p2 = arriba.a2([3, 7, 5]);
cerca('desde arriba, el este queda a la derecha', p2[0], 3, 1e-9);
cerca('y el norte, arriba', p2[1], 7, 1e-9);
var caras = ES.caras3D(e, arriba);
comprueba('desde arriba se ven las dos cubiertas, del derecho', caras.filter(function (c) { return c.tipo === 'techo'; }).length === 2 && caras.every(function (c) { return !c.debajo; }));
igual('y todos los paneles', caras.filter(function (c) { return c.tipo === 'panel'; }).length, calc.S.n + calc.N.n);
comprueba('cada panel se pinta después de su cubierta', (function () { var visto = {}; return caras.every(function (c) { if (c.tipo === 'techo') visto[c.bloque] = true; return c.tipo !== 'panel' || visto[c.bloque]; }); })());
var sur = ES.caras3D(e, ES.camara3D(0, 25));
igual('mirando desde el sur, casi de lado, el faldón norte queda detrás: se pinta antes', sur.filter(function (c) { return c.tipo === 'techo'; })[0].bloque, 'N');
comprueba('y sus paneles no se ven (la cubierta se ve por debajo)', sur.filter(function (c) { return c.tipo === 'panel' && c.bloque === 'N'; }).length === 0 && sur.filter(function (c) { return c.tipo === 'techo' && c.bloque === 'N'; })[0].debajo);
igual('girando media vuelta es el sur el que queda detrás', ES.caras3D(e, ES.camara3D(180, 25)).filter(function (c) { return c.tipo === 'techo'; })[0].bloque, 'S');
comprueba('las paredes van del suelo a la cubierta', caras.filter(function (c) { return c.tipo === 'pared'; }).every(function (c) { return c.pts[0][2] === 0 && c.pts[1][2] === 0 && c.pts[2][2] >= 3; }));

titulo('la foto aérea del suelo');
var f = ES.fotoAerea(e, 1400);
comprueba('se pide al WMS del PNOA (IGN), que deja usarla en un lienzo', /^https:\/\/www\.ign\.es\/wms-inspire\/pnoa-ma\?/.test(f.url) && /LAYERS=OI\.OrthoimageCoverage/.test(f.url) && /CRS=EPSG:3857/.test(f.url));
comprueba('cubre el tejado y un margen alrededor', f.caja.minx < e.caja.minx - 5 && f.caja.maxx > e.caja.maxx + 5 && f.caja.miny < e.caja.miny - 5 && f.caja.maxy > e.caja.maxy + 5);
comprueba('con 12 píxeles por metro como mucho', f.w <= Math.round((f.caja.maxx - f.caja.minx) * 12) && f.w <= 1400 && f.h <= 1400);
var bb = /BBOX=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)/.exec(f.url), ancho = (Number(bb[3]) - Number(bb[1])) * Math.cos(39.57 * Math.PI / 180);
cerca('el recuadro pedido mide lo mismo que la caja (en metros de Mercator, corregidos por la latitud)', ancho, f.caja.maxx - f.caja.minx, 0.3);
igual('la misma escena pide siempre la misma foto', ES.fotoAerea(ES.escena3D([SUR, NORTE], calc), 1400).url, f.url);

titulo('el cliente del estudio');
var E = esEstado();
E.cat = { paneles: [PANEL], panel_defecto: 'p', inversores: [], temperaturas: { minima: -10, celula_max: 70 }, perdidas_pct: 14 };
var pintado = 0; render = function () { pintado++; };
esAbrirDatos({ id: 's1', nombre: 'Casa Vidal', cliente_id: 'c1', cliente: { id: 'c1', nombre: 'Pep Vidal', direccion: 'Carrer Nou 3', poblacion: 'Inca' }, direccion: 'Carrer Nou 3, Inca', lat: 39.57, lng: 2.65, datos: { panel: 'p', faldones: [SUR, NORTE] }, resultado: null });
igual('al abrir un estudio guardado, trae a su cliente', E.d.cliente_id + ' · ' + E.d.cliente_nombre + ' · ' + E.d.cliente_dir, 'c1 · Pep Vidal · Carrer Nou 3, Inca');
comprueba('y lo enseña arriba, con «Cambiar»', /Pep Vidal/.test(esClienteHTML()) && /data-a="es_cliCambiar"/.test(esClienteHTML()) && !/data-f="es:cli"/.test(esClienteHTML()));
comprueba('con el tejado ya dibujado no ofrece ir a su dirección', !/es_cliDir/.test(esClienteHTML()));
A.es('es_cliCambiar', {});
comprueba('«Cambiar» abre el buscador, con «Cancelar»', /data-f="es:cli"/.test(esClienteHTML()) && /es_cliCancelar/.test(esClienteHTML()));
E.cliRes = [{ id: 'c2', nombre: 'Maria Ejemplo', direccion: 'Plaça Major 1', poblacion: 'Sineu', telefono: '600 000 000' }];
comprueba('los resultados, con su dirección y su teléfono', /Maria Ejemplo/.test(esCliResHTML()) && /Plaça Major 1, Sineu · 600 000 000/.test(esCliResHTML()) && /data-a="es_cliente" data-id="c2"/.test(esCliResHTML()));
E.sucio = false; A.es('es_cliente', { id: 'c2' });
igual('al tocar uno, el estudio pasa a ser suyo', E.d.cliente_id + ' · ' + E.d.cliente_nombre + ' · ' + E.d.cliente_dir, 'c2 · Maria Ejemplo · Plaça Major 1, Sineu');
comprueba('queda por guardar, y el buscador se cierra', E.sucio === true && E.cliAbierto === false && E.cliRes === null);
igual('el nombre del estudio no se toca si ya tenía', E.d.nombre, 'Casa Vidal');
igual('ni la dirección del tejado, que ya estaba puesta', E.busq, 'Carrer Nou 3, Inca');
E.cliRes = []; A.es('es_cliCambiar', {}); E.cliRes = [];
comprueba('si no sale nadie, dice que se dé de alta en Clientes', /dalo de alta antes en <b>Clientes<\/b>/.test(esCliResHTML()) && /es_cliQuitar/.test(esCliResHTML()));
A.es('es_cliQuitar', {});
comprueba('se puede dejar el estudio sin cliente', E.d.cliente_id === null && E.d.cliente_nombre === '' && /data-f="es:cli"/.test(esClienteHTML()));
esAbrirDatos(null);
esBuscar = function () { esBuscar.veces = (esBuscar.veces || 0) + 1; };
E.cliRes = [{ id: 'c2', nombre: 'Maria Ejemplo', direccion: 'Plaça Major 1', poblacion: 'Sineu' }]; A.es('es_cliente', { id: 'c2' });
igual('en un estudio nuevo, el cliente le da el nombre', E.d.nombre, 'Maria Ejemplo');
igual('y su dirección va al buscador del mapa', E.busq + ' · ' + (esBuscar.veces || 0), 'Plaça Major 1, Sineu · 1');
comprueba('la dirección del estudio sigue sin poner: hay que elegirla entre las que salgan', E.d.direccion === '');
comprueba('sin tejado dibujado, ofrece «Ir a su dirección»', /data-a="es_cliDir"/.test(esClienteHTML()));

titulo('guardar y la lista');
var guardado = null; visitasDB = { guardarEstudio: function (fila) { guardado = fila; return Promise.resolve({ id: 's9' }); } };
esAbrirDatos({ id: 's1', nombre: 'Casa Vidal', cliente_id: 'c1', cliente: { id: 'c1', nombre: 'Pep Vidal' }, direccion: 'Inca', lat: 39.57, lng: 2.65, datos: { panel: 'p', faldones: [Object.assign({}, SUR, { altura: '5' }), NORTE] } });
esGuardar();
igual('se guarda de quién es', guardado.cliente_id, 'c1');
igual('y la altura del alero, con el faldón', guardado.datos.faldones[0].altura, '5');
comprueba('la altura no cambia el cálculo: los strings siguen valiendo', (function () { var a = esFirma(); E.d.faldones[0].altura = '9'; return a === esFirma(); })());
E.lista = [{ id: 's1', nombre: 'Casa Vidal', cliente_id: 'c1', cliente: { nombre: 'Pep Vidal' }, direccion: 'Inca', n_paneles: 12, kwp: 6.12, kwh_anual: 9000, updated_at: '2026-12-01T10:00:00Z' },
  { id: 's2', nombre: 'Nave', cliente_id: null, cliente: null, direccion: 'Polígono de Marratxí', n_paneles: 0, kwp: 0, kwh_anual: null, updated_at: '2026-12-02T10:00:00Z' }];
E.filtro = '';
comprueba('en la lista, cada estudio con su cliente, y el que no tiene lo dice', /Pep Vidal · Inca/.test(esListaHTML()) && /Sin cliente/.test(esListaHTML()));
E.filtro = 'vidal';
comprueba('se busca por cliente', /Casa Vidal/.test(esListaHTML()) && !/Nave/.test(esListaHTML()));
E.filtro = 'marratx';
comprueba('o por dirección', !/Casa Vidal/.test(esListaHTML()) && /Nave/.test(esListaHTML()));
E.filtro = 'zzz';
comprueba('y si no hay ninguno, lo dice', /Ningún estudio con ese nombre/.test(esListaHTML()));
E.filtro = '';
var ficha = estudiosClienteHTML({ id: 'c1', nombre: 'Pep Vidal' });
comprueba('en la ficha del cliente salen sus estudios, y solo los suyos', /Casa Vidal/.test(ficha) && !/Nave/.test(ficha) && /data-a="es_abrir" data-id="s1"/.test(ficha));
comprueba('con «+ Nuevo estudio» para él', /data-a="es_nuevoCliente" data-id="c1"/.test(ficha));
comprueba('a un cliente sin estudios le dice que no tiene ninguno', /Ninguno todavía/.test(estudiosClienteHTML({ id: 'c7', nombre: 'Otro' })));
V.user = { id: 'u2' };
igual('quien no ve la pestaña Solar (un jefe de obra) no ve esa tarjeta', estudiosClienteHTML({ id: 'c1', nombre: 'Pep Vidal' }), '');
V.user = { id: 'u5' };

titulo('el informe para imprimir');
esAbrirDatos({ id: 's1', nombre: 'Casa Vidal', cliente_id: 'c1', cliente: { id: 'c1', nombre: 'Pep Vidal', direccion: 'Carrer Nou 3', poblacion: 'Inca' }, direccion: 'Carrer Nou 3, Inca', lat: 39.57, lng: 2.65, datos: { panel: 'p', faldones: [SUR, NORTE] }, resultado: null });
var n = esTotales().n, h = esInformeHTML({ plano: 'data:image/jpeg;base64,AAAA', vista: 'data:image/jpeg;base64,BBBB' });
comprueba('lleva el nombre, el cliente y la dirección', /ESTUDIO SOLAR/.test(h) && /Casa Vidal/.test(h) && /Pep Vidal/.test(h) && /Carrer Nou 3, Inca/.test(h));
comprueba('los paneles con su modelo y la potencia pico en kWp', h.indexOf(n + ' × Solar Ejemplo SE-510 de 510 Wp') > 0 && h.indexOf(esCifra(n * 0.51, 2) + ' kWp') > 0);
comprueba('el plano y la vista en 3D', /src="data:image\/jpeg;base64,AAAA"/.test(h) && /src="data:image\/jpeg;base64,BBBB"/.test(h) && /con el norte arriba/.test(h) && /alturas son aproximadas/.test(h));
comprueba('la tabla de faldones, con orientación e inclinación', /Faldón sur/.test(h) && /Faldón norte/.test(h) && /<td>Sur<\/td>/.test(h) && /30°/.test(h));
comprueba('sin calcular, lo dice y no inventa producción', /Sin strings ni producción/.test(h) && !/Producción estimada/.test(h));
comprueba('y avisa de que es una estimación sobre la foto aérea, sin sombras', /foto aérea del PNOA/.test(h) && /se confirman en la visita/.test(h) && /no cuenta las sombras/.test(h));
E.d.inversor = 'enphase-iq8ac';
E.d.resultado = { firma: esFirma(), panel: PANEL, temperaturas: { minima: -10, celula_max: 70 }, perdidas_pct: 14, avisos: [],
  produccion: { faldones: [{ id: 'S', nombre: 'Faldón sur', kwp: 3.06, azimut: 0, inclinacion: 30, kwh_kwp: 1600, kwh: 4896 }], kwp: 3.06, kwh: 4896, kwh_kwp: 1600, mensual: [200, 250, 380, 450, 520, 560, 590, 540, 430, 340, 230, 190] },
  candidatos: [{ clave: 'enphase-iq8ac', nombre: 'Enphase IQ 8AC', marca: 'enphase', tipo: 'micro', kw: 4.32, fases: 1, ok: true, supera: false, ratio: 1.42, unidades: 12, n_ramales: 2, avisos: 1, seguidores: 0, n_strings: 0 },
    { clave: 'enphase-iq8p', nombre: 'Enphase IQ 8P', marca: 'enphase', tipo: 'micro', kw: 5.7, fases: 1, ok: false, supera: false, ratio: 1.07, unidades: 0, n_ramales: 0, avisos: 1, seguidores: 0, n_strings: 0 },
    { clave: 'x', nombre: 'Híbrido 5', marca: 'deye', kw: 5, fases: 1, ok: true, supera: false, ratio: 1.22, seguidores: 2, n_strings: 2, avisos: 0 }],
  inversor: { clave: 'enphase-iq8ac', nombre: 'Enphase IQ 8AC', marca: 'enphase', tipo: 'micro', kw: 4.32, fases: 1, vdc_max: 60, v_mpp_min: 28, v_mpp_max: 45, va: 360, p_dc_max: 530, idc_max: 14, isc_modulo: 20, i_ca: 1.59, fuente: 'Enphase, ficha técnica de ejemplo' },
  reparto: { ok: true, tipo: 'micro', total: 12, conectados: 12, sobran: 0, kw_ca: 4.32, ratio: 1.42, fases: 1, fases_supuestas: true, unidades: 12, ramal_max: 11, cable_max: 8, voc_frio_panel: 44.01, vmpp_calor_panel: 29.3, mppt: [],
    ramales: [{ ramal: 1, n: 6, w_ca: 2160, i_ca: 9.54, faldones: [{ id: 'S', nombre: 'Faldón sur', n: 6 }] }, { ramal: 2, n: 6, w_ca: 2160, i_ca: 9.54, faldones: [{ id: 'S', nombre: 'Faldón sur', n: 2 }, { id: 'N', nombre: 'Faldón norte', n: 4 }] }],
    strings: [{ etiqueta: 'R1', mppt: 1, ramal: 1, grupo: 0, faldon: 'S', paneles: 6 }, { etiqueta: 'R2', mppt: 2, ramal: 2, grupo: 1, faldon: 'S', paneles: 2 }, { etiqueta: 'R2', mppt: 2, ramal: 2, grupo: 1, faldon: 'N', paneles: 4 }], avisos: ['El panel da 15,1 A…'] } };
if (esFirma() !== E.d.resultado.firma) comprueba('la firma del ejemplo cuadra', false);
h = esInformeHTML({ plano: 'data:,', vista: 'data:,' });
comprueba('calculado: la producción estimada, con los meses en cifras', /Producción estimada/.test(h) && h.indexOf(esCifra(4896) + ' kWh al año') > 0 && />590</.test(h) && /kWh de cada mes/.test(h));
comprueba('con micros: cuántos, su potencia de salida y la leyenda por ramal', /12 × Enphase IQ 8AC \(4,32 kW de salida\)/.test(h) && /Cada color es un ramal de microinversores/.test(h) && /Ramal 2 · 6 micros/.test(h));
comprueba('la tabla de ramales, con el que sigue en el otro faldón', /2 en Faldón sur, 4 en Faldón norte/.test(h) && /Hasta 11 micros por circuito de 20 A en monofásico/.test(h));
comprueba('y los avisos del cálculo', /El panel da 15,1 A/.test(h));

titulo('los micros en la pantalla');
var res = esResultadoHTML();
comprueba('en la lista: «uno por panel», con sus micros y sus ramales', /uno por panel/.test(res) && /12 micros · 4,32 kW de salida · 2 ramales en monofásico · panel \/ micro 1,42/.test(res));
comprueba('el que no vale con el panel, detrás de «Ver también»', !/Enphase IQ 8P/.test(res) && /Ver también los 1 que no encajan/.test(res));
E.verTodos = true;
comprueba('y al verlos todos dice por qué', /no vale con este panel/.test(esResultadoHTML()));
E.verTodos = false;
comprueba('el chip de la marca', /data-a="es_marca" data-m="enphase"[^>]*>Enphase</.test(res) && /data-m="deye"[^>]*>Deye</.test(res));
comprueba('lo que se ha mirado del panel contra la entrada del micro, y de qué ficha', /44,0 V en vacío a -10 °C \(admite 60 V\)/.test(res) && /cortocircuito de 15,9 A \(admite 20 A\)/.test(res) && /Enphase, ficha técnica de ejemplo/.test(res));
var st = esStringsDeFaldones();
igual('el ramal que sigue en el otro faldón lleva el mismo color', st.S.filter(function (x) { return x.string === 1; }).length + ' ' + st.N.filter(function (x) { return x.string === 1; }).length, '2 4');
var col = esColores3D();
comprueba('y en el 3D cada panel va con el color de su ramal', col.colorPanel('S', st.S[0].panel) === ES.COLORES_STRING[st.S[0].string] && col.colorFaldon('N') === ES.COLORES_FALDON[1]);

titulo('la altura del alero y los botones');
var ficha2 = esFaldonHTML(E.d.faldones[0], 0);
comprueba('la ficha del faldón pide la altura del alero, 3 m si no se ha escrito', /data-f="es:altura" value="3"/.test(ficha2) && /Altura del alero \(m\), para el 3D/.test(ficha2));
A.esCampo('altura', '6,5');
igual('y se guarda tal cual se escribe', E.d.faldones[0].altura, '6,5');
var lado = esLadoHTML();
comprueba('con paneles, deja imprimir el informe y bajarlo en PDF', /data-a="es_imprimir"/.test(lado) && /data-a="es_pdf"/.test(lado));
comprueba('la pantalla lleva el conmutador Mapa / 3D', /data-a="es_ver" data-v="mapa"/.test(esVerHTML()) && /data-a="es_ver" data-v="3d"/.test(esVerHTML()) && /class="on" data-a="es_ver" data-v="mapa"/.test(esVerHTML()));
esAbrirDatos(null);
comprueba('sin paneles, no hay nada que imprimir', !/es_imprimir/.test(esLadoHTML()));
resultado();
