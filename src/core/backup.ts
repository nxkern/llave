import { decryptText, encryptText, isEnvelope, type EncryptedEnvelope } from './aes';
import { bytesToHex, hexToBytes, utf8Encode } from './bytes';
import {
  pbkdf2Sha1,
  pbkdf2Sha1Async,
  type Pbkdf2Progress,
  type Pbkdf2Yield,
} from './pbkdf2';
import type { Account, ServiceConfig } from '../storage/storage';

/**
 * Respaldo cifrado de Llave.
 *
 * El archivo no contiene secretos en claro: la clave AES-256 se deriva del PIN
 * con PBKDF2-HMAC-SHA1 y una sal aleatoria de 16 bytes. La sal se guarda en la
 * cabecera; el PIN nunca se guarda. AES-GCM autentica el contenido, así que un
 * archivo modificado o un PIN incorrecto producen el mismo error.
 */

export const BACKUP_FORMAT = 'llave-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_ITERATIONS = 100_000;
export const BACKUP_MIN_ITERATIONS = 20_000;
export const BACKUP_MAX_ITERATIONS = 500_000;
export const BACKUP_SALT_BYTES = 16;
export const BACKUP_IV_BYTES = 12;
export const BACKUP_MAX_ACCOUNTS = 500;
export const BACKUP_MAX_PLAINTEXT_BYTES = 512 * 1024;

const KDF_NAME = 'PBKDF2-HMAC-SHA1';
const DOMAIN = utf8Encode('llave-backup-v1');

export type BackupErrorCode =
  | 'invalid_format'
  | 'unsupported_version'
  | 'invalid_pin'
  | 'wrong_pin_or_modified'
  | 'invalid_content'
  | 'too_large';

export class BackupFailure extends Error {
  constructor(public readonly code: BackupErrorCode, message: string) {
    super(message);
    this.name = 'BackupFailure';
  }
}

/** Solo los campos no sensibles del servicio: el JWT nunca entra al respaldo. */
export type BackupService = Pick<ServiceConfig, 'url' | 'deviceId'> & {
  accountId?: string;
  alias?: string;
};

export type BackupRandom = { salt: Uint8Array; iv: Uint8Array };

export type BackupContent = {
  accounts: Account[];
  service?: BackupService;
};

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: number;
  kdf: { name: typeof KDF_NAME; iterations: number; salt: string };
  data: EncryptedEnvelope;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertPin(pin: string) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) {
    throw new BackupFailure('invalid_pin', 'El PIN debe tener 6 dígitos');
  }
}

function validateAccount(value: unknown): Account {
  if (!isRecord(value)) throw new BackupFailure('invalid_content', 'Cuenta inválida en el respaldo');
  const { id, alias, issuer, secret, algorithm, period, digits, createdAt, serverId } = value;
  const validAlgorithm = algorithm === 'SHA1' || algorithm === 'SHA256' || algorithm === 'SHA512';
  const validPeriod = typeof period === 'number' && Number.isInteger(period) && period >= 15 && period <= 120;
  const validDigits = typeof digits === 'number' && Number.isInteger(digits) && digits >= 6 && digits <= 8;
  const validSecret = typeof secret === 'string' && /^[A-Z2-7]+=*$/.test(secret) && secret.length <= 256;
  const validId = typeof id === 'string' && /^[a-f0-9]{24}$/.test(id);
  const validAlias = typeof alias === 'string' && alias.length > 0 && alias.length <= 64;
  const validCreated = typeof createdAt === 'number' && Number.isFinite(createdAt) && createdAt > 0;
  const validIssuer = issuer === undefined || (typeof issuer === 'string' && issuer.length <= 64);
  const validServerId = serverId === undefined || (typeof serverId === 'string' && /^[a-f0-9]{24}$/.test(serverId));

  if (
    !validId || !validAlias || !validSecret || !validAlgorithm || !validPeriod ||
    !validDigits || !validCreated || !validIssuer || !validServerId
  ) {
    throw new BackupFailure('invalid_content', 'Cuenta inválida en el respaldo');
  }
  return value as unknown as Account;
}

function validateAccounts(value: unknown): Account[] {
  if (!Array.isArray(value) || value.length > BACKUP_MAX_ACCOUNTS) {
    throw new BackupFailure('invalid_content', 'El respaldo tiene una lista de cuentas inválida');
  }
  return value.map(validateAccount);
}

function validateService(value: unknown): BackupService | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw new BackupFailure('invalid_content', 'Servicio inválido en el respaldo');
  const { url, deviceId, accountId, alias } = value;
  const validUrl = typeof url === 'string' && url.length > 0 && url.length <= 256 && /^https?:\/\/[^\s/]+/i.test(url);
  const validDevice = typeof deviceId === 'string' && /^[a-f0-9]{1,64}$/.test(deviceId);
  const validAccount = accountId === undefined || (typeof accountId === 'string' && /^[a-f0-9]{24}$/.test(accountId));
  const validAlias = alias === undefined || (typeof alias === 'string' && alias.length <= 64);
  if (!validUrl || !validDevice || !validAccount || !validAlias) {
    throw new BackupFailure('invalid_content', 'Servicio inválido en el respaldo');
  }
  const result: BackupService = { url: url as string, deviceId: deviceId as string };
  if (accountId !== undefined) result.accountId = accountId as string;
  if (alias !== undefined) result.alias = alias as string;
  return result;
}

/** Dominio separado del hash del PIN: aunque coincida la sal, la clave es distinta. */
function backupDomainSalt(pin: string, saltHex: string, iterations: number): Uint8Array {
  assertPin(pin);
  if (!Number.isInteger(iterations) || iterations < BACKUP_MIN_ITERATIONS || iterations > BACKUP_MAX_ITERATIONS) {
    throw new BackupFailure('invalid_format', 'Número de iteraciones del respaldo fuera de rango');
  }
  let salt: Uint8Array;
  try {
    salt = hexToBytes(saltHex);
  } catch {
    throw new BackupFailure('invalid_format', 'Sal del respaldo inválida');
  }
  if (salt.length !== BACKUP_SALT_BYTES) {
    throw new BackupFailure('invalid_format', 'Sal del respaldo inválida');
  }
  const domainSalt = new Uint8Array(salt.length + DOMAIN.length);
  domainSalt.set(salt);
  domainSalt.set(DOMAIN, salt.length);
  return domainSalt;
}

export function deriveBackupKey(pin: string, saltHex: string, iterations: number): Uint8Array {
  return pbkdf2Sha1(pin, backupDomainSalt(pin, saltHex, iterations), iterations, 32);
}

/** Misma clave, con avance incremental para no congelar la interfaz. */
export async function deriveBackupKeyAsync(
  pin: string,
  saltHex: string,
  iterations: number,
  onProgress?: Pbkdf2Progress,
  yieldFn?: Pbkdf2Yield,
): Promise<Uint8Array> {
  const domainSalt = backupDomainSalt(pin, saltHex, iterations);
  return pbkdf2Sha1Async(pin, domainSalt, iterations, 32, onProgress, 5_000, yieldFn);
}

type PreparedBackup = {
  plaintext: string;
  salt: string;
  iv: Uint8Array;
  createdAt: number;
};

function prepareBackup(
  content: BackupContent,
  pin: string,
  random: BackupRandom,
  now: number,
): PreparedBackup {
  if (!isRecord(content)) throw new BackupFailure('invalid_content', 'Contenido de respaldo inválido');
  const accounts = validateAccounts(content.accounts);
  const service = validateService(content.service);
  assertPin(pin);
  if (random.salt?.length !== BACKUP_SALT_BYTES || random.iv?.length !== BACKUP_IV_BYTES) {
    throw new BackupFailure('invalid_content', 'La aleatoriedad del respaldo es inválida');
  }

  const plaintext = JSON.stringify({ accounts, service });
  if (utf8Encode(plaintext).length > BACKUP_MAX_PLAINTEXT_BYTES) {
    throw new BackupFailure('too_large', 'El respaldo supera el tamaño máximo');
  }

  return { plaintext, salt: bytesToHex(random.salt), iv: random.iv, createdAt: now };
}

function assembleBackup(prepared: PreparedBackup, key: Uint8Array): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: prepared.createdAt,
    kdf: { name: KDF_NAME, iterations: BACKUP_ITERATIONS, salt: prepared.salt },
    data: encryptText(prepared.plaintext, key, prepared.iv),
  };
}

export function createBackup(
  content: BackupContent,
  pin: string,
  random: BackupRandom,
  now = Date.now(),
): BackupFile {
  const prepared = prepareBackup(content, pin, random, now);
  return assembleBackup(prepared, deriveBackupKey(pin, prepared.salt, BACKUP_ITERATIONS));
}

/** Genera el mismo archivo, pero cediendo turnos para poder mostrar progreso. */
export async function createBackupAsync(
  content: BackupContent,
  pin: string,
  random: BackupRandom,
  now = Date.now(),
  onProgress?: Pbkdf2Progress,
  yieldFn?: Pbkdf2Yield,
): Promise<BackupFile> {
  const prepared = prepareBackup(content, pin, random, now);
  const key = await deriveBackupKeyAsync(pin, prepared.salt, BACKUP_ITERATIONS, onProgress, yieldFn);
  return assembleBackup(prepared, key);
}

function validateBackupHeader(value: unknown): { salt: string; iterations: number } {
  if (!isRecord(value)) throw new BackupFailure('invalid_format', 'Archivo de respaldo inválido');
  if (value.format !== BACKUP_FORMAT) {
    throw new BackupFailure('invalid_format', 'Este archivo no es un respaldo de Llave');
  }
  if (value.version !== BACKUP_VERSION) {
    throw new BackupFailure('unsupported_version', 'Versión de respaldo no soportada');
  }
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt) || !isRecord(value.kdf) || !isEnvelope(value.data)) {
    throw new BackupFailure('invalid_format', 'Cabecera de respaldo inválida');
  }
  const { name, iterations, salt } = value.kdf;
  if (name !== KDF_NAME || typeof salt !== 'string' || typeof iterations !== 'number') {
    throw new BackupFailure('invalid_format', 'Cabecera de respaldo inválida');
  }
  return { salt, iterations };
}

function parseBackupContent(value: unknown, key: Uint8Array): BackupContent {
  if (!isRecord(value) || !isEnvelope(value.data)) {
    throw new BackupFailure('invalid_format', 'Cabecera de respaldo inválida');
  }
  let plaintext: string;
  try {
    plaintext = decryptText(value.data, key);
  } catch {
    throw new BackupFailure('wrong_pin_or_modified', 'PIN incorrecto o archivo modificado');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext);
  } catch {
    throw new BackupFailure('invalid_content', 'Contenido del respaldo ilegible');
  }
  if (!isRecord(parsed)) throw new BackupFailure('invalid_content', 'Contenido del respaldo inválido');
  return { accounts: validateAccounts(parsed.accounts), service: validateService(parsed.service) };
}

export function readBackup(value: unknown, pin: string): BackupContent {
  const { salt, iterations } = validateBackupHeader(value);
  return parseBackupContent(value, deriveBackupKey(pin, salt, iterations));
}

/** Abre el respaldo con la misma clave, pero sin bloquear la interfaz. */
export async function readBackupAsync(
  value: unknown,
  pin: string,
  onProgress?: Pbkdf2Progress,
  yieldFn?: Pbkdf2Yield,
): Promise<BackupContent> {
  const { salt, iterations } = validateBackupHeader(value);
  const key = await deriveBackupKeyAsync(pin, salt, iterations, onProgress, yieldFn);
  return parseBackupContent(value, key);
}

/** Fusiona por id: gana la cuenta ya presente, para no sobrescribir secretos actuales. */
export function mergeAccounts(current: Account[], incoming: Account[]) {
  const existing = new Set(current.map((account) => account.id));
  const added: Account[] = [];
  let skipped = 0;
  for (const account of incoming) {
    if (existing.has(account.id)) {
      skipped++;
      continue;
    }
    existing.add(account.id);
    added.push(account);
  }
  return { accounts: [...current, ...added], added: added.length, skipped };
}
