-- Etapa 147 (14-12-2026) · Buzón de las respuestas del cliente a un presupuesto.
--
-- Enzo: «a los recordatorios de presupuesto, si responden el formulario deberían llegar a
-- contacto, no al del usuario con el que se envió».
--
-- ajustes.correo_respuestas: si está puesto,
--   · el recordatorio de presupuesto (recordatorio-citas) lleva ese correo como «responder a»;
--   · el aviso de lo que el cliente contesta desde su página (presupuesto-cliente · responder:
--     pide una segunda visita, necesita más tiempo, pide cambios o rechaza) va solo a ese correo.
-- Sin él, todo sigue como antes: a quien envió el presupuesto.
-- El correo de envío del presupuesto no cambia: sus respuestas siguen yendo a quien lo envía.
--
-- Para volver atrás:  delete from ajustes where clave = 'correo_respuestas';

insert into ajustes (clave, valor, updated_at)
values ('correo_respuestas', 'contacto@sysefen.com', now())
on conflict (clave) do update set valor = excluded.valor, updated_at = excluded.updated_at;

select clave, valor from ajustes where clave = 'correo_respuestas';
