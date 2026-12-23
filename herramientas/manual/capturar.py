#!/usr/bin/env python3
"""
Sysefen · Las capturas del manual de usuario

QUÉ HACE:
  Fotografía cada pantalla de la app, por tipo de usuario, con datos de
  mentira (escenas.js), y deja los PNG en manual/img/. De ahí los coge
  manual/index.html.

CÓMO:
  1. Copia index.html a una página de prueba que expone lo de dentro
     (`window.__m`) y carga escenas.js. Se borra al acabar.
  2. Levanta un servidor local y, con WebKit (el motor de Safari, viene con
     macOS), carga la página a tamaño de móvil, llama a la escena y saca la
     captura. No hace falta instalar nada.

USO:
  python3 herramientas/manual/capturar.py            todas
  python3 herramientas/manual/capturar.py jefe-hoy   solo esa (o varias)
  python3 herramientas/manual/capturar.py --oscuro --a=/tmp/oscuro
      todas con el tema oscuro, en otra carpeta: para repasar que se lee todo
      (las del manual son en claro). --sufijo=-oscuro añade eso al nombre.
"""
import os, re, subprocess, sys, json, time, socket

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AQUI = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(RAIZ, 'manual', 'img')
PUERTO = 8766
ANCHO, ALTO, ESCALA = 390, 844, 2
# Escenas que se fotografían a otro tamaño (ancho, alto, escala): las de ordenador.
TAMANOS = {'pres-correo-clientes': (390, 1500, 2), 'pres-agenda-comentarios': (390, 900, 2), 'pres-presu-cambios': (390, 900, 2), 'pres-margenes': (390, 1180, 2), 'pres-presu-solo-bateria': (390, 980, 2), 'pres-presu-solo-paneles': (390, 900, 2), 'pres-presu-cambiar-datos': (390, 900, 2), 'pres-presu-precios-al-dia': (390, 1000, 2), 'pres-tablero': (1280, 700, 1.5), 'pres-tablero-2': (1280, 700, 1.5), 'pres-informes-ancho': (1180, 1000, 1.5),
           'pres-estudio': (1280, 760, 1.5), 'pres-estudio-paneles': (1280, 760, 1.5), 'pres-estudio-strings': (1280, 760, 1.5), 'pres-estudio-3d': (1280, 760, 1.5), 'pres-estudio-ahorro': (1280, 760, 1.5), 'pres-estudio-graficos': (1280, 760, 1.5), 'pres-estudio-graf-ahorro': (1280, 760, 1.5), 'pres-estudio-consumo': (1280, 760, 1.5), 'pres-estudio-dos-aguas': (1280, 760, 1.5),
           'pres-agenda': (390, 900, 2), 'pres-agenda-tareas': (390, 900, 2), 'pres-presu-estudio': (390, 900, 2)}
# Escenas que esperan más antes de la foto (segundos): el estudio solar baja el mapa y la foto aérea de fuera.
ESPERAS = {'pres-estudio': 9, 'pres-estudio-paneles': 9, 'pres-estudio-strings': 9, 'pres-estudio-3d': 9, 'pres-estudio-ahorro': 9, 'pres-estudio-graficos': 9, 'pres-estudio-graf-ahorro': 9, 'pres-estudio-consumo': 9, 'pres-estudio-dos-aguas': 9}

SNAP = r'''
import WebKit
let a = CommandLine.arguments
let url = URL(string: a[1])!, out = a[2], escena = a[3]
let W = CGFloat(Double(a[4])!), H = CGFloat(Double(a[5])!), K = CGFloat(Double(a[6])!)
// Cuánto esperar tras poner la escena: las que bajan algo de fuera (el mapa del estudio solar) necesitan más.
let espera = a.count > 7 ? (Double(a[7]) ?? 0.9) : 0.9
let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: W, height: H), configuration: WKWebViewConfiguration())
var done = false
class D: NSObject, WKNavigationDelegate {
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
      w.evaluateJavaScript("window.__manual.escena('" + escena + "')") { _, e in
        if let e = e { print("fallo js:", e); done = true; return }
        DispatchQueue.main.asyncAfter(deadline: .now() + espera) {
          let c = WKSnapshotConfiguration(); c.rect = w.bounds; c.snapshotWidth = NSNumber(value: Double(W * K))
          w.takeSnapshot(with: c) { img, err in
            if let img = img, let t = img.tiffRepresentation, let b = NSBitmapImageRep(data: t), let png = b.representation(using: .png, properties: [:]) {
              try? png.write(to: URL(fileURLWithPath: out)); print("ok")
            } else { print("fallo", err ?? "") }
            done = true
          }
        }
      }
    }
  }
}
let d = D(); wv.navigationDelegate = d
wv.load(URLRequest(url: url))
let limite = Date(timeIntervalSinceNow: 25)
while !done && Date() < limite { RunLoop.main.run(mode: .default, before: Date(timeIntervalSinceNow: 0.1)) }
if !done { print("fallo: tiempo") }
'''


def pagina_prueba(oscuro=False):
    s = open(os.path.join(RAIZ, 'index.html'), encoding='utf-8').read()
    # El tema se fuerza aquí, sin tocar las escenas ni depender de lo que el
    # navegador de las capturas tenga guardado de otra pasada.
    tema = 'oscuro' if oscuro else 'claro'
    for viejo, nuevo in (("var t = localStorage.getItem('ch_tema');", "var t = '%s';" % tema),
                         ("const temaPref = () => {", "const temaPref = () => { return '%s';" % tema)):
        if viejo not in s:
            sys.exit('capturar.py: no encuentro en index.html: ' + viejo)
        s = s.replace(viejo, nuevo, 1)
    # El módulo del mapa, con sello de tiempo: el WebKit de las capturas guarda la copia anterior y la foto salía
    # con el código viejo. (Solo este: lo importa únicamente index.html; los demás se importan entre sí.)
    s = s.replace("from './estudio-solar.js'", "from './estudio-solar.js?t=%d'" % int(time.time()), 1)
    i = s.rfind('</script>')
    gancho = """
window.__m = { S, V, A, render, hojaHTML: () => sheet(), mgPreparar, agNuevoCliente, agNuevaCita, limpiarBorradorVisita, pdfDeImpresion,
  es: { estado: esEstado, recalcular: esRecalcular, firma: esFirma, firmaEco: esFirmaEco, modulo: estudio, faldonesDe: esFaldonesDe, presupuesto: esHacerPresupuesto },
  obraColumnas: (x) => { obraColumnas = x; }, empRows: (x) => { empRows = x; }, empIdPorNombre: (x) => { empIdPorNombre = x; }, nombrePorEmpId: (x) => { nombrePorEmpId = x; } };
"""
    s = s[:i] + gancho + s[i:]
    # sin service worker ni Turnstile ni sesión de Supabase: es una foto
    s = s.replace("if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {", "if (false) {")
    s = s.replace('restaurarSesion();', '/* sin sesión: manual */')
    # Como módulo: los módulos corren en orden y después de la app, que también
    # es un módulo. Como script normal corría antes y no encontraba window.__m.
    # Con un sello de tiempo: si no, el navegador reutiliza la copia vieja del archivo.
    # Sin animaciones: fuera de una ventana WebKit no las avanza y las hojas (que entran con un
    # fundido) se quedaban invisibles en la foto.
    s = s + '\n<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>'
    s = s + '\n<script type="module" src="herramientas/manual/escenas.js?t=' + str(int(time.time())) + '"></script>\n'
    return s


def puerto_libre(p):
    with socket.socket() as s:
        return s.connect_ex(('127.0.0.1', p)) != 0


def main():
    pedidas = [a for a in sys.argv[1:] if not a.startswith('--')]
    oscuro = '--oscuro' in sys.argv
    destino = next((a[4:] for a in sys.argv[1:] if a.startswith('--a=')), IMG)
    sufijo = next((a[9:] for a in sys.argv[1:] if a.startswith('--sufijo=')), '')
    os.makedirs(destino, exist_ok=True)
    prueba = os.path.join(RAIZ, 'zz-manual.html')
    open(prueba, 'w', encoding='utf-8').write(pagina_prueba(oscuro))
    swift = os.path.join(AQUI, 'snap.swift')
    open(swift, 'w').write(SNAP)
    # compilar una vez: correr `swift archivo.swift` 40 veces tarda minutos
    bin_ = os.path.join(AQUI, '.snap')
    r = subprocess.run(['swiftc', '-O', '-o', bin_, swift], capture_output=True, text=True)
    if r.returncode:
        sys.exit('No compila el capturador:\n' + r.stderr)
    servidor = None
    if puerto_libre(PUERTO):
        servidor = subprocess.Popen([sys.executable, '-m', 'http.server', str(PUERTO)], cwd=RAIZ,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(0.8)
    try:
        escenas = re.findall(r"^\s+'([a-z0-9-]+)': \(\) =>", open(os.path.join(AQUI, 'escenas.js'), encoding='utf-8').read(), flags=re.M)
        if pedidas:
            escenas = [e for e in escenas if e in pedidas]
        mal = []
        for e in escenas:
            out = os.path.join(destino, e + sufijo + '.png')
            ancho, alto, escala = TAMANOS.get(e, (ANCHO, ALTO, ESCALA))
            r = subprocess.run([bin_, f'http://localhost:{PUERTO}/zz-manual.html', out, e, str(ancho), str(alto), str(escala), str(ESPERAS.get(e, 0.9))],
                               capture_output=True, text=True, timeout=60)
            ok = 'ok' in r.stdout and 'fallo' not in r.stdout and os.path.exists(out)
            print(('  ✓ ' if ok else '  ✗ ') + e + ('' if ok else '  ' + (r.stdout + r.stderr).strip()[:200]))
            if not ok:
                mal.append(e)
        print(f'\n{len(escenas) - len(mal)} capturas en ' + (destino if destino != IMG else 'manual/img/') + (f' · {len(mal)} fallaron: {", ".join(mal)}' if mal else ''))
    finally:
        if servidor:
            servidor.terminate()
        for f in (prueba, swift, bin_):
            try:
                os.remove(f)
            except OSError:
                pass


if __name__ == '__main__':
    main()
