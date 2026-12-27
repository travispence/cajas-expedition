// Keep other work on the host from tipping a long comparison over a
// budget. Never inspect FPS, GPU timings or a renderer name to decide
// whether to keep a block. A run without an explicit ceiling is unchanged.
import assert from 'node:assert/strict';
import { loadavg } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

export function loadCeiling(value) {
  if (value === undefined) return;
  const n = Number(value);
  assert.ok(Number.isFinite(n) && n > 0, 'Choose a positive --max-load for the one-minute host load average');
  assert.ok(process.platform !== 'win32', '--max-load needs system load averages (macOS or Linux)');
  return n;
}

// The clock and reader can be supplied by a test without slowing it down.
export async function observeBlock(maxLoad, run, read = loadavg, wait = delay) {
  let loadBefore = read();
  const waiting = [];
  while (loadBefore[0] > maxLoad) {
    waiting.push(loadBefore[0]);
    if (waiting.length === 1) console.log('Waiting for host load to fall to', maxLoad);
    await wait(10000);
    loadBefore = read();
  }
  const started = performance.now();
  const samples = [];
  function sample() {
    const load = read();
    samples.push([Math.round(performance.now() - started), load[0]]);
    return load;
  }
  const timer = setInterval(sample, 5000);
  try {
    await run(loadBefore);
  } finally {
    clearInterval(timer);
  }
  const loadAfter = sample();
  const peak = samples.reduce((n, [, value]) => Math.max(n, value), loadBefore[0]);
  return { loadBefore, loadAfter, waiting, samples, peak, accepted: peak <= maxLoad };
}

export function validateObservation(observation, maxLoad) {
  const { loadBefore, loadAfter, samples, peak, accepted } = observation ?? {};
  assert.ok(loadBefore && loadAfter && samples?.length > 0, 'Missing host load observations');
  assert.equal(samples.at(-1)[1], loadAfter[0], 'Host load at completion differs');
  assert.equal(peak, samples.reduce((n, [, value]) => Math.max(n, value), loadBefore[0]), 'Host load peak differs');
  assert.ok(accepted && peak <= maxLoad, 'Host load exceeded the requested ceiling');
}
