-- Puntaje nuevo del ranking (pedido de Genesis, 21 dic 2026).
-- Gran campeonatos: Gran Campeón 50, Reservado 45, 1.er finalista 40, 2.º 35, 3.º 30, 4.º 25.
-- Categorías: 1.º 25, 2.º 20, 3.º 15, 4.º 10, 5.º 5.
-- Los puntos se guardan al sincronizar: lo ya sincronizado o importado no cambia.

create or replace function public.puntos_gran_campeonato(p_puesto integer)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_puesto
    when 1 then 50
    when 2 then 45
    when 3 then 40
    when 4 then 35
    when 5 then 30
    when 6 then 25
    else 0
  end
$$;

create or replace function public.puntos_por_puesto(p_puesto integer)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_puesto
    when 1 then 25
    when 2 then 20
    when 3 then 15
    when 4 then 10
    when 5 then 5
    else 0
  end
$$;
