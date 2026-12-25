import assert from 'node:assert/strict';
import test from 'node:test';

process.env.TZ = 'America/Argentina/Buenos_Aires';

const { toLocalDateKey, getWeekDays, daysUntil, serviceDisplayName } = await import('../src/lib/utils.ts');

test('toLocalDateKey usa la fecha local, no UTC', () => {
  assert.equal(toLocalDateKey(new Date('2026-11-06T01:30:00Z')), '2026-11-05');
});

test('getWeekDays devuelve lunes a domingo', () => {
  assert.deepEqual(getWeekDays(new Date(2026, 10, 5)).map(toLocalDateKey), [
    '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05',
    '2026-11-06', '2026-11-07', '2026-11-08',
  ]);
});

test('daysUntil cuenta días desde hoy', () => {
  assert.equal(daysUntil(new Date(2026, 10, 5), '2026-11-05'), 0);
  assert.equal(daysUntil(new Date(2026, 10, 5), '2026-11-08'), 3);
});

test('serviceDisplayName', () => {
  assert.equal(serviceDisplayName('jueves'), 'Jueves · Reunión general');
  assert.equal(serviceDisplayName('domingo_general'), 'Domingo · Reunión general');
  assert.equal(serviceDisplayName('sabado_jovenes'), 'Jóvenes y Adolescentes');
});
