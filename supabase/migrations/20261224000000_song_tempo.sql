-- Tempo original de cada canción y cuántos pulsos dura cada acorde, para «Cantar con el piano».
-- Solo agrega: no borra ni cambia nada de lo que ya existe.
-- No abre ni cierra una transacción, para poder probarla adentro de una que se deshaga.
-- `supabase/schema.sql` también crea la tabla: en una base nueva corren los dos, y esta no choca.

create table if not exists public.song_tempo (
  song_id     uuid primary key references public.songs(id) on delete cascade,
  bpm         numeric(5,1) check (bpm between 40 and 220), -- vacío: no se sabe
  timing      jsonb, -- el tipo `Timing` de src/lib/sing/arrange.ts; vacío: un compás por acorde
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- Permisos: iguales a los de `song_charts`, abiertos.
-- Se cierran todos juntos cuando se sume el ingreso con Google.
alter table public.song_tempo enable row level security;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'song_tempo' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.song_tempo for all using (true) with check (true);
  end if;
end;
$$;

grant select, insert, update, delete on public.song_tempo to anon, authenticated, service_role;
