import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';

const SELLO = 'M24 0 H120 V96 C120 109 109 120 96 120 H24 C11 120 0 109 0 96 V24 C0 11 11 0 24 0 Z';
const ONDA = 'M48 54 V72 M57 46 V80 M66 52 V74 M75 58 V68';
const iconSizes = [16, 32, 48, 72, 96, 128, 144, 152, 180, 192, 256, 384, 512];

const rasterAssets = [
  ['public/favicon-16.png', 16, 16],
  ['public/favicon-32.png', 32, 32],
  ['public/icons/apple-touch-icon.png', 180, 180],
  ['public/icons/badge-72.png', 72, 72],
  ['public/icons/maskable-512.png', 512, 512],
  ...iconSizes.map((size) => [`public/icons/icon-${size}.png`, size, size]),
  ['public/splash-750x1334.png', 750, 1334],
  ['public/splash-1170x2532.png', 1170, 2532],
  ['public/splash-1179x2556.png', 1179, 2556],
  ['public/splash-1290x2796.png', 1290, 2796],
  ['public/splash-1668x2388.png', 1668, 2388],
  ['public/splash-2048x2732.png', 2048, 2732],
];

async function pixels(path) {
  return sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function countBlue(data) {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 200 && data[i + 2] > 180 && data[i] < 120) n++;
  }
  return n;
}

test('SVG del sello lleva la geometría y colores del spec', () => {
  const mark = readFileSync('public/brand/music-mark.svg', 'utf8');
  assert.ok(mark.includes(SELLO));
  assert.ok(mark.includes(ONDA));
  assert.ok(mark.includes('fill="#4C7DFF"'));
  assert.equal(existsSync('public/brand/renuevo-mark.svg'), false);
  assert.equal(existsSync('src/components/BrandLogo.tsx'), false);
});

// Android e iOS recortan el ícono con su propia forma: el azul tiene que
// llegar a los bordes o el ícono queda más chico que los demás, con marco.
test('maskable es azul a sangre con la onda dentro de la zona segura', () => {
  const maskable = readFileSync('public/brand/music-maskable.svg', 'utf8');
  assert.ok(maskable.includes('<rect width="120" height="120" fill="#4C7DFF"/>'));
  assert.ok(maskable.includes(ONDA));
  assert.ok(!maskable.includes(SELLO));
  assert.ok(!maskable.includes('#0D1117'));
});

test('MusicMark lleva el sello con la silueta, no la onda', () => {
  const component = readFileSync('src/components/brand/MusicMark.tsx', 'utf8');
  assert.ok(component.includes(SELLO));
  assert.ok(!component.includes(ONDA));
  assert.match(component, /'#2A6AFF'/);
  assert.match(component, /d=\{SILUETA\}/);
  assert.match(component, /aria-label/);
  assert.match(component, /aria-hidden/);
});

test('las superficies de la app usan BrandLockup', () => {
  const shell = readFileSync('src/components/AppShell.tsx', 'utf8');
  const page = readFileSync('src/app/page.tsx', 'utf8');
  assert.match(shell, /BrandLockup/);
  assert.match(page, /BrandLockup/);
  assert.doesNotMatch(shell + page, /BrandLogo/);
});

test('todos los rasters existen con su tamaño exacto', async () => {
  assert.equal(rasterAssets.length, 24);
  for (const [path, width, height] of rasterAssets) {
    const metadata = await sharp(path).metadata();
    assert.equal(metadata.width, width, `${path} width`);
    assert.equal(metadata.height, height, `${path} height`);
  }
});

test('splash arrancan en el fondo Grafito y llevan azul', async () => {
  const withBackground = [
    ...rasterAssets.filter(([p]) => p.includes('splash-')).map(([p]) => p),
  ];
  for (const path of withBackground) {
    const { data, info } = await pixels(path);
    assert.deepEqual([...data.subarray(0, 4)], [13, 17, 23, 255], `${path} primer píxel`);
    assert.ok(countBlue(data) > info.width * info.height * 0.005, `${path} azul`);
  }
});

test('íconos > 32 px, maskable y apple-touch son azules hasta los bordes, con la silueta blanca', async () => {
  const square = [
    'public/icons/maskable-512.png',
    'public/icons/apple-touch-icon.png',
    ...iconSizes.filter((s) => s > 32).map((s) => `public/icons/icon-${s}.png`),
  ];
  for (const path of square) {
    const { data, info } = await pixels(path);
    const at = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
    const last = info.width - 1;
    for (const [x, y] of [[0, 0], [last, 0], [0, last], [last, last]]) {
      assert.ok(at(x, y).every((v, i) => Math.abs(v - [42, 106, 255, 255][i]) <= 8), `${path} esquina ${x},${y}`);
    }
    let white = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) white++;
    const part = white / (info.width * info.height);
    assert.ok(part > 0.15 && part < 0.6, `${path}: la silueta blanca ocupa ${Math.round(part * 100)} %`);
  }
});

test('íconos <= 32 px tienen las esquinas redondeadas sobre transparente', async () => {
  const paths = ['public/favicon-16.png', 'public/favicon-32.png', 'public/icons/icon-16.png', 'public/icons/icon-32.png'];
  for (const path of paths) {
    const { data, info } = await pixels(path);
    assert.ok(data[3] < 16, `${path} esquina superior izquierda transparente`);
    assert.ok(countBlue(data) > info.width * info.height * 0.2, `${path} azul`);
  }
});

test('badge-72 es la silueta blanca sobre transparente', async () => {
  const { data } = await pixels('public/icons/badge-72.png');
  assert.equal(data[3], 0);
  let white = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 200 && data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) white++;
  }
  assert.ok(white > 100);
});

test('el generador usa el sello de Music y el lockup escala con el sello', () => {
  const generator = readFileSync('scripts/generate-brand-assets.mjs', 'utf8');
  assert.match(generator, /public\/brand\/music-mark\.svg/);
  assert.match(generator, /public\/brand\/music-maskable\.svg/);
  for (const metric of ['wordmarkFontSize', 'titleFontSize', 'labelHeight', 'gap']) {
    assert.match(generator, new RegExp(`const ${metric} = Math\\.round\\(markSize \\* [^)]+\\)`));
  }
  assert.match(generator, /markTop \+ markSize \+ gap/);
});

test('manifest y metadatos Apple comparten una identidad versionada', () => {
  const identity = readFileSync('src/lib/pwaIdentity.ts', 'utf8');
  const manifestRoute = readFileSync('src/app/manifest.json/route.ts', 'utf8');
  const layout = readFileSync('src/app/layout.tsx', 'utf8');

  assert.match(identity, /export const PWA_ASSET_VERSION = '20261226';/);
  assert.match(identity, /export const PWA_INSTALL_ID = '\/';/);
  assert.equal(existsSync('public/manifest.json'), false);
  assert.match(manifestRoute, /id: PWA_INSTALL_ID/);
  assert.match(manifestRoute, /name: 'Renuevo Music'/);
  assert.match(manifestRoute, /short_name: 'Renuevo Music'/);
  assert.match(manifestRoute, /background_color: '#0D1117'/);
  assert.match(manifestRoute, /maskable-512\.png[^\n]*purpose: 'maskable'/);
  assert.doesNotMatch(manifestRoute, /any maskable/);
  assert.match(manifestRoute, /Cache-Control': 'no-cache, must-revalidate'/);
  assert.equal((manifestRoute.match(/\?v=\$\{PWA_ASSET_VERSION\}/g) ?? []).length, 11);
  assert.match(layout, /manifest: '\/manifest\.json'/);
  assert.match(layout, /import \{ PWA_ASSET_VERSION \} from '@\/lib\/pwaIdentity'/);
  assert.equal((layout.match(/\?v=\$\{PWA_ASSET_VERSION\}/g) ?? []).length, 10);
});

test('usuarios Apple instalados ven la guía de actualización una vez por versión', () => {
  const noticePath = 'src/components/PWAIdentityUpdateNotice.tsx';
  assert.equal(existsSync(noticePath), true);

  const notice = readFileSync(noticePath, 'utf8');
  const providers = readFileSync('src/components/Providers.tsx', 'utf8');

  assert.match(notice, /import \{ PWA_ASSET_VERSION \} from '@\/lib\/pwaIdentity'/);
  assert.match(notice, /iPhone\|iPad\|iPod/);
  assert.match(notice, /navigator\.platform === 'MacIntel' && navigator\.maxTouchPoints > 1/);
  assert.match(notice, /\.standalone === true/);
  assert.match(notice, /matchMedia\('\(display-mode: standalone\)'\)\.matches/);
  assert.match(notice, /localStorage\.getItem\(STORAGE_KEY\) !== PWA_ASSET_VERSION/);
  assert.match(notice, /localStorage\.setItem\(STORAGE_KEY, PWA_ASSET_VERSION\)/);
  assert.match(notice, /renuevo-pwa-identity-version/);
  assert.match(notice, /Para actualizar el ícono y la pantalla de inicio, Apple requiere eliminar este acceso y volver a agregarlo desde Safari\./);
  assert.match(notice, /aria-live="polite"/);
  assert.match(notice, /bottom-\[calc\(5rem\+env\(safe-area-inset-bottom\)\)\]/);
  assert.match(notice, /z-40/);
  assert.match(notice, /bg-button/);
  assert.match(notice, />\s*Entendido\s*</);
  assert.match(providers, /import PWAIdentityUpdateNotice from '@\/components\/PWAIdentityUpdateNotice'/);
  assert.match(providers, /<LoadingProvider>\s*\{children\}[\s\S]*<PWAIdentityUpdateNotice \/>\s*<\/LoadingProvider>/);
});
