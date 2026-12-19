-- Pre-pista: borrar una foto o un video de una excusa, y cambiar o corregir el montador.

-- 1) Borrar archivos de una excusa de pre-pista.
alter table public.prepista_excusa_archivos
  add column if not exists borrar_hasta timestamptz;

create or replace function public.prepista_archivo_permitido(p_ruta text, p_para text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.prepista_excusa_archivos ar
    where ar.ruta = p_ruta
      and case
            when p_para = 'subir' then coalesce(ar.escritura_hasta > now(), false)
            when p_para = 'borrar' then coalesce(ar.borrar_hasta > now(), false)
            else coalesce(ar.lectura_hasta > now(), false) or coalesce(ar.escritura_hasta > now(), false)
              or coalesce(ar.borrar_hasta > now(), false)
          end
  );
$$;

create policy "pre-pista borra excusas con permiso" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'prepista-excusas' and public.prepista_archivo_permitido(name, 'borrar'));

-- Archivo de una excusa de esta competencia que este código puede tocar.
create or replace function public.acceso_prepista_archivo(a public.competencia_accesos, p_ruta text)
returns public.prepista_excusa_archivos
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  ar public.prepista_excusa_archivos;
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Este código no borra fotos ni videos';
  end if;
  select x.* into ar from public.prepista_excusa_archivos x
    join public.juzgamiento_ejemplares e on e.id = x.ejemplar_id
    join public.juzgamientos j on j.id = e.juzgamiento_id
    where x.ruta = p_ruta and j.competencia_id = a.competencia_id;
  if ar.id is null then
    raise exception 'Ese archivo no es de esta competencia';
  end if;
  return ar;
end;
$$;

revoke all on function public.acceso_prepista_archivo(public.competencia_accesos, text) from public, anon, authenticated;

-- Paso 1: permiso de 5 minutos para borrar el archivo del almacenamiento.
create or replace function public.acceso_prepista_borrar_archivo(p_codigo text, p_ruta text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  ar public.prepista_excusa_archivos := public.acceso_prepista_archivo(a, p_ruta);
begin
  update public.prepista_excusa_archivos set borrar_hasta = now() + interval '5 minutes' where id = ar.id;
end;
$$;

-- Paso 2: ya borrado del almacenamiento, sale de la lista.
create or replace function public.acceso_prepista_archivo_borrado(p_codigo text, p_ruta text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  ar public.prepista_excusa_archivos := public.acceso_prepista_archivo(a, p_ruta);
begin
  delete from public.prepista_excusa_archivos where id = ar.id;
end;
$$;

revoke all on function public.acceso_prepista_borrar_archivo(text, text) from public;
revoke all on function public.acceso_prepista_archivo_borrado(text, text) from public;
grant execute on function public.acceso_prepista_borrar_archivo(text, text) to anon, authenticated;
grant execute on function public.acceso_prepista_archivo_borrado(text, text) to anon, authenticated;

-- 2) Cambiar o corregir el montador de un ejemplar en pre-pista (solo esta inscripción).
create or replace function public.acceso_cambiar_montador(p_codigo text, p_ejemplar uuid, p_montador text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares := public.acceso_prepista_ejemplar(a, p_ejemplar);
  nombre text := nullif(upper(regexp_replace(trim(coalesce(p_montador, '')), '\s+', ' ', 'g')), '');
begin
  if nombre is not null and length(nombre) > 120 then
    raise exception 'El nombre del montador es demasiado largo';
  end if;
  update public.juzgamiento_ejemplares set montador = nombre where id = e.id;
end;
$$;

-- Busca montadores del registro por nombre, sin importar tildes. Hasta 10.
create or replace function public.acceso_buscar_montadores(p_codigo text, p_texto text)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  buscado text := upper(translate(trim(coalesce(p_texto, '')), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'));
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Este código no busca montadores';
  end if;
  if length(buscado) < 2 then
    return array[]::text[];
  end if;
  return coalesce((
    select array_agg(nombre order by nombre)
    from (
      select distinct m.nombre
      from public.montadores m
      where m.nombre is not null
        and upper(translate(m.nombre, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')) like '%' || replace(replace(buscado, '%', ''), '_', '') || '%'
      order by m.nombre
      limit 10
    ) t
  ), array[]::text[]);
end;
$$;

revoke all on function public.acceso_cambiar_montador(text, uuid, text) from public;
revoke all on function public.acceso_buscar_montadores(text, text) from public;
grant execute on function public.acceso_cambiar_montador(text, uuid, text) to anon, authenticated;
grant execute on function public.acceso_buscar_montadores(text, text) to anon, authenticated;
