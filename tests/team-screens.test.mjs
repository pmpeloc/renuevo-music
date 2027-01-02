import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(file, 'utf8');
const shell = read('src/components/AppShell.tsx');
const page = read('src/app/equipo/page.tsx');
const service = read('src/app/service/[id]/page.tsx');
const list = read('src/components/service/DirectorSongList.tsx');

test('«Equipo» aparece en el menú solo para los encargados, y la pantalla también lo controla', () => {
  assert.match(shell, /href !== '\/equipo' \|\| profile\?\.lead/);
  assert.match(page, /if \(!profile\.lead\)/);
});

test('por persona: habilitar, sin avisos y en pausa, y cada una se puede deshacer', () => {
  for (const text of ['Habilitar esta semana', 'No puede recibir avisos', 'No participa por ahora', 'Copiar mensaje']) assert.ok(page.includes(text), text);
  assert.match(page, /unlocked_by: /);
});

test('bloqueado, «Agregar» deja su lugar a lo que falta; editar y ensayar siguen', () => {
  assert.match(list, /onAdd && !blocked/);
  assert.match(list, /onEdit=\{\(\) => onEdit\(song\)\}/);
  // Manda quién dirige esa lista, no quién la mira.
  assert.match(service, /blocked\.get\(member\.profile_id\)/);
});

test('sumar a alguien a un servicio le saca la pausa', () => assert.match(service, /resumePaused\(/));
