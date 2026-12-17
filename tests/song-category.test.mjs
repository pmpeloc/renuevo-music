import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const types = readFileSync('src/types/index.ts', 'utf8');
const modal = readFileSync('src/components/AddSongModal.tsx', 'utf8');
const canciones = readFileSync('src/app/canciones/page.tsx', 'utf8');
const picker = readFileSync('src/components/CategoryPicker.tsx', 'utf8');
const sql = readFileSync('supabase/add_song_category.sql', 'utf8');

test('la migración agrega la columna category con CHECK', () => {
  assert.match(sql, /ALTER TABLE public\.songs/i);
  assert.match(sql, /category text/i);
  assert.match(sql, /CHECK \(category IN \('adoracion', 'alabanza'\)/i);
});

test('el tipo Song incluye la categoría', () => {
  assert.match(types, /export type SongCategory = 'adoracion' \| 'alabanza'/);
  assert.match(types, /category: SongCategory \| null/);
});

test('el selector ofrece Alabanza (rápida) y Adoración (lenta)', () => {
  assert.match(picker, /value: 'alabanza', label: 'Alabanza', hint: 'Canción rápida'/);
  assert.match(picker, /value: 'adoracion', label: 'Adoración', hint: 'Canción lenta'/);
});

test('crear canción exige categoría', () => {
  // El insert la incluye y el guardado se bloquea sin ella
  assert.match(modal, /if \(!newTitle\.trim\(\) \|\| !newCategory\) return null;/);
  assert.match(modal, /category: newCategory,/);
  assert.match(modal, /showNewForm && newTitle\.trim\(\) && newCategory/);
});

test('editar desde un servicio bloquea el guardado sin categoría', () => {
  assert.match(modal, /const editBlocked = !!selectedSong && !editCategory;/);
  assert.match(modal, /disabled=\{!canSave \|\| saving \|\| preferencesBlocked \|\| editBlocked\}/);
  assert.match(modal, /No se guardarán los\s+cambios hasta que definás la categoría/);
});

test('editar desde Canciones bloquea el guardado sin categoría', () => {
  // Canciones edita con AddSongModal en modo catálogo.
  assert.match(canciones, /<AddSongModal\s+mode=\{editor\.mode\}/);
  assert.match(canciones, /mode: 'catalog-edit'; song: Song/);
  assert.match(modal, /mode === 'catalog-edit'\s*\?\s*!!editTitle\.trim\(\) && !!editCategory/);
  // Y le avisa que sin categoría no se guarda.
  assert.match(modal, /mode === 'catalog-edit' \? \(\s*<SongFields[^/]*?warnMissingCategory\s*\/>/);
  assert.match(modal, /category: editCategory,\s*\}\)\s*\.eq\('id', catalogSong\.id\)/);
});

test('Canciones filtra por categoría y marca las que no tienen', () => {
  assert.match(canciones, /\{ value: 'alabanza', label: 'Alabanza' \}/);
  assert.match(canciones, /\{ value: 'adoracion', label: 'Adoración' \}/);
  const row = readFileSync('src/components/songs/CatalogRow.tsx', 'utf8');
  assert.match(row, /Sin categoría/);
});
