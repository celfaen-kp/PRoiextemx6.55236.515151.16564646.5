#!/usr/bin/env python3
"""Junta la Edge Function `presupuestar` en UN archivo para pegarlo en el editor
de Supabase, que no admite los import de ./formulas.js, ./cadena.js y ./motor.js.

  python3 herramientas/empaquetar-presupuestar.py
  → subir-a-supabase/presupuestar/index.ts  (todo dentro, mismo código)

El código fuente sigue siendo el de supabase/functions/presupuestar/; esto
solo quita los import/export entre módulos y los pega en orden."""
import os, re
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = os.path.join(RAIZ, 'supabase', 'functions', 'presupuestar')
def modulo(nombre):
    s = open(os.path.join(F, nombre), encoding='utf-8').read()
    s = re.sub(r'^import .*$', '', s, flags=re.M)
    s = re.sub(r'^export \{[^}]*\};?\s*$', '', s, flags=re.M)
    s = re.sub(r'^export ', '', s, flags=re.M)
    return f"\n// ===== {nombre} (empaquetado) =====\n" + s
idx = open(os.path.join(F, 'index.ts'), encoding='utf-8').read()
idx = re.sub(r"^import \{[^}]*\} from '\./[a-z]+\.js';\s*$", '', idx, flags=re.M)
cab = "// EMPAQUETADO por herramientas/empaquetar-presupuestar.py: no editar aquí,\n// editar supabase/functions/presupuestar/ y volver a empaquetar.\n"
out = os.path.join(RAIZ, 'subir-a-supabase', 'presupuestar')
os.makedirs(out, exist_ok=True)
# El orden importa solo para leerlo; los módulos se usan al atender la petición.
MODULOS = ('formulas.js', 'cadena.js', 'motor.js', 'fv.js', 'hibrido.js', 'aislada.js', 'aero.js', 'aire.js', 'precios.js', 'acompanan.js')
for f in MODULOS:
    p = os.path.join(out, f)
    if os.path.exists(p): os.remove(p)
junto = cab + ''.join(modulo(f) for f in MODULOS) + '\n' + idx

# Comprobación (3-12-2026): la V35.6 añadió aislada.js y no se puso en esta lista;
# la función subió sin el módulo y cada cálculo de fotovoltaica daba
# «ReferenceError: esAislada is not defined». El arranque (401 sin sesión) no lo
# ve, porque el fallo está dentro de la petición. Ahora: todo módulo local que se
# importa tiene que estar en MODULOS y todo nombre importado tiene que existir en
# el archivo empaquetado; si no, no se escribe nada y el despliegue se para.
faltan = []
for origen in ('index.ts',) + MODULOS:
    texto = open(os.path.join(F, origen), encoding='utf-8').read()
    for m in re.finditer(r"^import\s*\{([^}]*)\}\s*from\s*'\./([A-Za-z0-9_-]+\.js)'", texto, flags=re.M):
        nombres, mod = m.group(1), m.group(2)
        if mod not in MODULOS:
            faltan.append(f"{origen} importa ./{mod}, que no está en MODULOS")
            continue
        for n in nombres.split(','):
            n = n.strip().split(' as ')[0].strip()
            if n and not re.search(r'^(?:async\s+)?(?:function\*?|const|let|var|class)\s+' + re.escape(n) + r'\b', junto, flags=re.M):
                faltan.append(f"{origen} importa «{n}» de ./{mod} y no está en el empaquetado")
    for m in re.finditer(r"^import\s+(?!\{)[^'\n]*'\./([A-Za-z0-9_-]+\.js)'", texto, flags=re.M):
        faltan.append(f"{origen}: import de ./{m.group(1)} con una forma que el empaquetador no entiende")
if faltan:
    import sys
    print('NO SE EMPAQUETA:\n  ' + '\n  '.join(faltan), file=sys.stderr)
    sys.exit(1)
open(os.path.join(out, 'index.ts'), 'w', encoding='utf-8').write(junto)
print('subir-a-supabase/presupuestar/index.ts listo')
