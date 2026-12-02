-- =============================================================================
-- Sysefen · etapa 138 · Buscar en el catálogo sin que importen acentos,
-- espacios, guiones ni mayúsculas (Enzo, 2-12-2026)
--
-- «Al buscar un producto en la base de datos, no me deja si hay cualquier
-- diferencia, ya haya espacio, un acento o cualquier cosa.»
--
-- Hasta ahora la app buscaba cada palabra tal cual dentro del nombre (ilike):
-- «bateria» no encontraba «Batería», «powerwall3» no encontraba «Powerwall 3»
-- y «multiplus ii» no encontraba «MultiPlus-II».
--
-- Ahora se compara lo escrito y el nombre «en limpio»: en minúsculas, sin
-- acentos y solo con letras y cifras (fuera espacios, guiones, barras, puntos).
-- Cada palabra escrita tiene que estar en el nombre, en cualquier orden, como
-- antes. La referencia se busca aparte, con todo lo escrito junto, para que una
-- cifra suelta («8») no case con todos los códigos (lo del 26-10-2026).
--
-- Son funciones de solo lectura que respetan los permisos de cada tabla (corren
-- con los del usuario). No se añade ninguna columna: las copias de seguridad y
-- su restauración no cambian. Se puede ejecutar más de una vez.
-- =============================================================================

create or replace function public.texto_busqueda(t text)
returns text language sql immutable parallel safe as $$
  select regexp_replace(
    translate(lower(coalesce(t, '')),
      'áàäâãåéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÅÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
      'aaaaaaeeeeiiiiooooouuuuncaaaaaaeeeeiiiiooooouuuunc'),
    '[^a-z0-9]+', '', 'g')
$$;

-- palabras: ya en limpio (la app y esta función limpian igual; aquí se repasa).
-- ref: todo lo escrito junto y en limpio, o null si no parece un código.
create or replace function public.buscar_productos(palabras text[], ref text default null, solo_familia text default null)
returns setof public.productos language sql stable as $$
  select p.* from public.productos p
  where p.activo
    and (solo_familia is null or p.familia = solo_familia)
    and (
      (coalesce(array_length(palabras, 1), 0) > 0
        and not exists (
          select 1 from unnest(palabras) w
          where public.texto_busqueda(w) <> ''
            and position(public.texto_busqueda(w) in public.texto_busqueda(p.nombre)) = 0))
      or (length(public.texto_busqueda(ref)) >= 3
        and position(public.texto_busqueda(ref) in public.texto_busqueda(p.referencia)) > 0)
    )
$$;

create or replace function public.buscar_conjuntos(palabras text[])
returns setof public.conjuntos language sql stable as $$
  select c.* from public.conjuntos c
  where c.activo
    and coalesce(array_length(palabras, 1), 0) > 0
    and not exists (
      select 1 from unnest(palabras) w
      where public.texto_busqueda(w) <> ''
        and position(public.texto_busqueda(w) in public.texto_busqueda(
          coalesce(c.nombre, '') || ' ' || coalesce(c.modelo, '') || ' ' || coalesce(c.referencia, '') || ' ' || coalesce(c.gama, '') || ' ' || coalesce(c.buscar, ''))) = 0)
$$;

revoke all on function public.buscar_productos(text[], text, text) from public, anon;
revoke all on function public.buscar_conjuntos(text[]) from public, anon;
grant execute on function public.buscar_productos(text[], text, text) to authenticated, service_role;
grant execute on function public.buscar_conjuntos(text[]) to authenticated, service_role;
grant execute on function public.texto_busqueda(text) to authenticated, service_role, anon;

notify pgrst, 'reload schema';
