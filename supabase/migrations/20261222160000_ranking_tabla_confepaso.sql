-- Ranking con la tabla de puntajes del reglamento de Confepaso (pág. 120), pedido de Genesis 22 dic 2026.
-- Puestos: 10, 8, 6, 4, 2. Gran campeonato: 40, 30, 20, 15, 10, 5.
-- Reemplaza la escala de 20261221160000_ranking_puntaje_nuevo.sql.

create or replace function public.puntos_gran_campeonato(p_puesto integer)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_puesto
    when 1 then 40
    when 2 then 30
    when 3 then 20
    when 4 then 15
    when 5 then 10
    when 6 then 5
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
    when 1 then 10
    when 2 then 8
    when 3 then 6
    when 4 then 4
    when 5 then 2
    else 0
  end
$$;
