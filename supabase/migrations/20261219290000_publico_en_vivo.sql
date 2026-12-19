-- Pantalla pública «En vivo»: el público ve la categoría que está en pista, el voto de cada juez
-- en cuanto ese juez cierra su libreta, y las categorías ya cerradas con todos sus votos.
-- Solo lectura. Las tablas siguen cerradas para anon: todo sale de esta función, que entrega
-- únicamente datos que ya son públicos en el sitio (ejemplar, número, montador, propietario,
-- criador, padre, madre) y los votos. Nada de códigos de acceso, notas de excusa, teléfonos ni
-- simulaciones. Un voto que el juez todavía está marcando no sale.

create or replace function public.publico_en_vivo(p_competencia uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.competencias;
begin
  if p_competencia is not null then
    select * into c from public.competencias
    where id = p_competencia and not simulacion and estado in ('en_curso', 'finalizada');
  else
    select * into c from public.competencias
    where not simulacion and estado = 'en_curso'
    order by fecha desc, creado_en desc
    limit 1;
    if not found then
      select * into c from public.competencias
      where not simulacion and estado = 'finalizada'
      order by fecha desc, creado_en desc
      limit 1;
    end if;
  end if;

  if c.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'competencia', jsonb_build_object(
      'id', c.id,
      'nombre', c.nombre,
      'fecha', c.fecha,
      'lugar', c.lugar,
      'estado', c.estado,
      'estiloJueces', coalesce(c.etiqueta_jueces, 'numero')
    ),
    'enPista', to_jsonb(public.clases_en_pista_abiertas(c.id)),
    'ahora', now(),
    'clases', coalesce((
      select jsonb_agg(clase order by (clase ->> 'orden')::integer nulls last, clase ->> 'categoria')
      from (
        select jsonb_build_object(
          'id', j.id,
          'categoria', j.categoria,
          'orden', j.orden,
          'fase', j.fase,
          'esGranCampeonato', coalesce(j.es_gran_campeonato, false),
          'primeroDesierto', coalesce(j.primero_desierto, false),
          'conFormatoA', coalesce(j.con_formato_a, false),
          'jueces', coalesce((
            select jsonb_agg(jj.puesto order by jj.puesto)
            from public.juzgamiento_jueces jj where jj.juzgamiento_id = j.id
          ), '[]'::jsonb),
          -- Jueces que ya cerraron su libreta de la votación final.
          'finalizados', coalesce((
            select jsonb_agg(f.juez_puesto order by f.juez_puesto)
            from public.juzgamiento_finalizados f
            where f.juzgamiento_id = j.id and f.fase = 'votacion'
          ), '[]'::jsonb),
          'cerradaEn', (
            select max(f.finalizado_en) from public.juzgamiento_finalizados f
            where f.juzgamiento_id = j.id and j.fase = 'cerrada'
          ),
          'ejemplares', coalesce((
            select jsonb_agg(jsonb_build_object(
              'numero', e.numero,
              'nombre', e.nombre,
              'montador', e.montador,
              'propietario', e.propietario,
              'criador', e.criador,
              'padre', e.padre,
              'madre', e.madre,
              'escogido', coalesce(e.escogido, false),
              'excusado', e.excusa is not null or e.excusa_prepista is not null,
              'noAsistio', e.asistio is false and e.excusa is null and e.excusa_prepista is null
            ) order by e.numero)
            from public.juzgamiento_ejemplares e
            where e.juzgamiento_id = j.id and e.numero is not null
          ), '[]'::jsonb),
          -- Con la categoría cerrada salen todos los votos; mientras se vota, solo los de las
          -- libretas cerradas.
          'votos', coalesce((
            select jsonb_agg(jsonb_build_object(
              'juez', v.juez_puesto, 'lugar', v.lugar, 'numero', v.ejemplar_numero
            ) order by v.juez_puesto, v.lugar)
            from public.juzgamiento_votos v
            where v.juzgamiento_id = j.id
              and (
                j.fase = 'cerrada'
                or (j.fase = 'votacion' and exists (
                  select 1 from public.juzgamiento_finalizados f
                  where f.juzgamiento_id = j.id and f.juez_puesto = v.juez_puesto and f.fase = 'votacion'
                ))
              )
          ), '[]'::jsonb)
        ) as clase
        from public.juzgamientos j
        where j.competencia_id = c.id and j.fase <> 'inscripcion'
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

comment on function public.publico_en_vivo(uuid) is
  'Pantalla pública En vivo: categorías en pista, votos de libretas cerradas y categorías cerradas. Solo lectura.';

revoke execute on function public.publico_en_vivo(uuid) from public;
grant execute on function public.publico_en_vivo(uuid) to anon, authenticated;
