import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_FROM, blockedBy, blockedText, localDay, sundayOf, teamMessage } from '../src/lib/teamStatus.ts';

const done = (id) => ({ id, done: true });
const todo = (id, more = {}) => ({ id, done: false, ...more });
const ana = { paused_at: null, unlocked_until: null };
const names = (profile, steps, day) => blockedBy(profile, steps, day).map(({ id }) => id);

test('el día es el de Argentina, también en el servidor', () => {
  assert.equal(localDay(new Date('2027-01-11T02:59:59Z')), '2027-01-10');
  assert.equal(localDay(new Date('2027-01-11T03:00:00Z')), '2027-01-11');
});

test('bloquea desde el lunes 11 de enero a las 0, con cualquier paso pendiente', () => {
  assert.equal(BLOCK_FROM, '2027-01-11');
  const steps = [done('avisos'), todo('voz'), todo('canciones')];
  assert.deepEqual(names(ana, steps, '2027-01-10'), []);
  assert.deepEqual(names(ana, steps, '2027-01-11'), ['voz', 'canciones']);
  assert.deepEqual(names(ana, [done('avisos'), done('voz')], '2027-01-11'), []);
});

test('si los avisos dejaron de llegarle, no bloquea: no fue culpa suya', () =>
  assert.deepEqual(names(ana, [todo('avisos', { lapsed: true })], '2027-01-11'), []));

test('habilitar dura hasta el domingo inclusive, y quien está en pausa no se bloquea', () => {
  const steps = [todo('voz')];
  assert.equal(sundayOf('2027-01-11'), '2027-01-17');
  assert.equal(sundayOf('2027-01-17'), '2027-01-17');
  const open = { ...ana, unlocked_until: '2027-01-17' };
  assert.deepEqual(names(open, steps, '2027-01-17'), []);
  assert.deepEqual(names(open, steps, '2027-01-18'), ['voz']);
  assert.deepEqual(names({ ...ana, paused_at: '2027-01-12T00:00:00Z' }, steps, '2027-01-12'), []);
});

test('el mensaje para el grupo lleva el link y dice desde cuándo hace falta', () => {
  const text = teamMessage('2027-01-03');
  assert.match(text, /https:\/\/music\.elrenuevo\.ar\/perfil/);
  assert.match(text, /lunes 11 de enero/);
  assert.doesNotMatch(teamMessage('2027-01-11'), /lunes 11/);
});

test('dice qué falta, a quien dirige y a quien mira', () => {
  const steps = [todo('voz'), todo('canciones')];
  assert.equal(blockedText(steps, null), 'Para armar tu lista te falta: tu registro vocal y cantar tus canciones.');
  assert.equal(blockedText(steps, 'Ana'), 'Ana todavía no puede armar su lista. Le falta: registro vocal y canciones.');
});
