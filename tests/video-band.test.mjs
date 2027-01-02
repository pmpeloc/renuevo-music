import assert from 'node:assert/strict';
import test from 'node:test';
import { createVideoBand, stepsTo } from '../src/lib/sing/video/band.ts';

const chord = { root: 0, steps: [0, 4, 7], bass: 0 };
const bar = (more = {}) => ({ chord, beats: 4, entries: [], ...more });
const arrangement = {
  signature: 'x', lines: [{ text: 'uno', part: 'Verso' }, { text: 'dos', part: null }],
  bars: [bar({ entries: [{ line: 0, beat: 0 }], sung: [{ line: 0, index: 0, beat: 0, length: 1 }] }), bar({ entries: [{ line: 1, beat: 0 }], sung: [{ line: 1, index: 0, beat: 0, length: 1 }] }), bar(), bar()],
};
// 60 pulsos por minuto: un segundo por pulso.
const track = { url: 'u', size: 9, seconds: 24, key: 'C', grid: [6, 10, 14, 18, 22] };
const levels = { voz: 1, bateria: 1, bajo: 0, guitarra: 1, teclado: 1, otros: 1 };
const state = { key: 'C', bpm: 60, mix: {} };
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

function stage(t, { has = async () => {}, resume, attach } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const log = [];
  const seen = [];
  const begins = [];
  const contexts = [];
  const remote = {
    alive: true, onNotice: () => {}, onBroken: () => {},
    send: (message) => log.push(message),
    close: () => log.push({ type: 'close' }),
    attach: attach ?? (async () => ({ begin: (time) => begins.push(time), go: () => log.push({ type: 'go' }), gain() {}, fade: (s) => log.push({ type: 'fade', s }), health: async () => ({ seconds: 20, gaps: 0 }), close() {} })),
  };
  const need = [];
  const band = createVideoBand(
    { onLine: (line) => seen.push(['line', line]), onSung: (line, i, s) => seen.push(['sung', line, s]), onCount: (n) => seen.push(['count', n]), onRest() {}, onStart: () => seen.push(['start']), onEnd: () => seen.push(['end']), onProblem: (p) => seen.push(['problem', p]), onWait: () => seen.push(['wait']) },
    track, levels,
    {
      openRemote: () => remote,
      ready: (_, at, span) => { need.push([at, span]); return has(at, span); },
      makeContext() {
        const context = { state: 'suspended', currentTime: 100, outputLatency: 0, sampleRate: 48000, resume: resume ?? (async () => { context.state = 'running'; }), close: async () => { context.state = 'closed'; } };
        contexts.push(context);
        return context;
      },
    },
  );
  return {
    band, log, seen, begins, contexts, need, remote,
    places: () => log.filter(({ event }) => event?.type === 'place').map(({ event }) => event),
    async pass(seconds) {
      for (let i = 0; i < Math.round(seconds / 0.03); i++) { contexts.at(-1).currentTime += 0.03; t.mock.timers.tick(30); await Promise.resolve(); }
    },
  };
}

test('los semitonos van por el camino más corto', () => {
  assert.deepEqual([['Bb', 'D'], ['A', 'Eb'], ['C', 'C'], ['C', 'A'], ['Am', 'Cm']].map(([a, b]) => stepsTo(a, b)), [4, 6, 0, -3, 3]);
});

test('espera a tener unos segundos, y arranca un compás antes de la voz', async (t) => {
  const { band, need, places, begins, log, seen, pass } = stage(t);
  await band.play(arrangement, 0, state, 60);
  assert.equal(need[0][0], 2);
  assert.ok(need[0][1] >= 2);
  const [place] = places();
  assert.deepEqual([place.at, place.steps, place.speed], [2, 0, 1]);
  assert.ok(place.frame >= begins[0] * 48000);
  assert.ok(log.findIndex(({ type }) => type === 'go') > log.findIndex(({ event }) => event?.type === 'place'));
  await pass(4.5);
  assert.deepEqual(seen.filter(([what]) => what === 'count').map(([, n]) => n), [3, 2, 1, null]);
  assert.deepEqual(seen.filter(([what]) => what === 'sung'), [['sung', 0, 1]]);
  band.stop();
});

test('dice por dónde va lo que se escucha; parada, nada', async (t) => {
  const { band, pass, contexts } = stage(t);
  assert.equal(band.position(), null);
  await band.play(arrangement, 0, { ...state, bpm: 30 }, 60);
  await pass(1);
  const before = band.position();
  assert.equal(before.speed, 0.5);
  await pass(3);
  assert.ok(Math.abs(band.position().at - before.at - 1.5) < 0.03);
  const now = band.position().at;
  contexts.at(-1).outputLatency = 0.2;
  assert.ok(Math.abs(now - band.position().at - 0.1) < 1e-6, 'lo que tarda en salir por el parlante se descuenta');
  band.stop();
  assert.equal(band.position(), null);
});

test('con la ventana tapada, minimizada o en otra pestaña sigue sonando: los demás la están siguiendo', async (t) => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  globalThis.document = page;
  t.after(() => delete globalThis.document);
  const { band, seen, log, pass } = stage(t);
  await band.play(arrangement, 0, state, 60);
  await pass(1);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  await pass(3.5);
  assert.ok(band.position());
  assert.deepEqual(seen.filter(([what]) => what === 'sung' || what === 'end'), [['sung', 0, 1]]);
  assert.ok(!log.some(({ type }) => type === 'fade'));
  band.stop();
});

test('tocar una línea empieza ahí y no repite lo de antes', async (t) => {
  const { band, places, seen, pass } = stage(t);
  await band.play(arrangement, 1, state, 60);
  assert.equal(places()[0].at, 6);
  await pass(4.5);
  assert.deepEqual(seen.filter(([what]) => what === 'sung'), [['sung', 1, 1]]);
  assert.equal(seen.find(([what]) => what === 'line')[1], 1);
  band.stop();
});

test('cambiar el tono o la velocidad sigue desde el mismo lugar de la canción', async (t) => {
  const { band, places, pass, seen } = stage(t);
  await band.play(arrangement, 0, { ...state, bpm: 30 }, 60);
  const [first] = places();
  assert.equal(first.speed, 0.5);
  await pass(1);
  band.update({ key: 'D', bpm: 60 });
  const second = places()[1];
  assert.deepEqual([second.steps, second.speed], [2, 1]);
  assert.ok(Math.abs(second.at - (first.at + ((second.frame - first.frame) / 48000) * 0.5)) < 1e-3);
  seen.length = 0;
  await pass(4.2);
  assert.equal(seen.filter(([what]) => what === 'sung').length, 1);
  band.stop();
});

test('los instrumentos se cambian sonando o parado, y vale para la próxima', async (t) => {
  const { band, log } = stage(t);
  band.levels({ ...levels, voz: 0 });
  await band.play(arrangement, 0, state, 60);
  const sent = log.filter(({ event }) => event?.type === 'levels').map(({ event }) => event.levels.voz);
  assert.equal(sent.at(-1), 0);
  band.levels(levels);
  assert.equal(log.at(-1).event.levels.voz, 1);
  band.stop();
});

test('si falta internet pausa, y cuando vuelve sigue desde donde quedó', async (t) => {
  let open;
  let first = true;
  const { band, seen, places, remote, pass } = stage(t, { has: () => (first ? ((first = false), Promise.resolve()) : new Promise((done) => { open = done; })) });
  await band.play(arrangement, 0, state, 60);
  await pass(3);
  remote.onNotice({ notice: 'starved' });
  await pass(5);
  assert.ok(seen.some(([what]) => what === 'wait'));
  assert.equal(seen.some(([what]) => what === 'end'), false);
  open();
  await flush();
  const again = places().at(-1);
  assert.ok(again.at > 3.5 && again.at < 5.2, `siguió en ${again.at}`);
  await pass(0.5);
  assert.equal(seen.filter(([what]) => what === 'start').length, 2);
  band.stop();
});

test('si no se pudo bajar, lo dice; y se puede volver a probar', async (t) => {
  let fail = true;
  const { band, seen } = stage(t, { has: async () => { if (fail) throw new Error('sin red'); } });
  await band.play(arrangement, 0, state, 60);
  assert.deepEqual(seen.at(-1), ['problem', 'load']);
  fail = false;
  await band.play(arrangement, 0, state, 60);
  assert.equal(seen.filter(([what]) => what === 'problem').length, 1);
  band.stop();
});

test('parar mientras se prepara no deja nada sonando después', async (t) => {
  let open;
  const { band, log, seen } = stage(t, { has: () => new Promise((done) => { open = done; }) });
  const playing = band.play(arrangement, 0, state, 60);
  await flush();
  band.stop();
  open();
  await playing;
  assert.equal(log.some(({ type }) => type === 'go'), false);
  assert.deepEqual(seen, []);
});

test('termina sola al final del video, y si entra una llamada', async (t) => {
  const one = stage(t);
  await one.band.play(arrangement, 1, state, 60);
  await one.pass(20);
  assert.equal(one.seen.filter(([what]) => what === 'end').length, 1);
  await one.band.play(arrangement, 0, state, 60);
  one.contexts.at(-1).state = 'interrupted';
  one.contexts.at(-1).onstatechange();
  assert.equal(one.seen.filter(([what]) => what === 'end').length, 2);
});

test('el navegador que no deja sonar avisa', async (t) => {
  const { band, seen } = stage(t, { resume: async () => {} });
  await band.play(arrangement, 0, state, 60);
  assert.deepEqual(seen.at(-1), ['problem', 'blocked']);
});

test('en la pausa sigue esperando aunque la bajada falle, y se puede parar', async (t) => {
  const answers = [];
  const { band, seen, places, remote, pass, log } = stage(t, { has: () => (answers.length || places_(log) ? new Promise((done, fail) => answers.push({ done, fail })) : Promise.resolve()) });
  await band.play(arrangement, 0, state, 60);
  await pass(3);
  remote.onNotice({ notice: 'starved' });
  await flush();
  answers.at(-1).fail(new Error('sin red'));
  await flush();
  assert.equal(seen.some(([what]) => what === 'problem'), false);
  assert.equal(answers.length, 2, 'vuelve a pedir');
  answers.at(-1).done();
  await flush();
  assert.equal(seen.filter(([what]) => what === 'start').length, 2);
  remote.onNotice({ notice: 'starved' });
  await flush();
  const before = places().length;
  band.stop();
  answers.at(-1).done();
  await flush();
  assert.equal(places().length, before);
});
const places_ = (log) => log.some(({ event }) => event?.type === 'place');

test('si el hilo no se pudo preparar, lo dice y el próximo toque abre otro', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const opened = [];
  const seen = [];
  const band = createVideoBand({ onProblem: (p) => seen.push(p), onEnd() {}, onLine() {}, onStart() {} }, track, levels, {
    openRemote() {
      const remote = { alive: true, onNotice() {}, onBroken() {}, sent: [], send: (m) => remote.sent.push(m), close() { remote.alive = false; } };
      opened.push(remote);
      return remote;
    },
    makeContext: () => ({ state: 'running', currentTime: 0, resume: async () => {}, close: async () => {} }),
  });
  void band.play(arrangement, 0, state, 60);
  await flush();
  opened[0].onNotice({ notice: 'broken' });
  await flush();
  assert.deepEqual(seen, ['load']);
  void band.play(arrangement, 0, state, 60);
  await flush();
  assert.equal(opened.length, 2);
  assert.ok(opened[1].sent.some(({ type }) => type === 'need'));
  band.stop();
});

test('un navegador que no puede abrir el hilo avisa, y no queda cargando', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const seen = [];
  const band = createVideoBand({ onProblem: (p) => seen.push(p), onEnd() {} }, track, levels, {
    openRemote: () => ({ alive: false, onNotice() {}, onBroken() {}, send() {}, close() {} }),
    makeContext: () => ({ state: 'running', currentTime: 0, resume: async () => {}, close: async () => {} }),
  });
  void band.play(arrangement, 0, state, 60);
  await flush();
  assert.deepEqual(seen, ['load']);
});

test('antes de empezar manda los pulsos de la canción', async (t) => {
  const { band, log } = stage(t);
  await band.play(arrangement, 0, state, 60);
  const sent = log.findIndex(({ event }) => event?.type === 'beats');
  assert.ok(sent >= 0 && sent < log.findIndex(({ event }) => event?.type === 'place'));
  assert.deepEqual(log[sent].event.beats.slice(0, 2), [{ time: 2, accent: 'strong', counting: true }, { time: 3, accent: 'weak', counting: true }]);
  band.stop();
});

test('el primer golpe de la cuenta cae con el volumen ya abierto', async (t) => {
  const { band, places, begins } = stage(t);
  await band.play(arrangement, 0, state, 60);
  assert.ok(places()[0].frame / 48000 - begins[0] >= 0.08 - 1e-4);
  band.stop();
});
