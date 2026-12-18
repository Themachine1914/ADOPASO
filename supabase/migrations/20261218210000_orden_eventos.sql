-- Orden del programa de una competencia, pedido por la asociación:
-- Bellas formas, Placer, Performance, Equitación, Diagonales (trote y galope,
-- trocha y galope, trocha pura) y Paso fino. La ratificación de fuera de concurso
-- va justo después de «Caballos paso fino mayor de 101 meses».
-- Cada modalidad cierra con su clase de capones. Dueños montando y lote de cría, al final.
-- Los gran campeonatos siguen al final de todo (orden 10000).

alter table public.eventos add column if not exists orden integer;

with programa as (
  select codigo, posicion from unnest(array[
    -- Bellas formas
    1, 2, 3, 4, 139,
    -- Placer
    9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 138,
    -- Performance
    35, 36, 37, 38, 137,
    -- Equitación: amazonas y jinetes, por edad
    41, 42, 43, 44, 45, 46, 47, 48,
    92, 93, 94, 95, 96, 97, 98, 66,
    -- Diagonales: trote y galope
    23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 142,
    -- Diagonales: trocha y galope
    65, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 141,
    -- Diagonales: trocha pura
    99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 140,
    -- Paso fino, con la ratificación después de caballos mayores de 101 meses
    49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 143, 136,
    -- Otras clases
    112, 113, 135
  ]) with ordinality as t(codigo, posicion)
)
update public.eventos e
set orden = p.posicion * 10
from programa p
where e.codigo = p.codigo;

comment on column public.eventos.orden is
  'Posición de la categoría en el programa de la competencia. Las clases nuevas toman este orden.';

-- Toda clase nueva de una competencia toma el orden de su categoría.
create or replace function public.juzgamiento_orden_del_evento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.es_gran_campeonato and new.evento_codigo is not null then
    new.orden := coalesce(
      (select e.orden from public.eventos e where e.codigo = new.evento_codigo),
      new.orden
    );
  end if;
  return new;
end;
$$;

drop trigger if exists juzgamientos_orden_del_evento on public.juzgamientos;
create trigger juzgamientos_orden_del_evento
  before insert on public.juzgamientos
  for each row execute function public.juzgamiento_orden_del_evento();

-- Las competencias que no han terminado toman el orden nuevo. Las finalizadas quedan igual.
update public.juzgamientos j
set orden = e.orden
from public.eventos e, public.competencias c
where e.codigo = j.evento_codigo
  and c.id = j.competencia_id
  and c.estado <> 'finalizada'
  and not j.es_gran_campeonato
  and e.orden is not null
  and j.orden is distinct from e.orden;
