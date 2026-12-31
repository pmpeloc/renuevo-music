-- «Sonido por celular»: cómo le fue al sonido de Modo ensayo en cada celular, para saber dónde va justo. Sin audio ni ubicación.
-- Solo agrega: no borra ni cambia nada de lo que ya existe.
-- No abre ni cierra una transacción, para poder probarla adentro de una que se deshaga.

create table if not exists public.audio_health (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  profile_id     uuid references public.profiles(id) on delete set null,
  song_id        uuid references public.songs(id) on delete set null,
  model          text check (char_length(model) <= 80), -- vacío en iPhone: no lo dice
  system         text check (char_length(system) <= 80),
  browser        text check (char_length(browser) <= 80),
  cores          smallint,
  memory_gb      real,
  sample_rate    integer,
  base_latency   real,
  seconds        real not null check (seconds >= 0), -- cuánto sonó
  gaps           integer not null check (gaps >= 0), -- cortes
  gap_seconds    real not null,
  load           real not null, -- parte del tiempo que tarda en calcular: 1 es que no llega
  peak_load      real not null,
  lowest_cushion real not null, -- la menor reserva, en segundos
  percussion     boolean not null,
  app_version    text check (char_length(app_version) <= 40)
);

create index if not exists audio_health_created_at on public.audio_health (created_at desc);

-- Permisos: iguales a los de `listen_jobs`, abiertos.
-- Se cierran todos juntos cuando se sume el ingreso con Google.
alter table public.audio_health enable row level security;

do $$
begin
  if not exists (
    select from pg_policies where schemaname = 'public' and tablename = 'audio_health' and policyname = 'allow_all'
  ) then
    create policy "allow_all" on public.audio_health for all using (true) with check (true);
  end if;
end;
$$;

grant select, insert, update, delete on public.audio_health to anon, authenticated, service_role;
