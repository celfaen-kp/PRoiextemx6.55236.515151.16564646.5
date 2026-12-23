/* =============================================================================
 * Sysefen · Las escenas del manual de usuario
 *
 * Datos de mentira, con nombres inventados, para fotografiar cada pantalla de
 * la app tal como la ve cada tipo de usuario. Lo carga capturar.py en una copia
 * de index.html que expone `window.__m` (S, V, A, render…) y llama a
 * escena('nombre') antes de cada captura.
 *
 * Ninguna escena habla con Supabase: se marcan las cargas como hechas.
 * ============================================================================= */
(function () {
  const m = window.__m;
  // En las capturas la mascota del asistente sale en su imagen fija: el muñeco en 3D tarda en cargar y no saldría siempre igual.
  window.__mascotaQuieta = true;
  const { S, V, A } = m;
  const iso = (diasAtras, h, min) => { const d = new Date(); d.setDate(d.getDate() - diasAtras); d.setHours(h, min || 0, 0, 0); return d.toISOString(); };
  const fecha = (diasAtras) => { const d = new Date(); d.setDate(d.getDate() - diasAtras); return d.toISOString().slice(0, 10); };
  const hoy = fecha(0);

  // --- la empresa de ejemplo -------------------------------------------------
  const USERS = [
    { id: 'u1', nombre: 'Marta', rol: 'jefe', activo: true, pin: '1111' },
    { id: 'u2', nombre: 'Toni', rol: 'jefe', activo: true, pin: '2222' },
    { id: 'u3', nombre: 'Pau', rol: 'operario', activo: true, pin: '3333' },
    { id: 'u4', nombre: 'Lucía', rol: 'operario', activo: true, pin: '4444' },
    { id: 'u5', nombre: 'Ramón', rol: 'presupuestos', activo: true, pin: '5555', empId: 'e5' },
    { id: 'u6', nombre: 'Sara', rol: 'colaborador', activo: true, pin: '6666', empId: 'e6' },
    { id: 'u0', nombre: 'Administración', rol: 'admin', activo: true, pin: '9999' },
  ];
  const EMP = [
    { id: 'e1', nombre: 'Marta', rol: 'jefe', activo: true, nombre_completo: 'Marta Vidal Soler', email_avisos: 'marta@sysefen.app' },
    { id: 'e2', nombre: 'Toni', rol: 'jefe', activo: true, nombre_completo: 'Toni Ferrer Mas' },
    { id: 'e3', nombre: 'Pau', rol: 'operario', activo: true, nombre_completo: 'Pau Serra Riera', vacaciones_anuales: 30 },
    { id: 'e4', nombre: 'Lucía', rol: 'operario', activo: true, nombre_completo: 'Lucía Gómez Pons' },
    { id: 'e5', nombre: 'Ramón', rol: 'presupuestos', activo: true, nombre_completo: 'Ramón Bauzá Coll', email_avisos: 'ramon@sysefen.app' },
    { id: 'e6', nombre: 'Sara', rol: 'colaborador', activo: true, nombre_completo: 'Sara Llull Bosch' },
  ];
  const OBRAS = [
    { id: 'o1', numero: 137, categorias: ['AE', 'FV'], nombre: 'Casa Can Roca', cliente: 'Familia Roca', titulo: 'Casa Can Roca', dir: 'Camí de Son Vich 12', poblacion: 'Esporles', estado: 'en_curso', creado_en: iso(40, 9) },
    { id: 'o2', numero: 138, categorias: ['FV'], nombre: 'Nave Polígono Son Castelló', cliente: 'Talleres Pons', titulo: 'Nave Polígono Son Castelló', dir: 'Gremi Fusters 8', poblacion: 'Palma', estado: 'en_curso', creado_en: iso(25, 9) },
    { id: 'o3', numero: 140, categorias: ['AC'], nombre: 'Piso Blanquerna', cliente: 'Ana Ferrer', titulo: 'Piso Blanquerna', dir: 'Blanquerna 41', poblacion: 'Palma', estado: 'planificada', creado_en: iso(10, 9) },
    { id: 'o4', numero: 1000, categorias: ['AE'], nombre: 'Villa Sa Coma', cliente: 'Catalina Mir', titulo: 'Villa Sa Coma', dir: 'Sol 21', poblacion: 'Sa Coma', estado: 'cerrada', creado_en: iso(90, 9) },
    { id: 'o5', numero: 141, categorias: ['AC'], nombre: '', cliente: 'Familia Gil', titulo: 'Familia Gil', dir: 'Arxiduc 18', poblacion: 'Palma', estado: 'planificada', creado_en: iso(0, 9) },
  ];
  const FICHAJES = [];
  let fid = 1;
  const ficha = (userId, dias, h1, m1, h2, m2, obraId) => FICHAJES.push({ id: 'f' + fid++, userId, obraId: obraId || null, entrada: iso(dias, h1, m1), salida: h2 == null ? null : iso(dias, h2, m2) });
  for (let d = 12; d >= 1; d--) {
    if ([0, 6].includes(new Date(iso(d, 12)).getDay())) continue;
    ficha('u1', d, 7, 58, 15, 32, 'o1'); ficha('u2', d, 8, 3, 15, 40, 'o2');
    ficha('u3', d, 8, 1, 15, 35, 'o1'); ficha('u4', d, 8, 10, 15, 30, 'o2');
  }
  ficha('u1', 0, 7, 55, null, null, 'o1'); ficha('u3', 0, 8, 2, null, null, 'o1'); ficha('u2', 0, 8, 5, null, null, 'o2');
  const IMPUT = [];
  let iid = 1;
  for (let d = 12; d >= 1; d--) {
    if ([0, 6].includes(new Date(iso(d, 12)).getDay())) continue;
    [['u1', 'o1', 420, 'o3', 30], ['u2', 'o2', 450], ['u3', 'o1', 450], ['u4', 'o2', 300, 'o3', 140]].forEach(([u, o, mi, o2, mi2]) => {
      IMPUT.push({ id: 'i' + iid++, userId: u, fecha: fecha(d), categoria: 'obra', obraId: o, minutos: mi, nota: '', origen: 'app' });
      if (o2) IMPUT.push({ id: 'i' + iid++, userId: u, fecha: fecha(d), categoria: 'obra', obraId: o2, minutos: mi2, nota: '', origen: 'app' });
    });
  }
  const PARTES = [
    { id: 'p1', ref: 'P-2026-041', obraId: 'o1', fecha: fecha(1), autorId: 'u1', desc: 'Montaje de la unidad exterior de aerotermia y conexión hidráulica al acumulador.', horas: { u1: 7, u3: 7.5 }, mats: [{ id: 'm1', nombre: 'Tubo multicapa 20 mm', cant: '12 m', importe: '', compra: true }], nivel: 'Sin incidencias', inc: '', adjuntos: [], importe: '', obs: '', firmante: 'Miquel Roca', firma: 'data:image/png;base64,iVBORw0KGgo=', estado: 'enviado', creado: iso(1, 16) },
    { id: 'p2', ref: 'P-2026-040', obraId: 'o2', fecha: fecha(2), autorId: 'u2', desc: 'Tirada de bandeja y cableado del cuadro secundario.', horas: { u2: 7.5, u4: 7.5 }, mats: [], nivel: 'Leve', inc: 'Falta un magnetotérmico de 40 A; se pide para mañana.', adjuntos: [{ id: 'a1', nombre: 'cuadro.jpg', ext: 'JPG', peso: '640 KB', img: true, data: null, ruta: 'x' }], importe: '', obs: '', firmante: '', firma: null, estado: 'firmado', creado: iso(2, 17) },
    { id: 'p3', ref: 'P-2026-039', obraId: 'o3', fecha: fecha(4), autorId: 'u1', desc: 'Visita de replanteo con el cliente.', horas: { u1: 1.5 }, mats: [], nivel: 'Sin incidencias', inc: '', adjuntos: [], importe: '', obs: '', firmante: 'Ana Ferrer', firma: 'data:image/png;base64,iVBORw0KGgo=', estado: 'firmado', creado: iso(4, 12) },
  ];
  const MAT = {
    items: [
      { id: 'm1', texto: '3 sacos de cemento cola', tipo: 'comprar', obra_id: 'o1', urgente: true, voz: true, pedido_por: 'e1', creado_en: iso(0, 9), lleva_id: null, hecho_en: null, importe: null },
      { id: 'm2', texto: 'Taladro percutor grande', tipo: 'despacho', obra_id: 'o2', urgente: false, pedido_por: 'e3', creado_en: iso(1, 10), lleva_id: 'e2', hecho_en: null, importe: null },
      { id: 'm3', texto: 'Silicona neutra (2)', tipo: 'comprar', obra_id: 'o1', urgente: false, pedido_por: 'e3', creado_en: iso(2, 10), lleva_id: 'e3', hecho_en: iso(1, 18), hecho_por: 'e3', importe: 12.4 },
    ],
    notas: [{ id: 'n1', texto: 'El cuadro de Can Roca está en el garaje; la llave la tiene el cliente.', voz: true, autor_id: 'e1', creado_en: iso(0, 8) }],
  };
  const CLIENTES = [
    { id: 'c1', nombre: 'Juan Romero', telefono: '600 111 222', email: 'juan.romero@correo.es', direccion: 'Rosas 34', poblacion: 'Sa Coma', tl_id: 'tl-1', visitas: [], citas: [{ id: 'x1', inicio: iso(0, 13), estado: 'pendiente' }] },
    { id: 'c2', nombre: 'Ana Ferrer', telefono: '600 333 444', email: 'ana@correo.es', direccion: 'Blanquerna 41', poblacion: 'Palma', tl_id: 'tl-2', visitas: [{ id: 'v1', codigo: 'V-0012', estado: 'borrador', sync_estado: 'pendiente', fecha_visita: fecha(1) }], citas: [] },
    { id: 'c3', nombre: 'Javier Mendoza', telefono: '600 555 666', email: '', direccion: 'Carrer Llum 13', poblacion: 'Esporles', visitas: [], citas: [{ id: 'x2', inicio: iso(-5, 12), estado: 'pendiente' }] },
    { id: 'c4', nombre: 'Pep Vidal', telefono: '600 777 888', email: 'pep@correo.es', direccion: 'Major 3', poblacion: 'Inca', visitas: [], citas: [], contacto_estado: 'no_contesta', contacto_at: iso(-1, 11), contacto_por: 'e5', contacto_intentos: 2 },
    { id: 'c5', nombre: 'Marina Coll', telefono: '600 999 000', email: 'marina@correo.es', direccion: 'Sol 9', poblacion: 'Sóller', tl_id: 'tl-5', created_at: iso(9, 10), contacto_estado: 'contactado', contacto_at: iso(8, 10), contacto_por: 'e5',
      visitas: [{ id: 'v2', codigo: 'V-0009', estado: 'completada', sync_estado: 'sincronizada', fecha_visita: fecha(6) }], citas: [],
      presupuestos: [{ id: 'q1', categoria: 'aerotermia', titulo: 'Aerotermia y depósito de 250 l · Sóller', tl_numero: '2026/641', total_venta: 14860.5, created_at: iso(5, 17), tl_quotation_id: 'tlq1', revisado_at: iso(4, 10), revisado_por: 'e5', enviado_cliente_at: iso(4, 11), enviado_cliente_por: 'e5', respuesta_cliente: 'pendiente' }],
      proxima_accion: 'Llamar: ¿lo ha mirado?', proxima_accion_at: fecha(-2), proxima_accion_por: 'e5' },
    { id: 'c6', nombre: 'Familia Roca', telefono: '600 123 456', email: 'miquel@correo.es', direccion: 'Camí de Son Vich 12', poblacion: 'Esporles', tl_id: 'tl-6', created_at: iso(60, 9), contacto_estado: 'contactado',
      visitas: [{ id: 'v6', codigo: 'V-0005', estado: 'completada', sync_estado: 'sincronizada', fecha_visita: fecha(50) }], citas: [],
      presupuestos: [{ id: 'q6a', categoria: 'aerotermia', total_venta: 11000, created_at: iso(48, 10), tl_quotation_id: 'tlq6a', revisado_at: iso(47, 10), enviado_cliente_at: iso(46, 10), respuesta_cliente: 'aceptado', respondido_at: iso(42, 10), obra_id: 'o1' },
        { id: 'q6b', categoria: 'solar', total_venta: 7400, created_at: iso(48, 11), tl_quotation_id: 'tlq6b', revisado_at: iso(47, 10), enviado_cliente_at: iso(46, 10), respuesta_cliente: 'aceptado', respondido_at: iso(42, 10), obra_id: 'o1' }] },
    { id: 'c7', nombre: 'Talleres Pons', tipo: 'empresa', telefono: '971 000 111', email: 'oficina@tallerespons.es', direccion: 'Gremi Fusters 8', poblacion: 'Palma', tl_id: 'tl-7', created_at: iso(40, 9), contacto_estado: 'contactado',
      visitas: [{ id: 'v7', codigo: 'V-0007', estado: 'completada', sync_estado: 'sincronizada', fecha_visita: fecha(34) }], citas: [],
      presupuestos: [{ id: 'q7', categoria: 'solar', total_venta: 23800, created_at: iso(32, 10), tl_quotation_id: 'tlq7', revisado_at: iso(31, 10), enviado_cliente_at: iso(31, 12), respuesta_cliente: 'aceptado', respondido_at: iso(27, 10), obra_id: 'o2' }] },
    { id: 'c8', nombre: 'Carme Bonet', telefono: '600 246 810', email: 'carme@correo.es', poblacion: 'Alaró', origen: 'web', lead_at: iso(0, 8), created_at: iso(0, 8), visitas: [], citas: [],
      motivo_web: 'Quiero poner placas en casa, tejado a dos aguas. Pago unos 140 € al mes de luz.' },
    { id: 'c9', nombre: 'Lluís Amengual', telefono: '600 135 791', email: 'lluis@correo.es', direccion: 'Pau 4', poblacion: 'Binissalem', tl_id: 'tl-9', created_at: iso(12, 9), contacto_estado: 'contactado',
      visitas: [{ id: 'v9', codigo: 'V-0010', estado: 'completada', sync_estado: 'sincronizada', fecha_visita: fecha(3) }], citas: [],
      presupuestos: [{ id: 'q9', categoria: 'solar', total_venta: 9980, created_at: iso(2, 11), estado: 'revisar', respuesta_cliente: 'pendiente' }] },
    { id: 'c10', nombre: 'Hotel Es Port', tipo: 'empresa', telefono: '971 222 333', email: 'direccion@hotelesport.es', poblacion: 'Port de Sóller', created_at: iso(20, 9), contacto_estado: 'contactado', visitas: [], citas: [],
      aplazado_hasta: fecha(-60), aplazado_motivo: 'Lo retoman al cerrar temporada' },
    { id: 'c11', nombre: 'Joan Riera', telefono: '600 864 200', email: 'joan@correo.es', poblacion: 'Manacor', tl_id: 'tl-11', created_at: iso(35, 9), contacto_estado: 'contactado',
      visitas: [{ id: 'v11', codigo: 'V-0006', estado: 'completada', sync_estado: 'sincronizada', fecha_visita: fecha(30) }], citas: [],
      presupuestos: [{ id: 'q11', categoria: 'aire_acondicionado', total_venta: 6200, created_at: iso(28, 10), tl_quotation_id: 'tlq11', revisado_at: iso(27, 10), enviado_cliente_at: iso(27, 12), respuesta_cliente: 'rechazado', respondido_at: iso(20, 10) }] },
    { id: 'c12', nombre: 'Catalina Mir', telefono: '600 975 310', email: 'cati@correo.es', direccion: 'Sol 21', poblacion: 'Sa Coma', tl_id: 'tl-12', created_at: iso(120, 9), contacto_estado: 'contactado', visitas: [], citas: [],
      presupuestos: [{ id: 'q12', categoria: 'aerotermia', total_venta: 12400, created_at: iso(110, 10), tl_quotation_id: 'tlq12', enviado_cliente_at: iso(108, 10), respuesta_cliente: 'aceptado', respondido_at: iso(104, 10), obra_id: 'o4' }] },
  ];
  // Lo que se ha hablado con cada cliente (la bitácora de su ficha).
  const BITACORA = {
    c5: [
      { id: 'b1', tipo: 'llamada', texto: 'Lo está mirando con su marido. Le interesa el depósito de 250 l; llamar el viernes.', at: iso(2, 12), por: 'e5' },
      { id: 'b2', tipo: 'presupuesto', texto: 'Presupuesto de Aerotermia enviado al cliente · 14.860,50 €', at: iso(4, 11), por: 'e5' },
      { id: 'b3', tipo: 'visita', texto: 'Visita V-0009 cerrada y enviada a Teamleader', at: iso(6, 12), por: 'e5' },
      { id: 'b4', tipo: 'llamada', texto: 'Contactada: quiere quitar la caldera de gasóleo antes del invierno.', at: iso(8, 10), por: 'e5' },
    ],
    c4: [{ id: 'b5', tipo: 'llamada', texto: 'No coge. Le dejo un WhatsApp.', at: iso(1, 11), por: 'e5' }],
    c10: [{ id: 'b6', tipo: 'nota', texto: 'Quieren fotovoltaica para la cubierta del comedor. Volver a llamar en enero.', at: iso(15, 10), por: 'e5' }],
  };
  const CITAS = [
    { id: 'x1', cliente_id: 'c1', estado: 'pendiente', inicio: iso(0, 13), duracion_min: 60, empleado_id: 'e5', categorias: ['aire_acondicionado'], direccion: 'Rosas 34', poblacion: 'Sa Coma', nota: 'Llamar antes de llegar', confirmacion_enviada_at: iso(2, 10), cliente: CLIENTES[0] },
    { id: 'x2', cliente_id: 'c3', estado: 'pendiente', inicio: iso(-5, 12), duracion_min: 90, empleado_id: 'e5', categorias: ['solar', 'aerotermia'], direccion: 'Carrer Llum 13', poblacion: 'Esporles', cliente: CLIENTES[2] },
    { id: 'x3', cliente_id: 'c5', estado: 'visitada', inicio: iso(6, 10), duracion_min: 60, empleado_id: 'e5', categorias: ['aerotermia'], visita_id: 'v2', cliente: CLIENTES[4] },
  ];
  const VISITAS = [
    { id: 'v1', codigo: 'V-0012', estado: 'borrador', sync_estado: 'pendiente', fecha_visita: fecha(1), direccion: 'Blanquerna 41', poblacion: 'Palma', cliente: CLIENTES[1], fichas: [{ categoria: 'aire_acondicionado' }] },
    { id: 'v2', codigo: 'V-0009', estado: 'completada', sync_estado: 'sincronizada', sync_at: iso(5, 18), fecha_visita: fecha(6), direccion: 'Sol 9', poblacion: 'Sóller', cliente: CLIENTES[4], fichas: [{ categoria: 'aerotermia' }] },
    { id: 'v3', codigo: 'V-0011', estado: 'completada', sync_estado: 'pendiente', fecha_visita: fecha(2), direccion: 'Major 3', poblacion: 'Inca', cliente: CLIENTES[3], fichas: [{ categoria: 'solar' }] },
  ];
  const PRESUS = [
    { id: 'q1', categoria: 'aerotermia', titulo: 'Aerotermia y depósito de 250 l · Sóller', total_venta: 14860.5, estado: 'enviado', sync_estado: 'sincronizado', tl_quotation_id: 'tlq1', tl_numero: '2026/641', created_at: iso(5, 17), cliente_id: 'c5', revisado_at: iso(4, 10), enviado_cliente_at: iso(4, 11), respuesta_cliente: 'pendiente', cliente: { nombre: 'Marina Coll' }, visita: { codigo: 'V-0009' } },
    { id: 'q7', categoria: 'solar', titulo: 'Talleres Pons · Fronius · 20 kWp', total_venta: 23800, estado: 'enviado', sync_estado: 'sincronizado', tl_quotation_id: 'tlq7', tl_numero: '2026/633', created_at: iso(32, 10), cliente_id: 'c7', revisado_at: iso(31, 10), enviado_cliente_at: iso(31, 12), respuesta_cliente: 'aceptado', respondido_at: iso(27, 10), obra_id: 'o2', cliente: { nombre: 'Talleres Pons' }, visita: { codigo: 'V-0007' } },
    { id: 'q2', categoria: 'aire_acondicionado', titulo: 'Aire acondicionado · Gil', total_venta: 3421.8, estado: 'generado', sync_estado: 'pendiente', tl_quotation_id: null, created_at: iso(1, 12), cliente: { nombre: 'Familia Gil' }, visita: null },
    { id: 'q3', categoria: 'solar', titulo: null, total_venta: 9980, estado: 'revisar', sync_estado: 'pendiente', tl_quotation_id: null, created_at: iso(2, 11), cliente: { nombre: 'Pep Vidal' }, visita: { codigo: 'V-0011' } },
  ];
  const PRESU_VER = {
    id: 'q2', categoria: 'aire_acondicionado', titulo: 'Aire acondicionado · Gil', created_at: iso(1, 12), total_venta: 3421.8, dto_global_pct: 0, motor_version: '1.1',
    estado: 'generado', sync_estado: 'pendiente', tl_quotation_id: null, cliente: { id: 'c9', nombre: 'Familia Gil' }, visita: null,
    incidencias: [],
    lineas: [
      { orden: 1, seccion: 'Equipos', descripcion: 'EZ-12RD6-I — Salón', detalle_tecnico: 'Midea Solstice · unidad interior mural · 3,5 kW frío · 3,8 kW calor · R-32', cantidad: 1, unidad: 'ud', precio_tarifa: 260, precio_venta: 260, dto_linea_pct: 0, iva: 21, origen: 'regla', origen_regla_id: 'r1' },
      { orden: 2, seccion: 'Equipos', descripcion: 'EZ-09RD6-I — Dormitorio', detalle_tecnico: 'Midea Solstice · unidad interior mural · 2,6 kW frío · 2,9 kW calor · R-32', cantidad: 1, unidad: 'ud', precio_tarifa: 230, precio_venta: 230, dto_linea_pct: 0, iva: 21, origen: 'regla', origen_regla_id: 'r1' },
      { orden: 3, seccion: 'Equipos', descripcion: 'M2O-14N8', detalle_tecnico: 'Midea Multisistema · unidad exterior multisistema para hasta 2 interiores · 4,1 kW frío', cantidad: 1, unidad: 'ud', precio_tarifa: 1350, precio_venta: 1350, dto_linea_pct: 0, iva: 21, origen: 'regla', origen_regla_id: 'r2' },
      { orden: 4, seccion: 'Instalación', descripcion: 'C100: Tubería frigorífica y aislamiento', cantidad: 2, unidad: 'ud', precio_tarifa: 245, precio_venta: 490, dto_linea_pct: 0, iva: 21, origen: 'partida' },
      { orden: 5, seccion: 'Instalación', descripcion: 'C101: Electricidad', cantidad: 2, unidad: 'ud', precio_tarifa: 72, precio_venta: 144, dto_linea_pct: 0, iva: 21, origen: 'partida' },
      { orden: 6, seccion: 'Instalación', descripcion: 'C102: Soportes unidad exterior', cantidad: 1, unidad: 'ud', precio_tarifa: 45, precio_venta: 45, dto_linea_pct: 0, iva: 21, origen: 'partida' },
      { orden: 7, seccion: 'Instalación', descripcion: 'C104: Mano de obra', cantidad: 2, unidad: 'ud', precio_tarifa: 450, precio_venta: 900, dto_linea_pct: 0, iva: 21, origen: 'partida' },
      { orden: 8, seccion: 'Instalación', descripcion: 'C103: Exceso metro', cantidad: 0.05, unidad: 'ud', precio_tarifa: 52, precio_venta: 2.8, dto_linea_pct: 0, iva: 21, origen: 'partida' },
    ],
  };

  // El presupuesto de la familia Gil, ya revisado (toca enviarlo) y después aceptado y firmado.
  const PRESU_REVISADO = Object.assign({}, PRESU_VER, { estado: 'aprobado', sync_estado: 'sincronizado', tl_quotation_id: 'tlq2', tl_numero: '2026/640', cliente_id: 'c13', cliente: { id: 'c13', nombre: 'Familia Gil' }, revisado_at: iso(0, 9), revisado_por: 'e5', respuesta_cliente: 'pendiente', validez_dias: 15 });
  const PRESU_ACEPTADO = Object.assign({}, PRESU_REVISADO, { estado: 'enviado', created_at: iso(6, 12), revisado_at: iso(5, 9), enviado_cliente_at: iso(5, 10), enviado_cliente_por: 'e5', enviado_correo_at: iso(5, 10), enviado_correo_a: 'familia.gil@correo.es',
    respuesta_cliente: 'aceptado', respondido_at: iso(1, 19), firmado_at: iso(1, 19), firma_nombre: 'Marta Gil Pons', firma_dni: '00000000T', pdf_firmado_ruta: 'x', obra_id: 'o5' });
  const EMPRESA = 'SYSEFEN GROUP 2024 SL';
  const fac = (o) => Object.assign({ tipo: 'factura', entidad: EMPRESA, cobros: [], origen: 'app' }, o);
  const FACTURAS = [
    fac({ id: 'fa6', tl_id: 't-fa6', numero: null, estado: 'borrador', pagada: false, fecha: fecha(0), vence: null, cliente_nombre: 'Familia Gil', base: 1710.9, iva: 359.29, total: 2070.19, pendiente: 2070.19, impuestos: [{ pct: 21, base: 1710.9, cuota: 359.29 }], lineas: [{ seccion: null, descripcion: 'Anticipo', cantidad: 1, precio: 1710.9, importe: 1710.9, iva_pct: 21 }], hito: { modo: 'porcentaje', pct: 50 }, presupuesto_id: 'q2' }),
    fac({ id: 'fa5', tl_id: 't-fa5', numero: '2026 / 214', estado: 'pendiente', pagada: false, fecha: fecha(8), vence: fecha(-22), cliente_nombre: 'Talleres Pons', cliente_email: 'oficina@tallerespons.es', base: 9520, iva: 1999.2, total: 11519.2, pendiente: 11519.2, impuestos: [{ pct: 21, base: 9520, cuota: 1999.2 }],
      lineas: [{ seccion: null, descripcion: 'Anticipo', descripcion_larga: 'Anticipo del 40 % del presupuesto 2026/633 · Instalación fotovoltaica de 20 kWp', cantidad: 1, precio: 9520, importe: 9520, iva_pct: 21 }], hito: { modo: 'porcentaje', pct: 40 }, presupuesto_id: 'q7', forma_pago: 'after_invoice_date:30' }),
    fac({ id: 'fa4', tl_id: 't-fa4', numero: '2026 / 209', estado: 'pendiente', pagada: false, fecha: fecha(40), vence: fecha(10), cliente_nombre: 'Catalina Mir', base: 6200, iva: 1302, total: 7502, pendiente: 7502, impuestos: [{ pct: 21, base: 6200, cuota: 1302 }], lineas: [{ descripcion: 'Resto de la instalación de aerotermia', cantidad: 1, precio: 6200, importe: 6200, iva_pct: 21 }], origen: 'teamleader' }),
    fac({ id: 'fa3', tl_id: 't-fa3', numero: '2026 / 205', estado: 'pagada', pagada: true, fecha: fecha(42), vence: fecha(42), cliente_nombre: 'Familia Roca', base: 5500, iva: 1155, total: 6655, pendiente: 0, impuestos: [{ pct: 21, base: 5500, cuota: 1155 }], lineas: [{ descripcion: 'Anticipo', cantidad: 1, precio: 5500, importe: 5500, iva_pct: 21 }], cobros: [{ importe: 6655, fecha: fecha(40) }], hito: { modo: 'porcentaje', pct: 50 }, presupuesto_id: 'q6a' }),
    fac({ id: 'fa2', tipo: 'abono', tl_id: 't-fa2', numero: 'R2026 / 12', estado: 'emitido', fecha: fecha(55), cliente_nombre: 'Joan Riera', base: 300, iva: 63, total: 363, tl_factura_abonada_id: 't-fa1', impuestos: [{ pct: 21, base: 300, cuota: 63 }], lineas: [{ descripcion: 'Abono de la visita técnica', cantidad: 1, precio: 300, importe: 300, iva_pct: 21 }], origen: 'teamleader' }),
    fac({ id: 'fa1', tl_id: 't-fa1', numero: '2026 / 198', estado: 'pagada', pagada: true, fecha: fecha(60), vence: fecha(60), cliente_nombre: 'Joan Riera', base: 300, iva: 63, total: 363, pendiente: 0, impuestos: [{ pct: 21, base: 300, cuota: 63 }], lineas: [{ descripcion: 'Visita técnica', cantidad: 1, precio: 300, importe: 300, iva_pct: 21 }], cobros: [{ importe: 363, fecha: fecha(58) }], origen: 'teamleader' }),
  ];
  const FAC_OPCIONES = { entidades: [{ id: 'en1', nombre: EMPRESA }], entidad_id: 'en1',
    ivas: { en1: [{ id: 'i0', nombre: 'Ventas 0% IVA', pct: 0 }, { id: 'i10', nombre: 'Ventas 10% IVA', pct: 10 }, { id: 'i21', nombre: 'Ventas 21% IVA', pct: 21 }] },
    formas_pago: [{ type: 'cash', days: 0 }, { type: 'after_invoice_date', days: 30 }],
    cliente: { id: 'c13', nombre: 'Familia Gil', nif: '00000000T', en_teamleader: true },
    presupuesto: { id: 'q2', titulo: 'Aire acondicionado · Gil', numero: '2026/640', total: 3421.8, aceptado: true, en_teamleader: true },
    lineas: PRESU_VER.lineas.map((l, i) => ({ id: 'l' + (i + 1), seccion: l.seccion, descripcion: l.descripcion, cantidad: l.cantidad, precio_venta: l.precio_venta })),
    facturas: [] };
  // Un catálogo de mentira (marcas y precios inventados) para la pestaña de Márgenes.
  const CATALOGO_MG = (() => {
    const productos = []; let n = 0;
    const pon = (tarifa, marca, familia, nombres, recargo, dto, base) => nombres.forEach((nombre, i) => productos.push({ id: 'mg' + (++n), referencia: (marca || 'SY').toUpperCase().slice(0, 4) + '-' + (100 + n), nombre, familia,
      precio_tarifa: base + i * 180, descuento_proveedor: dto, recargo, aplica_cdc: false, tarifa_id: tarifa, marca, sin_recargo: null }));
    pon('t1', 'solen', 'inversor', ['Solen Uno 3.0', 'Solen Uno 5.0', 'Solen Uno 6.0', 'Solen Trio 8.0 Plus', 'Solen Trio 10.0 Plus'], 1.282051, 0, 950);
    pon('t1', 'solen', 'inversor', ['Solen Trio 15.0'], 1.2, 0, 2300);
    pon('t1', 'solen', 'contador', ['Solen Meter 63A', 'Solen Meter TS 5kA'], 1.2, 0, 160);
    pon('t1', 'voltaris', 'inversor', ['Voltaris H-5K', 'Voltaris H-8K', 'Voltaris H-10K'], 1.538462, 0, 780);
    pon('t1', 'voltaris', 'bateria', ['Voltaris Stack 5 kWh', 'Voltaris Stack 7 kWh'], 1.538462, 0, 1450);
    pon('t1', 'voltaris', 'accesorio', ['Voltaris Dongle WLAN', 'Voltaris Backup Box'], 1.538462, 0, 90);
    pon('t1', 'micra', 'microinversor', ['Micra M8', 'Micra M8 HC'], 1.428571, 0, 105);
    pon('t1', 'micra', 'accesorio', ['Micra Gateway', 'Micra cable troncal', 'Micra tapón'], 1.428571, 0, 12);
    pon('t1', 'lumen', 'bateria', ['Lumen 5K3', 'Lumen 10K6'], 2, 0, 900);
    pon('t2', null, 'bomba_calor', ['Termia Aire 5', 'Termia Aire 8', 'Termia Aire 12'], null, 43, 3900);
    pon('t2', null, 'acumulador', ['Termia Acu 200', 'Termia Acu 300'], null, 43, 1500);
    pon('t3', null, 'material', ['Soporte de suelo', 'Bancada antivibratoria'], 1.5, 0, 40);
    return { productos,
      proveedores: [{ codigo: 'distribuidor', nombre: 'Distribuidor Solar' }, { codigo: 'termia', nombre: 'Termia' }, { codigo: 'sysefen', nombre: 'Sysefen (partidas propias)' }],
      tarifas: [{ id: 't1', nombre: 'Fotovoltaica 2026', proveedor: { codigo: 'fotovoltaica', nombre: 'Distribuidor fotovoltaica' } }, { id: 't2', nombre: 'Termia 2026', proveedor: { codigo: 'termia', nombre: 'Termia' } },
        { id: 't3', nombre: 'Catálogo propio', proveedor: { codigo: 'sysefen', nombre: 'Sysefen (partidas propias)' } }],
      marcas: ['Solen', 'Voltaris', 'Micra', 'Lumen'].map((x) => ({ marca: x, proveedor_codigo: 'distribuidor' })) };
  })();

  // Unos pocos precios del modelo fotovoltaico, para la pantalla de Precios.
  const PRECIOS_FV = [
    { grupo: 'Precios de venta y margen', ruta: ['parametros', 'margen_obj'], nombre: 'Margen objetivo sobre la venta (0,5 = 50 %)', valor: 0.5, ud: '', nota: '' },
    { grupo: 'Precios de venta y margen', ruta: ['parametros', 'venta_jornada'], nombre: 'Mano de obra: venta de la jornada de la pareja', valor: 880, ud: '€', nota: '' },
    { grupo: 'Precios de venta y margen', ruta: ['parametros', 'venta_documentacion'], nombre: 'Documentación y legalización: precio de venta', valor: 400, ud: '€', nota: '' },
    { grupo: 'Precios de venta y margen', ruta: ['parametros', 'horas_documentacion'], nombre: 'Documentación y legalización: horas de Xavi', valor: 5, ud: 'h', nota: '' },
    { grupo: 'Costes de personal y desplazamiento', ruta: ['parametros', 'eur_h'], nombre: 'Coste de la hora de técnico y oficina', valor: 40, ud: '€/h', nota: '' },
    { grupo: 'Costes de personal y desplazamiento', ruta: ['parametros', 'horas_jornada'], nombre: 'Horas de una jornada', valor: 8, ud: 'h', nota: '' },
  ];

  const EMPRESA_LEG = { email_legalizaciones: 'xavi@sysefen.app', instalador_razon_social: 'Sysefen Eficiencia Energética SL', instalador_numero: 'IB-01234', instalador_nombre: 'Xavier Pons Mas', instalador_nif: '43111222K', instalador_direccion: 'Gremi Fusters 8', instalador_cp_localidad: '07009 Palma', instalador_telefono: '696 284 058', aparato_verificador: 'Fluke 1736 · nº 4521008' };
  const LEGS = [
    { id: 'L1', obra_id: 'o1', cliente_id: 'c2', estado: 'borrador', created_at: iso(1, 10), updated_at: iso(0, 9), obra: { id: 'o1', nombre: 'Casa Can Roca', cliente: 'Familia Roca' },
      datos: { cliente_nombre: 'Miquel Roca Vidal', cliente_dni: '43222333L', cliente_direccion: 'Camí de Son Vich 12', cliente_cp_localidad: '07190 Esporles', cliente_telefono: '600 123 456', cliente_email: 'miquel@correo.es',
        inst_direccion: 'Camí de Son Vich 12', inst_cp_localidad: '07190 Esporles', inst_poblacion: 'Esporles', inst_ref_catastral: '07020A00500123', inst_cups: 'ES0031408123456789JK', inst_cau: 'ES0031408123456789JKA000',
        inst_tipo_terreno: 'rustico', inst_uso: 'domestico', inst_modalidad: 'con_exc_con_comp', inst_potencia_kw: 5.1, inst_tension: '230', inst_edm_alquiler: 'si', inst_serv_aux: 'no', inst_colectivo: 'no', inst_proxima_red: 'no', inst_acumulacion: 'no', inst_no_vertido: 'no', inst_limitacion_parcial: 'no', inst_venta_100: 'no', inst_edm_gen_neta: 'no',
        rec_potencia_contratada: 5.75, rec_distribuidora: 'e-distribución', fv_inv_cantidad: 1, fv_inv_modelo: 'Fronius Primo GEN24 4.6', fv_inv_potencia_kw: 4.6, fv_pan_cantidad: 10, fv_pan_modelo: 'Trina Vertex S 510', fv_pan_potencia_w: 510, fv_ubicacion: 'cubierta', fv_orientacion: 'Sur', fv_inclinacion: 30, fv_frecuencia: 50,
        prev_generada: 7800, prev_autoconsumida: 4200, prev_vertida: 3600, verif_fecha: hoy } },
    { id: 'L2', obra_id: 'o2', estado: 'enviada', enviada_a: 'xavi@sysefen.app', enviada_at: iso(6, 12), created_at: iso(8, 10), updated_at: iso(6, 12), obra: { id: 'o2', nombre: 'Nave Polígono Son Castelló', cliente: 'Talleres Pons' },
      datos: { cliente_nombre: 'Talleres Pons SL', cliente_dni: 'B07123456', inst_direccion: 'Gremi Fusters 8', inst_potencia_kw: 20, verif_hecha: true } },
  ];

  // --- lo común a todas las escenas ------------------------------------------
  const FASES = [
    { id: 'f1', obra_id: 'o1', categoria: null, orden: 10, nombre: 'Pedido de material', pct: 100, no_aplica: false, hecha_en: iso(30, 9), hecha_por: 'e1' },
    { id: 'f2', obra_id: 'o1', categoria: null, orden: 20, nombre: 'Recepción de material', pct: 80, no_aplica: false },
    { id: 'f3', obra_id: 'o1', categoria: null, orden: 30, nombre: 'Replanteo', pct: 100, no_aplica: false },
    { id: 'f4', obra_id: 'o1', categoria: 'AE', orden: 210, nombre: 'Ubicación unidad exterior', pct: 100, no_aplica: false },
    { id: 'f5', obra_id: 'o1', categoria: 'AE', orden: 220, nombre: 'Sala de máquinas', pct: 50, no_aplica: false },
    { id: 'f5b', obra_id: 'o1', categoria: 'AE', orden: 225, nombre: 'Emisores', pct: 0, no_aplica: false, opciones_posibles: ['Suelo radiante', 'Fancoils', 'Radiadores'], opciones: ['Suelo radiante'] },
    { id: 'f6', obra_id: 'o1', categoria: 'AE', orden: 230, nombre: 'Hidráulica', pct: 0, no_aplica: false },
    { id: 'f7', obra_id: 'o1', categoria: 'AE', orden: 240, nombre: 'Eléctrica', pct: 0, no_aplica: false },
    { id: 'f8', obra_id: 'o1', categoria: 'AE', orden: 250, nombre: 'Puesta en marcha', pct: 0, no_aplica: false },
    { id: 'f9', obra_id: 'o1', categoria: 'AE', orden: 260, nombre: 'Legalización', pct: 0, no_aplica: false },
    { id: 'f10', obra_id: 'o1', categoria: 'FV', orden: 110, nombre: 'Fijaciones y estructura', pct: 100, no_aplica: false },
    { id: 'f11', obra_id: 'o1', categoria: 'FV', orden: 120, nombre: 'Montaje de paneles', pct: 75, no_aplica: false },
    { id: 'f12', obra_id: 'o1', categoria: 'FV', orden: 130, nombre: 'Cableado de continua', pct: 25, no_aplica: false },
    { id: 'f13', obra_id: 'o1', categoria: 'FV', orden: 140, nombre: 'Inversor y baterías', pct: 0, no_aplica: false },
    { id: 'f14', obra_id: 'o1', categoria: 'FV', orden: 150, nombre: 'Cableado de alterna y protecciones', pct: 0, no_aplica: false },
    { id: 'f15', obra_id: 'o1', categoria: 'FV', orden: 160, nombre: 'Puesta en marcha', pct: 0, no_aplica: false },
    { id: 'f16', obra_id: 'o1', categoria: 'FV', orden: 170, nombre: 'Legalización', pct: 0, no_aplica: false },
    { id: 'f17', obra_id: 'o1', categoria: null, orden: 900, nombre: 'Cobro final', pct: 0, no_aplica: false },
    { id: 'f20', obra_id: 'o2', categoria: 'FV', orden: 110, nombre: 'Fijaciones y estructura', pct: 100, no_aplica: false },
    { id: 'f21', obra_id: 'o2', categoria: 'FV', orden: 120, nombre: 'Montaje de paneles', pct: 100, no_aplica: false },
    { id: 'f22', obra_id: 'o2', categoria: 'FV', orden: 160, nombre: 'Puesta en marcha', pct: 50, no_aplica: false },
  ];
  /** Como en un navegador que reconoce la voz: así salen los micrófonos del asistente. */
  function conVoz() { window.webkitSpeechRecognition = window.webkitSpeechRecognition || function () {}; }
  function base(userId) {
    S.users = USERS.map((u) => Object.assign({}, u));
    S.obras = OBRAS.map((o) => Object.assign({}, o));
    S.fichajes = FICHAJES.map((f) => Object.assign({}, f));
    S.imputaciones = IMPUT.map((i) => Object.assign({}, i));
    S.partes = PARTES.map((p) => Object.assign({}, p));
    S.fases = FASES.map((f) => Object.assign({}, f)); V.fasesCargadas = true;
    S.ausencias = []; S.justificantes = []; S.festivos = []; S.empresa = 'Sysefen'; S.opts = { gps: true, recordatorio: true, importesOperario: false };
    m.empRows(EMP.map((e) => Object.assign({}, e)));
    const mapa = {}; EMP.forEach((e) => { mapa[e.nombre] = e.id; }); m.empIdPorNombre(mapa);
    const inv = {}; EMP.forEach((e) => { inv[e.id] = e.nombre; }); m.nombrePorEmpId(inv);
    V.user = userId ? { id: userId } : null;
    V.sheet = null; V.err = false; V.obraId = null; V.tabHoras = 'empleado'; V.firmaPendiente = null;
    V.mat = { items: MAT.items.map((x) => Object.assign({}, x)), notas: MAT.notas.slice(), cargado: true, cargando: false, error: null, tab: 'pend', filtro: 'todo', avisado: true };
    V.matNuevo = { texto: '', tipo: 'comprar', obraId: null, urgente: false, voz: false }; V.notaNueva = { texto: '' };
    V.agenda = Object.assign(V.agenda || {}, { cargado: true, cargando: false, error: null, citas: CITAS.map((c) => Object.assign({}, c)), clientes: CLIENTES.map((c) => Object.assign({}, c, { facturas: FACTURAS.filter((f) => f.cliente_nombre === c.nombre) })), filtro: 'todas', filtroCli: 'todos', dia: null, verMes: false, buscar: '' });
    V.visitas = VISITAS.map((v) => Object.assign({}, v)); V.visitasCargadas = true;
    V.presuLista = { cargado: true, cargando: false, error: null, filas: PRESUS.map((p) => Object.assign({}, p)) };
    V.bitacora = BITACORA; V.agenda.vista = 'tablero'; V.agenda.tbOrden = {}; V.agenda.ultimoCliente = null; V.agenda.visitasCliente = {};
    V.fac = { lista: FACTURAS.map((f) => Object.assign({}, f)), cargando: false, error: null, buscar: '', filtro: 'todas', sync: null };
    V.presuVer = null; V.presuEdit = null; V.precios = null;
    V.copias = { cargado: true, busy: false, enCurso: null, error: null, lista: [{ estado: 'ok', terminada_en: iso(3, 4), tablas: 53, filas: 48210, archivos: 1930, bytes: 812 * 1048576, nombre: 'copia-' + fecha(3) }] };
    V.listaCompra = { busy: null, correos: ['ramon@sysefen.app', 'oficina@sysefen.app'], correosTxt: null, correosBusy: false, error: null };
    V.crm = Object.assign(V.crm || {}, { cargado: true, conectado: true, busy: false, error: null });
    try { m.limpiarBorradorVisita(); } catch (e) {}
  }

  const ESCENAS = {
    // --- entrar -----------------------------------------------------------------
    'login': () => { base(null); V.view = 'login'; },
    'pin': () => { base(null); V.view = 'pin'; V.pinUser = 'u3'; V.pin = '12'; },
    // --- operario ---------------------------------------------------------------
    'op-hoy-fuera': () => { base('u4'); V.view = 'hoy'; },
    'op-hoy-dentro': () => { base('u3'); V.view = 'hoy'; },
    'op-hoy-plan': () => { base('u3'); V.view = 'hoy'; const hoy = new Date().toISOString().slice(0, 10); V.planCargado = true; V.planMio = [{ id: 'plx', fecha: hoy, empleado_id: 'e3', obra_id: 'o1', codigo: 'OB-137', cliente: 'Familia Roca', obra: 'Casa Can Roca', direccion: 'Camí de Son Vich 12', poblacion: 'Esporles', categorias: ['AE', 'FV'], hora_prevista: '08:00:00', nota: 'Llevar escalera grande', planificador: 'Ramón' }]; },
    'op-hoy-sinplan': () => { base('u3'); V.view = 'hoy'; V.planCargado = true; V.planMio = []; },
    'op-obras': () => { base('u3'); V.view = 'obras'; },
    'op-horas': () => { base('u3'); V.view = 'horas'; },
    'op-perfil': () => { base('u3'); V.view = 'ajustes'; },
    'op-menu': () => { base('u3'); V.view = 'hoy'; V.sheet = { tipo: 'menuUsuario' }; },
    // --- jefe de obra ------------------------------------------------------------
    'jefe-hoy': () => { base('u1'); V.view = 'hoy'; },
    'jefe-obras': () => { base('u1'); V.view = 'obras'; },
    'jefe-obra': () => { base('u1'); V.view = 'obra'; V.obraId = 'o1'; V.obraRango = 'total'; },
    'jefe-partes': () => { base('u1'); V.view = 'partes'; },
    'jefe-parte-obra': () => { base('u1'); V.view = 'partes'; V.sheet = { tipo: 'nuevoParteObra', buscar: '' }; },
    'jefe-horas': () => { base('u1'); V.view = 'horas'; V.tabHoras = 'empleado'; },
    'jefe-horas-obra': () => { base('u1'); V.view = 'horas'; V.tabHoras = 'obra'; },
    'jefe-imputar': () => { base('u1'); V.view = 'imputar'; V.impFecha = fecha(1); },
    'jefe-ajustes': () => { base('u1'); V.view = 'ajustes'; },
    // --- administración ----------------------------------------------------------
    'admin-hoy': () => { base('u0'); V.view = 'hoy'; },
    'admin-empleados': () => { base('u0'); V.view = 'empleados'; },
    'admin-empleado': () => { base('u0'); A.abrirEmpleado && A.abrirEmpleado('u3'); V.view = 'empleado'; },
    // El certificado médico de un día (V36.1): una baja con su papel, sin abrir todavía por Administración.
    'admin-planilla': () => { base('u0'); certificadoEscena(); V.view = 'planilla'; V.planEmp = 'u3'; V.planMes = hoy.slice(0, 7);
      V.planFirmas = { u3: { cargado: true, cargando: false, mapa: { [hoy.slice(0, 7)]: hoy.slice(0, 8) + '03T09:15:00' } } }; },   // el mes, ya firmado por el empleado
    'op-certificado': () => { base('u3'); certificadoEscena(); V.view = 'planilla'; V.planEmp = 'u3'; V.planMes = hoy.slice(0, 7);
      V.sheet = { tipo: 'justificantes', userId: 'u3', fecha: hoy.slice(0, 8) + '02', vuelve: false, busy: false, err: '', confirma: null }; },
    'admin-obras': () => { base('u0'); V.view = 'obras'; },
    'admin-partes': () => { base('u0'); V.view = 'partes'; },
    'admin-horas': () => { base('u0'); V.view = 'horas'; },
    'admin-citas': () => { base('u0'); V.view = 'agenda'; },
    'admin-presupuestos': () => { base('u0'); V.view = 'presupuestos'; },
    'admin-ajustes': () => { base('u0'); V.view = 'ajustes'; },
    'admin-planificacion': () => { base('u0'); const hoy = new Date(); const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7)); const f = (n) => { const d = new Date(lunes); d.setDate(lunes.getDate() + n); return d.toISOString().slice(0, 10); };
      V.plan = { lunes: f(0), dia: f(2), finde: false, cargado: true, cargando: false, error: null, filas: [
        { id: 'pl1', fecha: f(0), empleado_id: 'e3', obra_id: 'o1', empleado: 'Pau', codigo: 'OB-137', cliente: 'Familia Roca', obra: 'Casa Can Roca', direccion: 'Camí de Son Vich 12', poblacion: 'Esporles', categorias: ['AE', 'FV'], obra_estado: 'en_curso', hora_prevista: '08:00:00', nota: null },
        { id: 'pl2', fecha: f(0), empleado_id: 'e4', obra_id: 'o1', empleado: 'Marta', codigo: 'OB-137', cliente: 'Familia Roca', obra: 'Casa Can Roca', direccion: 'Camí de Son Vich 12', poblacion: 'Esporles', categorias: ['AE', 'FV'], obra_estado: 'en_curso', hora_prevista: '08:00:00', nota: null },
        { id: 'pl3', fecha: f(1), empleado_id: 'e3', obra_id: 'o1', empleado: 'Pau', codigo: 'OB-137', cliente: 'Familia Roca', obra: 'Casa Can Roca', direccion: 'Camí de Son Vich 12', poblacion: 'Esporles', categorias: ['AE', 'FV'], obra_estado: 'en_curso', hora_prevista: null, nota: 'Llevar escalera grande' },
        { id: 'pl4', fecha: f(1), empleado_id: 'e1', obra_id: 'o2', empleado: 'Toni', codigo: 'OB-138', cliente: 'Talleres Pons', obra: 'Nave', direccion: 'Gremi Fusters 8', poblacion: 'Palma', categorias: ['FV'], obra_estado: 'en_curso', hora_prevista: '07:30:00', nota: null },
        { id: 'pl5', fecha: f(2), empleado_id: 'e4', obra_id: 'o3', empleado: 'Marta', codigo: 'OB-140', cliente: 'Ana Ferrer', obra: 'Piso Blanquerna', direccion: 'Blanquerna 41', poblacion: 'Palma', categorias: ['AC'], obra_estado: 'planificada', hora_prevista: '09:00:00', nota: null },
      ] }; V.view = 'planificacion'; },
    // --- presupuestos (Ramón) -------------------------------------------------------
    'pres-agenda': () => { base('u5'); conVoz(); V.view = 'agenda'; },
    // V38.7: el mes va siempre a la vista; esta escena enseña la parte de Tareas de la Agenda.
    'pres-agenda-tareas': () => { ESCENAS['pres-tareas'](); V.view = 'agenda'; window.__scrollTxt = 'Anotado ·'; },
    'pres-cita': () => { base('u5'); V.view = 'citaVer'; V.citaVerId = 'x1'; },
    'pres-clientes': () => { base('u5'); V.view = 'clientes'; },
    'pres-tablero': () => { base('u5'); V.view = 'clientes'; },   // el mismo tablero, a lo ancho (ordenador)
    'pres-correo-clientes': () => { base('u5'); m.A.ag('ag_ccAbrir', {}); V.correoCli.navidad = true; },   // el correo a clientes por fases (V39.4), con el logo de Navidad (V39.6)
    'pres-tablero-2': () => { base('u5'); V.view = 'clientes'; window.__scrollX = 1560; },   // y sus columnas de la derecha
    'pres-clientes-lista': () => { base('u5'); V.agenda.vista = 'lista'; V.agenda.filtroCli = 'esperando'; V.view = 'clientes'; },
    'pres-cliente': () => { base('u5'); V.view = 'clienteVer'; V.clienteVerId = 'c5'; },
    'pres-cliente-seguimiento': () => { ESCENAS['pres-cliente'](); window.__scrollTxt = 'Llamada'; },
    'pres-cliente-obra': () => { base('u5'); V.view = 'clienteVer'; V.clienteVerId = 'c6'; },
    // La misma familia, dada de alta otra vez desde el CRM: la hoja de juntar las dos fichas.
    'pres-cliente-juntar': () => { base('u5'); V.agenda.clientes.push({ id: 'c6b', nombre: 'Familia Roca', tipo: 'particular', telefono: '+34 600 123 456', poblacion: 'Esporles', origen: 'crm', created_at: iso(3, 9), visitas: [], citas: [], presupuestos: [], facturas: [] });
      V.view = 'clienteVer'; V.clienteVerId = 'c6'; A.ag('ag_juntarAbrir', { id: 'c6', otro: 'c6b' }); },
    'pres-visitas': () => { base('u5'); V.view = 'visitas'; },
    'pres-presupuestos': () => { base('u5'); V.view = 'presupuestos'; },
    'pres-presu-ver': () => { base('u5'); V.view = 'presupuestoVer'; V.presuVer = { id: 'q2', cargando: false, datos: PRESU_VER, error: null }; V.presuEdit = null; },
    'pres-presu-enviar-btn': () => { base('u5'); V.view = 'presupuestoVer'; V.presuVer = { id: 'q2', cargando: false, datos: PRESU_REVISADO, error: null, facturas: [] }; window.__scrollTxt = 'Revisado · por enviar'; },
    'pres-presu-enviar': () => { ESCENAS['pres-presu-enviar-btn'](); window.__scrollA = 0;
      V.sheet = { tipo: 'presuEnviar', id: 'q2', ids: ['q2'], otros: [], v: { para: 'familia.gil@correo.es', cc: 'ramon@sysefen.app', asunto: '', mensaje: 'Hola Marta: te mando el presupuesto del aire del salón y el dormitorio, como hablamos. Cualquier duda, me llamas.', idioma: 'es' }, confirmar: false, busy: false, paso: '', trad: null,
        extras: [{ id: 'a1', nombre: 'Ficha técnica del equipo.pdf', bytes: 412000, base64: '' }] }; window.__scrollHoja = 'Mensaje para el cliente'; },
    'pres-presu-aceptado': () => { base('u5'); V.view = 'presupuestoVer'; V.presuVer = { id: 'q2', cargando: false, datos: PRESU_ACEPTADO, error: null, facturas: [FACTURAS[0]] }; window.__scrollTxt = '✓ Aceptado y firmado'; },
    // El cliente contesta desde su página (V34.0): pide cambios o rechaza, con su comentario.
    'pres-agenda-comentarios': () => { base('u5'); V.view = 'agenda';
      const pc = (cid, x) => { const c = V.agenda.clientes.find((k) => k.id === cid); if (c && c.presupuestos && c.presupuestos[0]) Object.assign(c.presupuestos[0], x); };
      pc('c5', { tl_numero: '2026/641', comentario_cliente: 'Me encaja, pero prefiero el depósito de 250 litros en vez del de 200. ¿El precio incluye retirar la caldera vieja?', comentario_cliente_tipo: 'modificacion', comentario_cliente_at: iso(0, 9) });
      pc('c11', { tl_numero: '2026/629', comentario_cliente: 'Al final lo hemos hecho con otra empresa. Gracias de todos modos.', comentario_cliente_tipo: 'rechazo', comentario_cliente_at: iso(1, 18) }); },
    'pres-presu-cambios': () => { base('u5'); V.view = 'presupuestoVer'; V.presuEdit = null;
      V.presuVer = { id: 'q2', cargando: false, error: null, facturas: [], datos: Object.assign({}, PRESU_REVISADO, { estado: 'enviado', enviado_cliente_at: iso(3, 10), enviado_cliente_por: 'e5', enviado_correo_at: iso(3, 10), enviado_correo_a: 'familia.gil@correo.es',
        comentario_cliente: 'Nos gusta, pero queremos añadir un split más en el despacho y quitar el del dormitorio pequeño.', comentario_cliente_tipo: 'modificacion', comentario_cliente_at: iso(0, 9) }) };
      window.__scrollTxt = 'El cliente pide cambios'; },
    // Los precios del catálogo, al día en uno guardado (V36.7): lo que enseña antes de aplicar. Productos y precios inventados.
    'pres-presu-precios-al-dia': () => { base('u5'); V.view = 'presupuestoVer';
      const li = (id, n, desc, cant, precio, coste, oi, ref) => ({ id, orden: n, seccion: 'Equipos', producto_ref: ref === undefined ? 'CAT-' + id : ref, descripcion: desc, cantidad: cant, unidad: 'ud', precio_tarifa: precio, precio_venta: precio * cant, precio_coste: coste, dto_linea_pct: 0, iva: 21, origen: 'manual', origen_inputs: oi, confirmada: true });
      V.presuVer = { id: 'q7', cargando: false, error: null, facturas: [], datos: { id: 'q7', categoria: 'aerotermia', titulo: 'Familia Gil · Emisores de la planta baja', created_at: iso(6, 11), dto_global_pct: 0, total_venta: 4885, total_coste: 3555.2, motor_version: 'libre', visita_id: null, estado: 'generado', incidencias: [], cliente: { id: 'c1', nombre: 'Familia Gil' },
        lineas: [li('a', 1, 'Emisor mural 900 mm', 2, 1500, 1200, { catalogo: 1500, recargo: 1.25, precio_escrito: null }), li('b', 2, 'Emisor mural 700 mm', 1, 1300, 1040, { catalogo: 1300, recargo: 1.25, precio_escrito: null }),
          li('c', 3, 'Cabezal termostático 24 V', 3, 45, 38.4, { catalogo: 48, recargo: 1.25, precio_escrito: 45 }), li('d', 4, 'Montaje y puesta en marcha', 1, 450, null, null, null)] } };
      A.presuEditar();
      V.presuAlDia = { id: 'q7', cargando: false, error: null, forzar: [], aplicando: false, datos: { ok: true, presupuesto_id: 'q7', aplicado: false, ajenas: 1, cambian: 2, dto_global_pct: 0,
        lineas: [{ id: 'a', descripcion: 'Emisor mural 900 mm', producto_ref: 'CAT-a', cantidad: 2, unidad: 'ud', estado: 'cambia', cambia: true, antes: 1500, despues: 2000, solo_coste: false, coste_antes: 1200, coste: 1200 },
          { id: 'b', descripcion: 'Emisor mural 700 mm', producto_ref: 'CAT-b', cantidad: 1, unidad: 'ud', estado: 'cambia', cambia: true, antes: 1300, despues: 1733.33, solo_coste: false, coste_antes: 1040, coste: 1040 },
          { id: 'c', descripcion: 'Cabezal termostático 24 V', producto_ref: 'CAT-c', cantidad: 3, unidad: 'ud', estado: 'a_mano', cambia: false, antes: 45, despues: 64, solo_coste: false, coste_antes: 38.4, coste: 38.4 }],
        totales: { antes: 4885, despues: 6318.33 }, coste: { antes: 3555.2, despues: 3555.2 } } };
      window.__scrollTxt = '¿Han cambiado los precios del catálogo?'; },
    'pres-presu-mover': () => { ESCENAS['pres-presu-cambios'](); A.presuEditar(); window.__scrollTxt = 'Mover el bloque'; },
    'pres-presu-guardar-nuevo': () => { ESCENAS['pres-presu-cambios'](); A.presuEditar(); window.__scrollTxt = 'Descuento al pie'; },
    // Salir de «Modificar» con cambios sin guardar (V37.4): la pregunta antes de irse a otra sección.
    'pres-presu-salir-sin-guardar': () => { ESCENAS['pres-presu-cambios'](); A.presuEditar(); V.presuEdit.dto = 5; V.sheet = { tipo: 'presuEditSalir', pendiente: { a: 'ir', v: 'clientes', id: '' }, busy: false }; },
    // Tareas de la oficina (V37.6): la lista, el calendario y la hoja de una tarea. Todo inventado.
    'pres-tareas': () => {
      base('u5'); S.users.push({ id: 'u7', nombre: 'Fabrizio', rol: 'presupuestos', activo: true, empId: 'e7' });
      const en = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      const T = (id, titulo, tipo, fecha, mas) => Object.assign({ id, titulo, tipo, fecha, para: null, notas: null, cliente_id: null, presupuesto_id: null, obra_id: null, hecha_at: null, created_at: iso(1, 9) }, mas || {});
      V.tareas = Object.assign(V.tareas, { cargado: true, cargando: false, error: null, quien: 'todas', tipo: '', vista: 'lista', mes: null, dia: null, verHechas: false, rapida: '', filas: [
        T('t1', 'Pedir cable de 6 mm y canaleta', 'material', en(-1), { obra_id: 'o1' }),
        T('t2', 'Mandar el presupuesto corregido', 'presupuesto', en(0), { para: 'e5', cliente_id: 'c5', presupuesto_id: 'q1' }),
        T('t3', 'Llamar por la subvención', 'pendiente', en(0), { para: 'e7', cliente_id: 'c2' }),
        T('t4', 'Visita de repaso antes de pedir material', 'visita', en(2), { para: 'e5', cliente_id: 'c7' }),
        T('t5', 'Revisar las tarifas del año que viene', 'pendiente', en(12), { notas: 'De la reunión del lunes: mirar las dos marcas de aerotermia.' }),
        T('t6', 'Hablar del almacén nuevo', 'pendiente', null, { created_at: iso(0, 9) }),
        T('t7', 'Enviar fotos de la cubierta', 'obra', en(-3), { hecha_at: iso(2, 10), hecha_por: 'e5', obra_id: 'o2' }),
      ] });
      V.view = 'tareas';
    },
    'pres-tareas-calendario': () => { ESCENAS['pres-tareas'](); V.tareas.vista = 'calendario'; },
    'pres-tarea-hoja': () => { ESCENAS['pres-tareas'](); A.tareaAbrir('t2'); },
    'pres-cliente-tareas': () => { ESCENAS['pres-tareas'](); V.view = 'clienteVer'; V.clienteVerId = 'c5'; window.__scrollTxt = 'Tareas ·'; },
    // (conVoz: el micrófono del asistente solo sale donde el navegador reconoce la voz; aquí se da por bueno para enseñarlo.)
    // El asistente: una conversación de ejemplo (lo que diría con estos datos inventados) y la tarjeta de confirmar.
    'pres-asistente': () => {
      base('u5'); conVoz();
      V.asis = { conv: 'x', enviando: false, borrador: '', error: '', desde: 'agenda', pendiente: null, hilo: [
        { de: 'yo', texto: '¿Qué teléfono y qué dirección tiene Marina Coll?' },
        { de: 'as', texto: '[[cliente:11111111-1111-4111-8111-111111111111|Marina Coll]]\n- Teléfono: 600 111 222\n- Dirección: Carrer de la Mar 14, Sóller' },
        { de: 'yo', texto: '¿Y qué tiene pendiente?' },
        { de: 'as', texto: 'Tiene un presupuesto enviado y sin contestar: [[presupuesto:55555555-5555-4555-8555-555555555555|Nº 2026/641 · Aerotermia y depósito]], de 9.840,50 € sin IVA, válido hasta el 10 de enero.\n\nY una tarea tuya para hoy: [[tarea:66666666-6666-4666-8666-666666666666|Mandar el presupuesto corregido]].' },
      ] };
      V.view = 'asistente';
    },
    // Abierto desde la ficha de un cliente: sabe de quién se le habla y propone cosas de un cliente.
    'pres-asistente-ficha': () => {
      base('u5'); conVoz();
      V.asis = { conv: null, hilo: [], pendiente: null, enviando: false, borrador: '', error: '', desde: 'clienteVer', sobre: { tipo: 'cliente', id: '11111111-1111-4111-8111-111111111111', nombre: 'Marina Coll' } };
      V.view = 'asistente';
    },
    'pres-asistente-confirmar': () => {
      ESCENAS['pres-asistente']();
      V.asis.hilo = V.asis.hilo.slice(0, 2).concat([{ de: 'yo', texto: 'Ponle una visita el martes a las 10 con Ramón, para ver la cubierta' }]);
      V.asis.pendiente = [{ titulo: 'Poner una cita', lineas: ['Cliente: Marina Coll', 'martes 22 de diciembre de 2026, a las 10:00 (60 min)', 'Va: Ramón', 'Dónde: Carrer de la Mar 14, Sóller', 'Nota: Ver la cubierta'], aviso: 'Al confirmar, el cliente recibe el correo de la cita.' }];
    },
    'pres-facturas': () => { base('u5'); V.view = 'facturas'; },
    // Informes: dos años de facturas inventadas (siempre las mismas), para que la gráfica tenga qué enseñar.
    'pres-informes': () => { base('u5'); const anio = Number(hoy.slice(0, 4)), mesHoy = Number(hoy.slice(5, 7)); let sem = 7; const azar = () => (sem = (sem * 1103515245 + 12345) % 2147483648) / 2147483648;
      const nombres = ['Talleres Pons', 'Familia Roca', 'Catalina Mir', 'Joan Riera', 'Marina Coll', 'Hotel Es Port', 'Familia Gil', 'Pep Vidal', 'Finca Son Bru']; const lista = [];
      [anio - 1, anio].forEach((y) => { for (let mm = 1; mm <= (y === anio ? mesHoy : 12); mm++) { const n = 3 + Math.floor(azar() * 5);
        for (let k = 0; k < n; k++) { const b = Math.round((600 + azar() * (y === anio ? 11000 : 8000)) * 100) / 100; const pagada = y < anio || mm < mesHoy - 1 || azar() > 0.5; const f = y + '-' + String(mm).padStart(2, '0') + '-' + String(2 + k * 3).padStart(2, '0');
          lista.push({ id: 'i' + y + mm + k, tipo: 'factura', numero: y + ' / ' + (lista.length + 1), estado: pagada ? 'pagada' : 'pendiente', pagada, fecha: f, vence: f, cliente_nombre: nombres[Math.floor(azar() * nombres.length)], entidad: 'Sysefen Group 2024 SL', entidad_tl_id: 'e1', base: b, iva: Math.round(b * 21) / 100, total: Math.round(b * 121) / 100, pendiente: pagada ? 0 : Math.round(b * 121) / 100 }); } } });
      V.fac.lista = lista; V.inf = { tab: 'ingresos', anio, entidad: '', embudo: '', medida: 'base', medidaV: 'importe', medidaC: 'clientes', mes: Math.max(0, mesHoy - 2) };
      // Y las oportunidades de Teamleader, también inventadas: ganadas, perdidas y abiertas.
      const embudos = ['FOTOVOLTAICA', 'AEROTERMIA', 'OTROS'], fases = [['Nuevo', 0], ['Contactado', 1], ['CLIENTE VISITADO', 2], ['PRESUPUESTO ENVIADO', 4]], motivos = ['PRECIO', 'PRECIO', 'COMPETENCIA', null]; const ventas = [];
      [anio - 1, anio].forEach((y) => { for (let mm = 1; mm <= (y === anio ? mesHoy : 12); mm++) { const n = 2 + Math.floor(azar() * (y === anio ? 7 : 5));
        for (let k = 0; k < n; k++) { const ganada = azar() > 0.3; ventas.push({ tl_id: 'o' + y + mm + k, titulo: ['Fotovoltaica', 'Aerotermia', 'Aire acondicionado', 'Cargador'][Math.floor(azar() * 4)], estado: ganada ? 'won' : 'lost', importe: Math.round(1500 + azar() * 16000), embudo: embudos[Math.floor(azar() * 3)], fase: 'ACEPTADO', fase_orden: 5,
          entidad_id: 'e1', entidad: 'Sysefen Group 2024 SL', responsable: 'Sysefen', cliente_nombre: nombres[Math.floor(azar() * nombres.length)], motivo_perdida: ganada ? null : motivos[Math.floor(azar() * 4)], cerrado_at: y + '-' + String(mm).padStart(2, '0') + '-' + String(3 + k * 3).padStart(2, '0') + 'T10:00:00Z', sincronizado_at: new Date().toISOString() }); } } });
      for (let k = 0; k < 34; k++) { const f = fases[Math.floor(azar() * fases.length)]; ventas.push({ tl_id: 'ab' + k, titulo: 'Pendiente', estado: f[1] ? 'open' : 'new', importe: Math.round(azar() * 14000), embudo: embudos[Math.floor(azar() * 3)], fase: f[0], fase_orden: f[1], entidad_id: 'e1', entidad: 'Sysefen Group 2024 SL', responsable: 'Sysefen', cliente_nombre: nombres[Math.floor(azar() * nombres.length)], cerrado_at: null, sincronizado_at: new Date().toISOString() }); }
      V.est = { ventas, presus: PRESUS.map((p) => Object.assign({ total_coste: Math.round((p.total_venta || 0) * 0.62) }, p)), cargando: {}, error: {}, sync: false };
      V.view = 'informes'; },
    'pres-estadisticas': () => { ESCENAS['pres-informes'](); V.inf.tab = 'ventas'; },
    'pres-estadisticas-2': () => { ESCENAS['pres-estadisticas'](); window.__scrollTxt = 'Por embudo'; },
    'pres-estadisticas-presupuestos': () => { ESCENAS['pres-informes'](); V.inf.tab = 'presupuestos'; V.inf.mes = null; },
    'pres-estadisticas-clientes': () => { ESCENAS['pres-informes'](); V.inf.tab = 'clientes'; V.inf.mes = null; },
    'pres-informes-2': () => { ESCENAS['pres-informes'](); window.__scrollTxt = 'Octubre'; },
    'pres-informes-ancho': () => { ESCENAS['pres-informes'](); },   // la misma, a lo ancho (ordenador)
    'pres-factura': () => { base('u5'); V.view = 'facturas'; const f = V.fac.lista.find((x) => x.id === 'fa5'); V.sheet = { tipo: 'facVer', id: f.id, f, busy: false, confirmar: '', v: { fecha: hoy, importe: '', concepto: '' }, abonadas: {} }; },
    'pres-facturar': () => { base('u5'); V.view = 'presupuestoVer'; V.presuVer = { id: 'q2', cargando: false, datos: PRESU_ACEPTADO, error: null, facturas: [] };
      V.sheet = { tipo: 'facNueva', presupuestoId: 'q2', cargando: false, op: FAC_OPCIONES, err: null, busy: false,
        v: { entidad: 'en1', modo: 'porcentaje', pct: '50', importe: '', concepto: '', iva: 'i21', fecha: hoy, pago: 'cash:0', nota: '', partidas: {}, descontar: {}, lineas: [{ descripcion: '', cantidad: '1', precio: '' }] } }; },
    'pres-gestoria': () => { base('u5'); V.view = 'facturas'; V.sheet = { tipo: 'facGestoria', anio: hoy.slice(0, 4), k: 'T' + Math.ceil(Number(hoy.slice(5, 7)) / 3), entidad: EMPRESA, empresas: [EMPRESA], busy: false, txt: '' }; },
    'pres-precios': () => { base('u5'); V.precios = { tab: 'fv', filtro: '', fv: PRECIOS_FV, fvVersion: 'v2.1', fvErr: null, fvEd: {}, buscar: '', prods: null, prodErr: null, buscando: false, conceptos: null, conErr: null, conEd: {}, coef: [], historial: null, hisErr: null, busy: false }; V.view = 'precios'; },
    'pres-margenes': () => { base('u5'); V.view = 'precios'; V.precios = { tab: 'margenes', filtro: '', fv: null, fvVersion: '', fvErr: null, fvEd: {}, buscar: '', prods: null, prodErr: null, buscando: false, conceptos: null, conErr: null, conEd: {},
      coef: [{ categoria: 'solar', clave: 'recargo_sobre_coste', valor: 1.3 }, { categoria: 'solar', clave: 'costes_complementarios_pct', valor: 10 }], historial: null, hisErr: null, busy: false };
      V.precios.mg = { filas: m.mgPreparar(CATALOGO_MG), err: null, prov: 'distribuidor', marca: '', tipo: '', q: '', por: 'prov', nuevo: '', busy: false }; },
    'pres-margenes-cambio': () => { ESCENAS['pres-margenes'](); V.precios.mg.marca = 'solen'; V.precios.mg.tipo = 'inversor'; V.precios.mg.nuevo = '35';
      V.sheet = { tipo: 'prMargen', etiqueta: 'Distribuidor Solar · Solen · Inversores', pct: 35, ids: [], busy: false,
        r: { margen: 35, recargo: 1.538462, n_cambiar: 6, n_iguales: 0, n_saltados: 0, motivos: {}, margen_antes: { min: 16.6667, max: 22 }, pvp: { n: 0, min: null, max: null },
          ejemplos: [{ nombre: 'Solen Trio 10.0 Plus', venta_antes: 2948.72, venta: 3538.46 }, { nombre: 'Solen Trio 8.0 Plus', venta_antes: 2692.31, venta: 3230.77 }, { nombre: 'Solen Uno 6.0', venta_antes: 1680, venta: 2153.85 }] } }; },
    'colab-clientes': () => { base('u6'); V.agenda.clientes = V.agenda.clientes.filter((c) => ['c5', 'c9'].includes(c.id)); V.agenda.vista = 'lista'; V.agenda.filtroCli = 'todos'; V.view = 'clientes'; },
    'admin-ajustes-copias': () => { base('u0'); V.view = 'ajustes'; window.__scrollA = 99999; },
    'jefe-apuntar-horas': () => { base('u1'); V.view = 'obra'; V.obraId = 'o1'; V.obraRango = 'total'; A.horasObraAbrir('o1'); if (V.sheet) { V.sheet.horas = '2'; V.sheet.nota = 'Recoger material en el almacén'; } },
    'pres-presu-nuevo': () => { base('u5'); A.presuNuevo(); V.suelto.cat = 'aire_acondicionado'; V.suelto.cliente = 'Familia Gil'; V.suelto.equipos = 3; V.suelto.estancias = [{ m2: '', metros: '6', potencia: '25', exterior: '1' }, { m2: '', metros: '9', potencia: '25', exterior: '1' }, { m2: '30', metros: '4', potencia: '', exterior: '2' }]; },
    'pres-presu-nuevo-aire': () => { ESCENAS['pres-presu-nuevo'](); window.__scrollTxt = 'Equipos, por unidad exterior'; },
    'pres-presu-solo-bateria': () => { base('u5'); A.presuNuevo(); V.suelto.cat = 'solar'; V.suelto.cliente = 'Familia Gil'; V.suelto.solo_bateria = true; V.suelto.inversor = 'huawei'; V.suelto.bateria = '10'; V.suelto.backup = true; window.__scrollTxt = 'Alcance'; },
    // Cambiar los datos de un presupuesto guardado y recalcular (V34.3): la pantalla abierta con lo que tenía.
    'pres-presu-cambiar-datos': () => { base('u5'); V.presuVer = { datos: { id: 'p-amp', categoria: 'solar', titulo: 'Familia Gil · Ampliación 4 paneles (2,04 kWp)', tl_numero: '912', tl_quotation_id: 'q1', visita_id: null, dto_global_pct: 0, motor_version: '1.5', cliente: { id: 'c1', nombre: 'Familia Gil' }, lineas: [],
      datos_motor: { v: 1, origen: 'suelto', app: { suelto: Object.assign({}, { cat: 'solar', cliente: 'Familia Gil', solo_paneles: true, paneles: '4', cubierta: 'teja_arabe' }), extra: [], quitadas: [], ajustes: {}, dto: 0, fusion: [] } } } }; A.presuCambiarDatos(); },
    'pres-presu-aislada': () => { base('u5'); A.presuNuevo(); V.suelto.cat = 'solar'; V.suelto.cliente = 'Familia Gil'; V.suelto.aislada = true; V.suelto.paneles = '24'; V.suelto.cubierta = 'suelo'; V.suelto.fases = 'trifasico';
      V.suelto.ais_inversor = 'QUA481030010'; V.suelto.ais_bateria_kwh = '46'; V.suelto.ais_grupo = 'ALF-1002-07'; window.__scrollTxt = 'Equipos'; },
    'pres-presu-solo-paneles': () => { base('u5'); A.presuNuevo(); V.suelto.cat = 'solar'; V.suelto.cliente = 'Familia Gil'; V.suelto.solo_paneles = true; V.suelto.paneles = '4'; V.suelto.cubierta = 'teja_arabe'; window.__scrollTxt = 'Alcance'; },
    // --- flujos paso a paso ------------------------------------------------------
    'jefe-parte-avance': () => { base('u1'); A.nuevoParte('o1'); V.draft.desc = 'Montaje de los últimos paneles y tirada del cableado de continua.'; V.draft.avance = { f11: 100, f12: 75 }; },
    'admin-fases-plantillas': () => { base('u0'); V.view = 'fasesPlantillas'; V.plantillas = [{ id: 't1', categoria: null, orden: 10, nombre: 'Pedido de material', activa: true }, { id: 't2', categoria: null, orden: 20, nombre: 'Recepción de material', activa: true }, { id: 't3', categoria: null, orden: 30, nombre: 'Replanteo', activa: true }, { id: 't4', categoria: 'FV', orden: 110, nombre: 'Fijaciones y estructura', descripcion: 'Anclajes, pies y perfilería en cubierta', activa: true }, { id: 't5', categoria: 'FV', orden: 120, nombre: 'Montaje de paneles', activa: true }, { id: 't6', categoria: 'FV', orden: 140, nombre: 'Inversor y baterías', activa: true }, { id: 't7', categoria: 'AE', orden: 210, nombre: 'Ubicación unidad exterior', activa: true }, { id: 't8', categoria: 'AC', orden: 310, nombre: 'Unidades interiores', activa: false }, { id: 't9', categoria: null, orden: 900, nombre: 'Cobro final', al_final: true, activa: true }]; },
    'jefe-obra-nueva': () => { base('u1'); A.nuevaObra(); V.draft.cliente = 'Familia Roca'; V.draft.dir = 'Camí de Son Vich 12, Esporles'; },
    'jefe-parte-p1': () => { base('u1'); A.nuevoParte('o1'); V.draft.desc = 'Montaje de la unidad exterior de aerotermia y conexión hidráulica al acumulador.'; V.draft.mats = [{ id: 'mm1', nombre: 'Tubo multicapa 20 mm', cant: '12 m', importe: '', compra: true }]; },
    'jefe-parte-p2': () => { base('u1'); A.nuevoParte('o1'); V.draft.desc = 'Montaje de la unidad exterior.'; V.draft.horas = { u1: 7, u3: 7.5 }; V.draft.firmante = 'Miquel Roca'; V.view = 'p2'; },
    'jefe-parte-p3': () => { base('u1'); A.nuevoParte('o1'); V.draft.desc = 'Montaje de la unidad exterior.'; V.draft.horas = { u1: 7, u3: 7.5 }; V.draft.firmante = 'Miquel Roca'; V.draft.firma = 'data:image/png;base64,iVBORw0KGgo='; V.view = 'p3'; },
    'jefe-imputar-grupo': () => { base('u1'); A.abrirImputGrupo(); },
    'admin-empleado-nuevo': () => { base('u0'); A.empNuevo(); V.empDraft.nombre = 'Joan'; V.empDraft.nombreCompleto = 'Joan Amengual Riera'; },
    'pres-cliente-nuevo': () => { base('u5'); m.agNuevoCliente(); V.clienteDraft.nombre = 'Marga Salom'; V.clienteDraft.telefono = '600 123 456'; V.clienteDraft.poblacion = 'Manacor'; },
    'pres-cita-nueva': () => { base('u5'); m.agNuevaCita('c4', false); V.citaDraft.dia = new Date().toISOString().slice(0, 10); V.citaDraft.empleadoId = 'e5'; },
    'pres-obras': () => { base('u5'); V.view = 'obras'; },
    'admin-obra': () => { base('u0'); V.obraId = 'o1'; V.view = 'obra'; V.eco.o1 = { eco: { venta_presupuestada: 18400, coste_previsto: 12900, coste_real: 11250, coste_mano_obra_real: 6800, coste_material_real: 4450, margen_previsto: 5500, margen_real: 7150, horas_reales: 116, horas_previstas: 128, pct_horas: 90.6, dias_sin_coste: 0 }, categorias: [{ categoria: 'aerotermia', venta_presupuestada: 11000, coste_mano_obra_real: 4200, coste_material_real: 3000, horas_reales: 72, horas_previstas: 80 }, { categoria: 'solar', venta_presupuestada: 7400, coste_mano_obra_real: 2600, coste_material_real: 1450, horas_reales: 44, horas_previstas: 48 }], presupuestos: [{ id: 'p1', categoria: 'aerotermia', total_venta: 11000, visita: { codigo: 'V-2026-0012' } }, { id: 'p2', categoria: 'solar', total_venta: 7400, visita: { codigo: 'V-2026-0012' } }] }; },
    'jefe-obra-proyecto': () => { ESCENAS['jefe-obra'](); window.__scrollTxt = 'Proyecto'; },
    'admin-obra-economia': () => { ESCENAS['admin-obra'](); window.__scrollTxt = 'Economía'; },
    'admin-costes': () => { base('u0'); V.view = 'costesPersonal'; V.costesEmp = [{ empleado_id: 'e1', coste_hora: 24.5, desde: '2026-01-01', hasta: null }, { empleado_id: 'e1', coste_hora: 22, desde: '2025-01-01', hasta: '2025-12-31' }, { empleado_id: 'e3', coste_hora: 19, desde: '2026-03-01', hasta: null }, { empleado_id: 'e2', coste_hora: 26, desde: '2026-01-01', hasta: null }]; },
    'pres-visita-nueva-1': () => { base('u5'); A.nuevaVisita(); },
    'pres-visita-nueva-3': () => { base('u5'); A.nuevaVisita(); V.visitaDraft._cliente = { id: 'c4', nombre: 'Pep Vidal', telefono: '600 777 888', nuevo: false }; V.visitaDraft.direccion = 'Major 3'; V.visitaDraft.poblacion = 'Inca'; V.visitaDraft.categorias = ['aire_acondicionado']; V.visitaPaso = 3; },
    'pres-visita-nueva-4': () => { base('u5'); A.nuevaVisita(); V.visitaDraft._cliente = { id: 'c4', nombre: 'Pep Vidal', telefono: '600 777 888', nuevo: false }; V.visitaDraft.direccion = 'Major 3'; V.visitaDraft.poblacion = 'Inca'; V.visitaDraft.categorias = ['aire_acondicionado']; V.visitaPaso = 4; V.visitaCat = 'aire_acondicionado'; V.visitaFichas = { aire_acondicionado: { tipo_sistema: 'multisplit', uso: 'frio_calor', estancias: [{ nombre: 'Salón', m2: 30, metros: 4 }, { nombre: 'Dormitorio', m2: 12, metros: 6 }] } }; },
    'pres-visita-ver': () => { base('u5'); V.view = 'visita'; V.visitaVer = { visita: Object.assign({}, VISITAS[1], { observaciones: 'Cuadro eléctrico en el garaje. Cubierta de teja en buen estado.' }), fichas: [{ id: 'fi1', categoria: 'aerotermia', datos: { sistema_actual: 'caldera_gasoleo', potencia_kw: 8 } }], adjuntos: [] }; },
    // Legalizaciones (encendidas otra vez en la V38.1; apagadas de la V32.0 a la V38.0, legalizacion/LEEME.md).
    'pres-legalizaciones': () => { base('u5'); V.view = 'legalizaciones'; V.legLista = { cargado: true, cargando: false, error: null, filas: LEGS }; S.leg = EMPRESA_LEG; },
    'pres-cliente-sincita': () => { base('u5'); V.view = 'clienteVer'; V.clienteVerId = 'c8'; },
    'jefe-legalizaciones': () => { base('u1'); V.view = 'legalizaciones'; V.legLista = { cargado: true, cargando: false, error: null, filas: LEGS }; S.leg = EMPRESA_LEG; },
    'jefe-legalizacion': () => { base('u1'); S.leg = EMPRESA_LEG; V.legLista = { cargado: true, cargando: false, error: null, filas: LEGS }; V.legVer = Object.assign({}, LEGS[0], { datos: Object.assign({}, LEGS[0].datos) }); V.legPaso = 'produccion'; V.legErr = null; V.legOk = null; V.view = 'legalizacion'; },
    'jefe-legalizacion-verif': () => { base('u1'); S.leg = EMPRESA_LEG; V.legVer = Object.assign({}, LEGS[0], { datos: Object.assign({}, LEGS[0].datos, { verif_hecha: true, verif_retorno: 'si', verif_ucon: 231, verif_udes: 236, verif_dv: 1.2, verif_cosp: 0.99, verif_thd_l1: 2.1, verif_h3_l1: 1.4 }) }); V.legPaso = 'verificacion'; V.view = 'legalizacion'; },
    'jefe-legalizacion-documentos': () => { ESCENAS['jefe-legalizacion'](); V.legPaso = null; window.__scrollTxt = 'Los documentos'; },
    'admin-ajustes-legalizacion': () => { base('u0'); S.leg = EMPRESA_LEG; V.view = 'ajustes'; window.__scrollTxt = 'Legalizaciones fotovoltaicas'; },
    'pres-perfil': () => { base('u5'); V.view = 'ajustes'; },
    // El estudio solar (V35.9): la lista, un tejado dibujado con sus paneles y, calculado, con sus strings. Equipos inventados;
    // el reparto de strings lo dio el motor de verdad (estudio-solar) con ese panel y ese inversor de ejemplo.
    'pres-estudios': () => { base('u5'); V.es = null; const E = m.es.estado(); V.view = 'estudios';
      E.lista = [{ id: 's1', nombre: 'Nave Vidal · cubierta sur', direccion: 'Polígono de ejemplo, Palma', cliente: { nombre: 'Pep Vidal' }, n_paneles: 16, kwp: 8.16, kwh_anual: 12811, updated_at: iso(1, 10) },
        { id: 's2', nombre: 'Casa Roca', direccion: 'Esporles', cliente: { nombre: 'Familia Roca' }, n_paneles: 0, kwp: 0, kwh_anual: null, updated_at: iso(4, 17) }]; },
    'pres-estudio': () => { estudioEscena(false); },
    // La pestaña «Paneles» de la ficha del faldón, con un panel movido a mano y dos huecos.
    'pres-estudio-paneles': () => {
      estudioEscena(false);
      const E = m.es.estado(), G = m.es.modulo, f = E.d.faldones[0]; E.tabF = 'paneles';
      m.es.recalcular();
      const c = E.calc.F1, de = (fila, col) => c.paneles.find((p) => p.fila === fila && p.col === col), geo = (p) => G.aGeo(p.centro, c.origen);
      f.quitados = [geo(de(1, 6)), geo(de(1, 7)), geo(de(1, 5))];
      f.sueltos = [G.aGeo([(de(1, 6).centro[0] + de(1, 7).centro[0]) / 2, (de(1, 6).centro[1] + de(1, 7).centro[1]) / 2], c.origen)];
      m.es.recalcular();
    },
    'pres-estudio-strings': () => { estudioEscena(true); window.__scrollLado = 'Strings en'; },
    // La forma de la cubierta (V38.7): se dibuja el contorno entero de un tejado a dos aguas y salen sus dos faldones.
    'pres-estudio-dos-aguas': () => {
      estudioEscena(false);
      const E = m.es.estado(), G = m.es.modulo;
      const g = ES_GIRO * Math.PI / 180, esquina = (x, y) => G.aGeo([x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)], ES_CENTRO);
      E.forma = 'dos_aguas'; E.d.nombre = 'Casa Roca · tejado a dos aguas';
      E.d.faldones = m.es.faldonesDe([esquina(-5.5, -4), esquina(5.5, -4), esquina(5.5, 4), esquina(-5.5, 4)], 'dos_aguas', false, 0);
      E.sel = E.d.faldones[0].id; E.puesto = null;
      m.es.recalcular();
    },
    // Del estudio al presupuesto (V38.7): el presupuesto de fotovoltaica se abre con lo que el estudio ya sabe.
    'pres-presu-estudio': () => { estudioEscena(true); m.es.estado().d.fases = 1; m.es.presupuesto(); },
    // La vista en 3D (V36.2): el mismo estudio, con el tejado levantado y cada string de su color.
    'pres-estudio-3d': () => { estudioEscena(true); m.es.estado().v3d = true; },
    // Consumo, ahorro y amortización (V36.3). Precios, consumo y coste inventados.
    'pres-estudio-ahorro': () => { estudioEscena(true, true); window.__scrollLado = 'Consumo y autoconsumo'; },
    'pres-estudio-consumo': () => { estudioEscena(true, true); window.__scrollLado = 'Consumo y ahorro'; },
    // Los gráficos del estudio (V39.5): el reparto del año, los meses y el ahorro acumulado. Mismos datos inventados.
    'pres-estudio-graficos': () => { estudioEscena(true, true); window.__scrollLado = 'De lo que producen los paneles'; },
    'pres-estudio-graf-ahorro': () => { estudioEscena(true, true); window.__scrollLado = 'Ahorro acumulado año a año'; },
  };

  // Un tejado de ejemplo para el estudio solar: un faldón de 10 × 4,4 m girado como la nave de la foto.
  const ES_CENTRO = [39.607977, 2.668084], ES_GIRO = 20;
  function certificadoEscena() {
    const dia = hoy.slice(0, 8) + '02';
    S.ausencias = [{ id: 'au1', userId: 'u3', fecha: dia, tipo: 'baja', nota: null }];
    S.fichajes = S.fichajes.filter((f) => !(f.userId === 'u3' && String(f.entrada).slice(0, 10) === dia));
    S.justificantes = [{ id: 'j1', userId: 'u3', fecha: dia, ruta: 'e3/' + dia + '/1.pdf', nombre: 'Parte de baja.pdf', esImagen: false, bytes: 284000, propio: true, creado: dia + 'T09:40:00', visto: null }];
  }
  function estudioEscena(calculado, conAhorro) {
    base('u5'); V.es = null;
    const E = m.es.estado(), G = m.es.modulo;
    const panel = { clave: 'panel-510', marca: 'Solar Ejemplo', modelo: 'SE-510', nombre: 'Solar Ejemplo SE-510', wp: 510, largo_m: 1.961, ancho_m: 1.134, fuente: 'ficha del fabricante (ejemplo)' };
    const inv = { clave: 'hibrido-6', nombre: 'Inversor híbrido de ejemplo 6 kW', marca: 'Ejemplo', kw: 6, fases: 1, hibrido: true, seguidores: 2, ref: null, vdc_max: 600, v_mpp_min: 65, v_mpp_max: 530, v_arranque: 80, wp_max: 9000, fuente: 'manual del fabricante (ejemplo)' };
    E.cat = { paneles: [panel], panel_defecto: panel.clave, inversores: [inv], temperaturas: { minima: -10, celula_max: 70 }, perdidas_pct: 14 };
    const g = ES_GIRO * Math.PI / 180, esquina = (x, y) => G.aGeo([x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)], ES_CENTRO);
    const puntos = [esquina(-5, 2.2), esquina(5, 2.2), esquina(5, -2.2), esquina(-5, -2.2)];
    const pol = puntos.map((p) => G.aLocal(p, G.centroDe(puntos))), alero = G.aleroDeAzimut(pol, 0);
    const f = { id: 'F1', nombre: 'Faldón sur', puntos, alero, azimut: G.azimutDeAlero(pol, alero), obstaculos: [], quitados: [], tipo: 'inclinada', inclinacion: 25, orientacion: 'vertical', margen: 0.3, sep_col: 0.02, sep_fila: 0.02, margen_obst: 0.2 };
    E.d = { _clave: 'escena-' + (calculado ? 'c' : 'd'), id: 's1', nombre: 'Nave Vidal · cubierta sur', cliente_id: 'c1', cliente_nombre: 'Pep Vidal', cliente_dir: 'Polígono de ejemplo, Palma', direccion: 'Polígono de ejemplo, Palma', lat: ES_CENTRO[0], lng: ES_CENTRO[1],
      panel: panel.clave, fases: null, inversor: calculado ? inv.clave : null, inicio: 'abajo-izq', faldones: [f], vista: null, resultado: null };
    E.sel = 'F1'; E.busq = E.d.direccion; E.sucio = false; E.puesto = null;
    m.es.recalcular();
    if (calculado) {
      const az = Math.round(f.azimut), kwhKwp = 1570, kwp = 8.16, kwh = Math.round(kwp * kwhKwp);
      const mes = [0.052, 0.062, 0.085, 0.095, 0.108, 0.112, 0.118, 0.11, 0.09, 0.072, 0.052, 0.044];
      E.d.resultado = { firma: m.es.firma(), fecha: iso(0, 10), panel, temperaturas: E.cat.temperaturas, perdidas_pct: 14, avisos: [],
        produccion: { faldones: [{ id: 'F1', nombre: f.nombre, n: 16, kwp, azimut: az, inclinacion: 25, kwh_kwp: kwhKwp, kwh }], kwp, kwh, kwh_kwp: kwhKwp, mensual: mes.map((x) => Math.round(kwh * x)), completa: true },
        candidatos: [{ clave: inv.clave, nombre: inv.nombre, marca: inv.marca, kw: 6, fases: 1, hibrido: true, ref: null, seguidores: 2, ok: true, conectados: 16, sobran: 0, ratio: 1.36, n_strings: 2, avisos: 0, supera: false }],
        inversor: inv,
        reparto: { ok: true, inversor: inv.clave, total: 16, conectados: 16, sobran: 0, kwp, kw_ca: 6, ratio: 1.36, serie_min: 3, serie_max: 13,
          mppt: [{ mppt: 1, faldon: 'F1', strings: 1, paneles: 8, n: 8, voc_frio: 352.1, vmpp_stc: 269.6, vmpp_calor: 234.4, impp: 15.14, isc: 16.22, idc_max: 22, isc_max: 33, entradas: 2, recorta: false },
            { mppt: 2, faldon: 'F1', strings: 1, paneles: 8, n: 8, voc_frio: 352.1, vmpp_stc: 269.6, vmpp_calor: 234.4, impp: 15.14, isc: 16.22, idc_max: 16, isc_max: 22, entradas: 1, recorta: false }],
          strings: [{ etiqueta: '1', mppt: 1, faldon: 'F1', paneles: 8 }, { etiqueta: '2', mppt: 2, faldon: 'F1', paneles: 8 }], avisos: [] } };
      if (conAhorro) {
        // Un cliente de ejemplo: 6.000 kWh al año, sin batería. Los números cuadran entre sí (consumo = autoconsumo + red).
        E.cat.economia = { perfiles: [], precio_kwh_motor: null, anio_meteo: 2023, bateria_rendimiento: 0.9, anios: 25 };
        E.d.eco = { consumo: '6.000', factura: '', mensual: null, perfil: '2.0TD', bateria: '', precio: '0,20', precio_exc: '0,05', excedentes: 'compensacion', coste: '9.000', con_iva: true, presu_id: 'p1', presu_txt: 'Presupuesto 2026/118 · 2 dic', ayudas: '', subida: '', degradacion: '' };
        const R = E.d.resultado, prodM = R.produccion.mensual, parte = [0.102, 0.086, 0.087, 0.071, 0.071, 0.077, 0.094, 0.093, 0.072, 0.072, 0.078, 0.097];
        const mensual = prodM.map((p, i) => { const cons = Math.round(6000 * parte[i]), auto = Math.round(cons * 0.44); return { prod: p, cons, auto, exc: p - auto, red: cons - auto }; });
        const anual = mensual.reduce((t, x) => ({ prod: t.prod + x.prod, cons: t.cons + x.cons, auto: t.auto + x.auto, exc: t.exc + x.exc, red: t.red + x.red }), { prod: 0, cons: 0, auto: 0, exc: 0, red: 0 });
        R.balance = { mensual, anual, autoconsumo_pct: Math.round(anual.auto / anual.prod * 1000) / 10, cobertura_pct: Math.round(anual.auto / anual.cons * 1000) / 10, consumo: 6000, con_meses: false,
          perfil: '2.0TD', perfil_nombre: 'Tarifa 2.0TD', perfil_anio: 2026, anio_meteo: 2023, bateria: 0, bateria_rendimiento: 0.9 };
        const aAuto = anual.auto * 0.2, aExc = mensual.reduce((t, x) => t + Math.min(x.exc * 0.05, x.red * 0.2), 0), ahorro = aAuto + aExc, neto = 9000 * 1.21;
        R.ahorro = { precio: 0.2, precio_exc: 0.05, excedentes: 'compensacion', gasto_antes: anual.cons * 0.2, gasto_despues: anual.cons * 0.2 - ahorro, ahorro_auto: aAuto, ahorro_exc: aExc, ahorro,
          exc_sin_compensar: 0, coste: neto, iva_pct: 21, ayudas: 0, coste_neto: neto, amortizacion: Math.round(neto / ahorro * 10) / 10, anios: 25, subida_pct: 0, degradacion_pct: 0,
          ahorro_total: ahorro * 25, beneficio: ahorro * 25 - neto, flujo: Array.from({ length: 25 }, (_, i) => Math.round(ahorro * (i + 1))),
          // La rentabilidad (V37.5): la simple y la TIR de 25 años con el mismo ahorro cada año (aquí, por tanteo).
          rentabilidad_pct: Math.round(ahorro / neto * 1000) / 10,
          tir_pct: (() => { let lo = -0.99, hi = 10; for (let i = 0; i < 80; i++) { const r = (lo + hi) / 2; let s = 0; for (let y = 1; y <= 25; y++) s += ahorro / Math.pow(1 + r, y); if (s > neto) lo = r; else hi = r; } return Math.round(lo * 1000) / 10; })() };
        R.firma_eco = m.es.firmaEco();
      }
    }
    V.view = 'estudio';
  }

  window.__manual = {
    lista: Object.keys(ESCENAS),
    escena(nombre) {
      const f = ESCENAS[nombre];
      if (!f) throw new Error('No hay escena ' + nombre);
      f();
      const hoja = V.sheet;
      m.render();
      // La app cierra en silencio una hoja que revienta al pintarse: aquí tiene que saberse.
      if (hoja && !V.sheet) { V.sheet = hoja; try { m.hojaHTML(); } catch (e) { throw new Error('La hoja «' + hoja.tipo + '» no se pinta: ' + (e && e.message)); } }
      // Una escena puede pedir salir desplazada (window.__scrollA) para fotografiar lo de abajo.
      const sc = document.querySelector('.scroll,.hoja'); if (sc) sc.scrollTop = window.__scrollA || 0; window.__scrollA = 0;
      // O hasta un texto (window.__scrollTxt): el primer rótulo que empiece así queda arriba.
      if (sc && window.__scrollTxt) {
        const t = String(window.__scrollTxt).toLowerCase();
        const el = [...sc.querySelectorAll('div,span')].find((x) => x.childElementCount === 0 && x.textContent.trim().toLowerCase().startsWith(t));
        if (el) sc.scrollTop = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 16;
      }
      window.__scrollTxt = '';
      // O dentro de la hoja abierta (window.__scrollHoja): para enseñar lo que queda abajo en una hoja larga.
      const hj = document.querySelector('.sheet > div');
      if (hj && window.__scrollHoja) {
        const t = String(window.__scrollHoja).toLowerCase();
        const el = [...hj.querySelectorAll('div,span')].find((x) => x.childElementCount === 0 && x.textContent.trim().toLowerCase().startsWith(t));
        if (el) hj.scrollTop = el.getBoundingClientRect().top - hj.getBoundingClientRect().top + hj.scrollTop - 16;
      }
      window.__scrollHoja = '';
      // O la columna de datos del estudio solar (window.__scrollLado).
      const ld = document.getElementById('es-lado');
      if (ld && window.__scrollLado) {
        const t = String(window.__scrollLado).toLowerCase();
        const el = [...ld.querySelectorAll('div,span')].find((x) => x.childElementCount === 0 && x.textContent.trim().toLowerCase().startsWith(t));
        if (el) ld.scrollTop = el.getBoundingClientRect().top - ld.getBoundingClientRect().top + ld.scrollTop - 16;
      }
      window.__scrollLado = '';
      // Y de lado (window.__scrollX): el tablero de clientes, para enseñar las columnas de la derecha.
      const tb = document.querySelector('.tb-wrap'); if (tb) tb.scrollLeft = window.__scrollX || 0; window.__scrollX = 0;
      return true;
    },
  };
})();
