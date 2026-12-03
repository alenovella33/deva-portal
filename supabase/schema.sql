-- =====================================================================
--  PORTAL DE REFERENTES DEVA · Esquema de base de datos y seguridad
--  Pegar completo en Supabase → SQL Editor → Run (una sola vez).
--  Después correr también 02-documentos.sql (sección Documentos).
--
--  Seguridad (Row Level Security):
--   · Usuario nuevo = "pendiente": no ve nada hasta que la coordinación
--     le asigna rol y provincia.
--   · Referente: ve y carga SOLO las actividades de su provincia;
--     chatea en el grupo General, en el de su provincia y por privado.
--   · Admin (coordinación): ve todas las provincias, todos los grupos,
--     arma el diario y los reportes. No lee chats privados ajenos.
--   · Archivos en un bucket PRIVADO, con las mismas reglas.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Provincias (24 jurisdicciones) ----------
create table if not exists public.provincias (
  id      int primary key,
  nombre  text not null unique,
  region  text not null
);

insert into public.provincias (id, nombre, region) values
 (1,'Buenos Aires','Centro'), (2,'Ciudad Autónoma de Buenos Aires','Centro'),
 (3,'Catamarca','NOA'), (4,'Chaco','NEA'), (5,'Chubut','Patagonia'),
 (6,'Córdoba','Centro'), (7,'Corrientes','NEA'), (8,'Entre Ríos','Centro'),
 (9,'Formosa','NEA'), (10,'Jujuy','NOA'), (11,'La Pampa','Patagonia'),
 (12,'La Rioja','NOA'), (13,'Mendoza','Cuyo'), (14,'Misiones','NEA'),
 (15,'Neuquén','Patagonia'), (16,'Río Negro','Patagonia'), (17,'Salta','NOA'),
 (18,'San Juan','Cuyo'), (19,'San Luis','Cuyo'), (20,'Santa Cruz','Patagonia'),
 (21,'Santa Fe','Centro'), (22,'Santiago del Estero','NOA'),
 (23,'Tierra del Fuego','Patagonia'), (24,'Tucumán','NOA')
on conflict (id) do nothing;

-- ---------- Perfiles ----------
create table if not exists public.perfiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text,
  nombre        text not null default '',
  rol           text not null default 'pendiente'
                check (rol in ('pendiente','referente','admin')),
  provincia_id  int references public.provincias(id),
  creado        timestamptz not null default now()
);

-- ---------- Funciones de permisos ----------
create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select rol from public.perfiles where id = auth.uid()), 'pendiente');
$$;

create or replace function public.mi_provincia() returns int
language sql stable security definer set search_path = public as $$
  select provincia_id from public.perfiles where id = auth.uid();
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mi_rol() = 'admin';
$$;

-- Canales: 'general' | 'prov_<id>' | 'dm_<uuid>_<uuid>'
create or replace function public.puede_ver_canal(c text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  r text := public.mi_rol();
  p int  := public.mi_provincia();
begin
  if auth.uid() is null or r = 'pendiente' then return false; end if;
  if c = 'general' then return true; end if;
  if c like 'prov\_%' then
    return coalesce(r = 'admin' or c = 'prov_' || p::text, false);
  end if;
  if c like 'dm\_%' then
    return position(auth.uid()::text in c) > 0;
  end if;
  return false;
end $$;

-- Rutas de archivos: actividades/<provincia_id>/...  |  chat/<canal>/...
create or replace function public.puede_ver_archivo(ruta text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  partes text[] := string_to_array(ruta, '/');
begin
  if public.mi_rol() = 'pendiente' then return false; end if;
  if partes[1] in ('actividades', 'documentos') then
    return coalesce(public.es_admin() or partes[2] = public.mi_provincia()::text, false);
  end if;
  if partes[1] = 'chat' then
    return public.puede_ver_canal(partes[2]);
  end if;
  return false;
end $$;

-- Crear el perfil automáticamente al registrarse
create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email, nombre)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', ''));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.nuevo_usuario();

-- Un usuario común solo puede cambiar su nombre (no su rol ni su provincia)
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.es_admin() then
    new.rol := old.rol;
    new.provincia_id := old.provincia_id;
    new.email := old.email;
  end if;
  return new;
end $$;

drop trigger if exists proteger_perfil on public.perfiles;
create trigger proteger_perfil
  before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- ---------- Actividades ----------
create table if not exists public.actividades (
  id            uuid primary key default gen_random_uuid(),
  provincia_id  int not null references public.provincias(id),
  autor_id      uuid default auth.uid() references public.perfiles(id) on delete set null,
  fecha         date not null,
  titulo        text not null,
  tipo          text not null,
  disciplina    text,
  modalidad     text,
  lugar         text,
  participantes int default 0,
  descripcion   text,
  logros        text,
  adjuntos      jsonb not null default '[]'::jsonb,
  creado        timestamptz not null default now(),
  actualizado   timestamptz not null default now()
);
create index if not exists actividades_prov_fecha on public.actividades (provincia_id, fecha);

-- ---------- Mensajes de chat ----------
create table if not exists public.mensajes (
  id         uuid primary key default gen_random_uuid(),
  canal      text not null,
  autor_id   uuid default auth.uid() references public.perfiles(id) on delete set null,
  texto      text,
  adjunto    jsonb,
  destacado  boolean not null default false,   -- 📌 aparece en el Diario
  creado     timestamptz not null default now()
);
create index if not exists mensajes_canal_creado on public.mensajes (canal, creado);
create index if not exists mensajes_destacados on public.mensajes (creado) where destacado;

-- ---------- Row Level Security ----------
alter table public.provincias  enable row level security;
alter table public.perfiles    enable row level security;
alter table public.actividades enable row level security;
alter table public.mensajes    enable row level security;

drop policy if exists prov_leer on public.provincias;
create policy prov_leer on public.provincias for select to authenticated using (true);

drop policy if exists perf_leer on public.perfiles;
create policy perf_leer on public.perfiles for select to authenticated
  using (id = auth.uid() or public.es_admin()
         or (public.mi_rol() <> 'pendiente' and rol <> 'pendiente'));

drop policy if exists perf_editar on public.perfiles;
create policy perf_editar on public.perfiles for update to authenticated
  using (id = auth.uid() or public.es_admin())
  with check (id = auth.uid() or public.es_admin());

drop policy if exists act_leer on public.actividades;
create policy act_leer on public.actividades for select to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists act_crear on public.actividades;
create policy act_crear on public.actividades for insert to authenticated
  with check (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists act_editar on public.actividades;
create policy act_editar on public.actividades for update to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()))
  with check (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists act_borrar on public.actividades;
create policy act_borrar on public.actividades for delete to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists msg_leer on public.mensajes;
create policy msg_leer on public.mensajes for select to authenticated
  using (public.puede_ver_canal(canal));

drop policy if exists msg_crear on public.mensajes;
create policy msg_crear on public.mensajes for insert to authenticated
  with check (public.puede_ver_canal(canal) and autor_id = auth.uid());

drop policy if exists msg_editar on public.mensajes;
create policy msg_editar on public.mensajes for update to authenticated
  using (public.puede_ver_canal(canal) and (autor_id = auth.uid() or public.es_admin()))
  with check (public.puede_ver_canal(canal));

drop policy if exists msg_borrar on public.mensajes;
create policy msg_borrar on public.mensajes for delete to authenticated
  using (autor_id = auth.uid() or public.es_admin());

-- ---------- Permisos de acceso por API (las reglas RLS de arriba filtran qué filas) ----------
grant usage on schema public to anon, authenticated;
grant select on public.provincias to authenticated;
grant select, update on public.perfiles to authenticated;
grant select, insert, update, delete on public.actividades to authenticated;
grant select, insert, update, delete on public.mensajes to authenticated;
grant execute on function public.mi_rol(), public.mi_provincia(), public.es_admin(),
  public.puede_ver_canal(text), public.puede_ver_archivo(text) to authenticated;
revoke all on public.provincias, public.perfiles, public.actividades, public.mensajes from anon;

-- ---------- Chat en tiempo real ----------
do $$ begin
  alter publication supabase_realtime add table public.mensajes;
exception when duplicate_object then null; end $$;

-- ---------- Archivos (bucket privado, 50 MB por archivo) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('archivos', 'archivos', false, 52428800)
on conflict (id) do nothing;

drop policy if exists archivos_leer on storage.objects;
create policy archivos_leer on storage.objects for select to authenticated
  using (bucket_id = 'archivos' and public.puede_ver_archivo(name));

drop policy if exists archivos_subir on storage.objects;
create policy archivos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and public.puede_ver_archivo(name));

drop policy if exists archivos_borrar on storage.objects;
create policy archivos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and public.puede_ver_archivo(name));

-- =====================================================================
--  DESPUÉS de crear tu cuenta en el portal, convertite en administrador:
--
--  update public.perfiles set rol = 'admin' where email = 'TU-MAIL@ejemplo.com';
-- =====================================================================
