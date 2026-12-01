-- =====================================================================
-- MERLA Studio — base de datos privada en Supabase (1 de 2): usuarios y acceso
-- Ejecutar completo en: Supabase → SQL Editor → New query → Run
-- Después ejecuta supabase/tablas.sql (inventario, recetas, pedidos…).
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
  rol      text not null default 'miembro' check (rol in ('admin', 'miembro', 'visor')),
  activo   boolean not null default true,
  creado   timestamptz not null default now()
);
-- Roles:
--   admin   → todo, y además gestiona usuarios (crear, roles, dar de baja)
--   miembro → registra y edita todo
--   visor   → solo ve; sin facturas, compras, finanzas, precios ni costos
-- (Instalaciones anteriores solo admitían admin/miembro: se actualiza la regla)
alter table public.merla_usuarios drop constraint if exists merla_usuarios_rol_check;
alter table public.merla_usuarios add constraint merla_usuarios_rol_check check (rol in ('admin', 'miembro', 'visor'));
-- El usuario no distingue mayúsculas: «LCoronado» y «lcoronado» son el mismo
create unique index if not exists merla_usuarios_usuario_unico on public.merla_usuarios (lower(usuario));

-- 2) ¿El usuario conectado tiene acceso? (perfil existente y activo)
--    Los datos del negocio (supabase/tablas.sql) usan estas mismas comprobaciones.
create or replace function public.merla_es_autorizado() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.merla_usuarios u where u.id = auth.uid() and u.activo);
$$;
-- Rol del usuario conectado (null si no tiene perfil activo)
create or replace function public.merla_rol() returns text
language sql stable security definer set search_path = public as $$
  select u.rol from public.merla_usuarios u where u.id = auth.uid() and u.activo;
$$;
-- ¿Puede registrar y editar datos? (administradores y miembros; el visor no)
create or replace function public.merla_puede_editar() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.merla_rol() in ('admin', 'miembro'), false);
$$;

-- 3) Seguridad por filas: sin un usuario activo no se ve nada
alter table public.merla_usuarios enable row level security;

-- Perfiles: el equipo activo ve la lista; cada persona ve siempre el suyo.
-- Crear, editar o desactivar usuarios solo se hace desde la función «merla-usuarios»
-- (supabase/functions/merla-usuarios), que comprueba que quien lo pide es administrador.
drop policy if exists merla_usuarios_leer on public.merla_usuarios;
create policy merla_usuarios_leer on public.merla_usuarios for select to authenticated
  using (id = auth.uid() or public.merla_es_autorizado());

-- Permisos explícitos (los proyectos nuevos de Supabase ya no exponen tablas automáticamente)
grant usage on schema public to authenticated;
grant select on public.merla_usuarios to authenticated;
revoke insert, update, delete on public.merla_usuarios from authenticated;
-- La función «merla-usuarios» trabaja con el rol de servicio: también necesita permisos explícitos
grant select, insert, update, delete on public.merla_usuarios to service_role;
revoke all on public.merla_usuarios from anon;

-- Versiones anteriores usaban una lista de correos; ya no se necesita
drop table if exists public.merla_autorizados;
