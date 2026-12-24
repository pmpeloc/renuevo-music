import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PREFS, loadPrefs, savePrefs, VIEW_KEY } from '../src/lib/viewPrefs.ts';

const fakeStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

test('sin nada guardado: lista de 18 px, letra y acordes, notación americana', () => {
  assert.deepEqual(loadPrefs(fakeStorage()), {
    layout: null, listSize: 18, fullSize: null, content: 'both', notation: 'american', chords: 'complete', sections: 'full', speed: 3,
    singChords: true, singSize: 22,
  });
});

test('lo que se guarda se vuelve a leer igual, bajo renuevo:vista', () => {
  const storage = fakeStorage();
  const prefs = { layout: 'full', listSize: 24, fullSize: 20, content: 'chords', notation: 'degrees', chords: 'simple', sections: 'short', speed: 7, singChords: false, singSize: 30 };
  savePrefs(prefs, storage);
  assert.equal(VIEW_KEY, 'renuevo:vista');
  assert.deepEqual([...storage.data.keys()], ['renuevo:vista']);
  assert.deepEqual(loadPrefs(storage), prefs);
});

test('con datos dañados vuelve a lo de siempre', () => {
  for (const raw of ['', '{', 'null', '[]', '"full"', '7', '{"layout":{}}']) {
    assert.deepEqual(loadPrefs(fakeStorage({ [VIEW_KEY]: raw })), DEFAULT_PREFS, raw);
  }
});

test('un campo inválido no arrastra a los demás', () => {
  const raw = JSON.stringify({
    layout: 'mosaico', listSize: 400, fullSize: 'grande', content: 'lyrics', notation: 'latin', sections: 'siglas', speed: 0, otro: 1,
  });
  assert.deepEqual(loadPrefs(fakeStorage({ [VIEW_KEY]: raw })), { ...DEFAULT_PREFS, content: 'lyrics', notation: 'latin' });
});

test('si el teléfono no deja guardar, la vista anda igual', () => {
  const blocked = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('lleno'); } };
  assert.deepEqual(loadPrefs(blocked), DEFAULT_PREFS);
  assert.doesNotThrow(() => savePrefs(DEFAULT_PREFS, blocked));
});

test('los acordes al cantar se ven de fábrica, y esconderlos no los esconde al tocar', () => {
  assert.equal(loadPrefs(fakeStorage({ [VIEW_KEY]: '{"content":"lyrics"}' })).singChords, true);
  const hidden = loadPrefs(fakeStorage({ [VIEW_KEY]: '{"singChords":false}' }));
  assert.equal(hidden.singChords, false);
  assert.equal(hidden.content, 'both');
  assert.equal(loadPrefs(fakeStorage({ [VIEW_KEY]: '{"singChords":"no"}' })).singChords, true);
});
