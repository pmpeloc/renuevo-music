-- La melodía cantada de cada grabación, para sacar el tono comparando en orden lo que alguien canta.
-- Solo agrega. Una fila por canción; no guarda audio. Va antes de desplegar: sin ella el detector sigue como estaba.

create table if not exists public.song_voice_lines (
  song_id     uuid primary key references public.songs(id) on delete cascade,
  -- De a dos números por nota: décimas de semitono desde la tónica (0 a 119) y cuánto dura, en décimas de segundo.
  line        jsonb not null check (jsonb_typeof(line) = 'array'),
  updated_at  timestamptz not null default now()
);

-- Permisos como los de song_tempo, que también se carga con la clave pública: se cierran juntos cuando haya ingreso con Google.
alter table public.song_voice_lines enable row level security;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'song_voice_lines' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.song_voice_lines for all using (true) with check (true);
  end if;
end;
$$;

grant select, insert, update, delete on public.song_voice_lines to anon, authenticated, service_role;
