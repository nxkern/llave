import { base32Encode } from './base32';
import type { HashAlgorithm } from './hmac';

export const SEED_BYTES: Record<HashAlgorithm, number> = {
  SHA1: 20,
  SHA256: 32,
  SHA512: 64,
};

export type Seed = {
  /** Secreto en Base32, listo para guardar y para generar códigos. */
  secret: string;
  algorithm: HashAlgorithm;
  period: number;
  digits: number;
  uri: string;
};

/**
 * Construye una semilla a partir de bytes de un CSPRNG. La app usa expo-crypto
 * y el servidor usa node:crypto; este módulo no decide la fuente de aleatoriedad.
 */
export function makeSeed(
  randomBytes: Uint8Array,
  options: { issuer?: string; label?: string; algorithm?: HashAlgorithm; period?: number; digits?: number } = {},
): Seed {
  const algorithm = options.algorithm ?? 'SHA256';
  const expected = SEED_BYTES[algorithm];
  if (randomBytes.length < expected) {
    throw new Error(`Se requieren al menos ${expected} bytes aleatorios para ${algorithm}`);
  }

  const secret = base32Encode(randomBytes.subarray(0, expected));
  const period = options.period ?? 30;
  const digits = options.digits ?? 6;
  const issuer = options.issuer || 'Llave';
  const label = options.label || 'usuario';

  const uri =
    `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(label)}` +
    `?secret=${secret}&issuer=${encodeURIComponent(issuer)}` +
    `&algorithm=${algorithm}&digits=${digits}&period=${period}`;

  return { secret, algorithm, period, digits, uri };
}
