const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Decodifica Base32 RFC 4648 (A-Z, 2-7). Ignora espacios, guiones y mayúsculas/minúsculas. */
export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '');
  if (!clean) throw new Error('La clave está vacía');
  if (!new RegExp(`^[${ALPHABET}]+$`).test(clean)) {
    throw new Error('La clave solo puede contener letras A-Z y números 2-7');
  }
  if (clean.length % 8 === 1 || clean.length % 8 === 3 || clean.length % 8 === 6) {
    throw new Error('La clave Base32 no tiene una longitud válida');
  }

  const output = new Uint8Array(Math.floor((clean.length * 5) / 8));
  let buffer = 0;
  let bits = 0;
  let cursor = 0;

  for (const char of clean) {
    const value = ALPHABET.indexOf(char);
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output[cursor++] = (buffer >>> bits) & 0xff;
    }
  }

  return output.subarray(0, cursor);
}

/** Codifica bytes a Base32 RFC 4648 sin padding (formato usado por otpauth). */
export function base32Encode(input: Uint8Array): string {
  let bits = 0;
  let buffer = 0;
  let out = '';
  for (const byte of input) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(buffer >>> bits) & 31];
    }
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}
