import assert from 'node:assert/strict';
import test from 'node:test';

import { createOperationLock } from '../src/core/operationLock';

test('el cerrojo rechaza una segunda operacion mientras la primera sigue activa', () => {
  const lock = createOperationLock();
  assert.equal(lock.isBusy(), false);
  assert.equal(lock.begin(), true);
  assert.equal(lock.isBusy(), true);
  assert.equal(lock.begin(), false);
  assert.equal(lock.begin(), false);
});

test('el cerrojo se libera y permite una operacion posterior', () => {
  const lock = createOperationLock();
  assert.equal(lock.begin(), true);
  lock.end();
  assert.equal(lock.isBusy(), false);
  assert.equal(lock.begin(), true);
  lock.end();
});
