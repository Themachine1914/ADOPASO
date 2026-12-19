-- Interruptor de la mesa técnica para la pre-pista.
-- Mientras la mesa digita una categoría (modo manual), la pre-pista solo mira.
-- Con el interruptor encendido, la pre-pista también confirma participantes y pone
-- números en la categoría en pista, aunque la mesa la esté digitando.
-- Apagado (como hasta hoy) no cambia nada.

alter table public.competencias
  add column if not exists prepista_activa boolean not null default false;

comment on column public.competencias.prepista_activa is
  'La mesa técnica activó la pre-pista: puede confirmar participantes y poner números aunque la mesa digite la categoría.';

-- ¿Puede este código tocar la pre-pista de esta categoría?
create or replace function public.acceso_prepista_puede(a public.competencia_accesos, j public.juzgamientos)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if a.rol = 'prepista' and j.modo_captura = 'manual'
    and not coalesce((select prepista_activa from public.competencias where id = a.competencia_id), false) then
    raise exception 'La mesa técnica está digitando esta categoría. Para confirmar y poner números, la mesa tiene que activar la pre-pista.';
  end if;
end;
$$;

revoke all on function public.acceso_prepista_puede(public.competencia_accesos, public.juzgamientos) from public, anon, authenticated;

-- Solo la mesa técnica enciende o apaga la pre-pista.
create or replace function public.acceso_prepista_activa(p_codigo text, p_activa boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica activa la pre-pista';
  end if;
  update public.competencias
    set prepista_activa = coalesce(p_activa, false)
    where id = a.competencia_id;
end;
$$;

revoke all on function public.acceso_prepista_activa(text, boolean) from public;
grant execute on function public.acceso_prepista_activa(text, boolean) to anon, authenticated;

create or replace function public.acceso_asistencia(
  p_codigo text,
  p_ejemplar uuid,
  p_asistio boolean,
  p_manual boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares;
  j public.juzgamientos;
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Este código no marca asistencia';
  end if;
  select * into e from public.juzgamiento_ejemplares where id = p_ejemplar;
  j := public.acceso_clase_en_pista(a, e.juzgamiento_id);
  if j.fase not in ('prepista', 'formato_a') then
    raise exception 'La pre-pista de esta clase ya cerró';
  end if;
  perform public.acceso_prepista_puede(a, j);
  -- Confirmar no elige el camino: la mesa puede ayudar en vivo y también en digitación.
  update public.juzgamiento_ejemplares set asistio = p_asistio where id = p_ejemplar;
end;
$$;

create or replace function public.acceso_asignar_numeros(
  p_codigo text,
  p_clase uuid,
  p_numeros integer[],
  p_manual boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  j public.juzgamientos;
  cuantos integer;
  numeros integer[];
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Solo la pre-pista o la mesa técnica asignan números';
  end if;
  j := public.acceso_clase(a, p_clase);
  perform 1 from public.juzgamientos where id = j.id for update;
  select * into j from public.juzgamientos where id = j.id;
  if j.fase <> 'prepista' then
    raise exception 'Los números solo se asignan en la pre-pista';
  end if;
  perform public.acceso_prepista_puede(a, j);
  if exists (select 1 from public.juzgamiento_formato_a where juzgamiento_id = j.id)
    or exists (select 1 from public.juzgamiento_votos where juzgamiento_id = j.id)
    or exists (select 1 from public.juzgamiento_excusas_votos where juzgamiento_id = j.id) then
    raise exception 'Los jueces ya marcaron números en esta categoría; no se pueden cambiar';
  end if;

  select array_agg(n order by n) into numeros from unnest(p_numeros) as n;
  select count(*) into cuantos from public.juzgamiento_ejemplares where juzgamiento_id = j.id;
  if coalesce(array_length(numeros, 1), 0) <> cuantos then
    raise exception 'Hacen falta % números, uno para cada ejemplar; llegaron %', cuantos, coalesce(array_length(numeros, 1), 0);
  end if;
  if exists (select 1 from unnest(numeros) as n where n is null or n <= 0) then
    raise exception 'Los números tienen que ser mayores que cero';
  end if;
  if (select count(distinct n) from unnest(numeros) as n) <> cuantos then
    raise exception 'Hay números repetidos';
  end if;

  update public.juzgamiento_ejemplares set numero = null where juzgamiento_id = j.id;
  with orden as (
    select e.id, row_number() over (order by e.nacimiento asc nulls last, e.nombre, e.id) as i
    from public.juzgamiento_ejemplares e
    where e.juzgamiento_id = j.id
  )
  update public.juzgamiento_ejemplares e set numero = numeros[orden.i] from orden where e.id = orden.id;
end;
$$;

create or replace function public.acceso_numero_ejemplar(
  p_codigo text,
  p_clase uuid,
  p_ejemplar uuid,
  p_numero integer,
  p_manual boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  j public.juzgamientos;
  e public.juzgamiento_ejemplares;
  otro uuid;
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Solo la pre-pista o la mesa técnica asignan números';
  end if;
  j := public.acceso_clase(a, p_clase);
  perform 1 from public.juzgamientos where id = j.id for update;
  select * into j from public.juzgamientos where id = j.id;
  if j.fase <> 'prepista' then
    raise exception 'Los números solo se asignan en la pre-pista';
  end if;
  perform public.acceso_prepista_puede(a, j);
  if exists (select 1 from public.juzgamiento_formato_a where juzgamiento_id = j.id)
    or exists (select 1 from public.juzgamiento_votos where juzgamiento_id = j.id)
    or exists (select 1 from public.juzgamiento_excusas_votos where juzgamiento_id = j.id) then
    raise exception 'Los jueces ya marcaron números en esta categoría; no se pueden cambiar';
  end if;
  if p_numero is null or p_numero <= 0 or p_numero > 9999 then
    raise exception 'El número tiene que estar entre 1 y 9999';
  end if;

  select * into e from public.juzgamiento_ejemplares where id = p_ejemplar and juzgamiento_id = j.id;
  if e.id is null then
    raise exception 'El ejemplar no es de esta categoría';
  end if;
  if e.numero = p_numero then
    return;
  end if;

  select id into otro from public.juzgamiento_ejemplares
    where juzgamiento_id = j.id and numero = p_numero and id <> e.id;

  update public.juzgamiento_ejemplares set numero = null where id = e.id;
  if otro is not null then
    update public.juzgamiento_ejemplares set numero = e.numero where id = otro;
  end if;
  update public.juzgamiento_ejemplares set numero = p_numero where id = e.id;
end;
$$;

-- El estado de la pista dice si la pre-pista está activa y si hay código de pre-pista.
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
