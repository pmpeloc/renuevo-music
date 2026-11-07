import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

test('uses the approved balanced reading scale', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');
  assert.match(css, /html\s*\{[^}]*font-size:\s*16px/s);
});

test('removes oversized empty states in primary views', () => {
  for (const file of [
    'src/app/canciones/page.tsx',
    'src/app/metricas/page.tsx',
    'src/app/perfil/page.tsx',
    'src/app/service/[id]/page.tsx',
  ]) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /py-(?:16|20)/);
  }
});

test('keeps form fields at 16px so iOS does not zoom', () => {
  for (const file of readdirSync('src', { recursive: true }).filter((file) => file.endsWith('.tsx'))) {
    const formFields = readFileSync(join('src', file), 'utf8').match(/<(?:input|select)\b[\s\S]*?(?:\/>|(?<!\=)>)/g) ?? [];
    for (const field of formFields) {
      if (/\bhidden\b/.test(field)) continue;
      assert.match(field, /\btext-base\b/, file);
      assert.doesNotMatch(field, /\btext-(?:xs|sm|lg)\b/, file);
    }
  }
});

test('keeps the editable profile name touch height', () => {
  const profile = readFileSync('src/app/perfil/page.tsx', 'utf8');
  assert.match(profile, /<input\b[\s\S]*?value=\{nameValue\}[\s\S]*?className='[^']*\bmin-h-8\b[^']*'/);
});
