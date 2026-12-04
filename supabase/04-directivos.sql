-- =====================================================================
--  Portal DEVA · 04 · Rol "Comisión directiva"
--  Para el presidente e integrantes que no representan una provincia:
--  participan del chat (general, grupos provinciales y privados) y ven
--  todo lo cargado por las provincias en modo lectura (diario, actividades,
--  documentos y reporte). No cargan, editan ni borran actividades/documentos.
--  (Se puede correr más de una vez sin problema.)
-- =====================================================================

-- Nuevo rol y cargo (ej.: "Presidente", "Secretaria")
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check
  check (rol in ('pendiente', 'referente', 'directivo', 'admin'));
alter table public.perfiles add column if not exists cargo text;

-- ¿Ve todas las provincias? (coordinación y comisión directiva)
create or replace function public.ve_todo() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mi_rol() in ('admin', 'directivo');
$$;

-- Chat: la comisión directiva también entra a los grupos provinciales
create or replace function public.puede_ver_canal(c text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  r text := public.mi_rol();
  p int  := public.mi_provincia();
begin
  if auth.uid() is null or r = 'pendiente' then return false; end if;
  if c = 'general' then return true; end if;
  if c like 'prov\_%' then
    return coalesce(r in ('admin', 'directivo') or c = 'prov_' || p::text, false);
  end if;
  if c like 'dm\_%' then
    return position(auth.uid()::text in c) > 0;
  end if;
  return false;
end $$;

-- Archivos: ver (directivos ven todo) …
create or replace function public.puede_ver_archivo(ruta text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  partes text[] := string_to_array(ruta, '/');
begin
  if public.mi_rol() = 'pendiente' then return false; end if;
  if partes[1] in ('actividades', 'documentos') then
    return coalesce(public.ve_todo() or partes[2] = public.mi_provincia()::text, false);
  end if;
  if partes[1] = 'chat' then
    return public.puede_ver_canal(partes[2]);
  end if;
  return false;
end $$;

-- … y subir/borrar (solo admin o el referente de esa provincia; en el chat, quien participa)
create or replace function public.puede_subir_archivo(ruta text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  partes text[] := string_to_array(ruta, '/');
begin
  if public.mi_rol() = 'pendiente' then return false; end if;
  if partes[1] in ('actividades', 'documentos') then
    return coalesce(public.es_admin()
      or (public.mi_rol() = 'referente' and partes[2] = public.mi_provincia()::text), false);
  end if;
  if partes[1] = 'chat' then
    return public.puede_ver_canal(partes[2]);
  end if;
  return false;
end $$;

drop policy if exists archivos_subir on storage.objects;
create policy archivos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and public.puede_subir_archivo(name));

drop policy if exists archivos_borrar on storage.objects;
create policy archivos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and public.puede_subir_archivo(name));

-- Lectura de actividades y documentos (crear/editar/borrar no cambia)
drop policy if exists act_leer on public.actividades;
create policy act_leer on public.actividades for select to authenticated
  using (public.ve_todo() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists doc_leer on public.documentos;
create policy doc_leer on public.documentos for select to authenticated
  using (public.ve_todo() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

-- Registro: guarda el cargo que pone quien no representa a una provincia
create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p text := new.raw_user_meta_data->>'provincia_id';
  k text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'cargo', '')), 80), '');
begin
  insert into public.perfiles (id, email, nombre, provincia_pedida, cargo)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', ''),
          case when p ~ '^\d{1,2}$' and p::int between 1 and 24 then p::int end, k);
  return new;
end $$;

-- Un usuario común solo puede cambiar su nombre
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.es_admin() then
    new.rol := old.rol;
    new.provincia_id := old.provincia_id;
    new.provincia_pedida := old.provincia_pedida;
    new.cargo := old.cargo;
    new.email := old.email;
  end if;
  return new;
end $$;

grant execute on function public.ve_todo(), public.puede_subir_archivo(text) to authenticated;
