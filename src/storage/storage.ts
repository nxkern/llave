import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { decryptText, encryptText, isEnvelope } from '../core/aes';
import { bytesToHex, hexToBytes } from '../core/bytes';
import { createQueue } from '../core/queue';
import type { PinRecord } from '../core/auth';
import type { ThemeMode } from '../theme/tokens';

export type Account = {
  id: string;
  alias: string;
  issuer?: string;
  secret: string;
  algorithm: 'SHA1' | 'SHA256' | 'SHA512';
  period: number;
  digits: number;
  createdAt: number;
  /** Id asignado por el servicio soberano, si la cuenta fue inscrita allí. */
  serverId?: string;
};

export type ServiceConfig = {
  url: string;
  deviceId: string;
  accountId?: string;
  alias?: string;
  token?: string;
  tokenExpiresAt?: number;
  /** Token para la bóveda de respaldos; nunca se incluye dentro del respaldo. */
  backupToken?: string;
};

export type Settings = {
  /** Ajuste manual del reloj, en segundos, si los códigos no coinciden. */
  offsetSec: number;
  failedAttempts: number;
  lockedUntil: number;
  /** Desbloqueo rápido con biometría; el PIN sigue siendo el respaldo. */
  biometricsEnabled: boolean;
  /** Oculta visualmente los códigos para evitar miradas laterales. */
  hideCodes: boolean;
  /** Preferencia visual: oscuro, claro o seguir al sistema. */
  themeMode?: ThemeMode;
};

const KEYS = {
  pin: 'llave.pin',
  accounts: 'llave.accounts',
  settings: 'llave.settings',
  dataKey: 'llave.dataKey',
  service: 'llave.service',
} as const;

export const DEFAULT_SETTINGS: Settings = {
  offsetSec: 0,
  failedAttempts: 0,
  lockedUntil: 0,
  biometricsEnabled: false,
  hideCodes: false,
};

const OPTIONS = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * En Android/iOS se usa el almacén seguro del sistema. En web, expo-secure-store
 * no tiene implementación, así que se usa localStorage solo para pruebas.
 */
const memory = new Map<string, string>();
let secureAvailable: boolean | null = null;
let warned = false;

async function canUseSecureStore(): Promise<boolean> {
  if (secureAvailable === null) {
    try {
      secureAvailable = await SecureStore.isAvailableAsync();
    } catch {
      secureAvailable = false;
    }
    if (!secureAvailable && !warned) {
      warned = true;
      console.warn(
        '[Llave] Almacén seguro no disponible (web o entorno de prueba). ' +
          'Los datos se guardan con un mecanismo de desarrollo, no cifrado por el SO.',
      );
    }
  }
  return secureAvailable;
}

async function rawGet(key: string): Promise<string | null> {
  if (await canUseSecureStore()) return SecureStore.getItemAsync(key, OPTIONS);
  if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
  return memory.get(key) ?? null;
}

async function rawSet(key: string, value: string): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.setItemAsync(key, value, OPTIONS);
    return;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(key, value);
    return;
  }
  memory.set(key, value);
}

async function rawDelete(key: string): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(key, OPTIONS);
    return;
  }
  if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  memory.delete(key);
}

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await rawGet(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await rawSet(key, JSON.stringify(value));
}

/** Clave AES-256 local, protegida a su vez por el almacén seguro del dispositivo. */
async function dataKey(): Promise<Uint8Array> {
  const raw = await rawGet(KEYS.dataKey);
  if (raw) {
    try {
      return hexToBytes(raw);
    } catch {
      // Se regenera una clave si el valor está corrupto.
    }
  }
  const key = Crypto.getRandomBytes(32);
  await rawSet(KEYS.dataKey, bytesToHex(key));
  return key;
}

// Todas las operaciones pasan por la misma cola: así un `clearAll()` no puede
// ser sobrescrito por un `saveAccounts()`/`savePin()` que estaba en vuelo.
const serialize = createQueue();

async function loadPinUnsafe() {
  return readJson<PinRecord>(KEYS.pin);
}
async function savePinUnsafe(pin: PinRecord) {
  await writeJson(KEYS.pin, pin);
}
async function loadAccountsUnsafe(): Promise<Account[]> {
  const raw = await rawGet(KEYS.accounts);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isEnvelope(parsed)) {
      const plain = decryptText(parsed, await dataKey());
      const accounts: unknown = JSON.parse(plain);
      return Array.isArray(accounts) ? (accounts as Account[]) : [];
    }
    // Migración: datos guardados por versiones anteriores sin cifrar.
    return Array.isArray(parsed) ? (parsed as Account[]) : [];
  } catch {
    return [];
  }
}
async function saveAccountsUnsafe(accounts: Account[]) {
  const envelope = encryptText(JSON.stringify(accounts), await dataKey(), Crypto.getRandomBytes(12));
  await rawSet(KEYS.accounts, JSON.stringify(envelope));
}
async function loadSettingsUnsafe(): Promise<Settings> {
  const settings = await readJson<Settings>(KEYS.settings);
  return { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
}
async function saveSettingsUnsafe(settings: Settings) {
  await writeJson(KEYS.settings, settings);
}
async function loadServiceUnsafe() {
  return readJson<ServiceConfig>(KEYS.service);
}
async function saveServiceUnsafe(config: ServiceConfig) {
  await writeJson(KEYS.service, config);
}
async function clearAllUnsafe() {
  // Secuencial: evita que una escritura concurrente se cuele entre borrados.
  for (const key of Object.values(KEYS)) await rawDelete(key);
}

export const loadPin = () => serialize(loadPinUnsafe);
export const savePin = (pin: PinRecord) => serialize(() => savePinUnsafe(pin));
export const loadAccounts = () => serialize(loadAccountsUnsafe);
export const saveAccounts = (accounts: Account[]) => serialize(() => saveAccountsUnsafe(accounts));
export const loadSettings = () => serialize(loadSettingsUnsafe);
export const saveSettings = (settings: Settings) => serialize(() => saveSettingsUnsafe(settings));
export const loadServiceConfig = () => serialize(loadServiceUnsafe);
export const saveServiceConfig = (config: ServiceConfig) => serialize(() => saveServiceUnsafe(config));
export const clearAll = () => serialize(clearAllUnsafe);
