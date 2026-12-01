// Vendor the Wildlife Lab's third-party code and models for offline use.
//
//   node experiments/flight/vendor-fauna.mjs <procedural-animals checkout> <download dir>
//
// 1. threejs-procedural-animals (MIT, Majid Manzarpour): copies src/ into
//    vendor/procedural-animals/, rewriting its bare `'three'` import to the
//    project's vendor/three.module.js so it works without an import map and
//    inside its module Web Workers.
// 2. three.js r180 addons (MIT): GLTFLoader, BufferGeometryUtils, SkeletonUtils.
// 3. Quaternius "LowPoly Animated Farm Animal Pack" (CC0), as converted to glTF
//    in the three.js manual: Llama and Horse, copied unmodified.
//
// The download dir holds GLTFLoader.js, BufferGeometryUtils.js, SkeletonUtils.js,
// Llama.gltf/.bin and Horse.gltf/.bin from https://github.com/mrdoob/three.js/tree/r180.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [library, downloads] = process.argv.slice(2).map(p => p && resolve(p));
if (!library || !downloads) {
  console.error('Usage: node experiments/flight/vendor-fauna.mjs <procedural-animals checkout> <download dir>');
  process.exit(1);
}
const vendor = join(here, 'vendor'), three = join(vendor, 'three.module.js');
const rewrite = file => {
  const text = readFileSync(file, 'utf8');
  let rel = relative(dirname(file), three);
  if (!rel.startsWith('.')) rel = `./${rel}`;
  const out = text.replace(/from\s+(['"])three\1/g, `from '${rel}'`).replace(/import\((['"])three\1\)/g, `import('${rel}')`);
  if (/from\s+['"]three['"]/.test(out)) throw new Error(`Unrewritten import in ${file}`);
  writeFileSync(file, out);
};
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

// 1. The procedural animal library.
const target = join(vendor, 'procedural-animals');
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(join(library, 'src'), join(target, 'src'), { recursive: true });
cpSync(join(library, 'LICENSE'), join(target, 'LICENSE'));
for (const file of walk(join(target, 'src'))) if (file.endsWith('.js')) rewrite(file);
// Compatibility with the project's three.js r180. The library targets r186:
// its shaders use sun lights and renamed PhysicalMaterial fields that r180
// lacks. Each patch must match exactly, so a library update can't skip one.
const patch = (file, edits) => {
  let text = readFileSync(file, 'utf8');
  for (const [from, to, count = 1] of edits) {
    const found = text.split(from).length - 1;
    if (found !== count) throw new Error(`${file}: expected ${count} of ${JSON.stringify(from.slice(0, 50))}, found ${found}`);
    text = text.split(from).join(to);
  }
  writeFileSync(file, text);
};
// Compile each sun-light block only when the renderer defines sun lights.
const guardSunLights = file => {
  const lines = readFileSync(file, 'utf8').split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*#if NUM_SUN_LIGHTS > 0\s*$/.test(lines[i])) { out.push(lines[i]); continue; }
    const indent = lines[i].match(/^\s*/)[0];
    out.push(`${indent}#ifdef NUM_SUN_LIGHTS`, lines[i]);
    let depth = 1;
    for (i++; i < lines.length; i++) {
      if (/^\s*#if/.test(lines[i])) depth++;
      if (/^\s*#endif/.test(lines[i]) && --depth === 0) { out.push(lines[i], `${indent}#endif`); break; }
      out.push(lines[i]);
    }
  }
  writeFileSync(file, out.join('\n'));
};
const render = join(target, 'src', 'core', 'render');
guardSunLights(join(render, 'coatMaterial.js'));
guardSunLights(join(render, 'eyes.js'));
patch(join(render, 'eyes.js'), [
  ['BRDF_Lambert(material.diffuseContribution)', 'BRDF_Lambert(material.diffuseColor)'],
  ['  material.specularColorBlended *= lidSpecK;\n', ''],
]);
if (readFileSync(join(render, 'membranes.js'), 'utf8').match(/NUM_SUN_LIGHTS|diffuseContribution|specularColorBlended/)) guardSunLights(join(render, 'membranes.js'));
let commit = 'unknown';
try { commit = execFileSync('git', ['-C', library, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch {}
writeFileSync(join(target, 'VERSION'), `threejs-procedural-animals ${commit}\nhttps://github.com/majidmanzarpour/threejs-procedural-animals\nChanges: bare 'three' imports point to ../vendor/three.module.js; shader patches for three.js r180 (sun-light blocks guarded, diffuseContribution -> diffuseColor, specularColorBlended line removed). See vendor-fauna.mjs.\n`);

// 2. three.js addons.
const addons = join(vendor, 'addons');
mkdirSync(join(addons, 'loaders'), { recursive: true });
mkdirSync(join(addons, 'utils'), { recursive: true });
cpSync(join(downloads, 'GLTFLoader.js'), join(addons, 'loaders', 'GLTFLoader.js'));
cpSync(join(downloads, 'BufferGeometryUtils.js'), join(addons, 'utils', 'BufferGeometryUtils.js'));
cpSync(join(downloads, 'SkeletonUtils.js'), join(addons, 'utils', 'SkeletonUtils.js'));
for (const file of walk(addons)) rewrite(file);

// 3. Quaternius models, unmodified.
const models = join(here, 'data', 'fauna', 'models');
mkdirSync(models, { recursive: true });
for (const name of ['Llama', 'Horse']) for (const ext of ['gltf', 'bin']) {
  const from = join(downloads, `${name}.${ext}`);
  if (!existsSync(from)) throw new Error(`Missing ${from}`);
  cpSync(from, join(models, `${name}.${ext}`));
}
const files = walk(target).length + walk(addons).length;
console.log(`Vendored procedural-animals ${commit.slice(0, 7)}, three.js addons and 2 Quaternius models (${files} files).`);
