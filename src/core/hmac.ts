import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { utf8Encode } from './bytes';
import { sha1 } from './sha1';

export type HashAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';

type HashSpec = {
  hash: (data: Uint8Array) => Uint8Array;
  blockSize: number;
};

const ALGORITHMS: Record<HashAlgorithm, HashSpec> = {
  SHA1: { hash: sha1, blockSize: 64 },
  SHA256: { hash: sha256, blockSize: 64 },
  SHA512: { hash: sha512, blockSize: 128 },
};

function toBytes(value: Uint8Array | string): Uint8Array {
  return typeof value === 'string' ? utf8Encode(value) : value;
}

/** HMAC (RFC 2104) parametrizable en SHA-1, SHA-256 y SHA-512. */
export function hmac(
  key: Uint8Array | string,
  message: Uint8Array | string,
  algorithm: HashAlgorithm = 'SHA1',
): Uint8Array {
  const spec = ALGORITHMS[algorithm];
  if (!spec) throw new Error(`Algoritmo no soportado: ${algorithm}`);

  let secret = toBytes(key);
  if (secret.length > spec.blockSize) secret = spec.hash(secret);

  const padded = new Uint8Array(spec.blockSize);
  padded.set(secret);

  const inner = new Uint8Array(spec.blockSize);
  const outer = new Uint8Array(spec.blockSize);
  for (let i = 0; i < spec.blockSize; i++) {
    inner[i] = padded[i] ^ 0x36;
    outer[i] = padded[i] ^ 0x5c;
  }

  const data = toBytes(message);
  const innerInput = new Uint8Array(spec.blockSize + data.length);
  innerInput.set(inner);
  innerInput.set(data, spec.blockSize);
  const innerHash = spec.hash(innerInput);

  const outerInput = new Uint8Array(spec.blockSize + innerHash.length);
  outerInput.set(outer);
  outerInput.set(innerHash, spec.blockSize);
  return spec.hash(outerInput);
}

export const hmacSha1 = (key: Uint8Array | string, message: Uint8Array | string) =>
  hmac(key, message, 'SHA1');
