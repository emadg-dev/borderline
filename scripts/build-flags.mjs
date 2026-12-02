import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const dataPath = path.resolve(root, process.argv[2] ?? 'public/assets/aistudio/borderline_data_85bf8817.json');
const outputDir = path.resolve(root, process.argv[3] ?? 'public/flags');
const flagIconsDir = path.resolve(root, 'node_modules/flag-icons/flags/4x3');
const iranFlagPath = path.resolve(root, 'scripts/assets/irn-lion-sun.svg');

const data = JSON.parse(await fs.readFile(dataPath, 'utf8'));
await fs.mkdir(outputDir, {recursive: true});

const generated = [];
const missing = [];

for (const country of data.countries) {
  const iso3 = String(country.id).toUpperCase();
  const iso2 = String(country.a2).toLowerCase();
  const source = iso3 === 'IRN'
    ? iranFlagPath
    : path.join(flagIconsDir, `${iso2}.svg`);

  try {
    await fs.access(source);
    const destination = path.join(outputDir, `${iso3}.webp`);
    await sharp(source)
      .resize(160, 120, {fit: 'fill'})
      .webp({quality: 90})
      .toFile(destination);
    generated.push(`/flags/${iso3}.webp`);
  } catch (error) {
    missing.push({iso3, iso2, reason: error instanceof Error ? error.message : String(error)});
  }
}

await fs.writeFile(
  path.join(outputDir, 'manifest.json'),
  JSON.stringify(generated, null, 2) + '\n',
  'utf8'
);

console.log(`Generated ${generated.length}/${data.countries.length} local flags (160x120 WebP).`);
if (missing.length > 0) {
  console.error('Missing flag source files:', missing);
  process.exitCode = 1;
}
