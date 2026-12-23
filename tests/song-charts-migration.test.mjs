import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { MUSICAL_KEYS } = await import('../src/types/index.ts');

const raw = readFileSync('supabase/migrations/20261223000000_song_charts.sql', 'utf8');
const sql = raw.replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
const types = readFileSync('src/types/index.ts', 'utf8');
const NEW_TABLES = ['song_charts', 'song_chart_versions', 'profile_song_capo'];

test('la migración solo agrega', () => {
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|alter column/);
  for (const [, table] of sql.matchAll(/delete from ([\w.]+)/g)) assert.equal(table, 'public.song_chart_versions');
  for (const [, table] of sql.matchAll(/\bupdate (public\.\w+)/g)) assert.equal(table, 'public.service_songs'); // la función del tono
  // Sobre lo que ya existe, solo columnas nuevas.
  for (const [, table, action] of sql.matchAll(/alter table (?:public\.)?(\w+) (\w+ \w+)/g)) {
    if (!NEW_TABLES.includes(table)) assert.deepEqual([table, action], ['service_songs', 'add column']);
  }
  // Se tiene que poder probar adentro de una transacción que se deshace.
  assert.doesNotMatch(sql, /\bcommit\b|\brollback\b/);
});

test('song_charts, versiones y capo tienen sus claves y límites', () => {
  assert.match(sql, /create table public\.song_charts \( song_id uuid primary key references public\.songs\(id\) on delete cascade/);
  assert.match(sql, /source text not null default 'manual' check \(source in \('cifraclub', 'lacuerda', 'manual'\)\)/);
  assert.match(sql, /reviewed boolean not null default false/);
  assert.match(sql, /version integer not null default 1/);
  assert.match(sql, /updated_by uuid references public\.profiles\(id\) on delete set null/);
  assert.match(sql, /capo smallint not null default 0 check \(capo between 0 and 11\)/);
  assert.match(sql, /primary key \(profile_id, song_id\)/);
});

test('tiene los triggers', () => {
  assert.match(sql, /create trigger \w+ before update on public\.song_charts for each row/);
  assert.match(sql, /create trigger \w+ before update on public\.service_songs for each row/);
  assert.match(sql, /new\.version := old\.version \+ 1/);
  assert.match(sql, /version <= old\.version - 10/);
  assert.match(sql, /new\.rev := old\.rev \+ 1/);
  assert.match(sql, /new\.key_changed_at := clock_timestamp\(\)/);
  assert.match(sql, /rev bigint not null default 0/);
});

test('permisos iguales a las tablas actuales y Realtime', () => {
  for (const table of NEW_TABLES) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`create policy "allow_all" on public\\.${table} for all using \\(true\\) with check \\(true\\)`));
    assert.match(sql, new RegExp(`grant select, insert, update, delete on [^;]*public\\.${table}[^;]* to anon, authenticated, service_role`));
  }
  assert.match(raw, /--.*Google/);
  assert.match(sql, /alter publication supabase_realtime add table public\.song_charts/);
});

test('la función del tono respeta la firma y la lista de tonos es la de la app', () => {
  assert.match(
    sql,
    /change_service_song_key\( p_id uuid, p_key text, p_profile uuid, p_expected_rev bigint default null \) returns setof public\.service_songs/,
  );
  const [, list] = raw.match(/array\[([\s\S]*?)\]/);
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]), [...MUSICAL_KEYS]);
});

test('service_songs sigue con una sola relación hacia profiles', () => {
  // Con dos claves foráneas, `profile:profiles(*)` pasa a ser ambiguo en Supabase y se caen las pantallas que ya lo usan.
  const columns = sql.match(/alter table public\.service_songs ([^;]*);/)[1];
  assert.match(columns, /add column key_changed_by uuid/);
  assert.doesNotMatch(columns, /references/);
});

test('los tipos acompañan a la base', () => {
  const body = (name) => types.match(new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`))[1];
  for (const field of ['key_changed_by: string | null', 'key_changed_at: string | null', 'previous_key: MusicalKey | null', 'route: string | null', 'rev: number']) {
    assert.ok(body('ServiceSong').includes(field), field);
  }
  for (const [name, table] of [['SongChart', 'song_charts'], ['SongChartVersion', 'song_chart_versions'], ['ProfileSongCapo', 'profile_song_capo']]) {
    const columns = [...sql.match(new RegExp(`create table public\\.${table} \\((.*?)\\);`))[1]
      .matchAll(/(?:^|, ) ?(\w+) (?:uuid|text|integer|smallint|boolean|timestamptz)/g)].map((m) => m[1]);
    const fields = [...body(name).matchAll(/^\s+(\w+):/gm)].map((m) => m[1]);
    assert.deepEqual(fields, columns, name);
  }
});
