import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directionalControl } from '../js/panel-navigation.js';

const control = (left, top, right, bottom) => ({ left, top, right, bottom });

test('a control in the same visual column takes priority over a diagonal', () => {
  const current = control(0, 0, 80, 40);
  const diagonal = control(85, 44, 150, 84);
  const below = control(10, 100, 90, 140);
  assert.equal(directionalControl(current, [diagonal, below], 'down'), below);
});

test('wrapped controls choose a diagonal when there is no aligned neighbor', () => {
  const current = control(90, 0, 180, 40);
  const left = control(0, 0, 85, 40);
  const nextRow = control(5, 44, 85, 80);
  assert.equal(directionalControl(current, [left, nextRow], 'down'), nextRow);
  assert.equal(directionalControl(current, [left, nextRow], 'left'), left);
  assert.equal(directionalControl(current, [left, nextRow], 'right'), null);
});

test('a wide disclosure below the visible row stays reachable', () => {
  const summary = control(0, 60, 300, 110);
  const first = control(0, 0, 150, 50);
  const second = control(150, 0, 300, 50);
  assert.equal(directionalControl(first, [first, second, summary], 'down'), summary);
  assert.equal(directionalControl(summary, [second, first], 'up'), second);
});
