// Rebuild the game's studio artwork without changing the source checkout.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildWildFlora } from './build-wild-flora.mjs';
import { plants } from '../experiments/flight/botanical/plants.js';

const repository = 'https://github.com/travispence/taller-del-paramo.git';
const revision = '48d1203547de6a6bff50ae16e4fa2548635089a0';
const root = path.resolve(import.meta.dirname, '..');
const data = 'experiments/flight/data';
const { values, positionals } = parseArgs({
  options: { check: { type: 'boolean', default: false } },
  allowPositionals: true,
});
if (positionals.length > 1) throw new Error('Usage: npm run build:studio-assets -- [--check] [path/to/taller-del-paramo]');
const venv = path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const python = process.env.PYTHON || (existsSync(venv) ? venv : 'python3');

async function fetchStudio(directory) {
  await mkdir(directory);
  const git = args => execFileSync('git', ['-C', directory, ...args], { stdio: 'inherit' });
  git(['init', '--quiet']);
  git(['fetch', '--quiet', '--no-tags', '--depth=1', repository, revision]);
  git(['checkout', '--quiet', '--detach', 'FETCH_HEAD']);
  return directory;
}

async function generate(studio, output) {
  const manifest = JSON.parse(await readFile(path.join(root, 'files.json'), 'utf8'));
  const copies = [
    'studio/icons.svg',
    ...manifest.filter(file => /^\/examples\/plants\/[^/]+\/master\.svg$/.test(file)).map(file => file.slice(1)),
    ...plants.map(({ id }) => `examples/plants/${id}/model.glb`),
  ];
  for (const file of copies) {
    const target = path.join(output, file);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(studio, file), target);
  }
  const flora = path.join(output, data, 'flora');
  await buildWildFlora(studio, path.join(output, 'examples/plants'), flora);
  const files = [...copies, ...(await readdir(flora)).sort().map(file => `${data}/flora/${file}`)];
  const tealBuilder = path.join(studio, 'examples/wildlife/andean-teal/build-model.py');
  for (const [detail, name] of [['game', 'andean-teal'], ['flock', 'andean-teal-flock'], ['canvas', 'andean-teal-canvas']]) {
    const file = `${data}/${name}.glb`;
    execFileSync(python, ['-B', tealBuilder, `--${detail}-detail`, '--output', path.join(output, file)], { stdio: 'inherit' });
    files.push(file);
  }
  return files;
}

async function differs(target, generated) {
  try {
    return !(await readFile(target)).equals(await readFile(generated));
  } catch (error) {
    if (error.code === 'ENOENT') return true;
    throw error;
  }
}

async function rebuild() {
  try {
    execFileSync(python, ['-c', 'import numpy'], { stdio: 'pipe' });
  } catch {
    throw new Error('The teal generator requires Python with NumPy. Set up .venv as described in the README or set PYTHON to that interpreter.');
  }
  // Stage next to the game so each completed file can be installed by rename.
  const scratch = await mkdtemp(path.join(root, '.taller-build-'));
  try {
    const studio = positionals.length ? path.resolve(positionals[0]) : await fetchStudio(path.join(scratch, 'studio'));
    const output = path.join(scratch, 'output');
    const files = await generate(studio, output);
    const changed = [];
    for (const file of files) {
      if (await differs(path.join(root, file), path.join(output, file))) changed.push(file);
    }
    if (values.check && changed.length) throw new Error('Rebuild differs from the game:\n' + changed.join('\n'));
    for (const file of changed) {
      const target = path.join(root, file);
      await mkdir(path.dirname(target), { recursive: true });
      await rename(path.join(output, file), target);
    }
    console.log(`Verified ${files.length} studio assets. Updated ${changed.length}.`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

await rebuild();
