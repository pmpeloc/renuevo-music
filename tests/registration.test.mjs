import assert from 'node:assert/strict';
import test from 'node:test';
import { stepsOf } from '../src/lib/registration.ts';

const profile = { photo_url: 'f.jpg', instrument: null, duties: ['otra'], voice_low: null, voice_high: null, push_confirmed_at: '2027-01-02', no_push_at: null };
const facts = (over = {}, mine = {}) => ({ profile: { ...profile, ...mine }, subscribed: true, roles: [], songs: [], ...over });
const song = (id, times, over = {}) => ({ id, title: id, times, singable: true, sung: false, unsure: false, melody: false, ...over });
const ids = (f) => stepsOf(f).map((s) => s.id);
const step = (f, id) => stepsOf(f).find((s) => s.id === id);

test('a quien no canta ni dirige le tocan dos pasos', () => assert.deepEqual(ids(facts()), ['avisos', 'perfil']));
test('el coro suma la voz, y dirigir suma las canciones', () => {
  assert.deepEqual(ids(facts({}, { duties: ['coro'] })), ['avisos', 'perfil', 'voz']);
  assert.deepEqual(ids(facts({ songs: [song('a', 1)] }, { duties: ['dirijo'] })), ['avisos', 'perfil', 'voz', 'canciones']);
});
test('destildar no saca lo que sale de los servicios', () =>
  assert.deepEqual(ids(facts({ roles: ['director_adoraciones'], songs: [song('a', 1)] }, { duties: [] })), ['avisos', 'perfil', 'voz', 'canciones']));
test('los avisos: hacen falta la suscripción y la confirmación', () => {
  assert.equal(step(facts(), 'avisos').done, true);
  assert.equal(step(facts({}, { push_confirmed_at: null }), 'avisos').done, false);
  assert.deepEqual(step(facts({ subscribed: false }), 'avisos'), { id: 'avisos', done: false, lapsed: true });
  assert.equal(step(facts({ subscribed: false }, { push_confirmed_at: null, no_push_at: '2027-01-03' }), 'avisos').done, true);
});
test('la foto y la tarea dicen qué falta; tocar pide con cuál', () => {
  assert.deepEqual(step(facts({}, { photo_url: null, duties: null }), 'perfil').missing, ['foto', 'tarea']);
  assert.deepEqual(step(facts({}, { duties: ['instrumento'] }), 'perfil').missing, ['instrumento']);
  assert.equal(step(facts({}, { duties: ['instrumento'], instrument: 'Bajo' }), 'perfil').done, true);
});
test('propone las tres que más dirigió y vale cualquier otra', () => {
  const songs = [song('a', 1, { sung: true, melody: true }), song('b', 5), song('c', 4), song('d', 3)];
  const { count, songs: list, done } = step(facts({ roles: ['director_alabanzas'], songs }), 'canciones');
  assert.deepEqual([count, done, list.map((s) => s.id)], [[1, 3], false, ['a', 'b', 'c']]);
});
test('cantada sin melodía todavía falta, salvo que el tono haya quedado en duda', () => {
  const one = (over) => step(facts({ roles: ['director_alabanzas'], songs: [song('a', 1, { sung: true, ...over })] }), 'canciones');
  assert.deepEqual([one({}).done, one({}).songs[0].state], [false, 'melody']);
  assert.equal(one({ unsure: true }).done, true);
  assert.equal(one({ melody: true }).done, true);
});
test('solo cuentan las que se pueden cantar: con menos de tres alcanza con esas, y sin ninguna no hay paso', () => {
  const of = (songs) => step(facts({ roles: ['director_alabanzas'], songs }), 'canciones');
  assert.deepEqual(of([song('a', 2), song('b', 9, { singable: false })]).count, [0, 1]);
  assert.equal(of([song('b', 9, { singable: false })]), undefined);
});
