import { performance } from 'node:perf_hooks';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { base32Encode } from './src/core/base32';
import { utf8Encode } from './src/core/bytes';
import { makePinRecord, verifyPin } from './src/core/auth';
import { encryptText, decryptText } from './src/core/aes';
import { scoreRisk, sovereignRiskModel, featuresFromAttempts } from './src/core/risk';
import { totp, verifyTotp } from './src/core/totp';

function bench(name: string, iterations: number, fn: () => void) {
  const warmup = Math.min(200, Math.floor(iterations / 10));
  for (let i = 0; i < warmup; i++) fn();
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const total = performance.now() - start;
  console.log(`${name.padEnd(34)} ${(total / iterations).toFixed(4)} ms/op  (${iterations} ops)`);
}

const secret = base32Encode(utf8Encode('12345678901234567890123456789012'));
const pinRecord = makePinRecord('123456', utf8Encode('0123456789abcdef'));
const key = utf8Encode('0123456789abcdef0123456789abcdef');
const payload = JSON.stringify(
  Array.from({ length: 10 }, (_, i) => ({
    id: `id-${i}`,
    alias: `Cuenta ${i}`,
    secret,
    algorithm: 'SHA256',
    period: 30,
    digits: 6,
  })),
);
const envelope = encryptText(payload, key, utf8Encode('0123456789ab'));
const features = featuresFromAttempts({
  failedAttempts: 6,
  intervalsMs: [1200, 300, 9000],
  hour: 3,
  driftSec: 30,
  newDevice: true,
  distinctSources: 3,
});

console.log('\n=== MICRO-BENCHMARK (Node, mismo proceso) ===');
bench('TOTP SHA-1', 20_000, () => totp(secret, Date.now(), 30, 6, 0, 'SHA1'));
bench('TOTP SHA-256', 20_000, () => totp(secret, Date.now(), 30, 6, 0, 'SHA256'));
bench('TOTP SHA-512', 20_000, () => totp(secret, Date.now(), 30, 6, 0, 'SHA512'));
const code = totp(secret, Date.now(), 30, 6, 0, 'SHA256').code;
bench('verifyTotp +/-1 paso', 10_000, () =>
  verifyTotp(secret, code, Date.now(), { period: 30, digits: 6, algorithm: 'SHA256', window: 1 }),
);
bench('AES-256-GCM cifrar 10 cuentas', 5_000, () =>
  encryptText(payload, key, utf8Encode('0123456789ab')),
);
bench('AES-256-GCM descifrar 10 cuentas', 5_000, () => decryptText(envelope, key));
bench('scoreRisk (6 senales)', 20_000, () => scoreRisk(features));
bench('verifyPin (PBKDF2 20k iter.)', 200, () => verifyPin('123456', pinRecord));
bench('makePinRecord (PBKDF2 20k iter.)', 100, () =>
  makePinRecord('123456', utf8Encode('0123456789abcdef')),
);
const tModel = performance.now();
const model = sovereignRiskModel();
console.log(
  `${'sovereignRiskModel (entrenamiento)'.padEnd(34)} ${(performance.now() - tModel).toFixed(3)} ms total (300 epocas)`,
);
console.log('score de ejemplo:', JSON.stringify(scoreRisk(features, model)));

async function serverBench() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'llave-bench-'));
  process.env.DATA_DIR = path.join(temp, 'data');
  process.env.KEYS_DIR = path.join(temp, 'keys');
  process.env.ADMIN_TOKEN = 'bench-token';
  const { createServer } = await import('./server/index');
  const { parseOtpauth } = await import('./src/core/otpauth');
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = async (url: string, body: unknown) => {
    const response = await fetch(`${base}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await response.json()) as Record<string, unknown>;
  };

  const times: number[] = [];
  let lastToken = '';
  for (let i = 0; i < 5; i++) {
    const enrolled = await post('/api/enroll', { alias: `Bench ${i}` });
    const parsed = parseOtpauth(String(enrolled.uri));
    if (!parsed) throw new Error('URI invalida');
    const code = totp(parsed.secret, Date.now(), 30, 6, 0, 'SHA256').code;
    const start = performance.now();
    const verified = await post('/api/verify', {
      accountId: enrolled.accountId,
      code,
      deviceId: `device-${i}`,
    });
    times.push(performance.now() - start);
    if (!verified.valid) throw new Error(JSON.stringify(verified));
    lastToken = String(verified.token);
  }
  const sessionStart = performance.now();
  const session = await post('/api/session', { token: lastToken });
  console.log(
    `POST /api/session (JWT valido): ${(performance.now() - sessionStart).toFixed(3)} ms (${JSON.stringify(session)})`,
  );
  console.log(
    `POST /api/verify (HTTP real, 5 muestras): ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} ms/req`,
  );
  console.log('  muestras:', times.map((t) => t.toFixed(1)).join(', '));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(temp, { recursive: true, force: true });
}

await serverBench();
console.log('=== FIN ===\n');
