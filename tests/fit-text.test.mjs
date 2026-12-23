import assert from 'node:assert/strict';
import test from 'node:test';
import { bestFit, columnsAt, fitWhole, packColumns } from '../src/lib/fitText.ts';

const pick = (fits, over = {}) => bestFit({ columns: [1, 2, 3, 4], min: 11, max: 30, fits, ...over });

test('elige la letra más grande entre todas las columnas', () => {
  const limit = { 1: 14, 2: 21, 3: 18, 4: 12 };
  assert.deepEqual(pick((columns, size) => size <= limit[columns]), { columns: 2, size: 21 });
});

test('a igual letra, menos columnas', () => {
  assert.deepEqual(pick((_, size) => size <= 20), { columns: 1, size: 20 });
  assert.deepEqual(pick((columns, size) => columns >= 2 && size <= 20, { columns: [3, 2, 4] }), { columns: 2, size: 20 });
  assert.deepEqual(pick(() => true), { columns: 1, size: 30 });
});

test('si no entra ni con la letra mínima, no hay solución', () => {
  assert.equal(pick(() => false), null);
  assert.equal(pick((_, size) => size < 11), null);
  assert.deepEqual(pick((_, size) => size <= 11), { columns: 1, size: 11 });
});

test('mide pocas veces: la letra se busca por mitades', () => {
  let calls = 0;
  pick((_, size) => (calls++, size <= 17));
  assert.ok(calls <= 20, `${calls} mediciones`);
});

const block = (lines, line = 1) => ({ title: 1, lines: Array(lines).fill(line) });
const ids = (columns) => columns.map((column) => column.map(({ section, from, to }) => [section, from, to]));

test('una sección no se parte si entra entera en la columna siguiente', () => {
  // Cada sección mide 1 de título + 5 renglones + 1 de márgenes.
  const columns = packColumns([block(5), block(5), block(5)], 15, 1);
  assert.deepEqual(ids(columns), [[[0, 0, 5], [1, 0, 5]], [[2, 0, 5]]]);
});

test('la que no entra ni sola sigue en otra columna, sin perder ni repetir renglones', () => {
  const columns = packColumns([block(3), block(25)], 10, 1);
  const pieces = columns.flat().filter((p) => p.section === 1);
  assert.ok(pieces.length > 1);
  assert.equal(pieces[0].from, 0);
  assert.equal(pieces.at(-1).to, 25);
  pieces.slice(1).forEach((p, i) => assert.equal(p.from, pieces[i].to));
  for (const column of columns) {
    assert.ok(column.reduce((sum, p) => sum + 2 + (p.to - p.from), 0) <= 10);
  }
});

test('un renglón más alto que la pantalla igual avanza', () => {
  assert.deepEqual(ids(packColumns([block(2, 50)], 10, 1)), [[[0, 0, 1]], [[0, 1, 2]]]);
  assert.deepEqual(ids(packColumns([{ title: 1, lines: [] }], 10, 1)), [[[0, 0, 0]]]);
  assert.deepEqual(packColumns([], 10, 1), []);
});

const song = { widest: 20, blocks: [block(10), block(10), block(10), block(10)] };

test('la canción entera usa más columnas apaisada y ningún renglón se corta', () => {
  const wide = fitWhole(song, { width: 1200, height: 500 }, 1);
  const tall = fitWhole(song, { width: 500, height: 1200 }, 1);
  assert.ok(wide.columns > tall.columns);
  for (const [fit, width] of [[wide, 1200], [tall, 500]]) {
    assert.ok(fit.size * song.widest * fit.columns <= width);
    assert.ok(fit.size >= 11 && fit.size <= 30);
  }
  assert.ok(tall.columns <= 2);
  assert.equal(fitWhole({ ...song, widest: 60 }, { width: 360, height: 700 }, 1), null);
});

test('en páginas entran tantas columnas como permita el renglón más largo, y al menos una', () => {
  assert.equal(columnsAt(song, { width: 1200, height: 500 }, 16), 3);
  assert.equal(columnsAt(song, { width: 360, height: 700 }, 16), 1);
  assert.equal(columnsAt(song, { width: 100, height: 700 }, 16), 1);
});
