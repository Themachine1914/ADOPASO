-- Referencias genealógicas: un padre o una madre del que solo se conoce el nombre.
-- Quedan en caballos (para armar el árbol) y fuera del directorio público.

alter table public.caballos
  add column ficha_incompleta boolean not null default false;

comment on column public.caballos.ficha_incompleta is
  'Verdadero cuando el caballo existe solo como referencia genealógica (nombre y sexo). No sale en el directorio público ni se inscribe en competencias.';

create index caballos_ficha_incompleta_idx
  on public.caballos (codigo)
  where ficha_incompleta;

-- El directorio y el certificado públicos no listan estas fichas.
-- Los nombres sí aparecen dentro del árbol del hijo, porque viven en padre/madre/ancestros.
create or replace view public.caballo_publico
with (security_invoker = false, security_barrier = true) as
select
  codigo,
  nombre,
  sexo,
  color,
  fecha_nacimiento,
  lugar_nacimiento,
  padre,
  madre,
  expositor,
  criador,
  categoria_nombre,
  padre_codigo,
  madre_codigo,
  senas,
  adn,
  microchip,
  raza,
  fecha_registro,
  ancestros
from public.caballos
where ficha_incompleta = false;

-- Al completar los padres de una referencia, rehace también el árbol de sus hijos.
create or replace function public.registrar_genealogia(p_codigo text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  lote text[];
  siguientes text[];
  vistos text[] := '{}';
  actual text;
  nivel int;
  x public.caballos%rowtype;
  p public.caballos%rowtype;
  m public.caballos%rowtype;
  anc jsonb;
  sufijo text;
  fila record;
  hijos text[];
begin
  if not (select public.es_admin()) then
    raise exception 'Solo un administrador puede registrar genealogía';
  end if;

  lote := array[p_codigo];
  -- Nivel 0: el caballo guardado. Nivel 1: sus hijos, para que el árbol de ellos
  -- recoja abuelos y bisabuelos nuevos. No baja más: un padrillo puede tener cientos de crías.
  for nivel in 0..1 loop
    siguientes := '{}';
    if lote is null or cardinality(lote) = 0 then
      exit;
    end if;
    foreach actual in array lote loop
      if actual is null or actual = any (vistos) then
        continue;
      end if;
      vistos := array_append(vistos, actual);

      select * into x from public.caballos where codigo = actual;
      if not found then
        if nivel = 0 then
          raise exception 'No existe el caballo %', p_codigo;
        end if;
        continue;
      end if;

      p := null;
      m := null;
      anc := '{}'::jsonb;
      select * into p from public.caballos where codigo = nullif(trim(x.padre_codigo), '');
      if not found then
        p := null;
      end if;
      select * into m from public.caballos where codigo = nullif(trim(x.madre_codigo), '');
      if not found then
        m := null;
      end if;

      if p.codigo is not null then
        anc := anc
          || jsonb_build_object('copabuelo', jsonb_build_object('codigo', p.padre_codigo, 'nombre', p.padre))
          || jsonb_build_object('copabuela', jsonb_build_object('codigo', p.madre_codigo, 'nombre', p.madre))
          || jsonb_build_object('copapbiso', coalesce(p.ancestros -> 'copabuelo', 'null'::jsonb))
          || jsonb_build_object('copambisa', coalesce(p.ancestros -> 'copabuela', 'null'::jsonb))
          || jsonb_build_object('copmabiso', coalesce(p.ancestros -> 'compabuelo', 'null'::jsonb))
          || jsonb_build_object('copmabisa', coalesce(p.ancestros -> 'commabuela', 'null'::jsonb));
      end if;
      if m.codigo is not null then
        anc := anc
          || jsonb_build_object('compabuelo', jsonb_build_object('codigo', m.padre_codigo, 'nombre', m.padre))
          || jsonb_build_object('commabuela', jsonb_build_object('codigo', m.madre_codigo, 'nombre', m.madre))
          || jsonb_build_object('compabiso', coalesce(m.ancestros -> 'copabuelo', 'null'::jsonb))
          || jsonb_build_object('compabisa', coalesce(m.ancestros -> 'copabuela', 'null'::jsonb))
          || jsonb_build_object('commabiso', coalesce(m.ancestros -> 'compabuelo', 'null'::jsonb))
          || jsonb_build_object('commabisa', coalesce(m.ancestros -> 'commabuela', 'null'::jsonb));
      end if;
      anc := coalesce((
        select jsonb_object_agg(k, v) from jsonb_each(anc) as e(k, v)
        where jsonb_typeof(v) = 'object' and (nullif(v ->> 'codigo', '') is not null or nullif(v ->> 'nombre', '') is not null)
      ), '{}'::jsonb);

      update public.caballos
      set padre = coalesce(p.nombre, x.padre),
          madre = coalesce(m.nombre, x.madre),
          ancestros = case when anc = '{}'::jsonb then x.ancestros else anc end
      where codigo = x.codigo
      returning * into x;

      delete from public.descendencia where hijo_codigo = x.codigo;
      sufijo := case when x.sexo = 'H' then 'A' else 'O' end;
      for fila in
        select * from (values
          (x.padre_codigo, x.padre, 'M', 'HIJ'),
          (x.madre_codigo, x.madre, 'H', 'HIJ'),
          (x.ancestros -> 'copabuelo' ->> 'codigo', x.ancestros -> 'copabuelo' ->> 'nombre', 'M', 'NIET'),
          (x.ancestros -> 'copabuela' ->> 'codigo', x.ancestros -> 'copabuela' ->> 'nombre', 'H', 'NIET'),
          (x.ancestros -> 'compabuelo' ->> 'codigo', x.ancestros -> 'compabuelo' ->> 'nombre', 'M', 'NIET'),
          (x.ancestros -> 'commabuela' ->> 'codigo', x.ancestros -> 'commabuela' ->> 'nombre', 'H', 'NIET'),
          (x.ancestros -> 'copapbiso' ->> 'codigo', x.ancestros -> 'copapbiso' ->> 'nombre', 'M', 'BIZNIET'),
          (x.ancestros -> 'copambisa' ->> 'codigo', x.ancestros -> 'copambisa' ->> 'nombre', 'H', 'BIZNIET'),
          (x.ancestros -> 'copmabiso' ->> 'codigo', x.ancestros -> 'copmabiso' ->> 'nombre', 'M', 'BIZNIET'),
          (x.ancestros -> 'copmabisa' ->> 'codigo', x.ancestros -> 'copmabisa' ->> 'nombre', 'H', 'BIZNIET'),
          (x.ancestros -> 'compabiso' ->> 'codigo', x.ancestros -> 'compabiso' ->> 'nombre', 'M', 'BIZNIET'),
          (x.ancestros -> 'compabisa' ->> 'codigo', x.ancestros -> 'compabisa' ->> 'nombre', 'H', 'BIZNIET'),
          (x.ancestros -> 'commabiso' ->> 'codigo', x.ancestros -> 'commabiso' ->> 'nombre', 'M', 'BIZNIET'),
          (x.ancestros -> 'commabisa' ->> 'codigo', x.ancestros -> 'commabisa' ->> 'nombre', 'H', 'BIZNIET')
        ) as v(codigo, nombre, sexo, raiz)
        where nullif(trim(v.codigo), '') is not null
      loop
        insert into public.descendencia (codigo, nombre, sexo_padre, hijo_codigo, hijo_nombre, hijo_sexo, parentesco, registrado_en)
        values (fila.codigo, fila.nombre, fila.sexo, x.codigo, x.nombre, x.sexo, fila.raiz || sufijo, current_date);
      end loop;

      if nivel = 0 then
        select coalesce(array_agg(c.codigo), '{}') into hijos
        from public.caballos c
        where c.padre_codigo = x.codigo or c.madre_codigo = x.codigo;
        siguientes := siguientes || hijos;
      end if;
    end loop;
    lote := siguientes;
  end loop;
end
$$;
