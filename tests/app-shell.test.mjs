import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const shell = readFileSync('src/components/AppShell.tsx', 'utf8');
const picker = readFileSync('src/app/page.tsx', 'utf8');
const providers = readFileSync('src/components/Providers.tsx', 'utf8');

test('AppShell navega con next/link y marca la sección activa', () => {
  assert.match(shell, /from 'next\/link'/);
  assert.match(shell, /aria-current/);
  assert.doesNotMatch(shell, /router\.push/);
  assert.doesNotMatch(shell, /mobile-brand/);
});

test('la bottom nav tiene las cuatro secciones', () => {
  for (const label of ['Inicio', 'Canciones', 'Métricas', 'Perfil']) {
    assert.match(shell, new RegExp(`label: '${label}'`));
  }
});

test('el sidebar lista tres secciones y lleva el perfil en una tarjeta', () => {
  assert.match(shell, /SIDEBAR_ITEMS/);
  assert.match(shell, /href='\/perfil'/);
  const sidebarItems = shell.match(/const SIDEBAR_ITEMS[\s\S]*?;/)[0];
  assert.doesNotMatch(sidebarItems, /Perfil/);
});

test('el service worker se registra desde Providers y no desde la home', () => {
  assert.match(providers, /<ServiceWorkerRegister\s*\/>/);
  assert.doesNotMatch(picker, /ServiceWorkerRegister/);
});

test('Elegir perfil usa el copy nuevo y permite reintentar', () => {
  assert.match(picker, /¿Quién sos\?/);
  assert.match(picker, /Nuevo perfil/);
  assert.match(picker, /Reintentar/);
  assert.doesNotMatch(picker, /Toca para continuar/);
});

test('el selector de color ofrece cuatro colores distintos con etiqueta', () => {
  for (const label of ['Violeta', 'Azul', 'Rosa', 'Ámbar']) {
    assert.match(picker, new RegExp(label));
  }
  assert.doesNotMatch(picker, /AVATAR_COLOR_LIST/);
});
