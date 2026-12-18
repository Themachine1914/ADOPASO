-- Clase adicional: ratificación de fuera de concurso.
-- Machos y hembras juntos, desde los 31 meses. Se juzga, pero no da puntos de ranking
-- y no alimenta el gran campeonato.

insert into public.eventos (codigo, nombre, tiempo_desde, tiempo_hasta, tipo, sexo, puntos)
values (143, 'RATIFICACION DE FUERA DE CONCURSO', 31, 999, 'M', null, 0)
on conflict (codigo) do nothing;

create or replace function public.clase_fuera_de_concurso(nombre text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select translate(
    lower(coalesce(nombre, '')),
    'áéíóúüñàèìòùäëïöâêîôû',
    'aeiouunaeiouaeioaeiou'
  ) ~ '(fuera de concurso|ratific|exhibicion)';
$$;

revoke all on function public.clase_fuera_de_concurso(text) from public;
grant execute on function public.clase_fuera_de_concurso(text) to anon, authenticated;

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
  rangos as (
    select v.juzgamiento_id, v.ejemplar_numero,
      case
        when j.es_gran_campeonato and v.lugar = 'GC' then 1
        when j.es_gran_campeonato and v.lugar = 'GCR' then 2
        when j.es_gran_campeonato and v.lugar = '1' then 3
        when j.es_gran_campeonato and v.lugar = '2' then 4
        when j.es_gran_campeonato and v.lugar = '3' then 5
        when j.es_gran_campeonato and v.lugar = '4' then 6
        when not j.es_gran_campeonato and v.lugar in ('1', '2', '3', '4', '5') then v.lugar::integer
      end as rango
    from public.juzgamiento_votos v
    join public.juzgamientos j on j.id = v.juzgamiento_id
    where j.competencia_id = p_competencia
  ),
  sumas as (
    select juzgamiento_id, ejemplar_numero,
      count(*) filter (where rango is not null) as lugares,
      sum(rango) filter (where rango is not null) as total,
      count(*) filter (where rango = 1) as l1,
      count(*) filter (where rango = 2) as l2,
      count(*) filter (where rango = 3) as l3,
      count(*) filter (where rango = 4) as l4,
      count(*) filter (where rango = 5) as l5,
      count(*) filter (where rango = 6) as l6
    from rangos
    group by juzgamiento_id, ejemplar_numero
  ),
  base as (
    select j.id as clase_id, j.categoria, j.evento_codigo, j.fase, j.orden, j.es_gran_campeonato,
      e.id as ejemplar_id, e.numero, e.caballo_codigo, e.nombre, e.propietario, e.criador, e.montador,
      e.asistio, e.escogido, e.excusa,
      s.l1, s.l2, s.l3, s.l4, s.l5, s.l6,
      (s.total + (case when j.es_gran_campeonato then 7 else 6 end) * (coalesce(ju.n, 0) - s.lugares)) as total_final,
      (e.escogido and e.excusa is null and e.asistio is not false
        and s.lugares is not null and s.lugares > 0 and ju.n > 0) as completo
    from public.juzgamientos j
    join public.juzgamiento_ejemplares e on e.juzgamiento_id = j.id
    left join jueces ju on ju.juzgamiento_id = j.id
    left join sumas s on s.juzgamiento_id = j.id and s.ejemplar_numero = e.numero
    where j.competencia_id = p_competencia
  ),
  ordenados as (
    select b.*,
      case when b.completo then
        row_number() over (
          partition by b.clase_id, b.completo
          order by b.total_final, b.l1 desc, b.l2 desc, b.l3 desc, b.l4 desc, b.l5 desc, b.l6 desc, b.numero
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

create or replace function public.sincronizar_competencia(p_competencia uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.competencias;
  abiertas text;
  filas integer;
begin
  if not (select public.es_admin()) then
    raise exception 'Solo un administrador puede sincronizar';
  end if;
  select * into c from public.competencias where id = p_competencia for update;
  if c.id is null then
    raise exception 'La competencia no existe';
  end if;
  if c.simulacion then
    raise exception 'Una simulación no se puede sincronizar';
  end if;
  if c.sincronizado_en is not null then
    raise exception 'Esta competencia ya se sincronizó';
  end if;
  select string_agg(categoria, ', ' order by categoria) into abiertas
  from public.juzgamientos
  where competencia_id = p_competencia
    and fase <> 'cerrada'
    and not (es_gran_campeonato and fase = 'inscripcion');
  if abiertas is not null then
    raise exception 'Faltan categorías por cerrar: %', abiertas;
  end if;

  insert into public.participaciones (
    id, competencia_id, fecha, caballo_codigo, caballo_nombre, registro_tipo, sexo, fecha_nacimiento,
    padre, madre, expositor, criador, montador, juez, evento_codigo, lugar,
    categoria_nombre, asociacion, numero_competidor, puesto, puntos, puntos_propietario,
    puntos_criador, puntos_montador, campeon
  )
  select
    nextval('public.participaciones_en_vivo_id'), c.id, c.fecha, r.caballo_codigo, r.caballo_nombre,
    nullif(split_part(r.caballo_codigo, '-', 1), ''), e.sexo, e.nacimiento, e.padre, e.madre,
    r.propietario, r.criador, r.montador, r.categoria, r.evento_codigo, c.lugar,
    case
      when public.clase_jinete(r.categoria) is not null then 'EQUITACION'
      when r.categoria ilike '%bellas%formas%' then 'BELLAS FORMAS'
      else 'FUNCIONAL ( MONTADOR )'
    end,
    e.asociacion, r.numero, r.puesto,
    case
      when public.clase_jinete(r.categoria) is not null or public.clase_fuera_de_concurso(r.categoria) then 0
      else r.puntos
    end,
    case
      when public.clase_jinete(r.categoria) is not null or public.clase_fuera_de_concurso(r.categoria) then 0
      else r.puntos
    end,
    case
      when public.clase_jinete(r.categoria) is not null or public.clase_fuera_de_concurso(r.categoria) then 0
      else r.puntos
    end,
    case when public.clase_fuera_de_concurso(r.categoria) then 0 else r.puntos end,
    exists (
      select 1 from public.juzgamientos g
      where g.id = r.clase_id and g.es_gran_campeonato and r.puesto = 1
    )
  from public.resultados_competencia(p_competencia) r
  join public.juzgamiento_ejemplares e on e.id = r.ejemplar_id
  where r.asistio is not false
    and not exists (
      select 1 from public.juzgamientos g
      where g.id = r.clase_id and g.es_gran_campeonato and g.fase <> 'cerrada'
    );
  get diagnostics filas = row_count;

  update public.competencias
  set sincronizado_en = now(), sincronizado_por = auth.uid(), estado = 'finalizada'
  where id = p_competencia;
  return filas;
end;
$$;

revoke all on function public.sincronizar_competencia(uuid) from public, anon;
grant execute on function public.sincronizar_competencia(uuid) to authenticated;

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
  -- 31 a 35 y 36 a 48 no van. Bellas formas y performance usan el grupo que ya tienen,
  -- aunque empiece antes de los 49 meses.
  if coalesce(ev.tiempo_hasta, 0) <= 48 then
    return;
  end if;
  if coalesce(ev.tiempo_desde, 0) < 49 and v_modalidad not in ('bellas_formas', 'performance') then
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

notify pgrst, 'reload schema';
