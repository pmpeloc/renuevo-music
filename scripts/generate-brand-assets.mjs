import { copyFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const markSvg = await readFile(path.join(root, 'public/brand/music-mark.svg'), 'utf8');
const maskableSvg = await readFile(path.join(root, 'public/brand/music-maskable.svg'));
const background = { r: 13, g: 17, b: 23, alpha: 1 };
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const iconSizes = [16, 32, 48, 72, 96, 128, 144, 152, 180, 192, 256, 384, 512];
const splashes = [[1170, 2532], [1179, 2556], [1290, 2796], [1668, 2388], [2048, 2732], [750, 1334]];

// Trazo de la onda según el tamaño (mismas reglas que MusicMark).
function markFor(size) {
  const stroke = size <= 20 ? 9 : size <= 32 ? 8 : 6;
  return Buffer.from(markSvg.replace('stroke-width="6"', `stroke-width="${stroke}"`));
}

function renderMark(size, renderSize = size) {
  return sharp(markFor(size), { density: 384 }).resize(renderSize, renderSize, { fit: 'contain' }).png().toBuffer();
}

async function renderIcon(size) {
  const file = path.join(root, `public/icons/icon-${size}.png`);
  if (size <= 32) {
    // Sello a sangre, sin fondo.
    await sharp(await renderMark(size)).toFile(file);
    return;
  }
  const markSize = Math.round(size * 0.8);
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: await renderMark(size, markSize), gravity: 'center' }])
    .png()
    .toFile(file);
}

for (const size of iconSizes) await renderIcon(size);
await copyFile(path.join(root, 'public/icons/icon-16.png'), path.join(root, 'public/favicon-16.png'));
await copyFile(path.join(root, 'public/icons/icon-32.png'), path.join(root, 'public/favicon-32.png'));
await copyFile(path.join(root, 'public/icons/icon-180.png'), path.join(root, 'public/icons/apple-touch-icon.png'));

await sharp(maskableSvg, { density: 384 }).resize(512, 512).png().toFile(path.join(root, 'public/icons/maskable-512.png'));

// Badge: solo la onda en blanco sobre transparente.
const badgeWave = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M48 54 V72 M57 46 V80 M66 52 V74 M75 58 V68" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" transform="translate(60 60) scale(2.2) translate(-61.5 -63)"/></svg>',
);
await sharp({ create: { width: 72, height: 72, channels: 4, background: transparent } })
  .composite([{ input: await sharp(badgeWave, { density: 384 }).resize(72, 72).png().toBuffer() }])
  .png()
  .toFile(path.join(root, 'public/icons/badge-72.png'));

for (const [width, height] of splashes) {
  const markSize = Math.round(Math.min(width, height) * 0.28);
  const wordmarkFontSize = Math.round(markSize * 0.13);
  const titleFontSize = Math.round(markSize * 0.22);
  const labelHeight = Math.round(markSize * 0.5);
  const gap = Math.round(markSize * 0.12);
  const wordmarkBaseline = Math.round(labelHeight * 0.3);
  const titleBaseline = Math.round(labelHeight * 0.92);
  const letterSpacing = (wordmarkFontSize * 0.08).toFixed(1);
  const label = Buffer.from(
    `<svg width="${width}" height="${labelHeight}" xmlns="http://www.w3.org/2000/svg"><text x="50%" y="${wordmarkBaseline}" text-anchor="middle" fill="#AEB7C4" font-family="Arial, sans-serif" font-size="${wordmarkFontSize}" font-weight="500" letter-spacing="${letterSpacing}">renuevo</text><text x="50%" y="${titleBaseline}" text-anchor="middle" fill="#F2F4F7" font-family="Arial, sans-serif" font-size="${titleFontSize}" font-weight="700">Music</text></svg>`,
  );
  const markTop = Math.round((height - markSize - gap - labelHeight) / 2);
  await sharp({ create: { width, height, channels: 4, background } })
    .composite([
      { input: await renderMark(markSize), left: Math.round((width - markSize) / 2), top: markTop },
      { input: label, left: 0, top: markTop + markSize + gap },
    ])
    .png()
    .toFile(path.join(root, `public/splash-${width}x${height}.png`));
}
