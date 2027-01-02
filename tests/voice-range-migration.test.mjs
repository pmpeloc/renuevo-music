import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// voiceStore usa el cliente de src/lib/supabase.ts, que se crea al importarlo: con valores de prueba no pide nada.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { clearRange, keepAttempt, rangeOf, saveAttempt, saveRange, updateAttempt } = await import('../src/lib/voiceStore.ts');
const { noteName } = await import('../src/lib/voice/notes.ts');

const plain = (text) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim().toLowerCase();
const raw = readFileSync('supabase/migrations/20261226000000_voice_range.sql', 'utf8');
const sql = plain(raw);
const schema = plain(readFileSync('supabase/schema.sql', 'utf8'));
const types = readFileSync('src/types/index.ts', 'utf8');
const table = sql.match(/create table if not exists public\.key_attempts \((.*?)\);/)?.[1].trim() ?? '';

test('la migración solo agrega: tres columnas en profiles y la tabla key_attempts', () => {
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\bdelete from\b|\bupdate public\b|\binsert into\b/);
  for (const [, name] of sql.matchAll(/(?:alter table|create table(?: if not exists)?| on) public\.(\w+)/g)) {
    assert.ok(['profiles', 'key_attempts'].includes(name), name);
  }
  // Se tiene que poder probar adentro de una transacción que se deshace.
  assert.doesNotMatch(sql, /\bcommit\b|\brollback\b|(?:^|; ?)begin ?;/);
});

test('el registro de la voz: dos notas y cuándo se midió, todo puede faltar', () => {
  const columns = sql.match(/alter table public\.profiles (.*?);/)[1];
  assert.deepEqual([...columns.matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]), ['voice_low', 'voice_high', 'voice_measured_at']);
  assert.doesNotMatch(columns, /not null|default/);
  const formats = [...raw.matchAll(/~ '(\^[^']+\$)'/g)].map((m) => new RegExp(m[1]));
  assert.equal(formats.length, 2);
  for (const format of formats) {
    // Todas las notas que escribe la app, de C2 a B6.
    for (let midi = 36; midi <= 95; midi++) assert.match(noteName(midi), format);
    for (const bad of ['H3', 'A', 'A9', 'C#', 'a2', 'A2 ', 'Cb#4']) assert.doesNotMatch(bad, format);
  }
});

test('un intento guarda notas y tonos, y no hay dónde poner audio', () => {
  assert.match(table, /^id uuid primary key default gen_random_uuid\(\)/);
  assert.match(table, /, profile_id uuid not null references public\.profiles\(id\) on delete cascade/);
  assert.match(table, /, song_id uuid not null references public\.songs\(id\) on delete cascade/);
  assert.match(table, /, status text not null check \(status in \('listened', 'sung', 'quiet', 'short', 'drift'\)\)/);
  for (const column of ['take', 'hints', 'options']) assert.match(table, new RegExp(`, ${column} jsonb,`));
  for (const column of ['used', 'real_key']) assert.match(table, new RegExp(`, ${column} text check \\(${column} = any \\(public\\.musical_keys\\(\\)\\)\\)`));
  assert.match(table, /, version text not null/);
  assert.match(table, /, created_at timestamptz not null default now\(\)$/);
  assert.doesNotMatch(table, /audio|sample|record|bytea|path|url/);
});

test('permisos iguales a los de song_charts, y sin Realtime', () => {
  assert.match(sql, /alter table public\.key_attempts enable row level security/);
  assert.match(sql, /if not exists \( ?select[^;]*pg_policies[^;]*tablename = 'key_attempts'[^;]*then create policy "allow_all" on public\.key_attempts for all using \(true\) with check \(true\)/);
  assert.match(sql, /grant select, insert, update, delete on public\.key_attempts to anon, authenticated, service_role/);
  assert.match(raw, /--.*Google/);
  assert.doesNotMatch(sql + schema, /add table public\.key_attempts/);
});

test('en una base nueva corren schema.sql y después la migración, sin chocar', () => {
  // Las columnas están en los dos. La tabla no: necesita musical_keys(), que nace en una migración.
  assert.ok(schema.includes(sql.match(/alter table public\.profiles .*?;/)[0]));
  assert.doesNotMatch(schema, /public\.musical_keys|create table (?:if not exists )?public\.key_attempts/);
  assert.match(readFileSync('supabase/migrations/20261223000000_song_charts.sql', 'utf8'), /create function public\.musical_keys\(\)/);
});

test('los tipos acompañan a la base', () => {
  const profile = types.match(/export interface Profile \{([\s\S]*?)\n\}/)[1];
  for (const column of ['voice_low', 'voice_high', 'voice_measured_at']) assert.match(profile, new RegExp(`${column}: string \\| null`));
  const attempt = types.match(/export interface KeyAttempt \{([\s\S]*?)\n\}/)[1];
  const columns = [...table.matchAll(/(?:^|, )(\w+) (?:uuid|text|jsonb|timestamptz)/g)].map((m) => m[1]);
  assert.deepEqual([...attempt.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]), [...columns, 'clear']); // `clear` llega en 20270101120000_registration.sql
});

// ── Leer y guardar ─────────────────────────────────────────────────────────

/** Una base de mentira que anota lo que le mandan. */
function base({ error = null, id = 'intento' } = {}) {
  const sent = [];
  return {
    sent,
    from(name) {
      return {
        update: (row) => ({ eq: async (column, value) => (sent.push([name, row, column, value]), { error }) }),
        insert: (row) => ({ select: () => ({ single: async () => (sent.push([name, row]), { data: error ? null : { id }, error }) }) }),
      };
    },
  };
}

const profile = (low, high) => ({ id: 'caro', voice_low: low, voice_high: high });

test('el registro se lee del perfil, y si falta algo no hay registro', () => {
  assert.deepEqual(rangeOf(profile('A2', 'E4')), { low: 45, high: 64 });
  assert.deepEqual(rangeOf(profile('Bb2', 'Eb4')), { low: 46, high: 63 });
  for (const none of [null, undefined, profile(null, null), profile('A2', null), profile('A2', 'x'), profile('E4', 'A2')]) assert.equal(rangeOf(none), null);
  // Antes de aplicar la migración, el perfil no trae las columnas.
  assert.equal(rangeOf({ id: 'caro' }), null);
});

test('medir guarda las dos notas en la persona, y borrar las vacía', async () => {
  const db = base();
  assert.equal(await saveRange('caro', { low: 45, high: 64 }, db), true);
  const [name, row, column, value] = db.sent[0];
  assert.deepEqual([name, column, value], ['profiles', 'id', 'caro']);
  assert.deepEqual([row.voice_low, row.voice_high], ['A2', 'E4']);
  assert.ok(Date.parse(row.voice_measured_at) > 0);
  assert.deepEqual(Object.keys(row).sort(), ['voice_high', 'voice_low', 'voice_measured_at']);

  assert.equal(await clearRange('caro', db), true);
  assert.deepEqual(db.sent[1], ['profiles', { voice_low: null, voice_high: null, voice_measured_at: null }, 'id', 'caro']);
  assert.equal(await saveRange('caro', { low: 45, high: 64 }, base({ error: {} })), false);
  assert.equal(await clearRange('caro', base({ error: {} })), false);
});

const TAKE = { notes: [{ midi: 57.1234567, start: 0.123456, duration: 0.5 }], voiced: 12.34567, tuning: 0.1, drift: 0 };

test('un intento devuelve su número, o null si no se pudo: nunca corta la prueba', async () => {
  const attempt = { profile_id: 'caro', song_id: 'luz', status: 'listened', take: TAKE, hints: null, options: [{ key: 'F', score: 0.98 }], clear: true };
  const db = base();
  assert.equal(await saveAttempt(attempt, db), 'intento');
  const [name, row] = db.sent[0];
  assert.equal(name, 'key_attempts');
  assert.equal(row.version, '2');
  assert.equal(row.clear, true);
  assert.deepEqual(row.take.notes, [{ midi: 57.12, start: 0.12, duration: 0.5 }]);
  assert.equal(await saveAttempt(attempt, base({ error: {} })), null);
  // Sin red, o con la base sin la migración, tampoco falla.
  assert.equal(await saveAttempt(attempt, { from: () => { throw new Error('sin red'); } }), null);
});

test('si un corte no dejó anotar el intento, prueba una vez más', async () => {
  const attempt = { profile_id: 'caro', song_id: 'luz', status: 'listened', take: TAKE, hints: null, options: null };
  const [bad, good] = [base({ error: {} }), base()];
  let times = 0;
  const flaky = { from: (name) => (times++ ? good : bad).from(name) };
  assert.equal(await keepAttempt(attempt, flaky, 0), 'intento');
  assert.equal(times, 2);
  assert.equal(await keepAttempt(attempt, bad, 0), null);
});

test('de lo grabado solo salen las notas, aunque alguien le pase de más', async () => {
  const db = base();
  const samples = new Float32Array(48000);
  await saveAttempt({ profile_id: 'caro', song_id: 'luz', status: 'quiet', take: { ...TAKE, samples }, hints: null, options: null, samples }, db);
  assert.deepEqual(Object.keys(db.sent[0][1]).sort(), ['clear', 'hints', 'options', 'profile_id', 'song_id', 'status', 'take', 'version']);
  assert.deepEqual(Object.keys(db.sent[0][1].take).sort(), ['drift', 'notes', 'tuning', 'voiced']);
  assert.ok(JSON.stringify(db.sent).length < 1000);
});

test('después se anota con qué tono cantó y cuál era el de verdad, cada uno por su lado', async () => {
  const db = base();
  assert.equal(await updateAttempt('intento', { used: 'E', status: 'sung' }, db), true);
  assert.equal(await updateAttempt('intento', { real_key: 'F' }, db), true);
  assert.deepEqual(db.sent, [['key_attempts', { used: 'E', status: 'sung' }, 'id', 'intento'], ['key_attempts', { real_key: 'F' }, 'id', 'intento']]);
  assert.equal(await updateAttempt('intento', { used: 'E' }, base({ error: {} })), false);
  assert.equal(await updateAttempt('intento', { used: 'E' }, { from: () => { throw new Error('sin red'); } }), false);
});
