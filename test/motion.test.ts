import assert from 'node:assert/strict';
import test from 'node:test';

import { MOTION, motionDelay, motionDuration } from '../src/core/motion';

test('movimiento reducido lleva las animaciones a cero sin cambiar el estado final', () => {
  assert.equal(motionDuration(MOTION.enter, false), 180);
  assert.equal(motionDuration(MOTION.enter, true), 0);
  assert.equal(motionDuration(-5, false), 0);
});

test('retraso escalonado es acotado y nulo con movimiento reducido', () => {
  assert.equal(motionDelay(0, false), 0);
  assert.equal(motionDelay(2, false), 56);
  assert.equal(motionDelay(100, false), 140);
  assert.equal(motionDelay(2, true), 0);
});
