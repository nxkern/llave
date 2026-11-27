import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

test('bóveda de respaldo: sube y baja el archivo cifrado sin ver secretos', async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'llave-vault-'));
  process.env.DATA_DIR = path.join(temp, 'data');
  process.env.KEYS_DIR = path.join(temp, 'keys');
  process.env.ADMIN_TOKEN = 'token-admin';
  process.env.BACKUP_TOKEN = 'token-backup';

  const { createServer } = await import('./index');
  const { createBackup } = await import('../src/core/backup');
  const { downloadBackupFromVault, uploadBackupToVault } = await import('../src/storage/backupVault');

  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(temp, { recursive: true, force: true });
  });

  const accountId = crypto.randomBytes(12).toString('hex');
  const deviceId = crypto.randomBytes(16).toString('hex');
  const secret = 'JBSWY3DPEHPK3PXP';
  const file = createBackup(
    {
      accounts: [
        {
          id: crypto.randomBytes(12).toString('hex'),
          alias: 'Banco VE',
          secret,
          algorithm: 'SHA256',
          period: 30,
          digits: 6,
          createdAt: Date.now(),
        },
      ],
    },
    '123456',
    { salt: crypto.randomBytes(16), iv: crypto.randomBytes(12) },
  );
  const blob = JSON.stringify(file);
  assert.ok(!blob.includes(secret));

  const request = async (method: string, url: string, body?: unknown, token?: string) => {
    const response = await fetch(`${base}${url}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'x-backup-token': token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      json: (await response.json()) as Record<string, unknown>,
    };
  };

  const denied = await request('PUT', '/api/backup', { accountId, deviceId, backup: blob });
  assert.equal(denied.status, 401);
  assert.equal(denied.json.error, 'unauthorized');

  const uploaded = await request(
    'PUT',
    '/api/backup',
    { accountId, deviceId, backup: blob },
    'token-backup',
  );
  assert.equal(uploaded.status, 201);
  assert.equal(uploaded.json.stored, true);

  const downloaded = await request(
    'GET',
    `/api/backup?accountId=${accountId}&deviceId=${deviceId}`,
    undefined,
    'token-backup',
  );
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.json.backup, blob);
  assert.ok(!String(downloaded.json.backup).includes(secret));

  // Reinstalar cambia el deviceId: la recuperación depende solo del accountId.
  const recovered = await request(
    'GET',
    `/api/backup?accountId=${accountId}&deviceId=${'f'.repeat(32)}`,
    undefined,
    'token-backup',
  );
  assert.equal(recovered.status, 200);
  assert.equal(recovered.json.backup, blob);

  const withoutDevice = await request(
    'GET',
    `/api/backup?accountId=${accountId}`,
    undefined,
    'token-backup',
  );
  assert.equal(withoutDevice.status, 200);
  assert.equal(withoutDevice.json.backup, blob);

  const missing = await request(
    'GET',
    `/api/backup?accountId=${'0'.repeat(24)}&deviceId=${deviceId}`,
    undefined,
    'token-backup',
  );
  assert.equal(missing.status, 404);
  assert.equal(missing.json.error, 'not_found');

  const invalid = await request(
    'PUT',
    '/api/backup',
    { accountId, deviceId, backup: '{"format":"otro","version":1}' },
    'token-backup',
  );
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.error, 'unsupported_backup');

  const adminAuthorized = await fetch(`${base}/api/backup?accountId=${accountId}&deviceId=${deviceId}`, {
    headers: { 'x-admin-token': 'token-admin' },
  });
  assert.equal(adminAuthorized.status, 200);

  // El cliente que usa la app sube y baja el mismo blob sin conocer secretos.
  const appConfig = { url: base, deviceId, accountId, backupToken: 'token-backup' };
  const viaApp = await uploadBackupToVault(appConfig, blob);
  assert.equal(viaApp.stored, true);
  const pulledByApp = await downloadBackupFromVault(appConfig);
  assert.equal(pulledByApp.backup, blob);
  await assert.rejects(
    () => downloadBackupFromVault({ ...appConfig, backupToken: 'token-erróneo' }),
    /unauthorized/,
  );

  const auditResponse = await fetch(`${base}/api/audit`, {
    headers: { 'x-admin-token': 'token-admin' },
  });
  const auditBody = (await auditResponse.json()) as {
    events: Array<{ event: string; accountHash: string }>;
  };
  const events = auditBody.events.map((entry) => entry.event);
  assert.ok(events.includes('backup_upload'));
  assert.ok(events.includes('backup_download'));
  assert.ok(!JSON.stringify(auditBody.events).includes(accountId));
  assert.ok(!JSON.stringify(auditBody.events).includes('Banco VE'));
});
