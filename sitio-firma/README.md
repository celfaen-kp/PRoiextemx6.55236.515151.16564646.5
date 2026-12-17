# Página de aceptación y firma de presupuestos · Sysefen

Sitio estático para `firma.sysefengroup.com`: una sola página que lee el presupuesto
por su enlace (`?t=…`) desde la función `presupuesto-cliente` de Supabase y manda la
firma. No lleva nada de la app. Se publica con GitHub Pages desde la rama `main`.

`reservar/` es la página donde un cliente reserva él mismo su visita técnica
(17-12-2026): lee los huecos por su enlace (`reservar/?t=…`) desde la función
`reserva-visita` y crea la cita. Se sube al mismo sitio, en la carpeta `reservar/`.
