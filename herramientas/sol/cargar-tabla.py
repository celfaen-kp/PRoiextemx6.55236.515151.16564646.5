#!/usr/bin/env python3
"""La tabla de sol del estudio solar (sql/etapa158): se baja de PVGIS y se sube a la base.

Enzo, 23-12-2026: «empieza por la tabla de sol». El estudio saca la producción de PVGIS, y cuando
PVGIS no contesta se quedaba sin ella. Esto guarda lo que PVGIS da en una rejilla de puntos de
Baleares, para que la función `estudio-solar` calcule con ello mientras tanto.

    python3 herramientas/sol/cargar-tabla.py comprobar     ¿contesta PVGIS?
    python3 herramientas/sol/cargar-tabla.py bajar         baja lo que falte (se puede cortar y seguir)
    python3 herramientas/sol/cargar-tabla.py subir         lo sube a la tabla sol_tabla
    python3 herramientas/sol/cargar-tabla.py validar 40    compara la tabla con PVGIS en 40 planos al azar

De cada punto de tierra: PVcalc en una rejilla de inclinaciones y orientaciones (kWh por kWp de cada
mes, con las pérdidas del estudio) y seriescalc en horizontal con sus componentes (directa y difusa
de cada hora de un año). Los puntos de mar, PVGIS los rechaza y se apuntan para no volver a pedirlos.
Lo bajado queda en subir-a-supabase/sol/ (fuera de git). No manda a PVGIS más que coordenadas de la rejilla.
"""
import argparse, datetime, json, math, pathlib, random, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

RAIZ = pathlib.Path(__file__).resolve().parents[2]
PVGIS = 'https://re.jrc.ec.europa.eu/api/v5_3/'
PERDIDAS = 14            # las del estudio (ES_PERDIDAS_PCT en la función)
ANIO = 2023              # el del balance hora a hora (ES_ANIO_METEO en la función)
INCS = [0, 10, 20, 30, 40, 50, 60, 75, 90]
AZS = list(range(-180, 180, 30))          # 0 = sur, 90 = oeste, -90 = este (como PVGIS)
# La rejilla: de Formentera a Menorca, cada 0,2° (unos 20 km).
LATS = [round(38.6 + 0.2 * i, 1) for i in range(8)]
LNGS = [round(1.2 + 0.2 * i, 1) for i in range(17)]
HILOS = 5


class Caido(Exception):
    pass


def pedir(base, ruta, intentos=4):
    """('ok', json) · ('mar', None) si PVGIS rechaza el punto · lanza Caido si no contesta con datos."""
    espera = 2
    for n in range(intentos):
        try:
            with urllib.request.urlopen(urllib.request.Request(base + ruta, headers={'User-Agent': 'tabla-de-sol/1'}), timeout=60) as r:
                cuerpo = r.read().decode('utf-8', 'replace')
            try:
                return 'ok', json.loads(cuerpo)
            except ValueError:
                raise Caido('PVGIS contesta con una página que no son datos (servicio parado o en mantenimiento).')
        except urllib.error.HTTPError as e:
            if e.code == 400:
                return 'mar', None
            if e.code not in (429, 500, 502, 503, 504, 529) or n == intentos - 1:
                raise Caido('PVGIS responde %d.' % e.code)
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            if n == intentos - 1:
                raise Caido('No se llega a PVGIS: %s' % e)
        time.sleep(espera)
        espera *= 2
    raise Caido('PVGIS no contesta.')


def ruta_plano(lat, lng, inc, az):
    return 'PVcalc?lat=%.3f&lon=%.3f&peakpower=1&loss=%d&angle=%d&aspect=%d&outputformat=json' % (lat, lng, PERDIDAS, inc, az)


def meses_de(j):
    filas = sorted(j['outputs']['monthly']['fixed'], key=lambda m: m['month'])
    if len(filas) != 12:
        raise Caido('PVGIS no ha dado los doce meses.')
    return [round(float(m['E_m']), 1) for m in filas]


def nombre(lat, lng):
    return '%.1f_%.1f' % (lat, lng)


def bajar_punto(base, lat, lng, carpeta):
    """Baja un punto entero. Devuelve 'hecho', 'mar' o 'estaba'."""
    f, mar = carpeta / (nombre(lat, lng) + '.json'), carpeta / (nombre(lat, lng) + '.mar')
    if f.exists() or mar.exists():
        return 'estaba'
    que, j0 = pedir(base, ruta_plano(lat, lng, 0, 0))
    if que == 'mar':
        mar.write_text('')
        return 'mar'
    mes = {'0_0': meses_de(j0)}
    planos = [(i, a) for i in INCS if i > 0 for a in AZS]

    def uno(p):
        q, j = pedir(base, ruta_plano(lat, lng, p[0], p[1]))
        if q != 'ok':
            raise Caido('PVGIS ha rechazado un plano de un punto que sí había aceptado.')
        return '%d_%d' % p, meses_de(j)

    with ThreadPoolExecutor(HILOS) as ex:
        for k, v in ex.map(uno, planos):
            mes[k] = v
    q, js = pedir(base, 'seriescalc?lat=%.3f&lon=%.3f&startyear=%d&endyear=%d&components=1&angle=0&aspect=0&outputformat=json' % (lat, lng, ANIO, ANIO))
    horas = js['outputs']['hourly'] if q == 'ok' else []
    if len(horas) != 8760 or 'Gb(i)' not in horas[0] or 'Gd(i)' not in horas[0]:
        raise Caido('La serie hora a hora no viene entera o no trae las componentes (%d horas).' % len(horas))
    base_meteo = ((j0.get('inputs') or {}).get('meteo_data') or {}).get('radiation_db') or 'no lo dice'
    f.write_text(json.dumps({
        'punto': nombre(lat, lng), 'lat': lat, 'lng': lng, 'perdidas_pct': PERDIDAS,
        'planos': {'inc': INCS, 'az': AZS, 'mes': mes},
        'anio': ANIO, 'minuto': int(str(horas[0]['time'])[-2:]),
        'directa': [round(float(h['Gb(i)'])) for h in horas], 'difusa': [round(float(h['Gd(i)'])) for h in horas],
        'fuente': 'PVGIS 5.3 (JRC, Comisión Europea), base de radiación %s: PVcalc con pérdidas del %d %% y seriescalc de %d. Bajado el %s.'
                  % (base_meteo, PERDIDAS, ANIO, datetime.date.today().isoformat()),
    }))
    return 'hecho'


def interpolar(planos, inc, az):
    """La misma cuenta que esSolInterpolar de la función, para validar."""
    I, A, M = sorted(planos['inc']), sorted(planos['az']), planos['mes']
    leer = lambda i, a: M.get('%d_%d' % (i, a)) or (M.get('0_0') if i == 0 else None)
    x = min(max(inc, I[0]), I[-1])
    i1 = max(k for k in range(len(I)) if I[k] <= x)
    i2 = min(len(I) - 1, i1 + 1) if I[i1] < x else i1
    ti = 0 if i2 == i1 else (x - I[i1]) / (I[i2] - I[i1])
    z = (az - A[0]) % 360 + A[0]
    a1 = max(k for k in range(len(A)) if A[k] <= z)
    a2 = (a1 + 1) % len(A)
    ancho = A[0] + 360 - A[a1] if a2 == 0 else A[a2] - A[a1]
    ta = (z - A[a1]) / ancho if ancho > 0 else 0
    q = [leer(I[i1], A[a1]), leer(I[i1], A[a2]), leer(I[i2], A[a1]), leer(I[i2], A[a2])]
    return sum((q[0][m] * (1 - ta) + q[1][m] * ta) * (1 - ti) + (q[2][m] * (1 - ta) + q[3][m] * ta) * ti for m in range(12))


def km(a, b, c, d):
    k = math.pi / 180
    return 6371 * math.hypot((d - b) * k * math.cos((a + c) / 2 * k), (c - a) * k)


def main():
    ap = argparse.ArgumentParser(description='Tabla de sol del estudio solar')
    ap.add_argument('orden', choices=['comprobar', 'bajar', 'subir', 'validar'])
    ap.add_argument('cuantos', nargs='?', type=int, default=30)
    ap.add_argument('--carpeta', default=str(RAIZ / 'subir-a-supabase' / 'sol'))
    ap.add_argument('--pvgis', default=PVGIS)
    ap.add_argument('--sin-subir', action='store_true', help='con «subir»: solo escribe los .sql')
    a = ap.parse_args()
    carpeta = pathlib.Path(a.carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    try:
        if a.orden == 'comprobar':
            q, j = pedir(a.pvgis, ruta_plano(39.6, 2.8, 30, 0), intentos=1)
            print('PVGIS contesta: %s kWh por kWp al año en el centro de Mallorca, a 30° y al sur.' % j['outputs']['totals']['fixed']['E_y'] if q == 'ok' else 'PVGIS rechaza el punto de prueba.')
        elif a.orden == 'bajar':
            cuenta = {'hecho': 0, 'mar': 0, 'estaba': 0}
            for lat in LATS:
                for lng in LNGS:
                    r = bajar_punto(a.pvgis, lat, lng, carpeta)
                    cuenta[r] += 1
                    if r == 'hecho':
                        print('  %s bajado' % nombre(lat, lng), flush=True)
            print('Puntos bajados ahora: %(hecho)d · de mar: %(mar)d · ya estaban o ya se sabía: %(estaba)d' % cuenta)
            print('En %s hay %d puntos de tierra.' % (carpeta, len(list(carpeta.glob('*.json')))))
        elif a.orden == 'subir':
            puntos = sorted(carpeta.glob('*.json'))
            if not puntos:
                sys.exit('No hay nada bajado en %s: primero «bajar».' % carpeta)
            lit = lambda v: '$j$' + json.dumps(v, ensure_ascii=False) + '$j$::jsonb'
            txt = lambda s: "'" + str(s).replace("'", "''") + "'"
            for f in puntos:
                d = json.loads(f.read_text())
                sql = ('insert into public.sol_tabla (punto, lat, lng, perdidas_pct, planos, anio, minuto, directa, difusa, fuente, cargado_at) values ('
                       + ', '.join([txt(d['punto']), repr(d['lat']), repr(d['lng']), repr(d['perdidas_pct']), lit(d['planos']), repr(d['anio']), repr(d['minuto']), lit(d['directa']), lit(d['difusa']), txt(d['fuente']), 'now()'])
                       + ') on conflict (punto) do update set lat = excluded.lat, lng = excluded.lng, perdidas_pct = excluded.perdidas_pct, planos = excluded.planos, anio = excluded.anio, '
                         'minuto = excluded.minuto, directa = excluded.directa, difusa = excluded.difusa, fuente = excluded.fuente, cargado_at = now();\n')
                s = f.with_suffix('.sql')
                s.write_text(sql)
                if a.sin_subir:
                    continue
                r = subprocess.run([str(RAIZ / 'herramientas' / 'supabase-sql.sh'), str(s)], capture_output=True, text=True)
                print('  %s: %s' % (d['punto'], (r.stdout.strip().splitlines() or ['sin respuesta'])[0][:60]), flush=True)
                if r.returncode != 0 or not r.stdout.startswith('OK'):
                    sys.exit('No se ha podido subir %s. Se para aquí.' % d['punto'])
            print('%d puntos %s.' % (len(puntos), 'escritos en .sql' if a.sin_subir else 'subidos a sol_tabla'))
        else:
            puntos = [json.loads(f.read_text()) for f in sorted(carpeta.glob('*.json'))]
            if not puntos:
                sys.exit('No hay nada bajado en %s.' % carpeta)
            azar, errores = random.Random(158), []
            while len(errores) < a.cuantos:
                p = azar.choice(puntos)
                lat, lng = p['lat'] + azar.uniform(-0.09, 0.09), p['lng'] + azar.uniform(-0.09, 0.09)
                inc, az = azar.choice([0, 5, 15, 25, 30, 35, 45]), azar.randrange(-180, 180, 5)
                q, j = pedir(a.pvgis, ruta_plano(lat, lng, inc, az))
                if q != 'ok':
                    continue
                cerca = min(puntos, key=lambda x: km(lat, lng, x['lat'], x['lng']))
                real, tabla = float(j['outputs']['totals']['fixed']['E_y']), interpolar(cerca['planos'], inc, az)
                errores.append((abs(tabla - real) / real * 100, inc, az, round(km(lat, lng, cerca['lat'], cerca['lng'])), round(real), round(tabla)))
            errores.sort()
            print('Diferencia de la tabla con PVGIS en %d planos al azar (kWh por kWp al año):' % len(errores))
            print('  media %.1f %% · mediana %.1f %% · la mayor %.1f %%' % (sum(e[0] for e in errores) / len(errores), errores[len(errores) // 2][0], errores[-1][0]))
            for e in errores[-5:]:
                print('  %.1f %% · %d° de inclinación, azimut %d°, punto a %d km: PVGIS %d, tabla %d' % e)
    except Caido as e:
        sys.exit('PVGIS no está disponible: %s Lo bajado hasta ahora se conserva; vuelve a lanzarlo más tarde.' % e)


if __name__ == '__main__':
    main()
