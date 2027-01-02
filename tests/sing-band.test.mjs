import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { parseChart } from '../src/lib/chart.ts';
import { arrange, entrance, practice, signatureOf } from '../src/lib/sing/arrange.ts';
import { createBand } from '../src/lib/sing/band.ts';
import { hitsIn, measureBeats, measuresOf, rhythmOf } from '../src/lib/sing/percussion.ts';
import { voicing } from '../src/lib/sing/voicing.ts';
import { SONG } from './helpers/song.mjs';

// ------------------------------------------------------------
// Un navegador de mentira
// ------------------------------------------------------------

const GLOBALS = ['navigator', 'document', 'AudioContext', 'OfflineAudioContext', 'fetch', 'Worker', 'AudioWorkletNode', 'MessageChannel'];
const TAKES = JSON.parse(readFileSync('src/lib/sing/golpes.json', 'utf8'));
/** Los golpes grabados, en el orden en que se numeran. */
const RECORDED = Object.entries(TAKES).flatMap(([kind, layers]) => layers.flat().map((take) => ({ kind, ...take })));

/** Lo que el motor haría sonar por cada pedido. `level`: la fuerza con que sale, antes del volumen de su grupo (`stem`). */
const SOUNDS = {
  note: ({ midi, time, length, strength }) => [{ file: '/piano/nota', midi, stem: 'music', level: strength * 2.1, started: time, stopped: time + length + 0.75 }], // 2,1: la mesa del piano, en `engine.ts`
  organ: ({ midi, time, length, strength }) => [{ file: '/piano/organo-', midi, stem: 'music', level: strength, started: time, stopped: time + Math.max(0.06, length) + 0.12 }],
  pad: ({ notes, time, length }) => notes.map(([midi, strength]) => ({ file: '/piano/pad-', midi, stem: 'pad', level: strength * 0.57, started: time, stopped: time + length + 5 })),
  click: ({ time, accent, counting }) => {
    const [pitch, level] = { strong: [1760, 1], half: [1480, 0.85], weak: [1175, 0.72] }[accent];
    return [{ pitch, stem: counting ? 'clickStart' : 'clickAlways', level, started: time, stopped: time + 0.08 }];
  },
  hit: ({ take, time, gain, chain }) => [{ file: '/piano/percusion.bin', take, stem: chain === 'shaker' ? 'shaker' : 'cajon', level: gain, started: time, stopped: null }],
};

/** El hilo de las cuentas, de mentira: anota lo que tendría que sonar en el contexto al que está unido. */
class FakeWorker {
  static all = [];
  banks = {};
  constructor() { FakeWorker.all.push(this); }
  terminate() { this.closed = true; }
  postMessage(order) {
    if (order.type === 'load') this.banks[order.bank] = order.samples;
    if (order.type === 'port') {
      this.context = order.port.peer.context;
      queueMicrotask(() => this.onmessage?.({ data: null }));
    }
    if (order.type === 'start') { this.drone = null; this.going = false; }
    if (order.type === 'go') { this.going = true; this.ready = this.context.sources.length; }
    if (order.type === 'event') this.play(order.event);
    if (order.type === 'health') {
      const seconds = this.context.currentTime - this.context.output.since;
      queueMicrotask(() => this.closed || this.onmessage?.({ data: { seconds, gaps: 0, gapSeconds: 0, load: 0.2, peakLoad: 0.3, lowest: 0.3 } }));
    }
  }
  play(event) {
    const { context } = this;
    const { type, id, time } = event;
    if (type === 'hold' && this.drone?.tonic !== event.tonic) {
      this.play({ type: 'release', time });
      context.sources.push((this.drone = { file: '/piano/fondo-', tonic: event.tonic, stem: 'pad', level: 0.57, started: time, stopped: null }));
    } else if (type === 'release' && this.drone) {
      this.drone.stopped = time + 4;
      this.drone = null;
    } else if (type === 'swell') context.swells.push([event.from, event.to]);
    else if (type === 'off') {
      const source = context.sources.find((source) => source.id === id);
      if (source.stopped === null || time < source.stopped) source.stopped = time + (source.midi ? 0.12 : 0);
    } else for (const source of SOUNDS[type]?.(event) ?? []) context.sources.push({ id, ...source });
  }
}
/** La salida, de mentira: anota los volúmenes. La de verdad se prueba en `audio-feeder.test.mjs`. */
class FakeOutput {
  gains = {};
  gates = [];
  open = false;
  constructor(context) {
    context.output = this;
    this.port = { postMessage: (message) => this.receive(message, context) };
  }
  connect() {}
  disconnect() {}
  receive({ type, port, stem, value, seconds, ...rest }, context) {
    if (type === 'port') port.context = context;
    if (type === 'gain') this.gains[stem] = value;
    if (type === 'gate') this.gates.push({ stem, open: rest.open, time: rest.frame / context.sampleRate });
    if (type === 'open') { this.open = true; this.since = context.currentTime; }
    if (type !== 'fade') return;
    this.open = false;
    for (const source of context.sources) source.stopped = Math.min(source.stopped ?? Infinity, context.currentTime + seconds * 1.25);
  }
}
class FakeChannel {
  port1 = {};
  port2 = { peer: this.port1 };
}

function browser(t, { files = async () => ({ ok: true }), resume = async (context) => { context.state = 'running'; }, worklet = async () => {} } = {}) {
  FakeWorker.all = [];
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const contexts = [];
  const asked = [];
  const session = { type: 'auto' };

  class FakeContext {
    state = 'suspended';
    sampleRate = 8000;
    currentTime = 10;
    sources = [];
    swells = [];
    destination = {};
    audioWorklet = { addModule: async (url) => { asked.worklets = (asked.worklets ?? 0) + 1; await worklet(url); } };
    constructor(options) { this.options = options; this.session = session.type; contexts.push(this); }
    async resume() { await resume(this); }
    async close() { this.change('closed'); }
    change(state) { this.state = state; this.onstatechange?.(); }
  }
  class FakeOffline {
    /** Cada archivo trae un silencio de 0,05 s antes del golpe, como lo que agrega un navegador al decodificar. */
    async decodeAudioData() { return { sampleRate: 1000, numberOfChannels: 1, getChannelData: () => Float32Array.from({ length: 80 }, (_, i) => (i < 50 ? 0 : 1)) }; }
  }
  const page = Object.assign(new EventTarget(), { hidden: false });
  const fakes = {
    navigator: { audioSession: session },
    document: page,
    AudioContext: FakeContext,
    OfflineAudioContext: FakeOffline,
    Worker: FakeWorker,
    AudioWorkletNode: FakeOutput,
    MessageChannel: FakeChannel,
    fetch: async (url) => {
      if (url.includes('engine-worklet')) return (asked.output = (asked.output ?? 0) + 1), { ok: true };
      asked.push(url);
      const { ok } = await files(url);
      return { ok, status: ok ? 200 : 404, arrayBuffer: async () => ({ slice: () => ({}) }) };
    },
  };
  const before = GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  for (const name of GLOBALS) Object.defineProperty(globalThis, name, { value: fakes[name], configurable: true, writable: true });
  const restore = () => {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  };

  return {
    restore, contexts, asked, session, page,
    get context() { return contexts.at(-1); },
    get workers() { return FakeWorker.all; },
    /** Deja pasar el tiempo, de a 10 ms. */
    run(seconds) {
      for (let i = 0; i < Math.round(seconds * 100); i++) {
        for (const context of contexts) if (context.state === 'running') context.currentTime += 0.01;
        t.mock.timers.tick(10);
      }
    },
    hide() { page.hidden = true; page.dispatchEvent(new Event('visibilitychange')); },
  };
}

const { chart } = parseChart(SONG);
const song = arrange(chart, 'C', chart.route, null);
/** Lo que está en el arreglo antes de la primera línea y no se escucha: solo se cuentan tres pulsos. */
const HIDDEN = song.bars.slice(0, song.bars.findIndex(({ entries }) => entries.length)).reduce((sum, { beats }) => sum + beats, 0) - 3;
const MIX = { pad: 6, click: 6, clickStart: true, clickAlways: false, cajon: false, shaker: false, percussion: 6, reverb: 'soft' };
const STATE = { key: 'D', bpm: 60, mix: MIX }; // a 60, un pulso es un segundo

function setup(t, options) {
  const web = browser(t, options);
  /** Cuánto llega de un sonido a la salida. */
  const reaches = ({ stem, level }) => (web.context.output.open ? level * web.context.output.gains[stem] : 0);
  const audible = (source) => reaches(source) > 0;
  const heard = { lines: [], counts: [], rests: [], starts: [], ends: 0, problems: [] };
  const now = () => web.context.currentTime;
  const band = createBand({
    onLine: (line) => heard.lines.push([line, now()]),
    onSung: (line, index, seconds) => (heard.sung ??= []).push([line, index, seconds, now()]),
    onChord: (line, index, seconds) => (heard.chords ??= []).push([line, index, seconds, now()]),
    onCount: (n) => heard.counts.push([n, now()]),
    onRest: (bars) => heard.rests.push([bars, now()]),
    onStart: () => heard.starts.push(now()),
    onEnd: () => heard.ends++,
    onProblem: (problem) => heard.problems.push(problem),
    onPercussion: (percussion) => (heard.percussion ??= []).push({ ...percussion, time: now() }),
    onHealth: (health) => (heard.health ??= []).push(health),
    onPercussionLoad: (status) => (heard.loads ??= []).push(status),
  });
  t.after(() => {
    band.close();
    web.restore();
  });
  return { web, band, heard, reaches, audible };
}

/** Deja que terminen las descargas de mentira. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await null;
};

const isClick = ({ pitch }) => Boolean(pitch);
const clicks = (context) => context.sources.filter(isClick);
const rounded = (times) => times.map((time) => Math.round(time * 100) / 100);
const isPad = ({ file }) => /pad-|fondo-/.test(file ?? '');
const isDrone = ({ file }) => file === '/piano/fondo-';
const isPiano = (source) => Boolean(source.file) && !isPad(source);
const FILES = ['C2', 'A2', 'C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4'];
const PADS = ['pad-55', 'pad-61', 'pad-67', 'pad-73', 'pad-79', 'pad-85', 'fondo-47', 'fondo-51', 'fondo-55'];
const midiOf = ({ midi }) => midi;
/** Las notas del piano que arrancan con un compás. */
const pianoAt = (context, time) =>
  [...new Set(context.sources.filter((s) => isPiano(s) && s.started >= time - 0.001 && s.started < time + 0.06).map(midiOf))].sort((a, b) => a - b);

// ------------------------------------------------------------
// Las notas
// ------------------------------------------------------------

const major = (root) => ({ root, steps: [0, 4, 7], bass: root });
const minor = (root) => ({ root, steps: [0, 3, 7], bass: root });

test('las voces son las notas del acorde, y se mueven lo menos posible', () => {
  let previous = null;
  for (const chord of [major(0), minor(9), major(5), major(7), minor(2), major(4), { root: 11, steps: [0, 3, 6], bass: 11 }, { root: 7, steps: [0, 5, 7], bass: 7 }, { root: 0, steps: [0, 0, 7], bass: 0 }]) {
    for (let tonic = 0; tonic < 12; tonic++) {
      const { bass, upper } = voicing(chord, tonic, previous);
      const notes = [...new Set(chord.steps.map((step) => (tonic + chord.root + step) % 12))];
      assert.equal(bass % 12, (tonic + chord.bass) % 12);
      assert.ok(bass >= 40 && bass < 52);
      assert.deepEqual([...new Set(upper.map((midi) => midi % 12))].sort(), notes.sort());
      assert.ok(upper[0] < upper[1] && upper[1] < upper[2]);
      assert.ok(upper[0] >= 54);
      if (previous) upper.forEach((midi, i) => assert.ok(Math.abs(midi - previous[i]) <= 7, `${previous} → ${upper}`));
      previous = upper;
    }
  }
});

test('el primer acorde y el que sigue suenan como en la maqueta', () => {
  assert.deepEqual(voicing(major(0), 2, null), { bass: 50, upper: [57, 62, 66] });
  assert.deepEqual(voicing(major(7), 2, [57, 62, 66]), { bass: 45, upper: [57, 61, 64] });
});

test('un acorde con otro bajo suena con ese bajo', () => {
  const { bass, upper } = voicing({ root: 0, steps: [0, 4, 7], bass: 4 }, 2, null);
  assert.equal(bass % 12, 6);
  assert.deepEqual(upper, voicing(major(0), 2, null).upper);
});

// ------------------------------------------------------------
// La banda
// ------------------------------------------------------------

test('desde el comienzo, si arranca cantada: tres golpes, sin compases de más, y el clic hasta entrar', async (t) => {
  const { band, web, heard, audible } = setup(t);
  await band.play(song, 0, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(14);

  const beats = clicks(web.context);
  assert.deepEqual(rounded(beats.map(({ started }) => started - start)).slice(0, 12), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(beats.slice(0, 9).map((click) => click.pitch === 1760), [0, 0, 0, 1, 0, 0, 0, 1, 0].map(Boolean));
  assert.deepEqual(beats.slice(0, 10).map(audible), [...Array(3).fill(true), ...Array(7).fill(false)]);

  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null]);
  heard.counts.forEach(([, time], i) => {
    const late = time - start - i;
    assert.ok(late >= -0.001 && late < 0.05, `${i}: ${late}`);
  });
});

test('«Metrónomo durante toda la canción» deja el clic, y los volúmenes cambian al instante', async (t) => {
  const { band, web, audible } = setup(t);
  await band.play(song, 0, { ...STATE, mix: { ...MIX, clickAlways: true } });
  web.run(10);
  assert.ok(clicks(web.context).every(audible));
  band.update({ mix: { ...MIX, clickAlways: false } });
  assert.deepEqual(clicks(web.context).slice(0, 10).map(audible), [...Array(3).fill(true), ...Array(7).fill(false)]);
  band.update({ mix: { ...MIX, clickStart: false } });
  assert.ok(!clicks(web.context).some(audible), 'los dos apagados: no suena nunca');
  band.update({ mix: { ...MIX, clickStart: false, clickAlways: true } });
  assert.deepEqual(clicks(web.context).slice(0, 10).map(audible), [...Array(3).fill(false), ...Array(7).fill(true)]);
  band.update({ mix: { ...MIX, click: 0, clickAlways: true } });
  assert.ok(!clicks(web.context).some(audible));

  // Los acordes del pad, y su fondo, que no para.
  const pads = web.context.sources.filter(isPad);
  assert.ok(pads.length > 10 && pads.every(audible));
  band.update({ mix: { ...MIX, pad: 0 } });
  assert.ok(!pads.some(audible));
  assert.ok(web.context.sources.filter(isPiano).every(audible));
});

test('de fábrica el piano queda por encima del pad y del metrónomo', async (t) => {
  const { band, web, reaches } = setup(t);
  await band.play(song, 0, STATE);
  web.run(5);
  const loudest = (sources) => Math.max(...sources.map(reaches));
  const piano = web.context.sources.filter(isPiano);
  const rest = web.context.sources.filter((source) => !isPiano(source));
  assert.ok(loudest(rest) < loudest(piano) / 2);
  // Los volúmenes de la maqueta: pad 0,4 y metrónomo 0,42.
  const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-9, `${value} ≠ ${expected}`);
  // En la cuenta de tres no cae ningún golpe fuerte: son los de 0,72.
  near(loudest(clicks(web.context)), 0.72 * 0.42);
  // La nota más fuerte de cada acorde del pad. 0,57 es lo que hay que bajar la muestra.
  near(loudest(rest.filter((source) => isPad(source) && !isDrone(source))), 0.9 * 0.57 * 0.4);
  band.update({ mix: { ...MIX, pad: 10, click: 10 } });
  near(loudest(clicks(web.context)), (10 / 6) ** 1.6 * 0.72 * 0.42);
});

test('desde una línea entra con la cuenta directa, tres pulsos antes: se ve, y no se oye', async (t) => {
  const { band, web, heard, audible } = setup(t);
  const bar = song.bars.findIndex(({ entries }) => entries.some(({ line }) => line === 4));
  const { beat } = song.bars[bar].entries.find(({ line }) => line === 4);
  await band.play(song, 4, STATE);
  assert.deepEqual(heard.lines.map(([line]) => line), [4], 'la línea se marca enseguida');
  const start = web.context.currentTime + 0.25;
  web.run(5);
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null]);
  assert.ok(!clicks(web.context).some(audible));
  assert.deepEqual(rounded(clicks(web.context).map(({ started }) => started - start)).slice(0, 3), [0, 1, 2]);
  band.update({ mix: { ...MIX, clickAlways: true } });
  assert.ok(clicks(web.context).every(audible), 'con el metrónomo en toda la canción, sí');
  assert.ok(Math.ceil(beat - 0.001) - beat < 1);
  // El acento sigue al compás de la canción, no a la cuenta.
  const total = song.bars.slice(0, bar).reduce((sum, { beats }) => sum + beats, 0) + Math.ceil(beat - 0.001) - 3;
  clicks(web.context).forEach(({ pitch }, i) => assert.equal(pitch === 1760, (total + i) % 4 === 0));
});

test('la marca pasa a cada línea medio pulso antes de que entre, también a tempo lento', async (t) => {
  for (const bpm of [45, 60, 112]) {
    await t.test(String(bpm), async (t) => {
      const { band, web, heard } = setup(t);
      await band.play(song, 0, { ...STATE, bpm });
      const start = web.context.currentTime + 0.25;
      const beat = 60 / bpm;
      web.run(60);
      let sum = -HIDDEN;
      const due = new Map();
      for (const { beats, entries } of song.bars) {
        for (const entry of entries) due.set(entry.line, start + (sum + entry.beat - 0.5) * beat);
        sum += beats;
      }
      assert.deepEqual(heard.lines.map(([line]) => line), heard.lines.map((_, i) => i));
      assert.ok(heard.lines.length > 4);
      for (const [line, time] of heard.lines.slice(1)) {
        assert.ok(time - due.get(line) >= -0.001 && time - due.get(line) < 0.06, `${line}: ${time - due.get(line)}`);
      }
    });
  }
});

test('el pad y el fondo son muestras que dan vueltas', async (t) => {
  const { band, web } = setup(t);
  await band.play(song, 0, STATE);
  web.run(20);
  const pads = web.context.sources.filter(isPad);
  assert.ok(pads.length > 10 && ['pad', 'drone'].every((bank) => [...web.workers[0].banks[bank].values()].every(({ rate, loop }) => loop[1] - loop[0] === 6 * rate)));
  const drones = pads.filter(isDrone);
  assert.equal(drones.length, 1, 'un solo fondo mientras no cambia el tono');
});

const played = (text) => {
  const { chart } = parseChart(text);
  return arrange(chart, 'C', chart.route, null);
};
const WITH_INTRO = '{orden: In C It C F}\n{Intro}\n[C] [G] [Am]\n{Coro}\n[C]Luz de [F]vida\n{Interludio}\n[F] [G]\n{Final}\n[C] [G]';

test('una parte sin letra dice cuántos compases faltan y cuenta antes de cantar', async (t) => {
  const { band, web, heard, audible } = setup(t);
  await band.play(played(WITH_INTRO), 0, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(16);
  assert.deepEqual(heard.lines.map(([line]) => line), [0, 1]);
  assert.deepEqual(heard.rests.map(([bars]) => bars), [3, 2, 1]);
  // La cuenta del comienzo, y otra antes de cantar.
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null, 3, 2, 1, null]);
  assert.deepEqual(rounded(heard.counts.map(([, time]) => time - start)).map(Math.round), [0, 1, 2, 3, 12, 13, 14, 15]);
  assert.equal(clicks(web.context).filter(audible).length, 3, 'el metrónomo, solo al comienzo');
});

test('entre dos coros también cuenta, y en el final no hay a qué entrar', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(played(WITH_INTRO), 2, STATE);
  web.run(30);
  assert.deepEqual(heard.lines.map(([line]) => line), [2, 3, 4]);
  assert.deepEqual(heard.rests.map(([bars]) => bars), [2, 1]);
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null, 3, 2, 1, null]);
});

/** Cuándo suena el piano (y no el pad ni el metrónomo), en segundos desde que empieza. */
const pianoTimes = (context, start) =>
  [...new Set(context.sources.filter(isPiano).map(({ started }) => Math.round(started - start)))].sort((a, b) => a - b);
const padTimes = (context, start) =>
  context.sources.filter(({ file }) => file === '/piano/pad-').map(({ started }) => Math.round(started - start));

test('al tocar una parte, en la cuenta van solo los golpes y el pad: el piano entra con la voz', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(played(WITH_INTRO), 1, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(5);
  assert.equal(pianoTimes(web.context, start)[0], 3);
  assert.equal(Math.min(...padTimes(web.context, start)), 0);
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null]);
});

test('si en esa parte el acorde va antes que la voz, el piano entra con el acorde', async (t) => {
  for (const [name, text, timing, first, lead] of [
    ['un acorde de 4', '{Verso}\n[C]Sol [G]mar\n{Coro}\n[F] [G]Luz [Am]vida', {}, 0, 4],
    ['uno de 2: antes se cuenta uno', '{Verso}\n[C]Sol [G]mar\n{Coro}\n[F] [G]Luz [Am]vida', { 2: 2 }, 1, 3],
    ['suelto, en el renglón de arriba', '{Verso}\n[C]Sol [G]mar\n{Coro}\n[F]\n[G]Luz [Am]vida', {}, 0, 4],
  ]) {
    await t.test(name, async (t) => {
      const { band, web, heard } = setup(t);
      const { chart } = parseChart(text);
      await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: timing }), 1, STATE);
      const start = web.context.currentTime + 0.25;
      web.run(6);
      assert.equal(pianoTimes(web.context, start)[0], first);
      const entered = heard.counts.find(([n]) => n === null)[1];
      assert.equal(Math.round(entered - start), lead);
    });
  }
});

test('si la letra se adelanta al acorde, el piano espera a su acorde', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(played('{Verso}\n[C]Sol [G]mar\n{Coro}\nY cuando [F]llega [G]luz'), 1, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(6);
  const entered = Math.round(heard.counts.find(([n]) => n === null)[1] - start);
  assert.equal(entered, 3);
  assert.ok(pianoTimes(web.context, start)[0] > entered);
  assert.ok(pianoTimes(web.context, start)[0] <= entered + 2);
});

test('una línea que entra al terminar el último acorde no deja la cuenta clavada', async (t) => {
  const { band, web, heard } = setup(t);
  const { chord } = song.bars[0];
  const bars = Array.from({ length: 5 }, () => ({ chord, beats: 4, entries: [] }));
  bars[4].entries.push({ line: 0, beat: 0 }, { line: 1, beat: 3.8 });
  await band.play({ signature: '', lines: [{ text: 'uno', part: null }, { text: 'dos', part: null }], bars }, 1, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(12);
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null]);
  assert.equal(pianoTimes(web.context, start)[0], 3);
  assert.equal(heard.ends, 1);
});

test('avisa cuando empieza a sonar de verdad, una vez por toque', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  const start = web.context.currentTime + 0.25;
  assert.equal(heard.starts.length, 0);
  web.run(1);
  assert.equal(heard.starts.length, 1);
  assert.ok(heard.starts[0] - start >= -0.001 && heard.starts[0] - start < 0.05);
  await band.play(song, 3, STATE);
  assert.equal(heard.starts.length, 1);
  web.run(2);
  assert.equal(heard.starts.length, 2);
});

test('la línea se marca cuando se escucha, no cuando se prepara', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  const start = web.context.currentTime + 0.25;
  web.context.outputLatency = 0.2;
  web.run(9);
  const [, time] = heard.counts.find(([n]) => n === null);
  assert.ok(time - (start + 3.2) >= -0.001 && time - (start + 3.2) < 0.05, String(time - start));
});

test('pide un cuarto de segundo de reserva, y al salir suelta el sonido', async (t) => {
  const { band, web } = setup(t);
  await band.play(song, 0, STATE);
  assert.equal(web.context.options.latencyHint, 0.25);
  web.run(1);
  band.close();
  t.mock.timers.tick(1000);
  assert.equal(web.context.state, 'closed');
});

test('se programa un compás por vez', async (t) => {
  const { band, web } = setup(t);
  await band.play(song, 0, STATE);
  web.run(2);
  assert.ok(web.context.sources.every(({ started }) => started < 13.24));
  web.run(1);
  assert.ok(web.context.sources.some(({ started }) => started >= 13.24));
  assert.ok(web.context.sources.every(({ started }) => started < 17.24));
});

test('cambiar el tono y el tempo vale desde el compás siguiente', async (t) => {
  const { band, web } = setup(t);
  await band.play(song, 0, STATE);
  web.run(4);
  const before = web.context.sources.length;
  band.update({ key: 'E', bpm: 120 });
  assert.equal(web.context.sources.length, before);
  web.run(5);
  assert.deepEqual(pianoAt(web.context, 13.25).map((midi) => midi % 12).sort((a, b) => a - b).filter((x, i, all) => x !== all[i - 1]), [2, 6, 9]);
  assert.deepEqual(pianoAt(web.context, 17.25).map((midi) => midi % 12).sort((a, b) => a - b).filter((x, i, all) => x !== all[i - 1]), [3, 6, 11]);
  assert.deepEqual(rounded(clicks(web.context).slice(0, 10).map(({ started }) => started)), [10.25, 11.25, 12.25, 13.25, 14.25, 15.25, 16.25, 17.25, 17.75, 18.25]);
  // El fondo de tónica y quinta también cambia: el anterior se corta y entra otro.
  const drones = web.context.sources.filter(isDrone);
  assert.deepEqual(rounded(drones.map(({ started }) => started)), [10.25, 17.25]);
  assert.ok(drones[0].stopped <= 21.3 && drones[1].stopped === null);
});

test('las notas del adorno son del acorde aunque tenga otro bajo', async (t) => {
  const { band, web } = setup(t);
  const slash = { root: 0, steps: [0, 4, 7], bass: 4 };
  const odd = { ...song, bars: song.bars.map((bar) => ({ ...bar, chord: slash })) };
  await band.play(odd, 0, STATE);
  web.run(3);
  for (const source of web.context.sources.filter(isPiano)) assert.ok([2, 6, 9].includes(midiOf(source) % 12), String(midiOf(source)));
});

test('tres toques seguidos mientras carga dejan uno solo, el último', async (t) => {
  const { band, web, heard } = setup(t);
  await Promise.all([band.play(song, 1, STATE), band.play(song, 2, STATE), band.play(song, 3, STATE)]);
  web.run(1);
  assert.equal(web.contexts.length, 1);
  assert.equal(web.asked.length, 19, 'cada nota se baja una sola vez');
  assert.deepEqual(heard.lines.map(([line]) => line), [3]);
  assert.deepEqual(rounded(clicks(web.context).map(({ started }) => started)).slice(0, 2), [10.25, 11.25]);
  assert.equal(heard.ends, 0);
});

test('tocar otra línea mientras suena corta lo anterior y espera un momento', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  web.run(3);
  const old = [...web.context.sources];
  const now = web.context.currentTime;
  await band.play(song, 3, STATE);
  assert.ok(old.every(({ stopped }) => stopped !== null && stopped <= now + 0.6));
  web.run(3);
  assert.equal(web.contexts.length, 1, 'sigue con el mismo contexto');
  const fresh = web.context.sources.slice(old.length);
  assert.ok(fresh.every(({ started }) => started >= now + 0.84));
  assert.equal(fresh.filter(isDrone).length, 1, 'el fondo vuelve a entrar');
  assert.deepEqual(heard.lines.map(([line]) => line), [0, 3]);
  assert.equal(heard.ends, 0);
});

for (const how of ['stop', 'close']) {
  test(`«${how}» baja el volumen en una décima y no deja nada sonando`, async (t) => {
    const { band, web, heard, audible } = setup(t);
    await band.play(song, 0, STATE);
    web.run(5);
    const context = web.context;
    const now = context.currentTime;
    const count = context.sources.length;
    band[how]();
    assert.ok(!context.sources.some(audible));
    web.run(0.1);
    assert.notEqual(context.state, 'closed', 'sin corte seco');
    assert.ok(context.sources.filter(({ started }) => started > 0).every(({ stopped }) => stopped <= now + 0.3));
    web.run(1);
    assert.equal(context.state, 'closed');
    assert.equal(context.sources.length, count);
    assert.equal(web.session.type, 'auto');
    assert.equal(heard.ends, 0);

    await band.play(song, 0, STATE);
    assert.equal(web.contexts.length, how === 'stop' ? 2 : 1);
  });

  test(`«${how}» mientras carga: no llega a sonar`, async (t) => {
    const { band, web, heard } = setup(t);
    const playing = band.play(song, 0, STATE);
    band[how]();
    await playing;
    web.run(1);
    assert.ok(web.contexts.every(({ state, sources }) => state === 'closed' && !sources.length));
    assert.deepEqual(heard, { lines: [], counts: [], rests: [], starts: [], ends: 0, problems: [] });
  });
}

test('parar mientras carga y volver a empezar suena', async (t) => {
  const { band, web, heard } = setup(t);
  const first = band.play(song, 0, STATE);
  band.stop();
  await Promise.all([first, band.play(song, 2, STATE)]);
  web.run(1);
  assert.deepEqual(heard.lines.map(([line]) => line), [2]);
  assert.deepEqual(heard.problems, []);
  assert.equal(web.context.state, 'running');
});

test('esconder la página, o una llamada, corta todo y avisa una sola vez', async (t) => {
  for (const cut of [(web) => web.hide(), (web) => web.context.change('interrupted'), (web) => web.context.change('suspended')]) {
    await t.test(String(cut), async (t) => {
      const { band, web, heard } = setup(t);
      await band.play(song, 0, STATE);
      web.run(1);
      cut(web);
      web.run(1);
      assert.equal(heard.ends, 1);
      assert.equal(web.context.state, 'closed');
      web.page.hidden = false;
      await band.play(song, 0, STATE);
      web.run(1);
      assert.equal(web.context.state, 'running');
      assert.equal(web.asked.length, 19, 'no baja las notas de nuevo');
    });
  }
});

test('al terminar la canción avisa, después de que se apagó el último acorde', async (t) => {
  const { band, web, heard } = setup(t);
  const beats = song.bars.reduce((sum, bar) => sum + bar.beats, -HIDDEN);
  await band.play(song, 0, STATE);
  web.run(0.25 + beats + 2);
  assert.equal(heard.ends, 0);
  web.run(1);
  assert.equal(heard.ends, 1);
  assert.equal(web.context.state, 'closed');
  assert.equal(heard.lines.length, song.lines.length);
});

test('una línea que entra en el último acorde también tiene su cuenta, y se esconde al entrar', async (t) => {
  const { band, web, heard, audible } = setup(t);
  const chord = song.bars[0].chord;
  const short = {
    signature: '',
    lines: [{ text: 'uno', part: null }, { text: 'dos', part: null }],
    bars: [...Array.from({ length: 5 }, () => ({ chord, beats: 4, entries: [] })), { chord, beats: 8, entries: [{ line: 1, beat: 4 }] }],
  };
  short.bars[2].entries.push({ line: 0, beat: 0 });
  await band.play(short, 1, STATE);
  web.run(5);
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null]);
  assert.equal(clicks(web.context).filter(audible).length, 0);
});

test('si una nota no se puede bajar, avisa y se puede reintentar', async (t) => {
  let ok = false;
  const { band, web, heard } = setup(t, { files: async (url) => ({ ok: ok || !url.includes('Fs3') }) });
  await band.play(song, 0, STATE);
  assert.deepEqual(heard.problems, ['load']);
  assert.equal(heard.ends, 0);
  web.run(1);
  assert.equal(web.context.state, 'closed');
  ok = true;
  await band.play(song, 0, STATE);
  web.run(1);
  assert.deepEqual(heard.problems, ['load']);
  assert.equal(web.context.state, 'running');
});

test('si el navegador no deja sonar, avisa: también si nunca contesta', async (t) => {
  for (const resume of [async () => {}, async () => { throw new Error('no'); }, () => new Promise(() => {})]) {
    await t.test(String(resume), async (t) => {
      const { band, web, heard } = setup(t, { resume });
      const playing = band.play(song, 0, STATE);
      for (let i = 0; i < 20; i++) { web.run(0.5); await Promise.resolve(); }
      await playing;
      assert.deepEqual(heard.problems, ['blocked']);
      web.run(1);
      assert.equal(web.context.state, 'closed');
    });
  }
});

test('si al navegador le falta algo, avisa en vez de quedarse esperando', async (t) => {
  const { band, web, heard } = setup(t);
  globalThis.AudioWorkletNode = undefined;
  await band.play(song, 0, STATE);
  globalThis.AudioContext = class { constructor() { throw new Error('no hay más'); } };
  await band.play(song, 0, STATE);
  assert.deepEqual(heard.problems, ['blocked', 'blocked']);
  assert.equal(web.session.type, 'auto');
});

test('en iPhone pide el parlante antes de abrir el sonido', async (t) => {
  const { band, web } = setup(t);
  await band.play(song, 0, STATE);
  assert.equal(web.context.session, 'playback');
});

test('el piano está en la app con su licencia', () => {
  for (const note of [...FILES, ...PADS]) assert.ok(existsSync(`public/piano/${note}.mp3`), note);
  assert.match(readFileSync('public/piano/LICENCIA.md', 'utf8'), /Alexander Holm/);
  assert.equal(existsSync('docs/duet/maquetas/piano'), false);
});

/** Un 6/8 a 30 negras: la corchea dura un segundo, como el pulso de las demás pruebas. */
const SIX = { ...STATE, bpm: 30 };

test('en 6/8 acentúa cada seis, más suave en el cuarto, y cuenta un compás', async (t) => {
  const { band, web, heard } = setup(t);
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[Am]Luz [F]mía [C]hoy');
  const six = arrange(chart, 'C', chart.route, { signature: '', beats: {}, meter: 6 });
  await band.play(six, 1, SIX);
  const start = web.context.currentTime + 0.25;
  web.run(8);
  assert.deepEqual(heard.counts.map(([n]) => n), ['listen', 3, 2, 1, null]);
  assert.deepEqual(clicks(web.context).slice(0, 6).map(({ pitch }) => pitch), [1760, 1175, 1175, 1480, 1175, 1175]);
  assert.equal(pianoTimes(web.context, start)[0], 6);
  // En la introducción, los compases que faltan son de seis.
  await band.play(six, 0, SIX);
  web.run(14);
  assert.deepEqual(heard.rests.map(([bars]) => bars), [2, 1]);
});

test('con la banda pareja, un acorde de varios compases se vuelve a marcar en cada compás', async (t) => {
  const { chart } = parseChart('{Verso}\n[C]Luz [F]mía [C]hoy [G]fin [C]ya');
  const timing = { signature: signatureOf(chart), beats: { 0: 9, 1: 3, 2: 12 }, meter: 6 };
  const cases = [
    // El acorde de nueve vuelve a marcar en el segundo compás, y el de doce, en el cuarto: no quedan compases callados.
    ['steady', Array.from({ length: 24 }, (_, beat) => beat)],
    // Sin la marca, todo sigue como estaba: suena una vez, dure lo que dure.
    [undefined, [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14, 15, 16, 17]],
  ];
  for (const [feel, beats] of cases) await t.test(feel ?? 'sin marca', async (t) => {
    const { band, web } = setup(t);
    await band.play(arrange(chart, 'C', chart.route, { ...timing, ...(feel && { feel }) }), 0, SIX);
    const start = web.context.currentTime + 0.25 + 6;
    web.run(30);
    assert.deepEqual(pianoTimes(web.context, start).filter((beat) => beat >= 0 && beat < 24), beats);
  });
});

/** Las notas del piano que empiezan en cada pulso, contadas desde `start`. */
const notesAt = (context, start, beat) =>
  context.sources.filter((source) => isPiano(source) && Math.round(source.started - start) === beat).length;

test('un riff con `over` suena encima del acompañamiento, y no en su lugar', async (t) => {
  const { chart } = parseChart('{Verso}\n[C]Luz [F]mía [C]hoy [G]fin [C]ya');
  const played = {};
  for (const over of [undefined, true]) await t.test(String(over), async (t) => {
    const { band, web } = setup(t);
    const riffs = [{ notes: [[8, 0.5, 14], [9, 1, 17], [10, 1, 17], [11, 1, 17]], at: [0], ...(over && { over }) }];
    const timing = { signature: signatureOf(chart), beats: { 0: 9, 1: 3 }, meter: 6, feel: 'steady', riffs };
    await band.play(arrange(chart, 'C', chart.route, timing), 0, SIX);
    const start = web.context.currentTime + 0.25 + 6;
    web.run(20);
    played[over] = Array.from({ length: 12 }, (_, beat) => notesAt(web.context, start, beat));
  });
  assert.deepEqual(played.undefined, [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  // Lo mismo de siempre, más las notas del riff.
  assert.deepEqual(played.true.slice(0, 3), played.true.slice(6, 8).concat(played.true[8] - 1));
  assert.ok(played.true.every((notes) => notes > 0));
});

test('con empuje, un riff con `over` también se suma al acompañamiento', async (t) => {
  const { band, web } = setup(t);
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía [G]hoy [C]fin');
  const riffs = [{ notes: [[2.5, 0.4, 12, 0.3]], at: [2], beats: 4, over: true }];
  await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, feel: 'drive', riffs }), 0, STATE);
  const start = web.context.currentTime + 0.25 + 3;
  web.run(24);
  const at = (beat) => pianoAt(web.context, start + beat);
  // Lo de siempre: el acorde cada dos pulsos y el bajo en cada corchea. En el «3 y», además, la nota del riff.
  assert.deepEqual([8, 8.5, 10, 10.5, 11].map((beat) => at(beat).length), [4, 1, 4, 2, 1]);
  assert.ok(web.context.sources.filter(isPad).some(({ started }) => Math.abs(started - start - 8) < 0.05), 'sigue el pad de los acordes largos');
});

test('con empuje, si el riff toca los acordes el pad los acompaña; si es una melodía, no', async (t) => {
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía [G]hoy [C]fin');
  const chord = [[0, 3.9, 0, 0.5], [0, 3.9, 4, 0.5], [0.02, 3.9, 7, 0.5]];
  const melody = [[0, 0.9, 0, 0.5], [1, 0.9, 4, 0.5], [2, 0.9, 7, 0.5]];
  for (const [name, notes, expected] of [['acordes', chord, true], ['melodía', melody, false]]) await t.test(name, async (t) => {
    const { band, web } = setup(t);
    await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, feel: 'drive', riffs: [{ notes, at: [2], beats: 4 }] }), 0, STATE);
    const start = web.context.currentTime + 0.25 + 3;
    web.run(24);
    assert.equal(web.context.sources.filter(isPad).some(({ started }) => Math.abs(started - start - 8) < 0.05), expected);
  });
});

test('avisa qué acorde escrito empieza a sonar, también en lo que no se canta y entrando por la mitad', async (t) => {
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía\n[G]hoy [C]fin');
  const song = arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: { 1: 2 } });
  for (const [line, expected] of [[0, ['0.0', '0.1', '1.0', '1.1', '2.0', '2.1']], [2, ['2.0', '2.1']]]) await t.test(`desde la ${line}`, async (t) => {
    const { band, web, heard } = setup(t);
    await band.play(song, line, STATE);
    web.run(40);
    assert.deepEqual(heard.chords.map(([line, index]) => `${line}.${index}`), expected);
  });
});

test('la fuerza de la banda cambia dónde dice la grabación, y con otro orden no se usa', async (t) => {
  const { chart } = parseChart('{Verso}\n[C]Luz [F]mía [C]hoy [G]fin [C]ya');
  const timing = { signature: signatureOf(chart), beats: {}, meter: 6, feel: 'steady', force: { route: chart.route.join(' '), from: [[0, 1], [6, 2], [12, 3]] } };
  const arrangement = arrange(chart, 'C', chart.route, timing);
  assert.deepEqual(arrangement.bars.slice(-5).map(({ force }) => force), [1, undefined, 3, 3, 3]);
  assert.ok(arrange(chart, 'C', [...chart.route, ...chart.route], timing).bars.every(({ force }) => force === undefined));
  const { band, web } = setup(t);
  await band.play(arrangement, 0, SIX);
  const start = web.context.currentTime + 0.25 + 6;
  web.run(26);
  const beats = (from) => Array.from({ length: 6 }, (_, i) => notesAt(web.context, start, from + i));
  // Suave: dos acordes por compás y nada más. Fuerte: el acorde entero en cada corchea.
  assert.deepEqual(beats(0).map(Boolean), [true, false, false, true, false, false]);
  assert.ok(beats(6).slice(1, 3).every((notes) => notes === 1));
  assert.ok(beats(12).every((notes) => notes >= 3));
});

test('donde la banda casi no toca, el piano da un acorde por compás y más suave, también en las que empujan', async (t) => {
  const { chart } = parseChart('{Verso}\n[C]Luz [F]mía [C]hoy [G]fin [C]ya');
  for (const feel of ['steady', 'drive']) await t.test(feel, async (t) => {
    const timing = { signature: signatureOf(chart), beats: {}, feel, force: { route: chart.route.join(' '), from: [[0, 0], [8, 3]] } };
    const arrangement = arrange(chart, 'C', chart.route, timing);
    assert.deepEqual(arrangement.bars.slice(-5).map(({ force }) => force), [0, 0, 3, 3, 3]);
    const { band, web } = setup(t);
    await band.play(arrangement, 0, STATE);
    const pulse = 60 / STATE.bpm;
    const start = web.context.currentTime + 0.25 + 3 * pulse; // la cuenta del comienzo son tres
    web.run(40);
    const at = (beat) => notesAt(web.context, start, beat * pulse);
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((beat) => at(beat) > 0), [true, false, false, false, true, false, false, false]);
    assert.ok([8, 10].every((beat) => at(beat) > 0), 'después toca como siempre');
  });
});

test('una parte que arranca en la mitad del compás no corre el acento', async (t) => {
  const { chart } = parseChart('{Verso}\n[C]Luz [F]mía\n{Coro}\n[C]Hoy [G]fin [C]ya');
  const timing = { signature: signatureOf(chart), beats: { 1: 3, 2: 3 }, meter: 6 };
  const strong = {};
  for (const [name, half, line] of [['seguida', [2], 0], ['sin la marca', undefined, 0], ['desde esa parte', [2], 1]]) await t.test(name, async (t) => {
    const { band, web } = setup(t);
    await band.play(arrange(chart, 'C', chart.route, { ...timing, ...(half && { half }) }), line, SIX);
    const start = web.context.currentTime + 0.25;
    web.run(26);
    strong[name] = clicks(web.context).filter(({ pitch }) => pitch === 1760).map(({ started }) => Math.round(started - start));
  });
  // Seis de cuenta, seis del primer acorde, y el coro entra tres después: el acento sigue de seis en seis.
  assert.deepEqual(strong.seguida.slice(0, 4), [0, 6, 12, 18]);
  assert.deepEqual(strong['sin la marca'].slice(0, 4), [0, 6, 12, 15]);
  // Empezando por ahí, la cuenta termina en la mitad del compás y el acento cae tres pulsos después de entrar.
  assert.deepEqual(strong['desde esa parte'].slice(0, 2), [3, 9]);
});

test('al empezar suenan solo el metrónomo y el pad; el piano entra en el primer acorde de la introducción', async (t) => {
  for (const meter of [undefined, 6]) await t.test(String(meter ?? 4), async (t) => {
    const { band, web, heard, audible } = setup(t);
    const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[Am]Luz [F]mía [C]hoy');
    await band.play(arrange(chart, 'C', chart.route, { signature: '', beats: {}, meter }), 0, meter === 6 ? SIX : STATE);
    const start = web.context.currentTime + 0.25;
    const lead = meter === 6 ? 6 : 3;
    web.run(lead + 2);
    const pad = web.context.sources.filter((source) => isPad(source)).map(({ started }) => started - start);
    assert.ok(Math.min(...pad) < 0.01);
    assert.equal(pianoTimes(web.context, start)[0], lead);
    assert.equal(clicks(web.context).filter(audible).length, lead);
    assert.deepEqual(heard.lines.map(([line]) => line), [0]);
    assert.deepEqual(heard.counts.map(([n]) => n).slice(-4), [3, 2, 1, null]);
    // Apenas entra la introducción dice cuánto falta para cantar.
    assert.equal(heard.rests[0][0], 2);
    assert.ok(Math.abs(heard.rests[0][1] - start - lead) < 0.05);
  });
});

test('si la voz entra en medio de un compás, desde el comienzo dice cuánto falta', async (t) => {
  const { band, web, heard } = setup(t);
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[Am]Luz [F]mía [C]hoy');
  await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, voice: { 2: -2 } }), 0, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(16);
  assert.deepEqual(heard.rests.map(([bars, time]) => [bars, Math.round(time - start)]), [[2, 3], [2, 5], [1, 9]]);
  assert.deepEqual(rounded(heard.counts.map(([, time]) => time - start)).map(Math.round), [0, 1, 2, 3, 10, 11, 12, 13]);
});

test('un riff de la grabación se toca nota por nota, y lo demás empuja en corcheas', async (t) => {
  const { band, web } = setup(t);
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía [G]hoy [C]fin');
  const riffs = [{ notes: [[0, 0.5, 0], [1.5, 0.5, -5], [4, 0.5, 3]], at: [0] }];
  const arrangement = arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, feel: 'drive', riffs });
  assert.deepEqual(arrangement.bars.slice(-6).map(({ riff }) => riff), [[[0, 0.5, 0], [1.5, 0.5, -5]], [[0, 0.5, 3]], undefined, undefined, undefined, undefined]);
  await band.play(arrangement, 0, STATE); // en re, a un pulso por segundo
  const start = web.context.currentTime + 0.25 + 3;
  web.run(24);
  const at = (beat) => pianoAt(web.context, start + beat);
  assert.deepEqual([-3, 0, 0.5, 1.5, 2, 4, 5].map(at), [[], [50], [], [45], [], [53], []]);
  // El verso, en fa (sol en re): el bajo en cada corchea y el acorde sostenido, cada dos pulsos.
  for (const beat of [8, 10]) assert.equal(at(beat).length, 4);
  for (const beat of [8.5, 9, 9.5, 11.5]) assert.deepEqual(at(beat), [43]);
  // El último acorde queda sonando solo.
  assert.ok(at(20).length > 1);
  assert.deepEqual(at(20.5), []);
});

test('en un corte de la banda no queda el pad de fondo, y el metrónomo no aparece solo', async (t) => {
  const { band, web, audible } = setup(t);
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía [G]hoy [C]fin');
  const riffs = [{ notes: [[0, 0.5, 0], [0.5, 1, 0, 0.7]], beats: 8, at: [0] }];
  const arrangement = arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, feel: 'drive', riffs });
  assert.deepEqual(arrangement.bars.slice(-6, -4).map(({ riff }) => riff), [[[0, 0.5, 0], [0.5, 1, 0, 0.7]], []]);
  await band.play(arrangement, 0, STATE);
  const start = web.context.currentTime + 0.25 + 3;
  web.run(18);
  const between = (sources, from, to) => sources.filter(({ started }) => started >= start + from - 0.01 && started < start + to - 0.01);
  const pads = web.context.sources.filter(isPad);
  assert.ok(between(pads, -3, 0).length > 1, 'en la cuenta hay pad');
  assert.equal(between(pads, 0, 8).length, 0);
  assert.ok(between(pads, 8, 9).length > 1, 'vuelve con los acordes largos');
  assert.ok(pads.filter(({ started }) => started < start).every(({ stopped }) => stopped < start + 8));
  assert.deepEqual(pianoAt(web.context, start + 4), []);
  const heard = clicks(web.context).filter(audible).map(({ started }) => Math.round(started - start));
  assert.deepEqual([...new Set(heard)], [-3, -2, -1]);
});

test('si en la grabación es un órgano, toca con ese sonido y corta al soltar la tecla', async (t) => {
  const { chart } = parseChart('{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía [G]hoy [C]fin');
  const timing = { signature: signatureOf(chart), beats: {}, feel: 'steady', riffs: [{ notes: [[0, 0.5, 0]], at: [0] }] };
  const { band, web } = setup(t);
  const isOrgan = ({ file }) => file === '/piano/organo-';
  await band.play(arrange(chart, 'C', chart.route, timing), 0, STATE);
  assert.ok(!web.asked.some((url) => url.includes('organo')), 'las demás canciones no lo bajan');
  await band.play(arrange(chart, 'C', chart.route, { ...timing, sound: 'organ' }), 0, STATE);
  const from = web.context.currentTime;
  const start = from + 0.4 + 0.2 + 3;
  web.run(12);
  const files = web.asked.filter((url) => url.includes('organo'));
  assert.equal(files.length, 9);
  for (const url of files) assert.ok(existsSync(`public${url}`), url);
  const keys = web.context.sources.filter((source) => source.started > from + 2 && isPiano(source));
  assert.ok(keys.length > 4 && keys.every(isOrgan), 'ni una nota de piano');
  const first = keys.reduce((a, b) => (b.started < a.started ? b : a));
  assert.ok(Math.abs(first.started - start) < 0.5);
  assert.ok([...web.workers[0].banks.organ.values()].every(({ loop }) => loop));
  assert.ok(Math.abs(first.stopped - first.started - 0.62) < 0.01, 'medio pulso y se calla');
  band.stop();
});

test('el órgano sostiene el acorde y no suelta las notas que siguen en el próximo', async (t) => {
  // do dura dos compases escritos; de do a la menor quedan do y mi.
  const { chart } = parseChart('{Verso}\n[C]Luz [C]mía [Am]hoy [G]fin [C]ya');
  const { band, web } = setup(t);
  await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, feel: 'steady', sound: 'organ' }), 0, { ...STATE, key: 'C' });
  web.run(24);
  const keys = web.context.sources
    .filter(({ file }) => file === '/piano/organo-')
    .map(({ midi, started, stopped }) => ({
      midi,
      started,
      long: Math.round(stopped - started),
    }));
  const from = Math.min(...keys.map(({ started }) => started));
  const at = (beat) => keys.filter(({ started }) => Math.abs(started - from - beat) < 0.05);
  // Nada suena entre un acorde y otro.
  assert.ok(keys.every(({ started }) => Math.abs((started - from) / 4 - Math.round((started - from) / 4)) < 0.02));
  // El segundo do no aprieta nada, y en la menor siguen sonando el do y el mi de antes.
  assert.equal(at(4).length, 0);
  const kept = at(0).filter(({ long }) => long === 12).map(({ midi }) => midi % 12);
  assert.deepEqual([...new Set(kept)].sort((a, b) => a - b), [0, 4]);
  assert.ok(at(0).every(({ long }) => long >= 8));
  assert.ok(at(8).length > 0 && at(8).every(({ midi }) => midi % 12 === 9));
});

test('si cambia el tono, el órgano suelta lo que tenía apretado', async (t) => {
  const { chart } = parseChart('{Verso}\n[C]Luz [C]mía [C]hoy [C]fin [C]ya');
  const { band, web } = setup(t);
  await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, feel: 'steady', sound: 'organ' }), 0, { ...STATE, key: 'C' });
  web.run(6);
  band.update({ key: 'D' });
  web.run(12);
  const long = web.context.sources.filter(({ file, started }) => file === '/piano/organo-' && started < 15).map(({ started, stopped }) => stopped - started);
  assert.ok(long.length >= 4 && long.every((seconds) => seconds < 9), String(long));
});

test('dos partes seguidas de música cuentan cada una hasta uno, y el 3, 2, 1 va solo antes de cantar', async (t) => {
  const { chart } = parseChart('{Entrada}\n[C] [G]\n{Intro}\n[C] [G]\n{Verso}\n[F]Luz [C]mía');
  const { band, web, heard } = setup(t);
  await band.play(arrange(chart, 'C', chart.route, null), 0, STATE);
  const start = web.context.currentTime + 0.25;
  web.run(24);
  assert.deepEqual(heard.lines.map(([line]) => line), [0, 1, 2]);
  assert.deepEqual(heard.rests.map(([bars, time]) => [bars, Math.round(time - start)]), [[2, 3], [1, 7], [2, 11], [1, 15]]);
  assert.deepEqual(heard.counts.map(([n]) => n), [3, 2, 1, null, 3, 2, 1, null]);
  assert.equal(Math.round(heard.counts.at(-1)[1] - start), 19);
});

test('el órgano entra suave y crece hasta el final de la parte que lo pide', async (t) => {
  const { chart } = parseChart('{Entrada}\n[C] [G]\n{Verso}\n[F]Luz [C]mía [G]hoy');
  const timing = { signature: signatureOf(chart), beats: {}, feel: 'steady', sound: 'organ', rise: [[0, 1]] };
  const arrangement = arrange(chart, 'C', chart.route, timing);
  assert.deepEqual(arrangement.bars.slice(-5).map(({ rise }) => rise), [[0, 0.5], [0.5, 1], undefined, undefined, undefined]);
  const { band, web } = setup(t);
  await band.play(arrangement, 0, STATE);
  web.run(16);
  assert.deepEqual(web.context.swells.filter(([from, to]) => from !== to), [[0, 0.5], [0.5, 1]]);
  assert.deepEqual(web.context.swells.at(-1), [1, 1], 'termina como siempre');
});

test('avisa cada sílaba cuando se la canta, con lo que dura', async (t) => {
  const { web, band, heard } = setup(t);
  const words = { route: chart.route.join(' '), lines: { 0: [0, 0.5, 1, 6, 1, 3.25] } };
  await band.play(arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, words }), 0, STATE);
  web.run(12);
  const [first, second] = heard.sung;
  assert.deepEqual([first.slice(0, 3), second.slice(0, 3)], [[0, 0, 0.5], [0, 1, 2.25]]);
  assert.ok(Math.abs(second[3] - first[3] - 0.5) < 0.05);
  // Tres pulsos de cuenta y la voz medio pulso después de su acorde.
  assert.ok(Math.abs(first[3] - heard.starts[0] - 3.5) < 0.06, String(first[3] - heard.starts[0]));
});

// ------------------------------------------------------------
// El cajón y el shaker
// ------------------------------------------------------------

const BOTH = { ...MIX, cajon: true, shaker: true };
const ON = { ...STATE, mix: BOTH };
const isHit = ({ file }) => file === '/piano/percusion.bin';
const total = (bars) => bars.reduce((sum, { beats }) => sum + beats, 0);

/** Los golpes que se llegaron a tocar: a qué hora caen, que no es cuando arrancan. */
const hitsOf = (context) =>
  context.sources
    .filter((source) => isHit(source) && !(source.stopped !== null && source.stopped <= source.started))
    .map((source) => ({ ...RECORDED[source.take], source, time: source.started + RECORDED[source.take].ataque }))
    .sort((a, b) => a.time - b.time);

/** En qué pulso cae una hora, contando con el metrónomo, que da uno por pulso: vale también si cambió el tempo. */
function pulseAt(times, time) {
  const i = Math.max(0, Math.min(times.length - 2, times.findLastIndex((at) => at <= time + 1e-6)));
  return i + (time - times[i]) / (times[i + 1] - times[i]);
}
const beatsOfHits = (context) => {
  const times = clicks(context).map(({ started }) => started);
  return hitsOf(context).map(({ kind, time }) => [kind, pulseAt(times, time)]);
};

/** Lo que tiene que sonar en la canción entera, en pulsos desde el comienzo del arreglo. A 60, un segundo es un pulso. */
function wanted(arrangement, bpm, on = { cajon: true, shaker: true }) {
  const { rhythm, pace } = rhythmOf(bpm, arrangement.feel, arrangement.quick);
  return measuresOf(arrangement, arrangement.rhythm ?? rhythm, pace).flatMap((measure) =>
    hitsIn(measure, 60 / (pace === 'half' ? 2 : 1), on).map((hit) => ({ ...hit, from: measure.from, beat: measure.from + (hit.step * measureBeats(pace)) / 16 + hit.shift })),
  );
}
const ordered = (hits) => hits.toSorted((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]);
/** Los mismos golpes, en los mismos pulsos. */
function sameBeats(hits, expected, what = '') {
  assert.equal(hits.length, expected.length, what);
  const sorted = ordered(expected);
  ordered(hits).forEach(([kind, beat], i) => assert.ok(kind === sorted[i][0] && Math.abs(beat - sorted[i][1]) < 0.001, `${what} ${kind} ${beat}: se esperaba ${sorted[i]}`));
}

test('apagados, no se baja nada y no suena nada de más', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  web.run(20);
  const before = web.context.sources.length;
  await band.play(song, 0, STATE, 70);
  band.stop();
  web.run(1);
  await band.play(song, 0, STATE, 70);
  web.run(20);
  assert.equal(web.context.sources.length, before);
  assert.equal(web.workers[0].banks.kit, undefined);
  assert.ok(!web.asked.some((url) => url.includes('percusion')));
  assert.equal(heard.loads, undefined);
});

test('en toda la canción caen donde dice la frase, pegados al piano, y no en la cuenta', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(120);
  assert.equal(heard.ends, 1);
  const hits = hitsOf(web.contexts[0]);
  assert.ok(hits.length > 200);
  assert.ok(hits[0].time >= start + 3 - 0.05, 'en la cuenta no suena');
  const expected = wanted(song, 70).map(({ kind, beat }) => [kind, beat]);
  sameBeats(hits.map(({ kind, time }) => [kind, time - start + HIDDEN]), expected);
  // Sin el silencio que agrega el navegador: 0,05 s en estos archivos.
  for (const { source, umbral } of hits) assert.equal(web.workers[0].banks.kit.get(source.take).left.length, 80 - Math.round((0.05 - umbral) * 1000));
});

test('desde cualquier línea, los golpes caen en los mismos pulsos que en la canción entera', async (t) => {
  const { band, web } = setup(t);
  for (let line = 1; line < song.lines.length; line++) {
    await band.play(song, line, ON, 70);
    await settle();
    web.run(140);
    const context = web.contexts.at(-1);
    // El final no cambia según desde dónde se entre: el último acorde, que va sin metrónomo, es la referencia.
    const top = entrance(song, line).arrangement;
    const last = Math.max(...clicks(context).map(({ started }) => started)) + 1;
    const hits = hitsOf(context).map(({ kind, time }) => [kind, time - last + total(song.bars) - song.bars.at(-1).beats]);
    assert.ok(hits.length > 10, `línea ${line}`);
    const from = total(song.bars) - total(top.bars) + total(top.bars.slice(0, top.bars.findIndex(({ quiet }) => !quiet)));
    // Desde donde entra la banda no falta ninguno.
    sameBeats(hits, wanted(song, 70).filter(({ beat, shift }) => beat - shift >= from - 1e-6).map(({ kind, beat }) => [kind, beat]), `línea ${line}`);
  }
});

test('una rápida ya revisada lleva la percusión a tempo con el piano', async (t) => {
  const { band, web } = setup(t);
  await band.play({ ...LONG, quick: true }, 0, ON, 140);
  await settle();
  web.run(60);
  const half = wanted(LONG, 140);
  const quick = wanted({ ...LONG, quick: true }, 140);
  assert.notEqual(quick.length, half.length);
  assert.equal(web.contexts[0].sources.filter(isHit).length, quick.length);
});

test('entrando por la mitad de un compás, solo suenan los golpes que faltan', async (t) => {
  const { chart } = parseChart('{Coro}\n[C]Luz [G]sol\n[F]Canto [C]hoy [G]más');
  const split = arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: { 1: 2 } });
  const { band, web } = setup(t);
  await band.play(split, 1, ON, 70);
  await settle();
  web.run(40);
  const top = entrance(split, 1).arrangement;
  const from = total(split.bars) - total(top.bars) + total(top.bars.slice(0, top.bars.findIndex(({ quiet }) => !quiet)));
  const expected = wanted(split, 70);
  assert.ok(expected.some((hit) => hit.from < from && hit.beat - hit.shift < from) && expected.some((hit) => hit.from < from && hit.beat - hit.shift > from), 'la línea entra con un compás empezado');
  assert.equal(web.contexts[0].sources.filter(isHit).length, expected.filter(({ beat, shift }) => beat - shift >= from - 1e-6).length);
});

/** Un coro de un solo acorde larguísimo. */
const LONG = (() => {
  const { chart } = parseChart('{Verso}\n[C]Luz\n{Coro}\n[G]Canto [C]hoy [F]más');
  return arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: { 1: 32 } });
})();

test('«Callar» y «Que vuelva» valen desde el compás siguiente, aunque el acorde dure treinta y dos pulsos', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(LONG, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25; // tres de cuenta, el verso de cuatro, y el coro desde el 7
  const between = (from, to) => hitsOf(web.contexts[0]).filter(({ time }) => time > start + from - 0.06 && time < start + to - 0.06).length;
  web.run(0.25 + 7 + 5);
  const ahead = web.contexts[0].sources.filter(isHit).map(({ started }) => started);
  assert.ok(Math.max(...ahead) < web.context.currentTime + 1, 'no se programa el acorde entero');
  band.mute(true);
  web.run(5);
  assert.ok(between(11, 15) > 5, 'el compás que sonaba termina');
  assert.equal(between(15, 19), 0, 'el siguiente calla');
  band.mute(false);
  web.run(30);
  assert.equal(between(15, 19), 0);
  assert.ok(between(19, 23) > 5, 'y vuelve en el que sigue');
  const said = heard.percussion.map(({ part, muted, time }) => [part, muted, Math.round(time - start)]);
  assert.deepEqual(said.slice(0, 6), [['Verso', false, 3], ['Coro', false, 7], ['Coro', false, 11], ['Coro', true, 15], ['Coro', false, 19], ['Coro', false, 23]]);
  band.stop();
  band.mute(true); // parada no hay nada que callar
  await band.play(LONG, 0, ON, 70);
  web.run(5);
  assert.equal(heard.percussion.at(-1).muted, false);
});

test('si se la calla justo antes de cambiar de compás, lo ya programado no suena', async (t) => {
  const { band, web } = setup(t);
  await band.play(LONG, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(0.25 + 11 - 0.2);
  assert.ok(hitsOf(web.contexts[0]).some(({ time }) => time > start + 10.9), 'ya estaba programado');
  band.mute(true);
  web.run(3);
  assert.ok(!hitsOf(web.contexts[0]).some(({ time }) => time > start + 10.95));
});

test('prender uno solo, o apagarlo, entra en el compás siguiente; el volumen, al instante', async (t) => {
  const { band, web, heard, reaches } = setup(t);
  await band.play(LONG, 0, { ...STATE, mix: { ...MIX, cajon: true } }, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  const shaking = ({ kind }) => 'SZF'.includes(kind);
  web.run(0.25 + 8);
  band.update({ mix: BOTH });
  web.run(8);
  band.update({ mix: { ...BOTH, cajon: false } });
  web.run(8);
  const hits = hitsOf(web.contexts[0]);
  const shaker = hits.filter(shaking).map(({ time }) => time - start);
  assert.ok(shaker[0] > 11 - 0.06 && shaker[0] < 12, String(shaker[0]));
  assert.ok(hits.filter((hit) => !shaking(hit)).every(({ time }) => time - start < 19 - 0.03));
  assert.deepEqual(heard.percussion.map(({ cajon, shaker }) => `${cajon} ${shaker}`), ['true false', 'true false', 'true true', 'true true', 'false true', 'false true']);
  const { source } = hits.at(-1);
  assert.ok(reaches(source) > 0);
  band.update({ mix: { ...BOTH, cajon: false, percussion: 0 } });
  assert.equal(reaches(source), 0);
});

test('prendida con la canción sonando, entra en el compás siguiente a estar lista', async (t) => {
  let arrive;
  const { band, web, heard } = setup(t, { files: (url) => (url.includes('percusion') ? new Promise((resolve) => (arrive = () => resolve({ ok: true }))) : Promise.resolve({ ok: true })) });
  await band.play(LONG, 0, STATE, 70);
  const start = web.context.currentTime + 0.25;
  web.run(8);
  band.update({ mix: BOTH });
  assert.deepEqual(heard.loads, ['loading']);
  web.run(5);
  assert.equal(hitsOf(web.context).length, 0);
  arrive();
  await settle();
  assert.deepEqual(heard.loads, ['loading', 'ready']);
  web.run(5);
  assert.ok(Math.abs(hitsOf(web.context)[0].time - start - 15) < 0.06);
});

test('si cambia el tempo a mitad de camino, la percusión sigue junto al piano', async (t) => {
  const { band, web } = setup(t);
  await band.play(LONG, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(5);
  band.update({ bpm: 90 }); // vale desde el coro, un solo acorde de 32
  web.run(24);
  const times = clicks(web.contexts[0]).map(({ started }) => started);
  assert.ok(Math.abs(times[8] - times[7] - 60 / 90) < 1e-6);
  // El golpe grave que abre cada compás cae sobre su pulso, en segundos y no en pulsos.
  const low = hitsOf(web.contexts[0]).filter(({ kind }) => kind === 'G').map(({ time }) => time);
  for (const beat of [3, 7, 11, 15, 19, 23, 27, 31]) assert.ok(low.some((time) => Math.abs(time - times[beat]) < 0.04), `pulso ${beat}`);
  assert.equal(start, times[0]);
  assert.ok(beatsOfHits(web.contexts[0]).every(([, beat]) => beat > 2.9));
});

test('en 6/8, sin tempo o en la vuelta de acordes no hay percusión ni se la baja', async (t) => {
  const { band, web } = setup(t);
  const six = arrange(chart, 'C', chart.route, { signature: signatureOf(chart), beats: {}, meter: 6 });
  for (const [what, original] of [[six, 70], [song, undefined], [practice(false), 70]]) {
    await band.play(what, 0, ON, original);
    await settle();
    web.run(12);
  }
  assert.ok(!web.context.sources.some(isHit));
  assert.ok(!web.asked.some((url) => url.includes('percusion')));
});

test('el metrónomo suena igual con percusión que sin ella', async (t) => {
  const { band, web, audible } = setup(t);
  const heardClicks = async (state) => {
    await band.play(song, 0, state, 70);
    await settle();
    const start = web.context.currentTime + 0.25;
    web.run(20);
    const all = clicks(web.context).map((click) => [Math.round((click.started - start) * 100), audible(click)]);
    band.stop();
    web.run(1);
    return all;
  };
  for (const click of [{}, { clickAlways: true }, { clickStart: false }])
    assert.deepEqual(await heardClicks({ ...ON, mix: { ...BOTH, ...click } }), await heardClicks({ ...STATE, mix: { ...MIX, ...click } }));
});

test('si no se puede bajar, el piano sigue igual y se puede probar de nuevo; ya bajada, suena sin internet', async (t) => {
  let online = false;
  let piano = true;
  const { band, web, heard } = setup(t, { files: async (url) => ({ ok: url.includes('percusion') ? online : piano }) });
  await band.play(LONG, 0, ON, 70);
  await settle();
  web.run(6);
  assert.deepEqual([heard.loads, heard.problems, heard.starts.length], [['loading', 'failed'], [], 1]);
  assert.ok(web.context.sources.some(isPiano) && !web.context.sources.some(isHit));
  online = true;
  band.loadPercussion();
  await settle();
  web.run(5);
  assert.ok(web.context.sources.some(isHit));
  online = piano = false;
  band.stop();
  web.run(1);
  await band.play(LONG, 0, ON, 70);
  web.run(5);
  assert.ok(web.context.sources.some(isHit));
  assert.equal(web.asked.filter((url) => url.includes('percusion')).length, 2);
});

test('la reverb de la percusión se elige al instante, y con «Sin» no se oye', async (t) => {
  const { band, web } = setup(t);
  await band.play(LONG, 0, { ...ON, mix: { ...BOTH, reverb: 'off' } }, 70);
  await settle();
  web.run(6);
  const { gains } = web.context.output;
  assert.deepEqual([gains.cajonRoom, gains.shakerRoom], [0, 0]);
  band.update({ mix: { ...BOTH, reverb: 'soft' } });
  const soft = gains.cajonRoom;
  band.update({ mix: { ...BOTH, reverb: 'more' } });
  assert.ok(soft > 0 && Math.abs(gains.cajonRoom - soft * 2) < 1e-9);
});

test('al callar a último momento, tapa lo ya calculado desde ese compás; al volver, lo destapa', async (t) => {
  const { band, web } = setup(t);
  await band.play(LONG, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(0.25 + 11 - 0.2);
  const { gates } = web.context.output;
  gates.length = 0;
  band.mute(true);
  for (const stem of ['cajon', 'shaker']) {
    const [close, open] = gates.filter((gate) => gate.stem === stem);
    assert.ok(!close.open && Math.abs(close.time - start - 11) < 0.05, String(close.time - start));
    assert.ok(open.open && open.time > close.time + 1);
  }
  gates.length = 0;
  const now = web.context.currentTime;
  band.mute(false);
  assert.deepEqual(gates.map(({ open }) => open), [true, true]);
  // Lo que ya estaba calculado sigue tapado: vuelve en el compás del 15.
  assert.ok(gates.every(({ time }) => time > now + 0.5));
  web.run(6);
  const times = hitsOf(web.contexts[0]).map(({ time }) => time - start);
  assert.ok(!times.some((time) => time > 10.95 && time < 14.9) && times.some((time) => time > 14.9));
});

test('apagar uno a último momento no corta al otro', async (t) => {
  const { band, web } = setup(t);
  await band.play(LONG, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(0.25 + 11 - 0.2);
  band.update({ mix: { ...BOTH, cajon: false } });
  web.run(6);
  const after = hitsOf(web.contexts[0]).filter(({ time }) => time > start + 10.95);
  assert.ok(after.every(({ kind }) => 'SZF'.includes(kind)));
  assert.ok(after.some(({ time }) => time < start + 11.6) && after.some(({ time }) => time > start + 15));
});

// ------------------------------------------------------------
// El hilo que hace las cuentas
// ------------------------------------------------------------

test('al abrir la pantalla ya se baja el motor, para poder tocar después sin internet', async (t) => {
  const { band, web } = setup(t);
  assert.equal(web.workers.length, 1);
  assert.equal(web.asked.output, 1);
  assert.equal(web.asked.length, 0, 'las grabaciones, recién al tocar');
  band.close();
  assert.ok(web.workers[0].closed);
});

test('empieza a calcular con las primeras notas ya pedidas', async (t) => {
  const { band, web } = setup(t);
  await band.play(song, 0, STATE);
  assert.ok(web.workers[0].going && web.workers[0].ready > 0);
});

test('sin internet y sin el motor guardado, dice que no se pudo bajar; con internet, suena', async (t) => {
  const { band, web, heard } = setup(t);
  navigator.onLine = false;
  web.workers[0].onerror();
  await band.play(song, 0, STATE);
  web.workers.at(-1).onerror?.();
  assert.equal(heard.problems.length + heard.ends, 1);
  navigator.onLine = true;
  await band.play(song, 0, STATE);
  web.run(1);
  assert.ok(heard.starts.length > 0);
});

test('al dejar de sonar cuenta cómo le fue, si sonó 10 segundos o más', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  web.run(5);
  band.stop();
  await settle();
  assert.equal(heard.health, undefined);
  await band.play(song, 0, STATE);
  web.run(12);
  band.stop();
  await settle();
  assert.equal(heard.health.length, 1);
  assert.deepEqual([heard.health[0].gaps, heard.health[0].percussion, heard.health[0].sampleRate], [0, false, 8000]);
});

test('al salir de la pantalla también, y después cierra el hilo', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, { ...STATE, mix: { ...MIX, cajon: true } }, 60);
  await settle();
  web.run(30);
  band.close();
  await settle();
  assert.equal(heard.health.length, 1);
  assert.equal(heard.health[0].percussion, true);
  assert.ok(web.workers[0].closed);
});

test('si el hilo no contesta, igual se cierra', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  web.run(12);
  web.workers[0].onmessage = null;
  band.close();
  await settle();
  web.run(1);
  await settle();
  assert.ok(web.workers[0].closed);
  assert.equal(heard.health, undefined);
});

test('tocar y parar diez veces usa un solo hilo, y baja todo una vez', async (t) => {
  const { band, web } = setup(t);
  for (let i = 0; i < 10; i++) {
    await band.play(song, 0, STATE);
    web.run(0.5);
    band.stop();
    web.run(0.5);
  }
  assert.equal(web.workers.length, 1);
  assert.equal(web.asked.length, 19);
  assert.ok(!web.workers[0].closed);
  band.close();
  await settle();
  assert.ok(web.workers[0].closed);
});

test('salir mientras carga también cierra el hilo', async (t) => {
  const { band, web } = setup(t);
  const playing = band.play(song, 0, STATE);
  band.close();
  await playing;
  await settle();
  assert.deepEqual(web.workers.map(({ closed }) => closed), [true]);
});

test('si la salida no abre, avisa, y al reintentar arranca de cero', async (t) => {
  let broken = true;
  const { band, web, heard } = setup(t, { worklet: async () => { if (broken) throw new Error('no'); } });
  navigator.onLine = false;
  await band.play(song, 0, STATE);
  navigator.onLine = true;
  await band.play(song, 0, STATE);
  await settle();
  assert.deepEqual(heard.problems, ['load', 'blocked'], 'sin internet, lo que falló fue bajarlo');
  broken = false;
  await band.play(song, 0, STATE);
  web.run(1);
  assert.equal(heard.problems.length, 2);
  assert.deepEqual(web.workers.map(({ closed }) => Boolean(closed)), [true, true, false]);
  assert.equal(heard.starts.length, 1);
});

test('si el hilo se rompe mientras suena, la pantalla no queda tocando en silencio', async (t) => {
  const { band, web, heard } = setup(t);
  await band.play(song, 0, STATE);
  web.run(2);
  web.workers[0].onerror();
  assert.equal(heard.ends, 1);
  await band.play(song, 0, STATE);
  web.run(1);
  assert.equal(web.workers.length, 2);
  assert.equal(heard.starts.length, 2);
});

test('parar o tocar otra vez mientras se abre la salida no deja nada sonando de más', async (t) => {
  let open;
  const { band, web, heard } = setup(t, { worklet: () => new Promise((resolve) => (open = resolve)) });
  const first = band.play(song, 0, STATE);
  await settle();
  await settle();
  const second = band.play(song, 2, STATE);
  await settle();
  open();
  await Promise.all([first, second]);
  web.run(1);
  assert.deepEqual(heard.lines.map(([line]) => line), [2]);
  assert.equal(web.asked.worklets, 1);
  band.stop();
  web.run(1);
  const third = band.play(song, 0, STATE);
  await settle();
  band.stop();
  open();
  await third;
  web.run(1);
  assert.equal(web.context.sources.length, 0);
  assert.deepEqual(heard.problems, []);
});

test('elegir otro ritmo mientras suena entra en el compás siguiente', async (t) => {
  const { band, web } = setup(t);
  await band.play(LONG, 0, ON, 70);
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(0.25 + 8);
  band.update({ rhythm: 'fast' });
  web.run(40);
  const heard = hitsOf(web.contexts[0]).map(({ kind, time }) => [kind, time - start]);
  const at = (rhythm, from, to) => {
    const before = total(LONG.bars.slice(0, LONG.bars.findIndex(({ entries }) => entries.length))) - 3;
    return wanted({ ...LONG, rhythm }, 70).filter((hit) => hit.from - before >= from && hit.from - before < to).map(({ kind, beat }) => [kind, beat - before]);
  };
  sameBeats(heard, [...at('slow', 3, 11), ...at('fast', 11, 99)]);
});

test('lo que se elige mientras se prepara también vale: callarla, u otro ritmo', async (t) => {
  const { band, web, heard } = setup(t);
  const playing = band.play(LONG, 0, ON, 70);
  band.mute(true);
  band.update({ rhythm: 'fast' });
  await playing;
  await settle();
  const start = web.context.currentTime + 0.25;
  web.run(0.25 + 8);
  assert.equal(hitsOf(web.contexts[0]).length, 0);
  assert.ok(heard.percussion.every(({ muted }) => muted));
  band.mute(false);
  web.run(40);
  const before = total(LONG.bars.slice(0, LONG.bars.findIndex(({ entries }) => entries.length))) - 3;
  sameBeats(
    hitsOf(web.contexts[0]).map(({ kind, time }) => [kind, time - start]),
    wanted({ ...LONG, rhythm: 'fast' }, 70).filter((hit) => hit.from - before >= 11).map(({ kind, beat }) => [kind, beat - before]),
  );
});
