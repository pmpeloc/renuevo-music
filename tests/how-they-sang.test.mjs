import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { heardIn } from '../src/lib/sing/heard.ts';

// «¿Cómo cantó la gente?» en una canción sin tono: se cuenta acá en cuál la cantaron, y solo queda en la respuesta.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { clearAnswer, saveAnswer } = await import('../src/lib/melodyStore.ts');

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const asked = read('src/components/service/HowTheySang.tsx');
const service = read('src/app/service/[id]/page.tsx');
const strong = { key: 'G', answer: 'strong', side: null };

test('sin tono en el servicio: nada elegido, y después el que se eligió acá', () => {
  assert.deepEqual(heardIn(null, undefined, undefined), { key: null, given: null });
  assert.deepEqual(heardIn(null, undefined, 'G'), { key: 'G', given: null });
});

test('al volver a entrar muestra el tono y la respuesta que se contaron', () => {
  assert.deepEqual(heardIn(null, strong, undefined), { key: 'G', given: strong });
  // Lo guardado va antes que lo que se había tocado sin contestar.
  assert.deepEqual(heardIn(null, strong, 'A'), { key: 'G', given: strong });
});

test('si después confirman el tono en el servicio, manda ese', () => {
  assert.deepEqual(heardIn('A', strong, 'G'), { key: 'A', given: null });
  assert.deepEqual(heardIn('G', strong, undefined), { key: 'G', given: strong });
  assert.deepEqual(heardIn('A', undefined, 'G'), { key: 'A', given: null });
});

test('contestar, cambiar el tono y borrar tocan solo `song_answers`', async () => {
  const calls = [];
  const client = {
    from: (table) => ({
      upsert: async (row, options) => (calls.push([table, 'upsert', row, options]), { error: null }),
      delete: () => ({ eq: async (column, id) => (calls.push([table, 'delete', column, id]), { error: null }) }),
    }),
  };
  const answer = { service_song_id: 'i', song_id: 's', ...strong };
  assert.equal(await saveAnswer(answer, 'p', client), true);
  assert.equal(await saveAnswer({ ...answer, key: 'A' }, 'p', client), true);
  assert.equal(await clearAnswer('i', client), true);
  assert.deepEqual(calls.map(([table, what]) => [table, what]), [['song_answers', 'upsert'], ['song_answers', 'upsert'], ['song_answers', 'delete']]);
  // La misma fila, con el tono nuevo y la misma respuesta.
  assert.deepEqual(calls.slice(0, 2).map(([, , { service_song_id, key, answer }, { onConflict }]) => [service_song_id, key, answer, onConflict]), [
    ['i', 'G', 'strong', 'service_song_id'],
    ['i', 'A', 'strong', 'service_song_id'],
  ]);
});

test('la tarjeta no escribe en el servicio ni en su historial', () => {
  assert.doesNotMatch(asked, /service_songs|song_key_history|supabase|serviceStore|notif/);
  // Y a la pantalla no le devuelve el tono contado: nadie lo ve como confirmado.
  assert.match(service, /<HowTheySang songs=\{sung\} profileId=\{profile\.id\} \/>/);
});

test('elegir el tono sin contestar no guarda; con respuesta, la guarda con el tono nuevo', () => {
  assert.match(asked, /if \(!given\) remember\(item, key\);\s*else if \(given\.key !== key\) void give\(item, \{ \.\.\.given, key \}\);/);
  assert.match(asked, /disabled=\{!key \|\| saving !== null\}/);
  assert.match(asked, /Primero elegí en qué tono la cantaron\./);
});

test('no propone ningún tono: la hoja abre con el que se contó, o vacía', () => {
  assert.match(asked, /useState<MusicalKey \| null>\(value\)/);
  assert.match(asked, /<KeyPicker label='Tono' value=\{key\} onChange=\{setKey\} \/>/);
  assert.doesNotMatch(asked, /original_key|suggest|KeyAdvice/);
});

test('el botón y la hoja nombran la canción', () => {
  assert.match(asked, /¿En qué tono la cantaron\?<span className='sr-only'> «\{title\}»<\/span>/);
  assert.match(asked, /title=\{`¿En qué tono cantaron «\$\{title\}»\?`\}/);
});

test('si no se pudo guardar, lo dice en la canción que se tocó', () => {
  const row = asked.slice(asked.indexOf('<li key={item.id}'), asked.indexOf('</li>'));
  assert.match(row, /failed === item\.id && \(\s*<p role='alert'/);
});
