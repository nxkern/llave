import assert from 'node:assert/strict';
import test from 'node:test';

import { decryptText, encryptText } from '../src/core/aes';
import { base32Decode, base32Encode } from '../src/core/base32';
import { utf8Encode } from '../src/core/bytes';
import { hmac } from '../src/core/hmac';
import { makeSeed } from '../src/core/seed';
import { totp, verifyTotp } from '../src/core/totp';
import { DEFAULT_WEIGHTS, featuresFromAttempts, scoreRisk, sovereignRiskModel, trainRiskModel } from '../src/core/risk';
import type { RiskObservation } from '../src/core/risk';

const KEY_SHA256 = base32Encode(utf8Encode('12345678901234567890123456789012'));
const KEY_SHA512 = base32Encode(
  utf8Encode(
    '1234567890123456789012345678901234567890123456789012345678901234',
  ),
);

test('HMAC-SHA256 y HMAC-SHA512 (RFC 4231)', () => {
  const key = new Uint8Array(20).fill(0x0b);
  assert.equal(
    Buffer.from(hmac(key, 'Hi There', 'SHA256')).toString('hex'),
    'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
  );
  assert.equal(
    Buffer.from(hmac(key, 'Hi There', 'SHA512')).toString('hex'),
    '87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854',
  );
});

test('TOTP SHA-256 y SHA-512 contra vectores RFC 6238', () => {
  assert.equal(totp(KEY_SHA256, 59_000, 30, 8, 0, 'SHA256').code, '46119246');
  assert.equal(totp(KEY_SHA512, 59_000, 30, 8, 0, 'SHA512').code, '90693936');
  assert.equal(totp(KEY_SHA256, 1111111109_000, 30, 8, 0, 'SHA256').code, '68084774');
  assert.equal(totp(KEY_SHA512, 1111111109_000, 30, 8, 0, 'SHA512').code, '25091201');
});

test('Base32 ida y vuelta', () => {
  const bytes = utf8Encode('semilla soberana 123');
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes);
});

test('AES-256-GCM cifra, descifra y detecta manipulación', () => {
  const key = new Uint8Array(32).fill(9);
  const iv = new Uint8Array(12).fill(1);
  const envelope = encryptText('clave SúperSecreta🔐', key, iv);
  assert.equal(envelope.alg, 'AES-256-GCM');
  assert.equal(decryptText(envelope, key), 'clave SúperSecreta🔐');

  const tampered = { ...envelope, data: envelope.data.slice(0, -2) + '00' };
  assert.throws(() => decryptText(tampered, key));
  assert.throws(() => encryptText('x', new Uint8Array(16), iv));
});

test('generación de semilla CSPRNG y URI otpauth', () => {
  const seed = makeSeed(new Uint8Array(32).fill(4), {
    issuer: 'Banco VE',
    label: 'maria',
    algorithm: 'SHA256',
  });
  assert.equal(base32Decode(seed.secret).length, 32);
  assert.match(seed.uri, /^otpauth:\/\/totp\//);
  assert.match(seed.uri, /algorithm=SHA256/);
  assert.match(seed.uri, /secret=/);
});

test('verificación TOTP detecta deriva de un paso', () => {
  const secret = KEY_SHA256;
  const now = 1234567890_000;
  const code = totp(secret, now - 30_000, 30, 6, 0, 'SHA256').code;
  const result = verifyTotp(secret, code, now, { algorithm: 'SHA256' });
  assert.equal(result.valid, true);
  assert.equal(result.driftSteps, -1);
  assert.equal(verifyTotp(secret, '000000', now, { algorithm: 'SHA256' }).valid, false);
});

test('modelo de riesgo puntúa ráfaga distribuida como alta', () => {
  const model = sovereignRiskModel();
  const clean = scoreRisk(
    featuresFromAttempts({ failedAttempts: 0, intervalsMs: [], hour: 12 }),
    model,
  );
  const attack = scoreRisk(
    featuresFromAttempts({
      failedAttempts: 9,
      intervalsMs: [800, 900, 700],
      hour: 3,
      newDevice: true,
      distinctSources: 5,
    }),
    model,
  );
  assert.equal(clean.level, 'low');
  assert.equal(attack.level, 'high');
  assert.ok(attack.score > clean.score);
});

test('entrenamiento local reduce la pérdida', () => {
  const samples: RiskObservation[] = [
    { attemptRate: 0, burstiness: 0, offHours: 0, drift: 0, newDevice: 0, distributed: 0, label: 0 },
    { attemptRate: 1, burstiness: 1, offHours: 1, drift: 1, newDevice: 1, distributed: 1, label: 1 },
  ];
  const trained = trainRiskModel(samples, 200, 0.2);
  const loss = (weights: ReturnType<typeof trainRiskModel>) =>
    samples.reduce((total, sample) => {
      const p = scoreRisk(sample, weights).score;
      return total - (sample.label * Math.log(p) + (1 - sample.label) * Math.log(1 - p));
    }, 0) / samples.length;

  assert.ok(loss(trained) < loss(DEFAULT_WEIGHTS));
});
