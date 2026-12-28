import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { birdGuide } from '../../js/avifauna/guide.js';
import { mergeRecordings } from '../../js/avifauna/recordings.js';

const base = new URL('../../data/audio/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, base), 'utf8'));
const legacy = read('manifest.json');
const catalog = read('avifauna/catalog.json');
const sources = new Map(catalog.credits.map(source => [source.id, source]));

// Only reviewed regional names and taxonomic groupings. A genus alone
// cannot identify a recording, even for an otherwise silent entry.
const aliases = {
  'Oxyura jamaicensis ferruginea': 'Oxyura ferruginea',
  'Accipiter striatus': 'Accipiter ventralis',
  'Pionus tumultuosus': 'Pionus seniloides',
  'Bubo nigrescens': 'Bubo virginianus nigrescens',
  'Patagona peruviana': 'Patagona gigas peruviana',
  'Tyranniscus nigrocapillus': 'Phyllomyias nigrocapillus',
  'Tyranniscus uropygialis': 'Phyllomyias uropygialis',
  'Xenodacnis petersi': 'Xenodacnis parina petersi',
};

test('each excerpt keeps its author, file source, exact license and adaptation notice', () => {
  assert.equal(sources.size, catalog.credits.length);
  for (const source of sources.values()) {
    assert.ok(!legacy.credits.some(c => c.id === source.id), source.id);
    assert.match(source.id, /^XC\d+$/);
    for (const key of ['author', 'where', 'taxon', 'type', 'use', 'edits']) {
      assert.ok(source[key]?.trim(), `${source.id} needs ${key}`);
    }
    const match = source.license.match(/^CC (BY(?:-NC)?(?:-SA)?) ([234]\.0)$/);
    assert.ok(match, source.id);
    assert.equal(source.licenseUrl, 'https://creativecommons.org/licenses/' +
      match[1].toLowerCase() + '/' + match[2] + '/');
    assert.ok(source.page === 'https://xeno-canto.org/' + source.id.slice(2) ||
      (source.page.startsWith('https://commons.wikimedia.org/wiki/File:') &&
       source.page.endsWith('_' + source.id + '.mp3')), source.id);
    assert.match(source.url, /^https:\/\/(xeno-canto\.org\/sounds\/uploaded|upload\.wikimedia\.org\/wikipedia\/commons)\//);
    assert.match(source.sha256, /^[a-f0-9]{64}$/);
  }
});

test('the guide resolves every audio file to the correct species, including prior observations', () => {
  const merged = mergeRecordings(legacy, catalog);
  assert.deepEqual(new Set(Object.keys(merged.birds)), new Set(birdGuide.map(b => b.id)));
  const files = new Set(), counts = new Map();
  for (const [key, roles] of Object.entries(catalog.birds)) {
    const bird = birdGuide.find(b => b.number === Number(key));
    assert.ok(bird, key);
    assert.deepEqual(merged.birds[bird.id], roles, bird.id);
    assert.ok(Object.keys(roles).length, bird.id);
    for (const [role, clips] of Object.entries(roles)) {
      assert.ok(clips.length, bird.id + '/' + role);
      for (const clip of clips) {
        const source = sources.get(clip.source);
        assert.ok(source, clip.file);
        const expected = [bird.latin, aliases[bird.latin]].filter(Boolean);
        assert.ok(expected.some(name => source.taxon === name || source.taxon.startsWith(name + ' ')),
          `${clip.source}: ${source.taxon} vs. ${bird.latin}`);
        assert.ok(clip.file.startsWith('avifauna/' + key + '-' + clip.source.toLowerCase() + '-'));
        assert.ok(!files.has(clip.file), clip.file);
        assert.ok(clip.start >= 0 && clip.duration >= .1 && clip.duration <= 6, clip.file);
        counts.set(clip.source, (counts.get(clip.source) ?? 0) + 1);
        files.add(clip.file);
      }
    }
  }
  for (const source of sources.values()) assert.equal(counts.get(source.id), source.clips, source.id);
  for (const [id, roles] of Object.entries(legacy.birds)) assert.deepEqual(merged.birds[id], roles, id);
  const onDisk = readdirSync(new URL('avifauna/', base)).filter(file => file.endsWith('.mp3'));
  assert.deepEqual(files, new Set(onDisk.map(file => 'avifauna/' + file)));
});
