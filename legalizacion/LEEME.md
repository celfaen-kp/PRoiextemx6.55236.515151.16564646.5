# Legalizaciones fotovoltaicas

**Estado (21-12-2026, V38.1): ENCENDIDO.** Enzo: «la quiero de regreso tal como estaba, con
posibilidad de exportar y todo». Estuvo apagado de la V32.0 a la V38.0 (11-11-2026: «saquemos
el apartado de legalizaciones por ahora»); no se borró nada entonces y ha vuelto igual.

## El interruptor

En `index.html`, junto a `esComercial`:

```js
const LEGALIZACIONES = true;   // false lo esconde otra vez
```

Con `true` están:

- el botón **Legalizaciones** en Obras, debajo de «+ Nueva», para presupuestos, jefes y Administración (no el colaborador); hasta la V38.6 era la pestaña «Legaliz.» de presupuestos (V38.7, 22-12-2026);
- la tarjeta **Legalizaciones fotovoltaicas** en Ajustes / Perfil (presupuestos, jefes y Administración);
- el bloque **Legalizaciones · datos fijos** en Ajustes (solo Administración);
- el botón **Legalización fotovoltaica** en la ficha de cada obra.

Para apagarlo otra vez: `false`, subir versión, volver a poner las dos barras delante de las seis
escenas de legalización en `herramientas/manual/escenas.js`, quitar del manual lo que hay al final
de este archivo y cambiar `pruebas/legalizaciones.js` (comprueba que está encendido).

## Qué hace

Una legalización por obra. Se recogen los datos del Modelo 034 de la CAIB y, si se tienen, las
medidas del «Annex de proves de verificació» (RD 1699/2011 · UNE 50160). Al enviar, el móvil genera
dos PDF (el certificado oficial rellenado y una hoja con los datos del 034), se suben a Drive
(`08-Legalizaciones / <obra>`) y van por correo a quien legaliza en la oficina.

## Dónde está cada pieza

| Pieza | Sitio |
|---|---|
| Pantallas, formulario y PDF | `index.html`, bloque «LEGALIZACIÓN FOTOVOLTAICA (sql/etapa55)»: `LEGAL_SECCIONES`, `vLegalizaciones`, `vLegalizacion`, `A.leg*` |
| Hojas para elegir obra y cliente | `index.html`, hojas `legObra` y `legCliente` |
| Lectura y guardado | `visitas-db.js`: `listarLegalizaciones`, `guardarLegalizacion`, `borrarLegalizacion`, `enviarLegalizacion` |
| Plantilla oficial del certificado | `legalizacion/annex-verificacio-caib.pdf` |
| Tabla `legalizaciones` y datos fijos en `empresa` | `sql/etapa55_legalizaciones.sql` |
| Subida a Drive y correo | función `supabase/functions/legalizacion-enviar` |
| Capturas del manual | `manual/img/pres-legalizaciones.png`, `jefe-legalizaciones.png`, `jefe-legalizacion.png`, `jefe-legalizacion-verif.png`, `jefe-legalizacion-documentos.png`, `admin-ajustes-legalizacion.png` |
| Escenas de esas capturas | `herramientas/manual/escenas.js`: las seis escenas de legalización |

## Lo que queda por configurar

Comprobado en la base el 21-12-2026 (igual que el 11-11-2026):

- **Datos fijos del instalador: sin poner.** Razón social, nº de instalador autorizado, nombre,
  NIF, dirección, CP y localidad, teléfono y aparato verificador. Salen en cada certificado; se
  rellenan en Ajustes → «Legalizaciones · datos fijos» (Administración). Mientras falten, la ficha
  lo avisa y esas casillas del certificado salen en blanco.
- **Correo de legalizaciones: puesto.** Conviene comprobar que sigue siendo el bueno.
- Hay **1 legalización en borrador** y ninguna enviada.
- Los campos del 034 están en `LEGAL_SECCIONES`: para añadir, quitar o renombrar uno basta tocar esa lista.

## Qué se comprobó al encenderlo (21-12-2026)

- La función `legalizacion-enviar` sigue desplegada (activa) y existen los secretos que usa
  (`DRIVE_CARPETA_LEGALIZACIONES`, los tres de Google y `RESEND_API_KEY`).
- Con datos inventados, en un navegador y sin sesión: el certificado oficial se rellena (las 30
  casillas de texto que escribe la app existen en la plantilla y guardan su valor; los dos Sí/No se
  marcan) y la hoja de datos sale en PDF.
- Pantallas en claro y en oscuro (`capturar.py`), y `pruebas/legalizaciones.js`.
- **No se probó** el envío de verdad (Drive y correo): manda un correo real a quien legaliza.

## Lo que falló el primer día y cómo quedó (V38.2, 21-12-2026)

Enzo, desde el iPhone: «no me deja ver la ficha ni enviar ni nada».

- **Enviar:** Drive contestaba «File not found». El secreto `DRIVE_CARPETA_LEGALIZACIONES`
  guarda el enlace entero de la carpeta (`…/drive/folders/<id>?hl=es`), no el id solo. La
  función ya saca el id de cualquiera de las dos formas (`idDeCarpeta`). Si aun así Drive no
  encuentra la carpeta, el mensaje lo dice en claro (la cuenta de Google de la app no la ve).
- **Ver certificado en el móvil:** se enseñaba el PDF dentro de un marco, y en el iPhone eso
  sale en blanco. Ahora se pinta hoja a hoja en imagen con pdf.js (3.11.174, de cdnjs, bajo
  demanda; `pdfAImagenes`), igual que el resto de PDF de la app. Si pdf.js no carga, queda el
  marco de antes. Descargar y Compartir siguen dando el PDF de verdad, no la imagen.
- El aviso de error ya no se sale de la tarjeta cuando trae un texto largo sin espacios.

Comprobado con datos inventados y pantalla de móvil emulada (no en un iPhone real): las
dos vistas abren con su hoja. El envío real sigue sin probar por mí.

## Lo que hay en el manual (para quitarlo si se apaga otra vez)

En `manual/index.html`:

- Índice: `<a href="#pres-legalizaciones">Legalizaciones</a>`.
- Tabla «Qué ve cada usuario»: la fila **Legalizaciones fotovoltaicas**.
- Ficha de la obra (jefe): la frase del botón «Legalización fotovoltaica».
- Presupuestos: el apartado entero `<h3 id="pres-legalizaciones">`, con sus cuatro pantallas.
- Jefe, pie de la captura de Ajustes: la mención a las legalizaciones.
- Administración → Ajustes: la línea de la lista y la pantalla «Legalizaciones · datos fijos».
