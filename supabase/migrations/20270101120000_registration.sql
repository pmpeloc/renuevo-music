-- «Lo que te falta» y la organización semanal. Diseño: docs/superpowers/specs/2026-12-31-registro-y-organizacion-semanal-design.md
-- Solo agrega. Lo que falta completar se calcula con los datos: acá no se guarda ningún «completo».

alter table public.profiles
  add column if not exists duties text[] check (duties <@ array['dirijo', 'coro', 'instrumento', 'otra']), -- qué hace en el equipo
  add column if not exists push_confirmed_at timestamptz, -- tocó «Sí, me llegó»
  add column if not exists lead text check (lead in ('general', 'cantantes')), -- a quién tiene a cargo
  add column if not exists unlocked_until date, -- hasta qué día puede armar su lista aunque le falte algo
  add column if not exists unlocked_by uuid references public.profiles(id) on delete set null,
  add column if not exists paused_at timestamptz, -- no participa por ahora
  add column if not exists no_push_at timestamptz; -- su celular no puede recibir avisos

-- Si la app quedó segura del tono. `null`: un intento de antes.
alter table public.key_attempts
  add column if not exists clear boolean;

-- Para que un aviso no salga dos veces si el programador se repite.
create table if not exists public.reminders_sent (
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  kind        text not null,
  day         date not null,
  sent_at     timestamptz not null default now(),
  primary key (profile_id, kind, day)
);

-- La lee y la escribe solo el servidor: sin políticas, desde la app no se llega.
alter table public.reminders_sent enable row level security;
revoke all on public.reminders_sent from anon, authenticated;
grant select, insert, update, delete on public.reminders_sent to service_role;
