/** Tokens visuales por modo. Sin dependencias de React Native: son datos puros. */

export type ThemeMode = 'dark' | 'light' | 'system';

export type ColorTokens = {
  background: string;
  backgroundAlt: string;
  surface: string;
  surfaceSolid: string;
  surfaceLight: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  faint: string;
  accent: string;
  accentSoft: string;
  accentDark: string;
  violet: string;
  violetSoft: string;
  onVioletSoft: string;
  hintText: string;
  onWarningSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  success: string;
  successSoft: string;
  onAccent: string;
  /** Color del borde del teclado de PIN y de los botones secundarios. */
  controlBorder: string;
  /** Fondo de la pestaña sin seleccionar. */
  chipIdle: string;
  /** Texto del chip sin seleccionar. */
  chipIdleText: string;
};

export type GradientTokens = {
  brand: readonly [string, string];
  primary: readonly [string, string];
  background: readonly [string, string, string];
};

const shared = {
  accent: '#4C8DFF',
  accentDark: '#1E4FA8',
  violet: '#8B7CFF',
  danger: '#FB7185',
  warning: '#FBBF24',
  success: '#38BDF8',
  onAccent: '#FFFFFF',
};

export const darkColors: ColorTokens = {
  ...shared,
  background: '#070B18',
  backgroundAlt: '#0D1430',
  surface: 'rgba(255,255,255,0.045)',
  surfaceSolid: '#121B36',
  surfaceLight: 'rgba(255,255,255,0.08)',
  surfaceElevated: '#162043',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.16)',
  text: '#F5F8FF',
  muted: '#9AA8CE',
  faint: '#6B7BA6',
  accentSoft: 'rgba(76,141,255,0.14)',
  violetSoft: 'rgba(139,124,255,0.14)',
  onVioletSoft: '#A99BFF',
  hintText: '#93A3CC',
  onWarningSoft: '#FBBF24',
  dangerSoft: 'rgba(251,113,133,0.14)',
  successSoft: 'rgba(56,189,248,0.14)',
  controlBorder: 'rgba(255,255,255,0.10)',
  chipIdle: 'rgba(255,255,255,0.045)',
  chipIdleText: '#9AA8CE',
};

export const lightColors: ColorTokens = {
  ...shared,
  background: '#F6F8FD',
  backgroundAlt: '#EAF0FB',
  surface: '#FFFFFF',
  surfaceSolid: '#FFFFFF',
  surfaceLight: '#EDF2FB',
  surfaceElevated: '#FFFFFF',
  border: '#DCE4F2',
  borderStrong: '#B9C8E2',
  text: '#101A33',
  muted: '#52627F',
  faint: '#71809C',
  accent: '#2457D6',
  accentDark: '#173D9E',
  violet: '#5B45D6',
  danger: '#C42B4B',
  warning: '#9A6700',
  success: '#0E7490',
  onAccent: '#FFFFFF',
  accentSoft: '#E6EEFF',
  violetSoft: '#EDE9FF',
  onVioletSoft: '#4C37AD',
  hintText: '#5A6B88',
  onWarningSoft: '#8A5A00',
  dangerSoft: '#FDE8EC',
  successSoft: '#E2F6FA',
  controlBorder: '#DCE4F2',
  chipIdle: '#EDF2FB',
  chipIdleText: '#52627F',
};

export const darkGradients: GradientTokens = {
  brand: ['#4C8DFF', '#8B7CFF'],
  primary: ['#4C8DFF', '#1E4FA8'],
  background: ['#101A34', '#0A1020', '#070B18'],
};

export const lightGradients: GradientTokens = {
  brand: ['#3E7BEF', '#735FE8'],
  primary: ['#3E7BEF', '#214FB8'],
  background: ['#EAF0FB', '#F3F6FC', '#FFFFFF'],
};

/** Modo resuelto: `system` solo decide entre los dos register completos. */
export function resolveColors(mode: ThemeMode, systemIsDark: boolean): ColorTokens {
  const dark = mode === 'system' ? systemIsDark : mode === 'dark';
  return dark ? darkColors : lightColors;
}

export function resolveGradients(mode: ThemeMode, systemIsDark: boolean): GradientTokens {
  const dark = mode === 'system' ? systemIsDark : mode === 'dark';
  return dark ? darkGradients : lightGradients;
}

/** StatusBar expo: iconos claros sobre fondo oscuro, oscuros sobre fondo claro. */
export function statusBarStyle(mode: ThemeMode, systemIsDark: boolean): 'light' | 'dark' {
  const dark = mode === 'system' ? systemIsDark : mode === 'dark';
  return dark ? 'light' : 'dark';
}
