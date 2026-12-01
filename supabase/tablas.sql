-- =====================================================================
-- MERLA Studio — base de datos privada en Supabase (2 de 2): datos del negocio
-- Ejecutar DESPUÉS de esquema.sql, en: Supabase → SQL Editor → New query → Run
-- Se puede volver a ejecutar sin perder datos.
--
-- Una tabla por tipo de dato, con columnas tipadas y relaciones:
--   INVENTARIO   ingredientes · compras → compra_lineas · insumos → insumo_opciones · equipos
--   RECETAS      recetas → receta_ingredientes, receta_empaques, receta_pasos
--                lab_pruebas (MERLA Lab) · producciones → produccion_consumo
--   COLECCIONES  colecciones · cajas («Arma tu caja»)
--   PEDIDOS      clientes · pedidos → pedido_items → pedido_item_contenido
--   FACTURAS     facturas → factura_lineas
--   OTROS        tareas · merla_documentos (ajustes, proyección, simulador)
--
-- Cómo guarda la app: llama a merla_guardar(cambios), que escribe cada registro
-- con todas sus líneas en UNA transacción (o todo o nada), y a merla_cargar(),
-- que devuelve todo en el formato de la app. Las tablas solo se leen directamente
-- (para consultas o informes); no se escriben a mano desde la app.
-- La columna «extra» guarda cualquier dato de la app sin columna propia: no se pierde nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Funciones de conversión (JSON de la app ⇄ columnas)
-- ---------------------------------------------------------------------
create or replace function public.merla_t(j jsonb, k text) returns text language sql immutable as $$
  select case when jsonb_typeof(j -> k) in ('string', 'number', 'boolean') then j ->> k else '' end $$;

create or replace function public.merla_r(j jsonb, k text) returns text language sql immutable as $$
  select nullif(btrim(public.merla_t(j, k)), '') $$;

create or replace function public.merla_n(j jsonb, k text) returns numeric language plpgsql immutable as $$
declare v text := btrim(public.merla_t(j, k)); n numeric;
begin
  if v = '' then return null; end if;
  n := v::numeric;
  if n = 'NaN'::numeric then return null; end if;
  return n;
exception when others then return null;
end $$;

create or replace function public.merla_d(j jsonb, k text) returns date language plpgsql immutable as $$
declare v text := btrim(public.merla_t(j, k));
begin
  if v !~ '^\d{4}-\d{2}-\d{2}' then return null; end if;
  return left(v, 10)::date;
exception when others then return null;
end $$;

create or replace function public.merla_ts(j jsonb, k text) returns timestamptz language plpgsql stable as $$
declare v text := btrim(public.merla_t(j, k));
begin
  if v !~ '^\d{4}-\d{2}-\d{2}' then return null; end if;
  return v::timestamptz;
exception when others then return null;
end $$;

create or replace function public.merla_h(j jsonb, k text) returns time language plpgsql immutable as $$
declare v text := btrim(public.merla_t(j, k));
begin
  if v !~ '^\d{1,2}:\d{2}' then return null; end if;
  return v::time;
exception when others then return null;
end $$;

create or replace function public.merla_b(j jsonb, k text) returns boolean language sql immutable as $$
  select case jsonb_typeof(j -> k)
    when 'boolean' then (j ->> k)::boolean
    when 'string' then lower(j ->> k) in ('true', '1', 'si', 'sí')
    when 'number' then (j ->> k) not in ('0', '0.0')
    else false end $$;

create or replace function public.merla_arr(j jsonb, k text) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(j -> k) = 'array' then j -> k else '[]'::jsonb end $$;

create or replace function public.merla_txtarr(j jsonb, k text) returns text[] language sql immutable as $$
  select coalesce(array(select x from jsonb_array_elements_text(public.merla_arr(j, k)) x), '{}') $$;

-- De columnas a JSON: los vacíos vuelven como '' (así los espera la app)
create or replace function public.merla_jn(v numeric) returns jsonb language sql immutable as $$
  select coalesce(to_jsonb(v), '""'::jsonb) $$;
create or replace function public.merla_jd(v date) returns jsonb language sql immutable as $$
  select coalesce(to_jsonb(to_char(v, 'YYYY-MM-DD')), '""'::jsonb) $$;
create or replace function public.merla_jh(v time) returns jsonb language sql immutable as $$
  select coalesce(to_jsonb(to_char(v, 'HH24:MI')), '""'::jsonb) $$;
create or replace function public.merla_jmeta(demo boolean, creado timestamptz, editado timestamptz) returns jsonb language sql immutable as $$
  select jsonb_build_object('creado', creado)
    || case when editado is not null then jsonb_build_object('actualizado', editado) else '{}'::jsonb end
    || case when demo then '{"demo": true}'::jsonb else '{}'::jsonb end $$;
create or replace function public.merla_jid(id text) returns jsonb language sql immutable as $$
  select case when id is not null then jsonb_build_object('id', id) else '{}'::jsonb end $$;

-- ---------------------------------------------------------------------
-- 2) Tablas
--    Columnas comunes de cada registro principal:
--    demo (dato de ejemplo) · extra (campos sin columna) · creado / editado (según la app)
--    guardado_en / guardado_por (cuándo y quién lo guardó en la base de datos)
-- ---------------------------------------------------------------------

-- ===== INVENTARIO =====
create table if not exists public.ingredientes (
  id            text primary key,
  nombre        text not null default '',
  categoria     text not null default 'Ingrediente',      -- Ingrediente, Empaque, Decoración, Otro
  unidad        text not null default 'g' check (unidad in ('g', 'ml', 'u')),
  stock         numeric not null default 0,               -- en la unidad del ingrediente
  minimo        numeric not null default 0,               -- aviso de stock bajo
  costo         numeric not null default 0,               -- costo por unidad (promedio ponderado de compras)
  vence         date,
  proveedor     text not null default '',
  densidad      numeric,                                  -- g/ml, para convertir volumen ⇄ peso
  notas         text not null default '',
  alias         text[] not null default '{}',             -- cómo aparece en las facturas (aprendido)
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);

create table if not exists public.compras (
  id            text primary key,
  fecha         date,
  proveedor     text not null default '',
  numero        text not null default '',                 -- número de la factura del proveedor
  estado        text not null default 'borrador' check (estado in ('borrador', 'confirmada')),
  foto          text not null default '',
  notas         text not null default '',
  total_leido   numeric,                                  -- total que leyó el escáner
  texto_ocr     text not null default '',
  confirmada    timestamptz,
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.compra_lineas (
  compra_id      text not null references public.compras (id) on delete cascade,
  posicion       integer not null,
  id             text,
  descripcion    text not null default '',                -- texto tal como aparece en la factura
  ingrediente_id text references public.ingredientes (id) on delete set null,
  cantidad       numeric,
  unidad         text not null default '',
  total          numeric,                                 -- importe pagado por la línea
  vence          date,
  extra          jsonb not null default '{}',
  primary key (compra_id, posicion)
);

create table if not exists public.insumos (                -- «Fabricar vs. comprar» (Finanzas)
  id            text primary key,
  nombre        text not null default '',
  uso_mensual   numeric not null default 0,
  uso_unidad    text not null default '',
  densidad      numeric,
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.insumo_opciones (
  insumo_id     text not null references public.insumos (id) on delete cascade,
  posicion      integer not null,
  id            text,
  nombre        text not null default '',
  tipo          text not null default 'compra',           -- compra / fabricar
  cantidad      numeric,
  unidad        text not null default '',
  precio        numeric,
  detalle       text not null default '',
  extra         jsonb not null default '{}',
  primary key (insumo_id, posicion)
);

create table if not exists public.equipos (                -- equipos por comprar (Finanzas)
  id            text primary key,
  nombre        text not null default '',
  costo         numeric not null default 0,
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);

-- ===== RECETAS =====
create table if not exists public.recetas (
  id            text primary key,
  nombre        text not null default '',
  coleccion     text not null default '',                 -- nombre de la colección (la app las vincula por nombre)
  foto          text not null default '',
  foto_arriba   text not null default '',                 -- foto desde arriba para «Arma tu caja»
  foto_completa boolean not null default false,
  version       text not null default '',                 -- Prueba 01, Prueba 02…
  rendimiento   numeric not null default 1,               -- unidades por lote
  precio        numeric not null default 0,               -- precio de venta por unidad
  horas         numeric not null default 0,               -- horas de trabajo por lote
  tarifa_hora   numeric,                                  -- vacío = usa la tarifa de Ajustes
  empaque_extra numeric not null default 0,               -- otro empaque o decoración por lote
  activo        boolean not null default false,           -- disponible en el catálogo
  notas         text not null default '',
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.receta_ingredientes (
  receta_id      text not null references public.recetas (id) on delete cascade,
  posicion       integer not null,
  id             text,
  ingrediente_id text references public.ingredientes (id) on delete set null,
  cantidad       numeric,
  unidad         text not null default '',
  extra          jsonb not null default '{}',
  primary key (receta_id, posicion)
);
create table if not exists public.receta_empaques (
  receta_id      text not null references public.recetas (id) on delete cascade,
  posicion       integer not null,
  id             text,
  ingrediente_id text references public.ingredientes (id) on delete set null,
  cantidad       numeric,                                 -- por lote
  extra          jsonb not null default '{}',
  primary key (receta_id, posicion)
);
create table if not exists public.receta_pasos (
  receta_id      text not null references public.recetas (id) on delete cascade,
  posicion       integer not null,
  id             text,
  texto          text not null default '',
  extra          jsonb not null default '{}',
  primary key (receta_id, posicion)
);

create table if not exists public.lab_pruebas (            -- cuaderno de MERLA Lab
  id            text primary key,
  receta_id     text references public.recetas (id) on delete set null,
  nombre        text not null default '',
  prueba        integer,
  fecha         date,
  textura       text not null default '',
  sabor         text not null default '',
  presentacion  text not null default '',
  notas         text not null default '',
  estado        text not null default 'En desarrollo',    -- En desarrollo, En ajuste, Aprobada
  foto          text not null default '',
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);

create table if not exists public.producciones (           -- lotes de producción
  id                 text primary key,
  receta_id          text references public.recetas (id) on delete set null,
  nombre             text not null default '',
  version            text not null default '',
  lote               text not null default '',            -- código de lote
  fecha              date,
  estado             text not null default 'En curso',    -- En curso, Finalizada
  unidades           numeric not null default 0,          -- planificadas
  multiplicador      numeric not null default 1,
  obtenidas          numeric,                             -- reales al finalizar
  pasos_hechos       text[] not null default '{}',
  costo              numeric not null default 0,
  costo_ingredientes numeric,
  costo_empaque      numeric,
  costo_mano_obra    numeric,
  notas              text not null default '',
  finalizada         timestamptz,
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.produccion_consumo (     -- lo que el lote descontó del inventario
  produccion_id  text not null references public.producciones (id) on delete cascade,
  posicion       integer not null,
  ingrediente_id text references public.ingredientes (id) on delete set null,
  nombre         text not null default '',
  cantidad       numeric,
  unidad         text not null default '',
  extra          jsonb not null default '{}',
  primary key (produccion_id, posicion)
);

-- ===== COLECCIONES =====
create table if not exists public.colecciones (
  id            text primary key,
  nombre        text not null default '',
  descripcion   text not null default '',
  foto          text not null default '',
  estado        text not null default 'Disponible',       -- Disponible, Próximamente, Oculta
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.cajas (                  -- tamaños de «Arma tu caja»
  id            text primary key,
  nombre        text not null default '',
  porciones     integer not null default 1,
  precio_extra  numeric not null default 0,
  empaque_id    text references public.ingredientes (id) on delete set null,
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);

-- ===== PEDIDOS =====
create table if not exists public.clientes (
  id            text primary key,
  nombre        text not null default '',
  telefono      text not null default '',
  email         text not null default '',
  notas         text not null default '',
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.pedidos (
  id                 text primary key,
  numero             text not null default '',            -- #1051
  cliente_id         text references public.clientes (id) on delete set null,
  fecha              date,                                -- fecha de entrega
  hora               time,
  estado             text not null default 'Pendiente' check (estado in ('Pendiente', 'Preparando', 'Listo', 'Entregado', 'Cancelado')),
  descuento          numeric not null default 0,
  notas              text not null default '',
  pagado             boolean not null default false,
  empaque_descontado boolean not null default false,      -- ya restó las cajas del inventario
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.pedido_items (
  pedido_id     text not null references public.pedidos (id) on delete cascade,
  posicion      integer not null,
  id            text,
  tipo          text not null default 'suelto',           -- suelto (un sabor) o caja
  caja_id       text references public.cajas (id) on delete set null,
  receta_id     text references public.recetas (id) on delete set null,
  nombre        text not null default '',
  cantidad      numeric not null default 1,
  precio        numeric not null default 0,               -- por unidad
  extra         jsonb not null default '{}',
  primary key (pedido_id, posicion)
);
create table if not exists public.pedido_item_contenido (  -- sabores dentro de cada caja
  pedido_id     text not null,
  item_posicion integer not null,
  posicion      integer not null,
  receta_id     text references public.recetas (id) on delete set null,
  nombre        text not null default '',
  cantidad      numeric not null default 0,
  extra         jsonb not null default '{}',
  primary key (pedido_id, item_posicion, posicion),
  foreign key (pedido_id, item_posicion) references public.pedido_items (pedido_id, posicion) on delete cascade
);

-- ===== FACTURAS =====
create table if not exists public.facturas (
  id               text primary key,
  numero           text not null default '',              -- MM-0001
  fecha            date,
  cliente_id       text references public.clientes (id) on delete set null,
  cliente_nombre   text not null default '',
  cliente_contacto text not null default '',
  pedido_id        text references public.pedidos (id) on delete set null,
  estado           text not null default 'Pendiente' check (estado in ('Pendiente', 'Pagada', 'Anulada')),
  descuento        numeric not null default 0,
  descuento_tipo   text not null default '$' check (descuento_tipo in ('$', '%')),
  impuesto         numeric not null default 0,            -- porcentaje
  impuesto_nombre  text not null default '',
  notas            text not null default '',
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.factura_lineas (
  factura_id    text not null references public.facturas (id) on delete cascade,
  posicion      integer not null,
  id            text,
  descripcion   text not null default '',
  cantidad      numeric not null default 1,
  precio        numeric not null default 0,
  extra         jsonb not null default '{}',
  primary key (factura_id, posicion)
);

-- ===== OTROS =====
create table if not exists public.tareas (
  id            text primary key,
  texto         text not null default '',
  hecho         boolean not null default false,
  demo boolean not null default false, extra jsonb not null default '{}', creado timestamptz not null default now(),
  editado timestamptz, guardado_en timestamptz not null default now(), guardado_por uuid
);
create table if not exists public.merla_documentos (       -- ajustes, proyección, simulador
  clave         text primary key check (clave in ('ajustes', 'proyeccion', 'simulador', 'meta')),
  datos         jsonb not null,
  guardado_en   timestamptz not null default now(),
  guardado_por  uuid
);
create table if not exists public.merla_cambios (          -- aviso en tiempo real: «hubo cambios»
  id            bigint generated always as identity primary key,
  origen        text,                                     -- dispositivo que guardó
  por           uuid,
  en            timestamptz not null default now()
);

-- Índices para las relaciones
create index if not exists compra_lineas_ingrediente on public.compra_lineas (ingrediente_id);
create index if not exists receta_ingredientes_ingrediente on public.receta_ingredientes (ingrediente_id);
create index if not exists receta_empaques_ingrediente on public.receta_empaques (ingrediente_id);
create index if not exists lab_pruebas_receta on public.lab_pruebas (receta_id);
create index if not exists producciones_receta on public.producciones (receta_id);
create index if not exists produccion_consumo_ingrediente on public.produccion_consumo (ingrediente_id);
create index if not exists cajas_empaque on public.cajas (empaque_id);
create index if not exists pedidos_cliente on public.pedidos (cliente_id);
create index if not exists pedidos_fecha on public.pedidos (fecha);
create index if not exists pedido_items_caja on public.pedido_items (caja_id);
create index if not exists pedido_items_receta on public.pedido_items (receta_id);
create index if not exists pedido_item_contenido_receta on public.pedido_item_contenido (receta_id);
create index if not exists facturas_cliente on public.facturas (cliente_id);
create index if not exists facturas_pedido on public.facturas (pedido_id);
create index if not exists facturas_fecha on public.facturas (fecha);
create index if not exists compras_fecha on public.compras (fecha);

-- ---------------------------------------------------------------------
-- 3) Guardar un registro de la app (con todas sus líneas)
--    Las referencias a registros que no existen se guardan vacías.
-- ---------------------------------------------------------------------
create or replace function public.merla_guardar_registro(col text, r jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id      text := public.merla_r(r, 'id');
  v_demo    boolean := public.merla_b(r, 'demo');
  -- clock_timestamp: registros sin fecha guardados juntos conservan su orden
  v_creado  timestamptz := coalesce(public.merla_ts(r, 'creado'), clock_timestamp());
  v_editado timestamptz := public.merla_ts(r, 'actualizado');
  v_por     uuid := auth.uid();
  base      text[] := array['id', 'creado', 'actualizado', 'demo'];
begin
  if v_id is null or jsonb_typeof(r) <> 'object' then raise exception 'Registro sin id en %', col; end if;

  if col = 'ingredientes' then
    insert into ingredientes (id, nombre, categoria, unidad, stock, minimo, costo, vence, proveedor, densidad, notas, alias, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), coalesce(merla_r(r, 'categoria'), 'Ingrediente'), coalesce(merla_r(r, 'unidad'), 'g'),
      coalesce(merla_n(r, 'stock'), 0), coalesce(merla_n(r, 'minimo'), 0), coalesce(merla_n(r, 'costo'), 0), merla_d(r, 'vence'),
      merla_t(r, 'proveedor'), merla_n(r, 'densidad'), merla_t(r, 'notas'), merla_txtarr(r, 'alias'), v_demo,
      r - (base || array['nombre', 'categoria', 'unidad', 'stock', 'minimo', 'costo', 'vence', 'proveedor', 'densidad', 'notas', 'alias']), v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, categoria, unidad, stock, minimo, costo, vence, proveedor, densidad, notas, alias, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.categoria, excluded.unidad, excluded.stock, excluded.minimo, excluded.costo, excluded.vence, excluded.proveedor, excluded.densidad, excluded.notas, excluded.alias, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  elsif col = 'compras' then
    insert into compras (id, fecha, proveedor, numero, estado, foto, notas, total_leido, texto_ocr, confirmada, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_d(r, 'fecha'), merla_t(r, 'proveedor'), merla_t(r, 'numero'), case when merla_t(r, 'estado') = 'confirmada' then 'confirmada' else 'borrador' end,
      merla_t(r, 'foto'), merla_t(r, 'notas'), merla_n(r, 'totalLeido'), merla_t(r, 'textoOcr'), merla_ts(r, 'confirmada'), v_demo,
      r - (base || array['fecha', 'proveedor', 'numero', 'estado', 'foto', 'notas', 'totalLeido', 'textoOcr', 'confirmada', 'lineas']), v_creado, v_editado, v_por)
    on conflict (id) do update set (fecha, proveedor, numero, estado, foto, notas, total_leido, texto_ocr, confirmada, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.fecha, excluded.proveedor, excluded.numero, excluded.estado, excluded.foto, excluded.notas, excluded.total_leido, excluded.texto_ocr, excluded.confirmada, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);
    delete from compra_lineas where compra_id = v_id;
    insert into compra_lineas (compra_id, posicion, id, descripcion, ingrediente_id, cantidad, unidad, total, vence, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), merla_t(e.l, 'descripcion'), (select i.id from ingredientes i where i.id = merla_r(e.l, 'ingredienteId')),
      merla_n(e.l, 'cantidad'), merla_t(e.l, 'unidad'), merla_n(e.l, 'total'), merla_d(e.l, 'vence'),
      e.l - array['id', 'descripcion', 'ingredienteId', 'cantidad', 'unidad', 'total', 'vence']
    from jsonb_array_elements(merla_arr(r, 'lineas')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';

  elsif col = 'insumos' then
    insert into insumos (id, nombre, uso_mensual, uso_unidad, densidad, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), coalesce(merla_n(r, 'usoMensual'), 0), merla_t(r, 'usoUnidad'), merla_n(r, 'densidad'), v_demo,
      r - (base || array['nombre', 'usoMensual', 'usoUnidad', 'densidad', 'opciones']), v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, uso_mensual, uso_unidad, densidad, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.uso_mensual, excluded.uso_unidad, excluded.densidad, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);
    delete from insumo_opciones where insumo_id = v_id;
    insert into insumo_opciones (insumo_id, posicion, id, nombre, tipo, cantidad, unidad, precio, detalle, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), merla_t(e.l, 'nombre'), coalesce(merla_r(e.l, 'tipo'), 'compra'), merla_n(e.l, 'cantidad'), merla_t(e.l, 'unidad'),
      merla_n(e.l, 'precio'), merla_t(e.l, 'detalle'), e.l - array['id', 'nombre', 'tipo', 'cantidad', 'unidad', 'precio', 'detalle']
    from jsonb_array_elements(merla_arr(r, 'opciones')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';

  elsif col = 'equipos' then
    insert into equipos (id, nombre, costo, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), coalesce(merla_n(r, 'costo'), 0), v_demo, r - (base || array['nombre', 'costo']), v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, costo, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.costo, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  elsif col = 'recetas' then
    insert into recetas (id, nombre, coleccion, foto, foto_arriba, foto_completa, version, rendimiento, precio, horas, tarifa_hora, empaque_extra, activo, notas, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), merla_t(r, 'coleccion'), merla_t(r, 'foto'), merla_t(r, 'fotoArriba'), merla_b(r, 'fotoCompleta'), merla_t(r, 'version'),
      coalesce(merla_n(r, 'rendimiento'), 1), coalesce(merla_n(r, 'precio'), 0), coalesce(merla_n(r, 'horas'), 0), merla_n(r, 'tarifaHora'),
      coalesce(merla_n(r, 'empaqueExtra'), 0), merla_b(r, 'activo'), merla_t(r, 'notas'), v_demo,
      r - (base || array['nombre', 'coleccion', 'foto', 'fotoArriba', 'fotoCompleta', 'version', 'rendimiento', 'precio', 'horas', 'tarifaHora', 'empaqueExtra', 'activo', 'notas', 'ingredientes', 'empaques', 'pasos']),
      v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, coleccion, foto, foto_arriba, foto_completa, version, rendimiento, precio, horas, tarifa_hora, empaque_extra, activo, notas, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.coleccion, excluded.foto, excluded.foto_arriba, excluded.foto_completa, excluded.version, excluded.rendimiento, excluded.precio, excluded.horas, excluded.tarifa_hora, excluded.empaque_extra, excluded.activo, excluded.notas, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);
    delete from receta_ingredientes where receta_id = v_id;
    insert into receta_ingredientes (receta_id, posicion, id, ingrediente_id, cantidad, unidad, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), (select i.id from ingredientes i where i.id = merla_r(e.l, 'ingredienteId')), merla_n(e.l, 'cantidad'), merla_t(e.l, 'unidad'),
      e.l - array['id', 'ingredienteId', 'cantidad', 'unidad']
    from jsonb_array_elements(merla_arr(r, 'ingredientes')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';
    delete from receta_empaques where receta_id = v_id;
    insert into receta_empaques (receta_id, posicion, id, ingrediente_id, cantidad, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), (select i.id from ingredientes i where i.id = merla_r(e.l, 'ingredienteId')), merla_n(e.l, 'cantidad'),
      e.l - array['id', 'ingredienteId', 'cantidad']
    from jsonb_array_elements(merla_arr(r, 'empaques')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';
    delete from receta_pasos where receta_id = v_id;
    insert into receta_pasos (receta_id, posicion, id, texto, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), merla_t(e.l, 'texto'), e.l - array['id', 'texto']
    from jsonb_array_elements(merla_arr(r, 'pasos')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';

  elsif col = 'lab' then
    insert into lab_pruebas (id, receta_id, nombre, prueba, fecha, textura, sabor, presentacion, notas, estado, foto, demo, extra, creado, editado, guardado_por)
    values (v_id, (select x.id from recetas x where x.id = merla_r(r, 'recetaId')), merla_t(r, 'nombre'), round(merla_n(r, 'prueba'))::integer, merla_d(r, 'fecha'),
      merla_t(r, 'textura'), merla_t(r, 'sabor'), merla_t(r, 'presentacion'), merla_t(r, 'notas'), coalesce(merla_r(r, 'estado'), 'En desarrollo'), merla_t(r, 'foto'), v_demo,
      r - (base || array['recetaId', 'nombre', 'prueba', 'fecha', 'textura', 'sabor', 'presentacion', 'notas', 'estado', 'foto']), v_creado, v_editado, v_por)
    on conflict (id) do update set (receta_id, nombre, prueba, fecha, textura, sabor, presentacion, notas, estado, foto, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.receta_id, excluded.nombre, excluded.prueba, excluded.fecha, excluded.textura, excluded.sabor, excluded.presentacion, excluded.notas, excluded.estado, excluded.foto, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  elsif col = 'producciones' then
    insert into producciones (id, receta_id, nombre, version, lote, fecha, estado, unidades, multiplicador, obtenidas, pasos_hechos, costo, costo_ingredientes, costo_empaque, costo_mano_obra, notas, finalizada, demo, extra, creado, editado, guardado_por)
    values (v_id, (select x.id from recetas x where x.id = merla_r(r, 'recetaId')), merla_t(r, 'nombre'), merla_t(r, 'version'), merla_t(r, 'lote'), merla_d(r, 'fecha'),
      coalesce(merla_r(r, 'estado'), 'En curso'), coalesce(merla_n(r, 'unidades'), 0), coalesce(merla_n(r, 'multiplicador'), 1), merla_n(r, 'obtenidas'),
      merla_txtarr(r, 'pasosHechos'), coalesce(merla_n(r, 'costo'), 0), merla_n(r, 'costoIngredientes'), merla_n(r, 'costoEmpaque'), merla_n(r, 'costoManoObra'),
      merla_t(r, 'notas'), merla_ts(r, 'finalizada'), v_demo,
      r - (base || array['recetaId', 'nombre', 'version', 'lote', 'fecha', 'estado', 'unidades', 'multiplicador', 'obtenidas', 'pasosHechos', 'costo', 'costoIngredientes', 'costoEmpaque', 'costoManoObra', 'notas', 'finalizada', 'consumo']),
      v_creado, v_editado, v_por)
    on conflict (id) do update set (receta_id, nombre, version, lote, fecha, estado, unidades, multiplicador, obtenidas, pasos_hechos, costo, costo_ingredientes, costo_empaque, costo_mano_obra, notas, finalizada, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.receta_id, excluded.nombre, excluded.version, excluded.lote, excluded.fecha, excluded.estado, excluded.unidades, excluded.multiplicador, excluded.obtenidas, excluded.pasos_hechos, excluded.costo, excluded.costo_ingredientes, excluded.costo_empaque, excluded.costo_mano_obra, excluded.notas, excluded.finalizada, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);
    delete from produccion_consumo where produccion_id = v_id;
    insert into produccion_consumo (produccion_id, posicion, ingrediente_id, nombre, cantidad, unidad, extra)
    select v_id, e.pos, (select i.id from ingredientes i where i.id = merla_r(e.l, 'ingredienteId')), merla_t(e.l, 'nombre'), merla_n(e.l, 'cantidad'), merla_t(e.l, 'unidad'),
      e.l - array['ingredienteId', 'nombre', 'cantidad', 'unidad']
    from jsonb_array_elements(merla_arr(r, 'consumo')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';

  elsif col = 'colecciones' then
    insert into colecciones (id, nombre, descripcion, foto, estado, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), merla_t(r, 'descripcion'), merla_t(r, 'foto'), coalesce(merla_r(r, 'estado'), 'Disponible'), v_demo,
      r - (base || array['nombre', 'descripcion', 'foto', 'estado']), v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, descripcion, foto, estado, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.descripcion, excluded.foto, excluded.estado, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  elsif col = 'cajas' then
    insert into cajas (id, nombre, porciones, precio_extra, empaque_id, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), greatest(1, coalesce(round(merla_n(r, 'porciones')), 1))::integer, coalesce(merla_n(r, 'precioExtra'), 0),
      (select i.id from ingredientes i where i.id = merla_r(r, 'empaqueId')), v_demo,
      r - (base || array['nombre', 'porciones', 'precioExtra', 'empaqueId']), v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, porciones, precio_extra, empaque_id, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.porciones, excluded.precio_extra, excluded.empaque_id, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  elsif col = 'clientes' then
    insert into clientes (id, nombre, telefono, email, notas, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'nombre'), merla_t(r, 'telefono'), merla_t(r, 'email'), merla_t(r, 'notas'), v_demo,
      r - (base || array['nombre', 'telefono', 'email', 'notas']), v_creado, v_editado, v_por)
    on conflict (id) do update set (nombre, telefono, email, notas, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.nombre, excluded.telefono, excluded.email, excluded.notas, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  elsif col = 'pedidos' then
    insert into pedidos (id, numero, cliente_id, fecha, hora, estado, descuento, notas, pagado, empaque_descontado, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'numero'), (select c.id from clientes c where c.id = merla_r(r, 'clienteId')), merla_d(r, 'fecha'), merla_h(r, 'hora'),
      coalesce(merla_r(r, 'estado'), 'Pendiente'), coalesce(merla_n(r, 'descuento'), 0), merla_t(r, 'notas'), merla_b(r, 'pagado'), merla_b(r, 'empaqueDescontado'), v_demo,
      r - (base || array['numero', 'clienteId', 'fecha', 'hora', 'estado', 'descuento', 'notas', 'pagado', 'empaqueDescontado', 'items']), v_creado, v_editado, v_por)
    on conflict (id) do update set (numero, cliente_id, fecha, hora, estado, descuento, notas, pagado, empaque_descontado, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.numero, excluded.cliente_id, excluded.fecha, excluded.hora, excluded.estado, excluded.descuento, excluded.notas, excluded.pagado, excluded.empaque_descontado, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);
    delete from pedido_items where pedido_id = v_id;   -- borra también su contenido
    insert into pedido_items (pedido_id, posicion, id, tipo, caja_id, receta_id, nombre, cantidad, precio, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), coalesce(merla_r(e.l, 'tipo'), 'suelto'),
      (select c.id from cajas c where c.id = merla_r(e.l, 'cajaId')), (select x.id from recetas x where x.id = merla_r(e.l, 'recetaId')),
      merla_t(e.l, 'nombre'), coalesce(merla_n(e.l, 'cantidad'), 1), coalesce(merla_n(e.l, 'precio'), 0),
      e.l - array['id', 'tipo', 'cajaId', 'recetaId', 'nombre', 'cantidad', 'precio', 'contenido']
    from jsonb_array_elements(merla_arr(r, 'items')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';
    insert into pedido_item_contenido (pedido_id, item_posicion, posicion, receta_id, nombre, cantidad, extra)
    select v_id, e.pos, c.pos, (select x.id from recetas x where x.id = merla_r(c.l, 'recetaId')), merla_t(c.l, 'nombre'), coalesce(merla_n(c.l, 'cantidad'), 0),
      c.l - array['recetaId', 'nombre', 'cantidad']
    from jsonb_array_elements(merla_arr(r, 'items')) with ordinality as e(l, pos)
    cross join lateral jsonb_array_elements(merla_arr(e.l, 'contenido')) with ordinality as c(l, pos)
    where jsonb_typeof(e.l) = 'object' and jsonb_typeof(c.l) = 'object';

  elsif col = 'facturas' then
    insert into facturas (id, numero, fecha, cliente_id, cliente_nombre, cliente_contacto, pedido_id, estado, descuento, descuento_tipo, impuesto, impuesto_nombre, notas, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'numero'), merla_d(r, 'fecha'), (select c.id from clientes c where c.id = merla_r(r, 'clienteId')), merla_t(r, 'clienteNombre'),
      merla_t(r, 'clienteContacto'), (select p.id from pedidos p where p.id = merla_r(r, 'pedidoId')), coalesce(merla_r(r, 'estado'), 'Pendiente'),
      coalesce(merla_n(r, 'descuento'), 0), case when merla_t(r, 'descuentoTipo') = '%' then '%' else '$' end, coalesce(merla_n(r, 'impuesto'), 0),
      merla_t(r, 'impuestoNombre'), merla_t(r, 'notas'), v_demo,
      r - (base || array['numero', 'fecha', 'clienteId', 'clienteNombre', 'clienteContacto', 'pedidoId', 'estado', 'descuento', 'descuentoTipo', 'impuesto', 'impuestoNombre', 'notas', 'items']),
      v_creado, v_editado, v_por)
    on conflict (id) do update set (numero, fecha, cliente_id, cliente_nombre, cliente_contacto, pedido_id, estado, descuento, descuento_tipo, impuesto, impuesto_nombre, notas, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.numero, excluded.fecha, excluded.cliente_id, excluded.cliente_nombre, excluded.cliente_contacto, excluded.pedido_id, excluded.estado, excluded.descuento, excluded.descuento_tipo, excluded.impuesto, excluded.impuesto_nombre, excluded.notas, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);
    delete from factura_lineas where factura_id = v_id;
    insert into factura_lineas (factura_id, posicion, id, descripcion, cantidad, precio, extra)
    select v_id, e.pos, merla_r(e.l, 'id'), merla_t(e.l, 'descripcion'), coalesce(merla_n(e.l, 'cantidad'), 0), coalesce(merla_n(e.l, 'precio'), 0),
      e.l - array['id', 'descripcion', 'cantidad', 'precio']
    from jsonb_array_elements(merla_arr(r, 'items')) with ordinality as e(l, pos) where jsonb_typeof(e.l) = 'object';

  elsif col = 'tareas' then
    insert into tareas (id, texto, hecho, demo, extra, creado, editado, guardado_por)
    values (v_id, merla_t(r, 'texto'), merla_b(r, 'hecho'), v_demo, r - (base || array['texto', 'hecho']), v_creado, v_editado, v_por)
    on conflict (id) do update set (texto, hecho, demo, extra, editado, guardado_en, guardado_por)
      = (excluded.texto, excluded.hecho, excluded.demo, excluded.extra, excluded.editado, now(), excluded.guardado_por);

  else
    raise exception 'Colección desconocida: %', col;
  end if;
end $$;

create or replace function public.merla_tabla(col text) returns text language sql immutable as $$
  select case col
    when 'ingredientes' then 'ingredientes' when 'compras' then 'compras' when 'insumos' then 'insumos' when 'equipos' then 'equipos'
    when 'recetas' then 'recetas' when 'lab' then 'lab_pruebas' when 'producciones' then 'producciones'
    when 'colecciones' then 'colecciones' when 'cajas' then 'cajas' when 'clientes' then 'clientes'
    when 'pedidos' then 'pedidos' when 'facturas' then 'facturas' when 'tareas' then 'tareas' end $$;

-- Orden de guardado: primero lo que otros registros referencian
create or replace function public.merla_orden() returns text[] language sql immutable as $$
  select array['ingredientes', 'clientes', 'colecciones', 'insumos', 'equipos', 'recetas', 'cajas', 'compras', 'lab', 'producciones', 'pedidos', 'facturas', 'tareas'] $$;

-- ---------------------------------------------------------------------
-- 4) Lo que llama la app
-- ---------------------------------------------------------------------
-- cambios = { "upserts": [{coleccion, datos}], "borrar": [{coleccion, id}], "docs": [{clave, datos}] }
create or replace function public.merla_guardar(cambios jsonb, origen text default null) returns void
language plpgsql security definer set search_path = public as $$
declare x jsonb; c text; t text;
begin
  if not public.merla_es_autorizado() then
    raise exception 'Tu usuario no tiene acceso a MERLA Studio.' using errcode = '42501';
  end if;
  if not public.merla_puede_editar() then
    raise exception 'Tu usuario es de solo lectura: no puede guardar cambios.' using errcode = '42501';
  end if;
  foreach c in array merla_orden() loop
    for x in select e.v from jsonb_array_elements(coalesce(cambios -> 'upserts', '[]')) with ordinality as e(v, n)
             where e.v ->> 'coleccion' = c order by e.n loop
      perform merla_guardar_registro(c, x -> 'datos');
    end loop;
  end loop;
  for x in select value from jsonb_array_elements(coalesce(cambios -> 'borrar', '[]')) loop
    t := merla_tabla(x ->> 'coleccion');
    if t is null then raise exception 'Colección desconocida: %', x ->> 'coleccion'; end if;
    execute format('delete from public.%I where id = $1', t) using x ->> 'id';
  end loop;
  for x in select value from jsonb_array_elements(coalesce(cambios -> 'docs', '[]')) loop
    insert into merla_documentos (clave, datos, guardado_por) values (x ->> 'clave', x -> 'datos', auth.uid())
    on conflict (clave) do update set datos = excluded.datos, guardado_en = now(), guardado_por = excluded.guardado_por;
  end loop;
  insert into merla_cambios (origen, por) values (origen, auth.uid());
  delete from merla_cambios where en < now() - interval '1 day';
end $$;

-- Devuelve todos los datos en el formato de la app
create or replace function public.merla_cargar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.merla_es_autorizado() then
    raise exception 'Tu usuario no tiene acceso a MERLA Studio.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'ingredientes', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'categoria', t.categoria, 'unidad', t.unidad,
        'stock', t.stock, 'minimo', t.minimo, 'costo', t.costo, 'vence', merla_jd(t.vence), 'proveedor', t.proveedor, 'densidad', merla_jn(t.densidad),
        'notas', t.notas, 'alias', to_jsonb(t.alias)) || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from ingredientes t),

    'compras', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'fecha', merla_jd(t.fecha), 'proveedor', t.proveedor, 'numero', t.numero,
        'estado', t.estado, 'foto', t.foto, 'notas', t.notas, 'textoOcr', t.texto_ocr,
        'lineas', (select coalesce(jsonb_agg(l.extra || merla_jid(l.id) || jsonb_build_object('descripcion', l.descripcion, 'ingredienteId', coalesce(l.ingrediente_id, ''),
            'cantidad', merla_jn(l.cantidad), 'unidad', l.unidad, 'total', merla_jn(l.total), 'vence', merla_jd(l.vence)) order by l.posicion), '[]')
          from compra_lineas l where l.compra_id = t.id))
        || jsonb_strip_nulls(jsonb_build_object('totalLeido', t.total_leido, 'confirmada', t.confirmada))
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from compras t),

    'insumos', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'usoMensual', t.uso_mensual, 'usoUnidad', t.uso_unidad,
        'densidad', merla_jn(t.densidad),
        'opciones', (select coalesce(jsonb_agg(o.extra || merla_jid(o.id) || jsonb_build_object('nombre', o.nombre, 'tipo', o.tipo, 'cantidad', merla_jn(o.cantidad),
            'unidad', o.unidad, 'precio', merla_jn(o.precio)) || case when o.detalle <> '' then jsonb_build_object('detalle', o.detalle) else '{}'::jsonb end order by o.posicion), '[]')
          from insumo_opciones o where o.insumo_id = t.id))
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from insumos t),

    'equipos', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'costo', t.costo)
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from equipos t),

    'recetas', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'coleccion', t.coleccion, 'foto', t.foto,
        'fotoArriba', t.foto_arriba, 'fotoCompleta', t.foto_completa, 'version', t.version, 'rendimiento', t.rendimiento, 'precio', t.precio,
        'horas', t.horas, 'tarifaHora', merla_jn(t.tarifa_hora), 'empaqueExtra', t.empaque_extra, 'activo', t.activo, 'notas', t.notas,
        'ingredientes', (select coalesce(jsonb_agg(l.extra || merla_jid(l.id) || jsonb_build_object('ingredienteId', coalesce(l.ingrediente_id, ''),
            'cantidad', merla_jn(l.cantidad), 'unidad', l.unidad) order by l.posicion), '[]') from receta_ingredientes l where l.receta_id = t.id),
        'empaques', (select coalesce(jsonb_agg(l.extra || merla_jid(l.id) || jsonb_build_object('ingredienteId', coalesce(l.ingrediente_id, ''),
            'cantidad', merla_jn(l.cantidad)) order by l.posicion), '[]') from receta_empaques l where l.receta_id = t.id),
        'pasos', (select coalesce(jsonb_agg(l.extra || merla_jid(l.id) || jsonb_build_object('texto', l.texto) order by l.posicion), '[]')
          from receta_pasos l where l.receta_id = t.id))
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from recetas t),

    'lab', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'recetaId', coalesce(t.receta_id, ''), 'nombre', t.nombre, 'prueba', t.prueba,
        'fecha', merla_jd(t.fecha), 'textura', t.textura, 'sabor', t.sabor, 'presentacion', t.presentacion, 'notas', t.notas, 'estado', t.estado, 'foto', t.foto)
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from lab_pruebas t),

    'producciones', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'recetaId', coalesce(t.receta_id, ''), 'nombre', t.nombre,
        'version', t.version, 'lote', t.lote, 'fecha', merla_jd(t.fecha), 'estado', t.estado, 'unidades', t.unidades, 'multiplicador', t.multiplicador,
        'obtenidas', t.obtenidas, 'pasosHechos', to_jsonb(t.pasos_hechos), 'costo', t.costo, 'notas', t.notas,
        'consumo', (select coalesce(jsonb_agg(l.extra || jsonb_build_object('ingredienteId', coalesce(l.ingrediente_id, ''), 'nombre', l.nombre,
            'cantidad', merla_jn(l.cantidad), 'unidad', l.unidad) order by l.posicion), '[]') from produccion_consumo l where l.produccion_id = t.id))
        || jsonb_strip_nulls(jsonb_build_object('costoIngredientes', t.costo_ingredientes, 'costoEmpaque', t.costo_empaque,
            'costoManoObra', t.costo_mano_obra, 'finalizada', t.finalizada))
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from producciones t),

    'colecciones', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'descripcion', t.descripcion, 'foto', t.foto,
        'estado', t.estado) || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from colecciones t),

    'cajas', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'porciones', t.porciones, 'precioExtra', t.precio_extra,
        'empaqueId', coalesce(t.empaque_id, '')) || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from cajas t),

    'clientes', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'nombre', t.nombre, 'telefono', t.telefono, 'email', t.email,
        'notas', t.notas) || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from clientes t),

    'pedidos', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'numero', t.numero, 'clienteId', coalesce(t.cliente_id, ''),
        'fecha', merla_jd(t.fecha), 'hora', merla_jh(t.hora), 'estado', t.estado, 'descuento', t.descuento, 'notas', t.notas, 'pagado', t.pagado,
        'items', (select coalesce(jsonb_agg(i.extra || merla_jid(i.id) || jsonb_build_object('tipo', i.tipo, 'nombre', i.nombre, 'cantidad', i.cantidad,
            'precio', i.precio, 'recetaId', coalesce(i.receta_id, ''), 'cajaId', coalesce(i.caja_id, ''))
            -- «contenido» solo en cajas: en los productos sueltos la app lo trata como ausente
            || case when i.tipo = 'caja' or exists (select 1 from pedido_item_contenido c where c.pedido_id = i.pedido_id and c.item_posicion = i.posicion)
                 then jsonb_build_object('contenido', (select coalesce(jsonb_agg(c.extra || jsonb_build_object('recetaId', coalesce(c.receta_id, ''),
                   'nombre', c.nombre, 'cantidad', c.cantidad) order by c.posicion), '[]')
                   from pedido_item_contenido c where c.pedido_id = i.pedido_id and c.item_posicion = i.posicion))
                 else '{}'::jsonb end
            order by i.posicion), '[]') from pedido_items i where i.pedido_id = t.id))
        || case when t.empaque_descontado then '{"empaqueDescontado": true}'::jsonb else '{}'::jsonb end
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from pedidos t),

    'facturas', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'numero', t.numero, 'fecha', merla_jd(t.fecha),
        'clienteId', coalesce(t.cliente_id, ''), 'clienteNombre', t.cliente_nombre, 'clienteContacto', t.cliente_contacto, 'pedidoId', coalesce(t.pedido_id, ''),
        'estado', t.estado, 'descuento', t.descuento, 'descuentoTipo', t.descuento_tipo, 'impuesto', t.impuesto, 'notas', t.notas,
        'items', (select coalesce(jsonb_agg(l.extra || merla_jid(l.id) || jsonb_build_object('descripcion', l.descripcion, 'cantidad', l.cantidad,
            'precio', l.precio) order by l.posicion), '[]') from factura_lineas l where l.factura_id = t.id))
        || case when t.impuesto_nombre <> '' then jsonb_build_object('impuestoNombre', t.impuesto_nombre) else '{}'::jsonb end
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from facturas t),

    'tareas', (select coalesce(jsonb_agg(t.extra || jsonb_build_object('id', t.id, 'texto', t.texto, 'hecho', t.hecho)
        || merla_jmeta(t.demo, t.creado, t.editado) order by t.creado, t.id), '[]') from tareas t)
  ) into res;
  res := res || coalesce((select jsonb_object_agg(d.clave, d.datos) from merla_documentos d), '{}'::jsonb);
  -- El rol «visor» recibe una versión sin información financiera
  if public.merla_rol() = 'visor' then res := public.merla_vista_visor(res); end if;
  return res;
end $$;

-- Quita claves de cada elemento de una lista JSON
create or replace function public.merla_sin(arr jsonb, claves text[]) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(e.v - claves order by e.n), '[]'::jsonb)
  from jsonb_array_elements(coalesce(arr, '[]'::jsonb)) with ordinality as e(v, n);
$$;

-- Lo que ve el rol «visor»: sin compras, facturas, equipos, comparativas de insumos,
-- proyecciones ni simulador; sin costos, precios, descuentos ni pagos; y de los
-- ajustes solo los datos de presentación del negocio.
create or replace function public.merla_vista_visor(d jsonb) returns jsonb language sql immutable as $$
  select (d - array['proyeccion', 'simulador']) || jsonb_build_object(
    'compras', '[]'::jsonb, 'facturas', '[]'::jsonb, 'equipos', '[]'::jsonb, 'insumos', '[]'::jsonb,
    'ingredientes', public.merla_sin(d -> 'ingredientes', array['costo']),
    'recetas', public.merla_sin(d -> 'recetas', array['precio', 'tarifaHora', 'empaqueExtra']),
    'producciones', public.merla_sin(d -> 'producciones', array['costo', 'costoIngredientes', 'costoEmpaque', 'costoManoObra']),
    'cajas', public.merla_sin(d -> 'cajas', array['precioExtra']),
    'pedidos', (select coalesce(jsonb_agg((e.v - array['descuento', 'pagado'])
                  || jsonb_build_object('items', public.merla_sin(e.v -> 'items', array['precio'])) order by e.n), '[]'::jsonb)
                from jsonb_array_elements(coalesce(d -> 'pedidos', '[]'::jsonb)) with ordinality as e(v, n)),
    'ajustes', (select coalesce(jsonb_object_agg(a.k, a.v), '{}'::jsonb) from jsonb_each(coalesce(d -> 'ajustes', '{}'::jsonb)) as a(k, v)
                where a.k in ('negocio', 'subtitulo', 'lema', 'logo', 'moneda', 'diasAvisoVence', 'sellos')));
$$;

-- ---------------------------------------------------------------------
-- 5) Seguridad: solo merla_guardar escribe. Las tablas completas solo las leen
--    administradores y miembros; el visor ve sus datos únicamente a través de
--    merla_cargar (recortados) y recibe los avisos de merla_cambios.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['ingredientes', 'compras', 'compra_lineas', 'insumos', 'insumo_opciones', 'equipos', 'recetas', 'receta_ingredientes',
    'receta_empaques', 'receta_pasos', 'lab_pruebas', 'producciones', 'produccion_consumo', 'colecciones', 'cajas', 'clientes', 'pedidos',
    'pedido_items', 'pedido_item_contenido', 'facturas', 'factura_lineas', 'tareas', 'merla_documentos', 'merla_cambios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists merla_leer on public.%I', t);
    execute format('create policy merla_leer on public.%I for select to authenticated using (%s)', t,
      case when t = 'merla_cambios' then 'public.merla_es_autorizado()' else 'public.merla_puede_editar()' end);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Las funciones internas no se pueden llamar desde la app; solo merla_cargar y merla_guardar
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.merla_es_autorizado() to authenticated;   -- la usan las reglas de lectura
grant execute on function public.merla_puede_editar() to authenticated;
grant execute on function public.merla_rol() to authenticated;
grant execute on function public.merla_cargar() to authenticated;
grant execute on function public.merla_guardar(jsonb, text) to authenticated;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------
-- 6) Tiempo real: la app escucha merla_cambios para recargar cuando otro dispositivo guarda
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.merla_cambios;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- ---------------------------------------------------------------------
-- 7) Migración: pasa los datos de la versión anterior (tabla única merla_registros)
--    a las tablas nuevas. La tabla antigua se conserva como merla_registros_antiguo.
-- ---------------------------------------------------------------------
do $$
declare c text; x record;
begin
  if to_regclass('public.merla_registros') is null then return; end if;
  foreach c in array public.merla_orden() loop
    for x in execute 'select datos from public.merla_registros where coleccion = $1' using c loop
      perform public.merla_guardar_registro(c, x.datos);
    end loop;
  end loop;
  execute 'insert into public.merla_documentos (clave, datos)
           select id, datos from public.merla_registros
           where coleccion = ''_doc'' and id in (''ajustes'', ''proyeccion'', ''simulador'', ''meta'')
           on conflict (clave) do nothing';
  if to_regclass('public.merla_registros_antiguo') is null then
    alter table public.merla_registros rename to merla_registros_antiguo;
  else
    drop table public.merla_registros;
  end if;
  revoke all on public.merla_registros_antiguo from anon, authenticated;
end $$;
