import assert from 'node:assert/strict';
import test from 'node:test';

import { createQueue } from '../src/core/queue';

test('la cola impide que una escritura sobrescriba un borrado posterior', async () => {
  const state: string[] = ['inicial'];
  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const serialize = createQueue();

  // Simula `void saveAccounts()` en vuelo y después `void clearAll()`.
  const write = serialize(async () => {
    await delay(20);
    state.push('escritura');
  });
  const clear = serialize(async () => {
    state.length = 0;
  });

  await Promise.all([write, clear]);
  assert.deepEqual(state, []);
});

test('la cola conserva el orden de las escrituras', async () => {
  const order: number[] = [];
  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const serialize = createQueue();

  await Promise.all([
    serialize(async () => {
      await delay(15);
      order.push(1);
    }),
    serialize(async () => {
      order.push(2);
    }),
    serialize(async () => {
      order.push(3);
    }),
  ]);

  assert.deepEqual(order, [1, 2, 3]);
});

test('un rechazo no bloquea las operaciones siguientes', async () => {
  const serialize = createQueue();
  await assert.rejects(
    serialize(async () => {
      throw new Error('fallo');
    }),
  );
  assert.equal(await serialize(async () => 'sigue'), 'sigue');
});
