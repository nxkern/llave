import { performance } from 'node:perf_hooks';
import crypto from 'node:crypto';
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 as nobleSha1 } from '@noble/hashes/legacy.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { hmacSha1 } from './src/core/hmac';
import { pbkdf2Sha1 } from './src/core/pbkdf2';
import { utf8Encode } from './src/core/bytes';

const key = utf8Encode('0123456789abcdef');
const data = utf8Encode('0123456789abcdef0123');
const N = 20_000;

function bench(name: string, fn: () => void, iterations = N) {
  for (let i = 0; i < 200; i++) fn();
  const t = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  console.log(`${name.padEnd(40)} ${((performance.now() - t) / iterations).toFixed(5)} ms/op`);
}

bench('hmacSha1 propio', () => hmacSha1(key, data));
bench('@noble hmac(sha1)', () => hmac(nobleSha1, key, data));
bench('pbkdf2Sha1 Llave (20k)', () => pbkdf2Sha1('123456', key, 20_000), 100);
bench('@noble pbkdf2 sha1 (20k)', () => pbkdf2(nobleSha1, '123456', key, { c: 20_000, dkLen: 32 }), 100);
const t0 = performance.now();
crypto.pbkdf2Sync('123456', key, 20_000, 32, 'sha1');
console.log(`node:crypto pbkdf2 20k (referencia)          ${(performance.now() - t0).toFixed(3)} ms total`);
