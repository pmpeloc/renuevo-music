import assert from 'node:assert/strict';
import test from 'node:test';

import { advise } from '../src/lib/voice/advice.ts';
import { isMinor, shiftKey } from '../src/lib/chords.ts';
import { MUSICAL_KEYS } from '../src/types/index.ts';

const RANGE = { low: 45, high: 64 }; // A2 a E4

test('entra cómodo: se queda en su tono', () => {
  assert.deepEqual(advise('G', { low: 48, high: 62 }, RANGE), { fit: 'ok', key: 'G' });
  assert.deepEqual(advise('G', { low: 45, high: 64 }, RANGE), { fit: 'ok', key: 'G' });
});

test('se pasa arriba o abajo: el tono más cercano en el que entra', () => {
  assert.deepEqual(advise('G', { low: 48, high: 66 }, RANGE), {
    fit: 'high', key: 'G', suggested: 'F', shift: -2, fits: true,
  });
  assert.deepEqual(advise('C', { low: 43, high: 60 }, RANGE), {
    fit: 'low', key: 'C', suggested: 'D', shift: 2, fits: true,
  });
});

test('no entra en ninguno: cuida primero las notas altas', () => {
  const advice = advise('G', { low: 40, high: 70 }, RANGE);
  assert.equal(advice.fit, 'both');
  assert.equal(advice.fits, false);
  assert.ok(70 + advice.shift - RANGE.high < RANGE.low - (40 + advice.shift), 'se pasa menos arriba que abajo');
  // Muy grave y muy ancha: subir arreglaría lo de abajo a costa de lo de arriba.
  assert.deepEqual(advise('A', { low: 35, high: 62 }, RANGE), {
    fit: 'low', key: 'A', suggested: 'B', shift: 2, fits: false,
  });
  // Tan aguda que ni bajando 6 alcanza.
  assert.deepEqual(advise('A', { low: 60, high: 75 }, RANGE), {
    fit: 'high', key: 'A', suggested: 'Eb', shift: -6, fits: false,
  });
});

test('sin rango no opina', () => {
  assert.deepEqual(advise('Em', { low: 48, high: 66 }, null), { fit: 'unknown', key: 'Em' });
});

test('siempre: hasta 6 semitonos, el mismo modo, y ningún otro tono más cerca donde entre', () => {
  for (const key of MUSICAL_KEYS) {
    for (let low = 33; low <= 72; low++) {
      for (let high = low; high <= 84; high += 3) {
        const advice = advise(key, { low, high }, RANGE);
        if (advice.fit === 'ok') continue;
        const inside = (shift) => low + shift >= RANGE.low && high + shift <= RANGE.high;
        const fitting = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].filter(inside);
        assert.ok(Math.abs(advice.shift) <= 6);
        assert.equal(isMinor(advice.suggested), isMinor(key));
        assert.equal(advice.suggested, shiftKey(key, advice.shift));
        assert.equal(advice.fits, inside(advice.shift));
        assert.equal(advice.fits, fitting.length > 0);
        if (advice.fits) assert.ok(fitting.every((shift) => Math.abs(shift) >= Math.abs(advice.shift)));
        // Por esto no hace falta desempatar por los tonos que más usa el equipo.
        assert.ok(!fitting.includes(-advice.shift), 'dos tonos a la misma distancia');
      }
    }
  }
});
