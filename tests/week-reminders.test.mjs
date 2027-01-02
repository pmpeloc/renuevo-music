import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const { weekReminders } = await import('../src/lib/weekReminders.ts');

const service = (id, date, type, members = [], songs = []) => ({
  id, date, type,
  service_members: members.map(([profile_id, role = 'director_alabanzas']) => ({ profile_id, role })),
  service_songs: songs.map((profile_id) => ({ profile_id })),
});
const people = [
  { id: 'misa', lead: 'general', paused_at: null },
  { id: 'alex', lead: 'cantantes', paused_at: null },
  ...['ana', 'beto', 'caro'].map((id) => ({ id, lead: null, paused_at: null })),
  { id: 'dani', lead: null, paused_at: 'x' },
];
// 2027-01-04 es lunes.
const week = (jueves = [], sabado = [], domingo = []) => [
  service('j', '2027-01-07', 'jueves', ...jueves),
  service('s', '2027-01-09', 'sabado_jovenes', ...sabado),
  service('d', '2027-01-10', 'domingo_general', ...domingo),
  service('n', '2027-01-10', 'domingo_ninos'),
  service('j2', '2027-01-14', 'jueves'),
];
const to = (found) => found.map(({ id, kind }) => `${id}:${kind}`);

test('el lunes, a quien tiene a cargo a los cantantes: qué días de esta semana no tienen quién dirija', () => {
  const found = weekReminders(week([[['ana']]]), people, '2027-01-04');
  assert.deepEqual(to(found), ['alex:directores']);
  assert.equal(found[0].notice.body, 'Esta semana falta definir quién dirige el sábado 9 y el domingo 10.');
  assert.equal(found[0].notice.url, '/home');
});

test('si falta un solo día, abre ese servicio; el coro no cuenta como quien dirige', () => {
  const found = weekReminders(week([[['ana']]], [[['beto', 'coro']]], [[['caro', 'director_adoraciones']]]), people, '2027-01-04');
  assert.equal(found[0].notice.body, 'Esta semana falta definir quién dirige el sábado 9.');
  assert.equal(found[0].notice.url, '/service/s');
});

test('con todos los días definidos no sale nada; el domingo de niños y la semana siguiente no cuentan', () => {
  assert.deepEqual(weekReminders(week([[['ana']]], [[['beto']]], [[['caro']]]), people, '2027-01-04'), []);
});

test('lo de quién dirige sale solo el lunes', () => {
  for (const day of ['2027-01-03', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']) assert.deepEqual(weekReminders(week(), people, day), [], day);
});

test('dos días antes, a quien dirige y no cargó ninguna canción suya', () => {
  // Beto ya cargó; que haya canciones de Beto no es que Ana haya cargado las suyas.
  const services = week([[['ana'], ['beto', 'director_adoraciones'], ['caro', 'coro'], ['dani']], ['beto']]);
  const found = weekReminders(services, people, '2027-01-05');
  assert.deepEqual(to(found), ['ana:lista'], 'ni el coro, ni quien cargó, ni quien no participa');
  assert.equal(found[0].notice.body, 'Dirigís el jueves 7 y todavía no cargaste tus canciones.');
  assert.equal(found[0].notice.url, '/service/j');
});

test('para el sábado sale el jueves y para el domingo el viernes', () => {
  const services = week([[['ana']]], [[['beto']]], [[['caro']]]);
  assert.deepEqual(to(weekReminders(services, people, '2027-01-07')), ['beto:lista']);
  assert.deepEqual(to(weekReminders(services, people, '2027-01-08')), ['caro:lista']);
  assert.deepEqual(weekReminders(services, people, '2027-01-06'), []);
});

test('uno solo por persona aunque ese día tenga dos roles o dos servicios', () => {
  const services = [service('a', '2027-01-09', 'sabado_adolescentes', [['ana']]), service('b', '2027-01-09', 'sabado_jovenes', [['ana'], ['ana', 'director_adoraciones']])];
  assert.deepEqual(to(weekReminders(services, people, '2027-01-07')), ['ana:lista']);
});

test('los textos no dicen la hora: el envío puede salir hasta una hora después', () => {
  const all = [...weekReminders(week(), people, '2027-01-04'), ...weekReminders(week([[['ana']]]), people, '2027-01-05')];
  assert.equal(all.length, 2);
  for (const { notice } of all) assert.doesNotMatch(notice.title + notice.body, /\d+ ?h\b|\d\d:\d\d/);
});

test('hay un envío programado cada día que toca', () => {
  const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const days = new Set(crons.flatMap(({ schedule }) => schedule.split(' ')[4].split(',')));
  for (const day of ['1', '2', '4', '5']) assert.ok(days.has(day), day);
});
