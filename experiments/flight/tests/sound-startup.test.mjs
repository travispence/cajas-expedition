import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundscape } from '../js/sound.js';

test('sound starts during the gesture, before the manifest, and can retry after interruption', async t => {
  let finishManifest, context, duringGesture = false;
  const resumeCalls = [];
  const statuses = [];
  const manifest = new Promise(resolve => { finishManifest = resolve; });
  const gain = () => ({ gain: {}, connect: node => node });
  class AudioContext extends EventTarget {
    state = 'suspended';
    destination = {};
    currentTime = 0;
    constructor() { super(); context = this; }
    createGain() { return gain(); }
    createDynamicsCompressor() { return { ...gain(), threshold: {}, knee: {}, ratio: {} }; }
    resume() {
      resumeCalls.push({ state: this.state, duringGesture });
      if (!duringGesture) return Promise.reject(new Error('gesture required'));
      this.state = 'running';
      this.dispatchEvent(new Event('statechange'));
      return Promise.resolve();
    }
    suspend() { this.state = 'suspended'; this.dispatchEvent(new Event('statechange')); return Promise.resolve(); }
  }
  t.mock.method(globalThis, 'fetch', () => manifest);
  const priorWindow = globalThis.window;
  globalThis.window = { AudioContext };
  t.after(() => { if (priorWindow === undefined) delete globalThis.window; else globalThis.window = priorWindow; });
  const sound = createSoundscape({ onStatus: () => statuses.push(sound.diagnostics()) });

  // A blocked call doesn't prevent a later tap from getting through.
  await sound.unlock();
  assert.equal(sound.diagnostics().resumeError, 'gesture required');
  duringGesture = true;
  const first = sound.unlock();
  duringGesture = false;
  await first;
  assert.deepEqual(resumeCalls, [
    { state: 'suspended', duringGesture: false },
    { state: 'suspended', duringGesture: true },
  ]);
  assert.equal(sound.diagnostics().state, 'running');
  assert.equal(sound.diagnostics().ambientState, 'loading');

  context.state = 'interrupted';
  context.dispatchEvent(new Event('statechange'));
  duringGesture = true;
  const retry = sound.unlock();
  duringGesture = false;
  await retry;
  assert.deepEqual(resumeCalls.at(-1), { state: 'interrupted', duringGesture: true });
  assert.ok(statuses.some(s => s.state === 'interrupted'));

  sound.setEnabled(false);
  await sound.unlock();
  assert.equal(resumeCalls.length, 3);
  assert.equal(sound.diagnostics().state, 'suspended');

  finishManifest({ ok: false, status: 404 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sound.diagnostics().ambientState, 'failed');
  assert.match(sound.diagnostics().failed, /404/);
});
