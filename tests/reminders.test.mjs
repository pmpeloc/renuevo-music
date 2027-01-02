import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { isCron, remindPending } = await import('../src/lib/reminders.ts');

const person = (id, more = {}) => ({ id, name: id, paused_at: null, ...more });
const todo = (id) => [{ id: 'avisos', done: true }, { id, done: false }];

function world({ people, subs, steps, taken = [], week = [] }) {
  const sent = [];
  const marks = new Set(taken);
  return {
    sent, marks,
    run: () => remindPending({
      day: '2027-01-04',
      people: async () => people,
      devices: async () => subs,
      stepsFor: async ({ id }) => { if (steps[id] === 'roto') throw new Error('sin red'); return steps[id]; },
      week: async () => { if (week === 'roto') throw new Error('sin red'); return week; },
      claim: async (ids, kind) => ids.filter((id) => !marks.has(`${id}:${kind}`) && marks.add(`${id}:${kind}`)),
      send: async (to, notice) => { sent.push([to.map(({ profile_id }) => profile_id), notice]); return to.length; },
    }),
  };
}
const sub = (profile_id) => ({ profile_id, endpoint: profile_id, p256dh: 'p', auth: 'a' });

test('le llega solo a quien tiene avisos y algo pendiente, y nombra lo próximo', async () => {
  const w = world({
    people: [person('ana'), person('beto'), person('caro'), person('dani', { paused_at: 'x' })],
    subs: [sub('ana'), sub('ana'), sub('beto'), sub('dani')],
    steps: { ana: todo('voz'), beto: [{ id: 'avisos', done: true }], caro: todo('voz'), dani: todo('voz') },
  });
  assert.deepEqual(await w.run(), { people: 1, sent: 2, failed: 0 });
  assert.equal(w.sent.length, 1);
  const [to, notice] = w.sent[0];
  assert.deepEqual(to, ['ana', 'ana']);
  assert.match(notice.body, /registro vocal/);
  assert.equal(notice.url, '/perfil');
  assert.doesNotMatch(notice.title + notice.body, /\d+ ?h|\d\d:\d\d/, 'puede salir hasta una hora después: no dice la hora');
});

test('uno por día como máximo, aunque el programador lo repita', async () => {
  const w = world({ people: [person('ana')], subs: [sub('ana')], steps: { ana: todo('voz') } });
  await w.run();
  assert.deepEqual(await w.run(), { people: 0, sent: 0, failed: 0 });
  assert.equal(w.sent.length, 1);
});

test('si no se pudo leer a una persona, a las demás les llega igual', async () => {
  const w = world({ people: [person('ana'), person('beto')], subs: [sub('ana'), sub('beto')], steps: { ana: 'roto', beto: todo('canciones') } });
  assert.deepEqual(await w.run(), { people: 1, sent: 1, failed: 1 });
  assert.deepEqual([...w.marks], ['beto:pendientes']);
});

const list = (id) => ({ id, kind: 'lista', notice: { title: 'Falta tu lista', body: 'Dirigís', url: '/service/j' } });

test('a quien hoy le toca un aviso de la semana no le llega además el diario, ni si el programador se repite', async () => {
  const w = world({ people: [person('ana'), person('beto')], subs: [sub('ana'), sub('beto')], steps: { ana: todo('voz'), beto: todo('voz') }, week: [list('ana')] });
  assert.deepEqual(await w.run(), { people: 2, sent: 2, failed: 0 });
  assert.deepEqual(w.sent.map(([to, { title }]) => [to[0], title]).sort(), [['ana', 'Falta tu lista'], ['beto', 'Lo que te falta']]);
  assert.deepEqual(await w.run(), { people: 0, sent: 0, failed: 0 });
  assert.equal(w.sent.length, 2);
});

test('a quien no tiene los avisos activados no se le anota como mandado', async () => {
  const w = world({ people: [person('ana')], subs: [], steps: {}, week: [list('ana')] });
  assert.deepEqual(await w.run(), { people: 0, sent: 0, failed: 0 });
  assert.equal(w.marks.size, 0);
});

test('si no se pudo leer la semana, el aviso diario sale igual', async () => {
  const w = world({ people: [person('ana')], subs: [sub('ana')], steps: { ana: todo('voz') }, week: 'roto' });
  assert.deepEqual(await w.run(), { people: 1, sent: 1, failed: 1 });
});

test('solo lo dispara el envío programado; sin clave cargada, nadie', () => {
  assert.equal(isCron('Bearer secreta', 'secreta'), true);
  for (const [header, secret] of [['Bearer otra', 'secreta'], [null, 'secreta'], ['Bearer undefined', undefined], ['Bearer ', '']]) assert.equal(isCron(header, secret), false);
});

test('a las 20 lunes, martes, miércoles y viernes; a las 12 los días con servicio', () => {
  const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const at = Object.fromEntries(crons.flatMap(({ path, schedule }) => {
    assert.equal(path, '/api/recordatorios');
    const [minute, hour, , , days] = schedule.split(' ');
    assert.equal(minute, '0');
    return days.split(',').map((day) => [day, Number(hour) - 3]);
  }));
  assert.deepEqual(at, { 0: 12, 1: 20, 2: 20, 3: 20, 4: 12, 5: 20, 6: 12 });
});
