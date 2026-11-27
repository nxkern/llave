import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_ITERATIONS,
  BackupFailure,
  createBackup,
  deriveBackupKey,
  mergeAccounts,
  readBackup,
} from '../src/core/backup';
import { pbkdf2Sha1 } from '../src/core/pbkdf2';
import { hexToBytes } from '../src/core/bytes';
import type { Account } from '../src/storage/storage';

const account = (id: string, alias: string): Account => ({
  id,
  alias,
  secret: 'JBSWY3DPEHPK3PXP',
  algorithm: 'SHA256',
  period: 30,
  digits: 6,
  createdAt: 1_700_000_000_000,
});

const random = {
  salt: new Uint8Array(16).fill(7),
  iv: new Uint8Array(12).fill(3),
};

function expectCode(code: string, fn: () => unknown) {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof BackupFailure);
    assert.equal(error.code, code);
    return true;
  });
}

test('el respaldo cifrado se exporta y se importa íntegro', () => {
  const content = {
    accounts: [account('a'.repeat(24), 'Banco VE'), account('b'.repeat(24), 'Correo')],
    service: {
      url: 'http://127.0.0.1:8787',
      deviceId: 'c'.repeat(32),
      accountId: 'd'.repeat(24),
    },
  };
  const file = createBackup(content, '123456', random, 1_700_000_000_000);
  assert.equal(file.format, 'llave-backup');
  assert.equal(file.version, 1);
  assert.equal(file.kdf.iterations, BACKUP_ITERATIONS);
  assert.match(file.kdf.salt, /^[0-9a-f]{32}$/);
  assert.doesNotMatch(JSON.stringify(file), /JBSWY3DPEHPK3PXP/);
  assert.deepEqual(readBackup(file, '123456'), content);
});

test('el JWT del servicio nunca entra en el respaldo', () => {
  const file = createBackup(
    {
      accounts: [account('a'.repeat(24), 'Banco VE')],
      service: { url: 'http://127.0.0.1:8787', deviceId: 'e'.repeat(32), token: 'secreto-jwt' } as never,
    },
    '123456',
    random,
  );
  assert.doesNotMatch(JSON.stringify(file), /secreto-jwt/);
  const opened = readBackup(file, '123456');
  assert.equal((opened.service as Record<string, unknown> | undefined)?.token, undefined);
});

test('un PIN incorrecto o un archivo modificado falla con el mismo error', () => {
  const file = createBackup({ accounts: [account('a'.repeat(24), 'Banco')] }, '123456', random);
  expectCode('wrong_pin_or_modified', () => readBackup(file, '654321'));

  const tampered = { ...file, data: { ...file.data, data: `${file.data.data.slice(0, -2)}00` } };
  expectCode('wrong_pin_or_modified', () => readBackup(tampered, '123456'));
});

test('la cabecera del respaldo se valida antes de derivar la clave', () => {
  const file = createBackup({ accounts: [] }, '123456', random);
  expectCode('invalid_format', () => readBackup({ ...file, format: 'otro' }, '123456'));
  expectCode('unsupported_version', () => readBackup({ ...file, version: 99 }, '123456'));
  expectCode('invalid_format', () =>
    readBackup({ ...file, kdf: { ...file.kdf, iterations: 1 } }, '123456'),
  );
  expectCode('invalid_pin', () => readBackup(file, 'abc'));
});

test('la clave del respaldo no es reutilizable como hash del PIN', () => {
  const derived = deriveBackupKey('123456', '07'.repeat(16), BACKUP_ITERATIONS);
  const pinHash = pbkdf2Sha1('123456', hexToBytes('07'.repeat(16)), BACKUP_ITERATIONS);
  assert.notDeepEqual(derived, pinHash);
});

test('se rechazan cuentas mal formadas y listas excesivas', () => {
  expectCode('invalid_content', () =>
    createBackup({ accounts: [{ ...account('a'.repeat(24), 'Banco'), algorithm: 'MD5' as never }] }, '123456', random),
  );
  expectCode('invalid_content', () =>
    createBackup({ accounts: Array.from({ length: 501 }, (_, i) => account(i.toString(16).padStart(24, '0'), 'x')) }, '123456', random),
  );
});

test('la importación fusiona por id y no sobrescribe secretos presentes', () => {
  const current = [account('a'.repeat(24), 'Actual')];
  const incoming = [account('a'.repeat(24), 'Vieja'), account('b'.repeat(24), 'Nueva')];
  const result = mergeAccounts(current, incoming);
  assert.equal(result.added, 1);
  assert.equal(result.skipped, 1);
  assert.equal(result.accounts.length, 2);
  assert.equal(result.accounts[0].alias, 'Actual');
  assert.equal(result.accounts[1].alias, 'Nueva');
});
