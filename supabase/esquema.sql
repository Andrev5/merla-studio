-- =====================================================================
-- MERLA Studio — base de datos privada en Supabase (2 usuarios)
-- Ejecutar completo en: Supabase → SQL Editor → New query → Run
-- =====================================================================

-- 1) Correos autorizados (solo estas personas pueden ver y editar datos)
create table if not exists public.merla_autorizados (
  email text primary key check (email = lower(email))
);
-- ⚠️ Cambia estos dos correos por los vuestros (en minúsculas):
insert into public.merla_autorizados (email) values
  ('linda@ejemplo.com'),
  ('andre@ejemplo.com')
on conflict do nothing;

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

-- 3) Función: ¿el usuario conectado está autorizado?
create or replace function public.merla_es_autorizado() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.merla_autorizados a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- 4) Seguridad por filas: sin autorización no se ve ni se toca nada
alter table public.merla_registros enable row level security;
alter table public.merla_autorizados enable row level security;
drop policy if exists merla_leer on public.merla_registros;
drop policy if exists merla_crear on public.merla_registros;
drop policy if exists merla_editar on public.merla_registros;
drop policy if exists merla_borrar on public.merla_registros;
create policy merla_leer   on public.merla_registros for select to authenticated using (public.merla_es_autorizado());
create policy merla_crear  on public.merla_registros for insert to authenticated with check (public.merla_es_autorizado());
create policy merla_editar on public.merla_registros for update to authenticated using (public.merla_es_autorizado()) with check (public.merla_es_autorizado());
create policy merla_borrar on public.merla_registros for delete to authenticated using (public.merla_es_autorizado());
-- Permisos explícitos (los proyectos nuevos de Supabase ya no exponen tablas automáticamente)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.merla_registros to authenticated;
-- La lista de correos no se expone a la app; nadie anónimo ve los registros
revoke all on public.merla_autorizados from anon, authenticated;
revoke all on public.merla_registros from anon;

-- 5) Sincronización en tiempo real entre los dos teléfonos
do $$ begin
  alter publication supabase_realtime add table public.merla_registros;
exception when duplicate_object then null; when undefined_object then null; end $$;
