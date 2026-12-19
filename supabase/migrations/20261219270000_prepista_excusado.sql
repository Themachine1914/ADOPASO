-- «Excusado» en la pre-pista: la pre-pista (o la mesa) saca a un caballo antes de que entre
-- a pista, con una nota del porqué y fotos o videos. Queda fuera igual que «No asistió»
-- (asistio = false), así que jueces, cómputo y resultados no cambian.
-- Va aparte de las excusas que votan los jueces durante la categoría.
--
-- Archivos: bucket privado «prepista-excusas» (máximo 50 MB por archivo, solo fotos y videos).
-- Nadie lo lee directamente: la pre-pista y la mesa piden permiso con su código y reciben
-- una ruta que vale 15 minutos para subir o para ver. Los administradores ven todo.

alter table public.juzgamiento_ejemplares
  add column if not exists excusa_prepista text,
  add column if not exists excusa_prepista_en timestamptz;

comment on column public.juzgamiento_ejemplares.excusa_prepista is
  'Nota de la pre-pista al excusar el caballo antes de entrar a pista. Con asistio = false.';

create table if not exists public.prepista_excusa_archivos (
  id uuid primary key default gen_random_uuid(),
  ejemplar_id uuid not null references public.juzgamiento_ejemplares (id) on delete cascade,
  ruta text not null unique,
  tipo text not null check (tipo like 'image/%' or tipo like 'video/%'),
  creado_en timestamptz not null default now(),
  escritura_hasta timestamptz,
  lectura_hasta timestamptz
);

create index if not exists prepista_excusa_archivos_ejemplar on public.prepista_excusa_archivos (ejemplar_id);

alter table public.prepista_excusa_archivos enable row level security;
-- Sin políticas: solo se usa desde las funciones de abajo y desde el administrador.
create policy "admin lee archivos de excusas de pre-pista" on public.prepista_excusa_archivos
  for select to authenticated using (public.es_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prepista-excusas', 'prepista-excusas', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ¿Se puede subir o ver este archivo ahora? Lo usan las políticas del bucket.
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
      and case when p_para = 'subir' then ar.escritura_hasta > now()
               else coalesce(ar.lectura_hasta > now(), false) or coalesce(ar.escritura_hasta > now(), false) end
  );
$$;

revoke all on function public.prepista_archivo_permitido(text, text) from public;
grant execute on function public.prepista_archivo_permitido(text, text) to anon, authenticated;

create policy "pre-pista sube excusas con permiso" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'prepista-excusas' and public.prepista_archivo_permitido(name, 'subir'));

create policy "pre-pista y mesa ven excusas con permiso" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'prepista-excusas' and public.prepista_archivo_permitido(name, 'ver'));

create policy "admin ve excusas de pre-pista" on storage.objects
  for select to authenticated
  using (bucket_id = 'prepista-excusas' and public.es_admin());

-- La categoría del ejemplar tiene que estar en pista y en pre-pista o Formato A.
create or replace function public.acceso_prepista_ejemplar(a public.competencia_accesos, p_ejemplar uuid)
returns public.juzgamiento_ejemplares
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.juzgamiento_ejemplares;
  j public.juzgamientos;
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Solo la pre-pista o la mesa técnica excusan en pre-pista';
  end if;
  select * into e from public.juzgamiento_ejemplares where id = p_ejemplar;
  if e.id is null then
    raise exception 'El ejemplar no existe';
  end if;
  j := public.acceso_clase_en_pista(a, e.juzgamiento_id);
  if j.fase not in ('prepista', 'formato_a') then
    raise exception 'La pre-pista de esta clase ya cerró';
  end if;
  perform public.acceso_prepista_puede(a, j);
  return e;
end;
$$;

revoke all on function public.acceso_prepista_ejemplar(public.competencia_accesos, uuid) from public, anon, authenticated;

-- Pide una ruta para subir una foto o un video del ejemplar. Vale 15 minutos.
create or replace function public.acceso_prepista_subida(p_codigo text, p_ejemplar uuid, p_tipo text, p_extension text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares := public.acceso_prepista_ejemplar(a, p_ejemplar);
  ext text := lower(regexp_replace(coalesce(p_extension, ''), '[^a-zA-Z0-9]', '', 'g'));
  ruta text;
begin
  if p_tipo is null or not (p_tipo like 'image/%' or p_tipo like 'video/%') then
    raise exception 'Solo se pueden subir fotos o videos';
  end if;
  if (select count(*) from public.prepista_excusa_archivos where ejemplar_id = e.id) >= 6 then
    raise exception 'Ya tiene 6 archivos; no se pueden subir más';
  end if;
  if ext = '' or length(ext) > 5 then
    ext := case when p_tipo like 'video/%' then 'mp4' else 'jpg' end;
  end if;
  ruta := a.competencia_id::text || '/' || e.id::text || '/' || gen_random_uuid()::text || '.' || ext;
  insert into public.prepista_excusa_archivos (ejemplar_id, ruta, tipo, escritura_hasta)
    values (e.id, ruta, p_tipo, now() + interval '15 minutes');
  return ruta;
end;
$$;

-- Excusa al ejemplar con la nota: queda fuera igual que «No asistió».
create or replace function public.acceso_excusar_prepista(p_codigo text, p_ejemplar uuid, p_nota text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares := public.acceso_prepista_ejemplar(a, p_ejemplar);
begin
  if p_nota is null or length(trim(p_nota)) < 3 then
    raise exception 'Escriba por qué se excusa';
  end if;
  update public.juzgamiento_ejemplares
    set asistio = false, excusa_prepista = left(trim(p_nota), 1000), excusa_prepista_en = now()
    where id = e.id;
end;
$$;

-- Fotos y videos de la excusa de un ejemplar, para la mesa y la pre-pista. Las rutas valen 15 minutos.
create or replace function public.acceso_prepista_archivos(p_codigo text, p_ejemplar uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares;
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Este código no ve las excusas de pre-pista';
  end if;
  select ej.* into e from public.juzgamiento_ejemplares ej
    join public.juzgamientos j on j.id = ej.juzgamiento_id
    where ej.id = p_ejemplar and j.competencia_id = a.competencia_id;
  if e.id is null then
    raise exception 'El ejemplar no es de esta competencia';
  end if;
  update public.prepista_excusa_archivos set lectura_hasta = now() + interval '15 minutes'
    where ejemplar_id = e.id;
  return coalesce((
    select jsonb_agg(jsonb_build_object('ruta', ar.ruta, 'tipo', ar.tipo) order by ar.creado_en)
    from public.prepista_excusa_archivos ar where ar.ejemplar_id = e.id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.acceso_prepista_subida(text, uuid, text, text) from public;
revoke all on function public.acceso_excusar_prepista(text, uuid, text) from public;
revoke all on function public.acceso_prepista_archivos(text, uuid) from public;
grant execute on function public.acceso_prepista_subida(text, uuid, text, text) to anon, authenticated;
grant execute on function public.acceso_excusar_prepista(text, uuid, text) to anon, authenticated;
grant execute on function public.acceso_prepista_archivos(text, uuid) to anon, authenticated;

-- Confirmar, «No asistió» o desmarcar quita la excusa de pre-pista (y sus archivos de la lista).
create or replace function public.acceso_asistencia(
  p_codigo text,
  p_ejemplar uuid,
  p_asistio boolean,
  p_manual boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  e public.juzgamiento_ejemplares;
  j public.juzgamientos;
begin
  if a.rol not in ('prepista', 'mesa') then
    raise exception 'Este código no marca asistencia';
  end if;
  select * into e from public.juzgamiento_ejemplares where id = p_ejemplar;
  j := public.acceso_clase_en_pista(a, e.juzgamiento_id);
  if j.fase not in ('prepista', 'formato_a') then
    raise exception 'La pre-pista de esta clase ya cerró';
  end if;
  perform public.acceso_prepista_puede(a, j);
  -- Confirmar no elige el camino: la mesa puede ayudar en vivo y también en digitación.
  update public.juzgamiento_ejemplares
    set asistio = p_asistio, excusa_prepista = null, excusa_prepista_en = null
    where id = p_ejemplar;
  delete from public.prepista_excusa_archivos where ejemplar_id = p_ejemplar;
end;
$$;

create or replace function public.acceso_estado(p_codigo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.competencia_accesos := public.acceso_validar(p_codigo);
  c public.competencias;
  es_juez boolean := a.rol = 'juez';
begin
  select * into c from public.competencias where id = a.competencia_id;
  return jsonb_build_object(
    'rol', a.rol,
    'juezPuesto', a.juez_puesto,
    'nombre', a.nombre,
    'competencia', jsonb_build_object('id', c.id, 'nombre', c.nombre, 'fecha', c.fecha, 'lugar', c.lugar, 'estado', c.estado,
      'simulacion', c.simulacion, 'etiquetaJueces', c.etiqueta_jueces,
      'prepistaActiva', c.prepista_activa,
      'hayPrepista', exists (select 1 from public.competencia_accesos x where x.competencia_id = c.id and x.rol = 'prepista')),
    'claseActiva', c.clase_activa,
    'clasesEnPista', to_jsonb(public.clases_en_pista_abiertas(c.id)),
    'jueces', coalesce((
      select jsonb_agg(jsonb_build_object('puesto', x.juez_puesto, 'nombre', x.nombre) order by x.juez_puesto)
      from public.competencia_accesos x where x.competencia_id = c.id and x.rol = 'juez'
    ), '[]'::jsonb),
    'clases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id,
        'categoria', j.categoria,
        'orden', j.orden,
        'fase', j.fase,
        'conFormatoA', j.con_formato_a,
        'modoCaptura', j.modo_captura,
        'esGranCampeonato', j.es_gran_campeonato,
        'ejemplares', coalesce((
          select jsonb_agg(
            case when es_juez then jsonb_build_object(
              'numero', e.numero, 'asistio', e.asistio, 'escogido', e.escogido, 'excusa', e.excusa)
            else jsonb_build_object(
              'id', e.id, 'numero', e.numero, 'nombre', e.nombre, 'sexo', e.sexo, 'nacimiento', e.nacimiento,
              'propietario', e.propietario, 'montador', e.montador, 'pagado', e.pagado, 'asistio', e.asistio,
              'escogido', e.escogido, 'excusa', e.excusa, 'excusaFase', e.excusa_fase,
              'registro', coalesce(e.registro, e.caballo_codigo),
              'asociacion', coalesce(cab.asociacion_abrev, e.asociacion),
              'padre', coalesce(e.padre, cab.padre), 'madre', coalesce(e.madre, cab.madre),
              'abueloMaterno', cab.ancestros -> 'compabuelo' ->> 'nombre',
              'criador', coalesce(e.criador, cab.criador),
              'adn', cab.adn, 'microchip', cab.microchip,
              'origen', e.origen_categoria, 'origenPuesto', e.origen_puesto,
              'excusaPrepista', e.excusa_prepista,
              'archivosPrepista', (select count(*) from public.prepista_excusa_archivos ar where ar.ejemplar_id = e.id))
            end
            order by e.numero nulls last, e.nombre)
          from public.juzgamiento_ejemplares e
          left join public.caballos cab on cab.codigo = e.caballo_codigo and not es_juez
          where e.juzgamiento_id = j.id and (not es_juez or e.numero is not null)
        ), '[]'::jsonb),
        'formatoA', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', f.juez_puesto, 'numero', f.ejemplar_numero))
          from public.juzgamiento_formato_a f
          where f.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or f.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb),
        'votos', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', v.juez_puesto, 'lugar', v.lugar, 'numero', v.ejemplar_numero))
          from public.juzgamiento_votos v
          where v.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or v.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb),
        'excusasVotos', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', x.juez_puesto, 'numero', x.ejemplar_numero, 'motivo', x.motivo))
          from public.juzgamiento_excusas_votos x
          where x.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or x.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb),
        'finalizados', coalesce((
          select jsonb_agg(jsonb_build_object('juezPuesto', f.juez_puesto, 'fase', f.fase))
          from public.juzgamiento_finalizados f
          where f.juzgamiento_id = j.id and a.rol <> 'prepista' and (not es_juez or f.juez_puesto = a.juez_puesto)
        ), '[]'::jsonb)
      ) order by j.orden nulls last, j.categoria)
      from public.juzgamientos j
      where j.competencia_id = c.id
        and exists (select 1 from public.juzgamiento_ejemplares e where e.juzgamiento_id = j.id)
    ), '[]'::jsonb)
  );
end;
$$;
