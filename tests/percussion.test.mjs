import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { parseChart } from '../src/lib/chart.ts';
import { arrange } from '../src/lib/sing/arrange.ts';
import { createPicker, DETUNE, hitGain, hitsIn, layerOf, measuresOf, rhythmOf } from '../src/lib/sing/percussion.ts';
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
    const { rhythm, half } = rhythmOf(bpm, feel);
    assert.deepEqual([rhythm, half], [RHYTHMS[da.ritmo], da.doble]);
    const measures = measuresOf({ bars }, rhythm, half);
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
      const real = half ? bpm / 2 : bpm;
      sameHits(hitsIn(measure, real, { cajon: true, shaker: true }), wanted.losDos, what);
      sameHits(hitsIn(measure, real, { cajon: true, shaker: false }), wanted.soloCajon, `${what}, solo el cajón`);
    });
  });
}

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
  const all = () => measuresOf(song, 'slow', false).map((measure) => hitsIn(measure, 72, { cajon: true, shaker: true }));
  assert.deepEqual(all(), all());
  assert.deepEqual(song, before);
});

test('una vuelta de acordes no tiene partes que seguir, y una sin nombre no rompe nada', () => {
  assert.deepEqual(measuresOf({ bars: [{ beats: 4 }, { beats: 4 }, { beats: 4 }] }, 'slow', false), []);
  assert.equal(measuresOf({ bars: [{ beats: 4 }, { beats: 4, down: true }, { beats: 4 }] }, 'slow', false)[0].kind, 'turn');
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
});
