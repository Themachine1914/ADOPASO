-- Arreglo: «Cambiar montador» fallaba con «column reference "nombre" is ambiguous»,
-- porque la variable se llamaba igual que la columna nombre del ejemplar.
-- También: la búsqueda empieza desde 1 letra y devuelve hasta 20.

create or replace function public.acceso_cambiar_montador(p_codigo text, p_ejemplar uuid, p_montador text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares := public.acceso_prepista_ejemplar(a, p_ejemplar);
  v_montador text := nullif(upper(regexp_replace(trim(coalesce(p_montador, '')), '\s+', ' ', 'g')), '');
begin
  if v_montador is not null and length(v_montador) > 120 then
    raise exception 'El nombre del montador es demasiado largo';
  end if;
  update public.juzgamiento_ejemplares set montador = v_montador where id = e.id;
end;
$$;

create or replace function public.acceso_buscar_montadores(p_codigo text, p_texto text)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  v_buscado text := upper(translate(trim(coalesce(p_texto, '')), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'));
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Este código no busca montadores';
  end if;
  v_buscado := replace(replace(v_buscado, '%', ''), '_', '');
  if length(v_buscado) < 1 then
    return array[]::text[];
  end if;
  return coalesce((
    select array_agg(t.n order by t.n)
    from (
      select distinct m.nombre as n
      from public.montadores m
      where m.nombre is not null
        and upper(translate(m.nombre, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')) like '%' || v_buscado || '%'
      order by m.nombre
      limit 20
    ) t
  ), array[]::text[]);
end;
$$;
