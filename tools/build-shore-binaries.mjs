// Convert shorelines.json and shore-bank-grades.json into compact binary files
// consumed at runtime by experiments/flight/js/world.js.
import { readFile, writeFile } from 'node:fs/promises';
import { encodeBankGrades, encodeShorelines } from '../experiments/flight/js/shore-binary.js';

const dataDir = new URL('../experiments/flight/data/', import.meta.url);

const [shoreText, bankText] = await Promise.all([
  readFile(new URL('shorelines.json', dataDir), 'utf8'),
  readFile(new URL('shore-bank-grades.json', dataDir), 'utf8'),
]);

const shoreBin = encodeShorelines(JSON.parse(shoreText));
const bankBin = encodeBankGrades(JSON.parse(bankText));

await Promise.all([
  writeFile(new URL('shorelines.bin', dataDir), new Uint8Array(shoreBin)),
  writeFile(new URL('shore-bank-grades.bin', dataDir), new Uint8Array(bankBin)),
]);

console.log(
  `shorelines: ${(shoreText.length / 1048576).toFixed(2)} MB JSON -> ${(shoreBin.byteLength / 1048576).toFixed(2)} MB bin`,
);
console.log(
  `shore-bank-grades: ${(bankText.length / 1048576).toFixed(2)} MB JSON -> ${(bankBin.byteLength / 1048576).toFixed(2)} MB bin`,
);
