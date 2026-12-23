import assert from 'node:assert/strict';
import test from 'node:test';
import { parseChart } from '../src/lib/chart.ts';
import { resolveRoute, routeToSave } from '../src/lib/route.ts';

const { chart } = parseChart('{orden: V1 C C}\n{Verso 1}\n[D]Luz de mi camino\n{Coro}\n[G]Luz\n{Puente}\n[A]Sol');

test('el orden del servicio reemplaza al habitual', () => {
  assert.deepEqual(resolveRoute(chart, 'V1 C Pu C'), ['V1', 'C', 'Pu', 'C']);
  assert.deepEqual(resolveRoute(chart, null), ['V1', 'C', 'C']);
});

test('las secciones que ya no existen se saltean', () => {
  assert.deepEqual(resolveRoute(chart, 'V1  C2 V3 C '), ['V1', 'C']);
});

test('si no queda ninguna, vale el habitual', () => {
  assert.deepEqual(resolveRoute(chart, 'V3 C2'), ['V1', 'C', 'C']);
  assert.deepEqual(resolveRoute(chart, '  '), ['V1', 'C', 'C']);
});

test('volver a dejar el orden habitual no guarda una copia', () => {
  assert.equal(routeToSave(chart, ['V1', 'C', 'C']), null);
  assert.equal(routeToSave(chart, ['V1', 'C', 'Pu']), 'V1 C Pu');
});
