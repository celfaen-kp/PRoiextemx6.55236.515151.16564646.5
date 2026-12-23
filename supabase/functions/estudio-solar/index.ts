// =============================================================================
// Sysefen · Edge Function `estudio-solar`
//
// Los cálculos del estudio solar de la app (pestaña «Solar»): cómo se reparten
// los paneles en strings para un inversor, qué inversores del catálogo sirven y
// cuánto produce cada faldón (PVGIS). La app dibuja el tejado y coloca los
// paneles; aquí llega solo cuántos hay en cada faldón y hacia dónde miran.
//
// REGLA DE LA CASA: los cálculos van en el servidor, no en el navegador.
//
// DE DÓNDE SALEN LOS DATOS: de las fichas del fabricante, con su documento al
// lado de cada equipo (campo `fuente`). Lo que la ficha no dice no se pone: el
// equipo sale con el dato en blanco y la función avisa.
//
// QUIÉN PUEDE: presupuestos y Administración.
// DESPLIEGUE: «Verify JWT» apagado; la sesión se comprueba aquí.
//
// USO (POST con JSON):
//   { "accion": "catalogo" }
//       → { paneles: [...], inversores: [...], temperaturas, perdidas_pct }
//   { "accion": "calcular", "lat": 39.57, "lng": 2.65, "panel": "TSM-510NEG18R.28",
//     "faldones": [{ "id": "a", "nombre": "Sur", "n": 12, "azimut": 0, "inclinacion": 25 }],
//     "inversor": "fronius-primo-gen24-6.0", "fases": 1 }
//       → { panel, produccion: { faldones: [...], kwh, mensual }, reparto, candidatos, avisos }
//     Con "economia": { "consumo": 4200, "perfil": "2.0TD", "precio": 0.19, "precio_exc": 0.06, "coste": 7000, … }
//     devuelve además `balance` (autoconsumo, excedentes y red, mes a mes) y `ahorro`
//     (euros al año y amortización). El balance se hace hora a hora: producción de un
//     año real de PVGIS contra el perfil de consumo oficial de REE (sql/etapa144).
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

// --- PURO: inicio (strings y producción del estudio solar)
// Temperaturas de cálculo: las mismas de la fotovoltaica aislada (presupuestar/aislada.js).
const ES_TEMPERATURAS = { minima: -10, celula_max: 70 };
// Pérdidas del sistema para PVGIS: las mismas de la calculadora de la web (solar-config.php).
const ES_PERDIDAS_PCT = 14;
const ES_MAX_FALDONES = 12, ES_MAX_PANELES = 600;
const esN = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
const esR = (x, d) => { const k = Math.pow(10, d || 0); return Math.round(x * k) / k; };
const esTxt = (x, d) => esR(x, d == null ? 1 : d).toFixed(d == null ? 1 : d).replace('.', ',');

// Paneles. Fuente: ficha del fabricante (documento en `fuente`).
const PANELES_ESTUDIO = {
  'TSM-510NEG18R.28': { clave: 'TSM-510NEG18R.28', marca: 'Trina Solar', modelo: 'Vertex S+ TSM-510NEG18R.28', wp: 510, largo_m: 1.961, ancho_m: 1.134,
    voc: 40.6, vmpp: 33.7, isc: 15.93, impp: 15.14, coef_voc: -0.24, coef_pmax: -0.29, coef_isc: 0.04, v_sistema: 1500, fusible_a: 30, bifacial: false,
    fuente: 'Trina Solar, ficha TSM_ESP_2024_C (485–510 W)' },
  'TSM-500NEG18R.28': { clave: 'TSM-500NEG18R.28', marca: 'Trina Solar', modelo: 'Vertex S+ TSM-500NEG18R.28', wp: 500, largo_m: 1.961, ancho_m: 1.134,
    voc: 40.1, vmpp: 33.3, isc: 15.86, impp: 15.03, coef_voc: -0.24, coef_pmax: -0.29, coef_isc: 0.04, v_sistema: 1500, fusible_a: 30, bifacial: false,
    fuente: 'Trina Solar, ficha TSM_ESP_2024_C (485–510 W)' },
  'JAM60D42-540/LB': { clave: 'JAM60D42-540/LB', marca: 'JA Solar', modelo: 'JAM60D42-540/LB (bifacial, marco negro)', wp: 540, largo_m: 2.063, ancho_m: 1.134,
    voc: 44.33, vmpp: 37.25, isc: 15.36, impp: 14.5, coef_voc: -0.25, coef_pmax: -0.29, coef_isc: 0.045, v_sistema: 1500, fusible_a: 30, bifacial: true,
    fuente: 'JA Solar, ficha Global-EN-20250110A (515–540 W)' },
};
const PANEL_ESTUDIO_DEFECTO = 'TSM-510NEG18R.28';

// Inversores: entrada de CC según la ficha del fabricante. `mppt`: un elemento por seguidor, con sus entradas
// de string, la corriente que aprovecha (idc_max) y la de cortocircuito que admite (isc_max).
// `isc_factor`: la ficha da la corriente de cortocircuito admitida como «ISC PV ≥ ISC (STC) × 1,25» (nota 8 del manual
// del Verto). En los GEN24 el manual da el mismo dato sin esa nota: se aplica igual, por prudencia.
// Donde el manual y la página de producto de Fronius no coinciden (ISC de FV2 en el Primo 8.0/10.0 y en el Symo 12.0 SC),
// va el valor más bajo.
const ES_INV = (clave, nombre, marca, kw, fases, hibrido, o) => Object.assign({ clave, nombre, marca, kw, fases, hibrido }, o);
const ES_F = 'Fronius, manual de instrucciones ';
const ES_MPPT = (entradas, idc, isc) => ({ entradas, idc_max: idc, isc_max: isc });
const esFroniusPrimo = (kw, wp, vmax, refs) => ES_INV('fronius-primo-gen24-' + kw.toFixed(1), 'Fronius Primo GEN24 ' + kw.toFixed(1) + ' (Plus)', 'fronius', kw, 1, true, {
  vdc_max: 600, v_mpp_min: 65, v_mpp_max: vmax, v_arranque: 80, wp_max: wp, isc_factor: 1.25, refs,
  mppt: kw >= 8 ? [ES_MPPT(2, 22, 41.25), ES_MPPT(2, 22, 36)] : [ES_MPPT(2, 22, 41.25), ES_MPPT(2, 12, 22)],
  fuente: ES_F + (kw >= 8 ? '42,0426,0419 (rev. 043, 2-9-2026)' : '42,0426,0302 (rev. 044, 30-11-2026)') + ' y página de producto' });
const esFroniusPrimoSC = (kw, wp) => ES_INV('fronius-primo-gen24-sc-' + kw.toFixed(1), 'Fronius Primo GEN24 SC ' + kw.toFixed(1) + ' (Plus)', 'fronius', kw, 1, true, {
  vdc_max: 600, v_mpp_min: 65, v_mpp_max: 480, v_arranque: 80, wp_max: wp, isc_factor: 1.25,
  refs: ['FV-FRONIUS-PRIMO-GEN24-SC-' + kw.toFixed(1) + '-PLUS', 'FV-FRONIUS-PRIMO-GEN24-SC-' + kw.toFixed(1)],
  mppt: [ES_MPPT(2, 22, 44), ES_MPPT(2, 16, 32)], fuente: ES_F + '42,0426,0302 (rev. 044, 30-11-2026)' });
const esFroniusSymoSC = (kw, wp) => ES_INV('fronius-symo-gen24-sc-' + kw.toFixed(1), 'Fronius Symo GEN24 SC ' + kw.toFixed(1) + ' (Plus)', 'fronius', kw, 3, true, {
  vdc_max: 1000, v_mpp_min: 80, v_mpp_max: 800, v_arranque: 80, wp_max: wp, isc_factor: 1.25,
  refs: ['FV-FRONIUS-SYMO-GEN24-SC-' + kw.toFixed(1) + '-PLUS', 'FV-FRONIUS-SYMO-GEN24-SC-' + kw.toFixed(1)],
  mppt: kw <= 5 ? [ES_MPPT(2, 14, 24), ES_MPPT(1, 14, 24)] : kw >= 12 ? [ES_MPPT(2, 28, 40), ES_MPPT(1, 14, 20)] : [ES_MPPT(2, 28, 47), ES_MPPT(1, 14, 24)],
  fuente: ES_F + (kw <= 5 ? '42,0426,0388' : '42,0426,0315') + ' (rev. 043, 30-11-2026)' });
const esFroniusVertoPlus = (kw, wp) => ES_INV('fronius-verto-plus-' + kw.toFixed(1), 'Fronius Verto ' + kw.toFixed(1) + ' Plus', 'fronius', kw, 3, true, {
  vdc_max: 1000, v_mpp_min: 150, v_mpp_max: 870, v_arranque: 150, wp_max: wp, isc_factor: 1.25, refs: ['FV-FRONIUS-VERTO-' + kw.toFixed(1) + '-PLUS-SPD'],
  mppt: [ES_MPPT(2, 28, 50), ES_MPPT(2, 28, 50), ES_MPPT(2, 28, 50)], fuente: ES_F + '42,0426,0552 (rev. 019, 1-12-2026)' });
const esFroniusVerto = (kw, wp) => ES_INV('fronius-verto-' + kw.toFixed(1), 'Fronius Verto ' + kw.toFixed(1), 'fronius', kw, 3, false, {
  vdc_max: 1000, v_mpp_min: 150, v_mpp_max: 870, v_arranque: 150, wp_max: wp, isc_factor: 1.25, refs: ['FV-FRONIUS-VERTO-' + kw.toFixed(1) + '-SPD'],
  // 15–20 kW: tres seguidores; las entradas (2/1/1) son las del dibujo del manual, que no cuadra con su texto del detector de arco: van las menos.
  mppt: kw >= 25 ? [ES_MPPT(2, 28, 50), ES_MPPT(2, 28, 50), ES_MPPT(2, 28, 50), ES_MPPT(2, 28, 50)] : [ES_MPPT(2, 28, 50), ES_MPPT(1, 28, 50), ES_MPPT(1, 28, 50)],
  fuente: ES_F + (kw >= 25 ? '42,0426,0490' : '42,0426,0531') + ' (rev. 019, 1-12-2026)' });

// Huawei SUN2000: fichas técnicas de solar.huawei.com («Technical Specification», apartado de entrada FV, página 2).
// Sin `isc_factor`: la ficha da «Max. short-circuit current» a secas y se compara con la corriente de cortocircuito del
// panel en caliente. Solo las fichas del MC0 dicen «per MPPT»; en las demás se lee igual. Donde la ficha da las entradas
// totales y no por seguidor (LC0, MB0, MC0), van repartidas a partes iguales. La potencia FV máxima es la recomendada
// de la ficha (el MC0 no la da).
const ES_H = 'Huawei, ficha técnica ';
const esHuawei = (modelo, kw, fases, hibrido, o) => ES_INV('huawei-sun2000-' + modelo.toLowerCase().replace(/[^a-z0-9.]+/g, '-'), 'Huawei SUN2000-' + modelo, 'huawei', kw, fases, hibrido,
  Object.assign({ refs: ['FV-HUAWEI-SUN2000-' + modelo.toUpperCase().replace(/[^A-Z0-9.]+/g, '-')] }, o));
// Monofásicos LB0 (2 seguidores, una entrada cada uno) y LC0 (3 seguidores): 600 V, 40-560 V, arranque a 50 V, 16 A y 20 A de cortocircuito.
const esHuaweiL = (modelo, kw, wp, seguidores, fuente) => esHuawei(modelo, kw, 1, true, { vdc_max: 600, v_mpp_min: 40, v_mpp_max: 560, v_arranque: 50, wp_max: wp,
  mppt: new Array(seguidores).fill(0).map(() => ES_MPPT(1, 16, 20)), fuente: ES_H + fuente });
// Trifásicos MAP0: 1.100 V, 160-1.000 V, 2 seguidores de una entrada, 16 A y 22 A de cortocircuito.
const esHuaweiMAP0 = (kw, wp) => esHuawei(kw + 'K-MAP0', kw, 3, true, { vdc_max: 1100, v_mpp_min: 160, v_mpp_max: 1000, v_arranque: 160, wp_max: wp,
  mppt: [ES_MPPT(1, 16, 22), ES_MPPT(1, 16, 22)], fuente: ES_H + 'SUN2000-5/6/8/10/12K-MAP0 (02-202406)' });
// Trifásicos MB0: 1.100 V, 200-1.000 V, 2 seguidores de dos entradas; 30 A con dos strings (20 A con uno solo) y 40 A de cortocircuito.
const esHuaweiMB0 = (kw, wp) => esHuawei(kw + 'K-MB0', kw, 3, true, { vdc_max: 1100, v_mpp_min: 200, v_mpp_max: 1000, v_arranque: 200, wp_max: wp,
  mppt: [ES_MPPT(2, 30, 40), ES_MPPT(2, 30, 40)], fuente: ES_H + 'SUN2000-12/15/17/20/25K-MB0 (01-202504)' });
// Trifásicos M1 «High Current Version»: 1.100 V, 140-980 V, arranque a 200 V, 2 seguidores de una entrada, 13,5 A y 19,5 A de cortocircuito.
const esHuaweiM1 = (kw, wp) => esHuawei(kw + 'KTL-M1', kw, 3, true, { vdc_max: 1100, v_mpp_min: 140, v_mpp_max: 980, v_arranque: 200, wp_max: wp,
  refs: ['FV-HUAWEI-SUN2000-' + kw + 'KTL-M1-HIGH-CURRENT-VERSION'], mppt: [ES_MPPT(1, 13.5, 19.5), ES_MPPT(1, 13.5, 19.5)], fuente: ES_H + 'SUN2000-3/4/5/6/8/10KTL-M1 High Current Version (01-202411)' });
// Trifásicos MC0 (sin batería): 1.100 V, 180-1.000 V, 4 seguidores de dos entradas. 30 y 40 kW: 27 A y 40 A por seguidor;
// 50 kW: 30/33/33/30 A y 40/44/44/40 A. Las fichas no llevan versión ni fecha.
const esHuaweiMC0 = (kw) => esHuawei(kw + 'K-MC0', kw, 3, false, { vdc_max: 1100, v_mpp_min: 180, v_mpp_max: 1000, v_arranque: 180, wp_max: null,
  mppt: kw >= 50 ? [ES_MPPT(2, 30, 40), ES_MPPT(2, 33, 44), ES_MPPT(2, 33, 44), ES_MPPT(2, 30, 40)] : [ES_MPPT(2, 27, 40), ES_MPPT(2, 27, 40), ES_MPPT(2, 27, 40), ES_MPPT(2, 27, 40)],
  fuente: ES_H + (kw >= 50 ? 'SUN2000-50K-MC0' : 'SUN2000-30/40K-MC0') + ' (sin versión en la ficha)' });

// Deye, híbridos (Enzo, 9-12-2026: «más variedad de inversores»). Ficha técnica de cada serie, edición 20260911, página 2
// (deyeinverter.com, centro de descargas; descargadas el 9-12-2026). De la ficha: tensión FV máxima, arranque, rango MPPT,
// seguidores y strings por seguidor, y corriente de funcionamiento y de cortocircuito POR SEGUIDOR.
// `wp_max` es «Max. PV access power» (2 × la potencia nominal); la ficha da además «Max. PV Input Power» (1,6 ×) sin
// decir cuál es el tope del campo de paneles: queda por confirmar. La corriente de cortocircuito se compara con la del
// panel en caliente, sin el factor 1,25 (la ficha no lo pide), como en Huawei.
// El SUN-80K-SG01HP3-EU-BM4 del catálogo no está: Deye no tiene ficha de ese modelo (la serie BM4 llega a 50 kW).
const ES_D = 'Deye, ficha técnica ';
const esDeye = (modelo, kw, fases, wp, n, entradas, idc, isc, o) => ES_INV('deye-sun-' + modelo.toLowerCase(), 'Deye SUN-' + modelo, 'deye', kw, fases, true,
  Object.assign({ wp_max: wp, mppt: Array.from({ length: n }, () => ES_MPPT(entradas, idc, isc)), refs: ['FV-DEYE-SUN-' + modelo] }, o));
// Monofásicos, batería de baja tensión: 500 V, arranque 125 V, MPPT 150-425 V.
const esDeyeLP1 = (modelo, kw, wp, n, entradas, idc, isc, serie) => esDeye(modelo, kw, 1, wp, n, entradas, idc, isc, { vdc_max: 500, v_mpp_min: 150, v_mpp_max: 425, v_arranque: 125, fuente: ES_D + serie + ' (20260911), p. 2' });
// Trifásicos, batería de baja tensión: 800 V, arranque 160 V, MPPT 200-650 V (160-650 V en los de 15 y 20 kW).
const esDeyeLP3 = (modelo, kw, wp, entradas, idc, isc, vmin, serie) => esDeye(modelo, kw, 3, wp, 2, entradas, idc, isc, { vdc_max: 800, v_mpp_min: vmin, v_mpp_max: 650, v_arranque: 160, fuente: ES_D + serie + ' (20260911), p. 2' });
// Trifásicos, batería de alta tensión: 1000 V, arranque 180 V, MPPT 150-850 V.
const esDeyeHP3 = (modelo, kw, wp, n, idc, isc, serie) => esDeye(modelo, kw, 3, wp, n, 2, idc, isc, { vdc_max: 1000, v_mpp_min: 150, v_mpp_max: 850, v_arranque: 180, fuente: ES_D + serie + ' (20260911), p. 2' });
const DEYE_ESTUDIO = [
  esDeyeLP1('3K-SG04LP1-24-EU-SM1', 3, 6000, 1, 1, 18, 27, 'SUN-3K-SG04LP1-24-EU-SM1 / SUN-3.6/5/6K-SG04LP1-EU-SM2'),
  esDeyeLP1('5K-SG05LP1-EU-AM2-P', 5, 10000, 2, 1, 18, 27, 'SUN-3.6/5/6/7/7.6/8/10K-SG05LP1-EU-AM2-P'),
  esDeyeLP1('6K-SG05LP1-EU-AM2-P', 6, 12000, 2, 1, 18, 27, 'SUN-3.6/5/6/7/7.6/8/10K-SG05LP1-EU-AM2-P'),
  esDeyeLP1('8K-SG05LP1-EU-AM2-P', 8, 16000, 2, 2, 32, 48, 'SUN-3.6/5/6/7/7.6/8/10K-SG05LP1-EU-AM2-P'),
  esDeyeLP1('10K-SG02LP1-EU-AM3-P', 10, 20000, 3, 2, 32, 60, 'SUN-7.6/8K-SG02LP1-EU-AM2-P, SUN-10/12K-SG02LP1-EU-AM3-P'),
  esDeyeLP1('12K-SG02LP1-EU-AM3-P', 12, 24000, 3, 2, 32, 60, 'SUN-7.6/8K-SG02LP1-EU-AM2-P, SUN-10/12K-SG02LP1-EU-AM3-P'),
  esDeyeLP1('16K-SG01LP1-EU-AM3-P', 16, 32000, 3, 2, 36, 54, 'SUN-12/14/16/18K-SG01LP1-EU-AM3-P'),
  esDeyeLP1('18K-SG01LP1-EU-AM3-P', 18, 36000, 3, 2, 36, 54, 'SUN-12/14/16/18K-SG01LP1-EU-AM3-P'),
  esDeyeLP3('6K-SG05LP3-EU-SM2', 6, 12000, 1, 20, 30, 200, 'SUN-3/4/5/6/8/10/12K-SG05LP3-EU-SM2'),
  esDeyeLP3('10K-SG05LP3-EU-SM2', 10, 20000, 2, 26, 39, 200, 'SUN-3/4/5/6/8/10/12K-SG05LP3-EU-SM2'),
  esDeyeLP3('12K-SG05LP3-EU-SM2', 12, 24000, 2, 26, 39, 200, 'SUN-3/4/5/6/8/10/12K-SG05LP3-EU-SM2'),
  esDeyeLP3('15K-SG05LP3-EU-SM2', 15, 30000, 2, 36, 54, 160, 'SUN-14/15/16/18/20K-SG05LP3-EU-SM2'),
  esDeyeLP3('20K-SG05LP3-EU-SM2', 20, 40000, 2, 36, 54, 160, 'SUN-14/15/16/18/20K-SG05LP3-EU-SM2'),
  esDeyeHP3('30K-SG02HP3-EU-AM3', 30, 60000, 3, 36, 54, 'SUN-25/29.9/30K-SG02HP3-EU-AM3'),
  esDeyeHP3('50K-SG01HP3-EU-BM4', 50, 100000, 4, 36, 55, 'SUN-29.9/30/35K-SG01HP3-EU-BM3, SUN-40/50K-SG01HP3-EU-BM4'),
  esDeyeHP3('100K-SG02HP3-EU-GM10', 100, 200000, 10, 42, 63, 'SUN-100K-SG02HP3-EU-GM8, SUN-100/125K-SG02HP3-EU-GM10'),
  esDeyeHP3('125K-SG02HP3-EU-GM10', 125, 250000, 10, 42, 63, 'SUN-100K-SG02HP3-EU-GM8, SUN-100/125K-SG02HP3-EU-GM10'),
];

// Microinversores (Enzo, 9-12-2026: «más variedad de inversores, no veo los Enphase»). Va uno por panel, así que no hay
// strings: se comprueba que el panel vale para la entrada del micro y se reparten en ramales de alterna.
//   va: potencia asignada de salida (Pca,a), en W;  p_dc_max: potencia máxima de entrada (Pccmáx), en W
//   vdc_max: tensión máxima de entrada (Uccmáx);  v_mpp_min / v_mpp_max: rango de seguimiento del punto de máxima potencia
//   idc_max: corriente máxima de entrada (Iccmáx);  isc_modulo: corriente de cortocircuito máxima del módulo (20 A en todos)
//   i_ca: corriente máxima de salida;  ramal: unidades máximas por circuito de 20 A, [L+N, 3L+N]
//   cable: unidades máximas por sección de IQ Cable, [L+N, 3L+N]
// Todo leído en la tabla de la página 2 de cada ficha europea en español (enphase.com/es-es, descargadas el 9-12-2026).
// El resumen técnico TEB-00337-1.0-ES (enero 2026) da para el IQ9N 9/27 por circuito; aquí va lo de la ficha (8/24), que es menos.
const ES_E = 'Enphase, ficha técnica ';
const esEnphase = (clave, nombre, o) => ES_INV('enphase-' + clave, 'Enphase ' + nombre, 'enphase', null, null, false, Object.assign({ tipo: 'micro', isc_modulo: 20 }, o));
const MICROS_ESTUDIO = [
  esEnphase('iq7plus', 'IQ 7+', { va: 290, p_dc_max: 440, vdc_max: 60, v_mpp_min: 27, v_mpp_max: 45, v_arranque: 22, idc_max: 12, i_ca: 1.28, ramal: [12, 36], cable: [12, 21],
    refs: ['FV-ENPHASE-IQ-7-PLUS'], fuente: ES_E + 'IQ7-MC4-DSH-00025-3.0-ES-EU (10-4-2024), p. 2' }),
  esEnphase('iq8ac', 'IQ 8AC', { va: 360, p_dc_max: 530, vdc_max: 60, v_mpp_min: 28, v_mpp_max: 45, v_arranque: 22, idc_max: 14, i_ca: 1.59, ramal: [11, 33], cable: [8, 18],
    refs: ['FV-ENPHASE-IQ-8AC-MICROINVERSOR-CON-CONECTORES-MC4-INTEGRADOS'], fuente: ES_E + 'DSH-00568-3.0-ES (12-12-2025), p. 2' }),
  esEnphase('iq8hc', 'IQ 8HC', { va: 380, p_dc_max: 560, vdc_max: 60, v_mpp_min: 29.5, v_mpp_max: 45, v_arranque: 22, idc_max: 14, i_ca: 1.67, ramal: [10, 30], cable: [8, 18],
    refs: ['FV-ENPHASE-IQ-8HC-MICROINVERSOR-CON-CONECTORES-MC4-INTEGRADOS'], fuente: ES_E + 'DSH-00568-3.0-ES (12-12-2025), p. 2' }),
  esEnphase('iq8p', 'IQ 8P', { va: 475, p_dc_max: 670, vdc_max: 65, v_mpp_min: 36, v_mpp_max: 55, v_arranque: 22, idc_max: 14, i_ca: 2.09, ramal: [8, 24], cable: [7, 15],
    refs: ['FV-ENPHASE-IQ-8P-MICROINVERSOR-CON-CONECTORES-MC4'], fuente: ES_E + 'DSH-00385-5.0-ES (17-12-2025), p. 2' }),
  esEnphase('iq9n', 'IQ 9N', { va: 427, p_dc_max: 600, vdc_max: 60, v_mpp_min: 28, v_mpp_max: 45, v_arranque: 21, idc_max: 16, i_ca: 1.86, ramal: [8, 24], cable: [7, 15],
    refs: ['FV-ENPHASE-IQ-9N-MICROINVERSOR-CON-CONECTORES-MC4-INTEGRADOS'], fuente: ES_E + 'DSH-00753-1.0-ES (1-12-2025), p. 2' }),
];

const INVERSORES_ESTUDIO = [
  esFroniusPrimoSC(3.0, 4500), esFroniusPrimoSC(3.6, 5600), esFroniusPrimoSC(4.0, 6000), esFroniusPrimoSC(4.6, 6900), esFroniusPrimoSC(5.0, 7500), esFroniusPrimoSC(6.0, 9000),
  esFroniusPrimo(3.6, 5520, 530, ['FV-FRONIUS-PRIMO-GEN24-3.6-PLUS']),
  esFroniusPrimo(8.0, 12000, 480, ['FV-FRONIUS-PRIMO-GEN24-8.0-PLUS', 'FV-FRONIUS-PRIMO-GEN24-8.0KW']),
  esFroniusPrimo(10.0, 15000, 480, ['FV-FRONIUS-PRIMO-GEN24-10.0-PLUS', 'FV-FRONIUS-PRIMO-GEN24-10.0KW']),
  ES_INV('fronius-symo-gen24-4.0', 'Fronius Symo GEN24 4.0 Plus', 'fronius', 4, 3, true, { vdc_max: 1000, v_mpp_min: 80, v_mpp_max: 800, v_arranque: 80, wp_max: 6000, isc_factor: 1.25,
    refs: ['FV-FRONIUS-SYMO-GEN24-4.0-PLUS'], mppt: [ES_MPPT(2, 12.5, 20), ES_MPPT(1, 12.5, 20)], fuente: ES_F + '42,0426,0388 (rev. 043, 30-11-2026)' }),
  esFroniusSymoSC(3.0, 4500), esFroniusSymoSC(4.0, 6000), esFroniusSymoSC(5.0, 7500), esFroniusSymoSC(6.0, 9000), esFroniusSymoSC(8.0, 12000), esFroniusSymoSC(10.0, 15000), esFroniusSymoSC(12.0, 18000),
  esFroniusVerto(15.0, 22500), esFroniusVerto(17.5, 26250), esFroniusVerto(20.0, 30000), esFroniusVerto(27.0, 40500), esFroniusVerto(30.0, 45000), esFroniusVerto(33.3, 50000),
  esFroniusVertoPlus(15.0, 22500), esFroniusVertoPlus(17.5, 26250), esFroniusVertoPlus(20.0, 30000), esFroniusVertoPlus(25.0, 37500), esFroniusVertoPlus(30.0, 45000), esFroniusVertoPlus(33.3, 50000),
  esHuaweiL('3K-LB0', 3, 4500, 2, 'SUN2000-3/3.68/4/4.6/5/6K-LB0 (01-202502)'), esHuaweiL('3.68K-LB0', 3.68, 5520, 2, 'SUN2000-3/3.68/4/4.6/5/6K-LB0 (01-202502)'), esHuaweiL('4K-LB0', 4, 6000, 2, 'SUN2000-3/3.68/4/4.6/5/6K-LB0 (01-202502)'),
  esHuaweiL('4.6K-LB0', 4.6, 6900, 2, 'SUN2000-3/3.68/4/4.6/5/6K-LB0 (01-202502)'), esHuaweiL('5K-LB0', 5, 7500, 2, 'SUN2000-3/3.68/4/4.6/5/6K-LB0 (01-202502)'), esHuaweiL('6K-LB0', 6, 9000, 2, 'SUN2000-3/3.68/4/4.6/5/6K-LB0 (01-202502)'),
  esHuaweiL('8K-LC0', 8, 12000, 3, 'SUN2000-8/10K-LC0 (01-202504)'), esHuaweiL('10K-LC0', 10, 15000, 3, 'SUN2000-8/10K-LC0 (01-202504)'),
  esHuaweiMAP0(5, 9000), esHuaweiMAP0(6, 11000), esHuaweiMAP0(8, 14600), esHuaweiMAP0(10, 18000), esHuaweiMAP0(12, 22000),
  esHuaweiMB0(12, 18000), esHuaweiMB0(15, 22500), esHuaweiMB0(17, 22500), esHuaweiMB0(20, 30000), esHuaweiMB0(25, 37500),
  esHuaweiM1(3, 4500), esHuaweiM1(8, 12000), esHuaweiM1(10, 15000),
  esHuaweiMC0(30), esHuaweiMC0(40), esHuaweiMC0(50),
].concat(DEYE_ESTUDIO, MICROS_ESTUDIO);

/** Las tensiones y corrientes del panel en frío y en caliente. La de máxima potencia se corrige con el coeficiente de potencia (la ficha no da otro). */
function esPanelExtremos(p, t) {
  const T = t || ES_TEMPERATURAS;
  return {
    voc_frio: p.voc * (1 + p.coef_voc / 100 * (T.minima - 25)),
    voc_calor: p.voc * (1 + p.coef_voc / 100 * (T.celula_max - 25)),
    vmpp_calor: p.vmpp * (1 + p.coef_pmax / 100 * (T.celula_max - 25)),
    isc_calor: p.isc * (1 + esN(p.coef_isc) / 100 * (T.celula_max - 25)),
  };
}
/** Cuántos paneles en serie y cuántos strings en paralelo admite cada seguidor de ese inversor con ese panel. */
function esLimites(p, inv, t) {
  const x = esPanelExtremos(p, t);
  const serieMax = Math.floor(Math.min(esN(inv.vdc_max), esN(p.v_sistema) || Infinity) / x.voc_frio + 1e-9);
  const serieMin = Math.max(1, inv.v_arranque ? Math.ceil(inv.v_arranque / x.voc_calor - 1e-9) : 1, inv.v_mpp_min ? Math.ceil(inv.v_mpp_min / x.vmpp_calor - 1e-9) : 1);
  const mppt = (inv.mppt || []).map((m) => {
    const tope = m.isc_max ? m.isc_max / (inv.isc_factor ? p.isc * inv.isc_factor : x.isc_calor) : m.idc_max ? m.idc_max / p.impp : 0;
    return { entradas: esN(m.entradas) || 1, idc_max: m.idc_max || null, isc_max: m.isc_max || null, paralelo: Math.max(0, Math.min(esN(m.entradas) || 1, Math.floor(tope + 1e-9))) };
  });
  return { serie_min: serieMin, serie_max: serieMax, mppt, extremos: x };
}

/* Lo mejor que se puede hacer con `n` paneles iguales en una lista de seguidores (cada uno con su tope de strings en
 * paralelo): los más paneles conectados, con los menos strings, mejor uno por seguidor que dos en paralelo, y parejos.
 * `sinRecorte[k]` (opcional): cuántos strings en paralelo aguanta el seguidor k sin recortar corriente; a igualdad
 * de lo demás, los que van en paralelo se llevan al seguidor que no recorta. */
function esMejorGrupo(n, paralelos, smin, smax, sinRecorte) {
  let dp = new Array(n + 1).fill(null);
  dp[0] = { coste: 0, elec: [] };
  paralelos.forEach((par, k) => {
    const sig = dp.slice();
    for (let c = 0; c <= n; c++) {
      if (!dp[c]) continue;
      for (let p = 1; p <= par; p++) {
        for (let L = smin; L <= smax; L++) {
          const c2 = c + p * L;
          if (c2 > n) break;
          const coste = dp[c].coste + p * 1000 + (p - 1) * 10 + (sinRecorte && p > sinRecorte[k] ? 5 : 0) + p * L * L * 0.0001;
          if (!sig[c2] || coste < sig[c2].coste - 1e-9) sig[c2] = { coste, elec: dp[c].elec.concat([{ k, p, L }]) };
        }
      }
    }
    dp = sig;
  });
  for (let c = n; c >= 0; c--) if (dp[c]) return { c, coste: dp[c].coste, elec: dp[c].elec };
  return { c: 0, coste: 0, elec: [] };
}

/**
 * Reparte los paneles de cada faldón en los seguidores de un inversor.
 *   grupos  [{ id, nombre, n, azimut, inclinacion }]   (cada faldón, con su orientación)
 * Cada seguidor lleva paneles de un solo faldón (misma orientación e inclinación) y strings iguales.
 * Devuelve { ok, total, conectados, sobran, kwp, kw_ca, ratio, serie_min, serie_max, mppt: [...], strings: [...], avisos }.
 */
function esReparto(grupos, panel, inv, t) {
  const G = (grupos || []).filter((g) => esN(g.n) > 0).map((g) => ({ id: String(g.id), nombre: g.nombre || '', n: Math.round(esN(g.n)) }));
  const lim = esLimites(panel, inv, t), x = lim.extremos, M = lim.mppt.length;
  const total = G.reduce((s, g) => s + g.n, 0), kwp = total * panel.wp / 1000;
  const fuera = { ok: false, inversor: inv.clave, total, conectados: 0, sobran: total, kwp: esR(kwp, 2), kw_ca: inv.kw, ratio: inv.kw ? esR(kwp / inv.kw, 2) : null,
    serie_min: lim.serie_min, serie_max: lim.serie_max, voc_frio_panel: esR(x.voc_frio, 2), vmpp_calor_panel: esR(x.vmpp_calor, 2), mppt: [], strings: [], avisos: [] };
  if (!total) return fuera;
  if (lim.serie_max < lim.serie_min || lim.serie_max < 1) { fuera.avisos.push('Este panel no entra en ' + inv.nombre + ': la tensión no cuadra con su entrada.'); return fuera; }
  if (!lim.mppt.some((m) => m.paralelo >= 1)) { fuera.avisos.push('Este panel da más corriente de la que admite la entrada de ' + inv.nombre + '.'); return fuera; }

  // Seguidores iguales son intercambiables: basta decidir cuántos de cada clase se lleva cada faldón. Se resuelve faldón a
  // faldón guardando lo mejor para cada «seguidores que quedan» (con los Deye de 10 seguidores, probar todos los repartos
  // uno a uno tardaba segundos con muchos faldones).
  const clase = lim.mppt.map((m) => m.paralelo + '/' + m.entradas + '/' + m.idc_max + '/' + m.isc_max);
  const clases = [];
  lim.mppt.forEach((m, i) => { if (m.paralelo < 1) return; let c = clases.find((q) => q.clave === clase[i]); if (!c) { c = { clave: clase[i], idx: [] }; clases.push(c); } c.idx.push(i); });
  const memo = {};
  const mejorDe = (gi, cuenta) => {
    const clave = gi + ':' + cuenta.join(',');
    if (!memo[clave]) {
      const lista = []; clases.forEach((c, ci) => { for (let k = 0; k < cuenta[ci]; k++) lista.push({ ci, k, i: c.idx[0] }); });
      const r = lista.length ? esMejorGrupo(G[gi].n, lista.map((q) => lim.mppt[q.i].paralelo), lim.serie_min, lim.serie_max,
        lista.map((q) => (lim.mppt[q.i].idc_max ? Math.floor(lim.mppt[q.i].idc_max / panel.impp + 1e-9) : Infinity))) : { c: 0, coste: 0, elec: [] };
      memo[clave] = { c: r.c, coste: r.coste, elec: r.elec, lista };
    }
    return memo[clave];
  };
  const visto = {};
  const resolver = (gi, quedan) => {
    if (gi === G.length) return { conectados: 0, coste: 0, cuenta: null, sig: null };
    const clave = gi + '|' + quedan.join(',');
    if (visto[clave]) return visto[clave];
    let mejorAqui = null;
    const cuenta = new Array(clases.length).fill(0);
    // De más a menos seguidores de las primeras clases: a igualdad, se usan los primeros seguidores del inversor.
    const elegir = (ci) => {
      if (ci === clases.length) {
        const r = mejorDe(gi, cuenta), sig = resolver(gi + 1, quedan.map((q, i) => q - cuenta[i]));
        const con = r.c + sig.conectados, cos = r.coste + sig.coste;
        if (!mejorAqui || con > mejorAqui.conectados || (con === mejorAqui.conectados && cos < mejorAqui.coste - 1e-9)) mejorAqui = { conectados: con, coste: cos, cuenta: cuenta.slice(), sig };
        return;
      }
      for (let k = quedan[ci]; k >= 0; k--) { cuenta[ci] = k; elegir(ci + 1); }
      cuenta[ci] = 0;
    };
    elegir(0);
    return (visto[clave] = mejorAqui);
  };
  let mejor = null;
  if (clases.length) {
    const sol = resolver(0, clases.map((c) => c.idx.length)), partes = [], usados = clases.map(() => 0);
    for (let gi = 0, paso = sol; gi < G.length && paso && paso.cuenta; gi++, paso = paso.sig) {
      const r = mejorDe(gi, paso.cuenta), base = usados.slice();
      r.elec.forEach((e) => { const q = r.lista[e.k]; partes.push({ i: clases[q.ci].idx[base[q.ci] + q.k], gi, p: e.p, L: e.L }); });
      paso.cuenta.forEach((n, ci) => { usados[ci] += n; });
    }
    mejor = { conectados: sol.conectados, coste: sol.coste, partes };
  }

  const partes = (mejor ? mejor.partes : []).sort((a, b) => a.i - b.i);
  const mppt = lim.mppt.map((m, i) => {
    const e = partes.find((q) => q.i === i);
    if (!e) return { mppt: i + 1, faldon: null, strings: 0, paneles: 0, n: 0, idc_max: m.idc_max, isc_max: m.isc_max, entradas: m.entradas };
    return {
      mppt: i + 1, faldon: G[e.gi].id, faldon_nombre: G[e.gi].nombre, strings: e.p, paneles: e.L, n: e.p * e.L, wp: e.p * e.L * panel.wp,
      voc_frio: esR(e.L * x.voc_frio, 1), vmpp_stc: esR(e.L * panel.vmpp, 1), vmpp_calor: esR(e.L * x.vmpp_calor, 1),
      impp: esR(e.p * panel.impp, 2), isc: esR(e.p * x.isc_calor, 2), idc_max: m.idc_max, isc_max: m.isc_max, entradas: m.entradas,
      recorta: !!(m.idc_max && e.p * panel.impp > m.idc_max + 1e-9),
    };
  });
  // Los strings uno a uno, en el orden en que se cablean, con su etiqueta «seguidor.string».
  const strings = [];
  mppt.forEach((m) => { for (let k = 1; k <= m.strings; k++) strings.push({ etiqueta: m.strings > 1 ? m.mppt + '.' + k : String(m.mppt), mppt: m.mppt, faldon: m.faldon, paneles: m.paneles }); });
  const conectados = mejor ? mejor.conectados : 0, avisos = [];
  if (conectados < total) {
    const porGrupo = G.map((g) => ({ g, c: mppt.filter((m) => m.faldon === g.id).reduce((s, m) => s + m.n, 0) })).filter((q) => q.c < q.g.n);
    avisos.push('No entran todos: ' + porGrupo.map((q) => (q.g.n - q.c) + ' de ' + (q.g.nombre || 'un faldón')).join(', ') + ' se quedan sin conectar. '
      + (G.length > M ? 'Hay ' + G.length + ' orientaciones y este inversor tiene ' + M + (M === 1 ? ' seguidor' : ' seguidores') + '. ' : '')
      + 'En serie admite de ' + lim.serie_min + ' a ' + lim.serie_max + ' paneles por string.');
  }
  mppt.filter((m) => m.recorta).forEach((m) => avisos.push('El seguidor ' + m.mppt + ' recibe hasta ' + esTxt(m.impp) + ' A y su entrada aprovecha ' + esTxt(m.idc_max) + ' A: con mucho sol recorta corriente.'));
  if (inv.wp_max && kwp * 1000 > inv.wp_max + 1e-6) avisos.push('Los paneles suman ' + esTxt(kwp, 2) + ' kWp y la ficha de ' + inv.nombre + ' admite ' + esTxt(inv.wp_max / 1000, 2) + ' kWp.');
  if (inv.v_mpp_max) mppt.filter((m) => m.n && m.vmpp_stc > inv.v_mpp_max).forEach((m) => avisos.push('El string del seguidor ' + m.mppt + ' trabaja a ' + esTxt(m.vmpp_stc, 0) + ' V, por encima del rango de máxima potencia (' + inv.v_mpp_max + ' V).'));
  if (panel.bifacial) avisos.push('Panel bifacial: la corriente está calculada solo con la cara delantera; sobre una superficie clara sube.');
  return Object.assign(fuera, { ok: conectados === total, conectados, sobran: total - conectados, mppt, strings, avisos });
}

/**
 * Un microinversor por panel: ¿vale ese panel para ese micro?, y cómo quedan los ramales de alterna.
 *   fases: 3 si la instalación es trifásica; si no, se cuenta en monofásico (L+N).
 * Qué se mira del panel (la ficha de Enphase dice que no hay relación CC/CA ni potencia de entrada obligatorias: vale si
 * no se pasa de la tensión máxima de entrada y se respeta la corriente):
 *   - tensión en vacío en frío ≤ tensión máxima de entrada;  cortocircuito del panel ≤ el que admite el micro (20 A)
 *   - tensión de máxima potencia (a 25 °C) dentro del rango de seguimiento del micro: fuera de él no vale
 * Y se avisa, sin descartarlo, si el panel tiene más potencia que la máxima de entrada, si da más corriente de la que la
 * entrada aprovecha, o si en caliente se sale del rango de seguimiento.
 * Los ramales: los menos posibles con el máximo por circuito de 20 A de la ficha, parejos, siguiendo el orden de los faldones.
 * Devuelve lo mismo que esReparto (con `strings`: un trozo por ramal y faldón, para pintar) y además `tipo: 'micro'` y `ramales`.
 */
function esRepartoMicro(grupos, panel, inv, t, fases) {
  const G = (grupos || []).filter((g) => esN(g.n) > 0).map((g) => ({ id: String(g.id), nombre: g.nombre || '', n: Math.round(esN(g.n)) }));
  const x = esPanelExtremos(panel, t), tri = fases === 3, tope = inv.ramal[tri ? 1 : 0];
  const total = G.reduce((s, g) => s + g.n, 0), kwp = total * panel.wp / 1000;
  const fuera = { ok: false, tipo: 'micro', inversor: inv.clave, total, conectados: 0, sobran: total, kwp: esR(kwp, 2), kw_ca: esR(total * inv.va / 1000, 2), ratio: esR(panel.wp / inv.va, 2),
    fases: tri ? 3 : 1, fases_supuestas: !fases, unidades: 0, ramal_max: tope, cable_max: inv.cable[tri ? 1 : 0],
    voc_frio_panel: esR(x.voc_frio, 2), vmpp_calor_panel: esR(x.vmpp_calor, 2), mppt: [], strings: [], ramales: [], avisos: [] };
  if (!total) return fuera;
  if (x.voc_frio > inv.vdc_max + 1e-9) { fuera.avisos.push('Este panel no vale para ' + inv.nombre + ': en frío da ' + esTxt(x.voc_frio) + ' V en vacío y su entrada admite ' + esTxt(inv.vdc_max, 0) + ' V.'); return fuera; }
  if (panel.isc > inv.isc_modulo + 1e-9) { fuera.avisos.push('Este panel no vale para ' + inv.nombre + ': su corriente de cortocircuito es de ' + esTxt(panel.isc) + ' A y el micro admite módulos de hasta ' + esTxt(inv.isc_modulo, 0) + ' A.'); return fuera; }
  if (panel.vmpp < inv.v_mpp_min - 1e-9 || panel.vmpp > inv.v_mpp_max + 1e-9) {
    fuera.avisos.push('Este panel no encaja con ' + inv.nombre + ': trabaja a ' + esTxt(panel.vmpp) + ' V y el micro busca la máxima potencia entre ' + esTxt(inv.v_mpp_min) + ' y ' + esTxt(inv.v_mpp_max, 0) + ' V.');
    return fuera;
  }
  // Los ramales, parejos: 23 micros con 11 por circuito son 8 + 8 + 7, no 11 + 11 + 1.
  const R = Math.ceil(total / tope), base = Math.floor(total / R), resto = total % R;
  const ramales = [], strings = [];
  let gi = 0, quedan = G.length ? G[0].n : 0;
  for (let k = 0; k < R; k++) {
    let falta = base + (k < resto ? 1 : 0);
    const r = { ramal: k + 1, n: falta, w_ca: falta * inv.va, i_ca: esR((tri ? Math.ceil(falta / 3) : falta) * inv.i_ca, 2), faldones: [] };
    while (falta > 0 && gi < G.length) {
      const toma = Math.min(falta, quedan);
      if (toma > 0) {
        r.faldones.push({ id: G[gi].id, nombre: G[gi].nombre, n: toma });
        strings.push({ etiqueta: 'R' + (k + 1), mppt: k + 1, ramal: k + 1, grupo: k, faldon: G[gi].id, paneles: toma });
        falta -= toma; quedan -= toma;
      }
      if (!quedan) { gi++; quedan = gi < G.length ? G[gi].n : 0; }
    }
    ramales.push(r);
  }
  const avisos = [];
  if (panel.wp > inv.p_dc_max + 1e-9) avisos.push('El panel es de ' + esTxt(panel.wp, 0) + ' Wp y la ficha de ' + inv.nombre + ' da ' + esTxt(inv.p_dc_max, 0) + ' W de potencia máxima de entrada: por encima puede perder más por recorte.');
  if (panel.impp > inv.idc_max + 1e-9) avisos.push('El panel da ' + esTxt(panel.impp) + ' A en su punto de máxima potencia y la entrada de ' + inv.nombre + ' aprovecha ' + esTxt(inv.idc_max, 0) + ' A: con mucho sol recorta corriente.');
  if (x.vmpp_calor < inv.v_mpp_min - 1e-9) avisos.push('Con la célula a ' + esTxt((t || ES_TEMPERATURAS).celula_max, 0) + ' °C el panel baja a ' + esTxt(x.vmpp_calor) + ' V, por debajo del rango de máxima potencia del micro (' + esTxt(inv.v_mpp_min) + ' V).');
  if (ramales.some((r) => r.n > fuera.cable_max)) avisos.push('Hay ramales de más de ' + fuera.cable_max + ' micros: el IQ Cable se alimenta por el centro (la ficha da ' + fuera.cable_max + ' por tramo de cable como máximo).');
  if (panel.bifacial) avisos.push('Panel bifacial: la corriente está calculada solo con la cara delantera; sobre una superficie clara sube.');
  return Object.assign(fuera, { ok: true, conectados: total, sobran: 0, unidades: total, ramales, strings, avisos });
}

/** Todos los inversores de la lista para esos faldones, del que más se ajusta al que menos; primero los que conectan todo. */
function esCandidatos(grupos, panel, lista, filtro, t) {
  const f = filtro || {};
  // Los micros valen para una fase o para tres: el filtro de fases solo les cambia cuántos entran por ramal.
  return (lista || []).filter((inv) => (!f.fases || inv.tipo === 'micro' || inv.fases === f.fases) && (!f.marca || inv.marca === f.marca)).map((inv) => {
    if (inv.tipo === 'micro') {
      const r = esRepartoMicro(grupos, panel, inv, t, f.fases);
      return { clave: inv.clave, nombre: inv.nombre, marca: inv.marca, tipo: 'micro', kw: r.kw_ca, fases: r.fases, hibrido: false, ref: (inv.refs || [])[0] || null, seguidores: 0,
        ok: r.ok, conectados: r.conectados, sobran: r.sobran, ratio: r.ratio, n_strings: 0, unidades: r.unidades, n_ramales: r.ramales.length, avisos: r.avisos.length,
        // El panel tiene más potencia que la máxima de entrada del micro: vale, pero recorta más.
        supera: panel.wp > inv.p_dc_max + 1e-9 };
    }
    const r = esReparto(grupos, panel, inv, t);
    return { clave: inv.clave, nombre: inv.nombre, marca: inv.marca, kw: inv.kw, fases: inv.fases, hibrido: !!inv.hibrido, ref: (inv.refs || [])[0] || null, seguidores: (inv.mppt || []).length,
      ok: r.ok, conectados: r.conectados, sobran: r.sobran, ratio: r.ratio, n_strings: r.strings.length, avisos: r.avisos.length,
      // Entran por tensión y corriente, pero suman más potencia de la que la ficha admite en la entrada de continua.
      supera: !!(inv.wp_max && r.kwp * 1000 > inv.wp_max + 1e-6) };
  // Primero los que encajan del todo, luego los que pasan de la potencia FV de la ficha, luego los que dejan paneles fuera;
  // dentro de cada grupo, el que más se acerca a 1 en paneles / inversor.
  }).sort((a, b) => { const k = (x) => (x.ok ? (x.supera ? 1 : 0) : 2); return k(a) - k(b) || Math.abs((a.ratio || 9) - 1) - Math.abs((b.ratio || 9) - 1); });
}

/** Lo que llega de la app, limpio. Lanza un Error con lo que no cuadra. */
function esEntrada(b) {
  const lat = Number(b && b.lat), lng = Number(b && b.lng);
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Faltan las coordenadas del tejado.');
  const fs = Array.isArray(b.faldones) ? b.faldones : [];
  if (!fs.length) throw new Error('No hay ningún faldón con paneles.');
  if (fs.length > ES_MAX_FALDONES) throw new Error('Demasiados faldones (máximo ' + ES_MAX_FALDONES + ').');
  const faldones = fs.map((f, i) => {
    const n = Math.round(esN(f.n)), inc = Math.round(esN(f.inclinacion));
    let az = Math.round(esN(f.azimut)); if (az > 180) az -= 360; if (az < -180) az += 360;
    if (n < 0 || n > ES_MAX_PANELES) throw new Error('Número de paneles fuera de rango en el faldón ' + (i + 1) + '.');
    if (inc < 0 || inc > 90) throw new Error('Inclinación fuera de rango en el faldón ' + (i + 1) + ' (de 0 a 90°).');
    return { id: String(f.id == null ? i + 1 : f.id), nombre: String(f.nombre || 'Faldón ' + (i + 1)).slice(0, 60), n, azimut: az, inclinacion: inc };
  });
  const fases = Number(b.fases) === 3 ? 3 : Number(b.fases) === 1 ? 1 : null;
  return { lat, lng, faldones, panel: String(b.panel || ''), inversor: b.inversor ? String(b.inversor) : null, fases, marca: b.marca ? String(b.marca) : null, eco: esEntradaEco(b.economia) };
}

/* PVGIS (Comisión Europea, JRC): producción anual de 1 kWp con esa inclinación y orientación. */
const esPvgisClave = (lat, lng, inc, az, perdidas) => lat.toFixed(3) + '_' + lng.toFixed(3) + '_' + inc + '_' + az + '_' + perdidas;
const esPvgisUrl = (lat, lng, inc, az, perdidas) => 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=' + lat.toFixed(3) + '&lon=' + lng.toFixed(3)
  + '&peakpower=1&loss=' + perdidas + '&angle=' + inc + '&aspect=' + az + '&outputformat=json';
function esPvgisLeer(j) {
  const anual = esN(j && j.outputs && j.outputs.totals && j.outputs.totals.fixed && j.outputs.totals.fixed.E_y);
  const meses = (j && j.outputs && j.outputs.monthly && j.outputs.monthly.fixed) || [];
  const mensual = Array.isArray(meses) && meses.length === 12 ? meses.slice().sort((a, b) => a.month - b.month).map((m) => esR(esN(m.E_m), 1)) : null;
  return anual > 0 ? { kwh_kwp: esR(anual, 1), mensual } : null;
}
/** Suma la producción de los faldones a partir de lo que rinde 1 kWp en cada uno. */
function esProduccion(faldones, panel, rendimientos) {
  let kwh = 0, falta = false, deTabla = false, km = 0;
  const mensual = new Array(12).fill(0);
  let conMeses = true;
  const lista = faldones.map((f) => {
    const kwp = f.n * panel.wp / 1000, r = rendimientos[f.id] || null;
    if (!r) { if (f.n) falta = true; return { id: f.id, nombre: f.nombre, n: f.n, kwp: esR(kwp, 2), azimut: f.azimut, inclinacion: f.inclinacion, kwh_kwp: null, kwh: null }; }
    kwh += kwp * r.kwh_kwp;
    if (r.mensual) r.mensual.forEach((m, i) => { mensual[i] += kwp * m; }); else if (f.n) conMeses = false;
    if (r.origen === 'tabla' && f.n) { deTabla = true; if (r.km != null) km = Math.max(km, esN(r.km)); }
    return { id: f.id, nombre: f.nombre, n: f.n, kwp: esR(kwp, 2), azimut: f.azimut, inclinacion: f.inclinacion, kwh_kwp: r.kwh_kwp, kwh: Math.round(kwp * r.kwh_kwp) };
  });
  const kwpTotal = faldones.reduce((s, f) => s + f.n * panel.wp / 1000, 0);
  return { faldones: lista, kwp: esR(kwpTotal, 2), kwh: falta ? null : Math.round(kwh), kwh_kwp: falta || !kwpTotal ? null : Math.round(kwh / kwpTotal),
    mensual: falta || !conMeses ? null : mensual.map((m) => Math.round(m)), completa: !falta,
    // «tabla»: PVGIS no contestaba y algún faldón sale de la tabla de sol guardada (a `tabla_km` del tejado).
    origen: deTabla ? 'tabla' : 'pvgis', tabla_km: deTabla ? esR(km, 0) : null };
}

/* ---------------------------------------------------------------------------
 * La tabla de sol (Enzo, 23-12-2026: «empieza por la tabla de sol»)
 *
 * PVGIS es un servicio de fuera y a veces no contesta (el 23-12-2026 estuvo
 * caído): sin él, el estudio se quedaba sin producción, sin ahorro y sin
 * gráficos. La tabla `sol_tabla` (sql/etapa158) guarda, para una rejilla de
 * puntos de Baleares, lo que PVGIS da en cada uno:
 *   · `planos`: los kWh por kWp de cada mes para una rejilla de inclinaciones y
 *     orientaciones (PVcalc, la media de muchos años). Entre dos planos de la
 *     rejilla se interpola.
 *   · `directa` y `difusa`: la radiación sobre el suelo, hora a hora, de un año
 *     real (seriescalc con sus componentes). Con ellas y la posición del sol se
 *     saca la FORMA del año para cualquier plano; los kWh de cada mes siguen
 *     saliendo de `planos` (esProduccionHoraria lleva cada mes a su total).
 * Solo se usa si PVGIS no contesta y la caché no lo tiene. La respuesta dice de
 * dónde ha salido (`produccion.origen`), para que la app lo enseñe.
 * SUPUESTOS: vale el punto más cercano (hasta ES_SOL_KM_MAX km), sin mezclar
 * con los de al lado; difusa repartida por igual en todo el cielo; el suelo
 * devuelve el ES_SOL_ALBEDO de lo que le llega.
 * ------------------------------------------------------------------------- */
const ES_SOL_KM_MAX = 30;
const ES_SOL_ALBEDO = 0.2;
/** Kilómetros entre dos puntos cercanos (a esta escala basta la cuenta plana). */
const esSolKm = (lat1, lng1, lat2, lng2) => { const k = Math.PI / 180, x = (lng2 - lng1) * k * Math.cos((lat1 + lat2) / 2 * k), y = (lat2 - lat1) * k; return 6371 * Math.sqrt(x * x + y * y); };
/** El punto de la tabla más cercano al tejado, o null si el más cercano queda a más de `kmMax`. */
function esSolCercano(puntos, lat, lng, kmMax) {
  let mejor = null;
  (Array.isArray(puntos) ? puntos : []).forEach((p) => {
    const la = Number(p && p.lat), lo = Number(p && p.lng);
    if (!isFinite(la) || !isFinite(lo)) return;
    const km = esSolKm(lat, lng, la, lo);
    if (!mejor || km < mejor.km) mejor = { punto: String(p.punto), lat: la, lng: lo, km };
  });
  return mejor && mejor.km <= (kmMax == null ? ES_SOL_KM_MAX : kmMax) ? Object.assign(mejor, { km: esR(mejor.km, 1) }) : null;
}
/**
 * Lo que rinde 1 kWp en un plano cualquiera, interpolando entre los cuatro planos de la rejilla que lo rodean.
 * `planos` = { inc: [0, 10, …], az: [-180, -150, …], mes: { '30_-30': [doce meses], '0_0': […] } }.
 * En horizontal la orientación no cuenta: vale '0_0'. Fuera de la rejilla de inclinaciones se usa su extremo.
 */
function esSolInterpolar(planos, inc, az) {
  const orden = (l) => (Array.isArray(l) ? l.map(Number).filter((v) => isFinite(v)).sort((a, b) => a - b) : []);
  const I = orden(planos && planos.inc), A = orden(planos && planos.az), M = (planos && planos.mes) || {};
  if (!I.length || !A.length) return null;
  const leer = (i, a) => { const v = M[i + '_' + a] || (i === 0 ? M['0_0'] : null); return Array.isArray(v) && v.length === 12 ? v : null; };
  const x = Math.min(Math.max(esN(inc), I[0]), I[I.length - 1]);
  let i1 = I.length - 1; while (i1 > 0 && I[i1] > x) i1--;
  const i2 = I[i1] < x ? Math.min(I.length - 1, i1 + 1) : i1, ti = i2 === i1 ? 0 : (x - I[i1]) / (I[i2] - I[i1]);
  const z = (((esN(az) - A[0]) % 360) + 360) % 360 + A[0];           // el azimut, dentro de la vuelta que empieza en A[0]
  let a1 = A.length - 1; while (a1 > 0 && A[a1] > z) a1--;
  const a2 = (a1 + 1) % A.length, ancho = a2 === 0 ? A[0] + 360 - A[a1] : A[a2] - A[a1], ta = ancho > 0 ? (z - A[a1]) / ancho : 0;
  const q = [leer(I[i1], A[a1]), leer(I[i1], A[a2]), leer(I[i2], A[a1]), leer(I[i2], A[a2])];
  if (q.some((v) => !v)) return null;
  const mensual = q[0].map((_, m) => esR((esN(q[0][m]) * (1 - ta) + esN(q[1][m]) * ta) * (1 - ti) + (esN(q[2][m]) * (1 - ta) + esN(q[3][m]) * ta) * ti, 1));
  const anual = mensual.reduce((s, v) => s + v, 0);
  return anual > 0 ? { kwh_kwp: esR(anual, 1), mensual } : null;
}
/** La tabla está hecha con unas pérdidas; el estudio puede usar otras. En PVGIS las pérdidas del sistema son un factor. */
function esSolPerdidas(r, deTabla, deEstudio) {
  const k = (1 - esN(deEstudio) / 100) / (1 - esN(deTabla) / 100);
  if (!r || !(k > 0) || !isFinite(k)) return null;
  const mensual = r.mensual.map((m) => esR(esN(m) * k, 1));
  return { kwh_kwp: esR(mensual.reduce((s, v) => s + v, 0), 1), mensual };
}
/**
 * Dónde está el sol: `horas` UTC desde el 1 de enero a las 0:00. Devuelve el seno de la altura (negativo de noche),
 * la altura y el azimut en radianes, este último como el de los paneles: 0 al sur, positivo hacia el oeste.
 * Fórmulas de la NOAA (ecuación del tiempo y declinación por serie de Fourier): de sobra para repartir un año en horas.
 */
function esSolPosicion(lat, lng, horas) {
  const rad = Math.PI / 180, g = 2 * Math.PI / 365 * (horas / 24 - 0.5);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const minutos = (((horas % 24) + 24) % 24) * 60 + eot + 4 * lng, ha = (minutos / 4 - 180) * rad, la = lat * rad;
  const sen = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha);
  return { sen, elev: Math.asin(Math.max(-1, Math.min(1, sen))), azim: Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) };
}
/**
 * La radiación sobre un plano inclinado, hora a hora (8760 horas UTC), a partir de la directa y la difusa sobre el suelo.
 * Solo da la FORMA del año: los kWh de cada mes los pone la tabla de planos. null si las series no están enteras.
 */
function esSolHorario(directa, difusa, lat, lng, inc, az, minuto) {
  if (!Array.isArray(directa) || !Array.isArray(difusa) || directa.length !== 8760 || difusa.length !== 8760) return null;
  const rad = Math.PI / 180, ci = Math.cos(esN(inc) * rad), si = Math.sin(esN(inc) * rad), azp = esN(az) * rad, out = new Array(8760);
  for (let k = 0; k < 8760; k++) {
    const bh = Math.max(0, esN(directa[k])), dh = Math.max(0, esN(difusa[k]));
    if (!(bh + dh > 0)) { out[k] = 0; continue; }
    let haz = 0;
    if (bh > 0) {
      const s = esSolPosicion(lat, lng, k + esN(minuto) / 60);
      // Con el sol rozando el horizonte la cuenta se dispara: por debajo de 5° de altura se toma 5°.
      if (s.sen > 0.02) haz = bh * Math.max(0, s.sen * ci + Math.cos(s.elev) * si * Math.cos(s.azim - azp)) / Math.max(s.sen, 0.087);
    }
    out[k] = Math.round(haz + dh * (1 + ci) / 2 + (bh + dh) * ES_SOL_ALBEDO * (1 - ci) / 2);
  }
  return out;
}
/* ---------------------------------------------------------------------------
 * Consumo, autoconsumo, ahorro y amortización (Enzo, 9-12-2026)
 *
 * El balance se hace hora a hora, las 8760 del año, en hora oficial española:
 *   · producción: la serie de un año real de PVGIS (ES_ANIO_METEO) para cada
 *     faldón, llevada mes a mes a la media de muchos años (la misma producción
 *     que enseña el estudio);
 *   · consumo: el del cliente repartido con el perfil inicial de REE de su tarifa
 *     (tabla perfiles_consumo); si se dan los doce meses, cada mes con su consumo.
 * SUPUESTOS (van también en la respuesta, para que la app los enseñe):
 *   · batería: rendimiento de ida y vuelta ES_BAT_RENDIMIENTO, sin límite de
 *     potencia; carga solo con lo que sobra de los paneles;
 *   · compensación simplificada (RD 244/2019): lo que se cobra por los excedentes
 *     de un mes no pasa de lo que cuesta la energía comprada ese mes; aquí ese tope
 *     se calcula con el precio del kWh que se ha escrito (impuestos incluidos);
 *   · los años siguientes: los paneles pierden `degradacion_pct` al año y la luz
 *     (compra y excedentes) sube `subida_pct`; si no se escriben, 0.
 * ------------------------------------------------------------------------- */
const ES_ANIO_METEO = 2023;        // último año de PVGIS-SARAH3 (PVGIS 5.3); no bisiesto
const ES_BAT_RENDIMIENTO = 0.9;
const ES_ANIOS_AHORRO = 25;
const ES_PERFILES = ['2.0TD', '3.0TD'];
const ES_DIAS_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ES_MES_DE_HORA = (() => { const a = []; ES_DIAS_MES.forEach((d, m) => { for (let k = 0; k < d * 24; k++) a.push(m); }); return a; })();
const esTope = (v, min, max) => Math.min(max, Math.max(min, esN(String(v == null ? '' : v).replace(',', '.'))));

/** Lo que llega de la app sobre consumo y dinero, limpio. null si no hay consumo. */
function esEntradaEco(x) {
  if (!x || typeof x !== 'object') return null;
  let mensual = Array.isArray(x.mensual) && x.mensual.length === 12 ? x.mensual.map((v) => esTope(v, 0, 1e6)) : null;
  if (mensual && !(mensual.reduce((a, b) => a + b, 0) > 0)) mensual = null;
  const consumo = mensual ? mensual.reduce((a, b) => a + b, 0) : esTope(x.consumo, 0, 1e7);
  if (!(consumo > 0)) return null;
  return {
    consumo, mensual, perfil: ES_PERFILES.includes(String(x.perfil)) ? String(x.perfil) : ES_PERFILES[0], bateria: esTope(x.bateria, 0, 2000),
    precio: esTope(x.precio, 0, 5), precio_exc: esTope(x.precio_exc, 0, 5), excedentes: x.excedentes === 'sin' ? 'sin' : 'compensacion',
    coste: esTope(x.coste, 0, 1e8), iva_pct: esTope(x.iva_pct, 0, 30), ayudas: esTope(x.ayudas, 0, 1e8),
    subida_pct: esTope(x.subida_pct, -10, 20), degradacion_pct: esTope(x.degradacion_pct, 0, 5),
  };
}
/** Horas UTC (contadas desde el 1 de enero) entre las que rige el horario de verano: del último domingo de marzo al de octubre, a la 1:00 UTC. */
function esVerano(anio) {
  const hora = (mes) => { const d = new Date(Date.UTC(anio, mes + 1, 0)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return Math.round((d.getTime() - Date.UTC(anio, 0, 1)) / 3600000) + 1; };
  return [hora(2), hora(9)];
}
/** Una serie de PVGIS (8760 horas UTC) puesta en hora oficial española, 365 días × 24 horas. */
function esHoraOficial(serieUtc, anio) {
  const v = esVerano(anio), out = new Array(8760).fill(0);
  for (let k = 0; k < 8760; k++) { const l = k + (k >= v[0] && k < v[1] ? 2 : 1); out[l < 8760 ? l : l - 8760] += esN(serieUtc[k]); }
  return out;
}
/** Producción de todo el tejado hora a hora (kWh): la forma del año real, llevada mes a mes a la media de PVGIS. null si falta algún faldón. */
function esProduccionHoraria(faldones, panel, rendimientos, anio) {
  const out = new Array(8760).fill(0);
  for (const f of faldones) {
    if (!f.n) continue;
    const r = rendimientos[f.id];
    if (!r || !Array.isArray(r.horario) || r.horario.length !== 8760) return null;
    const kwp = f.n * panel.wp / 1000, loc = esHoraOficial(r.horario, anio), suma = new Array(12).fill(0);
    for (let h = 0; h < 8760; h++) suma[ES_MES_DE_HORA[h]] += loc[h] / 1000;
    const total = suma.reduce((a, b) => a + b, 0);
    for (let h = 0; h < 8760; h++) {
      const m = ES_MES_DE_HORA[h], k = r.mensual && suma[m] > 0 ? esN(r.mensual[m]) / suma[m] : total > 0 ? esN(r.kwh_kwp) / total : 0;
      out[h] += kwp * loc[h] / 1000 * k;
    }
  }
  return out;
}
/** El consumo del año repartido hora a hora con el perfil (8760 coeficientes). Con los doce meses, cada mes con lo suyo. */
function esConsumoHorario(coef, anual, mensual) {
  if (!Array.isArray(coef) || coef.length !== 8760) return null;
  const sm = new Array(12).fill(0); let st = 0;
  for (let h = 0; h < 8760; h++) { const c = esN(coef[h]); sm[ES_MES_DE_HORA[h]] += c; st += c; }
  if (!(st > 0)) return null;
  return coef.map((c, h) => { const m = ES_MES_DE_HORA[h]; return mensual ? (sm[m] > 0 ? esN(mensual[m]) * esN(c) / sm[m] : 0) : esN(anual) * esN(c) / st; });
}
/** Hora a hora: lo que se aprovecha al momento, lo que pasa por la batería, lo que se vierte y lo que se compra. Por meses y en el año (kWh). */
function esBalance(prod, cons, bateriaKwh) {
  const cap = Math.max(0, esN(bateriaKwh)), rc = Math.sqrt(ES_BAT_RENDIMIENTO);
  let soc = 0, M = [];
  // Con batería se da una vuelta de más al año, para no empezar enero con ella vacía.
  for (let vuelta = 0; vuelta < (cap > 0 ? 2 : 1); vuelta++) {
    M = ES_DIAS_MES.map(() => ({ prod: 0, cons: 0, auto: 0, exc: 0, red: 0 }));
    for (let h = 0; h < 8760; h++) {
      const p = esN(prod[h]), c = esN(cons[h]), x = M[ES_MES_DE_HORA[h]];
      x.prod += p; x.cons += c;
      if (p >= c) {
        let sobra = p - c; x.auto += c;
        if (cap > 0) { const carga = Math.min(sobra, (cap - soc) / rc); soc += carga * rc; sobra -= carga; }
        x.exc += sobra;
      } else {
        let falta = c - p; x.auto += p;
        if (cap > 0 && soc > 0) { const da = Math.min(falta, soc * rc); soc -= da / rc; falta -= da; x.auto += da; }
        x.red += falta;
      }
    }
  }
  const mensual = M.map((x) => { const cons = Math.round(x.cons), auto = Math.min(cons, Math.round(x.auto)); return { prod: Math.round(x.prod), cons, auto, exc: Math.round(x.exc), red: cons - auto }; });
  const anual = mensual.reduce((t, x) => ({ prod: t.prod + x.prod, cons: t.cons + x.cons, auto: t.auto + x.auto, exc: t.exc + x.exc, red: t.red + x.red }), { prod: 0, cons: 0, auto: 0, exc: 0, red: 0 });
  return { mensual, anual, autoconsumo_pct: anual.prod > 0 ? esR(anual.auto / anual.prod * 100, 1) : null, cobertura_pct: anual.cons > 0 ? esR(anual.auto / anual.cons * 100, 1) : null };
}
/**
 * La rentabilidad anual de pagar `neto` hoy y ahorrar `flujos[y]` cada año (Enzo, 18-12-2026: «no me sale la
 * rentabilidad anual»): la tasa interna de retorno, el interés al que esos ahorros valen hoy lo que cuesta la
 * instalación. En %, con un decimal. Sale negativa si en esos años no se llega a recuperar; null si no hay cuenta.
 */
function esTir(neto, flujos) {
  if (!(neto > 0) || !flujos.length || flujos.some((f) => !(f >= 0)) || !flujos.some((f) => f > 0)) return null;
  const van = (r) => flujos.reduce((t, f, i) => t + f / Math.pow(1 + r, i + 1), 0) - neto;
  let lo = -0.99, hi = 10;                       // con ahorros que no son negativos, el valor de hoy baja al subir el interés
  if (!(van(lo) > 0) || !(van(hi) < 0)) return null;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (van(m) > 0) lo = m; else hi = m; }
  return esR((lo + hi) / 2 * 100, 1);
}
/**
 * El precio del kWh del presupuestador (modelo de fotovoltaica, `parametros.precio_kwh`). En el modelo va como
 * { valor, ud, origen }; hasta el 23-12-2026 se leía como un número suelto y nunca llegaba a la app. 0 si no hay.
 */
function esPrecioRef(parametros) {
  const x = parametros ? parametros.precio_kwh : null, v = Number(x && typeof x === 'object' ? x.valor : x);
  return isFinite(v) && v > 0 && v <= 5 ? v : 0;
}
/**
 * Los euros: ahorro del primer año, lo que queda de factura de energía y en cuántos años se paga la instalación.
 * Sin precio del kWh escrito se usa `precioRef`, el del presupuestador (Enzo, 23-12-2026: que el ahorro salga siempre),
 * y la respuesta lo dice en `precio_de`. null si no hay ninguno de los dos.
 */
function esAhorro(balance, e, precioRef) {
  const escrito = esN(e && e.precio), precio = escrito > 0 ? escrito : esN(precioRef), pexc = e && e.excedentes === 'sin' ? 0 : esN(e && e.precio_exc);
  if (!balance || !(precio > 0)) return null;
  const sub = esN(e.subida_pct) / 100, deg = esN(e.degradacion_pct) / 100;
  // Un año con los paneles a `fp` de su producción y la luz a `fl` de su precio de hoy.
  const delAnio = (fp, fl) => {
    let auto = 0, comp = 0, antes = 0, sinComp = 0;
    balance.mensual.forEach((m) => {
      const a = Math.min(m.cons, m.auto * fp), ex = m.exc * fp, c = Math.min(ex * pexc, (m.cons - a) * precio);
      auto += a * precio; comp += c; antes += m.cons * precio; if (pexc > 0) sinComp += ex - c / pexc;
    });
    return { auto: auto * fl, comp: comp * fl, antes: antes * fl, sinComp };
  };
  const a1 = delAnio(1, 1), ahorro = a1.auto + a1.comp;
  const coste = esN(e.coste) * (1 + esN(e.iva_pct) / 100), neto = Math.max(0, coste - esN(e.ayudas));
  const flujo = [], porAnio = []; let acum = 0, amortizacion = null;
  for (let y = 1; y <= ES_ANIOS_AHORRO; y++) {
    const a = delAnio(Math.pow(1 - deg, y - 1), Math.pow(1 + sub, y - 1)), del = a.auto + a.comp;
    if (amortizacion == null && neto > 0 && del > 0 && acum + del >= neto) amortizacion = esR(y - 1 + (neto - acum) / del, 1);
    acum += del; flujo.push(esR(acum, 2)); porAnio.push(del);
  }
  return {
    precio, precio_de: escrito > 0 ? 'factura' : 'presupuestador', precio_exc: pexc, excedentes: e.excedentes === 'sin' ? 'sin' : 'compensacion',
    gasto_antes: esR(a1.antes, 2), gasto_despues: esR(a1.antes - ahorro, 2), ahorro_auto: esR(a1.auto, 2), ahorro_exc: esR(a1.comp, 2), ahorro: esR(ahorro, 2),
    exc_sin_compensar: pexc > 0 ? Math.round(a1.sinComp) : null,
    coste: esR(coste, 2), iva_pct: esN(e.iva_pct), ayudas: esR(esN(e.ayudas), 2), coste_neto: esR(neto, 2),
    amortizacion, anios: ES_ANIOS_AHORRO, subida_pct: esN(e.subida_pct), degradacion_pct: esN(e.degradacion_pct),
    ahorro_total: esR(acum, 2), beneficio: neto > 0 ? esR(acum - neto, 2) : null, flujo,
    // Rentabilidad (18-12-2026): la simple (el ahorro del primer año sobre lo que cuesta) y la de los 25 años (TIR).
    rentabilidad_pct: neto > 0 ? esR(ahorro / neto * 100, 1) : null, tir_pct: esTir(neto, porAnio),
  };
}
// --- PURO: fin

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const esSerieUrl = (lat: number, lng: number, inc: number, az: number, perdidas: number, anio: number) => 'https://re.jrc.ec.europa.eu/api/v5_3/seriescalc?lat=' + lat.toFixed(3) + '&lon=' + lng.toFixed(3)
  + '&startyear=' + anio + '&endyear=' + anio + '&pvcalculation=1&peakpower=1&loss=' + perdidas + '&angle=' + inc + '&aspect=' + az + '&outputformat=json';
async function pedir(url: string, ms: number) {
  const ctl = new AbortController(), reloj = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null; } catch (_) { return null; } finally { clearTimeout(reloj); }
}
/**
 * Lo que rinde 1 kWp en ese punto con esa inclinación y orientación: al año y por meses
 * (PVcalc, media de muchos años) y, si se pide, hora a hora en un año real (seriescalc).
 * Lo que ya está en la caché no se vuelve a pedir.
 */
// deno-lint-ignore no-explicit-any
async function rendimiento(sb: any, lat: number, lng: number, inc: number, az: number, conHoras = false, sol: any = null): Promise<{ kwh_kwp: number; mensual: number[] | null; horario: number[] | null; origen: string; km: number | null; horas_de: string | null } | null> {
  const clave = esPvgisClave(lat, lng, inc, az, ES_PERDIDAS_PCT);
  let origen = 'pvgis', km: number | null = null, horasDe: string | null = null;
  const { data: hay } = await sb.from('pvgis_cache').select(conHoras ? 'kwh_kwp, mensual, horario, horario_anio' : 'kwh_kwp, mensual').eq('clave', clave).maybeSingle();
  // deno-lint-ignore no-explicit-any
  let base: any = hay && Number(hay.kwh_kwp) > 0 ? { kwh_kwp: Number(hay.kwh_kwp), mensual: hay.mensual || null } : null;
  if (!base) {
    base = esPvgisLeer(await pedir(esPvgisUrl(lat, lng, inc, az, ES_PERDIDAS_PCT), 20000));
    if (base) await sb.from('pvgis_cache').upsert({ clave, lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)), inclinacion: inc, azimut: az, perdidas_pct: ES_PERDIDAS_PCT, kwh_kwp: base.kwh_kwp, mensual: base.mensual });
    else {
      // PVGIS no contesta: la tabla de sol guardada. No se apunta en la caché, para que la próxima vez se vuelva a pedir.
      const p = sol ? await sol.punto() : null;
      base = p ? esSolPerdidas(esSolInterpolar(p.planos, inc, az), p.perdidas_pct, ES_PERDIDAS_PCT) : null;
      if (!base) return null;
      origen = 'tabla'; km = p.km;
    }
  }
  let horario: number[] | null = null;
  if (conHoras) {
    if (hay && Array.isArray(hay.horario) && hay.horario.length === 8760 && Number(hay.horario_anio) === ES_ANIO_METEO) { horario = hay.horario; horasDe = 'pvgis'; }
    else if (origen !== 'tabla') {
      const j = await pedir(esSerieUrl(lat, lng, inc, az, ES_PERDIDAS_PCT, ES_ANIO_METEO), 25000);
      const filas = j && j.outputs && Array.isArray(j.outputs.hourly) ? j.outputs.hourly : [];
      if (filas.length === 8760) {
        // deno-lint-ignore no-explicit-any
        horario = filas.map((x: any) => Math.round(esN(x.P)));
        horasDe = 'pvgis';
        await sb.from('pvgis_cache').update({ horario, horario_anio: ES_ANIO_METEO }).eq('clave', clave);
      }
    }
    if (!horario && sol) {
      // Sin la serie de PVGIS, la forma del año sale de la radiación guardada del punto más cercano.
      const p = await sol.punto(), h = p ? await sol.horas() : null;
      horario = h ? esSolHorario(h.directa, h.difusa, p.lat, p.lng, inc, az, h.minuto) : null;
      if (horario) horasDe = 'tabla';
    }
  }
  return { kwh_kwp: base.kwh_kwp, mensual: base.mensual, horario, origen, km, horas_de: horasDe };
}

/** La tabla de sol del punto más cercano al tejado. Se lee como mucho una vez por petición, y solo si hace falta. */
// deno-lint-ignore no-explicit-any
function tablaSol(sb: any, lat: number, lng: number) {
  // deno-lint-ignore no-explicit-any
  let elPunto: Promise<any> | null = null, lasHoras: Promise<any> | null = null;
  const punto = () => elPunto || (elPunto = (async () => {
    const { data: puntos } = await sb.from('sol_tabla').select('punto, lat, lng');
    const c = esSolCercano(puntos || [], lat, lng, ES_SOL_KM_MAX);
    if (!c) return null;
    const { data: fila } = await sb.from('sol_tabla').select('punto, lat, lng, perdidas_pct, planos, fuente, cargado_at').eq('punto', c.punto).maybeSingle();
    return fila && fila.planos ? { ...fila, km: c.km } : null;
  })().catch(() => null));
  const horas = () => lasHoras || (lasHoras = (async () => {
    const p = await punto();
    if (!p) return null;
    const { data } = await sb.from('sol_tabla').select('anio, minuto, directa, difusa').eq('punto', p.punto).maybeSingle();
    return data && Number(data.anio) === ES_ANIO_METEO && Array.isArray(data.directa) ? data : null;
  })().catch(() => null));
  return { punto, horas };
}

/** Lo que la app necesita para la parte de consumo y ahorro: los perfiles que hay y el precio del kWh con que dimensiona el presupuestador. */
// deno-lint-ignore no-explicit-any
async function datosEconomia(sb: any) {
  const [{ data: perfiles }, { data: modelo }] = await Promise.all([
    sb.from('perfiles_consumo').select('clave, nombre, anio').order('clave'),
    sb.from('motor_modelos').select('datos').eq('categoria', 'solar').is('vigente_hasta', null).order('version', { ascending: false }).limit(1),
  ]);
  const precio = esPrecioRef(modelo && modelo[0] && modelo[0].datos && modelo[0].datos.parametros);
  return { perfiles: perfiles || [], precio_kwh_motor: precio > 0 ? precio : null, anio_meteo: ES_ANIO_METEO, bateria_rendimiento: ES_BAT_RENDIMIENTO, anios: ES_ANIOS_AHORRO };
}

async function atender(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const autorizacion = req.headers.get('Authorization') || '';
  if (!autorizacion) return json({ error: 'Falta la sesión.' }, 401);
  const comoUsuario = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: autorizacion } } });
  const { data: { user } } = await comoUsuario.auth.getUser();
  if (!user) return json({ error: 'Sesión no válida.' }, 401);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: yo } = await sb.from('empleados').select('id, rol').eq('user_id', user.id).maybeSingle();
  if (!yo || !['presupuestos', 'admin'].includes(String(yo.rol))) return json({ error: 'El estudio solar es de presupuestos y Administración.' }, 403);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: 'Petición mal formada.' }, 400); }

  if (b.accion === 'catalogo') {
    return json({
      paneles: Object.values(PANELES_ESTUDIO), panel_defecto: PANEL_ESTUDIO_DEFECTO,
      // deno-lint-ignore no-explicit-any
      inversores: INVERSORES_ESTUDIO.map((i: any) => ({ clave: i.clave, nombre: i.nombre, marca: i.marca, tipo: i.tipo || 'string', va: i.va || null, kw: i.kw, fases: i.fases, hibrido: !!i.hibrido, seguidores: (i.mppt || []).length, ref: (i.refs || [])[0] || null, fuente: i.fuente })),
      temperaturas: ES_TEMPERATURAS, perdidas_pct: ES_PERDIDAS_PCT, economia: await datosEconomia(sb),
    });
  }
  if (b.accion !== 'calcular') return json({ error: 'No sé qué hacer con eso (accion).' }, 400);

  // deno-lint-ignore no-explicit-any
  let e: any;
  try { e = esEntrada(b); } catch (err) { return json({ error: String((err as Error).message || err) }, 400); }
  // deno-lint-ignore no-explicit-any
  const panel = (PANELES_ESTUDIO as any)[e.panel] || (PANELES_ESTUDIO as any)[PANEL_ESTUDIO_DEFECTO];
  const avisos: string[] = [];

  // Producción: un faldón por llamada a PVGIS, las repetidas de la caché.
  // deno-lint-ignore no-explicit-any
  const rend: Record<string, any> = {};
  // deno-lint-ignore no-explicit-any
  const sol = tablaSol(sb, e.lat, e.lng);
  // deno-lint-ignore no-explicit-any
  await Promise.all(e.faldones.filter((f: any) => f.n > 0).map(async (f: any) => { rend[f.id] = await rendimiento(sb, e.lat, e.lng, f.inclinacion, f.azimut, !!e.eco, sol); }));
  const produccion = esProduccion(e.faldones, panel, rend);
  if (!produccion.completa) avisos.push('PVGIS no ha contestado para algún faldón y la tabla de sol guardada no cubre este punto: la producción está incompleta. Vuelve a calcular en un momento.');
  else if (produccion.origen === 'tabla') avisos.push('PVGIS no contesta ahora: la producción sale de la tabla de sol guardada (datos de PVGIS del punto más cercano, a ' + String(produccion.tabla_km).replace('.', ',') + ' km). Es una aproximación: vuelve a calcular cuando PVGIS conteste para tener la de este tejado exacto.');

  // Consumo y ahorro: solo si la app manda el consumo del cliente.
  // deno-lint-ignore no-explicit-any
  let balance: any = null, ahorro: any = null;
  if (e.eco && produccion.completa) {
    const { data: perfil } = await sb.from('perfiles_consumo').select('clave, nombre, anio, fuente, coef').eq('clave', e.eco.perfil).maybeSingle();
    const cons = perfil ? esConsumoHorario(perfil.coef, e.eco.consumo, e.eco.mensual) : null;
    const prod = esProduccionHoraria(e.faldones, panel, rend, ES_ANIO_METEO);
    if (!cons) avisos.push('No está cargado el perfil de consumo de la tarifa ' + e.eco.perfil + ': no se puede calcular el autoconsumo.');
    else if (!prod) avisos.push('PVGIS no ha dado la producción hora a hora de algún faldón: el autoconsumo y el ahorro se quedan sin calcular. Vuelve a calcular en un momento.');
    else {
      // deno-lint-ignore no-explicit-any
      const horasDeTabla = Object.values(rend).some((x: any) => x && x.horas_de === 'tabla');
      balance = Object.assign(esBalance(prod, cons, e.eco.bateria), {
        consumo: Math.round(e.eco.consumo), con_meses: !!e.eco.mensual, perfil: perfil.clave, perfil_nombre: perfil.nombre, perfil_anio: perfil.anio, perfil_fuente: perfil.fuente,
        anio_meteo: ES_ANIO_METEO, bateria: e.eco.bateria, bateria_rendimiento: ES_BAT_RENDIMIENTO, horas_de: horasDeTabla ? 'tabla' : 'pvgis',
      });
      // Sin precio del kWh escrito, el del presupuestador: que el ahorro salga siempre (la respuesta dice cuál se ha usado).
      const precioRef = e.eco.precio > 0 ? 0 : Number((await datosEconomia(sb)).precio_kwh_motor) || 0;
      ahorro = esAhorro(balance, e.eco, precioRef);
      if (!ahorro) avisos.push('Falta el precio del kWh: sin él no se puede poner el ahorro en euros.');
    }
  }

  // deno-lint-ignore no-explicit-any
  const candidatos = esCandidatos(e.faldones, panel, INVERSORES_ESTUDIO as any, { fases: e.fases, marca: e.marca }, ES_TEMPERATURAS);
  // deno-lint-ignore no-explicit-any
  const inv = e.inversor ? (INVERSORES_ESTUDIO as any[]).find((i) => i.clave === e.inversor) : null;
  const reparto = !inv ? null : inv.tipo === 'micro' ? esRepartoMicro(e.faldones, panel, inv, ES_TEMPERATURAS, e.fases) : esReparto(e.faldones, panel, inv, ES_TEMPERATURAS);
  if (e.inversor && !inv) avisos.push('Ese inversor ya no está en la lista: elige otro.');

  return json({
    panel, temperaturas: ES_TEMPERATURAS, perdidas_pct: ES_PERDIDAS_PCT, produccion, candidatos,
    inversor: inv ? { clave: inv.clave, nombre: inv.nombre, marca: inv.marca, tipo: inv.tipo || 'string', kw: inv.tipo === 'micro' ? reparto!.kw_ca : inv.kw, fases: inv.tipo === 'micro' ? reparto!.fases : inv.fases,
      hibrido: !!inv.hibrido, ref: (inv.refs || [])[0] || null,
      vdc_max: inv.vdc_max, v_mpp_min: inv.v_mpp_min, v_mpp_max: inv.v_mpp_max, v_arranque: inv.v_arranque, wp_max: inv.wp_max || null,
      va: inv.va || null, p_dc_max: inv.p_dc_max || null, idc_max: inv.idc_max || null, isc_modulo: inv.isc_modulo || null, i_ca: inv.i_ca || null, fuente: inv.fuente } : null,
    reparto, balance, ahorro, avisos,
  });
}

Deno.serve(async (req) => {
  try { return await atender(req); } catch (err) {
    console.error('estudio-solar', err);
    return json({ error: 'Fallo del programa en el servidor (estudio-solar): ' + String((err as Error)?.message || err).slice(0, 200) }, 500);
  }
});
