-- «Registro vocal»: hasta dónde canta cómoda cada persona, y qué salió cada vez que se buscó un tono con la voz.
-- Solo agrega: no borra ni cambia nada de lo que ya existe.
-- No abre ni cierra una transacción, para poder probarla adentro de una que se deshaga.
-- Usa `musical_keys()`, de 20261223000000_song_charts.sql.

-- Las notas más grave y más aguda, como «A2» o «Eb4». Vacías: no la midió. También en `supabase/schema.sql`.
alter table public.profiles
  add column if not exists voice_low text check (voice_low ~ '^[A-G][#b]?[2-6]$'),
  add column if not exists voice_high text check (voice_high ~ '^[A-G][#b]?[2-6]$'),
  add column if not exists voice_measured_at timestamptz;

-- Para mejorar la prueba. Guarda las notas que se cantaron, nunca el audio: no sale del celular.
create table if not exists public.key_attempts (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  song_id     uuid not null references public.songs(id) on delete cascade,
  status      text not null check (status in ('listened', 'sung', 'quiet', 'short', 'drift')),
  take        jsonb, -- el tipo `Take` de src/lib/voice/notes.ts
  hints       jsonb, -- el tipo `Hints` de src/lib/voice/key.ts: los acordes cargados en ese momento
  options     jsonb, -- los tonos que se le mostraron, del más probable al menos
  used        text check (used = any (public.musical_keys())), -- con cuál terminó cantando
  real_key    text check (real_key = any (public.musical_keys())), -- el que dio un teclado de verdad
  version     text not null, -- `ANALYSIS_VERSION`: con qué cálculo se hizo
  created_at  timestamptz not null default now()
);

-- Permisos: iguales a los de `song_charts`, abiertos.
-- Se cierran todos juntos cuando se sume el ingreso con Google.
alter table public.key_attempts enable row level security;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'key_attempts' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.key_attempts for all using (true) with check (true);
  end if;
end;
$$;

grant select, insert, update, delete on public.key_attempts to anon, authenticated, service_role;
