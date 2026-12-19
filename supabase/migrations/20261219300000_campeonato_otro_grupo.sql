-- El gran campeonato se puede abrir como otro grupo en pista, igual que una
-- categoría: no hace falta finalizar los grupos que ya están en pista.
-- Sin p_otro_grupo funciona como antes (pide finalizar lo que está en pista).

drop function if exists public.acceso_abrir_gran_campeonato(text, uuid, boolean);

create or replace function public.acceso_abrir_gran_campeonato(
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
    raise exception 'Solo la mesa técnica abre el gran campeonato';
  end if;
  j := public.acceso_clase(a, p_clase);
  if not j.es_gran_campeonato then
    raise exception 'Esta categoría no es un gran campeonato';
  end if;
  if j.fase = 'cerrada' then
    raise exception 'Este gran campeonato ya se finalizó';
  end if;
  if not exists (
    select 1 from public.juzgamiento_ejemplares where juzgamiento_id = j.id and numero is not null
  ) then
    raise exception 'Todavía no hay clasificados en este gran campeonato';
  end if;

  perform 1 from public.competencias where id = a.competencia_id for update;
  abiertas := array_remove(public.clases_en_pista_abiertas(a.competencia_id), j.id);
  if cardinality(abiertas) > 0 and not p_otro_grupo then
    select categoria into pendiente from public.juzgamientos where id = abiertas[1];
    raise exception 'Primero finalice la categoría %, o use «Abrir otro grupo»', pendiente;
  end if;

  perform public.captura_reclamar(j.id, p_manual);
  if j.fase = 'inscripcion' then
    update public.juzgamiento_ejemplares
      set asistio = true, escogido = true
      where juzgamiento_id = j.id and numero is not null and excusa is null;
    update public.juzgamientos
      set fase = 'individual', con_formato_a = false
      where id = j.id;
  end if;
  update public.competencias
    set clase_activa = j.id,
        clases_en_pista = case when cardinality(abiertas) > 0 then abiertas else '{}' end,
        estado = 'en_curso'
  where id = a.competencia_id and estado <> 'finalizada';
end;
$$;

grant execute on function public.acceso_abrir_gran_campeonato(text, uuid, boolean, boolean) to anon, authenticated;
