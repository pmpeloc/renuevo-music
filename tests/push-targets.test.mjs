import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { recipientsOf } from '../src/lib/pushTargets.ts';

test('a personas puntuales les llega solo a ellas', () => assert.deepEqual(recipientsOf({ toProfileIds: ['ana', 'beto'] }), { only: ['ana', 'beto'] }));

test('una lista vacía o rota no le llega a nadie, y nunca a todos', () => {
  for (const toProfileIds of [[], null, 'ana', {}, [null], ['ana', 3]]) assert.equal(recipientsOf({ toProfileIds }), null);
});

test('sin lista va a todo el equipo, menos a quien lo hizo', () => {
  assert.deepEqual(recipientsOf({ excludeProfileId: 'ana' }), { except: 'ana' });
  assert.deepEqual(recipientsOf({}), { except: null });
});

test('la ruta filtra con eso y corta si no es para nadie', () => {
  const route = readFileSync('src/app/api/push/route.ts', 'utf8');
  assert.match(route, /const to = recipientsOf\(\{ toProfileIds, excludeProfileId \}\);\s*if \(!to\) return NextResponse\.json\(\{ sent: 0 \}\);/);
  assert.match(route, /if \('only' in to\) query = query\.in\('profile_id', to\.only\);\s*else if \(to\.except\) query = query\.neq\('profile_id', to\.except\);/);
});
