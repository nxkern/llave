import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, hexToBytes, utf8Decode, utf8Encode } from './bytes';

export type EncryptedEnvelope = {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string;
  data: string;
};

function assertKey(key: Uint8Array): void {
  if (key.length !== 32) throw new Error('AES-256 requiere una clave de 32 bytes');
}

/** Cifra texto con AES-256-GCM. El IV debe venir de un CSPRNG (12 bytes). */
export function encryptText(
  plaintext: string,
  key: Uint8Array,
  iv: Uint8Array,
): EncryptedEnvelope {
  assertKey(key);
  if (iv.length !== 12) throw new Error('El IV debe tener 12 bytes');
  const cipher = gcm(key, iv);
  const encrypted = cipher.encrypt(utf8Encode(plaintext));
  return { v: 1, alg: 'AES-256-GCM', iv: bytesToHex(iv), data: bytesToHex(encrypted) };
}

/** Descifra y autentica el sobre. Falla si fue modificado o la clave es incorrecta. */
export function decryptText(envelope: EncryptedEnvelope, key: Uint8Array): string {
  assertKey(key);
  if (envelope.v !== 1 || envelope.alg !== 'AES-256-GCM') {
    throw new Error('Formato de datos cifrados no reconocido');
  }
  const iv = hexToBytes(envelope.iv);
  const data = hexToBytes(envelope.data);
  return utf8Decode(gcm(key, iv).decrypt(data));
}

export function isEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<EncryptedEnvelope>;
  return (
    candidate.v === 1 &&
    candidate.alg === 'AES-256-GCM' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.data === 'string'
  );
}
