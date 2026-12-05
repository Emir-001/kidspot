/**
 * Generates the PWA / home-screen icons from the KidSpot logo mark
 * (the same pin-with-a-face as `src/app/icon.svg` and the header logo).
 *
 *   node apps/web/scripts/generate-pwa-icons.mjs
 *
 * Writes:
 *   public/icons/icon-{192,512}.png      purpose "any"  – transparent, pin fills the canvas
 *   public/icons/maskable-{192,512}.png  purpose "maskable" – cream full bleed, pin inside the 80% safe zone
 *   src/app/apple-icon.png (180)         iOS home screen – opaque (iOS fills transparency with black)
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Light-theme tokens from globals.css.
const CANVAS = '#fbf8f3';
const PRIMARY = '#0f6b63';
const ACCENT = '#c2410c';

/** The 32×32 logo mark, placed in a `size` canvas at `scale` (0–1) of its height. */
function iconSvg(size, { scale, background }) {
  const box = size * scale;
  const offset = (size - box) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ''}
  <svg x="${offset}" y="${offset}" width="${box}" height="${box}" viewBox="2.5 1.5 27 29">
    <path d="M16 2.5c-6.1 0-11 4.8-11 10.8 0 7.6 9.1 15.2 10.2 16.1a1.3 1.3 0 0 0 1.6 0C17.9 28.5 27 20.9 27 13.3 27 7.3 22.1 2.5 16 2.5Z" fill="${PRIMARY}"/>
    <circle cx="16" cy="13" r="5.25" fill="#ffffff"/>
    <path d="M13.4 13.9a2.9 2.9 0 0 0 5.2 0" stroke="${ACCENT}" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  </svg>
</svg>`;
}

const outputs = [
  { file: 'public/icons/icon-192.png', size: 192, scale: 0.92 },
  { file: 'public/icons/icon-512.png', size: 512, scale: 0.92 },
  { file: 'public/icons/maskable-192.png', size: 192, scale: 0.6, background: CANVAS },
  { file: 'public/icons/maskable-512.png', size: 512, scale: 0.6, background: CANVAS },
  { file: 'src/app/apple-icon.png', size: 180, scale: 0.72, background: CANVAS },
];

for (const { file, size, scale, background } of outputs) {
  const target = path.join(root, file);
  await mkdir(path.dirname(target), { recursive: true });
  await sharp(Buffer.from(iconSvg(size, { scale, background })))
    .png({ compressionLevel: 9 })
    .toFile(target);
  console.log(`wrote ${file} (${size}×${size})`);
}
