import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createFollower } from '../src/lib/follow.ts';

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const box = new EventTarget();
  const shown = [];
  const follower = createFollower(box);
  return { shown, follower, go: (name) => follower.follow(() => shown.push(name)), fire: (type) => box.dispatchEvent(new Event(type)), tick: (ms) => t.mock.timers.tick(ms) };
}

test('sin nadie tocando, sigue enseguida', (t) => {
  const { shown, go } = setup(t);
  go('coro');
  assert.deepEqual(shown, ['coro']);
});

test('mientras se arrastra no se mueve sola, ni en los 4 segundos siguientes', (t) => {
  const { shown, go, fire, tick } = setup(t);
  fire('touchstart');
  fire('touchmove');
  go('verso');
  tick(10_000);
  assert.deepEqual(shown, []);
  fire('touchend');
  tick(2000);
  go('coro');
  tick(1999);
  assert.deepEqual(shown, []);
  tick(1);
  assert.deepEqual(shown, ['coro'], 'vuelve una sola vez, a donde va la canción');
});

test('otro arrastre vuelve a contar desde cero', (t) => {
  const { shown, go, fire, tick } = setup(t);
  for (const type of ['touchstart', 'touchmove', 'touchend']) fire(type);
  go('coro');
  tick(3000);
  for (const type of ['touchstart', 'touchmove']) fire(type);
  tick(5000);
  assert.deepEqual(shown, []);
  fire('touchcancel');
  tick(4000);
  assert.deepEqual(shown, ['coro']);
});

test('un toque sin arrastrar no la frena: elegir una parte la lleva ahí', (t) => {
  const { shown, go, fire } = setup(t);
  fire('touchstart');
  fire('touchend');
  go('puente');
  assert.deepEqual(shown, ['puente']);
});

test('la rueda del mouse también cuenta', (t) => {
  const { shown, go, fire, tick } = setup(t);
  fire('wheel');
  go('coro');
  assert.deepEqual(shown, []);
  tick(4000);
  assert.deepEqual(shown, ['coro']);
});

test('si la canción no avanzó, se queda donde la dejaron', (t) => {
  const { shown, go, fire, tick } = setup(t);
  go('coro');
  for (const type of ['touchstart', 'touchmove', 'touchend']) fire(type);
  tick(4000);
  assert.deepEqual(shown, ['coro']);
});

test('al salir no queda nada pendiente', (t) => {
  const { shown, go, fire, tick, follower } = setup(t);
  fire('wheel');
  go('coro');
  follower.stop();
  tick(9000);
  fire('touchstart');
  assert.deepEqual(shown, []);
});

test('la fila de partes y la letra siguen así', () => {
  for (const file of ['src/components/play/RouteBar.tsx', 'src/components/sing/LyricLines.tsx']) assert.match(readFileSync(file, 'utf8'), /useFollower\(/);
});

test('tocar una parte después de arrastrar la lleva ahí enseguida', (t) => {
  const { shown, go, fire } = setup(t);
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchstart', 'touchend', 'click']) fire(type);
  go('puente');
  assert.deepEqual(shown, ['puente']);
});
