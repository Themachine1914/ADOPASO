-- Directiva que se publica en «Nosotros».
-- El visitante solo lee a quienes están activos.
-- Cada cargo de la mesa (presidente, vicepresidente, secretario, tesorero)
-- admite una sola persona activa. Los vocales no tienen ese límite.

create table public.directiva (
  id bigint generated always as identity primary key,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 120),
  cargo text not null check (cargo in ('presidente', 'vicepresidente', 'secretario', 'tesorero', 'vocal')),
  orden integer not null default 0 check (orden >= 0 and orden <= 9999),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

comment on table public.directiva is
  'Miembros de la directiva de ADOPASO publicados en la página Nosotros.';

create unique index directiva_cargo_activo_unico
  on public.directiva (cargo)
  where activo and cargo <> 'vocal';

alter table public.directiva enable row level security;

revoke all on table public.directiva from public, anon, authenticated;
grant select on table public.directiva to anon;
grant select, insert, update, delete on table public.directiva to authenticated;
grant select, insert, update, delete on table public.directiva to service_role;
grant usage, select on sequence public.directiva_id_seq to authenticated, service_role;

create policy directiva_publica on public.directiva
  for select to anon
  using (activo);

create policy directiva_leer on public.directiva
  for select to authenticated
  using (activo or (select public.es_admin()));

create policy directiva_insertar on public.directiva
  for insert to authenticated
  with check ((select public.es_admin()));

create policy directiva_actualizar on public.directiva
  for update to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

create policy directiva_borrar on public.directiva
  for delete to authenticated
  using ((select public.es_admin()));

insert into public.directiva (nombre, cargo, orden) values
  ('Pablo Peguero', 'presidente', 1),
  ('Fernando Núñez', 'vicepresidente', 2),
  ('Amado Núñez', 'secretario', 3),
  ('Carlos Liriano', 'tesorero', 4),
  ('José Asilis Mera', 'vocal', 1),
  ('Josué González', 'vocal', 2),
  ('Emil Chahin', 'vocal', 3),
  ('Daniel Mena', 'vocal', 4),
  ('Margarita Gil', 'vocal', 5),
  ('Ricardo Rodriguez', 'vocal', 6),
  ('Arnulfo Gutiérrez', 'vocal', 7),
  ('Frankie Báez', 'vocal', 8),
  ('Manuel Marranzini', 'vocal', 9);
