import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { listenLink, listenStatus, sendListen, wavOf } = await import('../src/lib/listen.ts');
const { draftOf } = await import('../scripts/escucha/cancion.mjs');

test('reconoce los links de YouTube que se comparten, y ninguno más', () => {
  for (const link of [
    'https://www.youtube.com/watch?v=abcdefghijk',
    'https://youtu.be/abcdefghijk?si=xyz',
    'https://m.youtube.com/watch?app=desktop&v=abcdefghijk',
    'https://youtube.com/shorts/abcdefghijk',
    'https://www.youtube.com/live/abcdefghijk?feature=share',
  ])
    assert.equal(listenLink(link), 'abcdefghijk', link);
  for (const link of ['', 'https://ejemplo.com/a.mp3', 'file:///c:/secreto']) assert.equal(listenLink(link), null, link);
});

test('el WAV lleva su encabezado y no se pasa de volumen', async () => {
  const bytes = new DataView(await wavOf(new Float32Array([0, 2, -2]), 32000).arrayBuffer());
  assert.equal(bytes.byteLength, 50);
  assert.equal(bytes.getUint32(24, true), 32000);
  assert.deepEqual([44, 46, 48].map((at) => bytes.getInt16(at, true)), [0, 32767, -32767]);
});

function fake({ upload = null, insert = null } = {}) {
  const calls = [];
  return {
    calls,
    storage: {
      from: () => ({
        upload: async (path) => (calls.push(['upload', path]), { error: upload }),
        remove: async ([path]) => (calls.push(['remove', path]), { error: null }),
      }),
    },
    from: () => ({ insert: async (row) => (calls.push(['insert', row]), { error: insert }) }),
  };
}
const job = { title: ' Nueva ', category: 'adoracion', from: new Blob(['x']), profileId: null };

test('manda el audio, y si no puede anotarlo no lo deja suelto', async () => {
  const good = fake();
  assert.equal(await sendListen(job, good), true);
  assert.equal(good.calls[1][1].audio_path, good.calls[0][1]);
  assert.equal(good.calls[1][1].title, 'Nueva');
  assert.equal(good.calls[1][1].youtube_id, null);

  const bad = fake({ insert: { message: 'no' } });
  assert.equal(await sendListen(job, bad), false);
  assert.deepEqual(bad.calls[2], ['remove', bad.calls[0][1]]);

  const cut = fake({ upload: { message: 'no' } });
  assert.equal(await sendListen(job, cut), false);
  assert.equal(cut.calls.length, 1);
});

test('con un link no sube nada', async () => {
  const client = fake();
  assert.equal(await sendListen({ ...job, from: 'abcdefghijk' }, client), true);
  assert.equal(client.calls.length, 1);
  assert.deepEqual([client.calls[0][1].audio_path, client.calls[0][1].youtube_id], [null, 'abcdefghijk']);
});

test('avisa que la computadora puede estar apagada recién después de dos minutos', () => {
  const created_at = '2026-12-25T12:00:00Z';
  const now = Date.parse(created_at);
  assert.equal(listenStatus({ status: 'waiting', step: null, created_at }, now + 60_000), 'En espera…');
  assert.match(listenStatus({ status: 'waiting', step: null, created_at }, now + 180_000), /apagada/);
  assert.equal(listenStatus({ status: 'working', step: 'Escribiendo', created_at }, now), 'Escribiendo');
});

const made = { key: 'G', bpm: 70, meter: 4, feel: 'steady', body: '{Intro}\n[G] [C]\n\n{Coro}\n[G]Santo [D]es\n', beats: [4, 8, 4, 2], voice: { 2: 0.5 } };

test('lo que armó la computadora queda con sus tiempos', () => {
  const { timing, issues } = draftOf(made);
  assert.deepEqual(issues, []);
  assert.deepEqual(timing.beats, { 1: 8, 3: 2 });
  assert.deepEqual(timing.voice, { 2: 0.5 });
  assert.equal(timing.meter, undefined);
  assert.equal(draftOf({ ...made, meter: 6 }).timing.meter, 6);
});

test('si los tiempos no coinciden con los acordes, se guarda sin ellos', () => {
  assert.equal(draftOf({ ...made, beats: [4, 8] }).timing, null);
});

test('la migración solo agrega, y el espacio de los audios es privado', () => {
  const sql = readFileSync('supabase/migrations/20261225000000_listen_jobs.sql', 'utf8').replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\bdelete from\b|\bupdate public\b|\bcommit\b|\brollback\b/);
  assert.match(sql, /values \('escucha', 'escucha', false, 52428800\)/);
  assert.match(sql, /using \(bucket_id = 'escucha'\) with check \(bucket_id = 'escucha'\)/);
});
