import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { clearAnswer, loadKeyFacts, loadLearning, loadLimits, loadServiceAnswers, saveAnswer, saveMelody } = await import('../src/lib/melodyStore.ts');
const { LIMITS } = await import('../src/lib/sing/congregation.ts');

const plain = (text) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim().toLowerCase();
const raw = readFileSync('supabase/migrations/20261226120000_song_melodies.sql', 'utf8');
const sql = plain(raw);
const schema = plain(readFileSync('supabase/schema.sql', 'utf8'));
const types = readFileSync('src/types/index.ts', 'utf8');
const table = (name) => sql.match(new RegExp(`create table if not exists public\\.${name} \\((.*?)\\);`))?.[1].trim() ?? '';
const NAMES = ['song_melodies', 'song_answers'];

test('la migración solo agrega dos tablas', () => {
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\badd column\b|\bdelete from\b|\bupdate public\b|\binsert into\b|\btrigger\b/);
  for (const [, name] of sql.matchAll(/(?:alter table|create table(?: if not exists)?| on) public\.(\w+)/g)) assert.ok(NAMES.includes(name), name);
  assert.doesNotMatch(sql, /\bcommit\b|\brollback\b|(?:^|; ?)begin ?;/);
});

test('la melodía: una por canción, notas y nunca audio', () => {
  const columns = table('song_melodies');
  assert.match(columns, /^song_id uuid primary key references public\.songs\(id\) on delete cascade/);
  assert.match(columns, /, key text not null check \(key = any \(public\.musical_keys\(\)\)\)/);
  assert.match(columns, /, source text not null check \(source in \('voice', 'hand', 'recording'\)\)/);
  assert.match(columns, /check \(low < high\)$/);
  assert.doesNotMatch(columns, /audio|sample|bytea|path|url/);
});

test('la respuesta: una por canción en cada servicio, y se va con él', () => {
  const columns = table('song_answers');
  assert.match(columns, /^service_song_id uuid primary key references public\.service_songs\(id\) on delete cascade/);
  assert.match(columns, /, answer text not null check \(answer in \('strong', 'normal', 'hard'\)\)/);
  assert.match(columns, /check \(side is null or answer = 'hard'\)$/);
});

test('permisos iguales a los de song_charts, y sin Realtime', () => {
  for (const name of NAMES) {
    assert.match(sql, new RegExp(`alter table public\\.${name} enable row level security`));
    assert.match(sql, new RegExp(`tablename = '${name}'[^;]*then create policy "allow_all" on public\\.${name} for all using \\(true\\) with check \\(true\\)`));
    assert.match(sql, new RegExp(`grant select, insert, update, delete on public\\.${name} to anon, authenticated, service_role`));
    assert.doesNotMatch(sql + schema, new RegExp(`add table public\\.${name}`));
    // Necesita musical_keys(), que nace en una migración.
    assert.doesNotMatch(schema, new RegExp(`public\\.${name}`));
  }
  assert.match(raw, /--.*Google/);
});

test('los tipos acompañan a la base', () => {
  for (const [name, type] of [['song_melodies', 'SongMelody'], ['song_answers', 'SongAnswer']]) {
    const fields = types.match(new RegExp(`export interface ${type} \\{([\\s\\S]*?)\\r?\\n\\}`))[1];
    const columns = [...table(name).matchAll(/(?:^|, )(\w+) (?:uuid|text|jsonb|smallint|timestamptz)/g)].map((m) => m[1]);
    assert.deepEqual([...fields.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]), columns);
  }
});

// ── Leer y guardar ─────────────────────────────────────────────────────────

/** Una base de mentira: contesta por tabla y anota lo que se guarda. */
function base(tables = {}) {
  const sent = [];
  const from = (name) => {
    const result = tables[name] ?? { data: [], error: null };
    const query = {
      then: (done, failed) => Promise.resolve(result).then(done, failed),
      upsert: (row, options) => (sent.push([name, 'upsert', row, options]), query),
      delete: () => (sent.push([name, 'delete']), query),
      eq: (column, value) => (sent.at(-1)?.[1] === 'delete' && sent.at(-1).push(column, value), query),
      maybeSingle: async () => ({ ...result, data: Array.isArray(result.data) ? (result.data[0] ?? null) : result.data }),
    };
    for (const step of ['select', 'not', 'in', 'order', 'limit']) query[step] = () => query;
    return query;
  };
  return { sent, from };
}
const failed = { data: null, error: { message: 'no existe la tabla' } };
const answer = (song_id, key, value, side = null) => ({ song_id, key, answer: value, side });

test('junta todo lo que hace falta para recomendar', async () => {
  const facts = await loadKeyFacts('s1', 'p1', base({
    song_melodies: { data: [{ song_id: 's1', key: 'A', low: 60, high: 72, notes: null }], error: null },
    song_answers: { data: [answer('s1', 'A', 'strong'), answer('s1', 'A', 'strong')], error: null },
    service_songs: { data: [{ key: 'D' }, { key: 'A' }, { key: 'D' }], error: null },
    profiles: { data: { voice_low: 'A2', voice_high: 'E4' }, error: null },
  }));
  assert.equal(facts.melody.key, 'A');
  assert.deepEqual([facts.limits, facts.team, facts.voice, facts.strong], [LIMITS, ['D', 'A'], { low: 45, high: 64 }, { key: 'A', times: 2 }]);
});

test('sin la migración falla: no se recomienda nada a medias', async () => {
  for (const name of NAMES) {
    const db = base({ [name]: failed });
    await assert.rejects(loadKeyFacts('s1', null, db));
    await assert.rejects(loadLimits(db));
  }
  await assert.rejects(loadServiceAnswers(['i1'], base({ song_answers: failed })));
  await assert.rejects(loadLearning(base({ song_melodies: failed })));
});

test('sin la voz ni los tonos de la banda se recomienda igual', async () => {
  const facts = await loadKeyFacts('s1', 'p1', base({ service_songs: failed, profiles: failed }));
  assert.deepEqual([facts.team, facts.voice, facts.melody], [[], null, null]);
});

test('guardar la melodía: solo notas, y reemplaza a la anterior', async () => {
  const db = base();
  const melody = { song_id: 's1', key: 'D', low: 57, high: 74, notes: [[57, 2]], source: 'voice' };
  assert.equal(await saveMelody({ ...melody, audio: 'no' }, 'p1', db), true);
  const [[name, , row, options]] = db.sent;
  assert.deepEqual([name, options], ['song_melodies', { onConflict: 'song_id' }]);
  assert.deepEqual({ ...row, updated_at: null }, { ...melody, updated_by: 'p1', updated_at: null });
  assert.equal(await saveMelody(melody, 'p1', base({ song_melodies: failed })), false);
});

test('contestar, corregir y deshacer', async () => {
  const db = base();
  const given = { service_song_id: 'i1', song_id: 's1', key: 'D', answer: 'hard', side: 'high' };
  assert.equal(await saveAnswer(given, 'p1', db), true);
  assert.equal(await clearAnswer('i1', db), true);
  const [[, , row, options], undo] = db.sent;
  assert.deepEqual({ ...row, answered_at: null }, { ...given, answered_by: 'p1', answered_at: null });
  assert.deepEqual(options, { onConflict: 'service_song_id' });
  assert.deepEqual(undo, ['song_answers', 'delete', 'service_song_id', 'i1']);
  assert.equal(await clearAnswer('i1', base({ song_answers: failed })), false);
  const saved = await loadServiceAnswers(['i1'], base({ song_answers: { data: [given], error: null } }));
  assert.equal(saved.get('i1').answer, 'hard');
});

test('por dónde empezar: las 20 que más se usan y no tienen melodía', async () => {
  const used = Array.from({ length: 25 }, (_, i) => Array.from({ length: 26 - i }, () => ({ song_id: `s${i}`, song: { title: `Canción ${i}` } }))).flat();
  const { most, known, missing } = await loadLearning(base({
    service_songs: { data: used, error: null },
    song_melodies: { data: [{ song_id: 's0', key: 'A', low: 60, high: 72 }, { song_id: 's24', key: 'A', low: 60, high: 72 }], error: null },
  }));
  assert.deepEqual([most, known, missing.length, missing[0]], [20, 1, 19, { id: 's1', title: 'Canción 1' }]);
});
