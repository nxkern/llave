import { hmacSha1 } from './hmac';

/** PBKDF2-HMAC-SHA1 (RFC 2898). Deriva una clave desde el PIN del usuario. */
export function pbkdf2Sha1(
  password: string,
  salt: Uint8Array,
  iterations: number,
  dkLen = 32,
): Uint8Array {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('Iteraciones inválidas');
  const hLen = 20;
  const blocks = Math.ceil(dkLen / hLen);
  const result = new Uint8Array(dkLen);
  const input = new Uint8Array(salt.length + 4);
  // RFC 2898: U1 = PRF(P, S || INT_32_BE(i)).
  input.set(salt);

  for (let block = 1; block <= blocks; block++) {
    input[salt.length] = (block >>> 24) & 0xff;
    input[salt.length + 1] = (block >>> 16) & 0xff;
    input[salt.length + 2] = (block >>> 8) & 0xff;
    input[salt.length + 3] = block & 0xff;

    let u = hmacSha1(password, input);
    const derived = new Uint8Array(u);
    for (let round = 1; round < iterations; round++) {
      u = hmacSha1(password, u);
      for (let i = 0; i < hLen; i++) derived[i] ^= u[i];
    }

    const offset = (block - 1) * hLen;
    result.set(derived.subarray(0, Math.min(hLen, dkLen - offset)), offset);
  }

  return result;
}
