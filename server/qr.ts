import QRCode from 'qrcode';

/** Convierte una URI otpauth:// en un SVG listo para mostrar en una página web. */
export async function qrDataUri(value: string): Promise<string> {
  const svg = await QRCode.toString(value, {
    type: 'svg',
    margin: 1,
    color: { dark: '#0B1224', light: '#FFFFFF' },
  });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
