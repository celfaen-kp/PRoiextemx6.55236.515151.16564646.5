# Logo de Sysefen con gorro de Papá Noel y nieve, para la cabecera del correo de Navidad.
# Uso: python gorro.py logo-trans.png salida.png [ancho_final]
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops

src, out = sys.argv[1], sys.argv[2]
ANCHO = int(sys.argv[3]) if len(sys.argv) > 3 else 480
SS = 2                      # se dibuja al doble y se reduce al final
ARRIBA = 170                # sitio que se añade por arriba para el gorro (en px del original)

logo = Image.open(src).convert('RGBA')
W0, H0 = logo.size
W, H = W0 * SS, (H0 + ARRIBA) * SS
base = Image.new('RGBA', (W, H), (0, 0, 0, 0))
base.alpha_composite(logo.resize((W0 * SS, H0 * SS), Image.LANCZOS), (0, ARRIBA * SS))
alfa = base.split()[3]
px = alfa.load()

NIEVE = (244, 250, 255, 255)
BORDE = (150, 186, 214, 255)
SOMBRA = (205, 226, 241, 255)
ROJO = (214, 38, 40, 255)
ROJO_O = (160, 22, 28, 255)
COPO = (140, 184, 219, 255)

def cubica(p0, p1, p2, p3, n=40):
    r = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        r.append((u**3*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t**3*p3[0],
                  u**3*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t**3*p3[1]))
    return r

# ---------- 1. nieve posada encima de las letras y del aro ----------
def nieve_posada(capa, x0, x1, grosor):
    """Sigue el borde de arriba de la tinta entre x0 y x1 (px del original) y le pone nieve donde es llano."""
    d = ImageDraw.Draw(capa)
    xs = range(x0 * SS, x1 * SS)
    tope = {}
    for x in xs:
        y = 0
        while y < H and px[x, y] < 110: y += 1
        tope[x] = y if y < H else None
    # tramos llanos: pendiente pequeña y sin saltos
    tramos, act = [], []
    paso = 6 * SS
    for x in xs:
        y = tope[x]; y2 = tope.get(x + paso)
        llano = y is not None and y2 is not None and abs(y2 - y) < paso * 0.75
        if llano: act.append(x)
        else:
            if len(act) > 26 * SS: tramos.append(act)
            act = []
    if len(act) > 26 * SS: tramos.append(act)
    for t in tramos:
        n = len(t); g = min(grosor, n / (5.5 * SS)) * SS
        arriba, abajo = [], []
        for i, x in enumerate(t):
            f = max(0.0, math.sin(math.pi * i / (n - 1))) ** 0.55          # se afina en las puntas
            ond = 1 + 0.16 * math.sin(i / (7.0 * SS)) + 0.08 * math.sin(i / (2.9 * SS) + 1)
            arriba.append((x, tope[x] - g * f * ond))
            abajo.append((x, tope[x] + 3 * SS * f))
        poli = arriba + abajo[::-1]
        d.polygon(poli, fill=NIEVE)
        d.line(arriba, fill=BORDE, width=max(2, int(2.2 * SS)), joint='curve')
        # una sombra azulada pegada a la letra, para que se vea sobre blanco
        som = [(x, y - 2.2 * SS) for x, y in abajo]
        d.line(som, fill=SOMBRA, width=int(3 * SS), joint='curve')

capa_nieve = Image.new('RGBA', (W, H), (0, 0, 0, 0))
nieve_posada(capa_nieve, 30, 372, 17)        # el aro, por la izquierda
nieve_posada(capa_nieve, 600, 775, 17)       # el trazo de arriba de la S
nieve_posada(capa_nieve, 790, 1448, 21)      # «ysefen»

# ---------- 2. el gorro ----------
CX, CY, GIRO = 512, 80 + ARRIBA, 33          # dónde se apoya en el aro y cuánto se ladea (grados)
ESC = 1.18
ca, sa = math.cos(math.radians(GIRO)), math.sin(math.radians(GIRO))
def L(p):   # del dibujo del gorro (x a la derecha, y hacia arriba) a la imagen
    x, y = p[0] * ESC, p[1] * ESC
    return ((CX + x * ca + y * sa) * SS, (CY + x * sa - y * ca) * SS)

capa_gorro = Image.new('RGBA', (W, H), (0, 0, 0, 0))
g = ImageDraw.Draw(capa_gorro)
cuerpo = (cubica((-100, 6), (-96, 120), (-40, 205), (52, 200))
          + cubica((52, 200), (116, 198), (176, 172), (194, 112))
          + cubica((168, 106), (156, 138), (132, 150), (102, 140))
          + cubica((102, 140), (104, 92), (104, 46), (100, 6)))
g.polygon([L(p) for p in cuerpo], fill=ROJO)
# el pliegue de la punta, más oscuro
pliegue = (cubica((102, 140), (132, 150), (156, 138), (168, 106))
           + cubica((194, 112), (180, 160), (140, 186), (96, 192))
           + cubica((96, 192), (106, 176), (106, 156), (102, 140)))
g.polygon([L(p) for p in pliegue], fill=ROJO_O)
g.line([L(p) for p in cuerpo] + [L(cuerpo[0])], fill=ROJO_O, width=int(2.5 * SS), joint='curve')

def borlas(centros, r, d):
    for (x, y, k) in centros:      # borde
        cx, cy = L((x, y)); rr = (r * k * ESC + 3.2) * SS
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=BORDE)
    for (x, y, k) in centros:      # relleno
        cx, cy = L((x, y)); rr = r * k * ESC * SS
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=NIEVE)

random.seed(7)
vuelta = [(-112 + i * 224 / 9, 2 + random.uniform(-3, 3), random.uniform(0.92, 1.1)) for i in range(10)]
borlas(vuelta, 30, g)
# sombra suave bajo la vuelta de piel
for (x, y, k) in vuelta:
    cx, cy = L((x, y - 12)); rr = 30 * k * ESC * SS * 0.72
    g.pieslice((cx - rr, cy - rr, cx + rr, cy + rr), GIRO + 20, GIRO + 160, fill=SOMBRA)
for (x, y, k) in vuelta:
    cx, cy = L((x, y + 3)); rr = 30 * k * ESC * SS * 0.8
    g.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=NIEVE)
# la borla de la punta
borlas([(180, 96, 1.0), (165, 86, 0.8), (195, 84, 0.8), (180, 74, 0.85)], 26, g)

# ---------- 3. copos cayendo ----------
capa_copos = Image.new('RGBA', (W, H), (0, 0, 0, 0))
c = ImageDraw.Draw(capa_copos)
ocupado = Image.alpha_composite(Image.alpha_composite(base, capa_nieve), capa_gorro).split()[3].filter(ImageFilter.MaxFilter(31))
oc = ocupado.load()
def libre(x, y, r):
    for dx, dy in ((0, 0), (r, 0), (-r, 0), (0, r), (0, -r)):
        xx, yy = int(x + dx), int(y + dy)
        if xx < 0 or yy < 0 or xx >= W or yy >= H or oc[xx, yy] > 20: return False
    return True
def copo(x, y, r):
    for k in range(3):
        a = math.radians(60 * k + 30)
        c.line((x - r * math.cos(a), y - r * math.sin(a), x + r * math.cos(a), y + r * math.sin(a)), fill=COPO, width=max(2, int(r / 4.2)))
        for s in (-1, 1):       # las ramitas
            bx, by = x + s * r * 0.62 * math.cos(a), y + s * r * 0.62 * math.sin(a)
            for da in (-55, 55):
                a2 = a + math.radians(da)
                c.line((bx, by, bx + s * r * 0.3 * math.cos(a2), by + s * r * 0.3 * math.sin(a2)), fill=COPO, width=max(2, int(r / 5.5)))
random.seed(23)
puestos = []
def lejos(x, y, d):
    return all((x - a) ** 2 + (y - b) ** 2 > d * d for a, b in puestos)
n = 0
while n < 7:                    # copos con forma
    x, y, r = random.uniform(0.02, 0.98) * W, random.uniform(0.03, 0.97) * H, random.uniform(15, 24) * SS
    if libre(x, y, r * 1.2) and lejos(x, y, 150 * SS): copo(x, y, r); puestos.append((x, y)); n += 1
n = 0
while n < 30:                   # puntos de nieve
    x, y, r = random.uniform(0.01, 0.99) * W, random.uniform(0.02, 0.98) * H, random.uniform(4, 9) * SS
    if libre(x, y, r * 1.6) and lejos(x, y, 46 * SS):
        c.ellipse((x - r, y - r, x + r, y + r), fill=COPO if n % 3 else SOMBRA, outline=COPO, width=SS)
        puestos.append((x, y)); n += 1

todo = Image.alpha_composite(base, capa_copos)
todo = Image.alpha_composite(todo, capa_nieve)
todo = Image.alpha_composite(todo, capa_gorro)
alto = round(ANCHO * todo.size[1] / todo.size[0])
todo.resize((ANCHO, alto), Image.LANCZOS).save(out, optimize=True)
print(out, ANCHO, alto)
