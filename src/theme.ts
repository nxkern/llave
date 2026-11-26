import { Platform } from 'react-native';

export const colors = {
  background: '#060A13',
  backgroundAlt: '#0B1224',
  surface: 'rgba(255,255,255,0.045)',
  surfaceSolid: '#101827',
  surfaceLight: 'rgba(255,255,255,0.08)',
  surfaceElevated: '#141E33',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.16)',
  text: '#F4F7FF',
  muted: '#8B97B8',
  faint: '#5D6A8A',
  accent: '#2DD4BF',
  accentSoft: 'rgba(45,212,191,0.14)',
  accentDark: '#0F766E',
  violet: '#818CF8',
  violetSoft: 'rgba(129,140,248,0.14)',
  danger: '#FB7185',
  dangerSoft: 'rgba(251,113,133,0.14)',
  warning: '#FBBF24',
  success: '#34D399',
  onAccent: '#04110F',
};

export const radius = {
  small: 12,
  medium: 16,
  large: 22,
  xl: 28,
  pill: 999,
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 30,
};

export const shadow = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  glow: {
    shadowColor: colors.accent,
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
};

export const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
}) as string;
