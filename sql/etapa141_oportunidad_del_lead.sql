-- =============================================================================
-- Sysefen · etapa 141 · la oportunidad del lead (Ramón, 3-12-2026)
--
-- Ramón, sobre la web: «la web crea el contacto y además una oportunidad… La
-- app tiene que crear también la oportunidad antes de hacer el cambio de
-- verdad.»
--
-- Lo que entra por `crear-lead` puede pedir ya una oportunidad (título, embudo,
-- fuente, valor, probabilidad, comercial): va guardado con la entrada, en
-- lead_entradas.datos -> crm. `teamleader-leads` la abre en Teamleader en su
-- pasada y apunta aquí cuál es, para no abrirla dos veces.
--
--   tl_deal_id     la oportunidad de Teamleader que se abrió por esta entrada
--   tl_deal_at     cuándo se abrió; mientras no hay tl_deal_id, cuándo se
--                  intentó por última vez (hace de reserva diez minutos)
--   tl_deal_error  por qué no se pudo, la última vez
--
-- No cambia `crear_lead`: ya guardaba la entrada tal como llega.
-- Requiere etapa114 (lead_entradas).
-- =============================================================================

begin;

alter table public.lead_entradas
  add column if not exists tl_deal_id    text,
  add column if not exists tl_deal_at    timestamptz,
  add column if not exists tl_deal_error text;

comment on column public.lead_entradas.tl_deal_id is 'Oportunidad de Teamleader abierta por esta entrada (teamleader-leads).';
comment on column public.lead_entradas.tl_deal_at is 'Cuándo se abrió la oportunidad o, si aún no hay, el último intento.';
comment on column public.lead_entradas.tl_deal_error is 'Por qué no se pudo abrir la oportunidad, la última vez.';

commit;

-- =============================================================================
-- COMPROBACIÓN
--   select at, fuente, resultado, datos->'crm'->'oportunidad'->>'titulo' as oportunidad,
--          tl_deal_id, tl_deal_error
--     from public.lead_entradas order by at desc limit 20;
-- =============================================================================
