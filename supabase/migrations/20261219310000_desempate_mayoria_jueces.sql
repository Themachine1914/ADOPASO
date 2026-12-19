-- Empate en la suma: gana quien tenga a la mayoría de los jueces a su favor (lo pusieron más
-- arriba). Ejemplo: 3-2-2 le gana a 1-3-3. Si sigue el empate, más primeros, más segundos...
-- El gran campeonato toma el 1.º y el 2.º de este mismo cómputo.

create or replace function public.resultados_competencia(p_competencia uuid)
returns table(clase_id uuid, categoria text, evento_codigo integer, fase text, ejemplar_id uuid, numero integer, caballo_codigo text, caballo_nombre text, propietario text, criador text, montador text, asistio boolean, escogido boolean, excusa text, total integer, puesto integer, puntos integer)
language sql
stable
set search_path to ''
as $function$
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
      j.primero_desierto,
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
  -- Lugar de cada juez para cada ejemplar en la final (fuera del gran campeonato). Sin voto cuenta 6.
  por_juez as (
    select b.clase_id, b.numero, jj.puesto,
      coalesce((
        select min(r.rango) from rangos r
        where r.juzgamiento_id = b.clase_id and r.ejemplar_numero = b.numero and r.juez_puesto = jj.puesto
      ), 6) as rango
    from base b
    join public.juzgamiento_jueces jj on jj.juzgamiento_id = b.clase_id
    where b.completo and not b.es_gran_campeonato
  ),
  -- Empate en la suma: a cuántos de los empatados le gana por mayoría de jueces.
  mayorias as (
    select a.clase_id, a.numero,
      count(*) filter (where (
        select count(*) filter (where pa.rango < pb.rango) > count(*) filter (where pa.rango > pb.rango)
        from por_juez pa
        join por_juez pb on pb.clase_id = pa.clase_id and pb.puesto = pa.puesto
        where pa.clase_id = a.clase_id and pa.numero = a.numero and pb.numero = o.numero
      )) as gana
    from base a
    join base o on o.clase_id = a.clase_id and o.numero <> a.numero
      and o.completo and o.total_final = a.total_final
    where a.completo and not a.es_gran_campeonato
    group by a.clase_id, a.numero
  ),
  ordenados as (
    select b.*,
      case when b.completo then
        row_number() over (
          partition by b.clase_id, b.completo
          order by b.total_final, coalesce(m.gana, 0) desc,
            b.l0 desc, b.l1 desc, b.l2 desc, b.l3 desc, b.l4 desc, b.l5 desc, b.l6 desc, b.numero
        )::integer + case when b.primero_desierto and not b.es_gran_campeonato then 1 else 0 end
      end as puesto
    from base b
    left join mayorias m on m.clase_id = b.clase_id and m.numero = b.numero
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
  order by orden nulls last, categoria, puesto nulls last, numero nulls last
;
$function$;

create or replace function public.alimentar_gran_campeonato(p_clase uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  j public.juzgamientos;
  ev public.eventos;
  v_modalidad text;
  v_sexo text;
  v_clave text;
  v_nombre text;
  v_evento integer;
  v_comp public.competencias;
  v_gran uuid;
  v_base integer;
  r record;
begin
  select * into j from public.juzgamientos where id = p_clase;
  if j.id is null or j.competencia_id is null or j.es_gran_campeonato or j.fase <> 'cerrada' then
    return;
  end if;
  if j.evento_codigo is null then
    return;
  end if;
  if j.primero_desierto then
    return;
  end if;

  select * into ev from public.eventos where codigo = j.evento_codigo;
  if ev.codigo is null then
    return;
  end if;
  if upper(coalesce(ev.campeon, '')) = 'X'
     or upper(coalesce(ev.jinete, '')) = 'X'
     or upper(coalesce(ev.tipo, '')) <> 'M' then
    return;
  end if;
  if ev.nombre ilike '%dueñ%' or ev.nombre ilike '%duen%' or ev.nombre ilike '%lote%'
     or ev.nombre ilike '%cria%' or ev.nombre ilike '%cría%'
     or ev.nombre ilike '%jinete%' or ev.nombre ilike '%amazona%' or ev.nombre ilike '%castrad%'
     or ev.nombre ilike '%capón%' or ev.nombre ilike '%capon%'
     or public.clase_fuera_de_concurso(ev.nombre) then
    return;
  end if;

  v_modalidad := public.modalidad_de_nombre(ev.nombre);
  v_sexo := upper(coalesce(ev.sexo, ''));
  if v_modalidad is null or v_sexo not in ('H', 'M') then
    return;
  end if;
  -- 31 a 35 y 36 a 48 no van. Bellas formas, performance y placer usan el grupo que ya tienen,
  -- aunque empiece antes de los 49 meses.
  if coalesce(ev.tiempo_hasta, 0) <= 48 then
    return;
  end if;
  if coalesce(ev.tiempo_desde, 0) < 49 and v_modalidad not in ('bellas_formas', 'performance', 'placer') then
    return;
  end if;

  v_clave := v_modalidad || '|' || v_sexo;

  select e.codigo, e.nombre into v_evento, v_nombre
  from public.eventos e
  where upper(coalesce(e.campeon, '')) = 'X'
    and e.nombre ilike 'GRAN CAMPEON%'
    and e.nombre not ilike '%RESERV%'
    and upper(coalesce(e.sexo, '')) = v_sexo
    and public.modalidad_de_nombre(e.nombre) = v_modalidad
  order by e.codigo
  limit 1;

  if v_nombre is null then
    v_nombre := 'Gran campeonato '
      || case v_sexo when 'H' then 'yeguas ' else 'caballos ' end
      || case v_modalidad
           when 'paso_fino' then 'paso fino'
           when 'performance' then 'performance'
           when 'placer' then 'placer'
           when 'bellas_formas' then 'bellas formas'
           when 'trocha_pura' then 'trocha pura'
           when 'trocha_galope' then 'trocha y galope'
           when 'trote_galope' then 'trote y galope'
           else v_modalidad
         end;
  end if;

  select * into v_comp from public.competencias where id = j.competencia_id;

  select id into v_gran
  from public.juzgamientos
  where competencia_id = j.competencia_id and gran_clave = v_clave;

  if v_gran is null then
    insert into public.juzgamientos (
      competencia_id, evento_codigo, orden, evento, fecha, lugar, categoria, codigo,
      fase, con_formato_a, es_gran_campeonato, gran_clave
    ) values (
      j.competencia_id, v_evento, 10000, v_comp.nombre, v_comp.fecha, v_comp.lugar,
      v_nombre, coalesce(v_evento::text, v_clave),
      'inscripcion', false, true, v_clave
    )
    returning id into v_gran;
  end if;

  -- Ya se abrió la votación: la lista queda como estaba.
  if exists (
    select 1 from public.juzgamientos g
    where g.id = v_gran and (g.fase <> 'inscripcion' or exists (
      select 1 from public.juzgamiento_votos v where v.juzgamiento_id = g.id
    ))
  ) then
    return;
  end if;

  delete from public.juzgamiento_ejemplares
  where juzgamiento_id = v_gran and origen_clase = p_clase;

  select coalesce(max(numero), 0) into v_base
  from public.juzgamiento_ejemplares
  where juzgamiento_id = v_gran;

  -- El 1.º y el 2.º salen del mismo cómputo que los resultados (suma, mayoría de jueces, lugares).
  for r in
    select e.*, rc.puesto as puesto_final
    from public.resultados_competencia(j.competencia_id) rc
    join public.juzgamiento_ejemplares e on e.id = rc.ejemplar_id
    where rc.clase_id = p_clase and rc.puesto is not null and rc.puesto <= 2
    order by rc.puesto
  loop
    if r.caballo_codigo is not null and exists (
      select 1 from public.juzgamiento_ejemplares
      where juzgamiento_id = v_gran and caballo_codigo = r.caballo_codigo
    ) then
      continue;
    end if;
    v_base := v_base + 1;
    insert into public.juzgamiento_ejemplares (
      juzgamiento_id, numero, registro, asociacion, nombre, sexo, nacimiento,
      padre, madre, criador, propietario, montador, escogido, caballo_codigo, pagado,
      origen_clase, origen_puesto, origen_categoria
    ) values (
      v_gran, v_base, r.registro, r.asociacion, r.nombre, r.sexo, r.nacimiento,
      r.padre, r.madre, r.criador, r.propietario, r.montador, false, r.caballo_codigo, coalesce(r.pagado, false),
      p_clase, r.puesto_final, j.categoria
    );
  end loop;
end;
$function$;
