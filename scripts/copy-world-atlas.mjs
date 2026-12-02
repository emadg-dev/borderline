import fs from 'node:fs/promises';
import path from 'node:path';

const source = path.resolve('node_modules/world-atlas/countries-50m.json');
const destinationDir = path.resolve('public/data');
const destination = path.join(destinationDir, 'countries-50m.json');

await fs.mkdir(destinationDir, {recursive: true});
await fs.copyFile(source, destination);
console.log('Copied world-atlas countries-50m.json to public/data/.');
