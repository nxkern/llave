import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BACKUP_ITERATIONS,
  createBackup,
  createBackupAsync,
  deriveBackupKey,
  deriveBackupKeyAsync,
  readBackup,
  readBackupAsync,
} from '../src/core/backup';
import { bytesToHex } from '../src/core/bytes';
import type { Account } from '../src/storage/storage';

const noYield = async () => {};

const account: Account = {
  id: 'a'.repeat(24),
  alias: 'Banco VE',
  secret: 'JBSWY3DPEHPK3PXP',
  algorithm: 'SHA256',
  period: 30,
  digits: 6,
  createdAt: 1_700_000_000_000,
};

const random = {
  salt: new Uint8Array(16).fill(7),
  iv: new Uint8Array(12).fill(3),
};

test('crear respaldo de forma asincronica produce exactamente el mismo archivo', async () => {
  const content = { accounts: [account] };
  const reports: number[] = [];
  const sync = createBackup(content, '123456', random, 1_700_000_000_000);
  const asyncFile = await createBackupAsync(
    content,
    '123456',
    random,
    1_700_000_000_000,
    (done) => reports.push(done),
    noYield,
  );

  assert.deepEqual(asyncFile, sync);
  assert.ok(reports.length > 1);
  assert.equal(reports[reports.length - 1], BACKUP_ITERATIONS * 2);
});

test('abrir respaldo de forma asincronica usa la misma clave y reporta avance', async () => {
  const file = createBackup({ accounts: [account] }, '123456', random);
  const reports: Array<[number, number]> = [];
  const opened = await readBackupAsync(
    file,
    '123456',
    (done, total) => reports.push([done, total]),
    noYield,
  );

  assert.deepEqual(opened, readBackup(file, '123456'));
  assert.deepEqual(reports[reports.length - 1], [BACKUP_ITERATIONS * 2, BACKUP_ITERATIONS * 2]);
});

test('la derivacion asincronica respeta la separacion de dominio del respaldo', async () => {
  const saltHex = bytesToHex(random.salt);
  const sync = deriveBackupKey('123456', saltHex, BACKUP_ITERATIONS);
  const asyncKey = await deriveBackupKeyAsync('123456', saltHex, BACKUP_ITERATIONS, undefined, noYield);
  assert.deepEqual(asyncKey, sync);
});
