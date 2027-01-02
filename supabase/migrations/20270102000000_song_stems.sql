-- «Banda del video» del Modo Ensayo. Diseño: docs/superpowers/specs/2027-01-02-banda-del-video-design.md
-- Solo agrega. Una fila por canción con sus instrumentos separados; el audio va en el espacio `pistas`.

create table if not exists public.song_stems (
  song_id     uuid primary key references public.songs(id) on delete cascade,
  path        text not null, -- dónde está en el espacio `pistas`
  size        integer not null check (size > 0), -- en bytes
  seconds     numeric not null check (seconds > 0), -- lo que dura el video
  key         text not null, -- el tono en que está grabada
  signature   text not null, -- los acordes con que se midió: si cambian, no se ofrece
  grid        jsonb not null check (jsonb_typeof(grid) = 'array'), -- en qué segundo del video cae cada compás
  created_at  timestamptz not null default now()
);

-- Se lee desde la app. Se carga desde el panel de Supabase, no desde la app.
alter table public.song_stems enable row level security;
revoke all on public.song_stems from anon, authenticated;
grant select on public.song_stems to anon, authenticated;
grant select, insert, update, delete on public.song_stems to service_role;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'song_stems' and policyname = 'song_stems_read'
  ) then
    create policy "song_stems_read" on public.song_stems for select using (true);
  end if;
end;
$$;

-- Privado: sin dirección pública. La app pide una que vence.
insert into storage.buckets (id, name, public, file_size_limit)
values ('pistas', 'pistas', false, 52428800)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'pistas_read'
  ) then
    create policy "pistas_read" on storage.objects for select using (bucket_id = 'pistas');
  end if;
end;
$$;
