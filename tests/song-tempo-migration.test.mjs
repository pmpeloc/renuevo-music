import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// tempoStore usa el cliente de src/lib/supabase.ts, que se crea al importarlo: con valores de prueba no pide nada.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { loadReadySongs, loadTempo, saveReady, saveRhythm, saveTempo } = await import('../src/lib/tempoStore.ts');

const plain = (text) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
const raw = readFileSync('supabase/migrations/20261224000000_song_tempo.sql', 'utf8');
const sql = plain(raw);
const schema = plain(readFileSync('supabase/schema.sql', 'utf8'));
const ready = plain(readFileSync('supabase/migrations/20261224120000_song_ready.sql', 'utf8')).trim();
const types = readFileSync('src/types/index.ts', 'utf8');

const tableIn = (text) => text.match(/create table (?:if not exists )?public\.song_tempo \((.*?)\);/)?.[1].trim();

test('la migración solo agrega, y solo song_tempo', () => {
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\badd column\b|\bdelete from\b|\bupdate public\b|\binsert into\b/);
  for (const [, table] of sql.matchAll(/(?:alter table|create table(?: if not exists)?| on) public\.(\w+)/g)) assert.equal(table, 'song_tempo');
  // Se tiene que poder probar adentro de una transacción que se deshace.
  assert.doesNotMatch(sql, /\bcommit\b|\brollback\b|(?:^|; ?)begin ?;/);
});

test('song_tempo tiene su clave y sus límites', () => {
  const table = tableIn(sql);
  assert.match(table, /^song_id uuid primary key references public\.songs\(id\) on delete cascade/);
  assert.match(table, /, bpm numeric\(5, ?1\) check \(bpm between 40 and 220\)/);
  assert.match(table, /, timing jsonb,/);
  assert.match(table, /, updated_by uuid references public\.profiles\(id\) on delete set null/);
  assert.match(table, /, updated_at timestamptz not null default now\(\)/);
  assert.doesNotMatch(table, /(?:bpm|timing)[^,]*not null/);
});

test('permisos iguales a los de song_charts, y sin Realtime', () => {
  assert.match(sql, /alter table public\.song_tempo enable row level security/);
  assert.match(sql, /create policy "allow_all" on public\.song_tempo for all using \(true\) with check \(true\)/);
  assert.match(sql, /grant select, insert, update, delete on public\.song_tempo to anon, authenticated, service_role/);
  assert.match(raw, /--.*Google/);
  assert.doesNotMatch(sql + schema.match(/song_tempo.*/)[0], /add table public\.song_tempo/);
});

test('en una base nueva corren schema.sql y después la migración, sin chocar', () => {
  assert.equal(tableIn(schema), tableIn(sql));
  assert.match(schema, /create policy "allow_all" on public\.song_tempo for all using \(true\) with check \(true\)/);
  assert.match(schema, /alter table public\.song_tempo enable row level security/);
  assert.match(sql, /create table if not exists public\.song_tempo/);
  assert.match(sql, /if not exists \( ?select[^;]*pg_policies[^;]*tablename = 'song_tempo'[^;]*then create policy/);
});

test('el tipo acompaña a la base', () => {
  const body = types.match(/export interface SongTempo \{([\s\S]*?)\n\}/)[1];
  const added = [...ready.matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]);
  const columns = [...[...tableIn(sql).matchAll(/(?:^|, ?)(\w+) (?:uuid|numeric|jsonb|timestamptz)/g)].map((m) => m[1]), ...added];
  assert.deepEqual([...body.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]), columns);
  assert.match(body, /bpm: number \| null/);
  assert.match(body, /timing: Timing \| null/);
});

// ── Leer y guardar ─────────────────────────────────────────────────────────

test('sin fila, no hay tempo; si no se pudo leer, falla', async () => {
  const asked = [];
  const answer = (result) => ({
    from: (table) => ({ select: () => ({ eq: (column, value) => ({ maybeSingle: async () => (asked.push([table, column, value]), result) }) }) }),
  });
  assert.equal(await loadTempo('luz', answer({ data: null, error: null })), null);
  const row = { song_id: 'luz', bpm: 72.5, timing: null, updated_by: null, updated_at: '2026-12-24' };
  assert.deepEqual(await loadTempo('luz', answer({ data: row, error: null })), row);
  assert.deepEqual(asked[0], ['song_tempo', 'song_id', 'luz']);
  await assert.rejects(loadTempo('luz', answer({ data: null, error: { message: 'sin red' } })));
});

/** Una base de mentira: como la de verdad, al guardar encima solo cambia las columnas que le mandan. */
function base(rows = {}, error = null) {
  const sent = [];
  return {
    rows,
    sent,
    from(table) {
      assert.equal(table, 'song_tempo');
      return {
        select: () => ({ eq: (_, id) => ({ maybeSingle: async () => ({ data: rows[id] ?? null, error }) }) }),
        async upsert(row, options) {
          sent.push(row);
          assert.equal(options.onConflict, 'song_id');
          if (!error) rows[row.song_id] = { bpm: null, timing: null, ...rows[row.song_id], ...row };
          return { error };
        },
      };
    },
  };
}

test('guardar el tempo no pisa los tiempos, ni al revés', async () => {
  const db = base();
  const timing = { signature: 'C\nG', beats: { 1: 8 } };
  assert.equal(await saveTempo('luz', { bpm: 68 }, 'caro', db), true);
  assert.equal(await saveTempo('luz', { timing }, 'beto', db), true);
  assert.deepEqual(db.rows.luz, { ...db.rows.luz, bpm: 68, timing, updated_by: 'beto' });
  assert.ok(!('timing' in db.sent[0]) && !('bpm' in db.sent[1]));

  // Un campo que vino sin valor tampoco se manda; vaciarlo a propósito, sí.
  assert.equal(await saveTempo('luz', { bpm: undefined, timing: null }, 'caro', db), true);
  assert.deepEqual([db.rows.luz.bpm, db.rows.luz.timing], [68, null]);
  assert.ok(Date.parse(db.rows.luz.updated_at) > 0);
});

test('guardar manda solo sus columnas, y avisa si falló', async () => {
  const db = base({}, { message: 'sin permiso' });
  assert.equal(await saveTempo('luz', { bpm: 68, song_id: 'otra', updated_at: 'nunca' }, null, db), false);
  assert.deepEqual(Object.keys(db.sent[0]).sort(), ['bpm', 'song_id', 'updated_at', 'updated_by']);
  assert.equal(db.sent[0].song_id, 'luz');
  assert.equal(db.sent[0].updated_by, null);
  assert.notEqual(db.sent[0].updated_at, 'nunca');
});

test('elegir el ritmo no pisa lo que otra persona corrigió recién', async () => {
  const db = base();
  const signature = 'C\nG';
  assert.equal(await saveRhythm('luz', signature, 'slow', 'caro', db), true);
  assert.deepEqual(db.rows.luz.timing, { signature, beats: {}, rhythm: 'slow' });

  const timing = { signature, beats: { 1: 8 }, feel: 'drive', force: { route: 'V', from: [[0, 3]] } };
  await saveTempo('luz', { bpm: 68, timing }, 'beto', db);
  assert.equal(await saveRhythm('luz', signature, 'fast', 'caro', db), true);
  assert.deepEqual(db.rows.luz.timing, { ...timing, rhythm: 'fast' });
  assert.equal(db.rows.luz.bpm, 68);
  assert.ok(!('bpm' in db.sent.at(-1)));
});

test('si no se puede leer lo guardado, el ritmo no se guarda', async () => {
  const db = base({ luz: { bpm: 68, timing: null } }, { message: 'sin red' });
  assert.equal(await saveRhythm('luz', 'C', 'fast', 'caro', db), false);
  assert.equal(db.sent.length, 0);
});

test('«Pista lista» solo agrega dos columnas vacías, también en una base nueva', () => {
  assert.match(ready, /^alter table public\.song_tempo add column if not exists ready_at timestamptz, add column if not exists ready_by uuid references public\.profiles\(id\) on delete set null;$/);
  assert.ok(schema.includes(ready));
});

test('marcar la pista no toca el tempo ni los tiempos, y se puede sacar', async () => {
  const db = base({ luz: { bpm: 68, timing: null } });
  assert.equal(await saveReady('luz', true, 'caro', db), true);
  assert.deepEqual(Object.keys(db.sent[0]).sort(), ['ready_at', 'ready_by', 'song_id']);
  assert.ok(Date.parse(db.rows.luz.ready_at) > 0);
  assert.equal(db.rows.luz.ready_by, 'caro');
  assert.equal(db.rows.luz.bpm, 68);
  assert.equal(await saveReady('luz', false, 'caro', db), true);
  assert.deepEqual([db.rows.luz.ready_at, db.rows.luz.ready_by], [null, null]);
  assert.equal(await saveReady('luz', true, 'caro', base({}, { message: 'sin red' })), false);
});

test('las listas se piden juntas; si falla, no hay ninguna marcada', async () => {
  const answer = (result) => ({ from: () => ({ select: () => ({ not: async (...args) => (assert.deepEqual(args, ['ready_at', 'is', null]), result) }) }) });
  assert.deepEqual([...(await loadReadySongs(answer({ data: [{ song_id: 'luz' }], error: null })))], ['luz']);
  assert.equal((await loadReadySongs(answer({ data: null, error: {} }))).size, 0);
});
