// =============================================================================
// Sysefen · La mascota del asistente (V38.3, Enzo, 21-12-2026)
//
// «Vamos a producción dentro de la app, en el asistente: que sea el muñequito
// del logotipo y que esté dentro del chat también.»
//
// Es el logo de Sysefen (el aro verde con la S) hecho muñeco en 3D: ojos y cejas
// encima, dos pies y, por brazos, dos cables de cargador con su pistola de
// carga en cada mano. Se dibuja con three.js (lo carga la app bajo demanda) en
// un lienzo de fondo transparente.
//
// ACCIONES (pose(estado, t) las define todas; al cambiar de una a otra se mezclan):
//   reposo       respira, parpadea, los cables cuelgan con su pistola de carga (Tipo 2) en cada mano
//   saludo       levanta una pistola y saluda
//   escribiendo  teclea con las dos pistolas en un teclado que aparece delante
//   pensando     mira arriba, se rasca junto al ojo y le saltan tres puntos encima
//   escuchando   se lleva una pistola al «oído», se inclina y salen ondas
//   curioso      se asoma a un lado y a otro, da un saltito y mira alrededor: pensado para verse
//                en pequeño (la barra «Pregunta o pide algo al asistente…» de la pantalla principal)
//
// La S está calcada del icono de la app (icon-512.png) y la cara del aro, con
// sus letras, es mascota-aro.png. Unidades: el radio de fuera del aro vale 1.
// Los colores del muñeco son fijos (los del logo): va siempre sobre un círculo
// claro, también con el tema oscuro, porque la S es negra.
// =============================================================================
(function () {
  'use strict';
  const DATOS = {"r": 0.6776, "ese": [{"fuera": [[1.2887, 0.559], [1.2708, 0.5828], [1.245, 0.6076], [1.2152, 0.6285], [1.1904, 0.6424], [1.1398, 0.6662], [1.0981, 0.6791], [1.0554, 0.689], [1.0256, 0.691], [1.0058, 0.695], [0.8846, 0.696], [0.837, 0.693], [0.832, 0.691], [0.7963, 0.691], [0.7764, 0.6861], [0.7546, 0.6861], [0.7268, 0.6811], [0.701, 0.6841], [0.6652, 0.6801], [0.5669, 0.6622], [0.5054, 0.6483], [0.4805, 0.6404], [0.4388, 0.6324], [0.3773, 0.6156], [0.3604, 0.6086], [0.3495, 0.6076], [0.3376, 0.5977], [0.3227, 0.5957], [0.3187, 0.5997], [0.3127, 0.5997], [0.2949, 0.5947], [0.276, 0.5858], [0.2591, 0.5818], [0.2403, 0.5729], [0.2164, 0.5659], [0.2075, 0.561], [0.0496, 0.5014], [-0.0923, 0.4408], [-0.1112, 0.4299], [-0.2035, 0.3862], [-0.2204, 0.3753], [-0.279, 0.3445], [-0.3217, 0.3167], [-0.3376, 0.3098], [-0.4259, 0.2442], [-0.4776, 0.1986], [-0.5034, 0.1718], [-0.5242, 0.1459], [-0.551, 0.1023], [-0.5639, 0.0745], [-0.5669, 0.0625], [-0.5689, 0.0208], [-0.553, -0.0228], [-0.5342, -0.0536], [-0.4974, -0.0923], [-0.4776, -0.1092], [-0.4508, -0.1281], [-0.3832, -0.1658], [-0.3058, -0.1996], [-0.2562, -0.2164], [-0.2274, -0.2293], [-0.1658, -0.2502], [-0.1092, -0.273], [-0.0675, -0.2859], [-0.0318, -0.3008], [0.0129, -0.3147], [0.1231, -0.3634], [0.1668, -0.3872], [0.1956, -0.4071], [0.2145, -0.4239], [0.2274, -0.4388], [0.2393, -0.4617], [0.2423, -0.4776], [0.2413, -0.4994], [0.2303, -0.5222], [0.2214, -0.5342], [0.1926, -0.562], [0.1559, -0.5898], [0.136, -0.6027], [0.0705, -0.6374], [-0.0377, -0.6851], [-0.1221, -0.7149], [-0.136, -0.7168], [-0.1519, -0.7228], [-0.1698, -0.7248], [-0.1886, -0.7317], [-0.281, -0.7536], [-0.3564, -0.7675], [-0.411, -0.7744], [-0.4766, -0.7784], [-0.4865, -0.7814], [-0.5361, -0.7724], [-0.5679, -0.7595], [-0.5808, -0.7506], [-0.5927, -0.7387], [-0.6007, -0.7258], [-0.6056, -0.7099], [-0.6056, -0.696], [-0.5997, -0.6761], [-0.5878, -0.6563], [-0.562, -0.6315], [-0.5292, -0.6116], [-0.5113, -0.5977], [-0.5044, -0.5838], [-0.5073, -0.5699], [-0.5183, -0.561], [-0.5441, -0.554], [-0.5649, -0.554], [-0.5997, -0.561], [-0.6424, -0.5768], [-0.6791, -0.5977], [-0.7099, -0.6255], [-0.7317, -0.6583], [-0.7367, -0.6692], [-0.7367, -0.6771], [-0.7446, -0.7], [-0.7466, -0.7407], [-0.7367, -0.7744], [-0.7208, -0.8022], [-0.7139, -0.8112], [-0.6831, -0.84], [-0.6434, -0.8618], [-0.6156, -0.8727], [-0.5649, -0.8856], [-0.553, -0.8856], [-0.5312, -0.8906], [-0.5103, -0.8906], [-0.4786, -0.8946], [-0.415, -0.8946], [-0.4061, -0.8975], [-0.3882, -0.8985], [-0.3425, -0.8936], [-0.3108, -0.8936], [-0.2631, -0.8876], [-0.1638, -0.8697], [-0.0715, -0.8449], [0.0159, -0.8151], [0.1122, -0.7744], [0.1936, -0.7317], [0.2065, -0.7208], [0.2125, -0.7188], [0.281, -0.6712], [0.3177, -0.6414], [0.3554, -0.6007], [0.3783, -0.56], [0.3842, -0.5351], [0.3852, -0.5073], [0.3783, -0.4805], [0.3713, -0.4637], [0.3535, -0.4359], [0.3276, -0.4081], [0.278, -0.3713], [0.2244, -0.3415], [0.1559, -0.3118], [0.0814, -0.284], [0.0685, -0.281], [0.0477, -0.271], [0.0159, -0.2621], [-0.0377, -0.2413], [-0.0645, -0.2333], [-0.0715, -0.2293], [-0.0864, -0.2264], [-0.1221, -0.2115], [-0.1638, -0.1986], [-0.2532, -0.1638], [-0.3177, -0.132], [-0.3733, -0.0953], [-0.412, -0.0556], [-0.4299, -0.0248], [-0.4359, -0.0069], [-0.4388, 0.0119], [-0.4359, 0.0417], [-0.4239, 0.0725], [-0.3932, 0.1142], [-0.3485, 0.1589], [-0.3098, 0.1916], [-0.2641, 0.2254], [-0.2025, 0.2651], [-0.1172, 0.3147], [-0.1003, 0.3217], [-0.005, 0.3713], [0.142, 0.4369], [0.1638, 0.4438], [0.2145, 0.4666], [0.2571, 0.4825], [0.4359, 0.5431], [0.4498, 0.5431], [0.4617, 0.5481], [0.5957, 0.5828], [0.6583, 0.5957], [0.7417, 0.6096], [0.7754, 0.6116], [0.7844, 0.6156], [0.8231, 0.6176], [0.8439, 0.6215], [0.8737, 0.6215], [0.9035, 0.6245], [0.9869, 0.6245], [1.0187, 0.6225], [1.0643, 0.6156], [1.109, 0.6037], [1.1269, 0.5967], [1.1487, 0.5858], [1.1716, 0.5699], [1.1944, 0.5461], [1.2073, 0.5222], [1.2073, 0.5163], [1.1904, 0.5014], [1.1894, 0.4944], [1.1934, 0.4855], [1.2073, 0.4756], [1.2361, 0.4676], [1.254, 0.4676], [1.2768, 0.4736], [1.2897, 0.4815], [1.2996, 0.4934], [1.3036, 0.5034], [1.3036, 0.5212], [1.2967, 0.5441]], "agujeros": [[[0.2988, -0.5272], [0.2979, -0.5411], [0.281, -0.5679], [0.2393, -0.6096], [0.1837, -0.6523], [0.1231, -0.69], [0.1132, -0.693], [0.0854, -0.7089], [0.0645, -0.7158], [0.0457, -0.7268], [-0.0189, -0.7506], [-0.0427, -0.7546], [-0.0764, -0.7665], [-0.1817, -0.7913], [-0.2065, -0.7923], [-0.2293, -0.7973], [-0.2562, -0.7973], [-0.3554, -0.8092], [-0.4517, -0.8112], [-0.4825, -0.8072], [-0.5034, -0.8022], [-0.5242, -0.7943], [-0.5203, -0.7913], [-0.4001, -0.7992], [-0.3753, -0.7933], [-0.3217, -0.7903], [-0.2998, -0.7863], [-0.276, -0.7873], [-0.2542, -0.7814], [-0.2313, -0.7804], [-0.1946, -0.7734], [-0.1172, -0.7516], [-0.1003, -0.7446], [-0.0913, -0.7436], [-0.0675, -0.7317], [-0.0328, -0.7218], [-0.0189, -0.7149], [0.0427, -0.694], [0.0993, -0.6672], [0.1112, -0.6642], [0.1569, -0.6414], [0.2115, -0.6106], [0.2571, -0.5778], [0.2849, -0.5451], [0.2909, -0.5272], [0.2939, -0.5242], [0.2969, -0.5242]]]}, {"fuera": [[0.7188, 0.7069], [0.699, 0.7069], [0.6871, 0.7119], [0.6195, 0.7039], [0.549, 0.691], [0.4786, 0.6751], [0.4319, 0.6622], [0.3634, 0.6404], [0.3465, 0.6324], [0.3316, 0.6285], [0.3257, 0.6235], [0.3306, 0.6205], [0.3425, 0.6215], [0.3515, 0.6176], [0.5024, 0.6602], [0.6096, 0.6841], [0.697, 0.696]], "agujeros": []}]};
  const ESTADOS = ['reposo', 'saludo', 'escribiendo', 'pensando', 'escuchando', 'curioso'];
  const W = Math.PI * 2;

  function crear(T, opciones) {
    const o = opciones || {};
    const V = (x, y, z) => new T.Vector3(x, y, z);
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!o.paraGuardar });
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    const lienzoGL = renderer.domElement;
    const escena = new T.Scene();
    const camara = new T.PerspectiveCamera(28, 1, 0.1, 50);
    const encuadre = (z, y) => { camara.position.set(0, y + 0.23, z); camara.lookAt(0, y, 0); camara.updateProjectionMatrix(); };
    encuadre(8.6, 0.02);

    escena.add(new T.HemisphereLight(0xffffff, 0x9fb394, 0.95));
    const sol = new T.DirectionalLight(0xffffff, 1.15);
    sol.position.set(2.6, 4.2, 5.5); sol.castShadow = true;
    sol.shadow.mapSize.set(1024, 1024); sol.shadow.radius = 4; sol.shadow.bias = -0.0008;
    Object.assign(sol.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
    escena.add(sol);
    const relleno = new T.DirectionalLight(0xdff5e3, 0.28); relleno.position.set(-4, 1, 3); escena.add(relleno);

    // Los colores se dan como en pantalla (sRGB) y se pasan a lineal, que es como calcula la luz.
    const col = (c) => new T.Color(c).convertSRGBToLinear();
    const mat = (color, rug, extra) => new T.MeshStandardMaterial(Object.assign({ color: col(color), roughness: rug, metalness: 0.02 }, extra || {}));
    const OSCURO = mat(0x2b2f26, 0.5), NEGRO = mat(0x14170f, 0.28), CLARO = mat(0xe9eedc, 0.6), BLANCO = mat(0xffffff, 0.35);
    const VERDE = 0x009420;

    const muneco = new T.Group(); escena.add(muneco);     // gira entero
    const cuerpo = new T.Group(); muneco.add(cuerpo);      // lo que sube, baja y se inclina (los pies, no)

    // --- el aro ----------------------------------------------------------------
    let vivo = true, pinta = null;
    const cara = new T.TextureLoader().load(o.textura || 'mascota-aro.png', () => { if (vivo && pinta) pinta(); if (o.alListo) o.alListo(); });
    cara.encoding = T.sRGBEncoding; cara.anisotropy = 4;
    cara.repeat.set(0.5, 0.5); cara.offset.set(0.5, 0.5);      // la textura cubre de -1 a 1
    const anillo = new T.Shape(); anillo.absarc(0, 0, 1, 0, W, false);
    const hueco = new T.Path(); hueco.absarc(0, 0, DATOS.r, 0, W, true); anillo.holes.push(hueco);
    const GRUESO = 0.3;
    const aro = new T.Mesh(
      new T.ExtrudeGeometry(anillo, { depth: GRUESO, curveSegments: 72, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 5 }),
      [mat(0xffffff, 0.42, { map: cara }), mat(VERDE, 0.42)]);
    aro.position.z = -GRUESO / 2; aro.castShadow = aro.receiveShadow = true; cuerpo.add(aro);

    // --- la S, por delante del aro -------------------------------------------------
    const formas = DATOS.ese.map((f) => {
      const s = new T.Shape(f.fuera.map((p) => new T.Vector2(p[0], p[1])));
      f.agujeros.forEach((h) => s.holes.push(new T.Path(h.map((p) => new T.Vector2(p[0], p[1])))));
      return s;
    });
    const ese = new T.Mesh(
      new T.ExtrudeGeometry(formas, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.012, bevelSegments: 3 }), NEGRO);
    ese.position.z = GRUESO / 2 + 0.085; ese.castShadow = true; cuerpo.add(ese);

    // --- los ojos, encima del aro --------------------------------------------------
    function ojo(x) {
      const g = new T.Group();
      const globo = new T.Mesh(new T.SphereGeometry(0.21, 40, 28), BLANCO); globo.castShadow = true; g.add(globo);
      const borde = new T.Mesh(new T.TorusGeometry(0.205, 0.022, 10, 56), OSCURO); borde.position.z = 0.03; g.add(borde);
      const mirada = new T.Group(); g.add(mirada);               // gira para mirar a un lado u otro
      const pupila = new T.Mesh(new T.SphereGeometry(0.095, 28, 20), NEGRO); pupila.position.set(0, 0, 0.168); pupila.scale.z = 0.5; mirada.add(pupila);
      const brillo = new T.Mesh(new T.SphereGeometry(0.03, 12, 10), new T.MeshBasicMaterial({ color: 0xffffff })); brillo.position.set(0.04, 0.045, 0.214); mirada.add(brillo);
      g.position.set(x, 1.17, 0.03); cuerpo.add(g);
      return { g, mirada };
    }
    const ojos = [ojo(-0.225), ojo(0.225)];

    // --- las cejas (Enzo, 21-12-2026: «hazle cejas») --------------------------------------
    // Un arco oscuro encima de cada ojo. No van dentro del ojo, para que no se aplasten al parpadear;
    // suben, bajan y se inclinan con cada acción (cyI/cyD y ctI/ctD de la pose).
    function ceja(x) {
      const g = new T.Group(), R = 0.2, a = 1.25;
      const arco = new T.Mesh(new T.TorusGeometry(R, 0.036, 10, 24, a), NEGRO); arco.rotation.z = Math.PI / 2 - a / 2; g.add(arco);
      [-1, 1].forEach((k) => { const punta = new T.Mesh(new T.SphereGeometry(0.036, 10, 8), NEGRO); punta.position.set(R * Math.sin(k * a / 2), R * Math.cos(a / 2), 0); g.add(punta); });
      const base = V(x, 1.17 + 0.1, 0.13); g.position.copy(base); cuerpo.add(g);
      return { g, base };
    }
    const cejas = [ceja(-0.225), ceja(0.225)];

    // --- el gorro de Navidad (opción `gorro`; si no se pide, no existe) --------------------
    // Rojo, con el borde y la borla blancos y la punta caída hacia un lado. Va encima de las cejas.
    if (o.gorro) {
      const g = new T.Group(), ROJO = mat(0xd3212c, 0.8), LANA = mat(0xffffff, 0.97);
      const eje = new T.CatmullRomCurve3([V(0, 0, 0), V(-0.02, 0.22, 0), V(-0.14, 0.42, 0), V(-0.36, 0.5, 0), V(-0.56, 0.42, 0), V(-0.66, 0.26, 0)], false, 'catmullrom', 0.5);
      const cono = new T.ConeGeometry(0.43, 1, 40, 28, true, Math.PI), pos = cono.attributes.position, P = V(0, 0, 0), tg = V(0, 0, 0);
      for (let i = 0; i < pos.count; i++) {          // el cono recto se dobla siguiendo el eje
        const u = Math.min(1, Math.max(0, pos.getY(i) + 0.5)), x = pos.getX(i);
        eje.getPointAt(u, P); eje.getTangentAt(u, tg);
        pos.setXYZ(i, P.x + x * tg.y, P.y - x * tg.x, pos.getZ(i));
      }
      cono.computeVertexNormals();
      const tela = new T.Mesh(cono, ROJO); tela.castShadow = true; g.add(tela);
      const borde = new T.Mesh(new T.TorusGeometry(0.43, 0.11, 18, 44), LANA); borde.rotation.x = Math.PI / 2; borde.castShadow = true; g.add(borde);
      const borla = new T.Mesh(new T.SphereGeometry(0.125, 24, 18), LANA); borla.position.copy(eje.getPointAt(1)); borla.castShadow = true; g.add(borla);
      g.position.set(0.02, 1.66, 0); g.rotation.z = 0.1; cuerpo.add(g);
    }
    // Con gorro, los puntos de «pensando» no caben encima de la cabeza: salen a un lado.
    const PUNTOS_X = o.gorro ? -1.12 : 0, PUNTOS_Y = o.gorro ? 1.5 : 1.78;

    // --- los pies --------------------------------------------------------------------
    [-0.34, 0.34].forEach((x) => {
      const pie = new T.Mesh(new T.SphereGeometry(0.26, 32, 20), OSCURO);
      pie.scale.set(1, 0.42, 0.95); pie.position.set(x, -1.14, 0.12); pie.castShadow = true; muneco.add(pie);
    });

    // --- los brazos: cable y pistola de carga -------------------------------------------
    // La mano es una pistola de carga de coche como las de verdad (Tipo 2): mango claro que se curva hacia
    // delante, cabezal negro con la parte de arriba plana y sus siete contactos, y la goma negra por donde
    // entra el cable. (Enzo, 21-12-2026, con una foto de conectores: «y más manos de Sysi que sean así».)
    // En sus coordenadas: el cable entra por abajo (0, -0.47, 0) y el cabezal mira hacia delante y arriba.
    const CUERPO = mat(0xf3f5ee, 0.42), CONTACTO = mat(0xb9c2b4, 0.35, { metalness: 0.35 });
    const cabezal = new T.Shape();
    { const R = 0.17, a = 0.72; cabezal.absarc(0, 0, R, Math.PI / 2 - a, Math.PI / 2 + a, true); cabezal.closePath(); }   // un círculo con el techo plano
    const geoCabezal = new T.ExtrudeGeometry(cabezal, { depth: 0.2, curveSegments: 40, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3 });
    const geoMango = new T.TubeGeometry(new T.CatmullRomCurve3([V(0, -0.4, 0), V(0, -0.24, 0), V(0, -0.09, 0.025), V(0, 0.0, 0.1), V(0, 0.03, 0.14)], false, 'catmullrom', 0.5), 24, 0.098, 16, false);
    const MANO = 1.18, LARGO = 0.47 * MANO;   // el tamaño de la mano y lo que mide del cable al centro del cabezal
    function pistola() {
      const g = new T.Group();
      const mango = new T.Mesh(geoMango, CUERPO); mango.castShadow = true; g.add(mango);
      const goma = new T.Mesh(new T.CylinderGeometry(0.105, 0.07, 0.13, 20), OSCURO); goma.position.y = -0.42; goma.castShadow = true; g.add(goma);
      const agarre = new T.Mesh(new T.SphereGeometry(0.1, 16, 12), OSCURO); agarre.scale.set(0.62, 1.25, 0.5); agarre.position.set(0, -0.2, -0.075); g.add(agarre);
      const cab = new T.Group(); cab.position.set(0, 0.0, 0.1); cab.rotation.x = -0.7; g.add(cab);   // el cabezal, doblado hacia delante
      const cuello = new T.Mesh(new T.CylinderGeometry(0.125, 0.105, 0.07, 28), OSCURO); cuello.rotation.x = Math.PI / 2; cuello.position.z = 0.03; cab.add(cuello);
      const cabeza = new T.Mesh(geoCabezal, OSCURO); cabeza.position.z = 0.06; cabeza.castShadow = true; cab.add(cabeza);
      const pestillo = new T.Mesh(new T.BoxGeometry(0.075, 0.04, 0.15), NEGRO); pestillo.position.set(0, 0.14, 0.13); cab.add(pestillo);
      // los siete contactos: dos arriba (más pequeños), tres en medio y dos abajo
      [[-0.052, 0.066, 0.024], [0.052, 0.066, 0.024], [-0.095, -0.012, 0.031], [0, -0.012, 0.031], [0.095, -0.012, 0.031], [-0.05, -0.092, 0.031], [0.05, -0.092, 0.031]].forEach(([x, y, r]) => {
        const aro = new T.Mesh(new T.CylinderGeometry(r, r, 0.014, 16), CONTACTO); aro.rotation.x = Math.PI / 2; aro.position.set(x, y, 0.276); cab.add(aro);
        const hoyo = new T.Mesh(new T.CylinderGeometry(r * 0.55, r * 0.55, 0.016, 12), NEGRO); hoyo.rotation.x = Math.PI / 2; hoyo.position.set(x, y, 0.278); cab.add(hoyo);
      });
      g.scale.setScalar(MANO);
      return g;
    }
    // Un brazo: el cable sale del aro, pasa por el codo C y acaba en E apuntando hacia d;
    // la pistola va a continuación, con la cara mirando hacia «frente» en lo posible.
    function brazo(lado) {
      const hombro = V(0.9 * lado, lado < 0 ? 0.02 : -0.1, 0), salida = hombro.clone().add(V(0.3 * lado, 0, 0.05));
      const mano = pistola(); cuerpo.add(mano);
      const cable = new T.Mesh(new T.BufferGeometry(), OSCURO); cable.castShadow = true; cuerpo.add(cable);
      const base = new T.Matrix4();
      return (E, d, C, frente) => {
        const y = d.clone().normalize();
        const curva = new T.CatmullRomCurve3([hombro, salida, C, E.clone().addScaledVector(y, -0.24), E.clone().addScaledVector(y, 0.47 - LARGO)], false, 'catmullrom', 0.5);
        cable.geometry.dispose(); cable.geometry = new T.TubeGeometry(curva, 36, 0.062, 10, false);
        const z = frente.clone().addScaledVector(y, -frente.dot(y));
        if (z.lengthSq() < 1e-4) z.set(0, 1, 0).addScaledVector(y, -y.y);
        z.normalize();
        mano.quaternion.setFromRotationMatrix(base.makeBasis(new T.Vector3().crossVectors(y, z), y, z));
        mano.position.copy(E).addScaledVector(y, 0.47);
      };
    }
    const brazoI = brazo(-1), brazoD = brazo(1);

    // --- lo que aparece según la acción ----------------------------------------------
    // El teclado (escribiendo): una tabla inclinada hacia quien mira, con sus teclas pintadas.
    const lt = document.createElement('canvas'); lt.width = 512; lt.height = 192;
    (() => {
      const c = lt.getContext('2d'); c.fillStyle = '#20241c'; c.fillRect(0, 0, 512, 192);
      c.fillStyle = '#e9eedc';
      for (let f = 0; f < 4; f++) for (let k = 0; k < 11; k++) {
        if (f === 3 && k > 1 && k < 9) continue;
        c.fillRect(14 + k * 44.5 + (f % 2) * 6, 12 + f * 44, 36, 34);
      }
      c.fillRect(14 + 2 * 44.5 + 6, 12 + 3 * 44, 44.5 * 7 - 8, 34);      // la barra espaciadora
    })();
    const teclasTex = new T.CanvasTexture(lt); teclasTex.encoding = T.sRGBEncoding;
    const teclado = new T.Mesh(new T.BoxGeometry(1.7, 0.07, 0.64),
      [OSCURO, OSCURO, mat(0xffffff, 0.6, { map: teclasTex }), OSCURO, OSCURO, OSCURO]);
    teclado.position.set(0, -0.74, 1.0); teclado.rotation.x = 0.95; teclado.castShadow = true; muneco.add(teclado);
    // Los tres puntos (pensando).
    const puntos = [-1, 0, 1].map((k) => {
      const m = new T.Mesh(new T.SphereGeometry(0.075, 20, 14), mat(VERDE, 0.4)); m.position.set(PUNTOS_X + k * 0.24, PUNTOS_Y, 0.1); cuerpo.add(m); return m;
    });
    // Las ondas (escuchando): tres arcos que se abren desde la pistola.
    const ondas = [0, 1, 2].map(() => {
      const m = new T.Mesh(new T.TorusGeometry(0.3, 0.022, 8, 32, 1.3),
        new T.MeshBasicMaterial({ color: col(VERDE), transparent: true, opacity: 0 }));
      m.rotation.z = -0.65; m.position.set(1.12, 1.24, 0.3); cuerpo.add(m); return m;
    });

    // --- la sombra en el suelo -------------------------------------------------------
    const ls = document.createElement('canvas'); ls.width = ls.height = 128;
    const cs = ls.getContext('2d'), grad = cs.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(20,40,20,.34)'); grad.addColorStop(0.55, 'rgba(20,40,20,.14)'); grad.addColorStop(1, 'rgba(20,40,20,0)');
    cs.fillStyle = grad; cs.fillRect(0, 0, 128, 128);
    const sombra = new T.Mesh(new T.PlaneGeometry(2.9, 0.62), new T.MeshBasicMaterial({ map: new T.CanvasTexture(ls), transparent: true, depthWrite: false }));
    sombra.position.set(0, -1.3, 0.05); escena.add(sombra);

    // --- las acciones ----------------------------------------------------------------
    // Todo en ciclos de 3 s, para que cada acción empalme consigo misma sin salto.
    function pose(est, t) {
      const sube = Math.sin(W * t * 2 / 3);
      const p = {
        y: 0.03 * sube, incl: 0, cab: 0, giro: 0.04 * Math.sin(W * t / 3),
        EI: V(-1.47, -0.5 + 0.03 * sube, 0.2), dI: V(-0.04, -1, 0), CI: V(-1.4, -0.06, 0.1), fI: V(-0.6, 0, 1),
        ED: V(1.47, -0.56 - 0.03 * sube, 0.2), dD: V(0.04, -1, 0), CD: V(1.4, -0.18, 0.1), fD: V(0.6, 0, 1),
        mx: 0.12 * Math.sin(W * t / 3), my: 0, ojo: 1, teclado: 0, puntos: 0, ondas: 0,
        // las cejas: cuánto suben (cy) y cuánto se fruncen (ct: positivo = concentrado, negativo = bonachón)
        cyI: 0.012 * sube, cyD: 0.012 * sube, ctI: -0.06, ctD: -0.06,
      };
      if (est === 'saludo') {
        const v = Math.sin(W * t * 2);
        p.EI = V(-1.34 + 0.17 * v, 0.5, 0.26); p.dI = V(0.42 * v - 0.02, 1, 0.05); p.CI = V(-1.4, 0.1, 0.14); p.fI = V(-0.35, 0, 1);
        p.y = 0.05 * Math.abs(sube); p.incl = 0.05 + 0.02 * v; p.mx = -0.25; p.my = 0.1; p.ojo = 1.06;
        p.cyI = p.cyD = 0.07 + 0.015 * v; p.ctI = p.ctD = -0.16;
      }
      if (est === 'escribiendo') {
        // las dos pistolas bajan por turnos a las teclas y se pasean por el teclado
        // (llegan por los lados, para no tapar la S)
        const a = Math.max(0, Math.sin(W * t * 4)), b = Math.max(0, Math.sin(W * t * 4 + Math.PI));
        const pasea = 0.12 * Math.sin(W * t * 2 / 3);
        const tecla = (x, alto, d) => V(x, -0.44 + 0.17 * alto, 1.2).addScaledVector(d, -0.47);
        p.dI = V(0.55, -0.75, 0.25).normalize(); p.EI = tecla(-0.4 + pasea, a, p.dI); p.CI = V(-1.22, 0.0, 0.62);
        p.dD = V(-0.55, -0.75, 0.25).normalize(); p.ED = tecla(0.4 + pasea, b, p.dD); p.CD = V(1.22, -0.08, 0.62);
        p.cab = 0.13; p.y = 0.015 * Math.sin(W * t * 4); p.giro = 0;
        p.mx = 0.3 * Math.sin(W * t * 2 / 3); p.my = -0.62; p.teclado = 1;
        p.cyI = p.cyD = -0.035; p.ctI = p.ctD = 0.26;
      }
      if (est === 'pensando') {
        p.ED = V(1.0, 0.93 + 0.05 * Math.sin(W * t * 3), 0.5); p.dD = V(-0.5, 0.8, -0.1); p.CD = V(1.56, 0.25, 0.3);
        p.incl = 0.07; p.mx = 0.38 + 0.14 * Math.cos(W * t * 2 / 3); p.my = 0.5 + 0.14 * Math.sin(W * t * 2 / 3); p.puntos = 1;
        p.cyI = -0.03; p.ctI = 0.24; p.cyD = 0.085 + 0.015 * Math.sin(W * t * 2 / 3); p.ctD = -0.14;   // una fruncida y la otra levantada
      }
      if (est === 'curioso') {
        // En ciclos de 6 s: gira el cuerpo a un lado y a otro, se ladea y, una vez por ciclo, da un saltito.
        const lado = Math.sin(W * t / 6), salto = Math.max(0, Math.sin(W * t / 6 * 2 - 1)) ** 6;
        p.giro = 0.42 * lado; p.incl = 0.07 * Math.sin(W * t / 3); p.y = 0.03 * sube + 0.16 * salto;
        p.mx = 0.5 * Math.sin(W * t / 6 + 0.6); p.my = 0.18 * Math.sin(W * t / 3) + 0.3 * salto; p.ojo = 1.05 + 0.1 * salto;
        p.cyI = 0.03 + 0.05 * Math.max(0, -lado) + 0.07 * salto; p.cyD = 0.03 + 0.05 * Math.max(0, lado) + 0.07 * salto; p.ctI = p.ctD = -0.1;
      }
      if (est === 'escuchando') {
        p.ED = V(1.06, 0.7, 0.25); p.dD = V(-0.22, 1, 0); p.CD = V(1.56, 0.2, 0.2); p.fD = V(1, 0, 0.35);
        p.incl = -0.09 + 0.015 * sube; p.mx = 0.5; p.my = 0.1; p.ojo = 1.12; p.ondas = 1;
        p.cyI = p.cyD = 0.085; p.ctI = p.ctD = -0.12;
      }
      return p;
    }
    // Entre dos poses, a medio camino (k de 0 a 1): así no salta al cambiar de acción.
    function mezcla(a, b, k) {
      const r = {};
      for (const c in a) r[c] = a[c].isVector3 ? a[c].clone().lerp(b[c], k) : a[c] + (b[c] - a[c]) * k;
      return r;
    }
    const api = { canvas: lienzoGL, giro: o.giro == null ? -0.3 : o.giro, cadaMs: 0 };
    function aplica(p, t) {
      cuerpo.position.y = p.y; cuerpo.rotation.z = p.incl; cuerpo.rotation.x = p.cab; muneco.rotation.y = api.giro + p.giro;
      brazoI(p.EI, p.dI, p.CI, p.fI); brazoD(p.ED, p.dD, p.CD, p.fD);
      const tt = t % 3, parpadeo = tt > 1.9 && tt < 2.04 ? 0.1 : 1;
      ojos.forEach((q) => { q.mirada.rotation.y = p.mx * 0.62; q.mirada.rotation.x = -p.my * 0.62; q.g.scale.set(p.ojo, p.ojo * parpadeo, p.ojo); });
      // las cejas acompañan al ojo cuando se agranda y bajan un pelo al parpadear
      const guino = parpadeo < 1 ? -0.02 : 0;
      cejas[0].g.position.y = cejas[0].base.y + p.cyI + (p.ojo - 1) * 0.21 + guino; cejas[0].g.rotation.z = -p.ctI;
      cejas[1].g.position.y = cejas[1].base.y + p.cyD + (p.ojo - 1) * 0.21 + guino; cejas[1].g.rotation.z = p.ctD;
      teclado.visible = p.teclado > 0.02; teclado.scale.setScalar(Math.max(0.001, p.teclado));
      puntos.forEach((m, k) => {
        m.visible = p.puntos > 0.02; m.scale.setScalar(Math.max(0.001, p.puntos));
        m.position.y = PUNTOS_Y + 0.13 * Math.max(0, Math.sin(W * (t * 2 - k * 0.17)));
      });
      ondas.forEach((m, k) => {
        const f = (t * 4 / 3 + k / 3) % 1;
        m.visible = p.ondas > 0.02; m.scale.setScalar(0.7 + f * 1.3); m.material.opacity = (1 - f) * 0.9 * p.ondas;
      });
      renderer.render(escena, camara);
    }

    // --- lo que se usa desde fuera -----------------------------------------------------
    let estado = 'reposo', previo = 'reposo', cambio = -10, cuadroPedido = 0, fuente = null, lado = 0, pintado = -10;
    const ahora = () => performance.now() / 1000;
    /** Un fotograma suelto de una acción en el instante t (segundos). */
    api.cuadro = (est, t) => { estado = previo = ESTADOS.includes(est) ? est : 'reposo'; aplica(pose(estado, t || 0), t || 0); };
    pinta = () => { if (!cuadroPedido) api.cuadro(estado, 0); };
    /** El tamaño del lienzo, en píxeles de pantalla (es cuadrado). */
    api.medida = (px) => {
      px = Math.max(24, Math.round(px || 0));
      if (px === lado) return;
      lado = px;
      renderer.setPixelRatio(o.paraGuardar ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(px, px, false);
    };
    api.encuadre = encuadre;
    function bucle() {
      cuadroPedido = 0;
      // Fuera de la pantalla (la app repintó y el lienzo ya no está puesto) se para sola.
      if (!vivo || !fuente || !lienzoGL.isConnected) { fuente = null; return; }
      const t = ahora();
      // En pequeño no hace falta pintar todos los fotogramas (api.cadaMs): gasta menos batería.
      if (api.cadaMs && (t - pintado) * 1000 < api.cadaMs) { cuadroPedido = requestAnimationFrame(bucle); return; }
      pintado = t;
      const nuevo = fuente();
      if (nuevo !== estado && ESTADOS.includes(nuevo)) { previo = estado; estado = nuevo; cambio = t; }
      const k = Math.min(1, (t - cambio) / 0.35), suave = k * k * (3 - 2 * k);
      aplica(k < 1 ? mezcla(pose(previo, t), pose(estado, t), suave) : pose(estado, t), t);
      cuadroPedido = requestAnimationFrame(bucle);
    }
    /** Echa a andar: en cada fotograma pregunta a `de()` qué acción toca. */
    api.anda = (de) => { fuente = de; if (!cuadroPedido) cuadroPedido = requestAnimationFrame(bucle); };
    api.para = () => { fuente = null; if (cuadroPedido) cancelAnimationFrame(cuadroPedido); cuadroPedido = 0; };
    api.fuera = () => { api.para(); vivo = false; renderer.dispose(); };
    api.medida(o.lado || 160);
    return api;
  }

  window.SysefenMascota = { crear, ESTADOS };
})();
