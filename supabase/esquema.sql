-- =====================================================================
-- MERLA Studio — base de datos privada en Supabase
-- Ejecutar completo en: Supabase → SQL Editor → New query → Run
-- Se puede volver a ejecutar sin perder datos.
-- =====================================================================

-- 1) Usuarios de la app
--    Cada persona entra con un NOMBRE DE USUARIO y una contraseña.
--    La contraseña la guarda Supabase Auth (cifrada); aquí solo va el perfil.
--    Internamente Supabase necesita un correo: se usa <usuario>@usuarios.merla-studio.app
--    (no es un buzón real y nunca se envían correos a esa dirección).
create table if not exists public.merla_usuarios (
  id       uuid primary key references auth.users (id) on delete cascade,
  usuario  text not null check (usuario ~ '^[A-Za-z0-9._-]{3,30}$'),
  nombre   text not null,
  saludo   text not null default 'Hola',
  rol      text not null default 'miembro' check (rol in ('admin', 'miembro')),
  activo   boolean not null default true,
  creado   timestamptz not null default now()
);
-- El usuario no distingue mayúsculas: «LCoronado» y «lcoronado» son el mismo
create unique index if not exists merla_usuarios_usuario_unico on public.merla_usuarios (lower(usuario));

-- 2) Registros de la app: una fila por elemento (ingrediente, receta, pedido…)
create table if not exists public.merla_registros (
  coleccion       text not null,             -- 'ingredientes', 'recetas', 'pedidos', … o '_doc' para ajustes
  id              text not null,
  datos           jsonb not null,
  actualizado     timestamptz not null default now(),
  actualizado_por text,
  primary key (coleccion, id)
);
create index if not exists merla_registros_actualizado on public.merla_registros (actualizado desc);

create or replace function public.merla_tocar() returns trigger language plpgsql as $$
begin new.actualizado := now(); return new; end $$;
drop trigger if exists merla_tocar on public.merla_registros;
create trigger merla_tocar before insert or update on public.merla_registros for each row execute function public.merla_tocar();

-- 3) ¿El usuario conectado tiene acceso? (perfil existente y activo)
create or replace function public.merla_es_autorizado() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.merla_usuarios u where u.id = auth.uid() and u.activo);
$$;

-- 4) Seguridad por filas: sin un usuario activo no se ve ni se toca nada
alter table public.merla_registros enable row level security;
alter table public.merla_usuarios enable row level security;

drop policy if exists merla_leer on public.merla_registros;
drop policy if exists merla_crear on public.merla_registros;
drop policy if exists merla_editar on public.merla_registros;
drop policy if exists merla_borrar on public.merla_registros;
create policy merla_leer   on public.merla_registros for select to authenticated using (public.merla_es_autorizado());
create policy merla_crear  on public.merla_registros for insert to authenticated with check (public.merla_es_autorizado());
create policy merla_editar on public.merla_registros for update to authenticated using (public.merla_es_autorizado()) with check (public.merla_es_autorizado());
create policy merla_borrar on public.merla_registros for delete to authenticated using (public.merla_es_autorizado());

-- Perfiles: el equipo activo ve la lista; cada persona ve siempre el suyo.
-- Crear, editar o desactivar usuarios solo se hace desde la función «merla-usuarios»
-- (supabase/functions/merla-usuarios), que comprueba que quien lo pide es administrador.
drop policy if exists merla_usuarios_leer on public.merla_usuarios;
create policy merla_usuarios_leer on public.merla_usuarios for select to authenticated
  using (id = auth.uid() or public.merla_es_autorizado());

-- Permisos explícitos (los proyectos nuevos de Supabase ya no exponen tablas automáticamente)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.merla_registros to authenticated;
grant select on public.merla_usuarios to authenticated;
revoke insert, update, delete on public.merla_usuarios from authenticated;
-- La función «merla-usuarios» trabaja con el rol de servicio: también necesita permisos explícitos
grant select, insert, update, delete on public.merla_usuarios, public.merla_registros to service_role;
revoke all on public.merla_registros, public.merla_usuarios from anon;

-- Versiones anteriores usaban una lista de correos; ya no se necesita
drop table if exists public.merla_autorizados;

-- 5) Sincronización en tiempo real entre los teléfonos
do $$ begin
  alter publication supabase_realtime add table public.merla_registros;
exception when duplicate_object then null; when undefined_object then null; end $$;
