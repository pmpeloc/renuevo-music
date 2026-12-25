-- «Modo Escucha»: los audios que esperan que la computadora les saque tono, letra y acordes.
-- Solo agrega: no borra ni cambia nada de lo que ya existe.
-- No abre ni cierra una transacción, para poder probarla adentro de una que se deshaga.

create table if not exists public.listen_jobs (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  category    text check (category in ('alabanza', 'adoracion')),
  audio_path  text check (audio_path ~ '^[0-9a-f-]{36}$'), -- en el espacio `escucha`; vacío si vino con link
  youtube_id  text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  status      text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'failed')),
  step        text, -- lo que está haciendo, o por qué no se pudo
  song_id     uuid references public.songs(id) on delete set null, -- la canción que salió
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((audio_path is null) <> (youtube_id is null))
);

-- Permisos: iguales a los de `song_charts`, abiertos.
-- Se cierran todos juntos cuando se sume el ingreso con Google.
alter table public.listen_jobs enable row level security;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'listen_jobs' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.listen_jobs for all using (true) with check (true);
  end if;
end;
$$;

grant select, insert, update, delete on public.listen_jobs to anon, authenticated, service_role;

-- El espacio de los audios. Privado: sin dirección pública. Cada uno se borra apenas se procesa.
insert into storage.buckets (id, name, public, file_size_limit)
values ('escucha', 'escucha', false, 52428800)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'escucha_allow_all'
  ) then
    create policy "escucha_allow_all" on storage.objects for all
      using (bucket_id = 'escucha') with check (bucket_id = 'escucha');
  end if;
end;
$$;
