-- Para recomendar un tono en que cante toda la iglesia: la melodía de cada canción, y cómo la cantó la gente en cada servicio.
-- Solo agrega: no borra ni cambia nada de lo que ya existe. No toca `service_songs`, así que no mueve `rev` ni el historial de tonos.
-- No abre ni cierra una transacción, para poder probarla adentro de una que se deshaga.
-- Usa `musical_keys()`, de 20261223000000_song_charts.sql.

-- Una por canción y para todos: la última que se guardó. Las notas en midi, como se cantaron en `key`. Nunca el audio.
create table if not exists public.song_melodies (
  song_id     uuid primary key references public.songs(id) on delete cascade,
  key         text not null check (key = any (public.musical_keys())),
  low         smallint not null check (low between 24 and 96), -- la más grave
  high        smallint not null check (high between 24 and 96), -- la más aguda
  notes       jsonb, -- cuántos segundos dura en total cada nota: [[60, 4.5], …]; vacío: se cargó a mano
  source      text not null check (source in ('voice', 'hand', 'recording')), -- cantada, a mano, o de Modo Escucha
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now(),
  check (low < high)
);

-- «¿Cómo cantó la gente?»: una respuesta por canción en cada servicio; la última corrige a la anterior.
create table if not exists public.song_answers (
  service_song_id  uuid primary key references public.service_songs(id) on delete cascade,
  song_id          uuid not null references public.songs(id) on delete cascade,
  key              text not null check (key = any (public.musical_keys())), -- el tono en que se cantó
  answer           text not null check (answer in ('strong', 'normal', 'hard')), -- Fuerte, Normal, Le costó
  side             text check (side in ('high', 'low')), -- si costó: por alta o por baja; vacío: no se sabe
  answered_by      uuid references public.profiles(id) on delete set null,
  answered_at      timestamptz not null default now(),
  check (side is null or answer = 'hard')
);

-- Permisos: iguales a los de `song_charts`, abiertos.
-- Se cierran todos juntos cuando se sume el ingreso con Google.
alter table public.song_melodies enable row level security;
alter table public.song_answers enable row level security;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'song_melodies' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.song_melodies for all using (true) with check (true);
  end if;
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'song_answers' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.song_answers for all using (true) with check (true);
  end if;
end;
$$;

grant select, insert, update, delete on public.song_melodies to anon, authenticated, service_role;
grant select, insert, update, delete on public.song_answers to anon, authenticated, service_role;
