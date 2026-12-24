import assert from 'node:assert/strict';
import test from 'node:test';
import { rememberKey, rememberedKey } from '../src/lib/sing/myKey.ts';

const box = (value) => ({ value, getItem() { return this.value ?? null; }, setItem(_, next) { this.value = next; } });

test('al volver a abrir, la canción está en el tono que se dejó', () => {
  const storage = box();
  rememberKey('ana', 'ire', { key: 'E', from: 'C' }, storage);
  rememberKey('ana', 'luz', { key: 'G', from: 'A' }, storage);
  assert.equal(rememberedKey('ana', 'ire', 'C', storage), 'E');
  assert.equal(rememberedKey('ana', 'luz', 'A', storage), 'G');
  assert.equal(rememberedKey('beto', 'ire', 'C', storage), 'C', 'cada perfil tiene el suyo');
});

test('si en el servicio le cambian el tono, vale el nuevo', () => {
  const storage = box();
  rememberKey('ana', 'ire', { key: 'E', from: 'C' }, storage);
  assert.equal(rememberedKey('ana', 'ire', 'D', storage), 'D');
});

test('lo dañado no rompe nada', () => {
  for (const value of ['{', 'null', '{"ana":3}', '{"ana":{"ire":null}}']) assert.equal(rememberedKey('ana', 'ire', 'C', box(value)), 'C', value);
});
