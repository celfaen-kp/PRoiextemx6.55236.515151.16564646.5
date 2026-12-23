-- =============================================================================
-- Sysefen · Etapa 156 · El idioma de la cita
--
-- POR QUÉ (Enzo, 23 dic 2026):
--   «Quiero enviar los correos de las citas en otros idiomas; las
--   modificaciones y la cancelación deben ir en el idioma en que se envió el
--   primero… y a los técnicos, que nos lleguen en español.»
--
--   El idioma se guarda EN LA CITA al crearla (es, en, ca, de: los mismos que
--   el presupuesto). De ahí lo leen la confirmación, el cambio, el
--   recordatorio del día antes, la anulación y el archivo de calendario
--   (funciones `recordatorio-citas` y `cita-ics`). Lo que le llega a quien va
--   no depende de esta columna: sigue en español.
--
--   Las citas que ya existen, y las que entren sin decir idioma (el enlace de
--   reserva, el asistente), quedan en español.
--
-- Idempotente. No toca ningún dato: solo añade la columna con su valor por
-- defecto.
-- =============================================================================

begin;

alter table public.citas add column if not exists idioma text not null default 'es';

alter table public.citas drop constraint if exists citas_idioma_chk;
alter table public.citas add constraint citas_idioma_chk check (idioma in ('es', 'en', 'ca', 'de'));

comment on column public.citas.idioma is
  'Idioma de los correos de la cita al cliente (es, en, ca, de). Se elige al crearla; el cambio, el recordatorio y la anulación salen en el mismo. A quien va, siempre en español.';

commit;
