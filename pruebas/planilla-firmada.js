/* El mes firmado, a la vista en la planilla de horas (V38.0). Enzo, 18-12-2026: «que las planillas de horas que
 * tengan firmadas los chicos ya aparezca como mes firmado, solo para saber; pueden firmar de nuevo si quieren».
 * Es una marca: no cierra el mes ni impide volver a firmar. Nombres inventados. */
(function () {
S.users = [{ id: 'u1', nombre: 'Toni', rol: 'operario', activo: true }, { id: 'u2', nombre: 'Jaime', rol: 'jefe', activo: true }, { id: 'u3', nombre: 'Marga', rol: 'admin', activo: true }];
var yoSoy = function (u) { V.user = { id: u || 'u1' }; nombrePorEmpId = { e1: 'Toni', e2: 'Jaime', e3: 'Marga' }; empIdPorNombre = { Toni: 'e1', Jaime: 'e2', Marga: 'e3' }; };
yoSoy();
S.obras = []; S.partes = []; S.ausencias = []; S.festivos = []; S.justificantes = [];
var ESTE = hoyISO().slice(0, 7), ANT = mesAnteriorDe(ESTE), ANT2 = mesAnteriorDe(ANT);
S.fichajes = [{ id: 'f1', userId: 'u1', entrada: ANT + '-10T07:00:00', salida: ANT + '-10T15:00:00' }, { id: 'f2', userId: 'u1', entrada: ANT2 + '-10T07:00:00', salida: ANT2 + '-10T15:00:00' },
  { id: 'f3', userId: 'u2', entrada: ANT + '-11T07:00:00', salida: ANT + '-11T15:00:00' }];
var pedidas = [], enBase = { e1: [{ periodo: ANT, creado_en: ESTE + '-03T09:15:00Z' }, { periodo: ANT.slice(0, 4), creado_en: ESTE + '-04T10:00:00Z' }], e2: [] }, falla = false;
Sysefen = { db: { planillasFirmadas: function (emp) { pedidas.push(emp); return falla ? Promise.reject(new Error('sin red')) : Promise.resolve(enBase[emp] || []); } } };
var ver = function (u, mes) { V.planEmp = u; V.planMes = mes; V.planRango = 'mes'; V.view = 'planilla'; return vPlanilla(); };

titulo('antes de saberlo');
V.planFirmas = {};
comprueba('sin haber leído nada, no dice ni que sí ni que no', !/Mes firmado|Sin firmar/.test(ver('u1', ANT)));
igual('y no hay firma apuntada', planFirmada('u1', ANT), null);

var todo = planFirmasCargar('u1').then(function () {
  yoSoy();
  titulo('la marca en su planilla');
  igual('se pide lo de esa persona', pedidas.join(), 'e1');
  var h = ver('u1', ANT);
  comprueba('el mes firmado lo dice, con el día en que se firmó', /✓ Mes firmado · el 0?3 [a-záé]+\.? \d{4}/.test(h));
  comprueba('el que no está firmado, ya pasó y tuvo horas, también lo dice', /Sin firmar/.test(ver('u1', ANT2)) && !/Mes firmado/.test(ver('u1', ANT2)));
  comprueba('el mes en curso no se da por «sin firmar»: aún no toca', !/Sin firmar|Mes firmado/.test(ver('u1', ESTE)));
  var sinHoras = mesAnteriorDe(ANT2);
  comprueba('ni un mes sin horas', !/Sin firmar/.test(ver('u1', sinHoras)));
  comprueba('en el resumen por meses sale junto a su mes, y solo ahí', (ver('u1', ANT).match(/✓ firmado/g) || []).length === 1);
  comprueba('se sigue pudiendo sacar el PDF, que es por donde se firma', /data-a="abrirRangoPlanilla" data-m="pdf"/.test(ver('u1', ANT)));

  titulo('firmar otra vez');
  V.planEmp = 'u1'; V.planMes = ANT; V.planRango = 'mes'; V.planFirma = ''; V.sheet = { tipo: 'firmaPlanilla' };
  var s = sheet();
  comprueba('la hoja de firma avisa de que ya está firmado y de que la nueva sustituye', /Este mes ya está firmado \(el 0?3 [^)]+\)\. Se puede firmar otra vez: la firma nueva sustituye a la anterior\./.test(s));
  comprueba('y deja firmar igual', /id="firmaPlan"/.test(s) && /data-a="imprimirPlanillaFirmada"/.test(s));
  V.planMes = ANT2; comprueba('en un mes sin firmar no dice nada de eso', !/ya está firmado/.test(sheet()));
  V.planMes = ANT; V.planRango = 'ano'; comprueba('la anual, por su año', /Este año ya está firmado/.test(sheet()));
  V.planRango = 'historial'; comprueba('el historial completo no lleva marca', !/ya está firmado/.test(sheet()));
  V.sheet = null; V.planRango = 'mes';

  titulo('cada uno lo suyo');
  comprueba('lo de uno no marca la planilla de otro', !/Mes firmado/.test(ver('u2', ANT)) && planFirmada('u2', ANT) === null);
  yoSoy('u3');
  return planFirmasCargar('u2');
}).then(function () {
  yoSoy('u3');
  comprueba('Administración ve en la planilla de cada uno si está firmada', /Sin firmar/.test(ver('u2', ANT)) && /✓ Mes firmado/.test(ver('u1', ANT)));
  enBase.e2 = [{ periodo: ANT, creado_en: null }];
  return planFirmasCargar('u2');
}).then(function () {
  yoSoy('u3');
  comprueba('sin fecha guardada sale firmado igual, sin día', /✓ Mes firmado<\/span>/.test(ver('u2', ANT)));

  titulo('cuando no se puede leer');
  falla = true;
  return planFirmasCargar('u1');
}).then(function () {
  yoSoy();
  comprueba('se queda lo que ya se sabía, sin borrarlo', /✓ Mes firmado/.test(ver('u1', ANT)));
  falla = false; V.planFirmas = {}; pedidas = [];
  A.abrirPlanilla('u1');
  igual('al abrir la planilla se pide solo', pedidas.join(), 'e1');
  comprueba('la fuente guarda la marca nada más firmar, sin volver a leer', /fs\.mapa\[doc\.periodo\] = /.test(String(A.imprimirPlanillaFirmada)));
  V.user = null; V.view = 'login'; V.sheet = null;
  resultado();
}).catch(function (e) { print('ERROR: ' + e + '\n' + (e.stack || '')); });
})();
