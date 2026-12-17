import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { periodStart, computeMetrics } = await import('../src/lib/metrics.ts');

const TODAY = '2026-11-07';

const service = (id, date, type = 'domingo_general') => ({ id, date, type, created_at: '' });
const member = (service_id, profile_id, role) => ({ id: `${service_id}-${profile_id}-${role}`, service_id, profile_id, role, created_at: '' });
const sung = (service_id, song_id, key = null) => ({
  id: `${service_id}-${song_id}`,
  service_id,
  song_id,
  profile_id: 'p1',
  order_index: 0,
  key,
  starts_in: null,
  notes: null,
  created_at: '',
});
const song = (id, title) => ({ id, title });

test('periodStart resta meses con fecha local', () => {
  assert.equal(periodStart(TODAY, 'mes'), '2026-10-07');
  assert.equal(periodStart(TODAY, '3m'), '2026-08-07');
  assert.equal(periodStart(TODAY, 'anio'), '2025-11-07');
  // 31 de marzo menos un mes no se pasa a marzo
  assert.equal(periodStart('2026-03-31', 'mes'), '2026-02-28');
});

test('los servicios futuros no cuentan y el de hoy sí', () => {
  const m = computeMetrics({
    services: [service('hoy', TODAY), service('futuro', '2026-11-08'), service('viejo', '2026-01-01')],
    members: [member('hoy', 'p1', 'director_alabanzas'), member('futuro', 'p1', 'director_alabanzas')],
    songs: [sung('hoy', 's1', 'G'), sung('futuro', 's2', 'D')],
    catalog: [song('s1', 'Tu fidelidad'), song('s2', 'Sublime gracia')],
    todayKey: TODAY,
    period: 'mes',
  });
  assert.equal(m.servicesDone, 1);
  assert.equal(m.servicesComplete, 1);
  assert.equal(m.distinctSongs, 1);
  assert.deepEqual(m.topSongs, [{ songId: 's1', title: 'Tu fidelidad', count: 1 }]);
  assert.deepEqual(m.topKeys, [{ key: 'G', count: 1 }]);
  assert.deepEqual(m.team, [{ profileId: 'p1', directed: 1, choir: 0 }]);
  const empty = { count: 0, completeCount: 0 };
  // Las semanas sin servicios ocupan su lugar.
  assert.deepEqual(m.weekly, [
    { weekStart: '2026-10-05', ...empty },
    { weekStart: '2026-10-12', ...empty },
    { weekStart: '2026-10-19', ...empty },
    { weekStart: '2026-10-26', ...empty },
    { weekStart: '2026-11-02', count: 1, completeCount: 1 },
  ]);
  assert.deepEqual(m.monthly, [
    { month: '2026-10', ...empty },
    { month: '2026-11', count: 1, completeCount: 1 },
  ]);
});

test('un servicio sin director o sin canciones no tiene la lista completa', () => {
  const m = computeMetrics({
    services: [service('a', '2026-11-01'), service('b', '2026-11-05'), service('c', '2026-11-06')],
    members: [member('a', 'p1', 'director_adoraciones'), member('a', 'p2', 'coro'), member('b', 'p2', 'coro')],
    songs: [sung('a', 's1'), sung('b', 's1')],
    catalog: [song('s1', 'Tu fidelidad')],
    todayKey: TODAY,
    period: 'mes',
  });
  assert.equal(m.servicesDone, 3);
  assert.equal(m.servicesComplete, 1);
  assert.deepEqual(m.team, [
    { profileId: 'p2', directed: 0, choir: 2 },
    { profileId: 'p1', directed: 1, choir: 0 },
  ]);
  assert.deepEqual(m.weekly.slice(-2), [
    { weekStart: '2026-10-26', count: 1, completeCount: 1 },
    { weekStart: '2026-11-02', count: 2, completeCount: 0 },
  ]);
});

test('dormant: primero las nunca usadas (null), luego de más a menos días sin sonar', () => {
  const m = computeMetrics({
    services: [service('reciente', '2026-11-01'), service('hace30', '2026-10-08'), service('hace45', '2026-09-23')],
    members: [],
    songs: [sung('reciente', 'activa'), sung('hace30', 'treinta'), sung('hace45', 'dormida'), sung('hace45', 'activa')],
    catalog: [song('activa', 'Activa'), song('treinta', 'Treinta'), song('dormida', 'Dormida'), song('nueva', 'Nueva')],
    todayKey: TODAY,
    period: 'mes',
  });
  assert.deepEqual(m.dormant, [
    { songId: 'nueva', title: 'Nueva', daysAgo: null },
    { songId: 'dormida', title: 'Dormida', daysAgo: 45 },
    { songId: 'treinta', title: 'Treinta', daysAgo: 30 },
  ]);
});

test('topSongs tiene como máximo 10 y va de más a menos cantada', () => {
  const services = Array.from({ length: 12 }, (_, i) => service(`s${i}`, `2026-11-0${(i % 7) + 1}`));
  const songs = [];
  const catalog = [];
  for (let n = 0; n < 12; n++) {
    catalog.push(song(`c${n}`, `Canción ${n}`));
    for (let i = 0; i <= n; i++) songs.push(sung(`s${i}`, `c${n}`));
  }
  const m = computeMetrics({ services, members: [], songs, catalog, todayKey: TODAY, period: 'mes' });
  assert.equal(m.topSongs.length, 10);
  assert.deepEqual(m.topSongs.map((s) => s.count), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  assert.equal(m.topSongs[0].title, 'Canción 11');
  assert.equal(m.distinctSongs, 12);
});

test('sin servicios pasados todo da 0 y las listas quedan vacías', () => {
  const m = computeMetrics({
    services: [service('futuro', '2026-11-08')],
    members: [member('futuro', 'p1', 'director_alabanzas')],
    songs: [sung('futuro', 's1', 'G')],
    catalog: [song('s1', 'Tu fidelidad'), song('s2', 'Sublime gracia')],
    todayKey: TODAY,
    period: 'anio',
  });
  assert.deepEqual(m, {
    servicesDone: 0,
    servicesComplete: 0,
    distinctSongs: 0,
    topSongs: [],
    dormant: [],
    team: [],
    topKeys: [],
    weekly: [],
    monthly: [],
  });
});

test('un servicio justo en el inicio del período cuenta y el del día anterior no', () => {
  const m = computeMetrics({
    services: [service('inicio', '2026-10-07'), service('antes', '2026-10-06')],
    members: [],
    songs: [],
    catalog: [],
    todayKey: TODAY,
    period: 'mes',
  });
  assert.equal(m.servicesDone, 1);
});

test('topSongs desempata por título y saltea canciones que ya no están en el catálogo', () => {
  const m = computeMetrics({
    services: [service('a', '2026-11-01')],
    members: [],
    songs: [sung('a', 'z'), sung('a', 'b'), sung('a', 'borrada')],
    catalog: [song('z', 'Zeta'), song('b', 'Beta')],
    todayKey: TODAY,
    period: 'mes',
  });
  assert.deepEqual(m.topSongs.map((s) => s.title), ['Beta', 'Zeta']);
  assert.ok(m.dormant.every((s) => s.title));
});

test('en el año los servicios se agrupan por mes, con los meses vacíos', () => {
  const m = computeMetrics({
    services: [
      service('a', '2025-11-07'),
      service('b', '2026-03-01'),
      service('c', '2026-03-29'),
      service('d', '2026-11-07'),
    ],
    members: [member('b', 'p1', 'director_alabanzas')],
    songs: [sung('b', 's1')],
    catalog: [song('s1', 'Tu fidelidad')],
    todayKey: TODAY,
    period: 'anio',
  });
  assert.equal(m.monthly.length, 13);
  assert.equal(m.monthly[0].month, '2025-11');
  assert.equal(m.monthly[12].month, '2026-11');
  assert.deepEqual(m.monthly[0], { month: '2025-11', count: 1, completeCount: 0 });
  assert.deepEqual(m.monthly[4], { month: '2026-03', count: 2, completeCount: 1 });
  assert.deepEqual(m.monthly[5], { month: '2026-04', count: 0, completeCount: 0 });
  assert.equal(m.monthly.reduce((n, x) => n + x.count, 0), 4);
});

test('la página de Métricas usa el período, enlaza a Canciones y enseña qué hacer sin servicios', () => {
  const page = readFileSync('src/app/metricas/page.tsx', 'utf8');
  assert.match(page, /computeMetrics/);
  assert.match(page, /<Chip/);
  assert.match(page, /'Mes'/);
  assert.match(page, /'3 meses'/);
  assert.match(page, /'Año'/);
  assert.match(page, /Todavía no hay servicios hechos en este período/);
  assert.match(page, /<EmptyState/);
  assert.match(page, /\/canciones\?q=\$\{encodeURIComponent\(/);
  assert.match(page, /lg:grid-cols-3/);
  assert.match(page, /<Skeleton/);
  for (const title of ['Las más cantadas', 'Equipo', 'Para retomar', 'Tonos más usados', 'Servicios por semana', 'Servicios por mes']) {
    assert.match(page, new RegExp(title));
  }
  assert.doesNotMatch(page, /#[0-9A-Fa-f]{6}/);
  assert.doesNotMatch(page, /toISOString/);
  assert.doesNotMatch(page, /--purple-|--orange-|bg-white|text-gray-/);
  assert.doesNotMatch(page, /\p{Extended_Pictographic}/u);
});

test('Canciones lee ?q= como búsqueda inicial dentro de un Suspense', () => {
  const page = readFileSync('src/app/canciones/page.tsx', 'utf8');
  assert.match(page, /useSearchParams/);
  assert.match(page, /searchParams\.get\('q'\)/);
  assert.match(page, /<Suspense/);
});
