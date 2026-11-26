import { constantTimeEqual, bytesToHex, hexToBytes } from './bytes';
import { pbkdf2Sha1 } from './pbkdf2';

export const PIN_LENGTH = 6;
export const PIN_ITERATIONS = 20000;

export type PinRecord = {
  version: 1;
  salt: string;
  hash: string;
  iterations: number;
};

export function makePinRecord(pin: string, salt: Uint8Array): PinRecord {
  if (!/^\d{6}$/.test(pin)) throw new Error('El PIN debe tener 6 dígitos');
  return {
    version: 1,
    salt: bytesToHex(salt),
    hash: bytesToHex(pbkdf2Sha1(pin, salt, PIN_ITERATIONS)),
    iterations: PIN_ITERATIONS,
  };
}

export function verifyPin(pin: string, record: PinRecord): boolean {
  if (!/^\d{6}$/.test(pin)) return false;
  try {
    const candidate = pbkdf2Sha1(pin, hexToBytes(record.salt), record.iterations);
    return constantTimeEqual(bytesToHex(candidate), record.hash);
  } catch {
    return false;
  }
}

/** Retroceso exponencial: 30 s, 1 min, 2 min, 4 min, máximo 5 min. */
export function lockDurationForAttempt(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  return Math.min(30000 * 2 ** (failedAttempts - 5), 300000);
}
