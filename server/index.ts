import crypto from 'node:crypto';
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config';
import { generateKeys } from './keys';
import { signJwt, verifyJwt } from './jwt';
import { RateLimiter } from './limits';
import {
  addFailure,
  anonymize,
  audit,
  backupKey,
  clearFailures,
  createAccount,
  getAccount,
  getBackup,
  getFailures,
  initStore,
  isKnownDevice,
  isStepUsed,
  markStepUsed,
  putBackup,
  readSeed,
  recentAudit,
  rememberDevice,
} from './store';
import { featuresFromAttempts, scoreRisk, sovereignRiskModel } from '../src/core/risk';
import { withLlaveParams } from '../src/core/otpauth';
import { verifyTotp } from '../src/core/totp';
import { qrDataUri } from './qr';

const keys = generateKeys();
initStore(keys.masterKey);
const limiter = new RateLimiter();
const riskModel = sovereignRiskModel();

type Json = Record<string, unknown>;

function securityHeaders(res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  res.setHeader('Access-Control-Allow-Origin', config.allowedOrigin);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-token, x-backup-token');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
}

function send(res: ServerResponse, status: number, body: Json) {
  if (res.headersSent) return;
  securityHeaders(res);
  res.statusCode = status;
  res.end(JSON.stringify(body));
}

function clientIp(req: IncomingMessage): string {
  return (req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}

function readBody(req: IncomingMessage, maxBytes = config.maxBodyBytes): Promise<Json> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('body_too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          reject(new Error('invalid_body'));
          return;
        }
        resolve(value as Json);
      } catch {
        reject(new Error('invalid_body'));
      }
    });
    req.on('error', reject);
  });
}

function text(value: unknown, maxLength = 128): string | null {
  if (typeof value !== 'string' || !value || value.length > maxLength) return null;
  return value;
}

/** Alias e issuer comparten la misma validación estricta; el issuer viaja en la URI. */
function validName(value: unknown): string | null {
  const name = text(value, 64);
  return name && /^[\p{L}\p{N} ._-]{1,64}$/u.test(name) ? name : null;
}

function limited(key: string, max: number): boolean {
  return limiter.allow(key, max, config.rate.windowMs);
}

function isAdmin(req: IncomingMessage): boolean {
  return Boolean(config.adminToken && req.headers['x-admin-token'] === config.adminToken);
}

/** La bóveda usa su propio token para no mezclar permisos de integración y respaldo. */
function isBackupAuthorized(req: IncomingMessage): boolean {
  return Boolean(
    (config.backupToken && req.headers['x-backup-token'] === config.backupToken) ||
      isAdmin(req),
  );
}

function backupIdentifiers(
  accountId: unknown,
  deviceId: unknown,
  requireDevice = true,
): { accountId: string; deviceId: string } | null {
  const account = text(accountId, 24);
  const device = text(deviceId, 64);
  if (!account || !/^[a-f0-9]{24}$/.test(account)) return null;
  if (requireDevice && (!device || !/^[a-f0-9]{16,64}$/.test(device))) return null;
  return { accountId: account, deviceId: device ?? '' };
}

function tooMany(res: ServerResponse) {
  send(res, 429, { error: 'too_many_requests', retryAfterSec: 60 });
}

export function createServer() {
  return http.createServer((req, res) => {
    req.setTimeout(5000, () => req.destroy());

    if (req.method === 'OPTIONS') {
      securityHeaders(res);
      res.statusCode = 204;
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const path = url.pathname;

    if (path === '/health' && req.method === 'GET') {
      send(res, 200, { status: 'ok', service: 'Llave Soberana', version: '1.0.1', now: Date.now() });
      return;
    }

    // La clave pública no es secreto: permite a plataformas propias verificar
    // los JWT sin depender de un proveedor externo de identidad.
    if (path === '/api/public-key' && req.method === 'GET') {
      send(res, 200, {
        alg: 'EdDSA',
        kid: keys.keyId,
        publicKey: keys.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      });
      return;
    }

    void (async () => {
      try {
        if (path === '/api/enroll' && req.method === 'POST') {
          if (!limited('global', config.rate.globalMax) || !limited(`ip:${anonymize(clientIp(req))}`, 10)) {
            tooMany(res);
            return;
          }
          const body = await readBody(req);
          const alias = validName(body.alias);
          if (!alias) {
            send(res, 400, { error: 'invalid_alias' });
            return;
          }
          const issuer = body.issuer === undefined ? undefined : validName(body.issuer) ?? undefined;
          if (body.issuer !== undefined && !issuer) {
            send(res, 400, { error: 'invalid_issuer' });
            return;
          }
          const account = createAccount(alias, issuer);
          audit({
            event: 'enroll',
            accountHash: anonymize(account.accountId),
            sourceHash: anonymize(clientIp(req)),
            outcome: 'created',
          });
          // La semilla se entrega una sola vez; después solo existe cifrada en disco.
          send(res, 201, account);
          return;
        }

        if (path === '/api/integrations/enroll' && req.method === 'POST') {
          if (!isAdmin(req)) {
            send(res, 401, { error: 'unauthorized' });
            return;
          }
          if (
            !limited('global', config.rate.globalMax) ||
            !limited(`ip:${anonymize(clientIp(req))}`, 10)
          ) {
            tooMany(res);
            return;
          }
          const body = await readBody(req);
          const alias = validName(body.alias);
          if (!alias) {
            send(res, 400, { error: 'invalid_alias' });
            return;
          }
          const issuer = body.issuer === undefined ? undefined : validName(body.issuer) ?? undefined;
          if (body.issuer !== undefined && !issuer) {
            send(res, 400, { error: 'invalid_issuer' });
            return;
          }

          const account = createAccount(alias, issuer);
          const host = req.headers.host ?? `127.0.0.1:${config.port}`;
          const publicUrl = (config.publicUrl || `http://${host}`).replace(/\/$/, '');
          if (!/^https?:\/\/[^\s/]+/i.test(publicUrl)) {
            send(res, 500, { error: 'invalid_public_url' });
            return;
          }

          const uri = withLlaveParams(account.uri, {
            serverUrl: publicUrl,
            accountId: account.accountId,
          });
          const qr = await qrDataUri(uri);
          audit({
            event: 'enroll_integration',
            accountHash: anonymize(account.accountId),
            sourceHash: anonymize(clientIp(req)),
            outcome: 'created',
          });
          send(res, 201, { ...account, uri, qr, serverUrl: publicUrl });
          return;
        }

        // Bóveda soberana: el servidor guarda el archivo cifrado tal cual. Nunca recibe el PIN
        // ni puede descifrar las semillas; el token solo controla el acceso al depósito.
        if (path === '/api/backup' && (req.method === 'PUT' || req.method === 'POST')) {
          if (!isBackupAuthorized(req)) {
            send(res, 401, { error: 'unauthorized' });
            return;
          }
          if (
            !limited('global', config.rate.globalMax) ||
            !limited(`ip:${anonymize(clientIp(req))}`, 10)
          ) {
            tooMany(res);
            return;
          }
          const body = await readBody(req, config.backupMaxBytes);
          const ids = backupIdentifiers(body.accountId, body.deviceId);
          const blob = text(body.backup, config.backupMaxBytes);
          if (!ids || !blob) {
            send(res, 400, { error: 'invalid_backup' });
            return;
          }
          let parsed: unknown;
          try {
            parsed = JSON.parse(blob);
          } catch {
            send(res, 400, { error: 'invalid_backup' });
            return;
          }
          if (
            !parsed ||
            typeof parsed !== 'object' ||
            (parsed as Json).format !== 'llave-backup' ||
            (parsed as Json).version !== 1
          ) {
            send(res, 400, { error: 'unsupported_backup' });
            return;
          }

          const stored = putBackup(ids.accountId, blob);
          audit({
            event: 'backup_upload',
            accountHash: backupKey(ids.accountId),
            sourceHash: anonymize(clientIp(req)),
            outcome: 'created',
          });
          send(res, 201, { stored: true, createdAt: stored.createdAt, size: stored.size });
          return;
        }

        if (path === '/api/backup' && req.method === 'GET') {
          if (!isBackupAuthorized(req)) {
            send(res, 401, { error: 'unauthorized' });
            return;
          }
          if (
            !limited('global', config.rate.globalMax) ||
            !limited(`ip:${anonymize(clientIp(req))}`, 10)
          ) {
            tooMany(res);
            return;
          }
          const ids = backupIdentifiers(
            url.searchParams.get('accountId'),
            url.searchParams.get('deviceId'),
            false,
          );
          if (!ids) {
            send(res, 400, { error: 'invalid_backup' });
            return;
          }
          const stored = getBackup(ids.accountId);
          audit({
            event: 'backup_download',
            accountHash: backupKey(ids.accountId),
            sourceHash: anonymize(clientIp(req)),
            outcome: stored ? 'valid' : 'missing',
          });
          if (!stored) {
            send(res, 404, { error: 'not_found' });
            return;
          }
          send(res, 200, { backup: stored.blob, createdAt: stored.createdAt });
          return;
        }

        if (path === '/api/verify' && req.method === 'POST') {
          if (
            !limited('global', config.rate.globalMax) ||
            !limited(`ip:${anonymize(clientIp(req))}`, config.rate.ipMax)
          ) {
            tooMany(res);
            return;
          }
          const body = await readBody(req);
          const accountId = text(body.accountId, 24);
          const code = text(body.code, 8);
          const deviceId = text(body.deviceId, 128) ?? '';
          if (!accountId || !/^[a-f0-9]{24}$/.test(accountId) || !code || !/^\d{6,8}$/.test(code)) {
            send(res, 400, { error: 'invalid_input' });
            return;
          }
          if (!limited(`account:${accountId}`, config.rate.accountMax)) {
            tooMany(res);
            return;
          }

          const account = getAccount(accountId);
          if (!account) {
            // Respuesta genérica: no revela si la cuenta existe.
            send(res, 401, { error: 'invalid_code' });
            return;
          }

          const now = Date.now();
          const secret = readSeed(account);
          const verification = verifyTotp(secret, code, now, {
            period: account.period,
            digits: account.digits,
            algorithm: account.algorithm,
            window: 1,
          });

          const deviceHash = deviceId ? anonymize(deviceId) : '';
          const failures = getFailures(accountId, now - 5 * 60 * 1000);
          const intervals = failures.slice(1).map((failure, index) => failure.at - failures[index].at);
          const sources = new Set(failures.map((failure) => failure.sourceHash)).size;
          const risk = scoreRisk(
            featuresFromAttempts({
              failedAttempts: failures.length,
              intervalsMs: intervals,
              hour: new Date(now).getHours(),
              driftSec: verification.driftSteps * account.period,
              newDevice: deviceHash ? !isKnownDevice(accountId, deviceHash) : true,
              distinctSources: sources,
            }),
            riskModel,
          );

          const sourceHash = anonymize(clientIp(req));
          const accountHash = anonymize(accountId);

          if (risk.block) {
            addFailure(accountId, { at: now, sourceHash, drift: verification.driftSteps });
            audit({ event: 'verify', accountHash, sourceHash, outcome: 'blocked_by_risk', risk: risk.score });
            send(res, 423, { error: 'risk_blocked', reasons: risk.reasons });
            return;
          }

          if (!verification.valid) {
            addFailure(accountId, { at: now, sourceHash, drift: verification.driftSteps });
            audit({ event: 'verify', accountHash, sourceHash, outcome: 'invalid', risk: risk.score });
            send(res, 401, { error: 'invalid_code' });
            return;
          }

          if (isStepUsed(accountId, verification.step)) {
            audit({ event: 'verify', accountHash, sourceHash, outcome: 'replay', risk: risk.score });
            send(res, 409, { error: 'token_replayed' });
            return;
          }

          markStepUsed(accountId, verification.step);
          clearFailures(accountId);
          if (deviceHash) rememberDevice(accountId, deviceHash);

          const token = signJwt(keys, {
            sub: accountHash,
            scope: 'mfa',
            drift: verification.driftSteps,
            risk: risk.score,
          });
          audit({
            event: 'verify',
            accountHash,
            sourceHash,
            outcome: 'valid',
            risk: risk.score,
          });
          send(res, 200, {
            valid: true,
            token,
            expiresIn: config.jwtTtlSec,
            driftSteps: verification.driftSteps,
            risk: risk.score,
          });
          return;
        }

        if (path === '/api/session' && req.method === 'POST') {
          const body = await readBody(req);
          const token = text(body.token, 4096);
          const payload = token ? verifyJwt(token, keys.publicKey) : null;
          if (!payload) {
            send(res, 401, { error: 'invalid_session' });
            return;
          }
          send(res, 200, { active: true, sub: payload.sub, exp: payload.exp, scope: payload.scope });
          return;
        }

        if (path === '/api/audit' && req.method === 'GET') {
          const provided = req.headers['x-admin-token'];
          if (
            !config.adminToken ||
            typeof provided !== 'string' ||
            provided.length !== config.adminToken.length ||
            !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(config.adminToken))
          ) {
            send(res, 403, { error: 'forbidden' });
            return;
          }
          send(res, 200, { events: recentAudit() });
          return;
        }

        send(res, 404, { error: 'not_found' });
      } catch {
        send(res, 400, { error: 'bad_request' });
      }
    })();
  });
}

const isMain = process.argv[1] && /server[\\/]index\.ts$/.test(process.argv[1]);
if (isMain) {
  createServer().listen(config.port, config.host, () => {
    console.log(`[Llave Soberana] escuchando en http://${config.host}:${config.port}`);
  });
}
