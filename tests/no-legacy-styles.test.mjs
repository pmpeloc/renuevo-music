import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import test from 'node:test';

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const tsxFiles = walk('src').filter((f) => f.endsWith('.tsx'));
const norm = (f) => f.split(sep).join('/');

// Excepciones al «ningún hex en .tsx»:
// - components/brand: el sello y el lockup dibujan con colores propios de la marca.
// - api/avatar/route.tsx: ImageResponse (satori) no puede leer variables CSS.
// - layout.tsx: `themeColor` es metadata del viewport, no CSS.
const HEX_EXCEPTIONS = [
  (f) => f.startsWith('src/components/brand/'),
  (f) => f === 'src/app/api/avatar/route.tsx',
];

test('globals.css no conserva overrides ni alias heredados', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(css, /--purple-/);
  assert.doesNotMatch(css, /--orange-/);
  assert.doesNotMatch(css, /--app-bg/);
});

test('ningún .tsx usa hex ni utilidades de color heredadas', () => {
  for (const file of tsxFiles) {
    const name = norm(file);
    let src = readFileSync(file, 'utf8');
    if (name === 'src/app/layout.tsx') src = src.replace(/themeColor:\s*'#[0-9a-fA-F]{6}'/, '');
    if (!HEX_EXCEPTIONS.some((ok) => ok(name))) {
      assert.doesNotMatch(src, /#[0-9a-fA-F]{6}\b/, `${name} tiene un hex`);
    }
    assert.doesNotMatch(src, /\bbg-white\b|text-gray-|bg-gray-/, `${name} usa utilidades heredadas`);
  }
});

test('el overlay de carga no usa el fondo claro heredado', () => {
  const src = readFileSync('src/context/LoadingContext.tsx', 'utf8');
  assert.doesNotMatch(src, /248,\s*247,\s*255/);
});

test('la pantalla offline lleva el lockup y un botón Reintentar', () => {
  const src = readFileSync('src/app/offline/page.tsx', 'utf8');
  assert.match(src, /BrandLockup/);
  assert.match(src, /Reintentar/);
});
