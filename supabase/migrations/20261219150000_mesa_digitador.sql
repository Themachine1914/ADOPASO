-- La mesa técnica (y el administrador, de respaldo) digita la categoría completa:
-- asistencia, números y libretas de cada juez. Mientras la mesa digita, jueces y
-- pre-pista solo miran. Si una categoría ya iba en vivo, la mesa puede tomarla.

comment on column public.juzgamientos.modo_captura is
  'manual: la mesa técnica o el administrador digitan. en_vivo: jueces y mesa. resultados: la competencia ya pasó. Nulo hasta elegir camino.';

create or replace function public.captura_reclamar(p_clase uuid, p_manual boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actual text;
begin
  select modo_captura into actual
  from public.juzgamientos
  where id = p_clase
  for update;

  if not found then
    raise exception 'La categoría no existe';
  end if;

  if actual is null then
    update public.juzgamientos
      set modo_captura = case when coalesce(p_manual, false) then 'manual' else 'en_vivo' end,
          captura_iniciada_en = now()
      where id = p_clase;
    return;
  end if;

  -- La mesa o el administrador toman una categoría que iba en vivo.
  if actual = 'en_vivo' and coalesce(p_manual, false) then
    update public.juzgamientos
      set modo_captura = 'manual',
          captura_iniciada_en = coalesce(captura_iniciada_en, now())
      where id = p_clase;
    return;
  end if;

  if actual = 'resultados' and not coalesce(p_manual, false) then
    raise exception 'Esta categoría se está digitando después de la competencia. Los puestos no pueden modificarla.';
  end if;

  if actual = 'manual' and not coalesce(p_manual, false) then
    raise exception 'La mesa técnica está digitando esta categoría. Los demás puestos solo pueden mirar.';
  end if;
end;
$$;

revoke all on function public.captura_reclamar(uuid, boolean) from public, anon, authenticated;

-- Puesto del juez cuya libreta se anota. El juez usa el suyo; la mesa indica el puesto.
create or replace function public.acceso_puesto_juez(a public.competencia_accesos, p_juez integer)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if a.rol = 'juez' then
    if a.juez_puesto is null then
      raise exception 'Este código de juez no tiene puesto';
    end if;
    return a.juez_puesto;
  end if;
  if a.rol = 'mesa' then
    if p_juez is null then
      raise exception 'Indique el juez cuya libreta se anota';
    end if;
    if not exists (
      select 1 from public.competencia_accesos
      where competencia_id = a.competencia_id and rol = 'juez' and juez_puesto = p_juez
    ) then
      raise exception 'Ese juez no tiene código en esta competencia';
    end if;
    return p_juez;
  end if;
  raise exception 'Este código no anota libretas de juez';
end;
$$;

revoke all on function public.acceso_puesto_juez(public.competencia_accesos, integer) from public, anon, authenticated;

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
  if a.rol = 'prepista' and j.modo_captura = 'manual' then
    raise exception 'La mesa técnica está digitando esta categoría. Los demás puestos solo pueden mirar.';
  end if;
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
  if a.rol = 'prepista' and j.modo_captura = 'manual' then
    raise exception 'La mesa técnica está digitando esta categoría. Los demás puestos solo pueden mirar.';
  end if;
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
  if a.rol = 'prepista' and j.modo_captura = 'manual' then
    raise exception 'La mesa técnica está digitando esta categoría. Los demás puestos solo pueden mirar.';
  end if;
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

drop function if exists public.acceso_formato_a(text, uuid, integer, boolean, boolean);

create function public.acceso_formato_a(
  p_codigo text,
  p_clase uuid,
  p_numero integer,
  p_marcado boolean,
  p_manual boolean default false,
  p_juez integer default null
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
  marcados integer;
  manual boolean := coalesce(p_manual, false) or a.rol = 'mesa';
begin
  puesto := public.acceso_puesto_juez(a, p_juez);
  j := public.acceso_clase_en_pista(a, p_clase);
  if j.fase <> 'formato_a' then
    raise exception 'El formato A de esta clase no está abierto';
  end if;
  if public.juez_finalizo(j.id, puesto, 'formato_a') then
    raise exception 'Ya finalizó su formato A en esta categoría';
  end if;
  perform public.captura_reclamar(j.id, manual);
  if not p_marcado then
    delete from public.juzgamiento_formato_a
    where juzgamiento_id = j.id and juez_puesto = puesto and ejemplar_numero = p_numero;
    return;
  end if;
  if not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = j.id and numero = p_numero and asistio is not false and excusa is null
  ) then
    raise exception 'El número % no está en pista', p_numero;
  end if;
  perform 1 from public.juzgamientos where id = j.id for update;
  select count(*) into marcados from public.juzgamiento_formato_a
    where juzgamiento_id = j.id and juez_puesto = puesto and ejemplar_numero <> p_numero;
  if marcados >= 6 then
    raise exception 'Máximo 6 ejemplares por juez en el formato A';
  end if;
  insert into public.juzgamiento_formato_a (juzgamiento_id, juez_puesto, ejemplar_numero)
  values (j.id, puesto, p_numero) on conflict do nothing;
end;
$$;

revoke execute on function public.acceso_formato_a(text, uuid, integer, boolean, boolean, integer) from public;
grant execute on function public.acceso_formato_a(text, uuid, integer, boolean, boolean, integer) to anon, authenticated;

drop function if exists public.acceso_votar(text, uuid, text, integer, boolean);

create function public.acceso_votar(
  p_codigo text,
  p_clase uuid,
  p_lugar text,
  p_numero integer,
  p_manual boolean default false,
  p_juez integer default null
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

revoke execute on function public.acceso_votar(text, uuid, text, integer, boolean, integer) from public;
grant execute on function public.acceso_votar(text, uuid, text, integer, boolean, integer) to anon, authenticated;

drop function if exists public.acceso_finalizar_votacion(text, uuid, boolean);

create function public.acceso_finalizar_votacion(
  p_codigo text,
  p_clase uuid,
  p_manual boolean default false,
  p_juez integer default null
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
  en_final integer;
  votados integer;
  manual boolean := coalesce(p_manual, false) or a.rol = 'mesa';
begin
  puesto := public.acceso_puesto_juez(a, p_juez);
  j := public.acceso_clase_en_pista(a, p_clase);
  if j.fase = 'formato_a' then
    if not exists (
      select 1 from public.juzgamiento_formato_a where juzgamiento_id = j.id and juez_puesto = puesto
    ) and exists (
      select 1 from public.juzgamiento_ejemplares
      where juzgamiento_id = j.id and numero is not null and asistio is not false and excusa is null
    ) then
      raise exception 'Marque al menos un ejemplar antes de finalizar';
    end if;
  elsif j.fase = 'votacion' then
    select count(*) into en_final from public.juzgamiento_ejemplares
      where juzgamiento_id = j.id and escogido and excusa is null and asistio is not false;
    if j.es_gran_campeonato then
      select count(*) into votados from public.juzgamiento_votos
        where juzgamiento_id = j.id and juez_puesto = puesto
          and lugar in ('GC', 'GCR', '1', '2', '3', '4');
      if votados < least(6, en_final) then
        raise exception 'Faltan lugares por votar antes de finalizar';
      end if;
    else
      select count(*) into votados from public.juzgamiento_votos
        where juzgamiento_id = j.id and juez_puesto = puesto and lugar in ('1', '2', '3', '4', '5');
      if votados < least(5, en_final) then
        raise exception 'Faltan lugares por votar antes de finalizar';
      end if;
    end if;
  else
    raise exception 'En esta fase no hay votación que finalizar';
  end if;
  perform public.captura_reclamar(j.id, manual);
  insert into public.juzgamiento_finalizados (juzgamiento_id, juez_puesto, fase)
  values (j.id, puesto, j.fase) on conflict do nothing;
end;
$$;

revoke execute on function public.acceso_finalizar_votacion(text, uuid, boolean, integer) from public;
grant execute on function public.acceso_finalizar_votacion(text, uuid, boolean, integer) to anon, authenticated;

drop function if exists public.acceso_excusa_voto(text, uuid, integer, text, boolean);

create function public.acceso_excusa_voto(
  p_codigo text,
  p_clase uuid,
  p_numero integer,
  p_motivo text,
  p_manual boolean default false,
  p_juez integer default null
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
  if j.fase not in ('formato_a', 'individual', 'votacion') then
    raise exception 'En esta fase no se excusa';
  end if;
  if j.fase <> 'individual'
     and public.juez_finalizo(j.id, puesto, case when j.fase = 'votacion' then 'votacion' else 'formato_a' end) then
    raise exception 'Ya finalizó su votación en esta fase';
  end if;
  if not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = j.id and numero = p_numero and asistio is not false
  ) then
    raise exception 'El número % no está en pista', p_numero;
  end if;
  if nullif(p_motivo, '') is not null
     and p_motivo not in ('indocilidad', 'fuera_modalidad', 'solicitud_exhibidor', 'sanitaria') then
    raise exception 'Motivo de excusa no válido';
  end if;
  perform public.captura_reclamar(j.id, manual);
  perform 1 from public.juzgamientos where id = j.id for update;
  if nullif(p_motivo, '') is null then
    delete from public.juzgamiento_excusas_votos
    where juzgamiento_id = j.id and juez_puesto = puesto and ejemplar_numero = p_numero;
  else
    insert into public.juzgamiento_excusas_votos (juzgamiento_id, juez_puesto, ejemplar_numero, motivo)
    values (j.id, puesto, p_numero, p_motivo)
    on conflict (juzgamiento_id, juez_puesto, ejemplar_numero)
    do update set motivo = excluded.motivo, votado_en = now();
  end if;
  perform public.recalcular_excusa(j.id, p_numero);
end;
$$;

revoke execute on function public.acceso_excusa_voto(text, uuid, integer, text, boolean, integer) from public;
grant execute on function public.acceso_excusa_voto(text, uuid, integer, text, boolean, integer) to anon, authenticated;

notify pgrst, 'reload schema';
