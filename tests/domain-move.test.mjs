import assert from 'node:assert/strict';
import test from 'node:test';
import config from '../next.config.ts';

test('del dominio anterior se redirigen las pantallas, y nunca lo que usan Presenter ni la app instalada', async () => {
  const [move, ...others] = await config.redirects();
  assert.equal(others.length, 0);
  assert.deepEqual(move.has, [{ type: 'host', value: 'renuevo-music.vercel.app' }]);
  assert.equal(move.destination, 'https://music.elrenuevo.ar/:path');
  assert.equal(move.permanent, false);

  const moves = new RegExp(`^/${move.source.slice('/:path('.length, -1)}$`);
  for (const path of ['/', '/cantar', '/service/4f9e610e-2c5c-4e70-8db8-2889b9cf7b0d', '/recibir']) assert.match(path, moves);
  for (const path of ['/api/presenter/servicios', '/api/push', '/offline', '/sw.js', '/manifest.json', '/piano/percusion.bin', '/_next/static/a']) assert.doesNotMatch(path, moves);
});
