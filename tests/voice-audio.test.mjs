import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

import { createPlayer } from '../src/lib/voice/player.ts';
import { startRecorder } from '../src/lib/voice/recorder.ts';
import { sing } from './helpers/sing.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------
// Un navegador de mentira. `log` guarda en qué orden pasó cada cosa.
// ------------------------------------------------------------

const GLOBALS = ['navigator', 'document', 'window', 'AudioContext', 'AudioWorkletNode'];

/** Como en un navegador, avisa también por `on…`. */
class Target extends EventTarget {
  dispatchEvent(event) {
    this[`on${event.type}`]?.(event);
    return super.dispatchEvent(event);
  }
}

class Param {
  constructor(value = 0) { this.value = value; }
  steps = [];
  setValueAtTime(value, time) { this.steps.push([value, time]); this.value = value; return this; }
  linearRampToValueAtTime(value, time) { this.steps.push([value, time]); return this; }
  setTargetAtTime(value, time) { this.steps.push([value, time]); return this; }
  cancelScheduledValues() { return this; }
}

function browser(t, { micError, hidden = false, noDevices = false, addModule = async () => {}, resume, onMic } = {}) {
  const log = [];
  const contexts = [];
  const worklets = [];
  const asked = [];

  class Track extends Target {
    readyState = 'live';
    stop() { this.readyState = 'ended'; log.push('pista apagada'); }
  }
  const tracks = [new Track(), new Track()];

  class Node {
    outputs = [];
    connect(node) { this.outputs.push(node); return node; }
    disconnect() { this.outputs = []; }
  }
  class Source extends Node {
    started = null;
    stopped = null;
    onended = null;
    constructor(kind) {
      super();
      this.kind = kind;
      this.frequency = new Param();
      this.detune = new Param();
    }
    start(time = 0) { this.started = time; }
    stop(time = 0) { this.stopped = Math.min(this.stopped ?? Infinity, time); }
  }
  class FakeContext extends Target {
    state = 'suspended';
    sampleRate = 48000;
    currentTime = 10;
    destination = new Node();
    sources = [];
    gains = [];
    constructor() {
      super();
      contexts.push(this);
      log.push('contexto abierto');
      this.audioWorklet = { addModule: async (url) => { this.module = url; await addModule(); } };
    }
    async resume() { await resume?.(); if (this.state !== 'closed') this.state = 'running'; }
    async close() { await wait(5); this.state = 'closed'; log.push('contexto cerrado'); this.dispatchEvent(new Event('statechange')); }
    change(state) { this.state = state; this.dispatchEvent(new Event('statechange')); }
    createMediaStreamSource() { return new Node(); }
    createGain() { const node = Object.assign(new Node(), { gain: new Param(1) }); this.gains.push(node); return node; }
    createBiquadFilter() { return Object.assign(new Node(), { frequency: new Param(), Q: new Param() }); }
    createOscillator() { const node = new Source('acorde'); this.sources.push(node); return node; }
    createBufferSource() { const node = new Source('voz'); this.sources.push(node); return node; }
    createBuffer(channels, length, sampleRate) {
      assert.ok(length > 0);
      const data = new Float32Array(length);
      return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data, copyToChannel: (from) => data.set(from) };
    }
  }
  class FakeWorkletNode extends Node {
    port = { onmessage: null };
    constructor(context, name) { super(); this.name = name; worklets.push(this); }
  }

  const page = new Target();
  page.visibilityState = hidden ? 'hidden' : 'visible';
  page.hidden = hidden;
  const session = { type: 'auto' };
  const mediaDevices = {
    async getUserMedia(constraints) {
      asked.push({ constraints, session: session.type });
      onMic?.({ page });
      if (micError) throw Object.assign(new Error(micError), { name: micError });
      return { getTracks: () => tracks, getAudioTracks: () => tracks };
    },
  };

  const fakes = {
    navigator: { audioSession: session, ...(noDevices ? {} : { mediaDevices }) },
    document: page, window: new Target(), AudioContext: FakeContext, AudioWorkletNode: FakeWorkletNode,
  };
  const before = GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  for (const name of GLOBALS) Object.defineProperty(globalThis, name, { value: fakes[name], configurable: true, writable: true });
  t.after(() => {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  return {
    log, contexts, worklets, asked, tracks, page, session, window: fakes.window,
    hide() { page.hidden = true; page.visibilityState = 'hidden'; page.dispatchEvent(new Event('visibilitychange')); },
    /** Le hace llegar al grabador lo que mandaría el micrófono, de a 100 ms. */
    hear(samples) {
      for (let i = 0; i + 4800 <= samples.length; i += 4800) worklets[0].port.onmessage?.({ data: samples.slice(i, i + 4800) });
    },
    allOff: () => tracks.every((track) => track.readyState === 'ended'),
  };
}

function listener(extra = {}) {
  const heard = { levels: [], voiced: [], problems: [], limits: 0 };
  return {
    heard,
    options: {
      onLevel: (level) => heard.levels.push(level),
      onVoiced: (seconds) => heard.voiced.push(seconds),
      onProblem: (problem) => heard.problems.push(problem),
      onLimit: () => heard.limits++,
      maxSeconds: 90,
      ...extra,
    },
  };
}

// ------------------------------------------------------------
// Micrófono
// ------------------------------------------------------------

test('pide el micrófono sin nada que deforme la voz', async (t) => {
  const fake = browser(t);
  const recorder = await startRecorder(listener().options);
  const { audio, video } = fake.asked[0].constraints;
  assert.equal(audio.echoCancellation, false);
  assert.equal(audio.noiseSuppression, false);
  assert.equal(audio.autoGainControl, false);
  assert.ok(!video);
  assert.equal(fake.contexts[0].module, '/voice-worklet.js');
  recorder.cancel();
});

test('devuelve lo grabado tal cual, con el micrófono ya apagado', async (t) => {
  const fake = browser(t);
  const { heard, options } = listener();
  const recorder = await startRecorder(options);
  const samples = sing([[57, 1], [60, 1]], { sampleRate: 48000 });
  fake.hear(samples);
  const seen = await recorder.stop().then((take) => {
    fake.log.push('devuelto');
    return take;
  });
  assert.equal(seen.sampleRate, 48000);
  assert.deepEqual(seen.samples, samples.slice(0, 96000));
  assert.ok(fake.allOff());
  assert.equal(fake.contexts[0].state, 'closed');
  assert.deepEqual(fake.log, ['contexto abierto', 'pista apagada', 'pista apagada', 'contexto cerrado', 'devuelto']);
  assert.equal(fake.session.type, 'auto');
  assert.deepEqual(heard.problems, []);
});

test('avisa el nivel unas 10 veces por segundo, y la voz clara a medida que se junta', async (t) => {
  const fake = browser(t);
  const { heard, options } = listener();
  const recorder = await startRecorder(options);
  fake.hear(new Float32Array(48000));
  assert.equal(heard.levels.length, 10);
  assert.ok(heard.levels.every((level) => level === 0));
  assert.equal(heard.voiced.at(-1), 0);

  fake.hear(sing([[57, 3]], { sampleRate: 48000 }));
  assert.equal(heard.levels.length, 40);
  assert.ok(heard.levels.slice(12).every((level) => level > 0.3 && level <= 1));
  assert.ok(heard.voiced.every((seconds, i) => !i || seconds >= heard.voiced[i - 1]));
  assert.ok(heard.voiced.at(-1) > 2 && heard.voiced.at(-1) <= 3);
  recorder.cancel();
});

test('sin permiso, sin micrófono, o con el micrófono ocupado: avisa y no deja nada prendido', async (t) => {
  for (const [setup, problem] of [
    [{ micError: 'NotAllowedError' }, 'denied'],
    [{ micError: 'NotFoundError' }, 'missing'],
    [{ noDevices: true }, 'missing'],
    [{ micError: 'NotReadableError' }, 'interrupted'],
  ]) {
    const fake = browser(t, setup);
    const { heard, options } = listener();
    const recorder = await startRecorder(options);
    assert.deepEqual(heard.problems, [problem]);
    assert.equal(fake.contexts.length, 0);
    assert.equal(fake.session.type, 'auto');
    // Quien llamó puede apagar igual, sin preguntar si empezó.
    recorder.cancel();
    assert.equal((await recorder.stop()).samples.length, 0);
    assert.deepEqual(heard.problems, [problem]);
  }
});

const CUTS = {
  'se esconde la página': (fake) => fake.hide(),
  'se cierra la página': (fake) => fake.window.dispatchEvent(new Event('pagehide')),
  'se corta la pista': (fake) => fake.tracks[0].dispatchEvent(new Event('ended')),
  'se silencia la pista': (fake) => fake.tracks[0].dispatchEvent(new Event('mute')),
  'entra una llamada en iPhone': (fake) => fake.contexts[0].change('interrupted'),
  'el navegador suspende el sonido': (fake) => fake.contexts[0].change('suspended'),
};
for (const [name, cut] of Object.entries(CUTS)) {
  test(`${name}: apaga, descarta y avisa una sola vez`, async (t) => {
    const fake = browser(t);
    const { heard, options } = listener();
    const recorder = await startRecorder(options);
    fake.hear(sing([[57, 1]], { sampleRate: 48000 }));
    cut(fake);
    assert.ok(fake.allOff());
    // Las demás señales del mismo corte llegan después.
    for (const other of Object.values(CUTS)) other(fake);
    fake.hear(sing([[57, 1]], { sampleRate: 48000 }));
    assert.deepEqual(heard.problems, ['interrupted']);
    assert.equal(heard.levels.length, 10);
    // Nunca devuelve media grabación.
    assert.equal((await recorder.stop()).samples.length, 0);
    await wait(20);
    assert.equal(fake.contexts[0].state, 'closed');
    assert.equal(fake.session.type, 'auto');
  });
}

test('si se corta mientras arranca, no queda grabando', async (t) => {
  let fake;
  for (const setup of [
    { hidden: true },
    { onMic: ({ page }) => { page.hidden = true; page.visibilityState = 'hidden'; } },
    { addModule: async () => fake.hide() },
    { addModule: async () => { throw new Error('sin internet'); } },
    { resume: async () => { throw new Error('no se puede'); } },
  ]) {
    fake = browser(t, setup);
    const { heard, options } = listener();
    const recorder = await startRecorder(options);
    assert.deepEqual(heard.problems, ['interrupted']);
    assert.ok(fake.allOff());
    assert.equal((await recorder.stop()).samples.length, 0);
    await wait(20);
    assert.ok(fake.contexts.every(({ state }) => state === 'closed'));
  }
});

test('al llegar al máximo apaga, avisa una vez y guarda lo grabado', async (t) => {
  const fake = browser(t);
  const { heard, options } = listener({ maxSeconds: 1.25 });
  const recorder = await startRecorder(options);
  const samples = sing([[57, 3]], { sampleRate: 48000 });
  fake.hear(samples);
  assert.equal(heard.limits, 1);
  assert.ok(fake.allOff());
  fake.hide(); // la grabación ya estaba entera
  assert.deepEqual((await recorder.stop()).samples, samples.slice(0, 60000));
  assert.deepEqual(heard.problems, []);
});

test('cancelar apaga y descarta, y después de parar no hay más avisos', async (t) => {
  const fake = browser(t);
  const { heard, options } = listener();
  const recorder = await startRecorder(options);
  fake.hear(sing([[57, 1]], { sampleRate: 48000 }));
  recorder.cancel();
  assert.ok(fake.allOff());
  assert.equal((await recorder.stop()).samples.length, 0);

  const again = browser(t);
  const second = await startRecorder(options);
  again.hear(sing([[57, 1]], { sampleRate: 48000 }));
  const [one, two] = await Promise.all([second.stop(), second.stop()]);
  assert.equal(one, two);
  assert.equal(one.samples.length, 48000);
  second.cancel();
  again.hide();
  assert.deepEqual(heard.problems, []);
});

test('lo que corre en el micrófono junta 100 ms y no pierde ni repite nada', async () => {
  const code = await readFile(new URL('../public/voice-worklet.js', import.meta.url), 'utf8');
  for (const sampleRate of [44100, 48000]) {
    const sent = [];
    let Processor;
    vm.runInNewContext(code, {
      sampleRate, Float32Array, Math,
      AudioWorkletProcessor: class { port = { postMessage: (chunk) => sent.push(chunk) }; },
      registerProcessor: (name, processor) => { assert.equal(name, 'voice-recorder'); Processor = processor; },
    });
    const node = new Processor();
    assert.equal(node.process([[]], [[new Float32Array(128)]]), true); // todavía sin micrófono
    const all = Float32Array.from({ length: 128 * 400 }, (_, i) => i);
    for (let i = 0; i < all.length; i += 128) node.process([[all.slice(i, i + 128)]], [[new Float32Array(128)]]);
    const size = sampleRate / 10;
    assert.equal(sent.length, Math.floor(all.length / size));
    assert.ok(sent.every(({ length }) => length === size));
    assert.ok(sent.every((chunk, i) => chunk[0] === i * size && chunk[size - 1] === (i + 1) * size - 1));
  }
});

// ------------------------------------------------------------
// Parlante
// ------------------------------------------------------------

const CHORDS = [
  { midis: [45, 57, 60.4], start: 0, duration: 2 },
  { midis: [50, 57, 62], start: 2, duration: 2 },
];
const RECORDING = { samples: sing([[57, 3.5]], { sampleRate: 48000 }), sampleRate: 48000 };
const silenced = (context) => context.sources.every(({ stopped }) => stopped !== null && stopped <= context.currentTime + 0.1);
const finish = (context) => context.sources.slice().forEach((source) => {
  if (!source.done) { source.done = true; source.onended?.(); }
});

test('toca la grabación y los acordes juntos, en su lugar y con su afinación', async (t) => {
  const fake = browser(t);
  const player = createPlayer();
  let ended = 0;
  await player.play({ recording: RECORDING, chords: CHORDS, onEnd: () => ended++ });
  const [context] = fake.contexts;
  assert.equal(context.state, 'running');
  assert.equal(fake.session.type, 'playback');

  const voice = context.sources.filter(({ kind }) => kind === 'voz');
  const chords = context.sources.filter(({ kind }) => kind === 'acorde');
  assert.equal(voice.length, 1);
  assert.equal(chords.length, 6);
  const zero = voice[0].started;
  assert.deepEqual(chords.map(({ started }) => +(started - zero).toFixed(6)), [0, 0, 0, 2, 2, 2]);
  const pitch = 440 * 2 ** ((60.4 - 69) / 12);
  assert.ok(chords.some(({ frequency }) => Math.abs(frequency.value - pitch) < 0.01));

  finish(context);
  assert.equal(ended, 1);
  await wait(120);
  assert.equal(context.state, 'closed');
  assert.equal(fake.session.type, 'auto');
});

test('los acordes suenan más bajo que la voz, haya cantado fuerte o despacito', async (t) => {
  for (const volume of [0.02, 0.2, 1]) {
    const fake = browser(t);
    const samples = RECORDING.samples.map((sample) => sample * volume);
    const player = createPlayer();
    await player.play({ recording: { samples, sampleRate: 48000 }, chords: CHORDS });
    const [context] = fake.contexts;
    const gainAfter = (source) => {
      let node = source.outputs[0];
      let gain = 1;
      while (node && node !== context.destination) {
        if (node.gain) gain *= Math.max(node.gain.value, ...node.gain.steps.map(([value]) => value));
        node = node.outputs[0];
      }
      assert.equal(node, context.destination);
      return gain;
    };
    const [voice] = context.sources.filter(({ kind }) => kind === 'voz');
    const loudness = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length) * gainAfter(voice);
    // Una onda triangular de altura 1 tiene un volumen de 1/√3, y las notas de un acorde se suman como ruidos.
    const chord = context.sources.filter(({ kind }) => kind === 'acorde').slice(0, 3);
    const under = Math.sqrt(chord.reduce((sum, source) => sum + gainAfter(source) ** 2 / 3, 0));
    assert.ok(under < loudness * 0.6, `${volume}: acordes ${under}, voz ${loudness}`);
    assert.ok(under > loudness * 0.1);
    assert.ok(loudness > 0.05, 'la voz se tiene que oír aunque haya cantado despacito');
    assert.ok(samples.reduce((peak, x) => Math.max(peak, x), 0) * gainAfter(voice) <= 1);
    player.close();
  }
});

test('en vuelta no termina nunca y no deja huecos', async (t) => {
  const fake = browser(t);
  const player = createPlayer();
  let ended = 0;
  await player.play({ chords: CHORDS, loop: true, onEnd: () => ended++ });
  const [context] = fake.contexts;
  for (let i = 0; i < 5; i++) finish(context);
  const starts = [...new Set(context.sources.map(({ started }) => started))];
  assert.ok(starts.length > 10);
  starts.forEach((start, i) => i && assert.ok(Math.abs(start - starts[i - 1] - 2) < 1e-9));
  assert.ok(starts.every((start) => context.sources.filter(({ started }) => started === start).length === 3));
  assert.equal(ended, 0);
  player.stop();
  const count = context.sources.length;
  assert.ok(silenced({ ...context, sources: context.sources.filter(({ done }) => !done), currentTime: context.currentTime }));
  finish(context);
  assert.equal(context.sources.length, count);
  assert.equal(ended, 0);
});

test('un «play» nuevo corta el anterior, y el que se cortó no avisa que terminó', async (t) => {
  const fake = browser(t);
  const player = createPlayer();
  const ended = [];
  await player.play({ recording: RECORDING, chords: CHORDS, onEnd: () => ended.push('primero') });
  await player.play({ chords: CHORDS, onEnd: () => ended.push('segundo') });
  const [first, second] = fake.contexts;
  assert.ok(silenced(first));
  assert.ok(second.sources.length && !silenced(second));
  finish(first);
  await wait(120);
  assert.equal(first.state, 'closed');
  assert.equal(second.state, 'running');
  assert.equal(fake.session.type, 'playback');
  finish(second);
  assert.deepEqual(ended, ['segundo']);
});

test('dos «play» casi a la vez: suena solo el último', async (t) => {
  const fake = browser(t, { resume: () => wait(10) });
  const player = createPlayer();
  await Promise.all([player.play({ chords: CHORDS }), player.play({ chords: CHORDS })]);
  assert.equal(fake.contexts[0].sources.length, 0);
  assert.equal(fake.contexts[1].sources.length, 6);
  player.close();
});

test('cerrar corta todo, también lo que estaba por empezar', async (t) => {
  const fake = browser(t, { resume: () => wait(10) });
  const player = createPlayer();
  const starting = player.play({ chords: CHORDS });
  player.close();
  await starting;
  await wait(120);
  assert.equal(fake.contexts[0].sources.length, 0);
  assert.equal(fake.contexts[0].state, 'closed');

  const other = createPlayer();
  let ended = 0;
  await other.play({ recording: RECORDING, chords: CHORDS, onEnd: () => ended++ });
  other.close();
  assert.ok(silenced(fake.contexts[1]));
  await wait(120);
  assert.equal(fake.contexts[1].state, 'closed');
  assert.equal(fake.session.type, 'auto');
  assert.equal(ended, 0);
  await other.play({ chords: CHORDS });
  assert.equal(fake.contexts.length, 2);
});

test('si una llamada o el bloqueo cortan el sonido, avisa que terminó', async (t) => {
  const fake = browser(t);
  const player = createPlayer();
  let ended = 0;
  await player.play({ chords: CHORDS, loop: true, onEnd: () => ended++ });
  fake.contexts[0].change('interrupted');
  fake.contexts[0].change('suspended');
  assert.equal(ended, 1);
  await wait(120);
  assert.equal(fake.contexts[0].state, 'closed');
});

test('cancelar la grabación y tocar enseguida: el sonido queda para el parlante', async (t) => {
  const fake = browser(t);
  const recorder = await startRecorder(listener().options);
  assert.equal(fake.session.type, 'play-and-record');
  recorder.cancel();
  const player = createPlayer();
  await player.play({ chords: CHORDS });
  await wait(20);
  assert.equal(fake.session.type, 'playback');
  player.close();
});

test('una grabación vacía no rompe nada', async (t) => {
  const fake = browser(t);
  const player = createPlayer();
  await player.play({ recording: { samples: new Float32Array(0), sampleRate: 48000 }, chords: CHORDS });
  assert.equal(fake.contexts[0].sources.length, 6);
  player.close();
});
