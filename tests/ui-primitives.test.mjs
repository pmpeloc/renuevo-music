import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const UI = 'src/components/ui';
const read = (path) => readFileSync(path, 'utf8');

test('the base primitives exist in src/components/ui', () => {
  for (const name of [
    'Button', 'IconButton', 'Sheet', 'Chip', 'KeyChip', 'Avatar',
    'EmptyState', 'Skeleton', 'Switch', 'PageHeader',
  ]) {
    assert.ok(existsSync(`${UI}/${name}.tsx`), `${name}.tsx missing`);
  }
});

test('Sheet is an accessible modal with Escape, backdrop, focus and reduced motion', () => {
  const sheet = read(`${UI}/Sheet.tsx`);

  assert.match(sheet, /role=['"]dialog['"]/);
  assert.match(sheet, /aria-modal/);
  assert.match(sheet, /aria-labelledby=\{titleId\}/);
  assert.match(sheet, /id=\{titleId\}/);
  assert.match(sheet, /'Escape'/);
  assert.match(sheet, /event\.target === event\.currentTarget/);
  assert.match(sheet, /prefers-reduced-motion|motion-reduce/);
  assert.match(sheet, /\.focus\(/);
  assert.match(sheet, /createPortal/);
  assert.match(sheet, /rounded-t-\[24px\]/);
  assert.match(sheet, /lg:max-w-\[520px\]/);
});

test('only the topmost open Sheet handles Escape and the focus trap', () => {
  const sheet = read(`${UI}/Sheet.tsx`);

  assert.match(sheet, /const openSheets: object\[\] = \[\]/);
  assert.match(sheet, /openSheets\.push\(token\)/);
  assert.match(sheet, /openSheets\.splice\(openSheets\.indexOf\(token\), 1\)/);
  assert.match(sheet, /if \(openSheets\[openSheets\.length - 1\] !== token\) return;\s*\n\s*if \(event\.key === 'Escape'\)/);
});

test('IconButton requires a label and exposes it as aria-label', () => {
  const button = read(`${UI}/IconButton.tsx`);

  assert.match(button, /label: string;/);
  assert.doesNotMatch(button, /label\?: string/);
  assert.match(button, /aria-label=\{label\}/);
  assert.match(button, /aria-hidden/);
});

test('Button has the four variants, two sizes and a 12 px radius', () => {
  const button = read(`${UI}/Button.tsx`);

  for (const variant of ['primary', 'secondary', 'ghost', 'danger']) {
    assert.match(button, new RegExp(`${variant}:`));
  }
  assert.match(button, /h-11/);
  assert.match(button, /h-13/);
  assert.match(button, /rounded-xl/);
  assert.match(button, /aria-busy/);
});

test('Chip and Switch expose their state to assistive tech', () => {
  assert.match(read(`${UI}/Chip.tsx`), /aria-pressed=\{pressed\}/);
  const toggle = read(`${UI}/Switch.tsx`);
  assert.match(toggle, /role=['"]switch['"]/);
  assert.match(toggle, /aria-checked=\{checked\}/);
});

test('KeyChip uses Sora 600 14 px on the tint', () => {
  const chip = read(`${UI}/KeyChip.tsx`);
  assert.match(chip, /font-display/);
  assert.match(chip, /font-semibold/);
  assert.match(chip, /text-sm/);
  assert.match(chip, /bg-tint/);
  assert.match(chip, /text-accent-soft/);
});

test('Avatar lives in ui, supports five sizes and the old one is gone', () => {
  const avatar = read(`${UI}/Avatar.tsx`);
  for (const px of [28, 30, 36, 84, 112]) assert.match(avatar, new RegExp(`: ${px},`));
  assert.ok(!existsSync('src/components/Avatar.tsx'));

  const imports = [
    'src/app/home/page.tsx',
    'src/app/metricas/page.tsx',
    'src/app/page.tsx',
    'src/app/service/[id]/page.tsx',
    'src/components/AppShell.tsx',
  ].map(read).join('\n');
  assert.doesNotMatch(imports, /components\/Avatar'|from '\.\/Avatar'/);
  assert.match(imports, /@\/components\/ui\/Avatar/);
});

test('avatar colors use the dark pairs and map teal/coral to blue/pink', () => {
  const types = read('src/types/index.ts');
  assert.match(types, /purple: \{ bg: '#2B2550', text: '#C9BEFF' \}/);
  assert.match(types, /pink: +\{ bg: '#3A2330', text: '#FFB8D2' \}/);
  assert.match(types, /blue: +\{ bg: '#1E3340', text: '#9FD8F0' \}/);
  assert.match(types, /amber: +\{ bg: '#3A3020', text: '#F3D08A' \}/);
  assert.match(types, /teal: +\{ bg: '#1E3340', text: '#9FD8F0' \}/);
  assert.match(types, /coral: +\{ bg: '#3A2330', text: '#FFB8D2' \}/);
});

test('ui primitives never hard-code hex colors', () => {
  for (const file of readdirSync(UI)) {
    assert.doesNotMatch(read(`${UI}/${file}`), /#[0-9A-Fa-f]{6}/, file);
  }
});

test('confirmation dialog is accessible, non-native and built on Sheet', () => {
  const dialog = read('src/components/ConfirmDialog.tsx');

  assert.match(dialog, /import Sheet from '@\/components\/ui\/Sheet'/);
  assert.match(dialog, /<Sheet/);
  assert.match(dialog, /confirmWord\?: string/);
  assert.match(dialog, /disabled=\{pending\}/);
  assert.match(dialog, /onCancel/);
  assert.match(dialog, /onConfirm/);
  assert.match(dialog, /\{error &&/);
  assert.match(dialog, /role='alert'/);
});

test('song deletion uses the confirmation dialog', () => {
  const page = read('src/app/canciones/page.tsx');

  assert.match(page, /import ConfirmDialog/);
  assert.match(page, /songToDelete/);
  assert.match(page, /<ConfirmDialog/);
  assert.match(page, /onConfirm=\{\(\) => handleDelete\(songToDelete\)\}/);
  assert.match(page, /historial de tonos/);
  assert.match(page, /error=\{deleteError\}/);
  assert.doesNotMatch(page, /(?:window\.)?confirm\s*\(/);
});

test('Button e IconButton no reciben `hidden` (pierde contra su inline-flex); se envuelven', () => {
  for (const file of readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.tsx'))) {
    const tags = read(`src/${file}`).match(/<(?:Button|IconButton)\b[\s\S]*?>/g) ?? [];
    for (const tag of tags) assert.doesNotMatch(tag, /className=['"`](?:[^'"`]*\s)?hidden\b/, file);
  }
});

test('ConfirmDialog compara la palabra sin distinguir mayúsculas', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync('src/components/ConfirmDialog.tsx', 'utf8');
  assert.match(src, /typedWord\.trim\(\)\.toLowerCase\(\) === confirmWord\.toLowerCase\(\)/);
});
