import { sha1 } from '@noble/hashes/legacy.js';
import { hmac } from '@noble/hashes/hmac.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { utf8Encode } from './bytes';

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

/** Progreso en número de iteraciones completadas, no en porcentaje. */
export type Pbkdf2Progress = (done: number, total: number) => void;
/** Entrega el control al event loop para que React pueda dibujar la barra. */
export type Pbkdf2Yield = () => Promise<void>;

const defaultYield: Pbkdf2Yield = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Misma derivación RFC 2898, pero con entregas periódicas al event loop.
 *
 * El PBKDF2 sincrónico bloquea el hilo de JS durante las 100 000 iteraciones del
 * respaldo, así que la interfaz no puede mostrar avance ni responder a eventos.
 * Esta variante calcula los mismos bytes, pero reporta progreso y cede turnos
 * cada `chunkSize` iteraciones. Nunca cambia el formato ni la clave resultante.
 */
export async function pbkdf2Sha1Async(
  password: string,
  salt: Uint8Array,
  iterations: number,
  dkLen = 32,
  onProgress?: Pbkdf2Progress,
  chunkSize = 5_000,
  yieldFn: Pbkdf2Yield = defaultYield,
): Promise<Uint8Array> {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('Iteraciones inválidas');
  if (!Number.isInteger(dkLen) || dkLen < 1) throw new Error('Longitud de clave inválida');
  const safeChunk = Number.isInteger(chunkSize) && chunkSize > 0 ? chunkSize : 5_000;

  // `create` precomputa las almohadillas del HMAC una sola vez; clonar permite
  // reutilizar esa clave en cada una de las 100 000 iteraciones.
  const macKey = hmac.create(sha1, utf8Encode(password));
  const mac = (message: Uint8Array): Uint8Array =>
    macKey.clone().update(message).digest() as Uint8Array;
  const blocks = Math.ceil(dkLen / 20);
  const total = iterations * blocks;
  const result = new Uint8Array(dkLen);
  let completed = 0;

  for (let block = 1; block <= blocks; block++) {
    const counter = new Uint8Array([0, 0, 0, block]);
    const input = new Uint8Array(salt.length + counter.length);
    input.set(salt);
    input.set(counter, salt.length);

    let u = mac(input);
    const t = new Uint8Array(u);
    completed++;

    for (let i = 1; i < iterations; i++) {
      u = mac(u);
      for (let j = 0; j < u.length; j++) t[j] ^= u[j];
      completed++;
      if (completed % safeChunk === 0 && completed < total) {
        onProgress?.(completed, total);
        await yieldFn();
      }
    }

    const offset = (block - 1) * 20;
    result.set(t.subarray(0, Math.min(20, dkLen - offset)), offset);
  }

  onProgress?.(total, total);
  return result;
}
