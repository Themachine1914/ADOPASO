-- Jinetes y amazonas: la misma ficha de montadores, con una clasificación.
-- En la sincronización, esas clases dan puntos solo a quien monta (el niño o la niña).

alter table public.montadores
  add column clasificacion text;

alter table public.montadores
  add constraint montadores_clasificacion_check
  check (clasificacion is null or clasificacion in ('jinete', 'amazona'));

comment on column public.montadores.clasificacion is
  'Vacío: monta en las clases de caballos. jinete o amazona: compite en equitación.';

create index montadores_clasificacion_idx
  on public.montadores (clasificacion)
  where clasificacion is not null;

-- Igual que la versión anterior, salvo los puntos de las clases de equitación.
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
    case when public.clase_jinete(r.categoria) is not null then 0 else r.puntos end,
    case when public.clase_jinete(r.categoria) is not null then 0 else r.puntos end,
    case when public.clase_jinete(r.categoria) is not null then 0 else r.puntos end,
    r.puntos,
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

notify pgrst, 'reload schema';
