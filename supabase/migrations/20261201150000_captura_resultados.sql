-- Tercer camino de una categoría: la competencia ya pasó.
-- Una persona digita la votación final de cada juez y la excusa de un inscrito.
-- No hay pre-pista ni Formato A. El gran campeonato no usa este camino:
-- ahí una sola persona digita, en la competencia o después, con Anotar a mano.

alter table public.juzgamientos
  drop constraint if exists juzgamientos_modo_captura_check;

alter table public.juzgamientos
  add constraint juzgamientos_modo_captura_check
  check (modo_captura is null or modo_captura in ('manual', 'en_vivo', 'resultados'));

comment on column public.juzgamientos.modo_captura is
  'manual: en la competencia, pre-pista y un digitador. en_vivo: jueces y mesa. resultados: la competencia ya pasó y una persona digita la votación. Nulo hasta elegir camino.';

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

  if actual = 'resultados' and not coalesce(p_manual, false) then
    raise exception 'Esta categoría se está digitando después de la competencia. Los puestos no pueden modificarla.';
  end if;

  if actual = 'manual' and not coalesce(p_manual, false) then
    raise exception 'Esta categoría se está capturando a mano. Los puestos no pueden modificarla.';
  end if;

  if actual = 'en_vivo' and coalesce(p_manual, false) then
    raise exception 'Esta categoría ya se está juzgando en vivo. No se puede capturar a mano.';
  end if;
end;
$$;

revoke all on function public.captura_reclamar(uuid, boolean) from public, anon, authenticated;

-- Abre la digitación de resultados. La inscripción ya está cerrada y numerada.
create or replace function public.acceso_abrir_resultados(p_codigo text, p_clase uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  j public.juzgamientos;
  actual public.juzgamientos;
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica digita los resultados';
  end if;
  j := public.acceso_clase(a, p_clase);
  if j.es_gran_campeonato then
    raise exception 'En el gran campeonato se digita con Anotar a mano';
  end if;
  if j.fase = 'cerrada' then
    raise exception 'Esta categoría ya se finalizó';
  end if;
  if j.modo_captura is not null and j.modo_captura <> 'resultados' then
    raise exception 'Esta categoría ya se está capturando por otro camino';
  end if;
  if j.fase <> 'prepista' and j.modo_captura is distinct from 'resultados' then
    raise exception 'Primero cierre la inscripción y numere la categoría';
  end if;
  if not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = j.id and numero is not null
  ) then
    raise exception 'Esta categoría no tiene caballos numerados';
  end if;

  select x.* into actual
  from public.competencias c
  left join public.juzgamientos x on x.id = c.clase_activa
  where c.id = a.competencia_id
  for update of c;
  if actual.id is not null and actual.id <> j.id and actual.fase <> 'cerrada' then
    raise exception 'Primero finalice la categoría %', actual.categoria;
  end if;

  if j.modo_captura is null then
    update public.juzgamiento_ejemplares
      set asistio = true, escogido = true
      where juzgamiento_id = j.id and numero is not null and excusa is null;
    update public.juzgamientos
      set modo_captura = 'resultados',
          captura_iniciada_en = now(),
          con_formato_a = false,
          fase = 'votacion'
      where id = j.id;
  end if;

  update public.competencias set clase_activa = j.id, estado = 'en_curso'
  where id = a.competencia_id and estado <> 'finalizada';
end;
$$;

revoke all on function public.acceso_abrir_resultados(text, uuid) from public;
grant execute on function public.acceso_abrir_resultados(text, uuid) to anon, authenticated;

-- Marca o quita la excusa de un inscrito. No pide el voto de cada juez.
create or replace function public.acceso_excusar_resultado(
  p_codigo text,
  p_clase uuid,
  p_numero integer,
  p_motivo text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  j public.juzgamientos;
  motivo text := nullif(p_motivo, '');
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica digita los resultados';
  end if;
  j := public.acceso_clase_en_pista(a, p_clase);
  if j.modo_captura <> 'resultados' then
    raise exception 'Esta categoría no se está digitando como resultados';
  end if;
  if j.fase <> 'votacion' then
    raise exception 'Esta categoría ya no admite excusas';
  end if;
  if motivo is not null
     and motivo not in ('indocilidad', 'fuera_modalidad', 'solicitud_exhibidor', 'sanitaria') then
    raise exception 'Motivo de excusa no válido';
  end if;
  if not exists (
    select 1 from public.juzgamiento_ejemplares
    where juzgamiento_id = j.id and numero = p_numero and asistio is not false
  ) then
    raise exception 'El número % no está inscrito', p_numero;
  end if;

  perform public.captura_reclamar(j.id, true);
  update public.juzgamiento_ejemplares
    set excusa = motivo,
        excusa_fase = case when motivo is null then null else 'votacion' end
    where juzgamiento_id = j.id and numero = p_numero;

  if motivo is not null then
    delete from public.juzgamiento_votos
    where juzgamiento_id = j.id and ejemplar_numero = p_numero;
  end if;
  delete from public.juzgamiento_finalizados
  where juzgamiento_id = j.id and fase = 'votacion';
end;
$$;

revoke all on function public.acceso_excusar_resultado(text, uuid, integer, text) from public;
grant execute on function public.acceso_excusar_resultado(text, uuid, integer, text) to anon, authenticated;

-- Cerrar una categoría de resultados exige la libreta completa de cada juez.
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
  if j.modo_captura = 'resultados' and p_fase <> 'cerrada' then
    raise exception 'En resultados solo se cierra la categoría cuando la votación está completa';
  end if;

  if p_fase = 'cerrada' and j.modo_captura = 'resultados' and not j.es_gran_campeonato then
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
    perform public.alimentar_gran_campeonato(j.id);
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
