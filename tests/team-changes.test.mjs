import assert from 'node:assert/strict';
import test from 'node:test';

const { computeTeamChanges, draftFromMembers } = await import('../src/lib/teamChanges.ts');

const m = (id, role, profileId) => ({ id, service_id: 's', profile_id: profileId, role, created_at: '' });

// Dos directores de alabanzas (la base lo permite), uno de adoraciones y coro.
const members = [
  m('a1', 'director_alabanzas', 'pablo'),
  m('a2', 'director_alabanzas', 'ana'),
  m('d1', 'director_adoraciones', 'lucia'),
  m('c1', 'coro', 'tomas'),
];
const initial = draftFromMembers(members);

const ids = (list) => list.map((x) => x.id ?? `${x.role}:${x.profile_id}`).sort();

test('draftFromMembers toma el primer director de cada rol y todo el coro', () => {
  assert.deepEqual(initial, { alabanzas: 'pablo', adoraciones: 'lucia', coro: ['tomas'] });
});

test('sin cambios no hay altas ni bajas, aunque un rol tenga dos directores', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, initial, initial);
  assert.deepEqual(toRemove, []);
  assert.deepEqual(toAdd, []);
});

test('cambiar solo el coro no toca a los directores', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, initial, { ...initial, coro: ['carla'] });
  assert.deepEqual(ids(toRemove), ['c1']);
  assert.deepEqual(ids(toAdd), ['coro:carla']);
});

test('cambiar adoraciones no toca a los dos directores de alabanzas', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, initial, { ...initial, adoraciones: 'carla' });
  assert.deepEqual(ids(toRemove), ['d1']);
  assert.deepEqual(ids(toAdd), ['director_adoraciones:carla']);
});

test('cambiar un rol con varios directores deja solo al elegido', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, initial, { ...initial, alabanzas: 'ana' });
  assert.deepEqual(ids(toRemove), ['a1']);
  assert.deepEqual(toAdd, []);
});

test('deseleccionar un rol quita a todos sus directores', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, initial, { ...initial, alabanzas: null });
  assert.deepEqual(ids(toRemove), ['a1', 'a2']);
  assert.deepEqual(toAdd, []);
});
