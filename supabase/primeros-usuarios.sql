-- =====================================================================
-- MERLA Studio — perfiles de los dos primeros usuarios (administradores)
-- ---------------------------------------------------------------------
-- ANTES de ejecutar esto, crea las dos cuentas en
--   Authentication → Users → Add user → Create new user
-- con estos correos internos (no son buzones reales) y marca «Auto Confirm User»:
--   lcoronado@usuarios.merla-studio.app
--   agiron@usuarios.merla-studio.app
-- Las contraseñas se escriben SOLO en ese formulario de Supabase:
-- nunca en este archivo ni en el repositorio.
--
-- Después ejecuta este archivo en SQL Editor. Los siguientes usuarios se
-- crean desde la app: Ajustes → Usuarios → Nuevo usuario.
-- =====================================================================
insert into public.merla_usuarios (id, usuario, nombre, saludo, rol)
select u.id, v.usuario, v.nombre, v.saludo, 'admin'
from (values
  ('LCoronado', 'Linda', 'Bienvenida'),
  ('AGiron',    'André', 'Bienvenido')
) as v (usuario, nombre, saludo)
join auth.users u on lower(u.email) = lower(v.usuario) || '@usuarios.merla-studio.app'
on conflict (id) do nothing;

-- Comprobación: deben aparecer las dos filas
select usuario, nombre, rol, activo from public.merla_usuarios order by creado;
