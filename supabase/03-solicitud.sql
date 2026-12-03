-- =====================================================================
--  Portal DEVA · 03 · Pedido de acceso con provincia
--  Al registrarse, el referente elige su provincia. Queda guardada en
--  perfiles.provincia_pedida y el admin solo tiene que dar el OK.
--  (Se puede correr más de una vez sin problema.)
-- =====================================================================

alter table public.perfiles
  add column if not exists provincia_pedida int references public.provincias(id);

-- El perfil se crea al registrarse, ahora con la provincia que pidió
create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p text := new.raw_user_meta_data->>'provincia_id';
begin
  insert into public.perfiles (id, email, nombre, provincia_pedida)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nombre', ''),
          case when p ~ '^\d{1,2}$' and p::int between 1 and 24 then p::int end);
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
    new.email := old.email;
  end if;
  return new;
end $$;
