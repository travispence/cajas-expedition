// Run with the local player on CAJAS_PORT and Playwright on NODE_PATH.
// Uses the light controller page, so the landscape never has to load.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://127.0.0.1:' + (process.env.CAJAS_PORT ?? 8794) + '/experiments/flight/';

test('a better photo takes over a journal page until the player chooses one', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(base + 'controller/index.html');
  const result = await page.evaluate(async base => {
    const store = await import(base + 'js/photo-storage.js');
    const id = 'turquoise-jay';
    let clock = 1;
    const save = (stars, extra = {}) => store.savePhoto({ blob: new Blob([String(clock)]), thumbnail: new Blob(['t']), takenAt: clock++,
      subjects: [{ speciesId: id, name: 'Turquoise Jay', stars, ...extra }] });
    const kept = async () => (await store.listNotebookPages()).find(entry => entry.id === id);
    const log = [], shape = r => ({ added: r.added.length, improved: r.improved, fresh: r.fresh });
    const first = await save(1, { behaviors: ['Perched'] });
    log.push(shape(first), [...await store.notebookStars()]);
    const better = await save(3, { behaviors: ['Perched', 'Calling'] });
    log.push(shape(better), [...await store.notebookStars()]);
    const worse = await save(2);
    log.push(shape(worse), [...await store.notebookStars()]);
    const auto = (await kept()).featured.id;
    await store.chooseNotebookPhoto(id, worse.photoId);
    const again = await save(3);
    const chosen = (await kept()).featured.id;
    return { log, auto, chosen, better: better.photoId, worse: worse.photoId, again: shape(again) };
  }, base);
  const [one, starsOne, two, starsTwo, three, starsThree] = result.log;
  assert.equal(one.added, 1);
  assert.deepEqual(starsOne, [['turquoise-jay', 1]]);
  assert.deepEqual(two, { added: 0, improved: [{ id: 'turquoise-jay', from: 1, stars: 3 }], fresh: [{ id: 'turquoise-jay', behaviors: ['Calling'] }] });
  assert.deepEqual(starsTwo, [['turquoise-jay', 3]]);
  assert.deepEqual(three, { added: 0, improved: [], fresh: [] });
  assert.deepEqual(starsThree, [['turquoise-jay', 3]], 'a weaker photo never lowers the page');
  assert.equal(result.auto, result.better, 'the better photo is kept');
  assert.equal(result.chosen, result.worse, 'a choice made by the player stays');
  assert.deepEqual(result.again.improved, []);
});
