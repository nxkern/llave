/**
 * Helpers puros de accesibilidad: sin React Native, testeables con tsx --test.
 * No alteran seguridad, criptografía ni lógica de negocio.
 */

export const FONT_SCALE_CAP = 1.3;
export const FONT_SCALE_LARGE_THRESHOLD = 1.15;

export function scaledFontSize(base: number, fontScale: number, cap = FONT_SCALE_CAP): number {
  const safeBase = Number.isFinite(base) ? base : 0;
  const safeScale = Number.isFinite(fontScale) ? fontScale : 1;
  const safeCap = Number.isFinite(cap) && cap >= 1 ? cap : FONT_SCALE_CAP;
  const factor = Math.min(Math.max(safeScale, 1), safeCap);
  return Math.round(safeBase * factor);
}

export function chipLabel(grupo: string, valor: string): string {
  const g = grupo.trim();
  const v = valor.trim();
  if (!g) return v;
  if (!v) return g;
  return `${g} ${v}`;
}

export function offsetButtonLabel(delta: number): string {
  const amount = Math.abs(delta);
  const amountText = amount === 5 ? 'cinco' : String(amount);
  const unit = amount === 1 ? 'segundo' : 'segundos';
  const verb = delta < 0 ? 'Quitar' : 'Añadir';
  return `${verb} ${amountText} ${unit} de desfase`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error(`Color hex inválido: ${hex}`);
  const value = parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}
