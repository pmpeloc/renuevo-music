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

test('las secciones, en orden', () => {
  assert.deepEqual([...shell.matchAll(/\{ label: '([^']+)'/g)].map(([, label]) => label), ['Inicio', 'Canciones', 'Modo ensayo', 'Registro vocal', 'Modo Escucha', 'Métricas', 'Equipo', 'Perfil']);
});

test('en el celular, Modo Escucha, Métricas y Perfil van en «Ver más», que queda marcado al entrar en ellas', () => {
  assert.match(shell, /const MORE = \['\/escuchar', '\/metricas', '\/equipo', '\/perfil'\];/);
  assert.match(shell, /BAR_ITEMS = NAV_ITEMS\.filter\(\(item\) => !MORE\.includes\(item\.href\)\)/);
  assert.match(shell, /MORE_ITEMS = NAV_ITEMS\.filter\(\(item\) => MORE\.includes\(item\.href\)\)/);
  const button = shell.slice(shell.indexOf("<button"), shell.indexOf('</button>'));
  assert.match(button, /aria-haspopup='dialog'/);
  assert.match(button, /aria-current=\{isActive\(MORE\) \? 'true' : undefined\}/);
  assert.match(button, /Ver más/);
  assert.match(shell, /<Sheet open=\{more\} onClose=\{\(\) => setMore\(false\)\} title='Ver más'>/);
});

test('cada herramienta se marca en lo suyo, y no en Inicio ni en Canciones', () => {
  assert.match(shell, /href: '\/home', matchPrefixes: \['\/home', '\/service'\]/);
  assert.match(shell, /href: '\/cantar', matchPrefixes: \['\/cantar'\]/);
  assert.match(shell, /href: '\/escuchar', matchPrefixes: \['\/escuchar'\]/);
  assert.match(shell, /href: '\/canciones', matchPrefixes: \['\/canciones', '\/acordes', '\/completar', '\/recibir'\]/);
  assert.match(shell, /href: '\/registro-vocal', matchPrefixes: \['\/registro-vocal'\]/);
});

test('ninguna sección repite el ícono de otra', () => {
  const icons = [...shell.matchAll(/ label: '[^']+', icon: (\w+)/g)].map(([, icon]) => icon);
  assert.equal(icons.length, 8);
  assert.equal(new Set(icons).size, icons.length);
});

test('los nombres del menú no bajan de 12 px, y los largos usan dos renglones', () => {
  const tab = shell.slice(shell.indexOf('const tab'), shell.indexOf('export default'));
  assert.match(tab, /\btext-xs\b/);
  assert.match(tab, /\btext-center\b/);
  assert.doesNotMatch(tab, /truncate|nowrap|text-\[1?\d(?:\.\d+)?px\]/);
});

test('el sidebar lista las demás secciones y lleva el perfil en una tarjeta', () => {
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
