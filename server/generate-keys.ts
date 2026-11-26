import { generateKeys } from './keys';

const keys = generateKeys();
console.log('Claves locales generadas/verificadas:');
console.log('  master.key       (AES-256, modo 600)');
console.log('  jwt_private.pem  (Ed25519, modo 600)');
console.log('  jwt_public.pem   (Ed25519)');
console.log(`  kid: ${keys.keyId}`);
