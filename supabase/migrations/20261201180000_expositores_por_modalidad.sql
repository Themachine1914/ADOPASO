-- Ranking de expositores por modalidad, más el general.
-- La modalidad sale de la clase, con las mismas reglas que el ranking de caballos.
-- «categoria» vacía sigue siendo el total (lo que ya veía «Propietarios»),
-- para que el sitio publicado no se quede sin lista mientras llega el filtro nuevo.

create or replace function public.modalidad_de_clase(p_clase text, p_tipo text)
returns text
language plpgsql
immutable
parallel safe
set search_path = ''
as '
declare
  clase text;
begin
  clase := translate(
    lower(coalesce(p_clase, '''')),
    ''áéíóúüñàèìòùäëïöâêîôû'',
    ''aeiouunaeiouaeioaeiou''
  );
  clase := trim(regexp_replace(clase, ''\s+'', '' '', ''g''));
  clase := replace(clase, ''fin0'', ''fino'');
  clase := replace(clase, ''campena'', ''campeona'');
  clase := replace(clase, ''adietrad'', ''adiestrad'');
  clase := replace(clase, ''adieste'', ''adiestra'');
  clase := replace(clase, ''tropte'', ''trote'');
  clase := replace(clase, ''troche'', ''trocha'');
  clase := replace(clase, ''pleasura'', ''placer'');
  clase := replace(clase, ''pleasure'', ''placer'');

  if p_tipo in (''Libre'', ''A la cuerda'') then
    return null;
  end if;
  if clase = '''' then
    if p_tipo = ''Bellas formas'' then
      return ''bellas_formas'';
    elsif p_tipo = ''Funcional'' then
      return ''paso_fino'';
    end if;
    return null;
  end if;
  if clase ~ ''(jinete|amazona|dueno|duena|montando|fuera de concurso|exhibicion|descendencia|ratific)'' then
    return null;
  end if;
  if clase ~ ''(\mcria\M|\mcrias\M|para cria|con su cria|con sus crias)'' then
    return null;
  end if;
  if clase ~ ''\mcuerda\M'' or clase ~ ''\mlibre\M'' then
    return null;
  end if;
  if clase ~ ''trocha y galope'' then
    return ''trocha_galope'';
  end if;
  if clase ~ ''trote y galope'' then
    return ''trote_galope'';
  end if;
  if clase ~ ''trocha'' then
    return ''trocha_pura'';
  end if;
  if clase ~ ''perform'' then
    return ''performance'';
  end if;
  if clase ~ ''placer'' then
    return ''placer'';
  end if;
  if clase ~ ''bellas'' then
    return ''bellas_formas'';
  end if;
  if clase ~ ''(paso|fino|funcional|adiestr|proceso|potro|potranca|yegua|caballo|potrillo|potrilla)'' then
    return ''paso_fino'';
  end if;
  if p_tipo = ''Bellas formas'' then
    return ''bellas_formas'';
  end if;
  if p_tipo = ''Funcional'' then
    return ''paso_fino'';
  end if;
  return null;
end;
';

revoke all on function public.modalidad_de_clase(text, text) from public;
grant execute on function public.modalidad_de_clase(text, text) to anon, authenticated;

create or replace view public.puntos_personas
with (security_invoker = false, security_barrier = true) as
with base as (
  select
    extract(year from p.fecha)::integer as anio,
    p.fecha,
    coalesce(nullif(trim(p.lugar), ''), 'Sin lugar') as lugar,
    public.clase_jinete(p.juez) as clase_jinete,
    public.modalidad_de_clase(p.juez, public.tipo_categoria(p.categoria_nombre)) as modalidad,
    case when p.puesto is not null and p.puesto > 0 then p.puesto end as puesto,
    coalesce(p.campeon, false) as campeon,
    coalesce(nullif(trim(p.caballo_codigo), ''), nullif(trim(p.caballo_nombre), '')) as caballo,
    p.montador,
    p.criador,
    p.expositor,
    p.puntos,
    p.puntos_montador,
    p.puntos_criador,
    p.puntos_propietario
  from public.participaciones p
  where p.fecha is not null
),
filas as (
  select anio, fecha, lugar, 'montador'::text as rol, ''::text as categoria, montador as persona,
         coalesce(puntos_montador, 0) as puntos, puesto, campeon, caballo
  from base where clase_jinete is null
  union all
  select anio, fecha, lugar, 'jinete', clase_jinete, montador,
         coalesce(puntos_montador, puntos, 0), puesto, campeon, caballo
  from base where clase_jinete is not null
  union all
  select anio, fecha, lugar, 'criador', '', criador,
         coalesce(puntos_criador, 0), puesto, campeon, caballo
  from base where clase_jinete is null
  union all
  select anio, fecha, lugar, 'propietario', coalesce(modalidad, ''), expositor,
         coalesce(puntos_propietario, 0), puesto, campeon, caballo
  from base where clase_jinete is null
)
select
  anio,
  fecha,
  lugar,
  rol,
  categoria,
  upper(regexp_replace(trim(persona), '\s+', ' ', 'g')) as persona,
  puntos,
  puesto,
  campeon,
  caballo
from filas
where nullif(trim(persona), '') is not null
  and upper(trim(persona)) not in ('NO EXISTE', 'ES INTRUSO');

-- El general de expositores suma todas las modalidades. Las filas sin modalidad
-- (a la cuerda, libre, cría) no arman una lista propia: solo entran al general.
create or replace view public.ranking_personas
with (security_invoker = false, security_barrier = true) as
with detalle as (
  select
    anio,
    rol,
    categoria,
    persona,
    sum(puntos)::integer as puntos,
    count(*)::integer as salidas,
    count(distinct caballo)::integer as caballos,
    count(*) filter (where puesto = 1)::integer as primeros,
    count(*) filter (where campeon)::integer as campeonatos,
    count(distinct fecha)::integer as competencias
  from public.puntos_personas
  group by anio, rol, categoria, persona
  having sum(puntos) > 0
),
general as (
  select
    anio,
    rol,
    ''::text as categoria,
    persona,
    sum(puntos)::integer as puntos,
    count(*)::integer as salidas,
    count(distinct caballo)::integer as caballos,
    count(*) filter (where puesto = 1)::integer as primeros,
    count(*) filter (where campeon)::integer as campeonatos,
    count(distinct fecha)::integer as competencias
  from public.puntos_personas
  where rol = 'propietario'
  group by anio, rol, persona
  having sum(puntos) > 0
),
todo as (
  select * from detalle where not (rol = 'propietario' and categoria = '')
  union all
  select * from general
)
select
  anio,
  rol,
  categoria,
  persona,
  puntos,
  salidas,
  caballos,
  primeros,
  campeonatos,
  competencias,
  rank() over (
    partition by anio, rol, categoria
    order by puntos desc, primeros desc
  )::integer as posicion
from todo;

create or replace view public.ranking_personas_competencia
with (security_invoker = false, security_barrier = true) as
with detalle as (
  select
    anio,
    fecha,
    lugar,
    rol,
    categoria,
    persona,
    sum(puntos)::integer as puntos,
    count(*)::integer as salidas,
    count(distinct caballo)::integer as caballos,
    count(*) filter (where puesto = 1)::integer as primeros,
    count(*) filter (where campeon)::integer as campeonatos,
    1::integer as competencias
  from public.puntos_personas
  group by anio, fecha, lugar, rol, categoria, persona
  having sum(puntos) > 0
),
general as (
  select
    anio,
    fecha,
    lugar,
    rol,
    ''::text as categoria,
    persona,
    sum(puntos)::integer as puntos,
    count(*)::integer as salidas,
    count(distinct caballo)::integer as caballos,
    count(*) filter (where puesto = 1)::integer as primeros,
    count(*) filter (where campeon)::integer as campeonatos,
    1::integer as competencias
  from public.puntos_personas
  where rol = 'propietario'
  group by anio, fecha, lugar, rol, persona
  having sum(puntos) > 0
),
todo as (
  select * from detalle where not (rol = 'propietario' and categoria = '')
  union all
  select * from general
)
select
  anio,
  fecha,
  lugar,
  rol,
  categoria,
  persona,
  puntos,
  salidas,
  caballos,
  primeros,
  campeonatos,
  competencias,
  rank() over (
    partition by anio, fecha, lugar, rol, categoria
    order by puntos desc, primeros desc
  )::integer as posicion
from todo;

revoke all on public.puntos_personas from anon, authenticated;
