-- Al digitar resultados, la excusa de un inscrito ocurre en la votación final.
-- excusa_fase solo admite 'formato_a' o 'final'; 'votacion' rompía el check.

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
        excusa_fase = case when motivo is null then null else 'final' end,
        escogido = motivo is null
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

notify pgrst, 'reload schema';
