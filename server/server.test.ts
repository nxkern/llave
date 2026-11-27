import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

test('flujo soberano completo: alta, verificación, replay, sesión y auditoría', async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'llave-server-'));
  process.env.DATA_DIR = path.join(temp, 'data');
  process.env.KEYS_DIR = path.join(temp, 'keys');
  process.env.ADMIN_TOKEN = 'token-de-prueba';

  const { createServer } = await import('./index');
  const { parseOtpauth } = await import('../src/core/otpauth');
  const { totp } = await import('../src/core/totp');

  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(temp, { recursive: true, force: true });
  });

  const post = async (url: string, body: unknown, headers: Record<string, string> = {}) => {
    const response = await fetch(`${base}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    return { status: response.status, json: (await response.json()) as Record<string, unknown> };
  };

  const health = await fetch(`${base}/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

  const enroll = await post('/api/enroll', { alias: 'Banco Venezuela' });
  assert.equal(enroll.status, 201);
  const accountId = enroll.json.accountId as string;
  const uri = enroll.json.uri as string;
  assert.match(accountId, /^[a-f0-9]{24}$/);
  assert.match(uri, /algorithm=SHA256/);

  const parsed = parseOtpauth(uri);
  assert.ok(parsed);
  const code = totp(parsed.secret, Date.now(), 30, 6, 0, 'SHA256').code;

  const valid = await post('/api/verify', { accountId, code, deviceId: 'dispositivo-1' });
  assert.equal(valid.status, 200);
  assert.equal(valid.json.valid, true);
  const token = valid.json.token as string;
  assert.equal(token.split('.').length, 3);

  // Una plataforma propia puede verificar el JWT con la clave pública local.
  const keyResponse = await fetch(`${base}/api/public-key`);
  assert.equal(keyResponse.status, 200);
  const keyBody = (await keyResponse.json()) as { alg: string; kid: string; publicKey: string };
  assert.equal(keyBody.alg, 'EdDSA');
  const [header, payload, signature] = token.split('.');
  assert.equal(
    crypto.verify(
      null,
      Buffer.from(`${header}.${payload}`),
      crypto.createPublicKey(keyBody.publicKey),
      Buffer.from(signature, 'base64url'),
    ),
    true,
  );

  const replay = await post('/api/verify', { accountId, code, deviceId: 'dispositivo-1' });
  assert.equal(replay.status, 409);
  assert.equal(replay.json.error, 'token_replayed');

  const session = await post('/api/session', { token });
  assert.equal(session.status, 200);
  assert.equal(session.json.scope, 'mfa');

  const forged = await post('/api/session', { token: `${token.slice(0, -2)}xx` });
  assert.equal(forged.status, 401);

  const invalid = await post('/api/verify', {
    accountId,
    code: code === '000000' ? '111111' : '000000',
    deviceId: 'dispositivo-1',
  });
  assert.ok(invalid.status === 401 || invalid.status === 423);

  const badInput = await post('/api/verify', { accountId: '../ruta', code: 'abc' });
  assert.equal(badInput.status, 400);

  const noAudit = await fetch(`${base}/api/audit`);
  assert.equal(noAudit.status, 403);
  const withAudit = await fetch(`${base}/api/audit`, {
    headers: { 'x-admin-token': 'token-de-prueba' },
  });
  assert.equal(withAudit.status, 200);
  const auditBody = (await withAudit.json()) as { events: unknown[] };
  assert.ok(auditBody.events.length >= 3);
  assert.ok(!JSON.stringify(auditBody.events).includes('Banco Venezuela'));
});
