// Convert shorelines.json, shore-bank-grades.json, and field/sites.json into compact
// binary files consumed at runtime by experiments/flight/js/world.js and field-landscape.js.
import { readFile, writeFile } from 'node:fs/promises';
import { encodeBankGrades, encodeShorelines } from '../experiments/flight/js/shore-binary.js';
import { encodeFieldSites } from '../experiments/flight/js/field-binary.js';

const dataDir = new URL('../experiments/flight/data/', import.meta.url);

const [shoreText, bankText, sitesText] = await Promise.all([
  readFile(new URL('shorelines.json', dataDir), 'utf8'),
  readFile(new URL('shore-bank-grades.json', dataDir), 'utf8'),
  readFile(new URL('field/sites.json', dataDir), 'utf8'),
]);

const shoreBin = encodeShorelines(JSON.parse(shoreText));
const bankBin = encodeBankGrades(JSON.parse(bankText));
const sitesBin = encodeFieldSites(JSON.parse(sitesText));

await Promise.all([
  writeFile(new URL('shorelines.bin', dataDir), new Uint8Array(shoreBin)),
  writeFile(new URL('shore-bank-grades.bin', dataDir), new Uint8Array(bankBin)),
  writeFile(new URL('field/sites.bin', dataDir), new Uint8Array(sitesBin)),
]);

console.log(
  `shorelines (v2 pre-triangulated): ${(shoreText.length / 1048576).toFixed(2)} MB JSON -> ${(shoreBin.byteLength / 1048576).toFixed(2)} MB bin`,
);
console.log(
  `shore-bank-grades: ${(bankText.length / 1048576).toFixed(2)} MB JSON -> ${(bankBin.byteLength / 1048576).toFixed(2)} MB bin`,
);
console.log(
  `field/sites: ${(sitesText.length / 1048576).toFixed(2)} MB JSON -> ${(sitesBin.byteLength / 1048576).toFixed(2)} MB bin`,
);
