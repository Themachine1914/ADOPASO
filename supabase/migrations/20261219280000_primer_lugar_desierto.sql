-- Primer lugar desierto (pedido de Genesis, 5ta puntuable 19-dic-2026).
-- Los jueces pueden no elegir un primero: el mejor de la hoja de cómputo queda 2.º, el siguiente 3.º…
-- y la categoría no manda a nadie al gran campeonato. La mesa técnica lo marca antes de finalizar.
-- Las tres funciones vivas se cambian con replace() sobre su definición actual, para no perder
-- nada de lo que ya tienen; si el texto esperado no está, la migración falla y no cambia nada.

alter table public.juzgamientos
  add column if not exists primero_desierto boolean not null default false;

-- Mesa técnica: marca o quita el primer lugar desierto mientras la categoría no esté finalizada.
create or replace function public.acceso_primero_desierto(
  p_codigo text,
  p_clase uuid,
  p_desierto boolean,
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
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica marca el primer lugar desierto';
  end if;
  j := public.acceso_clase_en_pista(a, p_clase);
  if j.es_gran_campeonato then
    raise exception 'El gran campeonato no tiene primer lugar desierto';
  end if;
  if j.fase = 'cerrada' then
    raise exception 'La categoría % ya se finalizó. Reábrala para cambiar el primer lugar.', j.categoria;
  end if;
  if j.fase = 'inscripcion' then
    raise exception 'La inscripción no se ha cerrado';
  end if;
  perform public.captura_reclamar(j.id, p_manual);
  update public.juzgamientos set primero_desierto = coalesce(p_desierto, false) where id = j.id;
end;
$$;

grant execute on function public.acceso_primero_desierto(text, uuid, boolean, boolean) to anon, authenticated;

do $migracion$
declare
  def text;
  nuevo text;
begin
  -- 1. La mesa, los jueces y el administrador ven la marca en cada categoría.
  def := pg_get_functiondef('public.acceso_estado(text)'::regprocedure);
  nuevo := replace(def,
    $a$'esGranCampeonato', j.es_gran_campeonato,$a$,
    $a$'esGranCampeonato', j.es_gran_campeonato,
        'primeroDesierto', j.primero_desierto,$a$);
  if nuevo = def then
    raise exception 'acceso_estado no tiene el texto esperado';
  end if;
  execute nuevo;

  -- 2. Resultados y puntos: con el primero desierto, todos bajan un puesto.
  def := pg_get_functiondef('public.resultados_competencia(uuid)'::regprocedure);
  nuevo := replace(def,
    $a$select j.id as clase_id, j.categoria, j.evento_codigo, j.fase, j.orden, j.es_gran_campeonato,$a$,
    $a$select j.id as clase_id, j.categoria, j.evento_codigo, j.fase, j.orden, j.es_gran_campeonato,
      j.primero_desierto,$a$);
  nuevo := replace(nuevo,
    $a$order by b.total_final, b.l0 desc, b.l1 desc, b.l2 desc, b.l3 desc, b.l4 desc, b.l5 desc, b.l6 desc, b.numero
        )::integer$a$,
    $a$order by b.total_final, b.l0 desc, b.l1 desc, b.l2 desc, b.l3 desc, b.l4 desc, b.l5 desc, b.l6 desc, b.numero
        )::integer + case when b.primero_desierto and not b.es_gran_campeonato then 1 else 0 end$a$);
  if nuevo = def or position('j.primero_desierto' in nuevo) = 0 or position('b.primero_desierto' in nuevo) = 0 then
    raise exception 'resultados_competencia no tiene el texto esperado';
  end if;
  execute nuevo;

  -- 3. Sin primer lugar, la categoría no manda a nadie al gran campeonato.
  def := pg_get_functiondef('public.alimentar_gran_campeonato(uuid)'::regprocedure);
  nuevo := replace(def,
    $a$  if j.evento_codigo is null then
    return;
  end if;$a$,
    $a$  if j.evento_codigo is null then
    return;
  end if;
  if j.primero_desierto then
    return;
  end if;$a$);
  if nuevo = def then
    raise exception 'alimentar_gran_campeonato no tiene el texto esperado';
  end if;
  execute nuevo;
end
$migracion$;
