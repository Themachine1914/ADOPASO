-- La mesa técnica digita los votos que un juez anotó a mano, en una competencia en vivo.
-- Cada función revisa que el código sea de la mesa y llama a la misma función del juez
-- con el código de ese juez, así que valen las mismas reglas, los mismos votos y el mismo cómputo.

create or replace function public.acceso_mesa_codigo_juez(p_codigo text, p_juez integer)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  juez_codigo text;
begin
  if a.rol <> 'mesa' then
    raise exception 'Solo la mesa técnica digita los votos de un juez';
  end if;
  select x.codigo into juez_codigo
  from public.competencia_accesos x
  where x.competencia_id = a.competencia_id and x.rol = 'juez' and x.juez_puesto = p_juez;
  if juez_codigo is null then
    raise exception 'El juez % no tiene código de acceso en esta competencia', p_juez;
  end if;
  return juez_codigo;
end;
$$;

revoke all on function public.acceso_mesa_codigo_juez(text, integer) from public, anon, authenticated;

create or replace function public.acceso_mesa_votar(
  p_codigo text,
  p_clase uuid,
  p_juez integer,
  p_lugar text,
  p_numero integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.acceso_votar(public.acceso_mesa_codigo_juez(p_codigo, p_juez), p_clase, p_lugar, p_numero, false);
end;
$$;

create or replace function public.acceso_mesa_formato_a(
  p_codigo text,
  p_clase uuid,
  p_juez integer,
  p_numero integer,
  p_marcado boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.acceso_formato_a(public.acceso_mesa_codigo_juez(p_codigo, p_juez), p_clase, p_numero, p_marcado, false);
end;
$$;

create or replace function public.acceso_mesa_excusa_voto(
  p_codigo text,
  p_clase uuid,
  p_juez integer,
  p_numero integer,
  p_motivo text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.acceso_excusa_voto(public.acceso_mesa_codigo_juez(p_codigo, p_juez), p_clase, p_numero, p_motivo, false);
end;
$$;

create or replace function public.acceso_mesa_finalizar_votacion(
  p_codigo text,
  p_clase uuid,
  p_juez integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.acceso_finalizar_votacion(public.acceso_mesa_codigo_juez(p_codigo, p_juez), p_clase, false);
end;
$$;

revoke all on function public.acceso_mesa_votar(text, uuid, integer, text, integer) from public;
revoke all on function public.acceso_mesa_formato_a(text, uuid, integer, integer, boolean) from public;
revoke all on function public.acceso_mesa_excusa_voto(text, uuid, integer, integer, text) from public;
revoke all on function public.acceso_mesa_finalizar_votacion(text, uuid, integer) from public;
grant execute on function public.acceso_mesa_votar(text, uuid, integer, text, integer) to anon, authenticated;
grant execute on function public.acceso_mesa_formato_a(text, uuid, integer, integer, boolean) to anon, authenticated;
grant execute on function public.acceso_mesa_excusa_voto(text, uuid, integer, integer, text) to anon, authenticated;
grant execute on function public.acceso_mesa_finalizar_votacion(text, uuid, integer) to anon, authenticated;
