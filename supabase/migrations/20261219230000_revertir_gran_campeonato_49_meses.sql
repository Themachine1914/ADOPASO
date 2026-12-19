-- Se revierte el filtro por edad del ejemplar.
-- Al gran campeonato vuelven el 1.º y el 2.º de cada categoría que clasifica,
-- aunque el grupo de placer, performance o bellas formas empiece antes de los 49 meses.
-- Los gran campeonatos que todavía no se votan se vuelven a armar con esa regla.

create or replace function public.alimentar_gran_campeonato(p_clase uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  for r in
    with jueces as (
      select count(*)::integer as n from public.juzgamiento_jueces where juzgamiento_id = p_clase
    ),
    sumas as (
      select v.ejemplar_numero,
        count(*)::integer as lugares,
        sum(v.lugar::integer) + 6 * ((select n from jueces) - count(*)) as total,
        count(*) filter (where v.lugar = '1') as l1,
        count(*) filter (where v.lugar = '2') as l2,
        count(*) filter (where v.lugar = '3') as l3,
        count(*) filter (where v.lugar = '4') as l4,
        count(*) filter (where v.lugar = '5') as l5
      from public.juzgamiento_votos v
      where v.juzgamiento_id = p_clase and v.lugar in ('1', '2', '3', '4', '5')
      group by v.ejemplar_numero
    ),
    ordenados as (
      select e.*,
        row_number() over (
          order by s.total, s.l1 desc, s.l2 desc, s.l3 desc, s.l4 desc, s.l5 desc, e.numero
        )::integer as puesto_final
      from public.juzgamiento_ejemplares e
      join sumas s on s.ejemplar_numero = e.numero
      cross join jueces ju
      where e.juzgamiento_id = p_clase
        and e.escogido
        and e.excusa is null
        and e.asistio is not false
        and s.lugares > 0
        and ju.n > 0
    )
    select * from ordenados where puesto_final <= 2 order by puesto_final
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
$$;

revoke all on function public.alimentar_gran_campeonato(uuid) from public, anon, authenticated;

do $$
declare
  g record;
  c record;
begin
  for g in
    select j.id, j.competencia_id
    from public.juzgamientos j
    where j.es_gran_campeonato
      and j.fase = 'inscripcion'
      and not exists (
        select 1 from public.juzgamiento_votos v where v.juzgamiento_id = j.id
      )
  loop
    delete from public.juzgamiento_ejemplares where juzgamiento_id = g.id;

    for c in
      select j.id
      from public.juzgamientos j
      where j.competencia_id = g.competencia_id
        and not coalesce(j.es_gran_campeonato, false)
        and j.fase = 'cerrada'
      order by j.orden, j.categoria
    loop
      perform public.alimentar_gran_campeonato(c.id);
    end loop;
  end loop;
end;
$$;
