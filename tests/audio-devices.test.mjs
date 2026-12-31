import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MONTH_NAMES, toLocalDateKey } from '../src/lib/utils.ts';

const card = readFileSync('src/components/metrics/AudioDevices.tsx', 'utf8');
const page = readFileSync('src/app/metricas/page.tsx', 'utf8');

test('Métricas muestra «Sonido por celular», aparte de lo demás', () => {
  assert.match(page, /<AudioDevices /);
  assert.doesNotMatch(page, /audio_health/, 'si no se puede leer, el resto sigue igual');
  for (const text of ['Sonido por celular', 'Se corta', 'Al límite', 'Bien', 'Todavía nadie tocó con esta versión.', 'No se pudo leer']) assert.match(card, new RegExp(text));
});

test('Modo ensayo manda cómo le fue', () => {
  assert.match(readFileSync('src/components/sing/SingScreen.tsx', 'utf8'), /onHealth[^\n]*saveAudioHealth\(/);
});

test('la fecha va corta, para que en el celular entre el modelo', () => {
  const [, body] = card.match(/const day = (\(date: string\) => .*);/);
  const day = new Function('toLocalDateKey', 'MONTH_NAMES', `return ${body.replace(': string', '')}`)(toLocalDateKey, MONTH_NAMES);
  assert.equal(day(new Date(2025, 11, 29, 12).toISOString()), '29 dic');
  assert.equal(day(new Date().toISOString()), 'hoy');
});
