-- Edad del niño o de la niña, para elegir la clase de equitación el día de la competencia.

alter table public.montadores
  add column fecha_nacimiento date;

comment on column public.montadores.fecha_nacimiento is
  'Fecha de nacimiento. En equitación sirve para calcular la edad el día de la competencia.';

notify pgrst, 'reload schema';
