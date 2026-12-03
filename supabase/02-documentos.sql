-- =====================================================================
--  PORTAL DEVA · Actualización: sección "Documentos"
--  (informes, presentaciones, planillas y fotos que suben las provincias)
--  Pegar en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- =====================================================================

create table if not exists public.documentos (
  id            uuid primary key default gen_random_uuid(),
  provincia_id  int not null references public.provincias(id),
  autor_id      uuid default auth.uid() references public.perfiles(id) on delete set null,
  fecha         date not null,
  titulo        text not null,
  categoria     text not null,
  descripcion   text,
  archivos      jsonb not null default '[]'::jsonb,
  creado        timestamptz not null default now(),
  actualizado   timestamptz not null default now()
);
create index if not exists documentos_prov_fecha on public.documentos (provincia_id, fecha);

alter table public.documentos enable row level security;

drop policy if exists doc_leer on public.documentos;
create policy doc_leer on public.documentos for select to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists doc_crear on public.documentos;
create policy doc_crear on public.documentos for insert to authenticated
  with check (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists doc_editar on public.documentos;
create policy doc_editar on public.documentos for update to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()))
  with check (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists doc_borrar on public.documentos;
create policy doc_borrar on public.documentos for delete to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

grant select, insert, update, delete on public.documentos to authenticated;
revoke all on public.documentos from anon;

-- Archivos: documentos/<provincia_id>/... con las mismas reglas que actividades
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
