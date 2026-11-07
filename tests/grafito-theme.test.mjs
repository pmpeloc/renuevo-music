import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Grafito defines the shared dark theme tokens', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');

  assert.match(css, /--bg:\s*#0D1117/i);
  assert.match(css, /--surface:\s*#151B24/i);
  assert.match(css, /--button:\s*#2F5FE0/i);
  assert.match(css, /--accent-text:\s*#7FA2FF/i);
  assert.match(css, /--brand:\s*#4C7DFF/i);
  assert.match(css, /@theme inline/);
  assert.match(css, /--font-display/);
  assert.match(css, /color-scheme:\s*dark/i);
  assert.doesNotMatch(css, /#42c8b7/i);
});

test('layout loads Sora and Inter and allows zoom', () => {
  const layout = readFileSync('src/app/layout.tsx', 'utf8');

  assert.match(layout, /themeColor:\s*'#0D1117'/);
  assert.match(layout, /next\/font\/google/);
  assert.match(layout, /Sora/);
  assert.match(layout, /Inter/);
  assert.doesNotMatch(layout, /userScalable/);
  assert.doesNotMatch(layout, /maximumScale/);
});

test('hover variants keep dark-theme contrast (no light background on hover)', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');

  assert.match(css, /\.hover\\:bg-gray-50:hover\s*\{\s*background-color:\s*var\(--surface-2\)\s*!important/);
  assert.match(css, /\.hover\\:bg-red-50:hover/);
});

test('navigation and service cards stay visually consistent', () => {
  const shell = readFileSync('src/components/AppShell.tsx', 'utf8');
  const home = readFileSync('src/app/home/page.tsx', 'utf8');
  const card = readFileSync('src/components/home/ServiceCard.tsx', 'utf8');

  for (const label of ['Inicio', 'Canciones', 'Métricas', 'Perfil']) {
    assert.match(shell, new RegExp(`label: '${label}'`));
  }

  assert.match(home, /import ServiceCard/);
  assert.match(card, /border-border bg-surface/);
  assert.doesNotMatch(home + card, /orange-600/);
});
