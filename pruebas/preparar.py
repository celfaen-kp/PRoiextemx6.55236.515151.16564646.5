#!/usr/bin/env python3
"""Saca el módulo de la app y sus dependencias en una forma que jsc pueda cargar.

El navegador usa módulos ES (import/export). jsc, tal como lo trae macOS, no.
Aquí se quitan los import/export y se dejan las piezas como variables sueltas.
"""
import re, pathlib, sys

BASE = pathlib.Path(__file__).resolve().parent.parent
FUERA = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/sysefen-pruebas')
FUERA.mkdir(parents=True, exist_ok=True)

def sin_modulos(ruta):
    s = (BASE / ruta).read_text()
    s = re.sub(r"^export default [\s\S]*?\n};\n", "", s, flags=re.M)
    s = re.sub(r"^export ", "", s, flags=re.M)
    s = re.sub(r"^import .*$", "", s, flags=re.M)
    return s

# La app: los import se cambian por las piezas ya preparadas.
html = (BASE / 'index.html').read_text()
app = re.search(r'<script type="module">(.*?)</script>', html, re.S).group(1)
app = re.sub(r"^import \{ supabase \}.*$", "var supabase = {};", app, flags=re.M)
app = re.sub(r"^import \* as (\w+) from '\./([\w.-]+)';$", r"var \1 = MODULOS['\2'];", app, flags=re.M)
(FUERA / 'app.js').write_text(app)

# Los esquemas y el formulario se cargan de verdad; del resto basta un hueco.
piezas = [
    "var nada = function () { return Promise.resolve(); };\n"
    "var falso = new Proxy({}, { get: function () { return nada; } });\n"
    "globalThis.MODULOS = {\n"
    "  'supabase-auth.js': new Proxy({ CUENTAS: {} }, { get: function (t, k) { return k in t ? t[k] : nada; } }),\n"
    "  'supabase-db.js': falso,\n"
    "  'visitas-db.js': falso,\n"
    "};\n",
    "(function(){\n" + sin_modulos('visitas-schemas.js') +
    "\nMODULOS['visitas-schemas.js'] = { VERSION: VERSION, CATEGORIAS: CATEGORIAS, COMUN: COMUN,"
    " ESQUEMAS: ESQUEMAS, etiqueta: etiqueta, proponer: proponer, loQueFalta: loQueFalta };\n})();\n",
    "(function(){\n" + sin_modulos('presu-idiomas.js') +
    "\nMODULOS['presu-idiomas.js'] = { IDIOMAS: IDIOMAS, LOCALES: LOCALES, PDF: PDF, idiomaValido: idiomaValido, eurIdioma: eurIdioma,"
    " fechaIdioma: fechaIdioma, fechaLargaIdioma: fechaLargaIdioma, categoriaIdioma: categoriaIdioma, unidadIdioma: unidadIdioma,"
    " textosPDF: textosPDF, rellena: rellena, nombreIdioma: nombreIdioma };\n})();\n",
    "(function(){\n" + sin_modulos('visitas-schemas.js') + "\n" + sin_modulos('visitas-form.js') +
    "\nMODULOS['visitas-form.js'] = { resumenHTML: resumenHTML, resumenTexto: resumenTexto,"
    " resumenFilas: resumenFilas, fichaHTML: fichaHTML, seccionHTML: seccionHTML, manejar: manejar };\n})();\n",
]
# El estudio solar (estudio-solar.js): se carga entero y se exporta todo lo que el módulo exporta.
_es = (BASE / 'estudio-solar.js').read_text() if (BASE / 'estudio-solar.js').exists() else ''
_nombres = sorted(set(re.findall(r"^export (?:async )?(?:function|const|let) (\w+)", _es, flags=re.M)))
piezas.append("(function(){\n" + sin_modulos('estudio-solar.js') + "\nMODULOS['estudio-solar.js'] = { "
    + ', '.join(n + ': ' + n for n in _nombres) + " };\n})();\n" if _es else '')
(FUERA / 'modulos.js').write_text(''.join(piezas))

# Y las piezas sueltas, por si una prueba quiere mirarlas sin la app entera.
for f in ('supabase-db.js', 'supabase-auth.js', 'visitas-db.js', 'supabase/functions/presupuestar/cadena.js'):
    (FUERA / pathlib.Path(f).name).write_text(sin_modulos(f))

# Las piezas del motor de presupuestos (módulos ES sin dependencias).
for f in ('cadena.js', 'formulas.js', 'motor.js', 'fv.js', 'hibrido.js', 'aislada.js', 'aero.js', 'aire.js', 'precios.js', 'acompanan.js'):
    ruta = BASE / 'supabase' / 'functions' / 'presupuestar' / f
    if ruta.exists():
        t = re.sub(r"^export ", "", ruta.read_text(), flags=re.M)
        # Las piezas se cargan una detrás de otra con load(), así que los nombres
        # ya están a mano: los import sobran y jsc no los entiende.
        t = re.sub(r"^import .*?;\n", "", t, flags=re.M)
        (FUERA / f).write_text(t)

# Los strings y la producción del estudio solar (función estudio-solar): JavaScript plano entre dos marcas.
ruta = BASE / 'supabase' / 'functions' / 'estudio-solar' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio.*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    (FUERA / 'estudio-servidor.js').write_text('var ESTUDIO = (function () {\n' + (m.group(1) if m else '')
        + '\nreturn { TEMPERATURAS: ES_TEMPERATURAS, PERDIDAS: ES_PERDIDAS_PCT, PANELES: PANELES_ESTUDIO, PANEL_DEFECTO: PANEL_ESTUDIO_DEFECTO,'
        + ' INVERSORES: INVERSORES_ESTUDIO, extremos: esPanelExtremos, limites: esLimites, mejorGrupo: esMejorGrupo, reparto: esReparto, repartoMicro: esRepartoMicro, entradaEco: esEntradaEco, verano: esVerano, horaOficial: esHoraOficial, produccionHoraria: esProduccionHoraria, consumoHorario: esConsumoHorario, balance: esBalance, ahorro: esAhorro, MES_DE_HORA: ES_MES_DE_HORA, BAT_RENDIMIENTO: ES_BAT_RENDIMIENTO, ANIOS_AHORRO: ES_ANIOS_AHORRO,'
        + ' candidatos: esCandidatos, entrada: esEntrada, pvgisClave: esPvgisClave, pvgisUrl: esPvgisUrl, pvgisLeer: esPvgisLeer, produccion: esProduccion,'
        + ' solKm: esSolKm, solCercano: esSolCercano, solInterpolar: esSolInterpolar, solPerdidas: esSolPerdidas, solPosicion: esSolPosicion, solHorario: esSolHorario, SOL_KM_MAX: ES_SOL_KM_MAX, precioRef: esPrecioRef };\n})();\n')
    (FUERA / 'estudio-servidor.ts').write_text(ruta.read_text())

# El asistente de la oficina (función asistente): su lógica es JavaScript llano entre dos marcas.
ruta = BASE / 'supabase' / 'functions' / 'asistente' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio \(asistente\).*?\n(.*?)// --- PURO: fin \(asistente\)", ruta.read_text(), re.S)
    cuerpo = m.group(1) if m else ''
    nombres = sorted(set(re.findall(r"^(?:const|async function|function) (as[A-Z]\w*|ASIS_\w+|AS_\w+)", cuerpo, re.M)))
    (FUERA / 'asistente-servidor.js').write_text('var ASIS = (function () {\n' + cuerpo + '\nreturn { ' + ', '.join(nombres) + ' };\n})();\n')
    (FUERA / 'asistente-servidor.ts').write_text(ruta.read_text())

# La reserva de visita por enlace (funciones reserva-visita y crear-enlace-reserva,
# sql/etapa149): el cálculo de huecos y lo que se revisa de lo que llega.
ruta = BASE / 'supabase' / 'functions' / 'reserva-visita' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio.*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    (FUERA / 'reserva-visita.js').write_text('var RESERVA = (function () {\n' + (m.group(1) if m else '')
        + '\nreturn { DEFECTO: RES_DEFECTO, config: resConfig, minutos: resMinutos, hhmm: resHHMM, desfase: resDesfaseMin, instante: resInstante,'
        + ' diaDe: resDiaDe, minDe: resMinDe, huecos: resHuecos, categorias: resCategorias, nombrePila: resNombrePila, entrada: resEntrada, nota: resNota, bitacora: resBitacora };\n})();\n')
    (FUERA / 'reserva-visita.ts').write_text(ruta.read_text())
ruta = BASE / 'supabase' / 'functions' / 'crear-enlace-reserva' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio.*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    (FUERA / 'crear-enlace-reserva.js').write_text('var ENLACE = (function () {\n' + (m.group(1) if m else '')
        + '\nreturn { preparar: enlPreparar, base: enlBase, url: enlUrl };\n})();\n')
    (FUERA / 'crear-enlace-reserva.ts').write_text(ruta.read_text())
for origen, destino in [('supabase/functions/agentes-leer/index.ts', 'agentes-leer.ts'), ('sql/etapa149_reserva_visita.sql', 'etapa149.sql'), ('sitio-firma/reservar/index.html', 'reservar.html')]:
    if (BASE / origen).exists():
        (FUERA / destino).write_text((BASE / origen).read_text())

print('preparado en', FUERA)

# La parte de `crear-lead` que revisa lo que mandan los agentes (JavaScript
# plano entre dos marcas), para probarla sin Deno ni red.
ruta = BASE / 'supabase' / 'functions' / 'crear-lead' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio.*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    # Dentro de una función: sus nombres (esCorreo, texto…) no chocan con los de la app.
    (FUERA / 'crear-lead.js').write_text('var LEAD = (function () {\n' + (m.group(1) if m else '')
        + '\nreturn { FUENTES: FUENTES, preparar: preparar, motivoDe: motivoDe, crmDe: crmDe, embudoDe: embudoDe };\n})();\n')
    (FUERA / 'crear-lead.ts').write_text(ruta.read_text())

# La parte de `teamleader-leads` que decide si un contacto del CRM es una ficha
# que ya estaba en la app, y qué se manda al CRM para crear un lead.
ruta = BASE / 'supabase' / 'functions' / 'teamleader-leads' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio.*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    (FUERA / 'leads-teamleader.js').write_text('var LEADS_TL = (function () {\n' + (m.group(1) if m else '')
        + '\nreturn { telClave: telClave, fichaSinAlta: fichaSinAlta, altaCRM: altaCRM, MAX_ALTAS: MAX_ALTAS, DIAS_REINTENTO: DIAS_REINTENTO, oportunidadCRM: oportunidadCRM, cuerpoOportunidad: cuerpoOportunidad, usuarioCRM: usuarioCRM, MAX_OPORTUNIDADES: MAX_OPORTUNIDADES };\n})();\n')
    (FUERA / 'teamleader-leads.ts').write_text(ruta.read_text())

# El número del presupuesto (teamleader-presupuesto): del nombre de la oferta en
# Teamleader o de la referencia de su oportunidad. Se le quitan los tipos.
ruta = BASE / 'supabase' / 'functions' / 'teamleader-presupuesto' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio \(número de la oferta\).*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    t = re.sub(r": (any\[\]|any|number|string)(?![\w\[])", "", m.group(1) if m else '')
    (FUERA / 'numero-presupuesto.js').write_text('var NUMERO = (function () {\n' + t
        + '\nreturn { numeroDeNombre: numeroDeNombre, numerosDeOportunidad: numerosDeOportunidad, ofertaParaTl: ofertaParaTl, tlAntesDelDescuento: tlAntesDelDescuento, tlPct: tlPct, cambiosDeTl: cambiosDeTl, tlTotalDeLinea: tlTotalDeLinea, tlComoSeManda: tlComoSeManda };\n})();\n')


# Los adjuntos extra del correo del presupuesto (4-12-2026): lo que comprueba la función antes de mandarlos.
ruta = BASE / 'supabase' / 'functions' / 'presupuesto-cliente' / 'index.ts'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio \(adjuntos extra\).*?\n(.*?)// --- PURO: fin \(adjuntos extra\)", ruta.read_text(), re.S)
    t = re.sub(r": any\b", "", m.group(1) if m else '')
    (FUERA / 'adjuntos-extra.js').write_text('var ADJUNTOS = (function () {\n' + t
        + '\nreturn { MAX: EXTRA_MAX, BYTES: EXTRA_BYTES, TIPOS: EXTRA_TIPOS, extrasDelCorreo: extrasDelCorreo };\n})();\n')


# La página donde el cliente ve el presupuesto (y su copia para firma.sysefen.es) y la
# función que la atiende, para comprobar que van a la par (24-11-2026).
for origen, destino in (('firmar.html', 'firmar.html'), ('sitio-firma/index.html', 'sitio-firma.html'),
                        ('supabase/functions/presupuesto-cliente/index.ts', 'presupuesto-cliente.ts'),
                        ('supabase/functions/recordatorio-citas/index.ts', 'recordatorio-citas.ts'),
                        # El idioma de la cita (23-12-2026): el calendario del cliente y la columna.
                        ('supabase/functions/cita-ics/index.ts', 'cita-ics.ts'),
                        ('sql/etapa156_idioma_de_la_cita.sql', 'etapa156.sql'),
                        # Correo a clientes por fases (23-12-2026).
                        ('supabase/functions/correo-clientes/index.ts', 'correo-clientes.ts'),
                        ('sql/etapa157_correo_a_clientes.sql', 'etapa157.sql'),
                        # La tabla de sol del estudio solar (23-12-2026).
                        ('sql/etapa158_tabla_de_sol.sql', 'etapa158.sql'),
                        # De quién salen los correos al cliente (18-12-2026).
                        ('supabase/functions/teamleader-factura/index.ts', 'teamleader-factura.ts'),
                        ('supabase/functions/correo-visita/index.ts', 'correo-visita.ts'),
                        # La versión publicada y el service worker, para comprobar que van a la par (1-12-2026).
                        ('version.json', 'version.json'), ('sw.js', 'sw.js'),
                        ('sql/etapa133_cierre_automatico_fichajes.sql', 'etapa133.sql'),
                        # El certificado médico de la planilla (4-12-2026): sus permisos se comprueban en el SQL.
                        ('sql/etapa143_justificantes.sql', 'etapa143.sql')):
    if (BASE / origen).exists():
        (FUERA / destino).write_text((BASE / origen).read_text())

# Lo que deja «en limpio» lo que se escribe al buscar en el catálogo (visitas-db.js,
# sql/etapa138): JavaScript plano entre dos marcas.
ruta = BASE / 'visitas-db.js'
if ruta.exists():
    m = re.search(r"// --- PURO: inicio.*?\n(.*?)// --- PURO: fin", ruta.read_text(), re.S)
    (FUERA / 'busqueda.js').write_text('var BUSQUEDA = (function () {\n' + re.sub(r"^export ", "", m.group(1) if m else '', flags=re.M)
        + '\nreturn { claveBusqueda: claveBusqueda, palabrasBusqueda: palabrasBusqueda };\n})();\n')
