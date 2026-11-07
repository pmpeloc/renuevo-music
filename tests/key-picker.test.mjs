import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { MUSICAL_KEYS } from '../src/types/index.ts';

const PICKER = 'src/components/songs/KeyPicker.tsx';
const read = (file) => readFileSync(file, 'utf8');

test('KeyPicker ofrece los 12 tonos, Mayor/Menor y «Sin especificar» con aria-pressed', () => {
  const picker = read(PICKER);
  for (const key of MUSICAL_KEYS.slice(0, 12)) {
    assert.ok(picker.includes(`'${key}'`), `falta el tono ${key}`);
  }
  assert.match(picker, /Mayor/);
  assert.match(picker, /Menor/);
  assert.match(picker, /Sin especificar/);
  assert.match(picker, /aria-pressed=/);
  // El menor se deriva agregando «m» a la tónica (Eb → Ebm), igual que MUSICAL_KEYS.
  assert.match(picker, /`\$\{root\}m`/);
});

test('KeyPicker se puede bloquear mientras cargan las preferencias', () => {
  const picker = read(PICKER);
  assert.match(picker, /disabled\?: boolean/);
  assert.match(picker, /disabled=\{disabled\}/);
});

test('KeySelector ya no existe ni se importa', () => {
  assert.ok(!existsSync('src/components/KeySelector.tsx'));
  for (const file of readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.tsx'))) {
    assert.doesNotMatch(read(join('src', file)), /KeySelector/, file);
  }
});
