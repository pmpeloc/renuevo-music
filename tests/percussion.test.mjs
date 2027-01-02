import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

import { CADENA_DE, CADENAS, PANEO, REVERB, sala, VOLUMEN } from '../docs/duet/maquetas/percusion/sonido.mjs';
import { parseChart } from '../src/lib/chart.ts';
import { arrange } from '../src/lib/sing/arrange.ts';
import { createPicker, DETUNE, hitGain, hitsIn, layerOf, measuresOf, rhythmOf } from '../src/lib/sing/percussion.ts';
import { createPercussion } from '../src/lib/sing/percussionSound.ts';
import { createRoom } from '../src/lib/sing/engine/dsp.ts';
import { CHAINS, HIT_ROOM, ROOM_EQ, SHAKER_SIDE } from '../src/lib/sing/engine/engine.ts';
import { SONG } from './helpers/song.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
/** Lo que da la referencia que aprobó Misael. No se cambia para que pase el test. */
const expected = read('../docs/duet/maquetas/percusion/esperado.json');
const KINDS = { entrada: 'intro', estrofa: 'verse', precoro: 'build', coro: 'chorus', vuelta: 'turn', puente: 'bridge', corofinal: 'last', final: 'end' };
const SHAKING = { '': '', dosycuatro: 'backbeat', corcheas: 'eighths', casi: 'most', todo: 'all', uno: 'one' };
const RHYTHMS = { lento: 'slow', medio: 'medium', movido: 'fast' };

const near = (actual, wanted, what) => assert.ok(Math.abs(actual - wanted) <= 0.0001, `${what}: ${actual} y se esperaba ${wanted}`);

function sameHits(hits, wanted, what) {
  assert.deepEqual(hits.map(({ instrument, kind, step }) => `${instrument[0]} ${kind} ${step}`), wanted.map((hit) => hit.split(' ').slice(0, 3).join(' ')), what);
  hits.forEach(({ shift, v, f }, i) => {
    const [, , , ...numbers] = wanted[i].split(' ').map(Number);
    [shift, v, f].forEach((value, j) => near(value, numbers[j], `${what}, golpe ${i}`));
  });
}

for (const { nombre, bpm, feel, bars, da } of expected.canciones) {
  test(`toca lo mismo que la referencia: ${nombre}`, () => {
    const { rhythm, pace } = rhythmOf(bpm, feel);
    assert.deepEqual([rhythm, pace], [RHYTHMS[da.ritmo], da.doble ? 'half' : 'usual']);
    const measures = measuresOf({ bars }, rhythm, pace);
    assert.equal(measures.length, da.compases.length);
    da.compases.forEach((wanted, i) => {
      const measure = measures[i];
      const what = `compás ${i + 1}`;
      assert.deepEqual(
        [measure.kind, measure.index, measure.of, measure.from, measure.beats, measure.shaking, Boolean(measure.fill), Boolean(measure.rise), measure.skip, measure.hush],
        [KINDS[wanted.id], wanted.compas, wanted.de, wanted.desde, wanted.pulsos, SHAKING[wanted.shaker], Boolean(wanted.remate), Boolean(wanted.subida), wanted.salta ?? 0, wanted.calla ?? []],
        what,
      );
      near(measure.strength, wanted.fuerza, what);
      const real = pace === 'half' ? bpm / 2 : bpm;
      sameHits(hitsIn(measure, real, { cajon: true, shaker: true }), wanted.losDos, what);
      sameHits(hitsIn(measure, real, { cajon: true, shaker: false }), wanted.soloCajon, `${what}, solo el cajón`);
    });
  });
}

// Las rápidas: los bombos, las cajas y los shakers de cada parte, a 139,5 como «Mi Gozo».
const QUICK = (() => {
  const part = (name, force) => Array.from({ length: 8 }, (_, i) => ({ chord: {}, beats: 4, entries: [], ...(force !== undefined && { force }), ...(i === 0 && { down: true, part: name }) }));
  return [...part('Intro'), ...part('Verso 1'), ...part('Pre-coro'), ...part('Coro'), ...part('Puente'), ...part('Coro 2'), { chord: {}, beats: 4, entries: [] }];
})();
const quickHits = (rhythm = 'medium', bpm = 139.5) =>
  measuresOf({ bars: QUICK }, rhythm, 'quick').map((measure) => ({ measure, hits: hitsIn(measure, bpm, { cajon: true, shaker: true }) }));
const steps = (hits, kinds) => hits.filter(({ kind }) => kinds.includes(kind)).map(({ step }) => step);

test('una canción rápida va a tempo: un compás de percusión por cada compás de la banda', () => {
  assert.deepEqual(rhythmOf(139.5, 'drive', true), { rhythm: 'medium', pace: 'quick' });
  assert.equal(rhythmOf(139.5, 'drive').pace, 'half', 'la que todavía no se revisó queda como estaba');
  const all = quickHits();
  assert.deepEqual(all.map(({ measure }) => measure.from), Array.from({ length: 49 }, (_, i) => i * 4));
  assert.ok(all.every(({ measure }) => measure.beats === 4));
});

test('donde la grabación no tiene batería ni palmas, la percusión calla y vuelve con la banda', () => {
  const part = (name, force) => Array.from({ length: 4 }, (_, i) => ({ chord: {}, beats: 4, entries: [], ...(force !== undefined && { force }), ...(i === 0 && { down: true, part: name }) }));
  for (const pace of ['usual', 'quick']) {
    const bars = [...part('Verso 1', 0), ...part('Coro'), ...part('Puente', 0), { chord: {}, beats: 4, entries: [], force: 0 }];
    const played = measuresOf({ bars }, 'slow', pace).map((measure) => hitsIn(measure, 74, { cajon: true, shaker: true }).length > 0);
    assert.deepEqual(played, [false, false, false, false, true, true, true, true, false, false, false, false, false], pace);
  }
});

test('en las rápidas la caja cae en el 2 y el 4, y el bombo en el 1 y el 3', () => {
  for (const rhythm of ['slow', 'medium', 'fast']) {
    for (const { measure, hits } of quickHits(rhythm)) {
      if (measure.fill || measure.rise || measure.last) continue;
      const what = `${rhythm}, ${measure.part}, compás ${measure.index + 1}`;
      assert.deepEqual(steps(hits, 'AM').filter((step) => step % 4 === 0), [4, 12], what);
      assert.deepEqual(steps(hits, 'G').filter((step) => step % 4 === 0), [0, 8], what);
    }
  }
});

test('en las rápidas la estrofa va en negras y el coro suma el «y» del 2', () => {
  const plain = quickHits().filter(({ measure }) => !measure.fill && !measure.rise && !measure.last);
  const of = (kind) => plain.filter(({ measure }) => measure.kind === kind);
  for (const { hits } of of('verse')) assert.deepEqual(steps(hits, 'GAM'), [0, 4, 8, 12]);
  for (const { hits } of [...of('chorus'), ...of('last')]) {
    assert.ok(steps(hits, 'G').includes(6));
    assert.deepEqual(steps(hits, 'SZF'), [0, 2, 4, 6, 8, 10, 12, 14], 'el shaker, en corcheas constantes');
  }
  const ghosts = (kind) => of(kind).flatMap(({ hits }) => steps(hits, 'ti')).length / of(kind).length;
  assert.equal(ghosts('verse'), 0);
});

test('en las rápidas la estrofa no se cae después de una parte fuerte: baja un poco y el shaker sigue', () => {
  for (const { measure, hits } of quickHits().filter(({ measure }) => measure.kind === 'verse')) {
    assert.ok(measure.strength >= 0.75, `compás ${measure.index + 1}: ${measure.strength}`);
    assert.ok(steps(hits, 'SZF').includes(4) && steps(hits, 'SZF').includes(12));
  }
});

test('en las rápidas nada toca semicorcheas, y antes de cambiar de parte hay un remate', () => {
  for (const { measure, hits } of quickHits('fast')) assert.ok(hits.every(({ step }) => step % 2 === 0), `${measure.part}, compás ${measure.index + 1}`);
  const closing = quickHits().filter(({ measure }) => measure.index === 7 && measure.kind !== 'intro');
  assert.ok(closing.every(({ measure, hits }) => (measure.fill || measure.rise) && hits.length >= 6));
  assert.ok(closing.filter(({ measure }) => measure.part === 'Pre-coro').every(({ measure }) => measure.rise));
});

test('elige las mismas tomas y los mismos volúmenes que la referencia', () => {
  const choose = createPicker();
  for (const [key, count, take, rate, strength] of expected.tomas) {
    const got = choose(key, count, DETUNE[key[0]]);
    assert.equal(got.take, take, key);
    near(got.rate, rate, key);
    near(got.strength, strength, key);
  }
  for (const [kind, v, f, gain, layer] of expected.volumen) {
    near(hitGain({ kind, v, f }), gain, kind);
    assert.equal(layerOf({ v, f }, { G: 4, A: 3, M: 3 }[kind] ?? 1), layer, kind);
  }
});

test('dos veces seguidas da lo mismo, y no toca el arreglo', () => {
  const { chart } = parseChart(SONG);
  const song = arrange(chart, 'C', chart.route, null);
  const before = structuredClone(song);
  const all = () => measuresOf(song, 'slow', 'usual').map((measure) => hitsIn(measure, 72, { cajon: true, shaker: true }));
  assert.deepEqual(all(), all());
  assert.deepEqual(song, before);
});

test('una vuelta de acordes no tiene partes que seguir, y una sin nombre no rompe nada', () => {
  assert.deepEqual(measuresOf({ bars: [{ beats: 4 }, { beats: 4 }, { beats: 4 }] }, 'slow', 'usual'), []);
  assert.equal(measuresOf({ bars: [{ beats: 4 }, { beats: 4, down: true }, { beats: 4 }] }, 'slow', 'usual')[0].kind, 'turn');
});

test('el arreglo lleva el nombre de cada parte y el ritmo que eligieron', () => {
  const { chart } = parseChart(SONG);
  const song = arrange(chart, 'C', chart.route, null);
  const titles = chart.route.map((id) => chart.sections.find((section) => section.id === id).title);
  assert.deepEqual(song.bars.filter(({ down }) => down).map(({ part }) => part), titles);
  assert.ok(song.bars.every(({ down, part }) => Boolean(down) === (part !== undefined)));
  assert.equal('rhythm' in song, false);
  // Es de la canción, como `feel`: vale aunque cambien los acordes.
  assert.equal(arrange(chart, 'C', chart.route, { signature: 'otra', beats: {}, rhythm: 'fast' }).rhythm, 'fast');
  assert.equal('quick' in song, false);
  assert.equal(arrange(chart, 'C', chart.route, { signature: 'otra', beats: {}, quick: true }).quick, true);
});

// ------------------------------------------------------------
// Los golpes grabados y la mesa
// ------------------------------------------------------------

test('los golpes grabados están enteros en la app', () => {
  assert.equal(statSync('public/piano/percusion.bin').size, 505001);
  const takes = Object.values(read('../src/lib/sing/golpes.json')).flat(2);
  assert.equal(takes.length, 93);
  for (const { de, a } of takes) assert.ok(de >= 0 && de < a && a <= 505001, `${de} a ${a}`);
});

test('la sala se parece a la de la maqueta: los mismos rebotes, la misma energía y la misma caída', () => {
  for (const rate of [44100, 48000]) {
    const room = createRoom(rate, HIT_ROOM);
    const total = Math.ceil((rate * 1.3) / 64) * 64;
    const out = [new Float32Array(total), new Float32Array(total)];
    const input = new Float32Array(64);
    input[0] = 1;
    for (let i = 0; i < total; i += 64) {
      room.process(input, input, out[0].subarray(i, i + 64), out[1].subarray(i, i + 64), 64);
      input[0] = 0;
    }
    for (const channel of [0, 1]) {
      const reference = sala(channel, rate);
      const energy = (data, from, to) => 10 * Math.log10(data.subarray(Math.floor(from * rate), Math.floor(to * rate)).reduce((sum, value) => sum + value ** 2, 0));
      const close = (from, to, margin) => {
        const difference = energy(out[channel], from, to) - energy(reference, from, to);
        assert.ok(Math.abs(difference) < margin, `${rate} Hz, canal ${channel}, de ${from} a ${to}: ${difference} dB`);
      };
      close(0, 1.2, 1);
      for (let from = 0; from < 0.8; from += 0.2) close(from, from + 0.2, 3);
      for (const [at, strength] of HIT_ROOM.echoes[channel]) assert.ok(Math.abs(out[channel][Math.round(at * rate)] - strength) < 0.12, `rebote de ${at}`);
    }
  }
});

test('cada golpe pasa por los filtros y el paneo de la maqueta, con el volumen ajustado al piano', () => {
  assert.equal(SHAKER_SIDE, PANEO.shaker);
  assert.deepEqual(ROOM_EQ, REVERB.filtros);
  const events = [];
  const gains = {};
  const loaded = [];
  const kit = { samples: new Map([[7, {}]]), takes: Object.fromEntries('GAMtiSZF'.split('').map((kind) => [kind, [[{ id: 7, attack: 0.004, gain: 0.5 }]]])) };
  let ids = 0;
  const output = { push: (event) => events.push(event), gain: (stem, value) => (gains[stem] = value), gate() {} };
  const table = createPercussion(output, { load: (bank, samples) => loaded.push([bank, samples.size]) }, kit, () => ++ids);
  createPercussion(output, { load: () => assert.fail('pasan una sola vez') }, kit, () => ++ids);
  assert.deepEqual(loaded, [['kit', 1]]);

  table.mix(1, 'more');
  for (const kind of 'GAMtiSZF') {
    const instrument = 'SZF'.includes(kind) ? 'shaker' : 'cajon';
    const hit = { instrument, kind, step: 0, shift: 0, v: 0.8, f: 0.9 };
    const cancel = table.hit(hit, 6, createPicker());
    const event = events.at(-1);
    assert.deepEqual([event.type, event.take, event.time], ['hit', 7, 6 - 0.004]);
    const chain = CADENAS[CADENA_DE[kind]];
    assert.deepEqual(CHAINS[event.chain], { boost: chain.nivel, eq: chain.filtros }, kind);
    // 1,6 veces la maqueta: ahí se midió contra una guitarra y contra el piano casi no se oía.
    near(gains[instrument], VOLUMEN[instrument] * 1.6, instrument);
    near(gains[`${instrument}Room`], VOLUMEN[instrument] * 1.6 * REVERB.envio[instrument] * REVERB.nivel.mas, kind);
    cancel();
    assert.deepEqual(events.at(-1), { type: 'off', id: event.id, time: 0 });
  }
  table.mix(1, 'off');
  assert.equal(gains.cajonRoom, 0);
});
