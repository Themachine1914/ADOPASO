-- Fechas que no se muestran en el sitio público (ranking, competencias, personas, calendario).
-- Los datos siguen en «participaciones» y «programa»; quitar una fila de esta tabla las vuelve a mostrar.
-- Pedido de Genesis (21 dic 2026): ocultar las competencias de ASENA de 2026.

create table if not exists public.fechas_ocultas (
  fecha date primary key,
  motivo text not null default '',
  creado_en timestamptz not null default now()
);

alter table public.fechas_ocultas enable row level security;

create policy fechas_ocultas_leer on public.fechas_ocultas
  for select to authenticated using (true);
create policy fechas_ocultas_admin on public.fechas_ocultas
  for all to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));

insert into public.fechas_ocultas (fecha, motivo) values
  ('2026-02-21', '1RA ASENA 2026'),
  ('2026-04-25', '2DA COMPETENCIA ASENA'),
  ('2026-09-05', '3RA ASENA 2026')
on conflict (fecha) do nothing;

create or replace view public.resultados_publicos
with (security_invoker = false, security_barrier = true) as
 SELECT (EXTRACT(year FROM fecha))::integer AS anio,
    fecha,
    COALESCE(NULLIF(TRIM(BOTH FROM lugar), ''::text), 'Sin lugar'::text) AS lugar,
    public.tipo_categoria(categoria_nombre) AS tipo,
    NULLIF(TRIM(BOTH FROM juez), ''::text) AS clase,
    COALESCE(
        CASE
            WHEN (caballo_codigo ~* '^O-0+$'::text) THEN NULL::text
            ELSE NULLIF(TRIM(BOTH FROM caballo_codigo), ''::text)
        END, NULLIF(TRIM(BOTH FROM caballo_nombre), ''::text), caballo_codigo) AS caballo_id,
    COALESCE(NULLIF(TRIM(BOTH FROM caballo_nombre), ''::text), caballo_codigo, 'Sin nombre'::text) AS caballo_nombre,
    NULLIF(TRIM(BOTH FROM expositor), ''::text) AS expositor,
    NULLIF(TRIM(BOTH FROM criador), ''::text) AS criador,
        CASE
            WHEN ((puesto IS NOT NULL) AND (puesto > 0)) THEN puesto
            ELSE NULL::integer
        END AS puesto,
    COALESCE(puntos, 0) AS puntos,
    campeon
   FROM public.participaciones p
  WHERE ((fecha IS NOT NULL) AND (COALESCE(NULLIF(TRIM(BOTH FROM caballo_codigo), ''::text), caballo_nombre) IS NOT NULL))
    AND NOT EXISTS (SELECT 1 FROM public.fechas_ocultas o WHERE o.fecha = p.fecha);

create or replace view public.calendario_publico
with (security_invoker = false, security_barrier = true) as
 SELECT codigo,
    fecha,
    fecha_fin,
    nombre,
    circuito,
    competencia,
    ciudad,
    (EXTRACT(year FROM fecha))::integer AS anio
   FROM public.programa pr
  WHERE (fecha IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM public.fechas_ocultas o WHERE o.fecha = pr.fecha);

-- puntos_personas (montadores, criadores, expositores, jinetes): mismo filtro en su base.
do $$
declare
  d text := pg_get_viewdef('public.puntos_personas'::regclass);
  marca text := 'WHERE (p.fecha IS NOT NULL)';
begin
  if position(marca in d) = 0 then
    raise exception 'puntos_personas cambió: no encuentro el filtro de fecha';
  end if;
  execute 'create or replace view public.puntos_personas with (security_invoker = false, security_barrier = true) as '
    || replace(d, marca, marca || ' AND NOT EXISTS (SELECT 1 FROM public.fechas_ocultas o WHERE o.fecha = p.fecha)');
end
$$;
