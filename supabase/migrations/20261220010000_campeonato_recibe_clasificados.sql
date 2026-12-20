-- Al finalizar una categoría, su 1.º y 2.º entran al gran campeonato aunque ese campeonato
-- ya esté abierto en pista (cambio de «Campeonato abierto sigue recibiendo clasificados»).
-- El candado de «no agregar caballos a una categoría en juzgamiento» lo impedía y la mesa
-- no podía finalizar la categoría (pasó con Yeguas Paso Fino 78-100 y la Gran Campeona Paso Fino).
-- Ahora el candado deja pasar solo a los clasificados que manda el sistema (con origen_clase)
-- a un gran campeonato que no esté cerrado. Lo demás sigue igual.

create or replace function public.inscribir_solo_antes_de_juzgar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j public.juzgamientos;
begin
  select * into j from public.juzgamientos where id = new.juzgamiento_id;
  if j.competencia_id is not null and j.fase not in ('inscripcion', 'prepista')
    and not (j.es_gran_campeonato and new.origen_clase is not null and j.fase <> 'cerrada') then
    raise exception 'La categoría % ya está en juzgamiento; no se le pueden agregar caballos', j.categoria;
  end if;
  return new;
end;
$$;
