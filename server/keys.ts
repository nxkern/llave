import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';

export type ServerKeys = {
  masterKey: Uint8Array;
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  keyId: string;
};

function ensureDir() {
  fs.mkdirSync(config.keysDir, { recursive: true, mode: 0o700 });
}

function writeSecret(file: string, value: string) {
  fs.writeFileSync(file, value, { mode: 0o600, flag: 'wx' });
}

/** Genera las claves locales una sola vez. Ninguna sale del servidor. */
export function generateKeys(): ServerKeys {
  ensureDir();
  const masterPath = path.join(config.keysDir, 'master.key');
  const privatePath = path.join(config.keysDir, 'jwt_private.pem');
  const publicPath = path.join(config.keysDir, 'jwt_public.pem');

  if (!fs.existsSync(masterPath)) {
    writeSecret(masterPath, crypto.randomBytes(32).toString('hex'));
  }
  if (!fs.existsSync(privatePath) || !fs.existsSync(publicPath)) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    writeSecret(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
    writeSecret(publicPath, publicKey.export({ type: 'spki', format: 'pem' }).toString());
  }

  return loadKeys();
}

export function loadKeys(): ServerKeys {
  ensureDir();
  const masterPath = path.join(config.keysDir, 'master.key');
  const privatePath = path.join(config.keysDir, 'jwt_private.pem');
  const publicPath = path.join(config.keysDir, 'jwt_public.pem');

  if (![masterPath, privatePath, publicPath].every((file) => fs.existsSync(file))) {
    return generateKeys();
  }

  const masterHex = fs.readFileSync(masterPath, 'utf8').trim();
  if (!/^[0-9a-f]{64}$/i.test(masterHex)) throw new Error('Clave maestra inválida');

  const privateKey = crypto.createPrivateKey(fs.readFileSync(privatePath, 'utf8'));
  const publicKey = crypto.createPublicKey(fs.readFileSync(publicPath, 'utf8'));
  const keyId = crypto
    .createHash('sha256')
    .update(publicKey.export({ type: 'spki', format: 'der' }))
    .digest('hex')
    .slice(0, 16);

  return {
    masterKey: Uint8Array.from(Buffer.from(masterHex, 'hex')),
    privateKey,
    publicKey,
    keyId,
  };
}
