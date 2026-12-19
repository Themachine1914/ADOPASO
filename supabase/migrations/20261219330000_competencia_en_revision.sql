-- Cerrar el día y dejar la competencia en revisión (pedido de Genesis, 5ta puntuable 19-dic-2026).
-- Al terminar la jornada el administrador cierra la competencia aunque falten categorías por revisar.
-- En revisión: nada queda en pista y los códigos de jueces y pre-pista dejan de entrar en sus
-- tablets. Siguen funcionando el código de la mesa técnica y, con la sesión de administrador
-- abierta, los de los jueces, porque «Digitar resultados» y «Digitar de respaldo» los usan.
-- La sincronización con el ranking sigue siendo un paso aparte, cuando todas las categorías
-- estén cerradas. Reabrir la competencia quita la marca.

alter table public.competencias
  add column if not exists en_revision boolean not null default false;

comment on column public.competencias.en_revision is
  'Jornada terminada: solo la mesa técnica y el administrador siguen trabajando hasta sincronizar.';

create or replace function public.acceso_validar(p_codigo text)
returns public.competencia_accesos
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos;
  revision boolean;
begin
  select x.* into a
  from public.competencia_accesos x
  join public.competencias c on c.id = x.competencia_id
  where x.codigo = upper(trim(p_codigo)) and c.estado <> 'finalizada';
  if a.codigo is null then
    raise exception 'Código no válido o competencia finalizada';
  end if;
  select c.en_revision into revision from public.competencias c where c.id = a.competencia_id;
  -- El administrador conectado sigue usando los códigos de jueces al digitar resultados.
  if revision and a.rol <> 'mesa' and not coalesce(public.es_admin(), false) then
    raise exception 'La competencia ya se cerró y está en revisión. Este código ya no entra.';
  end if;
  return a;
end;
$$;

notify pgrst, 'reload schema';
