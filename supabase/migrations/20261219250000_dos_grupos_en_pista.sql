-- Dos grupos en pista a la vez.
-- A veces suben dos grupos juntos. La mesa técnica puede abrir otro grupo sin
-- finalizar el que está en pista, y cada pantalla (mesa, jueces, pre-pista)
-- elige con cuál trabaja. Votos, Formato A, asistencia y números ya se guardan
-- por categoría (juzgamiento_id), así que los grupos no se mezclan.
--
-- competencias.clase_activa sigue siendo el último grupo que se abrió.
-- competencias.clases_en_pista guarda los otros grupos abiertos junto a él.
-- Con un solo grupo (como hasta hoy) clases_en_pista queda vacío.

alter table public.competencias
  add column if not exists clases_en_pista uuid[] not null default '{}';

comment on column public.competencias.clases_en_pista is
  'Grupos abiertos en pista a la vez, además de clase_activa. Vacío cuando hay un solo grupo.';

-- Grupos en pista sin finalizar, en el orden de la competencia.
create or replace function public.clases_en_pista_abiertas(p_competencia uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(j.id order by j.orden nulls last, j.categoria), '{}')
  from public.competencias c
  join public.juzgamientos j
    on j.competencia_id = c.id
   and (j.id = c.clase_activa or j.id = any(c.clases_en_pista))
  where c.id = p_competencia and j.fase <> 'cerrada';
$$;

revoke all on function public.clases_en_pista_abiertas(uuid) from public, anon, authenticated;

-- Una categoría está en pista si es la activa o uno de los grupos abiertos.
create or replace function public.acceso_clase_en_pista(a public.competencia_accesos, p_clase uuid)
returns public.juzgamientos
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  j public.juzgamientos := public.acceso_clase(a, p_clase);
  c public.competencias;
begin
  select * into c from public.competencias where id = a.competencia_id;
  if c.clase_activa is distinct from j.id and not (j.id = any(c.clases_en_pista)) then
    raise exception 'La categoría % no está en pista. La mesa técnica elige la categoría.', j.categoria;
  end if;
  return j;
end;
$$;

revoke all on function public.acceso_clase_en_pista(public.competencia_accesos, uuid) from public, anon, authenticated;

-- Sacar a pista. Con p_otro_grupo la mesa abre este grupo junto a los que ya
-- están en pista; sin él, como hasta hoy, primero hay que finalizar el que está.
drop function if exists public.acceso_elegir_clase(text, uuid, boolean);

create or replace function public.acceso_elegir_clase(
  p_codigo text,
  p_clase uuid,
  p_manual boolean default false,
  p_otro_grupo boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  j public.juzgamientos;
  abiertas uuid[];
  pendiente text;
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica elige la categoría';
  end if;
  j := public.acceso_clase(a, p_clase);
  if j.fase = 'inscripcion' then
    raise exception 'La categoría % no se ha numerado', j.categoria;
  end if;
  if j.fase = 'cerrada' then
    raise exception 'La categoría % ya se finalizó', j.categoria;
  end if;

  perform 1 from public.competencias where id = a.competencia_id for update;
  abiertas := array_remove(public.clases_en_pista_abiertas(a.competencia_id), j.id);

  if cardinality(abiertas) > 0 and not p_otro_grupo then
    select categoria into pendiente from public.juzgamientos where id = abiertas[1];
    raise exception 'Primero finalice la categoría %, o use «Abrir otro grupo»', pendiente;
  end if;
  if cardinality(abiertas) >= 3 then
    raise exception 'Ya hay % grupos en pista. Finalice uno antes de abrir otro.', cardinality(abiertas);
  end if;

  perform public.captura_reclamar(j.id, p_manual);
  update public.competencias
    set clase_activa = j.id,
        clases_en_pista = case when cardinality(abiertas) > 0 then abiertas else '{}' end
  where id = a.competencia_id;
end;
$$;

grant execute on function public.acceso_elegir_clase(text, uuid, boolean, boolean) to anon, authenticated;

-- El estado de pista trae también los grupos abiertos.
create or replace function public.acceso_estado(p_codigo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
              'origen', e.origen_categoria, 'origenPuesto', e.origen_puesto)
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
$$;
