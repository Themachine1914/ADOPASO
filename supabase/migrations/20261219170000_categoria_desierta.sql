-- Si no queda ningún caballo en competencia, la categoría se puede cerrar.
-- Queda desierta: no hay puestos y no alimenta el gran campeonato.

create or replace function public.clase_desierta(p_clase uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = p_clase and numero is not null
  )
  and not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = p_clase
      and numero is not null
      and asistio is null
  )
  and not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = p_clase
      and numero is not null
      and asistio is not false
      and excusa is null
  );
$$;

revoke all on function public.clase_desierta(uuid) from public, anon, authenticated;

create or replace function public.acceso_fase(
  p_codigo text,
  p_clase uuid,
  p_fase text,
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
  juez record;
  en_final integer;
  votados integer;
  desierta boolean;
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica cambia la fase';
  end if;
  j := public.acceso_clase_en_pista(a, p_clase);
  if j.fase = 'inscripcion' then
    raise exception 'La inscripción no se ha cerrado';
  end if;
  if p_fase not in ('prepista', 'formato_a', 'individual', 'votacion', 'cerrada') then
    raise exception 'Fase no válida';
  end if;
  if j.es_gran_campeonato and p_fase in ('prepista', 'formato_a') then
    raise exception 'El gran campeonato no tiene pre-pista ni Formato A';
  end if;
  if p_fase = 'formato_a' and not j.con_formato_a then
    raise exception 'Esta categoría no lleva Formato A. Use «Habilitar Formato A» si se eligió mal.';
  end if;
  if j.modo_captura = 'resultados' and p_fase <> 'cerrada' and j.fase <> 'cerrada' then
    raise exception 'En resultados solo se cierra la categoría cuando la votación está completa';
  end if;

  desierta := not j.es_gran_campeonato and public.clase_desierta(j.id);

  if p_fase = 'cerrada' and j.modo_captura = 'resultados' and not j.es_gran_campeonato and not desierta then
    select count(*) into en_final from public.juzgamiento_ejemplares
      where juzgamiento_id = j.id and escogido and excusa is null and asistio is not false;
    if en_final = 0 then
      raise exception 'No queda ningún caballo para votar';
    end if;
    for juez in
      select juez_puesto from public.competencia_accesos
      where competencia_id = j.competencia_id and rol = 'juez'
    loop
      select count(*) into votados from public.juzgamiento_votos
        where juzgamiento_id = j.id and juez_puesto = juez.juez_puesto
          and lugar in ('1', '2', '3', '4', '5');
      if votados < least(5, en_final) then
        raise exception 'Faltan lugares por votar antes de cerrar';
      end if;
      if not public.juez_finalizo(j.id, juez.juez_puesto, 'votacion') then
        raise exception 'Falta finalizar la libreta de un juez';
      end if;
    end loop;
  end if;

  perform public.captura_reclamar(j.id, p_manual);
  if p_fase = 'individual' and not j.con_formato_a and j.fase = 'prepista' then
    update public.juzgamiento_ejemplares
      set escogido = (asistio is true and excusa is null)
      where juzgamiento_id = j.id;
  end if;
  if p_fase = 'cerrada' and not j.es_gran_campeonato then
    update public.juzgamientos set fase = p_fase where id = j.id;
    if not desierta then
      perform public.alimentar_gran_campeonato(j.id);
    end if;
  elsif j.fase = 'cerrada' and not j.es_gran_campeonato then
    perform public.retirar_clasificados(j.id);
    update public.juzgamientos set fase = p_fase where id = j.id;
  else
    update public.juzgamientos set fase = p_fase where id = j.id;
  end if;
end;
$$;

revoke all on function public.acceso_fase(text, uuid, text, boolean) from public;
grant execute on function public.acceso_fase(text, uuid, text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
