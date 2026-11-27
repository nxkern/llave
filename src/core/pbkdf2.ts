import { sha1 } from '@noble/hashes/legacy.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';

/**
 * PBKDF2-HMAC-SHA1 (RFC 2898). Deriva una clave desde el PIN del usuario.
 *
 * Se usa la implementación local de @noble/hashes: es código abierto auditado,
 * funciona dentro de Expo Go y precomputa los bloques internos del HMAC, por lo
 * que es ~10x más rápida que repetir HMAC desde cero en cada ronda.
 */
export function pbkdf2Sha1(
  password: string,
  salt: Uint8Array,
  iterations: number,
  dkLen = 32,
): Uint8Array {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('Iteraciones inválidas');
  return pbkdf2(sha1, password, salt, { c: iterations, dkLen });
}
