-- Un gran campeonato ya abierto sigue recibiendo el 1.º y el 2.º de las categorías que se
-- cierren después. Entran confirmados y listos para el recorrido. Si ya había votos, quedan
-- marcados (agregado_tarde) para que la mesa avise a los jueces que ya votaron.

alter table public.juzgamiento_ejemplares
  add column if not exists agregado_tarde boolean not null default false;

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
  v_fase text;
  v_abierto boolean;
  v_votado boolean;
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

  select fase into v_fase from public.juzgamientos where id = v_gran;
  -- Un campeonato ya finalizado no cambia.
  if v_fase = 'cerrada' then
    return;
  end if;
  v_abierto := v_fase <> 'inscripcion';
  v_votado := exists (select 1 from public.juzgamiento_votos v where v.juzgamiento_id = v_gran);

  -- Sin votos se rehace la lista de esta categoría (por si se reabrió y cambió el orden).
  -- Con votos se agrega sin borrar, para no mover los números que ya votaron.
  if not v_votado then
    delete from public.juzgamiento_ejemplares
    where juzgamiento_id = v_gran and origen_clase = p_clase;
  end if;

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
    if exists (
      select 1 from public.juzgamiento_ejemplares x
      where x.juzgamiento_id = v_gran
        and (
          (r.caballo_codigo is not null and x.caballo_codigo = r.caballo_codigo)
          or (x.origen_clase = p_clase and x.nombre = r.nombre)
        )
    ) then
      continue;
    end if;
    v_base := v_base + 1;
    insert into public.juzgamiento_ejemplares (
      juzgamiento_id, numero, registro, asociacion, nombre, sexo, nacimiento,
      padre, madre, criador, propietario, montador, escogido, caballo_codigo, pagado,
      origen_clase, origen_puesto, origen_categoria, asistio, agregado_tarde
    ) values (
      v_gran, v_base, r.registro, r.asociacion, r.nombre, r.sexo, r.nacimiento,
      r.padre, r.madre, r.criador, r.propietario, r.montador, v_abierto, r.caballo_codigo, coalesce(r.pagado, false),
      p_clase, r.puesto_final, j.categoria, case when v_abierto then true end, v_votado
    );
  end loop;
end;
$function$;

create or replace function public.acceso_estado(p_codigo text)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  c public.competencias;
  es_juez boolean := a.rol = 'juez';
begin
  select * into c from public.competencias where id = a.competencia_id;
  return jsonb_build_object(
    'rol', a.rol,
    'juezPuesto', a.juez_puesto,
    'nombre', a.nombre,
    'competencia', jsonb_build_object('id', c.id, 'nombre', c.nombre, 'fecha', c.fecha, 'lugar', c.lugar, 'estado', c.estado,
      'simulacion', c.simulacion, 'etiquetaJueces', c.etiqueta_jueces,
      'prepistaActiva', c.prepista_activa,
      'hayPrepista', exists (select 1 from public.competencia_accesos x where x.competencia_id = c.id and x.rol = 'prepista')),
    'claseActiva', c.clase_activa,
    'clasesEnPista', to_jsonb(public.clases_en_pista_abiertas(c.id)),
    'jueces', coalesce((
      select jsonb_agg(jsonb_build_object('puesto', x.juez_puesto, 'nombre', x.nombre) order by x.juez_puesto)
      from public.competencia_accesos x where x.competencia_id = c.id and x.rol = 'juez'
    ), '[]'::jsonb),
    'clases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id,
        'categoria', j.categoria,
        'orden', j.orden,
        'fase', j.fase,
        'conFormatoA', j.con_formato_a,
        'modoCaptura', j.modo_captura,
        'esGranCampeonato', j.es_gran_campeonato,
        'primeroDesierto', j.primero_desierto,
        'prepistaCerrada', j.prepista_cerrada,
        'ejemplares', coalesce((
          select jsonb_agg(
            case when es_juez then jsonb_build_object(
              'numero', e.numero, 'asistio', e.asistio, 'escogido', e.escogido, 'excusa', e.excusa)
            else jsonb_build_object(
              'id', e.id, 'numero', e.numero, 'nombre', e.nombre, 'sexo', e.sexo, 'nacimiento', e.nacimiento,
              'propietario', e.propietario, 'montador', e.montador, 'pagado', e.pagado, 'asistio', e.asistio,
              'escogido', e.escogido, 'excusa', e.excusa, 'excusaFase', e.excusa_fase,
              'registro', coalesce(e.registro, e.caballo_codigo),
              'asociacion', coalesce(cab.asociacion_abrev, e.asociacion),
              'padre', coalesce(e.padre, cab.padre), 'madre', coalesce(e.madre, cab.madre),
              'abueloMaterno', cab.ancestros -> 'compabuelo' ->> 'nombre',
              'criador', coalesce(e.criador, cab.criador),
              'adn', cab.adn, 'microchip', cab.microchip,
              'origen', e.origen_categoria, 'origenPuesto', e.origen_puesto,
              'excusaPrepista', e.excusa_prepista,
              'archivosPrepista', (select count(*) from public.prepista_excusa_archivos ar where ar.ejemplar_id = e.id),
              'agregadoTarde', e.agregado_tarde)
            end
            order by e.numero nulls last, e.nombre)
          from public.juzgamiento_ejemplares e
          left join public.caballos cab on cab.codigo = e.caballo_codigo and not es_juez
          where e.juzgamiento_id = j.id and (not es_juez or e.numero is not null)
        ), '[]'::jsonb),
        'formatoA', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', f.juez_puesto, 'numero', f.ejemplar_numero))
          from public.juzgamiento_formato_a f
          where f.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or f.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb),
        'votos', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', v.juez_puesto, 'lugar', v.lugar, 'numero', v.ejemplar_numero))
          from public.juzgamiento_votos v
          where v.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or v.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb),
        'excusasVotos', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', x.juez_puesto, 'numero', x.ejemplar_numero, 'motivo', x.motivo))
          from public.juzgamiento_excusas_votos x
          where x.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or x.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb),
        'finalizados', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', f.juez_puesto, 'fase', f.fase))
          from public.juzgamiento_finalizados f
          where f.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or f.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb)
      ) order by j.orden nulls last, j.categoria)
      from public.juzgamientos j
      where j.competencia_id = c.id
        and exists (select 1 from public.juzgamiento_ejemplares e where e.juzgamiento_id = j.id)
    ), '[]'::jsonb)
  );
end;
$function$;
