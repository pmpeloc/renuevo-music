-- Acordes por canción, capo por persona y revisión del tono de cada servicio.
-- Solo agrega: no borra ni cambia columnas, filas ni funciones que ya existen.
-- No abre ni cierra una transacción, para poder probarla adentro de una que se deshaga.

-- ============================================================
-- Tonos válidos: la misma lista y el mismo orden que MUSICAL_KEYS en src/types/index.ts
-- (12 mayores y 12 menores, de C a B). La posición dentro de cada docena es la altura.
-- ============================================================
create function public.musical_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
    'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'Abm', 'Am', 'Bbm', 'Bm'
  ];
$$;

-- `p_note` corrida lo mismo que va de `p_from` a `p_to`, en su mismo modo.
-- Da null si falta alguno o no está en la lista.
create function public.shift_key_between(p_note text, p_from text, p_to text)
returns text language sql immutable set search_path = '' as $$
  with positions as (
    select array_position(public.musical_keys(), p_note) - 1 as note,
           array_position(public.musical_keys(), p_from) - 1 as origin,
           array_position(public.musical_keys(), p_to) - 1 as target
  )
  select (public.musical_keys())[(note / 12) * 12 + (note + target - origin + 24) % 12 + 1]
  from positions;
$$;

-- ============================================================
-- SONG_CHARTS (acordes de cada canción, en el formato de src/lib/chart.ts)
-- ============================================================
create table public.song_charts (
  song_id      uuid primary key references public.songs(id) on delete cascade,
  body         text not null,
  original_key text not null check (original_key = any (public.musical_keys())),
  source       text not null default 'manual' check (source in ('cifraclub', 'lacuerda', 'manual')),
  source_url   text,
  reviewed     boolean not null default false,
  version      integer not null default 1,
  updated_by   uuid references public.profiles(id) on delete set null,
  updated_at   timestamptz not null default now()
);

-- Las 10 versiones anteriores de cada una, con quién y cuándo.
create table public.song_chart_versions (
  song_id      uuid not null references public.song_charts(song_id) on delete cascade,
  version      integer not null,
  body         text not null,
  original_key text not null,
  source       text not null,
  source_url   text,
  reviewed     boolean not null,
  updated_by   uuid references public.profiles(id) on delete set null,
  updated_at   timestamptz not null,
  primary key (song_id, version)
);

create function public.keep_song_chart_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Al dar de baja un perfil, la base vacía `updated_by`. No es una edición, y guardar la fila vieja
  -- apuntaría a un perfil que ya no existe: la baja fallaría.
  if new.updated_by is null and old.updated_by is not null
     and (new.body, new.original_key, new.source, new.source_url, new.reviewed)
         is not distinct from (old.body, old.original_key, old.source, old.source_url, old.reviewed) then
    return new;
  end if;

  insert into public.song_chart_versions
    (song_id, version, body, original_key, source, source_url, reviewed, updated_by, updated_at)
  values
    (old.song_id, old.version, old.body, old.original_key, old.source, old.source_url, old.reviewed, old.updated_by, old.updated_at);

  delete from public.song_chart_versions
  where song_id = old.song_id and version <= old.version - 10;

  new.version := old.version + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger trg_keep_song_chart_version
before update on public.song_charts
for each row execute function public.keep_song_chart_version();

-- ============================================================
-- PROFILE_SONG_CAPO (en qué traste pone el capo cada persona en cada canción)
-- ============================================================
create table public.profile_song_capo (
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  song_id     uuid not null references public.songs(id) on delete cascade,
  capo        smallint not null default 0 check (capo between 0 and 11),
  primary key (profile_id, song_id)
);

-- ============================================================
-- SERVICE_SONGS: quién cambió el tono, cuándo, cuál era, recorrido del día y revisión
-- ============================================================
-- `key_changed_by` es un perfil, pero sin clave foránea a propósito: con dos relaciones hacia `profiles`,
-- las consultas `profile:profiles(*)` que ya usa la app pasan a ser ambiguas y Supabase las rechaza.
alter table public.service_songs
  add column key_changed_by uuid,
  add column key_changed_at timestamptz,
  add column previous_key text,
  add column route text,
  add column rev bigint not null default 0;

create function public.bump_service_song_rev()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.rev := old.rev + 1;
  if new.key is distinct from old.key then
    new.previous_key := old.key;
    new.key_changed_at := clock_timestamp();
  end if;
  return new;
end;
$$;

create trigger trg_bump_service_song_rev
before update on public.service_songs
for each row execute function public.bump_service_song_rev();

-- Cambia el tono de una canción del servicio y corre «comienza en» el mismo intervalo.
-- Es una sola sentencia: si dos cambian a la vez, el segundo espera y calcula sobre lo que dejó el primero.
-- Con `p_expected_rev` (lo usa «Deshacer») solo cambia si nadie tocó la fila después; si no, no devuelve nada.
-- Solo «Deshacer» puede dejarla sin tono, para volver a una canción que no lo tenía.
create function public.change_service_song_key(
  p_id uuid,
  p_key text,
  p_profile uuid,
  p_expected_rev bigint default null
)
returns setof public.service_songs language plpgsql set search_path = '' as $$
begin
  if (p_key is null and p_expected_rev is null)
     or (p_key is not null and p_key <> all (public.musical_keys())) then
    raise exception 'Tono inválido: %', coalesce(p_key, 'vacío') using errcode = '22023';
  end if;

  return query
  update public.service_songs as s
  set key = p_key,
      starts_in = coalesce(public.shift_key_between(s.starts_in, s.key, p_key), s.starts_in),
      key_changed_by = case when s.key is distinct from p_key then p_profile else s.key_changed_by end
  where s.id = p_id
    and (p_expected_rev is null or s.rev = p_expected_rev)
  returning s.*;
end;
$$;

-- ============================================================
-- Permisos: iguales a los de las tablas actuales, abiertos.
-- Se cierran todos juntos cuando se sume el ingreso con Google.
-- ============================================================
alter table public.song_charts enable row level security;
alter table public.song_chart_versions enable row level security;
alter table public.profile_song_capo enable row level security;

create policy "allow_all" on public.song_charts for all using (true) with check (true);
create policy "allow_all" on public.song_chart_versions for all using (true) with check (true);
create policy "allow_all" on public.profile_song_capo for all using (true) with check (true);

grant select, insert, update, delete
  on public.song_charts, public.song_chart_versions, public.profile_song_capo
  to anon, authenticated, service_role;
grant execute on function public.change_service_song_key(uuid, text, uuid, bigint)
  to anon, authenticated, service_role;

alter publication supabase_realtime add table public.song_charts;
