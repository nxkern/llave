import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

test('inscripción para integraciones entrega QR, URL y accountId', async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'llave-integration-'));
  process.env.DATA_DIR = path.join(temp, 'data');
  process.env.KEYS_DIR = path.join(temp, 'keys');
  process.env.ADMIN_TOKEN = 'token-de-integracion';
  delete process.env.PUBLIC_URL;

  const { createServer } = await import('./index');
  const { parseOtpauth } = await import('../src/core/otpauth');
  const { totp } = await import('../src/core/totp');

  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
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

  const denied = await post('/api/integrations/enroll', { alias: 'Banco demo' });
  assert.equal(denied.status, 401);
  assert.equal(denied.json.error, 'unauthorized');

  const badIssuer = await post(
    '/api/integrations/enroll',
    { alias: 'Banco demo', issuer: 'Banco <script>' },
    { 'x-admin-token': 'token-de-integracion' },
  );
  assert.equal(badIssuer.status, 400);
  assert.equal(badIssuer.json.error, 'invalid_issuer');

  const enrolled = await post(
    '/api/integrations/enroll',
    { alias: 'Banco demo', issuer: 'Banco de Venezuela' },
    { 'x-admin-token': 'token-de-integracion' },
  );
  assert.equal(enrolled.status, 201);
  assert.equal(enrolled.json.issuer, 'Banco de Venezuela');
  const uri = String(enrolled.json.uri);
  const accountId = String(enrolled.json.accountId);
  const qr = String(enrolled.json.qr);
  assert.match(accountId, /^[a-f0-9]{24}$/);
  assert.match(qr, /^data:image\/svg\+xml;base64,/);

  const parsed = parseOtpauth(uri);
  assert.ok(parsed);
  assert.equal(parsed.serverUrl, base);
  assert.equal(parsed.accountId, accountId);
  assert.equal(parsed.issuer, 'Banco de Venezuela');

  const code = totp(parsed.secret, Date.now(), parsed.period, parsed.digits, 0, 'SHA256').code;
  const verified = await post('/api/verify', { accountId, code, deviceId: 'laptop-demo' });
  assert.equal(verified.status, 200);
  assert.equal(verified.json.valid, true);

  const direct = await post('/api/enroll', { alias: 'Cuenta directa', issuer: 'Banesco' });
  assert.equal(direct.status, 201);
  assert.equal(parseOtpauth(String(direct.json.uri))?.issuer, 'Banesco');

  const auditResponse = await fetch(`${base}/api/audit`, {
    headers: { 'x-admin-token': 'token-de-integracion' },
  });
  const auditBody = (await auditResponse.json()) as { events: Array<{ event: string }> };
  assert.ok(auditBody.events.some((event) => event.event === 'enroll_integration'));
  assert.ok(!JSON.stringify(auditBody.events).includes('Banco demo'));
});
