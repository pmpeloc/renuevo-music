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

test('draftFromMembers toma todos los directores de cada rol y todo el coro', () => {
  assert.deepEqual(initial, { alabanzas: ['pablo', 'ana'], adoraciones: ['lucia'], coro: ['tomas'] });
});

test('sin cambios no hay altas ni bajas, aunque un rol tenga dos directores', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, initial);
  assert.deepEqual(toRemove, []);
  assert.deepEqual(toAdd, []);
});

test('cambiar solo el coro no toca a los directores', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, { ...initial, coro: ['carla'] });
  assert.deepEqual(ids(toRemove), ['c1']);
  assert.deepEqual(ids(toAdd), ['coro:carla']);
});

test('sumar un segundo director de adoraciones no quita al primero', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, { ...initial, adoraciones: ['lucia', 'carla'] });
  assert.deepEqual(toRemove, []);
  assert.deepEqual(ids(toAdd), ['director_adoraciones:carla']);
});

test('desmarcar a un director de alabanzas deja al otro', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, { ...initial, alabanzas: ['ana'] });
  assert.deepEqual(ids(toRemove), ['a1']);
  assert.deepEqual(toAdd, []);
});

test('desmarcar a todos quita a todos los directores del rol', () => {
  const { toRemove, toAdd } = computeTeamChanges(members, { ...initial, alabanzas: [] });
  assert.deepEqual(ids(toRemove), ['a1', 'a2']);
  assert.deepEqual(toAdd, []);
});
