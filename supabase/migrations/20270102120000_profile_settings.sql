-- Los ajustes de cada persona, para tenerlos iguales en todos sus dispositivos. Diseño: docs/superpowers/specs/2027-01-02-multitrack-y-ajustes-design.md
-- Solo agrega. Una fila por ajuste. Los nombres están en src/lib/settingsSync.ts.

create table if not exists public.profile_settings (
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  value       jsonb not null check (pg_column_size(value) < 8192),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, name)
);

alter table public.profile_settings enable row level security;
grant select, insert, update, delete on public.profile_settings to anon, authenticated, service_role;

-- Como las demás tablas: el perfil se elige, no hay cuentas todavía.
do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'profile_settings' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.profile_settings for all using (true) with check (true);
  end if;
end;
$$;
