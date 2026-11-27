import { base32Decode } from './base32';
import { hmac, type HashAlgorithm } from './hmac';

export type TotpResult = {
  code: string;
  /** Milisegundos que faltan para que cambie el código. */
  remainingMs: number;
  step: number;
};

/**
 * TOTP según RFC 6238. Soporta SHA-1, SHA-256 y SHA-512.
 * `offsetSec` permite corregir un reloj del dispositivo desincronizado.
 */
export function totp(
  secretBase32: string,
  timestampMs: number,
  period = 30,
  digits = 6,
  offsetSec = 0,
  algorithm: HashAlgorithm = 'SHA1',
): TotpResult {
  if (!Number.isInteger(period) || period < 15 || period > 120) {
    throw new Error('El período debe estar entre 15 y 120 segundos');
  }
  if (!Number.isInteger(digits) || digits < 6 || digits > 8) {
    throw new Error('El código debe tener entre 6 y 8 dígitos');
  }
  if (!['SHA1', 'SHA256', 'SHA512'].includes(algorithm)) {
    throw new Error(`Algoritmo no soportado: ${algorithm}`);
  }

  const shifted = timestampMs + offsetSec * 1000;
  const step = Math.floor(shifted / (period * 1000));
  const counter = new Uint8Array(8);
  const view = new DataView(counter.buffer);
  view.setUint32(0, Math.floor(step / 0x100000000), false);
  view.setUint32(4, step >>> 0, false);

  const hash = hmac(base32Decode(secretBase32), counter, algorithm);
  const offset = hash[hash.length - 1] & 0x0f;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    (hash[offset + 1] << 16) |
    (hash[offset + 2] << 8) |
    hash[offset + 3];

  const modulus = 10 ** digits;
  const code = ((binary >>> 0) % modulus).toString().padStart(digits, '0');
  const remainingMs = period * 1000 - (shifted % (period * 1000));

  return { code, remainingMs, step };
}

/** Verifica con tolerancia de ±1 paso y devuelve la deriva detectada. */
export function verifyTotp(
  secretBase32: string,
  code: string,
  timestampMs: number,
  options: { period?: number; digits?: number; algorithm?: HashAlgorithm; window?: number } = {},
): { valid: boolean; driftSteps: number; step: number } {
  const period = options.period ?? 30;
  const digits = options.digits ?? 6;
  const algorithm = options.algorithm ?? 'SHA256';
  const window = options.window ?? 1;
  const currentStep = Math.floor(timestampMs / (period * 1000));

  for (let drift = 0; drift <= window; drift++) {
    const candidates = drift === 0 ? [0] : [-drift, drift];
    for (const candidate of candidates) {
      const expected = totp(
        secretBase32,
        timestampMs,
        period,
        digits,
        candidate * period,
        algorithm,
      ).code;
      if (constantTimeCompare(expected, code)) {
        return { valid: true, driftSteps: candidate, step: currentStep + candidate };
      }
    }
  }
  return { valid: false, driftSteps: 0, step: currentStep };
}

function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
