-- =====================================================================
--  Portal DEVA · 05 · Sección "Competidores"
--  Listado de jugadores de los torneos que organiza cada provincia,
--  para poder convocarlos a torneos y eventos. Una persona aparece una
--  sola vez por provincia y acumula los torneos en los que participó.
--  Mismas reglas que Documentos: el referente ve y carga solo su
--  provincia; la coordinación ve y edita todo; la comisión directiva
--  solo lee. (Se puede correr más de una vez sin problema.)
-- =====================================================================

create table if not exists public.competidores (
  id            uuid primary key default gen_random_uuid(),
  provincia_id  int not null references public.provincias(id),
  autor_id      uuid default auth.uid() references public.perfiles(id) on delete set null,
  nombre        text not null default '',
  alias         text,                                   -- nick / gamertag / usuario
  email         text,
  telefono      text,
  ciudad        text,
  equipo        text,                                   -- equipo, club o institución
  juegos        text[] not null default '{}',
  torneos       jsonb not null default '[]'::jsonb,     -- [{ nombre, fecha, juego }]
  notas         text,
  creado        timestamptz not null default now(),
  actualizado   timestamptz not null default now()
);
create index if not exists competidores_prov on public.competidores (provincia_id);

alter table public.competidores enable row level security;

drop policy if exists comp_leer on public.competidores;
create policy comp_leer on public.competidores for select to authenticated
  using (public.ve_todo() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists comp_crear on public.competidores;
create policy comp_crear on public.competidores for insert to authenticated
  with check (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists comp_editar on public.competidores;
create policy comp_editar on public.competidores for update to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()))
  with check (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

drop policy if exists comp_borrar on public.competidores;
create policy comp_borrar on public.competidores for delete to authenticated
  using (public.es_admin() or (public.mi_rol() = 'referente' and provincia_id = public.mi_provincia()));

grant select, insert, update, delete on public.competidores to authenticated;
revoke all on public.competidores from anon;
