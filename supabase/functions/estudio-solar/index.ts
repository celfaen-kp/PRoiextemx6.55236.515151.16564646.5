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
  return { lat, lng, faldones, panel: String(b.panel || ''), inversor: b.inversor ? String(b.inversor) : null, fases, marca: b.marca ? String(b.marca) : null };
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
  let kwh = 0, falta = false;
  const mensual = new Array(12).fill(0);
  let conMeses = true;
  const lista = faldones.map((f) => {
    const kwp = f.n * panel.wp / 1000, r = rendimientos[f.id] || null;
    if (!r) { if (f.n) falta = true; return { id: f.id, nombre: f.nombre, n: f.n, kwp: esR(kwp, 2), azimut: f.azimut, inclinacion: f.inclinacion, kwh_kwp: null, kwh: null }; }
    kwh += kwp * r.kwh_kwp;
    if (r.mensual) r.mensual.forEach((m, i) => { mensual[i] += kwp * m; }); else if (f.n) conMeses = false;
    return { id: f.id, nombre: f.nombre, n: f.n, kwp: esR(kwp, 2), azimut: f.azimut, inclinacion: f.inclinacion, kwh_kwp: r.kwh_kwp, kwh: Math.round(kwp * r.kwh_kwp) };
  });
  const kwpTotal = faldones.reduce((s, f) => s + f.n * panel.wp / 1000, 0);
  return { faldones: lista, kwp: esR(kwpTotal, 2), kwh: falta ? null : Math.round(kwh), kwh_kwp: falta || !kwpTotal ? null : Math.round(kwh / kwpTotal),
    mensual: falta || !conMeses ? null : mensual.map((m) => Math.round(m)), completa: !falta };
}
// --- PURO: fin

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// deno-lint-ignore no-explicit-any
async function rendimiento(sb: any, lat: number, lng: number, inc: number, az: number): Promise<{ kwh_kwp: number; mensual: number[] | null } | null> {
  const clave = esPvgisClave(lat, lng, inc, az, ES_PERDIDAS_PCT);
  const { data: hay } = await sb.from('pvgis_cache').select('kwh_kwp, mensual').eq('clave', clave).maybeSingle();
  if (hay && Number(hay.kwh_kwp) > 0) return { kwh_kwp: Number(hay.kwh_kwp), mensual: hay.mensual || null };
  try {
    const ctl = new AbortController(), reloj = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(esPvgisUrl(lat, lng, inc, az, ES_PERDIDAS_PCT), { signal: ctl.signal });
    clearTimeout(reloj);
    if (!r.ok) return null;
    const leido = esPvgisLeer(await r.json());
    if (!leido) return null;
    await sb.from('pvgis_cache').upsert({ clave, lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)), inclinacion: inc, azimut: az, perdidas_pct: ES_PERDIDAS_PCT, kwh_kwp: leido.kwh_kwp, mensual: leido.mensual });
    return leido;
  } catch (_) { return null; }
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
      temperaturas: ES_TEMPERATURAS, perdidas_pct: ES_PERDIDAS_PCT,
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
  await Promise.all(e.faldones.filter((f: any) => f.n > 0).map(async (f: any) => { rend[f.id] = await rendimiento(sb, e.lat, e.lng, f.inclinacion, f.azimut); }));
  const produccion = esProduccion(e.faldones, panel, rend);
  if (!produccion.completa) avisos.push('PVGIS no ha contestado para algún faldón: la producción está incompleta. Vuelve a calcular en un momento.');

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
    reparto, avisos,
  });
}

Deno.serve(async (req) => {
  try { return await atender(req); } catch (err) {
    console.error('estudio-solar', err);
    return json({ error: 'Fallo del programa en el servidor (estudio-solar): ' + String((err as Error)?.message || err).slice(0, 200) }, 500);
  }
});
