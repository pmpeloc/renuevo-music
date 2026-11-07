import assert from 'node:assert/strict';
import test from 'node:test';

process.env.TZ = 'America/Argentina/Buenos_Aires';

const { getServiceStatus, pickNextService } = await import('../src/lib/serviceStatus.ts');
const { toLocalDateKey } = await import('../src/lib/utils.ts');

const service = (id, date, type) => ({ id, date, type, created_at: '' });
const member = (service_id, profile_id, role) => ({
  id: `${service_id}-${profile_id}-${role}`,
  service_id,
  profile_id,
  role,
  created_at: '',
});

test('getServiceStatus: sin director pesa más que sin canciones', () => {
  assert.equal(getServiceStatus({ directors: 0, songs: 3 }), 'sin_director');
  assert.equal(getServiceStatus({ directors: 0, songs: 0 }), 'sin_director');
  assert.equal(getServiceStatus({ directors: 2, songs: 0 }), 'sin_canciones');
  assert.equal(getServiceStatus({ directors: 1, songs: 4 }), 'completo');
});

const services = [
  service('pasado', '2026-11-01', 'domingo_general'),
  service('sabado', '2026-11-07', 'sabado_jovenes'),
  service('domingo', '2026-11-08', 'domingo_general'),
];

test('pickNextService prefiere el servicio que dirige aunque antes esté en el coro', () => {
  const members = [
    member('pasado', 'p1', 'director_alabanzas'),
    member('sabado', 'p1', 'coro'),
    member('domingo', 'p1', 'director_adoraciones'),
    member('sabado', 'p2', 'director_alabanzas'),
  ];
  const next = pickNextService(services, members, 'p1', '2026-11-05');
  assert.equal(next?.service.id, 'domingo');
  assert.equal(next?.role, 'director_adoraciones');
});

test('pickNextService cae en el coro si no dirige ninguno', () => {
  const members = [member('sabado', 'p1', 'coro'), member('domingo', 'p1', 'coro')];
  const next = pickNextService(services, members, 'p1', '2026-11-05');
  assert.equal(next?.service.id, 'sabado');
  assert.equal(next?.role, 'coro');
});

test('pickNextService devuelve null sin asignaciones futuras', () => {
  const members = [member('pasado', 'p1', 'director_alabanzas'), member('domingo', 'p2', 'coro')];
  assert.equal(pickNextService(services, members, 'p1', '2026-11-05'), null);
  assert.equal(pickNextService([], [], 'p1', '2026-11-05'), null);
});

test('a las 22:30 hora Argentina el servicio de hoy sigue siendo el próximo', () => {
  // Sábado 7 a las 22:30 en Buenos Aires = domingo 8 01:30 UTC.
  const todayKey = toLocalDateKey(new Date('2026-11-08T01:30:00Z'));
  assert.equal(todayKey, '2026-11-07');
  const members = [
    member('sabado', 'p1', 'director_alabanzas'),
    member('domingo', 'p1', 'director_alabanzas'),
  ];
  assert.equal(pickNextService(services, members, 'p1', todayKey)?.service.id, 'sabado');
});
