-- Gran campeonato: un juez puede marcar un lugar como «No contempló».
-- Ese lugar queda sin ejemplar (ejemplar_numero nulo).
-- Si un juez marcó No contempló, los caballos que no colocó no reciben puntos de ese juez.

alter table public.juzgamiento_votos
  alter column ejemplar_numero drop not null;

alter table public.juzgamiento_votos
  drop constraint if exists juzgamiento_votos_ejemplar_numero_check;

alter table public.juzgamiento_votos
  add constraint juzgamiento_votos_ejemplar_numero_check
  check (ejemplar_numero is null or ejemplar_numero > 0);

drop function if exists public.acceso_votar(text, uuid, text, integer, boolean, integer);

create function public.acceso_votar(
  p_codigo text,
  p_clase uuid,
  p_lugar text,
  p_numero integer,
  p_manual boolean default false,
  p_juez integer default null,
  p_no_contemplo boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  j public.juzgamientos;
  puesto integer;
  manual boolean := coalesce(p_manual, false) or a.rol = 'mesa';
begin
  puesto := public.acceso_puesto_juez(a, p_juez);
  j := public.acceso_clase_en_pista(a, p_clase);
  if j.fase <> 'votacion' then
    raise exception 'La votación final de esta clase no está abierta';
  end if;
  if public.juez_finalizo(j.id, puesto, 'votacion') then
    raise exception 'Ya finalizó su votación final en esta categoría';
  end if;
  if j.es_gran_campeonato then
    if p_lugar not in ('GC', 'GCR', '1', '2', '3', '4') then
      raise exception 'Lugar no válido';
    end if;
  elsif p_lugar not in ('1', '2', '3', '4', '5') then
    raise exception 'Lugar no válido';
  end if;
  perform public.captura_reclamar(j.id, manual);
  if coalesce(p_no_contemplo, false) then
    if not j.es_gran_campeonato then
      raise exception 'No contempló solo se usa en el gran campeonato';
    end if;
    insert into public.juzgamiento_votos (juzgamiento_id, juez_puesto, lugar, ejemplar_numero)
    values (j.id, puesto, p_lugar, null)
    on conflict (juzgamiento_id, juez_puesto, lugar) do update set ejemplar_numero = null;
    return;
  end if;
  if p_numero is null then
    delete from public.juzgamiento_votos
    where juzgamiento_id = j.id and juez_puesto = puesto and lugar = p_lugar;
    return;
  end if;
  if not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = j.id and numero = p_numero and escogido and excusa is null and asistio is not false
  ) then
    raise exception 'El número % no está en el recorrido individual', p_numero;
  end if;
  delete from public.juzgamiento_votos
  where juzgamiento_id = j.id and juez_puesto = puesto and ejemplar_numero = p_numero and lugar <> p_lugar;
  insert into public.juzgamiento_votos (juzgamiento_id, juez_puesto, lugar, ejemplar_numero)
  values (j.id, puesto, p_lugar, p_numero)
  on conflict (juzgamiento_id, juez_puesto, lugar) do update set ejemplar_numero = excluded.ejemplar_numero;
end;
$$;

revoke execute on function public.acceso_votar(text, uuid, text, integer, boolean, integer, boolean) from public;
grant execute on function public.acceso_votar(text, uuid, text, integer, boolean, integer, boolean) to anon, authenticated;

create or replace function public.resultados_competencia(p_competencia uuid)
returns table (
  clase_id uuid,
  categoria text,
  evento_codigo integer,
  fase text,
  ejemplar_id uuid,
  numero integer,
  caballo_codigo text,
  caballo_nombre text,
  propietario text,
  criador text,
  montador text,
  asistio boolean,
  escogido boolean,
  excusa text,
  total integer,
  puesto integer,
  puntos integer
)
language sql
stable
set search_path = ''
as $$
  with jueces as (
    select juzgamiento_id, count(*) as n from public.juzgamiento_jueces group by juzgamiento_id
  ),
  en_final as (
    select juzgamiento_id,
      count(*) filter (
        where numero is not null and escogido and excusa is null and asistio is not false
      ) as n
    from public.juzgamiento_ejemplares
    group by juzgamiento_id
  ),
  rangos as (
    select v.juzgamiento_id, v.juez_puesto, v.ejemplar_numero,
      case
        when j.es_gran_campeonato and v.lugar = 'GC' and coalesce(ef.n, 0) >= 1 then 0
        when j.es_gran_campeonato and v.lugar = 'GCR' and coalesce(ef.n, 0) >= 2 then 1
        when j.es_gran_campeonato and v.lugar = '1' and coalesce(ef.n, 0) >= 3 then 2
        when j.es_gran_campeonato and v.lugar = '2' and coalesce(ef.n, 0) >= 4 then 3
        when j.es_gran_campeonato and v.lugar = '3' and coalesce(ef.n, 0) >= 5 then 4
        when j.es_gran_campeonato and v.lugar = '4' and coalesce(ef.n, 0) >= 6 then 5
        when not j.es_gran_campeonato and v.lugar in ('1', '2', '3', '4', '5') then v.lugar::integer
      end as rango
    from public.juzgamiento_votos v
    join public.juzgamientos j on j.id = v.juzgamiento_id
    left join en_final ef on ef.juzgamiento_id = j.id
    where j.competencia_id = p_competencia
      and v.ejemplar_numero is not null
  ),
  sumas as (
    select juzgamiento_id, ejemplar_numero,
      count(*) filter (where rango is not null) as lugares,
      sum(rango) filter (where rango is not null) as total,
      count(*) filter (where rango = 0) as l0,
      count(*) filter (where rango = 1) as l1,
      count(*) filter (where rango = 2) as l2,
      count(*) filter (where rango = 3) as l3,
      count(*) filter (where rango = 4) as l4,
      count(*) filter (where rango = 5) as l5,
      count(*) filter (where rango = 6) as l6
    from rangos
    group by juzgamiento_id, ejemplar_numero
  ),
  castigos as (
    select e.juzgamiento_id, e.numero as ejemplar_numero, count(*) as n
    from public.juzgamiento_ejemplares e
    join public.juzgamiento_jueces jj on jj.juzgamiento_id = e.juzgamiento_id
    join public.juzgamientos j on j.id = e.juzgamiento_id
    where e.numero is not null
      and not exists (
        select 1 from public.juzgamiento_votos v
        where v.juzgamiento_id = e.juzgamiento_id
          and v.juez_puesto = jj.puesto
          and v.ejemplar_numero = e.numero
      )
      and not (
        j.es_gran_campeonato
        and exists (
          select 1 from public.juzgamiento_votos v
          where v.juzgamiento_id = e.juzgamiento_id
            and v.juez_puesto = jj.puesto
            and v.ejemplar_numero is null
        )
      )
    group by e.juzgamiento_id, e.numero
  ),
  base as (
    select j.id as clase_id, j.categoria, j.evento_codigo, j.fase, j.orden, j.es_gran_campeonato,
      e.id as ejemplar_id, e.numero, e.caballo_codigo, e.nombre, e.propietario, e.criador, e.montador,
      e.asistio, e.escogido, e.excusa,
      s.l0, s.l1, s.l2, s.l3, s.l4, s.l5, s.l6,
      (s.total + (
        case
          when j.es_gran_campeonato then least(6, coalesce(ef.n, 0))
          else 6
        end
      ) * coalesce(c.n, 0)) as total_final,
      (e.escogido and e.excusa is null and e.asistio is not false
        and s.lugares is not null and s.lugares > 0 and ju.n > 0) as completo
    from public.juzgamientos j
    join public.juzgamiento_ejemplares e on e.juzgamiento_id = j.id
    left join jueces ju on ju.juzgamiento_id = j.id
    left join en_final ef on ef.juzgamiento_id = j.id
    left join sumas s on s.juzgamiento_id = j.id and s.ejemplar_numero = e.numero
    left join castigos c on c.juzgamiento_id = j.id and c.ejemplar_numero = e.numero
    where j.competencia_id = p_competencia
  ),
  ordenados as (
    select b.*,
      case when b.completo then
        row_number() over (
          partition by b.clase_id, b.completo
          order by b.total_final, b.l0 desc, b.l1 desc, b.l2 desc, b.l3 desc, b.l4 desc, b.l5 desc, b.l6 desc, b.numero
        )::integer
      end as puesto
    from base b
  )
  select clase_id, categoria, evento_codigo, fase, ejemplar_id, numero, caballo_codigo, nombre,
    propietario, criador, montador, asistio, escogido, excusa,
    case when completo then total_final::integer end,
    puesto,
    case
      when public.clase_fuera_de_concurso(categoria) then 0
      when es_gran_campeonato then public.puntos_gran_campeonato(puesto)
      else public.puntos_por_puesto(puesto)
    end
  from ordenados
  order by orden nulls last, categoria, puesto nulls last, numero nulls last;
$$;

grant execute on function public.resultados_competencia(uuid) to authenticated;

notify pgrst, 'reload schema';
