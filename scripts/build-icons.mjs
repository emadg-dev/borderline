import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const brand = path.join(root, 'brand');
const output = path.join(root, 'public', 'icons');
await fs.mkdir(output, {recursive: true});

const jobs = [
  ['app-icon.svg', 'icon-192.png', 192],
  ['app-icon.svg', 'icon-512.png', 512],
  ['app-icon-maskable.svg', 'icon-maskable-512.png', 512],
  ['app-icon-monochrome.svg', 'icon-monochrome-512.png', 512],
  ['app-icon.svg', 'apple-touch-icon.png', 180],
  [null, 'favicon-32.png', 32],
  [null, 'favicon-16.png', 16],
];

for (const [source, filename, size] of jobs) {
  const input = source
    ? await fs.readFile(path.join(brand, source))
    : await fs.readFile(path.join(root, 'public', 'favicon.svg'));
  const outputPath = path.join(output, filename);
  await sharp(input, {density: 384})
    .resize(size, size, {fit: 'contain', background: {r: 246, g: 243, b: 238, alpha: 1}})
    .png({compressionLevel: 9, adaptiveFiltering: true})
    .toFile(outputPath);
  const metadata = await sharp(outputPath).metadata();
  if (metadata.width !== size || metadata.height !== size) {
    throw new Error(`${filename}: expected ${size}x${size}, got ${metadata.width}x${metadata.height}`);
  }
  if (filename === 'apple-touch-icon.png') {
    const {channels, hasAlpha} = metadata;
    const {data, info} = await sharp(outputPath).raw().toBuffer({resolveWithObject: true});
    if (hasAlpha && channels === 4) {
      for (let i = 3; i < data.length; i += channels) {
        if (data[i] !== 255) throw new Error('apple-touch-icon.png must be fully opaque');
      }
    }
  }
  console.log(`Generated ${filename} (${size}x${size})`);
}
