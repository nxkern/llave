import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { decryptText, encryptText, type EncryptedEnvelope } from '../src/core/aes';
import { hmac } from '../src/core/hmac';
import { makeSeed } from '../src/core/seed';
import { config } from './config';

export type StoredAccount = {
  id: string;
  aliasHash: string;
  seed: EncryptedEnvelope;
  algorithm: 'SHA1' | 'SHA256' | 'SHA512';
  period: number;
  digits: number;
  createdAt: number;
};

export type Failure = { at: number; sourceHash: string; drift: number };
export type AuditEvent = {
  at: number;
  event: string;
  accountHash: string;
  sourceHash: string;
  outcome: string;
  risk?: number;
};

/** Respaldo opaco: el servidor nunca tiene la clave (el PIN solo está en el archivo cifrado). */
export type StoredBackup = {
  key: string;
  blob: string;
  createdAt: number;
  size: number;
};

type Persisted = {
  accounts: Record<string, StoredAccount>;
  failures: Record<string, Failure[]>;
  usedSteps: Record<string, number>;
  devices: Record<string, string[]>;
  backups: Record<string, StoredBackup>;
};

const storeFile = () => path.join(config.dataDir, 'store.json');
const auditFile = () => path.join(config.dataDir, 'audit.log');

let state: Persisted = { accounts: {}, failures: {}, usedSteps: {}, devices: {}, backups: {} };
let master: Uint8Array = new Uint8Array();

export function initStore(masterKey: Uint8Array) {
  master = masterKey;
  fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(storeFile(), 'utf8'));
    if (parsed && typeof parsed === 'object') {
      const candidate = parsed as Partial<Persisted>;
      state = {
        accounts: candidate.accounts ?? {},
        failures: candidate.failures ?? {},
        usedSteps: candidate.usedSteps ?? {},
        devices: candidate.devices ?? {},
        backups: candidate.backups ?? {},
      };
    }
  } catch {
    state = { accounts: {}, failures: {}, usedSteps: {}, devices: {}, backups: {} };
  }
}

function persist() {
  const file = storeFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/** Identificadores seudonimizados: nunca se guarda IP ni alias en claro. */
export function anonymize(value: string): string {
  return Buffer.from(hmac(master, value, 'SHA256')).toString('hex').slice(0, 32);
}

export function createAccount(alias: string, issuer = 'Llave Soberana'): {
  accountId: string;
  uri: string;
  issuer: string;
  algorithm: string;
  period: number;
  digits: number;
} {
  const seed = makeSeed(crypto.randomBytes(32), {
    issuer,
    label: alias,
    algorithm: config.algorithm,
    period: config.period,
    digits: config.digits,
  });
  const id = crypto.randomBytes(12).toString('hex');
  const account: StoredAccount = {
    id,
    aliasHash: anonymize(alias),
    seed: encryptText(seed.secret, master, crypto.randomBytes(12)),
    algorithm: seed.algorithm,
    period: seed.period,
    digits: seed.digits,
    createdAt: Date.now(),
  };
  state.accounts[id] = account;
  persist();
  return {
    accountId: id,
    uri: seed.uri,
    issuer,
    algorithm: seed.algorithm,
    period: seed.period,
    digits: seed.digits,
  };
}

export function getAccount(id: string): StoredAccount | undefined {
  return state.accounts[id];
}

export function readSeed(account: StoredAccount): string {
  return decryptText(account.seed, master);
}

export function getFailures(id: string, sinceMs: number): Failure[] {
  return (state.failures[id] ?? []).filter((failure) => failure.at >= sinceMs);
}

export function addFailure(id: string, failure: Failure) {
  const list = getFailures(id, Date.now() - 24 * 60 * 60 * 1000);
  list.push(failure);
  state.failures[id] = list.slice(-50);
  persist();
}

export function clearFailures(id: string) {
  delete state.failures[id];
  persist();
}

export function isStepUsed(id: string, step: number): boolean {
  const key = `${id}:${step}`;
  const usedAt = state.usedSteps[key];
  return typeof usedAt === 'number' && Date.now() - usedAt < 2 * config.period * 1000;
}

export function markStepUsed(id: string, step: number) {
  const key = `${id}:${step}`;
  state.usedSteps[key] = Date.now();
  // Limpieza de entradas viejas para acotar el tamaño del estado.
  for (const [candidate, timestamp] of Object.entries(state.usedSteps)) {
    if (Date.now() - timestamp > 10 * 60 * 1000) delete state.usedSteps[candidate];
  }
  persist();
}

export function isKnownDevice(id: string, deviceHash: string): boolean {
  return (state.devices[id] ?? []).includes(deviceHash);
}

export function rememberDevice(id: string, deviceHash: string) {
  const list = state.devices[id] ?? [];
  if (!list.includes(deviceHash)) list.push(deviceHash);
  state.devices[id] = list.slice(-20);
  persist();
}

/**
 * La clave de la bóveda es un HMAC del accountId. El deviceId cambia al reinstalar,
 * así que no puede ser parte de la clave si queremos recuperar el respaldo.
 */
export function backupKey(accountId: string): string {
  return anonymize(accountId);
}

export function putBackup(accountId: string, blob: string): StoredBackup {
  const key = backupKey(accountId);
  const stored: StoredBackup = { key, blob, createdAt: Date.now(), size: blob.length };
  state.backups[key] = stored;
  const ordered = Object.keys(state.backups).sort(
    (a, b) => state.backups[b].createdAt - state.backups[a].createdAt,
  );
  for (const old of ordered.slice(50)) delete state.backups[old];
  persist();
  return stored;
}

export function getBackup(accountId: string): StoredBackup | undefined {
  return state.backups[backupKey(accountId)];
}

export function audit(event: Omit<AuditEvent, 'at'>) {
  const entry: AuditEvent = { at: Date.now(), ...event };
  fs.appendFileSync(auditFile(), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
  const content = fs.readFileSync(auditFile(), 'utf8').trim().split('\n');
  if (content.length > config.auditMaxEntries) {
    fs.writeFileSync(auditFile(), `${content.slice(-config.auditMaxEntries).join('\n')}\n`, {
      mode: 0o600,
    });
  }
}

export function recentAudit(limit = 50): AuditEvent[] {
  try {
    return fs
      .readFileSync(auditFile(), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .slice(-limit)
      .map((line) => JSON.parse(line) as AuditEvent);
  } catch {
    return [];
  }
}
