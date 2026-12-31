import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK, createServer, CUSHION } from '../src/lib/sing/engine/feeder.ts';
import { STEMS } from '../src/lib/sing/engine/types.ts';
import { loadWorklet } from './helpers/worklet.mjs';

const RATE = 48000;
const seconds = (frames) => frames / RATE;
const peak = (data) => data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);

/**
 * Un celular: el sonido sale siempre a tiempo, y el Worker tarda lo que diga `load` (segundos de cálculo por segundo de sonido) más
 * lo que se distraiga. `level`: lo que suena en cada cuadro.
 */
function phone({ load = () => 0.05, stalls = [], level = () => 0.1, cold = 0, burst = 1 } = {}) {
  const worklet = loadWorklet(RATE);
  const inbox = [];
  const outbox = [];
  let busy = 0;
  let freezing = cold;
  let clock = 0;
  const pauses = [...stalls];
  const engine = {
    voices: 0, load() {}, push() {}, reset() {},
    render(frame, out, frames) {
      for (const stem of STEMS) for (const side of out[stem]) side.fill(stem === 'cajon' ? 0.2 : 0);
      for (let i = 0; i < frames; i++) out.music[0][i] = out.music[1][i] = level(frame + i, server.turn);
      busy += load(busy) * seconds(frames) + (freezing > 0 ? 0.03 : 0);
      freezing--;
      if (pauses.length && busy >= pauses[0][0]) busy += pauses.shift()[1];
    },
  };
  const server = createServer({ makeEngine: () => engine, now: () => busy * 1000, later: (run) => inbox.push({ at: busy, run }) });
  const port = { postMessage: (data) => outbox.push({ at: busy, data }) };
  const deliver = worklet.wire((data) => inbox.push({ at: seconds(clock), run: () => port.onmessage({ data }) }));
  server.receive({ type: 'port', port, rate: RATE });
  const sound = [];
  return {
    worklet, sound,
    main: (message) => inbox.push({ at: seconds(clock), run: () => { if (message.type === 'start') server.turn = message.turn; server.receive(message); } }),
    /** Empieza un turno en ese cuadro, como lo hace `remote.ts`. */
    begin(turn, frame) {
      this.main({ type: 'start', turn, frame, at: worklet.scope.currentFrame });
      this.main({ type: 'go' });
      worklet.tell({ type: 'turn', turn, frame });
      worklet.tell({ type: 'open', frame });
    },
    run(time) {
      for (const until = clock + time * RATE; clock < until; clock += 128) {
        const t = seconds(clock);
        // Lo que llegó primero se atiende primero, aunque haya llegado mientras calculaba.
        for (inbox.sort((a, b) => a.at - b.at); inbox.length && busy <= t && inbox[0].at <= t; inbox.sort((a, b) => a.at - b.at)) {
          busy = Math.max(busy, t);
          inbox.shift().run();
        }
        while (outbox.length && outbox[0].at <= t) deliver(outbox.shift().data);
        // El navegador puede pedir muchos tramos de una vez.
        if (worklet.scope.currentFrame <= clock) for (let i = 0; i < burst; i++) for (const value of worklet.process()[0]) sound.push(value);
      }
    },
    health: () => server.health(),
  };
}
const music = (worklet) => { worklet.tell({ type: 'gain', stem: 'music', value: 1, slow: 0.001 }); };

test('en cuatro celulares simulados no se corta nunca en un minuto', () => {
  const phones = {
    normal: { load: () => 0.05 },
    'gama baja': { load: () => 0.35 },
    'gama baja que baja la velocidad a los 20 s': { load: (t) => (t < 20 ? 0.25 : 0.6) },
    'se distrae 0,4 s cada 5 s': { load: () => 0.2, stalls: Array.from({ length: 11 }, (_, i) => [5 + i * 5, 0.4]) },
  };
  for (const [name, options] of Object.entries(phones)) {
    const it = phone(options);
    music(it.worklet);
    it.begin(1, 4800);
    it.run(60);
    const { gaps, load, lowest } = it.health();
    assert.equal(gaps, 0, name);
    assert.ok(it.sound.slice(RATE / 2).every((value) => value > 0.1), name);
    assert.ok(load > 0.04 && load < 0.7 && lowest > 0, `${name}: ${load} ${lowest}`);
  }
});

test('las primeras cuentas, que son lentas, se hacen antes de decir «listo»', () => {
  const it = phone({ cold: 40 });
  music(it.worklet);
  it.begin(1, Math.round(1.7 * RATE)); // el hilo queda libre a los 1,3 segundos, y en la app se espera su «listo»
  it.run(4);
  assert.equal(it.health().gaps, 0);
  assert.ok(it.sound.slice(1.8 * RATE).every((value) => value > 0.1));
});

test('aunque el navegador pida el sonido de a ráfagas, el comienzo no se pierde', () => {
  for (const wait of [0.12, 0.17, 0.77]) {
    const it = phone({ burst: 64, load: () => 0.3 });
    music(it.worklet);
    it.run(2.05);
    const from = it.worklet.scope.currentFrame + Math.round(wait * RATE);
    it.begin(1, from);
    it.run(5);
    const first = it.sound.findIndex((value) => value > 0.01);
    assert.ok(first > 0 && first < from + 0.03 * RATE, `con ${wait} s de aviso, empieza ${((first - from) / RATE).toFixed(3)} s tarde`);
    assert.equal(it.health().gaps, 0);
  }
});

test('hasta el «dale» no calcula: así las primeras notas llegan antes', () => {
  let rendered = 0;
  const it = phone({ level: () => (rendered++, 0.1) });
  it.run(1);
  rendered = 0;
  it.main({ type: 'start', turn: 1, frame: 2 * RATE, at: RATE });
  it.run(0.3);
  assert.equal(rendered, 0);
  it.main({ type: 'go' });
  it.run(0.1);
  assert.ok(rendered > 0);
});

test('si llegara un número roto, el sonido se recupera', () => {
  const it = phone({ level: (frame) => (frame > RATE && frame < RATE + 50 ? NaN : 0.1) });
  music(it.worklet);
  it.begin(1, 0);
  it.run(3);
  assert.ok(it.sound.slice(RATE * 2).every((value) => value > 0.05));
});

test('si el celular no llega, los cortes se cuentan, no hacen chasquido y lo que sigue suena a su hora', () => {
  const it = phone({ load: () => 1.3, level: (frame) => 0.1 + 0.1 * Math.floor(frame / RATE) * 0.1 });
  music(it.worklet);
  it.begin(1, 2 * RATE);
  it.run(22);
  const { gaps, gapSeconds, load, peakLoad } = it.health();
  assert.ok(gaps > 0 && gapSeconds > 1 && gapSeconds < 10, `${gaps} cortes, ${gapSeconds} s`);
  assert.ok(load > 1.2 && load < 1.4 && peakLoad >= load);
  let most = 0;
  for (let i = 3 * RATE; i < it.sound.length; i++) most = Math.max(most, Math.abs(it.sound[i] - it.sound[i - 1]));
  assert.ok(most < 0.02, `salto de ${most}`);
  // A los 15,5 segundos suena lo de ese momento, y no algo atrasado.
  const loudest = peak(it.sound.slice(RATE * 15.1, RATE * 15.9));
  const base = peak(it.sound.slice(RATE * 2.5, RATE * 2.9));
  assert.ok(Math.abs(loudest / base - 0.25 / 0.12) < 0.1, `${loudest / base}`);
});

test('una distracción más larga que el colchón corta una vez y sigue', () => {
  const it = phone({ load: () => 0.1, stalls: [[5, CUSHION + 0.4]] });
  music(it.worklet);
  it.begin(1, 0);
  it.run(12);
  assert.equal(it.health().gaps, 1);
  assert.equal(it.health().lowest, 0, 'se quedó sin reserva, y lo dice');
  assert.ok(it.sound.slice(RATE * 7).every((value) => value > 0.1));
});

test('al pasar a otra línea, lo de antes se apaga y no vuelve', () => {
  const it = phone({ level: (_, turn) => (turn === 1 ? 0.1 : -0.1) });
  music(it.worklet);
  it.begin(1, 0);
  it.run(2);
  it.worklet.tell({ type: 'fade', seconds: 0.2 });
  it.begin(2, Math.round(2.5 * RATE));
  it.run(2);
  assert.ok(peak(it.sound.slice(RATE * 2.3, RATE * 2.49)) < 1e-3);
  assert.ok(it.sound.slice(RATE * 2.3).every((value) => value < 1e-3), 'nada del turno anterior');
  assert.ok(it.sound.slice(RATE * 2.8).every((value) => value < -0.1));
  assert.equal(it.health().gaps, 0);
});

test('parar apaga y deja de calcular; no cuenta como corte', () => {
  let rendered = 0;
  const it = phone({ level: () => (rendered++, 0.1) });
  music(it.worklet);
  it.begin(1, 0);
  it.run(2);
  it.worklet.tell({ type: 'fade', seconds: 0.1 });
  it.main({ type: 'stop' });
  it.run(0.2);
  const before = rendered;
  it.run(3);
  assert.equal(rendered, before);
  assert.equal(it.health().gaps, 0);
  assert.equal(peak(it.sound.slice(RATE * 2.3)), 0);
});

test('los volúmenes cambian al instante aunque haya medio segundo calculado', () => {
  const it = phone();
  music(it.worklet);
  it.begin(1, 0);
  it.run(2);
  it.worklet.tell({ type: 'gain', stem: 'music', value: 0, slow: 0.02 });
  it.run(0.2);
  assert.ok(Math.abs(it.sound.at(-1)) < 1e-3);
});

test('callar la percusión justo antes del compás: ese golpe no se oye, y vuelve cuando se le dice', () => {
  const it = phone({ level: () => 0 });
  for (const stem of ['cajon', 'shaker']) it.worklet.tell({ type: 'gain', stem, value: 1, slow: 0.001 });
  it.begin(1, 0);
  it.run(2);
  it.worklet.tell({ type: 'gate', stem: 'cajon', open: false, frame: Math.round(2.1 * RATE) });
  it.worklet.tell({ type: 'gate', stem: 'cajon', open: true, frame: 3 * RATE });
  it.run(2);
  const at = (from, to) => it.sound.slice(from * RATE, to * RATE);
  assert.ok(at(1.5, 2.08).every((value) => value > 0.2), 'hasta el compás sigue');
  assert.ok(peak(at(2.12, 2.99)) < 0.01);
  assert.ok(at(3.03, 3.9).every((value) => value > 0.2));
});

test('todo al máximo nunca pasa de 0,95', () => {
  const it = phone({ level: (frame) => 6 * Math.sin(frame / 7) * (Math.floor(frame / 9000) % 2) });
  music(it.worklet);
  it.begin(1, 0);
  it.run(3);
  const most = peak(it.sound);
  assert.ok(most > 0.7 && most <= 0.95, `${most}`);
});

test('los bloques se devuelven y se vuelven a usar', () => {
  const used = new Set();
  const worklet = loadWorklet(RATE);
  const engine = { voices: 0, load() {}, push() {}, reset() {}, render() {} };
  const server = createServer({ makeEngine: () => engine, now: () => 0, later: (run) => run() });
  const port = {};
  const deliver = worklet.wire((data) => port.onmessage({ data }));
  port.postMessage = (block) => { used.add(block.data); deliver(block); };
  server.receive({ type: 'port', port, rate: RATE });
  server.receive({ type: 'start', turn: 1, frame: 0, at: 0 });
  server.receive({ type: 'go' });
  worklet.tell({ type: 'turn', turn: 1, frame: 0 });
  for (let i = 0; i < (RATE * 10) / 128; i++) worklet.process();
  assert.ok(used.size <= Math.ceil((CUSHION * RATE) / BLOCK) + 4, `${used.size}`);
});
