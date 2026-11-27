import assert from 'node:assert/strict';
import test from 'node:test';

import { pbkdf2Sha1, pbkdf2Sha1Async } from '../src/core/pbkdf2';
import { utf8Encode } from '../src/core/bytes';

const noYield = async () => {};

test('PBKDF2 asincrono coincide con el sincronico y con RFC 6070', async () => {
  const vector = await pbkdf2Sha1Async('password', utf8Encode('salt'), 4096, 20, undefined, 500, noYield);
  assert.equal(
    Buffer.from(vector).toString('hex'),
    '4b007901b765489abead49d926f721d065a429c1',
  );

  const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  const sync = pbkdf2Sha1('123456', salt, 1000, 32);
  const asyncKey = await pbkdf2Sha1Async('123456', salt, 1000, 32, undefined, 250, noYield);
  assert.deepEqual(asyncKey, sync);
});

test('PBKDF2 asincrono reporta progreso creciente y termina en el total', async () => {
  const salt = utf8Encode('salt');
  const reports: Array<[number, number]> = [];
  const result = await pbkdf2Sha1Async(
    'password',
    salt,
    1000,
    32,
    (done, total) => reports.push([done, total]),
    200,
    noYield,
  );

  assert.equal(result.length, 32);
  assert.ok(reports.length > 1);
  for (let i = 1; i < reports.length; i++) {
    assert.ok(reports[i][0] > reports[i - 1][0]);
  }
  assert.deepEqual(reports[reports.length - 1], [2000, 2000]);
});

test('PBKDF2 asincrono rechaza iteraciones invalidas', async () => {
  await assert.rejects(
    () => pbkdf2Sha1Async('123456', utf8Encode('salt'), 0, 32, undefined, 100, noYield),
    /Iteraciones inválidas/,
  );
});
