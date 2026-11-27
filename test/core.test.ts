import assert from 'node:assert/strict';
import test from 'node:test';

import { base32Decode } from '../src/core/base32';
import { bytesToHex, hexToBytes, utf8Encode } from '../src/core/bytes';
import { hmacSha1 } from '../src/core/hmac';
import { issuerTheme } from '../src/core/issuerTheme';
import { makePinRecord, verifyPin } from '../src/core/auth';
import { parseOtpauth } from '../src/core/otpauth';
import { pbkdf2Sha1 } from '../src/core/pbkdf2';
import { sha1 } from '../src/core/sha1';
import { totp } from '../src/core/totp';

// Vectores oficiales RFC 6238. La clave ASCII "12345678901234567890" en Base32:
const RFC_KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test('SHA-1 de "abc"', () => {
  assert.equal(
    bytesToHex(sha1(utf8Encode('abc'))),
    'a9993e364706816aba3e25717850c26c9cd0d89d',
  );
});

test('HMAC-SHA1 vector RFC 2202', () => {
  // key = 0x0b * 20, data = "Hi There"
  const key = new Uint8Array(20).fill(0x0b);
  assert.equal(
    bytesToHex(hmacSha1(key, 'Hi There')),
    'b617318655057264e28bc0b6fb378c8ef146be00',
  );
});

test('PBKDF2-HMAC-SHA1 vectores RFC 6070', () => {
  const vectors: Array<[number, string]> = [
    [1, '0c60c80f961f0e71f3a9b524af6012062fe037a6'],
    [2, 'ea6c014dc72d6f8ccd1ed92ace1d41f0d8de8957'],
    [4096, '4b007901b765489abead49d926f721d065a429c1'],
  ];
  for (const [iterations, expected] of vectors) {
    assert.equal(
      bytesToHex(pbkdf2Sha1('password', utf8Encode('salt'), iterations, 20)),
      expected,
    );
  }
});

test('Base32 decodifica y rechaza caracteres inválidos', () => {
  assert.equal(bytesToHex(base32Decode('JBSWY3DPEHPK3PXP')), '48656c6c6f21deadbeef');
  assert.throws(() => base32Decode('_clave_'), /Base32|válida|contentener|contener/);
});

test('TOTP coincide con los vectores RFC 6238 (6 y 8 dígitos)', () => {
  const times = [59, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000];
  const expected8 = ['94287082', '07081804', '14050471', '89005924', '69279037', '65353130'];
  const expected6 = ['287082', '081804', '050471', '005924', '279037', '353130'];

  times.forEach((time, index) => {
    assert.equal(totp(RFC_KEY, time * 1000, 30, 8).code, expected8[index]);
    assert.equal(totp(RFC_KEY, time * 1000, 30, 6).code, expected6[index]);
  });
});

test('el desfase del reloj desplaza el código un período', () => {
  const time = 1234567890 * 1000;
  assert.equal(
    totp(RFC_KEY, time, 30, 6, 30).code,
    totp(RFC_KEY, time + 30_000, 30, 6, 0).code,
  );
});

test('el contador de tiempo informa cuánto falta', () => {
  const result = totp(RFC_KEY, 59_000, 30, 6);
  assert.equal(result.step, 1);
  assert.ok(result.remainingMs > 0 && result.remainingMs <= 30_000);
});

test('parsea una URI otpauth://', () => {
  const parsed = parseOtpauth(
    'otpauth://totp/GitHub:maria?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&period=30&digits=6',
  );
  assert.deepEqual(parsed, {
    label: 'maria',
    issuer: 'GitHub',
    secret: 'JBSWY3DPEHPK3PXP',
    period: 30,
    digits: 6,
    algorithm: 'SHA1',
    serverUrl: undefined,
    accountId: undefined,
  });
  assert.equal(issuerTheme(parsed?.issuer, parsed?.label).id, 'github');
  assert.equal(parseOtpauth('https://ejemplo.com'), null);
});

test('la URI otpauth puede traer la URL del servicio soberano', () => {
  const parsed = parseOtpauth(
    'otpauth://totp/Llave%20Soberana:Banco?secret=JBSWY3DPEHPK3PXP' +
      '&issuer=Llave%20Soberana&algorithm=SHA256&x-llave-server=http%3A%2F%2F127.0.0.1%3A8787' +
      '&x-llave-account=3456cb5e37cf9d01d32f7293',
  );
  assert.equal(parsed?.algorithm, 'SHA256');
  assert.equal(parsed?.serverUrl, 'http://127.0.0.1:8787');
  assert.equal(parsed?.accountId, '3456cb5e37cf9d01d32f7293');

  const malicious = parseOtpauth(
    'otpauth://totp/Llave:Banco?secret=JBSWY3DPEHPK3PXP&x-llave-server=javascript%3Aalert(1)',
  );
  assert.equal(malicious?.serverUrl, undefined);
});

test('el PIN se verifica contra el hash derivado', () => {
  const record = makePinRecord('123456', hexToBytes('a1'.repeat(16)));
  assert.equal(record.hash.length, 64);
  assert.equal(verifyPin('123456', record), true);
  assert.equal(verifyPin('654321', record), false);
  assert.equal(verifyPin('abc', record), false);
});
