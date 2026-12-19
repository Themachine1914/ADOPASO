-- Sin límite de grupos en pista: la mesa puede abrir un evento completo
-- (todas las Amazonas, todo Performance...) de una vez. Igual que antes, salvo
-- que ya no se detiene en 3 grupos.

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

  perform public.captura_reclamar(j.id, p_manual);
  update public.competencias
    set clase_activa = j.id,
        clases_en_pista = case when cardinality(abiertas) > 0 then abiertas else '{}' end
  where id = a.competencia_id;
end;
$$;

