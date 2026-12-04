// Generate local, resolution-independent SVG flag assets for all 194 countries.
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const basePath = path.resolve(root, process.argv[2] ?? 'borderline_data.json');
const extensionPath = path.resolve(root, process.argv[3] ?? 'borderline_data.extension.json');
const outputDir = path.resolve(root, process.argv[4] ?? 'public/flags');
const flagIconsDir = path.resolve(root, 'node_modules/flag-icons/flags/4x3');
const iranFlagPath = path.resolve(root, 'scripts/assets/irn-lion-sun.svg');
const base = JSON.parse(await fs.readFile(basePath, 'utf8'));
const extension = JSON.parse(await fs.readFile(extensionPath, 'utf8'));
const countries = [...base.countries, ...(extension.countries ?? [])];
if (countries.length !== 194) throw new Error(`Expected 194 countries, got ${countries.length}`);
await fs.mkdir(outputDir, {recursive: true});
const generated = [];
const missing = [];
for (const country of countries) {
  const iso3 = String(country.id).toUpperCase();
  const iso2 = String(country.a2).toLowerCase();
  const source = iso3 === 'IRN' ? iranFlagPath : path.join(flagIconsDir, `${iso2}.svg`);
  try {
    const svg = await fs.readFile(source, 'utf8');
    if (!/<svg\b/i.test(svg)) throw new Error('Source is not an SVG document');
    const destination = path.join(outputDir, `${iso3}.svg`);
    await fs.writeFile(destination, svg, 'utf8');
    generated.push(`/flags/${iso3}.svg`);
  } catch (error) {
    missing.push({iso3, iso2, reason: error instanceof Error ? error.message : String(error)});
  }
}
for (const entry of await fs.readdir(outputDir, {withFileTypes: true})) {
  if (entry.isFile() && entry.name.toLowerCase().endsWith('.webp')) {
    await fs.unlink(path.join(outputDir, entry.name));
  }
}
await fs.writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(generated, null, 2) + '\n', 'utf8');
console.log(`Generated ${generated.length}/194 vector SVG flags.`);
console.log('Iran retains the project-local Lion and Sun SVG artwork.');
if (missing.length) {
  console.error('Missing SVG flag source files:', missing);
  process.exitCode = 1;
}
