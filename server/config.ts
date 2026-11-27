import path from 'node:path';

const root = process.cwd();

export const config = {
  host: process.env.HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 8787),
  keysDir: process.env.KEYS_DIR ?? path.join(root, 'server', '.keys'),
  dataDir: process.env.DATA_DIR ?? path.join(root, 'server', '.data'),
  allowedOrigin: process.env.ALLOWED_ORIGIN ?? 'http://localhost:8081',
  adminToken: process.env.ADMIN_TOKEN ?? '',
  /** Token separado para la bóveda de respaldos; si falta se usa ADMIN_TOKEN. */
  backupToken: process.env.BACKUP_TOKEN ?? '',
  backupMaxBytes: Number(process.env.BACKUP_MAX_BYTES ?? 262144),
  /** URL pública que se incrusta en los QR de integración. Si está vacía se toma del Host. */
  publicUrl: process.env.PUBLIC_URL ?? '',
  jwtTtlSec: Number(process.env.JWT_TTL_SEC ?? 300),
  period: 30,
  digits: 6,
  algorithm: 'SHA256' as const,
  maxBodyBytes: 8192,
  rate: {
    globalMax: 300,
    ipMax: 30,
    accountMax: 10,
    windowMs: 60_000,
  },
  auditMaxEntries: 500,
};
