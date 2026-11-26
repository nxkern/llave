import crypto from 'node:crypto';
import { config } from './config';

export type JwtPayload = {
  sub: string;
  iat: number;
  exp: number;
  jti: string;
  scope: 'mfa';
  drift: number;
  risk: number;
};

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** JWT firmado con Ed25519 usando claves generadas en infraestructura propia. */
export function signJwt(
  keys: { privateKey: crypto.KeyObject; keyId: string },
  input: Omit<JwtPayload, 'iat' | 'exp' | 'jti'>,
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    ...input,
    iat: now,
    exp: now + config.jwtTtlSec,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const header = { alg: 'EdDSA', typ: 'JWT', kid: keys.keyId };
  const message = `${encode(header)}.${encode(payload)}`;
  const signature = crypto.sign(null, Buffer.from(message), keys.privateKey);
  return `${message}.${signature.toString('base64url')}`;
}

export function verifyJwt(token: string, publicKey: crypto.KeyObject): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as {
      alg?: string;
    };
    if (header.alg !== 'EdDSA') return null;

    const valid = crypto.verify(
      null,
      Buffer.from(`${encodedHeader}.${encodedPayload}`),
      publicKey,
      Buffer.from(encodedSignature, 'base64url'),
    );
    if (!valid) return null;

    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as JwtPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.scope !== 'mfa' || payload.exp <= now || payload.iat > now + 30) return null;
    return payload;
  } catch {
    return null;
  }
}
