/* La sección Presupuestos: la lista, el alta sin visita y la ficha de uno
 * guardado. Lo que importa aquí es qué datos se le mandan al motor cuando no
 * hay visita, y que solo entre quien debe. */
setTimeout(function () {
  var app = nodo();
  document.querySelector = function (q) { return q === '#app' ? app : nodo(); };
  S.users = [
    { id: 'u9', nombre: 'Ramon', rol: 'presupuestos', activo: true },
    { id: 'u1', nombre: 'Bayron', rol: 'jefe', activo: true },
    { id: 'u0', nombre: 'Admin', rol: 'admin', activo: true },
  ];
  V.user = { id: 'u9' };

  titulo('quién entra');
  comprueba('presupuestos sí', verMotor());
  V.user = { id: 'u0' }; comprueba('Administración sí', verMotor());
  V.user = { id: 'u1' }; comprueba('un jefe de obra no', !verMotor());
  V.user = { id: 'u9' };

  titulo('la lista');
  V.presuLista = { cargado: true, cargando: false, error: null, vista: 'lista', filas: [
    { id: 'p1', categoria: 'aire_acondicionado', titulo: 'Aire acondicionado · Casa de Ana',
      total_venta: 4321.5, estado: 'generado', created_at: new Date().toISOString(), cliente: { nombre: 'Ana' }, visita: null },
    { id: 'p2', categoria: 'aire_acondicionado', titulo: null, total_venta: 998,
      estado: 'revisar', created_at: new Date().toISOString(), cliente: { nombre: 'Gil' }, visita: { codigo: 'V-12' } },
  ] };
  var h = vPresupuestos();
  comprueba('sale el suelto y el de la visita', h.indexOf('Casa de Ana') > -1 && h.indexOf('Visita V-12') > -1);
  comprueba('el que hay que revisar va marcado', h.indexOf('Pendiente de revisar') > -1);
  comprueba('sin visita lo dice', h.indexOf('Sin visita') > -1);
  comprueba('botón de nuevo', h.indexOf('data-a="presuNuevo"') > -1);
  comprueba('en lista, botón para pasar al tablero', h.indexOf('data-a="presuVista"') > -1 && h.indexOf('>Tablero<') > -1 && h.indexOf('tb-wrap') === -1);
  V.presuLista.buscar = 'gil';
  h = vPresupuestos();
  comprueba('el buscador deja solo lo que casa (por cliente)', h.indexOf('Casa de Ana') === -1 && h.indexOf('Visita V-12') > -1);
  V.presuLista.buscar = 'nadie con esto';
  comprueba('sin resultados, lo dice', vPresupuestos().indexOf('Ningún presupuesto con eso') > -1);
  V.presuLista.buscar = '';

  titulo('el tablero de presupuestos (17-12-2026)');
  var hoyT = new Date().toISOString();
  V.presuLista.vista = 'tablero';
  V.presuLista.filas = [
    { id: 't1', categoria: 'solar', titulo: 'Nave del polígono', total_venta: 1000, estado: 'generado', created_at: hoyT, cliente: { nombre: 'Talleres Uno' } },
    { id: 't2', categoria: 'solar', titulo: null, total_venta: 2000, estado: 'generado', tl_quotation_id: 'x', tl_numero: '77', revisado_at: hoyT, created_at: hoyT, cliente: { nombre: 'Marta Dos' } },
    { id: 't3', categoria: 'aerotermia', titulo: 'Aerotermia chalet', total_venta: 3000, estado: 'enviado', revisado_at: hoyT, enviado_cliente_at: '2026-12-01T10:00:00Z', created_at: hoyT, cliente: { nombre: 'Pere Tres' } },
    { id: 't4', categoria: 'aerotermia', titulo: 'Pide cambios', total_venta: 3500, estado: 'enviado', revisado_at: hoyT, enviado_cliente_at: '2026-11-01T10:00:00Z', comentario_cliente_at: hoyT, comentario_cliente_tipo: 'modificacion', respuesta_cliente: 'pendiente', created_at: hoyT, cliente: { nombre: 'Lluc Cuatro' } },
    { id: 't5', categoria: 'solar', titulo: 'Aceptado', total_venta: 4000, respuesta_cliente: 'aceptado', respondido_at: hoyT, created_at: hoyT, cliente: { nombre: 'Aina Cinco' } },
    { id: 't6', categoria: 'solar', titulo: 'Rechazado', total_venta: 5000, respuesta_cliente: 'rechazado', created_at: hoyT, cliente: null },
    { id: 't7', categoria: 'solar', titulo: 'Caducado', total_venta: 6000, respuesta_cliente: 'caducado', created_at: hoyT, cliente: { nombre: 'Biel Siete' } },
  ];
  igual('cada presupuesto, en su columna', V.presuLista.filas.map(presuColumna).join(' '), 'revisar enviar esperando esperando aceptado rechazado caducado');
  var colsT = presuColumnas(V.presuLista.filas);
  igual('seis columnas, también las vacías, en el orden del proceso', colsT.map(function (c) { return c.k + ':' + c.presus.length; }).join(' '), 'revisar:1 enviar:1 esperando:2 aceptado:1 rechazado:1 caducado:1');
  igual('en «esperando», primero el que pide algo aunque se enviara antes', colsT[2].presus.map(function (p) { return p.id; }).join(' '), 't4 t3');
  h = vPresupuestos();
  comprueba('por defecto sale el tablero, con sus columnas', h.indexOf('tb-wrap') > -1 && h.indexOf('Por revisar') > -1 && h.indexOf('Revisados · por enviar') > -1 && h.indexOf('Enviados · esperando') > -1 && h.indexOf('Caducados') > -1);
  comprueba('la tarjeta lleva el nombre del presupuesto, el cliente y el número', h.indexOf('Nave del polígono') > -1 && h.indexOf('Talleres Uno') > -1 && h.indexOf('Nº 77') > -1);
  comprueba('sin nombre, el del cliente', h.indexOf('<div class="n">Marta Dos</div>') > -1);
  comprueba('el que pide cambios va marcado', h.indexOf('El cliente pide cambios') > -1);
  comprueba('sin cliente, lo avisa', h.indexOf('Sin cliente') > -1);
  comprueba('las tarjetas abren el presupuesto y no se arrastran', h.indexOf('data-a="presuAbrir" data-id="t1"') > -1 && h.indexOf('draggable') === -1);
  comprueba('botón para volver a la lista', h.indexOf('>Lista<') > -1);
  V.presuLista.buscar = 'chalet';
  igual('el buscador filtra también el tablero', presusFiltrados().map(function (p) { return p.id; }).join(' '), 't3');
  V.presuLista.buscar = '77';
  igual('y por número', presusFiltrados().map(function (p) { return p.id; }).join(' '), 't2');
  V.presuLista.buscar = '';
  V.presuLista.ultimo = 't5';
  comprueba('el último abierto va resaltado', /tb-card ultimo" data-a="presuAbrir" data-id="t5"/.test(vPresupuestos()));
  V.presuLista.ultimo = null;
  V.presuLista.filas = [];
  comprueba('si no hay ninguno, lo explica', vPresupuestos().indexOf('Todavía no hay presupuestos') > -1);

  titulo('el alta sin visita');
  V.agenda.clientes = [{ id: 'c1', nombre: 'Ana Ferrer' }];
  V.agenda.cargado = true;
  A.presuNuevo();
  igual('empieza en aire acondicionado', V.suelto.cat, 'aire_acondicionado');
  h = vPresuNuevo();
  comprueba('pregunta equipos, y m² y metros por equipo', h.indexOf('Equipos, por unidad exterior') > -1 && h.indexOf('data-f="presuEstancia"') > -1);
  comprueba('los tipos de sistema', h.indexOf('Multisplit') > -1 && h.indexOf('Splits 1×1') > -1);
  V.suelto.cliente = 'ana';
  comprueba('busca el cliente en el CRM', vPresuNuevo().indexOf('Ana Ferrer') > -1);
  A.presuSueltoCliente('c1');
  igual('y se engancha', V.suelto.clienteId, 'c1');
  A.presuSueltoChip('cat', 'aerotermia');
  var ha = vPresuNuevo();
  comprueba('aerotermia pregunta potencia y circuitos', ha.indexOf('Potencia') > -1 && ha.indexOf('Circuitos') > -1);
  comprueba('y el agua caliente', ha.indexOf('200 l') > -1 && ha.indexOf('250 l') > -1);
  V.suelto.kw = '8'; V.suelto.circuitos = 2; V.suelto.acs = 200; V.suelto.sustituye = true;
  var da = datosDelSuelto(V.suelto);
  igual('manda la potencia', da.potencia_kw, 8);
  igual('un emisor por circuito', da.emisores_previstos.length, 2);
  igual('los litros de ACS', da.acs_litros_manual, 200);
  igual('y que había caldera', da.sistema_actual, 'caldera_gas');
  titulo('fotovoltaica sin visita');
  A.presuSueltoChip('cat', 'solar');
  var hs = vPresuNuevo();
  comprueba('pregunta inversor y suministro', hs.indexOf('Fronius') > -1 && hs.indexOf('Enphase (micros)') > -1 && hs.indexOf('Trifásico') > -1);
  comprueba('Fronius ofrece BYD, Reserva y Tesla', hs.indexOf('BYD') > -1 && hs.indexOf('Fronius Reserva') > -1 && hs.indexOf('>Tesla<') > -1);
  comprueba('y pregunta el backup', hs.indexOf('Con backup') > -1);
  V.suelto.paneles = '10';
  var ds = datosDelSuelto(V.suelto);
  igual('sin kWh no lleva batería', ds.baterias, 'no');
  igual('ni backup', ds.backup, false);
  igual('Fronius por defecto', ds.inversor_marca, 'fronius');
  igual('monofásico por defecto', ds.suministro, 'monofasico');
  V.suelto.bateria = '10';
  A.presuSueltoChip('bateria_marca', 'tesla');
  A.presuSueltoChip('backup', '1');
  A.presuSueltoChip('fases', 'trifasico');
  ds = datosDelSuelto(V.suelto);
  igual('con kWh sí', ds.baterias, 'si');
  igual('los kWh', ds.baterias_kwh, 10);
  igual('la marca', ds.bateria_marca, 'tesla');
  igual('el backup', ds.backup, true);
  igual('trifásico', ds.suministro, 'trifasico');
  A.presuSueltoChip('inversor', 'enphase');
  igual('Tesla también va con Enphase: se queda', V.suelto.bateria_marca, 'tesla');
  A.presuSueltoChip('inversor', 'fronius');
  A.presuSueltoChip('bateria_marca', 'byd');
  A.presuSueltoChip('inversor', 'enphase');
  igual('BYD no va con Enphase: se quita', V.suelto.bateria_marca, '');
  hs = vPresuNuevo();
  comprueba('Enphase ofrece Enphase y Tesla, no BYD', hs.indexOf('>Enphase<') > -1 && hs.indexOf('>BYD<') < 0);
  A.presuSueltoChip('backup', '');
  igual('el backup se quita', V.suelto.backup, false);

  titulo('arranque por kWp (V22.1)');
  V.suelto.paneles = ''; V.suelto.kwp = '5'; V.suelto.wp = 540;
  hs = vPresuNuevo();
  comprueba('pregunta los kWp', hs.indexOf('data-k="kwp"') > -1);
  comprueba('y dice cuántos paneles salen: ⌈5000 / 540⌉ = 10', hs.indexOf('10 paneles') > -1);
  ds = datosDelSuelto(V.suelto);
  igual('sin paneles a mano', ds.paneles_manual, 0);
  igual('los kWp pedidos van al motor', ds.kwp_objetivo, 5);
  igual('con sus vatios', ds.wp_manual, 540);
  V.suelto.paneles = '12';
  comprueba('con paneles, mandan los paneles', vPresuNuevo().indexOf('Los paneles mandan') > -1 && datosDelSuelto(V.suelto).paneles_manual === 12);
  V.suelto.paneles = ''; V.suelto.kwp = '';

  titulo('fotovoltaica sin visita: solo batería (24-11-2026)');
  A.presuSueltoChip('inversor', 'huawei'); A.presuSueltoChip('fases', 'monofasico');
  V.suelto.bateria = ''; V.suelto.bateria_marca = '';
  hs = vPresuNuevo();
  comprueba('se pregunta qué se presupuesta, y de entrada es la instalación completa', hs.indexOf('>Alcance<') > -1 && hs.indexOf('data-k="alcance" data-v="bateria"') > -1 && hs.indexOf('data-k="paneles"') > -1 && datosDelSuelto(V.suelto).solo_bateria === false);
  A.presuSueltoChip('alcance', 'bateria');
  hs = vPresuNuevo();
  comprueba('solo batería: fuera paneles, consumo y montaje', V.suelto.solo_bateria === true && hs.indexOf('data-k="paneles"') < 0 && hs.indexOf('data-k="consumo"') < 0 && hs.indexOf('Cubierta') < 0 && hs.indexOf('data-k="por_fila"') < 0);
  comprueba('quedan el inversor que tiene, el suministro, la batería y el backup', hs.indexOf('Inversor que ya tiene') > -1 && hs.indexOf('Trifásico') > -1 && hs.indexOf('data-k="bateria"') > -1 && hs.indexOf('Huawei LUNA2000') > -1 && hs.indexOf('Con backup') > -1);
  comprueba('y dice lo que entra además', hs.indexOf('Mano de obra y material baterías') > -1 && hs.indexOf('Legalización') > -1);
  V.suelto.bateria = '10'; A.presuSueltoChip('backup', '1');
  comprueba('con backup y Huawei: el SmartGuard', vPresuNuevo().indexOf('SmartGuard') > -1);
  ds = datosDelSuelto(V.suelto);
  igual('al motor va marcado como solo batería, con batería', ds.solo_bateria + '|' + ds.baterias + '|' + ds.baterias_kwh + '|' + ds.backup + '|' + ds.inversor_marca, 'true|si|10|true|huawei');
  igual('sin marca elegida, la primera que va con ese inversor', ds.bateria_marca, 'huawei');
  V.suelto.bateria = '';
  comprueba('sin kWh sigue siendo con batería (el motor avisa de los kWh)', datosDelSuelto(V.suelto).baterias === 'si' && bateriaBaseFV().con === true && bateriaBaseFV().marca === 'huawei');
  comprueba('en las opciones no se puede quitar la batería', soloBateriaFV() === true);
  A.presuSueltoChip('alcance', 'completa');
  comprueba('y se vuelve a la instalación completa', V.suelto.solo_bateria === false && vPresuNuevo().indexOf('data-k="paneles"') > -1 && datosDelSuelto(V.suelto).baterias === 'no' && soloBateriaFV() === false);

  titulo('fotovoltaica sin visita: solo paneles, y batería y paneles (26-11-2026)');
  hs = vPresuNuevo();
  comprueba('el alcance ofrece las cuatro cosas', ['completa', 'bateria', 'paneles', 'bateria_paneles'].every(function (v) { return hs.indexOf('data-k="alcance" data-v="' + v + '"') > -1; }) && hs.indexOf('Solo paneles') > -1 && hs.indexOf('Batería y paneles') > -1);
  comprueba('de entrada no es solo paneles', datosDelSuelto(V.suelto).solo_paneles === false && soloPanelesFV() === false);
  V.suelto.bateria = '10';   // lo que hubiera de batería de antes no cuenta
  A.presuSueltoChip('alcance', 'paneles');
  hs = vPresuNuevo();
  comprueba('solo paneles: se piden los paneles, dónde van, cómo y los días de montaje', V.suelto.solo_paneles === true && V.suelto.solo_bateria === false && hs.indexOf('Paneles a añadir') > -1 && hs.indexOf('data-k="paneles"') > -1
    && hs.indexOf('Dónde van') > -1 && hs.indexOf('Plana (lastres)') > -1 && hs.indexOf('Chapa / sándwich') > -1 && hs.indexOf('data-k="orientacion"') > -1 && hs.indexOf('data-k="por_fila"') > -1 && hs.indexOf('data-k="jornadas_amp"') > -1 && hs.indexOf('data-k="horas_elev"') > -1);
  comprueba('fuera lo de una instalación nueva: consumo, inversor, batería, cables, cuadro y trámites', hs.indexOf('data-k="consumo"') < 0 && hs.indexOf('data-k="kwp"') < 0 && hs.indexOf('data-k="inversor"') < 0 && hs.indexOf('data-k="bateria"') < 0
    && hs.indexOf('data-k="dist_dc"') < 0 && hs.indexOf('Cuadro general') < 0 && hs.indexOf('Excedentes') < 0 && hs.indexOf('data-k="cargador"') < 0);
  comprueba('y dice lo que entra además', hs.indexOf('Pequeño material eléctrico de conexión') > -1);
  V.suelto.paneles = '4'; A.presuSueltoChip('cubierta', 'teja_arabe');
  hs = vPresuNuevo();
  comprueba('con 4 paneles dice los kWp que se añaden y la jornada que sale', hs.indexOf('2,04 kWp más') > -1 && hs.indexOf('automático: 1') > -1 && hs.indexOf('anclajes químicos') > -1);
  ds = datosDelSuelto(V.suelto);
  igual('al motor: solo paneles, 4, en teja y sin batería aunque hubiera kWh escritos', ds.solo_paneles + '|' + ds.solo_bateria + '|' + ds.paneles_manual + '|' + ds.tipo_cubierta + '|' + ds.baterias + '|' + ds.baterias_kwh + '|' + ds.jornadas_montaje, 'true|false|4|teja_arabe|no|0|0');
  comprueba('sin «paneles por fila» no se mandan filas (el motor cuenta una)', ds.filas_paneles.length === 0);
  V.suelto.por_fila = '2'; V.suelto.jornadas_amp = '0,5';
  ds = datosDelSuelto(V.suelto);
  igual('con 2 por fila, dos filas de 2; y los días de montaje puestos a mano', ds.filas_paneles.map(function (x) { return x.paneles; }).join('+') + '|' + ds.jornadas_montaje, '2+2|0.5');
  V.suelto.por_fila = ''; V.suelto.jornadas_amp = '';
  A.presuSueltoChip('cubierta', 'plana_transitable');
  comprueba('en plana: lastres, y el elevador ya no entra solo (Enzo, 3-12-2026: «sácame el elevador por defecto»)', vPresuNuevo().indexOf('Lastres de hormigón Sun Ballast') > -1 && vPresuNuevo().indexOf('4 h de elevador') < 0 && vPresuNuevo().indexOf('El elevador no entra solo') > -1);
  A.presuSueltoChip('cubierta', 'chapa_sandwich');
  comprueba('en chapa cuenta que van microrails y presores, sin perfil (Enzo, 22-12-2026)', vPresuNuevo().indexOf('microrails Sunfer S61') > -1 && vPresuNuevo().indexOf('reglas antiguas') < 0);
  A.presuSueltoChip('cubierta', 'pergola');
  comprueba('en pérgola sigue avisando de que sale de las reglas antiguas', vPresuNuevo().indexOf('reglas antiguas') > -1);
  A.presuSueltoChip('cubierta', 'teja_arabe');
  comprueba('sin batería: en las opciones del presupuesto no hay batería', bateriaBaseFV().con === false && soloPanelesFV() === true && soloBateriaFV() === false);
  A.presuSueltoChip('alcance', 'bateria_paneles');
  hs = vPresuNuevo();
  comprueba('batería y paneles: los dos bloques, cada uno con su título', V.suelto.solo_bateria === true && V.suelto.solo_paneles === true && hs.indexOf('>Batería</div>') > -1 && hs.indexOf('>Paneles que se añaden</div>') > -1
    && hs.indexOf('Inversor que ya tiene') > -1 && hs.indexOf('data-k="bateria"') > -1 && hs.indexOf('data-k="paneles"') > -1 && hs.indexOf('Dónde van') > -1);
  ds = datosDelSuelto(V.suelto);
  igual('al motor van las dos cosas, con la batería', ds.solo_paneles + '|' + ds.solo_bateria + '|' + ds.baterias + '|' + ds.baterias_kwh + '|' + ds.paneles_manual, 'true|true|si|10|4');
  comprueba('y en las opciones sí hay batería', bateriaBaseFV().con === true && soloBateriaFV() === true && soloPanelesFV() === true);
  A.presuSueltoChip('alcance', 'completa'); V.suelto.bateria = ''; V.suelto.paneles = '';
  comprueba('de vuelta a la instalación completa', V.suelto.solo_bateria === false && V.suelto.solo_paneles === false && vPresuNuevo().indexOf('data-k="consumo"') > -1 && datosDelSuelto(V.suelto).solo_paneles === false);

  titulo('fotovoltaica sin visita: aislada (2-12-2026)');
  comprueba('está entre los alcances y de entrada no lo es', vPresuNuevo().indexOf('data-k="alcance" data-v="aislada"') > -1 && datosDelSuelto(V.suelto).aislada === false && aisladaFV() === false);
  A.presuSueltoChip('alcance', 'aislada');
  hs = vPresuNuevo();
  comprueba('aislada: paneles, dónde van, inversor Victron, regulador, batería, grupo y días', V.suelto.aislada === true && V.suelto.solo_bateria === false && V.suelto.solo_paneles === false
    && hs.indexOf('data-k="paneles"') > -1 && hs.indexOf('Dónde van') > -1 && hs.indexOf('Inversor Victron') > -1 && hs.indexOf('Grupo electrógeno') > -1
    && hs.indexOf('data-k="jornadas_amp"') > -1 && hs.indexOf('data-k="ais_dias"') > -1);
  // 2-12-2026 (Enzo: «deja el desplegable para mppt, inversores victron, baterías de las marcas que tenemos»).
  comprueba('inversor, regulador y batería en desplegable, no en chips', hs.indexOf('<select class="inp" data-f="presuSueltoSel" data-k="ais_inversor"') > -1 && hs.indexOf('<option value="QUA481030010" >Quattro 10 kVA</option>') > -1
    && hs.indexOf('<select class="inp" data-f="presuSueltoSel" data-k="ais_mppt"') > -1 && hs.indexOf('<option value="SCC145120512" selected>MPPT RS 450/200</option>') > -1
    && hs.indexOf('<select class="inp" data-f="presuSueltoSel" data-k="ais_bateria"') > -1 && hs.indexOf('<option value="FV-BYD-PREMIUM-LVL-15.4" selected>BYD Premium LVL 15.4 · 15,4 kWh</option>') > -1
    && hs.indexOf('data-a="presuSueltoChip" data-k="ais_inversor"') < 0 && hs.indexOf('data-a="presuSueltoChip" data-k="ais_bateria"') < 0);
  comprueba('la batería se pide por kWh y ya no por módulos', hs.indexOf('data-k="ais_bateria_kwh"') > -1 && hs.indexOf('data-k="ais_bateria_uds"') < 0 && hs.indexOf('Pon los kWh que hacen falta') > -1);
  comprueba('grúa y elevador: las horas, a mano, debajo de los desplegables y antes de los días', hs.indexOf('data-k="ais_grua_h"') > hs.indexOf('data-k="ais_bateria"') && hs.indexOf('data-k="horas_elev"') > hs.indexOf('data-k="ais_grua_h"')
    && hs.indexOf('Días de trabajo') > hs.indexOf('data-k="horas_elev"') && hs.indexOf('no entran solos') > -1 && hs.indexOf('Entran 4 h de elevador') < 0);
  comprueba('la regla de los días ya no es provisional', hs.indexOf('provisional') < 0 && hs.indexOf('a 880 €') > -1);
  comprueba('fuera lo de la red: marca de inversor, consumo, baterías de red y backup', hs.indexOf('data-k="consumo"') < 0 && hs.indexOf('data-v="fronius"') < 0 && hs.indexOf('data-k="bateria"') < 0 && hs.indexOf('Con backup') < 0);
  comprueba('sin inversor elegido lo pide', hs.indexOf('Elige el inversor') > -1);
  V.suelto.paneles = '24'; V.suelto.cubierta = 'suelo'; V.suelto.bateria = '10'; V.suelto.ais_bateria_kwh = '46';
  A.presuSueltoChip('ais_inversor', 'QUA481030010'); A.presuSueltoChip('fases', 'trifasico'); A.presuSueltoChip('ais_grupo', 'ALF-1002-07');
  hs = vPresuNuevo();
  comprueba('trifásica con Quattro de 10 kVA: dice los 3 y los 30 kVA, los kWh de la batería y los días', hs.indexOf('3 iguales, uno por fase: 30 kVA') > -1 && hs.indexOf('Para 46 kWh, 3 módulos de 15,4 kWh: 46,2 kWh.') > -1 && hs.indexOf('data-k="ais_dias" value="" inputmode="decimal" placeholder="auto: 3"') > -1 && hs.indexOf('12,24 kWp') > -1);
  ds = datosDelSuelto(V.suelto);
  igual('al motor: aislada, con sus equipos y sin nada de la rama de red', [ds.aislada, ds.solo_bateria, ds.solo_paneles, ds.paneles_manual, ds.tipo_cubierta, ds.suministro, ds.baterias, ds.baterias_kwh, ds.bateria_marca,
    ds.aislada_inversor_ref, ds.aislada_mppt_ref, ds.aislada_bateria_ref, ds.aislada_bateria_kwh, ds.aislada_bateria_uds, ds.aislada_grupo_ref, ds.aislada_dias_equipos, ds.aislada_grua_horas, ds.horas_elevador].join('|'),
    'true|false|false|24|suelo|trifasico|no|0||QUA481030010|SCC145120512|FV-BYD-PREMIUM-LVL-15.4|46|0|ALF-1002-07|0|0|0');
  V.suelto.ais_grua_h = '3,5'; V.suelto.horas_elev = '2';
  ds = datosDelSuelto(V.suelto);
  igual('las horas de grúa y de elevador van al motor', ds.aislada_grua_horas + '|' + ds.horas_elevador, '3.5|2');
  V.suelto.ais_grua_h = ''; V.suelto.horas_elev = '';
  // Un presupuesto de la V35.6, por módulos: se respeta mientras no se escriban kWh ni se cambie de batería.
  V.suelto.ais_bateria_kwh = ''; V.suelto.ais_bateria_uds = '2';
  comprueba('módulos de la V35.6: siguen yendo al motor y se dicen', datosDelSuelto(V.suelto).aislada_bateria_uds === 2 && datosDelSuelto(V.suelto).aislada_bateria_kwh === 0 && vPresuNuevo().indexOf('2 módulos de 15,4 kWh: 30,8 kWh.') > -1);
  V.suelto.ais_bateria_kwh = '15,4';
  comprueba('con kWh escritos mandan los kWh: 15,4 kWh es 1 módulo', datosDelSuelto(V.suelto).aislada_bateria_uds === 0 && datosDelSuelto(V.suelto).aislada_bateria_kwh === 15.4 && aisladaBateriaPie(V.suelto) === 'Para 15,4 kWh, 1 módulo de 15,4 kWh: 15,4 kWh.');
  V.suelto.ais_bateria_kwh = ''; V.suelto.ais_bateria_uds = '2';
  A.presuSueltoChip('ais_bateria', 'FV-BYD-PREMIUM-LVS-4.0');
  comprueba('al cambiar de batería los módulos de antes se van', V.suelto.ais_bateria_uds === '' && datosDelSuelto(V.suelto).aislada_bateria_ref === 'FV-BYD-PREMIUM-LVS-4.0' && datosDelSuelto(V.suelto).aislada_bateria_uds === 0);
  // Las baterías del catálogo: se piden una vez y entran todas menos Tesla, Deye y WECO.
  (function () {
    var antes = typeof visitasDB === 'undefined' ? undefined : visitasDB, veces = 0;
    visitasDB = { bateriasCatalogo: function () { veces++; return new Promise(function () {}); } };
    AIS_BATS = null; AIS_BATS_PIDE = false; AIS_BATS_FALLO = 0;
    vPresuNuevo(); vPresuNuevo();
    igual('las baterías del catálogo se piden una sola vez', veces, 1);
    comprueba('y mientras llegan, las dos de la lista de Victron', aisladaBaterias().map(function (b) { return b.ref + ':' + b.lista; }).join(',') === 'FV-BYD-PREMIUM-LVL-15.4:true,FV-BYD-PREMIUM-LVS-4.0:true');
    visitasDB = antes; AIS_BATS_PIDE = false;
    AIS_BATS = [{ referencia: 'FV-BYD-PREMIUM-HVS-2.56', nombre: 'BYD Premium HVS 2.56', marca: 'byd', kwh: '2.56' }, { referencia: 'FV-BYD-PREMIUM-LVL-15.4', nombre: 'BYD Premium LVL 15.4', marca: 'byd', kwh: '15.4' },
      { referencia: 'FV-BYD-PREMIUM-LVS-4.0', nombre: 'BYD Premium LVS 4.0', marca: 'byd', kwh: '4.0' }, { referencia: 'FV-DEYE-X', nombre: 'Deye X', marca: 'deye', kwh: '5.12' },
      { referencia: 'FV-ENPHASE-X', nombre: 'Enphase X', marca: 'enphase', kwh: null }, { referencia: 'FV-FRONIUS-RESERVA-X', nombre: 'Fronius Reserva X', marca: 'fronius', kwh: '3.15' },
      { referencia: 'FV-TESLA-X', nombre: 'Tesla X', marca: 'Tesla', kwh: '13.5' }, { referencia: 'FV-WECO-X', nombre: 'WECO X', marca: 'weco', kwh: '5.12' }];
    igual('del catálogo: todas menos Tesla, Deye y WECO', aisladaBaterias().map(function (b) { return b.ref; }).join(','), 'FV-BYD-PREMIUM-HVS-2.56,FV-BYD-PREMIUM-LVL-15.4,FV-BYD-PREMIUM-LVS-4.0,FV-ENPHASE-X,FV-FRONIUS-RESERVA-X');
    var h = vPresuNuevo();
    comprueba('en dos grupos: las de la lista de Victron y las otras', h.indexOf('<optgroup label="48 V, en la lista de Victron"><option value="FV-BYD-PREMIUM-LVL-15.4" >') > -1 && h.indexOf('<optgroup label="Otras del catálogo"><option value="FV-BYD-PREMIUM-HVS-2.56" >BYD Premium HVS 2.56 · 2,56 kWh</option>') > -1
      && h.indexOf('Tesla X') < 0 && h.indexOf('Deye X') < 0 && h.indexOf('WECO X') < 0 && h.indexOf('<option value="FV-ENPHASE-X" >Enphase X</option>') > -1);
    comprueba('una de la lista: con su BMU y su cable, sin aviso', h.indexOf('<option value="FV-BYD-PREMIUM-LVS-4.0" selected>') > -1 && h.indexOf('Entra con su BMU') > -1 && h.indexOf('no está en la lista de baterías de 48 V') < 0);
    A.presuSueltoChip('ais_bateria', 'FV-FRONIUS-RESERVA-X'); V.suelto.ais_bateria_kwh = '12';
    h = vPresuNuevo();
    comprueba('una de fuera de la lista: se puede elegir, avisa y dice los módulos', h.indexOf('<option value="FV-FRONIUS-RESERVA-X" selected>') > -1 && h.indexOf('Fronius Reserva X no está en la lista de baterías de 48 V que Victron da por compatibles') > -1
      && h.indexOf('Entra con su BMU') < 0 && h.indexOf('Para 12 kWh, 4 módulos de 3,15 kWh: 12,6 kWh.') > -1);
    A.presuSueltoChip('ais_bateria', 'FV-ENPHASE-X');
    comprueba('sin capacidad en el catálogo: lo dice', aisladaBateriaPie(V.suelto).indexOf('no tiene la capacidad apuntada') > -1);
    A.presuSueltoChip('ais_bateria', 'FV-YA-NO-ESTA');
    comprueba('una que ya no está en el catálogo sigue viéndose elegida', vPresuNuevo().indexOf('<option value="FV-YA-NO-ESTA" selected>FV-YA-NO-ESTA</option>') > -1);
    AIS_BATS = null; V.suelto.ais_bateria_kwh = '46';
    A.presuSueltoChip('ais_bateria', 'FV-BYD-PREMIUM-LVL-15.4');
  })();
  comprueba('en la pantalla de calcular no hay opciones de marca ni batería de red', aisladaFV() === true && soloPanelesFV() === false && soloBateriaFV() === false && bateriaBaseFV().con === false && opcionesMarcaHTML() === '');
  A.presuSueltoChip('ais_grupo', '');
  comprueba('sin grupo', datosDelSuelto(V.suelto).aislada_grupo_ref === '' && vPresuNuevo().indexOf('placeholder="auto: 2"') > -1);
  V.suelto.solo_paneles = true;
  comprueba('aunque quedara marcado solo paneles, aislada manda', datosDelSuelto(V.suelto).solo_paneles === false && soloPanelesFV() === false);
  A.presuSueltoChip('alcance', 'completa'); V.suelto.bateria = ''; V.suelto.paneles = ''; V.suelto.cubierta = 'teja_arabe'; A.presuSueltoChip('fases', 'monofasico');
  ds = datosDelSuelto(V.suelto);
  comprueba('de vuelta a la instalación completa: nada de la aislada va al motor', V.suelto.aislada === false && ds.aislada === false && ds.aislada_inversor_ref === '' && ds.aislada_bateria_uds === 0 && ds.aislada_bateria_kwh === 0 && ds.aislada_grua_horas === 0 && vPresuNuevo().indexOf('data-k="consumo"') > -1);
  A.presuSueltoChip('backup', ''); A.presuSueltoChip('inversor', 'enphase');

  A.presuSueltoChip('cat', 'electricidad');
  comprueba('electricidad avisa de que no tiene reglas', vPresuNuevo().indexOf('Todavía no hay reglas') > -1);
  comprueba('y solo se puede montar libre', V.suelto.libre === true && vPresuNuevo().indexOf('Con el motor') < 0);
  A.presuSueltoChip('cat', 'aire_acondicionado');
  comprueba('al volver a aire, vuelve el motor', V.suelto.libre === false && vPresuNuevo().indexOf('Con el motor') > -1);

  titulo('presupuesto libre (6-11-2026)');
  A.presuSueltoChip('libre', '1');
  var hl = vPresuNuevo();
  comprueba('libre: sin los datos del motor', hl.indexOf('Equipos interiores') < 0 && hl.indexOf('data-f="presuEstancia"') < 0);
  comprueba('con título y botón de empezar de cero', hl.indexOf('data-k="titulo"') > -1 && hl.indexOf('Empezar de cero') > -1);
  A.presuSueltoChip('libre', '');
  comprueba('y al volver al motor, los datos de nuevo', vPresuNuevo().indexOf('Equipos, por unidad exterior') > -1);
  A.presuSueltoChip('cat', 'aire_acondicionado');

  titulo('qué se le manda al motor');
  V.suelto.equipos = 3; V.suelto.metros = '12,5'; V.suelto.tipo_sistema = 'multisplit';
  var d = datosDelSuelto(V.suelto);
  igual('una estancia por equipo', d.estancias.length, 3);
  igual('sin metros por equipo, va el total antiguo', d.distancias_lineas[0].metros, 12.5);
  igual('el tipo de sistema', d.tipo_sistema, 'multisplit');
  igual('sin metros, lista vacía', datosDelSuelto({ equipos: 1, metros: '' }).distancias_lineas.length, 0);
  comprueba('la pantalla pide m² y metros por equipo (el exterior ya no se escribe)', vPresuNuevo().split('data-f="presuEstancia"').length - 1 === 6);
  comprueba('y deja elegir la potencia de cada uno (25, 35, 50, 70)', vPresuNuevo().split('data-a="presuEstanciaPot"').length - 1 === 12);
  V.suelto.estancias = [{ m2: '25', metros: '4' }, { m2: '12,5', metros: '8' }, { m2: '', metros: '' }];
  d = datosDelSuelto(V.suelto);
  igual('los m² de cada estancia', d.estancias[0].m2, 25);
  igual('con coma también', d.estancias[1].m2, 12.5);
  igual('y sus metros de línea', d.estancias[1].metros, 8);
  igual('con metros por equipo, el total antiguo ya no se manda', d.distancias_lineas.length, 0);
  igual('sin equipos viejos, nada que retirar', d.equipos_a_retirar_n, 0);
  V.suelto.retirar = '2'; V.suelto.retirar_ext = ''; A.presuSueltoChip('recuperar', '1');
  d = datosDelSuelto(V.suelto);
  igual('dos interiores viejas', d.equipos_a_retirar_n, 2);
  igual('exteriores sin poner: 0 (el motor cuenta una)', d.exteriores_a_retirar_n, 0);
  igual('recuperando la tubería', d.preinstalacion_existente, 'si_aprovechable');
  A.presuSueltoChip('recuperar', '');
  igual('sin recuperar', datosDelSuelto(V.suelto).preinstalacion_existente, 'no');
  // Etapa 120 (Enzo, 19-11-2026): la potencia a mano y a qué exterior va cada equipo.
  V.suelto.estancias = [{ m2: '', metros: '6', potencia: '25', exterior: '1' }, { m2: '', metros: '9', potencia: '25', exterior: '1' }, { m2: '20', metros: '4', potencia: '35', exterior: '2' }];
  d = datosDelSuelto(V.suelto);
  igual('la potencia elegida de cada equipo', d.estancias.map(function (e) { return e.potencia; }).join(','), '25,25,35');
  igual('y su exterior', d.estancias.map(function (e) { return e.exterior; }).join(','), '1,1,2');
  comprueba('la elegida sale marcada', vPresuNuevo().split('class="chip sel" data-a="presuEstanciaPot"').length - 1 === 3);
  V.suelto.estancias = [{ m2: '20', metros: '4', potencia: '40', exterior: 'x' }, { m2: '', metros: '' }, { m2: '', metros: '' }];
  d = datosDelSuelto(V.suelto);
  igual('una potencia que no existe no se manda', d.estancias[0].potencia, '');
  igual('y un exterior que no es número, tampoco', d.estancias[0].exterior, 0);
  igual('sin tocar nada, ni potencia ni exterior', d.estancias[1].potencia + '/' + d.estancias[1].exterior, '/0');

  // 10-12-2026 (Enzo: «hice un multisplit, pero necesito ahora hacer otros dos multisplit más y no puedo agregar»):
  // cada unidad exterior es una tarjeta con sus interiores, y se añaden con botones.
  titulo('aire: varios circuitos, por unidad exterior');
  var veces = function (txt) { return vPresuNuevo().split(txt).length - 1; };
  var exts = function () { return datosDelSuelto(V.suelto).estancias.map(function (e) { return e.exterior; }).join(','); };
  V.suelto.tipo_sistema = 'multisplit'; V.suelto.equipos = 1; V.suelto.estancias = [{ m2: '', metros: '5', potencia: '25' }];
  igual('de salida, una exterior con una interior', veces('<b style="flex:1;min-width:0;font-size:14px">Exterior '), 1);
  comprueba('con sus dos botones', veces('data-a="presuAireMasInt"') === 1 && veces('data-a="presuAireMasExt"') === 1);
  comprueba('y sin «quitar»: no se puede quedar sin nada', veces('data-a="presuAireQuitarInt"') === 0 && veces('data-a="presuAireQuitarExt"') === 0);
  A.presuAire('presuAireMasInt', { n: '1' });
  igual('+ Interior: dos equipos en la misma exterior', V.suelto.equipos + ' · ' + V.suelto.estancias.map(function (e) { return e.exterior; }).join(','), '2 · 1,1');
  comprueba('la tarjeta dice que es un 2×1', vPresuNuevo().indexOf('Exterior 1 · Multisplit 2×1') > -1);
  igual('un solo sistema: al motor no se le manda número, lo calcula como siempre', exts(), '0,0');
  A.presuAire('presuAireMasExt', {}); A.presuAire('presuAireMasInt', { n: '2' });
  A.presuAire('presuAireMasExt', {}); A.presuAire('presuAireMasInt', { n: '3' });
  igual('otras dos exteriores con dos interiores cada una: tres multisplit', exts(), '1,1,2,2,3,3');
  igual('tres tarjetas', veces('<b style="flex:1;min-width:0;font-size:14px">Exterior '), 3);
  comprueba('las tres, 2×1', veces('· Multisplit 2×1</b>') === 3);
  igual('seis equipos', datosDelSuelto(V.suelto).estancias.length, 6);
  igual('el tipo sigue siendo multisplit', V.suelto.tipo_sistema, 'multisplit');
  comprueba('y avisa de que el cable al cuadro va por cada exterior', vPresuNuevo().indexOf('esa distancia se cuenta para cada una') > -1);
  // Lo escrito en un equipo no se pierde al añadir otro.
  V.suelto.estancias[2].metros = '7,5'; V.suelto.estancias[2].potencia = '35';
  A.presuAire('presuAireMasInt', { n: '1' });
  igual('el nuevo va detrás de los de su exterior', V.suelto.estancias.map(function (e) { return e.exterior; }).join(','), '1,1,1,2,2,3,3');
  igual('y lo escrito en los demás sigue en su sitio', V.suelto.estancias[3].metros + '/' + V.suelto.estancias[3].potencia, '7,5/35');
  comprueba('la primera pasa a 3×1', vPresuNuevo().indexOf('Exterior 1 · Multisplit 3×1') > -1);
  A.presuAire('presuAireQuitarInt', { i: '2' });
  igual('quitar una interior', exts(), '1,1,2,2,3,3');
  A.presuAire('presuAireQuitarExt', { n: '2' });
  igual('quitar una exterior se lleva sus interiores y las demás se renumeran', exts() + ' · ' + V.suelto.equipos, '1,1,2,2 · 4');
  igual('y con ella, lo que tenía escrito', V.suelto.estancias.filter(function (e) { return e.metros === '7,5'; }).length, 0);
  // Un 2×1 y un 1×1 juntos.
  A.presuAire('presuAireQuitarInt', { i: '3' });
  igual('una exterior con dos y otra con una', exts(), '1,1,2');
  comprueba('la segunda sale como Split 1×1', vPresuNuevo().indexOf('Exterior 2 · Split 1×1') > -1);
  // Los chips del tipo de sistema.
  A.presuSueltoChip('tipo_sistema', 'split_1x1');
  igual('«Splits 1×1» pone cada equipo en su exterior', V.suelto.estancias.map(function (e) { return e.exterior; }).join(','), '1,2,3');
  igual('y es un solo sistema para el motor', V.suelto.tipo_sistema + ' ' + exts(), 'split_1x1 0,0,0');
  A.presuSueltoChip('tipo_sistema', 'multisplit');
  igual('«Multisplit» los junta en una', V.suelto.estancias.map(function (e) { return e.exterior; }).join(',') + ' ' + exts(), '1,1,1 0,0,0');
  A.presuAire('presuAireMasExt', {});
  A.presuSueltoChip('tipo_sistema', 'conductos');
  igual('con un reparto hecho a mano, cambiar a conductos no lo toca', exts(), '1,1,1,2');
  comprueba('y la tarjeta lo dice con su tipo', vPresuNuevo().indexOf('Exterior 1 · Conductos · 3 interiores') > -1);
  A.presuSueltoChip('tipo_sistema', 'multisplit');
  // En murales, el tipo sigue al reparto: dos exteriores con una interior cada una son dos 1×1.
  V.suelto.equipos = 1; V.suelto.estancias = [{ m2: '', metros: '', potencia: '25' }];
  A.presuAire('presuAireMasExt', {});
  igual('dos exteriores con una interior cada una: Splits 1×1', V.suelto.tipo_sistema, 'split_1x1');
  A.presuAire('presuAireMasInt', { n: '2' });
  igual('y al meter otra interior en una, multisplit', V.suelto.tipo_sistema + ' ' + exts(), 'multisplit 1,2,2');
  // Lo guardado con el formulario de antes (se escribía el número a mano, y valía cualquiera).
  V.suelto.tipo_sistema = 'multisplit'; V.suelto.equipos = 4;
  V.suelto.estancias = [{ potencia: '25', exterior: '15' }, { potencia: '25', exterior: '15' }, { potencia: '35', exterior: '4' }, { potencia: '25', exterior: '' }];
  igual('los números de antes se leen igual, seguidos, y el que no tenía va a una exterior aparte', exts(), '2,2,1,3');
  igual('tres tarjetas', veces('<b style="flex:1;min-width:0;font-size:14px">Exterior '), 3);
  V.suelto.equipos = 30; V.suelto.estancias = null; A.presuAire('presuAireMasInt', { n: '1' });
  igual('no pasa de 30 equipos', V.suelto.equipos, 30);
  V.suelto.tipo_sistema = 'multisplit'; V.suelto.equipos = 3;
  V.suelto.retirar = ''; V.suelto.estancias = null;
  igual('el título, para reconocerlo', tituloDelSuelto(), 'Aire acondicionado · Ana Ferrer');

  var pedido = null;
  // En el arnés, visitasDB es un objeto falso que devuelve promesas vacías y no
  // deja cambiarle una función: se sustituye entero.
  visitasDB = { presupuestarSuelto: function (cat, datos, o) {
    pedido = { cat: cat, datos: datos, o: o };
    return Promise.resolve({ ok: true, categoria: cat, conjunto_version: '2026.1', incidencias: [],
      dto_global_pct: 0, totales: { bruto: 100, dto_linea: 0, subtotal: 100, dto_global: 0, total: 100 },
      lineas: [{ descripcion: 'C100: Tubería frigorífica', cantidad: 3, unidad: 'ud', precio_tarifa: 245,
        importe: 735, seccion: 'Instalación', origen: 'partida' }] });
  } };
  A.presuCalcular('aire_acondicionado').then(function () {
    comprueba('llama al motor sin visita', !!pedido && pedido.cat === 'aire_acondicionado');
    igual('con el cliente enganchado', pedido.o.clienteId, 'c1');
    igual('y sin guardar todavía', pedido.o.guardar, false);
    comprueba('enseña las líneas calculadas', vPresuNuevo().indexOf('C100') > -1);

    titulo('la ficha de uno guardado');
    V.presuVer = { id: 'p1', cargando: false, error: null, datos: {
      id: 'p1', categoria: 'aire_acondicionado', titulo: 'Aire · Casa de Ana', created_at: new Date().toISOString(),
      total_venta: 735, dto_global_pct: 10, motor_version: '1.0', incidencias: [],
      lineas: [{ orden: 1, descripcion: 'C100: Tubería frigorífica', cantidad: 3, unidad: 'ud',
        precio_tarifa: 245, precio_venta: 661.5, dto_linea_pct: 0 }] } };
    var f = vPresupuestoVer();
    comprueba('la línea con su precio', f.indexOf('C100') > -1 && f.indexOf('661,50') > -1);
    comprueba('el total', f.indexOf('735,00') > -1);
    comprueba('dice el descuento al pie', f.indexOf('−10 %') > -1);
    resultado();
  }).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
}, 10);

/* Administración no tiene pestaña de Presupuestos (ya lleva siete): entra por
 * una tarjeta de su pantalla de Hoy. Que esa puerta exista. */
setTimeout(function () {
  V.user = { id: 'u0' };   // Administración
  S.fichajes = []; S.obras = []; S.partes = []; S.imputaciones = [];
  var h = vHoyAdmin(yo());
  titulo('la puerta de Administración');
  comprueba('tarjeta de Presupuestos en Hoy', h.indexOf('data-v="presupuestos"') > -1);
  resultado();
}, 400);

/* Modificar un presupuesto ya guardado: cantidades, precios, quitar líneas,
 * añadir otras y cambiar el descuento al pie. Y que lo que se cambia de una
 * línea propuesta por el motor quede apuntado en motor_correcciones. */
setTimeout(function () {
  titulo('modificar uno guardado');
  V.user = { id: 'u9' };
  V.presuVer = { id: 'p9', cargando: false, error: null, datos: {
    id: 'p9', categoria: 'aire_acondicionado', titulo: 'Aire · Casa de Ana',
    created_at: new Date().toISOString(), total_venta: 1400, dto_global_pct: 0, incidencias: [],
    lineas: [
      { id: 'l1', orden: 1, descripcion: 'C100: Tubería frigorífica', cantidad: 3, unidad: 'ud',
        precio_tarifa: 245, precio_venta: 735, dto_linea_pct: 0, origen: 'partida', origen_regla_id: 'r7' },
      { id: 'l2', orden: 2, descripcion: 'C102: Soportes', cantidad: 1, unidad: 'ud',
        precio_tarifa: 45, precio_venta: 45, dto_linea_pct: 0, origen: 'partida', origen_regla_id: 'r7' },
    ] } };

  A.presuEditar();
  comprueba('se abre el modo edición', !!V.presuEdit);
  var h = vPresupuestoVer();
  comprueba('las líneas salen editables', h.indexOf('data-f="presuLinea"') > -1);
  comprueba('avisa de las que propuso el motor', h.indexOf('queda apuntado') > -1);

  var hechos = { cambios: [], borradas: [], nuevas: [], correcciones: [], recalculo: null };
  visitasDB = {
    guardarLineaPresupuesto: function (id, c) { hechos.cambios.push([id, c]); return Promise.resolve({}); },
    borrarLineaPresupuesto: function (id) { hechos.borradas.push(id); return Promise.resolve({}); },
    apuntarCorreccion: function (f) { hechos.correcciones.push(f); return Promise.resolve({}); },
    // Las líneas nuevas van al servidor con el recálculo (6-11-2026): él les
    // pone el recargo del catálogo y las suma con las demás.
    recalcularPresupuesto: function (id, dto, nuevas) { hechos.recalculo = [id, dto]; hechos.nuevas = nuevas || []; return Promise.resolve({ ok: true }); },
    buscarProductos: function (q) { return Promise.resolve(q === 'bomba' ? [{ referencia: 'BC-01', nombre: 'Bomba de condensados Mini', familia: 'material', unidad: 'ud', precio_tarifa: 60, iva: 21 }] : []); },
    listarPresupuestos: function () { return Promise.resolve([]); },
    verPresupuesto: function () { return Promise.resolve(V.presuVer.datos); },
  };

  A.presuLineaCampo('l1', 'cantidad', '4');
  A.presuLineaCampo('l1', 'precio_tarifa', '250');
  A.presuQuitarLinea('l2');
  // una línea a mano…
  A.presuLineaNueva();
  A.presuNuevaCampo(0, 'descripcion', 'Bomba de condensados');
  A.presuNuevaCampo(0, 'cantidad', '2');
  A.presuNuevaCampo(0, 'precio_tarifa', '95,50');
  // …y otra del catálogo, buscándola
  var he = vPresupuestoVer();
  comprueba('en la edición hay buscador del catálogo', he.indexOf('data-f="presuEditTexto"') > -1);
  comprueba('y el botón de línea a mano', he.indexOf('data-a="presuLineaNueva"') > -1);
  V.presuEdit.buscar = 'bomba';
  A.presuEditBuscar().then(function () {
    igual('la búsqueda trae el producto', V.presuEdit.resultados.length, 1);
    A.presuEditAnadir('BC-01');
    igual('y al tocarlo entra como línea nueva', V.presuEdit.nuevas.length, 2);
    var h2 = vPresupuestoVer();
    comprueba('se ve con su referencia', h2.indexOf('BC-01') > -1);
    A.presuNuevaCampo(1, 'cantidad', '3');
    A.presuEditDto('10');
    return A.presuGuardarCambios();
  }).then(function () {
    igual('cambia la línea tocada', hechos.cambios.length, 1);
    igual('con la cantidad nueva', hechos.cambios[0][1].cantidad, 4);
    igual('y el precio nuevo', hechos.cambios[0][1].precio_tarifa, 250);
    igual('quita la que se marcó', hechos.borradas.join(), 'l2');
    igual('manda las dos nuevas al servidor', hechos.nuevas.length, 2);
    igual('la de a mano con su precio en coma', hechos.nuevas[0].precio_tarifa, 95.5);
    igual('sin referencia', hechos.nuevas[0].producto_ref, null);
    igual('la del catálogo con su referencia', hechos.nuevas[1].producto_ref, 'BC-01');
    igual('su cantidad', hechos.nuevas[1].cantidad, 3);
    igual('y el precio del catálogo, para que el servidor sepa que no se tocó', hechos.nuevas[1].precio_catalogo, 60);
    igual('apunta la corrección del motor', hechos.correcciones.length, 1);
    comprueba('diciendo qué cambió', /cantidad 3 → 4/.test(hechos.correcciones[0].motivo));
    igual('y pide al servidor que vuelva a sumar', hechos.recalculo[0], 'p9');
    igual('con el descuento al pie', hechos.recalculo[1], 10);
    comprueba('al acabar se sale del modo edición', !V.presuEdit);
    resultado();
  }).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
}, 900);

/* El PDF del presupuesto y la subida a Teamleader. */
setTimeout(function () {
  titulo('PDF y Teamleader');
  V.user = { id: 'u9' }; V.presuEdit = null;
  var guardado = { id: 'p9', categoria: 'aire_acondicionado', titulo: 'Aire · Casa de Ana',
    created_at: new Date().toISOString(), total_venta: 780, dto_global_pct: 10, motor_version: '1.0',
    incidencias: [], cliente: { nombre: 'Ana Ferrer' }, tl_quotation_id: null,
    lineas: [{ orden: 1, descripcion: 'C100: Tubería frigorífica', detalle_tecnico: 'Tubería de cobre aislada',
      cantidad: 3, unidad: 'ud', precio_tarifa: 245, precio_venta: 661.5, dto_linea_pct: 0, iva: 21,
      // lo interno viaja en la línea; el PDF no debe imprimirlo
      precio_coste: 180, beneficio_ud: 65, margen_pct: 0.2653, origen_inputs: { desglose: [{ nombre: 'Tubo de cobre' }] } }] };
  V.presuVer = { id: 'p9', cargando: false, error: null, datos: guardado };

  // El PDF se dibuja en #print: hay que quedarse con ese nodo, como con #app.
  var impreso = nodo();
  var antes = document.querySelector;
  document.querySelector = function (q) { return q === '#print' ? impreso : antes(q); };

  var h = vPresupuestoVer();
  comprueba('botón de PDF del presupuesto', h.indexOf('data-a="presuPdf"') > -1);
  comprueba('botón de mandar a Teamleader', h.indexOf('data-a="presuATeamleader"') > -1);

  imprimirPresupuestoHTML(guardado);
  var pdf = impreso.innerHTML;
  comprueba('el PDF dice PRESUPUESTO, no toma de datos', pdf.indexOf('PRESUPUESTO') > -1 && pdf.indexOf('TOMA DE DATOS') === -1);
  // Las condiciones generales del final hablan de «costes de licencia»: se miran aparte.
  var pdfSinCond = pdf.split('data-salto')[0];
  comprueba('el PDF no lleva nada interno: ni coste, ni beneficio, ni margen, ni desglose', !/coste|beneficio|margen|origen_inputs|resumen|precio_coste|Interno/i.test(pdfSinCond));
  comprueba('lleva las condiciones generales, el pago y el bloque de aceptación (V29.4)', pdf.indexOf('Condiciones generales y exclusiones') > -1 && pdf.indexOf('ES26 0182') > -1 && pdf.indexOf('14) Ley aplicable') > -1 && pdf.indexOf('Aceptación del presupuesto') > -1);
  comprueba('lleva el cliente', pdf.indexOf('Ana Ferrer') > -1);
  comprueba('la línea con su detalle técnico', pdf.indexOf('C100') > -1 && pdf.indexOf('cobre aislada') > -1);
  comprueba('el total sin IVA', pdf.indexOf('780,00') > -1);
  comprueba('y el total con IVA (943,80)', pdf.indexOf('943,80') > -1);

  // Desde el 28-10-2026 el archivo se llama como el presupuesto (título o cliente · categoría).
  igual('el PDF se llama como el presupuesto', nombrePdfPresu(guardado), 'Presupuesto Aire · Casa de Ana.pdf');
  igual('y en inglés lleva Quotation delante', nombrePdfPresu(guardado, 'en'), 'Quotation · Aire · Casa de Ana.pdf');

  titulo('el PDF en otro idioma (6-11-2026)');
  comprueba('la ficha ofrece el idioma del PDF, español marcado', h.indexOf('data-a="presuIdioma" data-k="en"') > -1 && /chip on" data-a="presuIdioma" data-k="es"/.test(h));
  comprueba('los textos fijos están en los cuatro idiomas', ['es', 'en', 'ca', 'de'].every(function (k) { return idiomas.PDF[k] && idiomas.PDF[k].condiciones.length === 14 && idiomas.PDF[k].pago.length === 3; }));
  var trad = { 'Instalación de aire acondicionado': 'Air conditioning installation', 'Equipos': 'Equipment' };
  var tr = function (x) { return trad[String(x || '').trim()] || x; };
  imprimirPresupuestoHTML(guardado, 'en', tr);
  var pdfEn = impreso.innerHTML;
  comprueba('dice QUOTATION y no PRESUPUESTO', pdfEn.indexOf('QUOTATION') > -1 && pdfEn.indexOf('PRESUPUESTO') === -1);
  comprueba('la categoría en inglés', pdfEn.indexOf('Air conditioning') > -1);
  comprueba('totales y condiciones en inglés', pdfEn.indexOf('Total excl. VAT') > -1 && pdfEn.indexOf('General terms and exclusions') > -1 && pdfEn.indexOf('14) Governing law') > -1 && pdfEn.indexOf('Total sin IVA') === -1);
  comprueba('los importes con punto decimal (780.00)', pdfEn.indexOf('780.00 €') > -1 && pdfEn.indexOf('943.80 €') > -1);
  comprueba('el cliente y el detalle técnico siguen', pdfEn.indexOf('Ana Ferrer') > -1 && pdfEn.indexOf('C100') > -1);
  comprueba('los textos a traducir salen de las líneas, sin repetir ni vacíos', (function () { var t = textosDelPresu(guardado); return t.length > 0 && t.indexOf('') === -1 && t.length === new Set(t).size; })());
  imprimirPresupuestoHTML(guardado, 'de');
  var pdfDe = impreso.innerHTML;
  comprueba('en alemán: ANGEBOT y Summe ohne MwSt.', pdfDe.indexOf('ANGEBOT') > -1 && pdfDe.indexOf('Summe ohne MwSt.') > -1 && pdfDe.indexOf('Klimaanlage') > -1);
  imprimirPresupuestoHTML(guardado, 'ca');
  comprueba('en catalán: PRESSUPOST', impreso.innerHTML.indexOf('PRESSUPOST') > -1 && impreso.innerHTML.indexOf('Aire condicionat') > -1);
  imprimirPresupuestoHTML(guardado, 'xx');
  comprueba('un idioma desconocido cae al español', impreso.innerHTML.indexOf('PRESUPUESTO') > -1);
  igual('la unidad en inglés', idiomas.unidadIdioma('ud', 'en'), 'pcs');
  igual('y la que no se conoce se queda', idiomas.unidadIdioma('rollo', 'de'), 'rollo');

  // Aquí no se pueden bajar las librerías del PDF: que fallen en vez de
  // quedarse esperando, como pasaría sin conexión.
  libsPdf = Promise.reject(new Error('sin librerías en las pruebas'));
  libsPdf.catch(function () {});
  var pedido = null, conPdf = 'sin llamar';
  visitasDB = { presupuestoATeamleader: function (id, soloVer, pdf) { pedido = id; conPdf = pdf; return Promise.resolve({ ok: true, tl_quotation_id: 'q1' }); },
    verPresupuesto: function () { return Promise.resolve(Object.assign({}, guardado, { tl_quotation_id: 'q1' })); },
    listarPresupuestos: function () { return Promise.resolve([]); } };
  A.presuATeamleader().then(function () {
    igual('sube el presupuesto que toca', pedido, 'p9');
    // Aquí no hay html2canvas: el PDF no se puede hacer y la oferta sube igual.
    igual('sin PDF posible, sube la oferta sola', conPdf, null);
    comprueba('y luego dice que ya está en el CRM', vPresupuestoVer().indexOf('Está en Teamleader') > -1);

    titulo('los interruptores del FV suelto (V22.0)');
    V.suelto = presuNuevoVacio(); V.suelto.cat = 'solar';
    A.presuSueltoChip('subvencion', '1');
    comprueba('un toque enciende la subvención', V.suelto.subvencion === true);
    A.presuSueltoChip('subvencion', '1');
    comprueba('otro la apaga', V.suelto.subvencion === false);
    A.presuSueltoChip('cargador', '1');
    comprueba('el cargador igual', V.suelto.cargador === true);
    comprueba('y se pinta marcado', camposSolarHTML(V.suelto).indexOf('chip sel" data-a="presuSueltoChip" data-k="cargador"') >= 0);
    resultado();
  }).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
}, 1600);

/* Presupuesto libre (6-11-2026): sin datos ni motor, empieza vacío y se monta
 * con líneas del catálogo o conceptos nuevos. */
setTimeout(function () {
  titulo('presupuesto libre: empezar de cero');
  V.user = { id: 'u9' }; V.sheet = null; V.presuEdit = null;
  V.agenda.clientes = [{ id: 'c1', nombre: 'Ana Ferrer' }]; V.agenda.cargado = true;
  A.presuNuevo();
  A.presuSueltoChip('libre', '1');
  var llamadas = [];
  visitasDB = {
    presupuestarSuelto: function (cat, datos, o) { llamadas.push([cat, datos, o]); return Promise.resolve({ ok: true, categoria: cat, lineas: [], incidencias: [], totales: { bruto: 0, dto_linea: 0, subtotal: 0, dto_global: 0, total: 0, coste: 0, lineas_sin_coste: 0 }, dto_global_pct: 0 }); },
    buscarProductos: function () { return Promise.resolve([]); },
  };
  A.presuCalcular('aire_acondicionado').then(function () {
    igual('pide al servidor el libre', llamadas[0][2].libre, true);
    igual('sin datos', Object.keys(llamadas[0][1]).length, 0);
    var hv = vPresuNuevo();
    comprueba('el panel vacío invita a buscar en el catálogo', hv.indexOf('Presupuesto vacío') > -1 && hv.indexOf('Añadir del catálogo') > -1);
    comprueba('y a crear un concepto nuevo sin escribir nada', hv.indexOf('Crear un concepto nuevo') > -1);
    comprueba('ya no sale el botón de empezar', hv.indexOf('Empezar de cero') < 0);
    A.presuSueltoChip('libre', '');
    comprueba('al volver al motor se olvida lo calculado', !V.presu.datos && vPresuNuevo().indexOf('Equipos, por unidad exterior') > -1);
    titulo('sin cliente no se sube a Teamleader; al asignarlo, sí (Enzo, 19-11-2026)');
  (function () {
    var antes = V.suelto, vista = V.view;
    V.view = 'presuNuevo';
    V.suelto = { cat: 'solar', cliente: 'juanjose', clienteId: null };
    comprueba('suelto con el nombre escrito pero sin elegir cliente: no se intenta', presuSueltoSinCliente());
    V.suelto = { cat: 'solar', cliente: 'Jose Maria', clienteId: 'c1' };
    comprueba('con cliente elegido, se sube al guardar', !presuSueltoSinCliente());
    V.suelto = antes; V.view = vista;
    comprueba('el aviso dice qué falta y qué hacer', /no tiene cliente/.test(PRESU_SIN_CLIENTE_TL) && /asígnale el cliente/.test(PRESU_SIN_CLIENTE_TL));
    comprueba('un presupuesto sin oferta en Teamleader se sube al asignarle cliente', presuFaltaEnTL({ id: 'p1', tl_quotation_id: null }));
    comprueba('uno que ya está en Teamleader, no', !presuFaltaEnTL({ id: 'p2', tl_quotation_id: 'q-1' }));
  })();
  resultado();
  }).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
}, 2300);
