import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { singsIn } from '../src/lib/registration.ts';

const read = (file) => readFileSync(file, 'utf8');

test('canta quien dirige o está en el coro: porque lo marcó o porque le tocó', () => {
  for (const [duties, roles] of [[['dirijo'], []], [['coro'], []], [[], ['coro']], [null, ['director_alabanzas']], [['instrumento'], ['director_adoraciones']]]) assert.equal(singsIn(duties, roles), true);
  for (const [duties, roles] of [[[], []], [null, []], [['instrumento'], []]]) assert.equal(singsIn(duties, roles), false);
});

test('a quien no canta no se le muestra nada de la voz: ni en el menú, ni en Perfil, ni en Modo ensayo', () => {
  assert.match(read('src/components/AppShell.tsx'), /href === '\/registro-vocal'\) return sings/);
  assert.match(read('src/app/perfil/page.tsx'), /\{sings && \(\s*<Card title='Mi voz'>/);
  assert.match(read('src/components/sing/SingScreen.tsx'), /<DetailChip onClick=\{multitrack \|\| !sings \? undefined : /);
});

test('si no se pudo leer, se muestra: no se le saca a quien le toca', () => {
  assert.match(read('src/hooks/useSings.ts'), /\(\) => true/);
});
