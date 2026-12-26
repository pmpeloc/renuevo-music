import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

import { audioSession } from '../src/lib/voice/player.ts';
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

test('cancelar la grabación y tocar enseguida: el sonido queda para el parlante', async (t) => {
  const fake = browser(t);
  const recorder = await startRecorder(listener().options);
  assert.equal(fake.session.type, 'play-and-record');
  recorder.cancel();
  audioSession('playback'); // lo primero que hace la banda al empezar
  await wait(20);
  assert.equal(fake.session.type, 'playback');
});

test('la banda le pide al iPhone el parlante antes de abrir el sonido', async () => {
  const band = await readFile('src/lib/sing/band.ts', 'utf8');
  assert.match(band, /audioSession\('playback'\);\s*const context = new AudioContext/);
});
