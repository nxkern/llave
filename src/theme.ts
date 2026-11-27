import { Platform } from 'react-native';

/** Registro local de emisores: color + icono sin fetch externo. */
export {
  DEFAULT_ISSUER_THEME,
  ISSUER_THEMES,
  findIssuerTheme,
  issuerTheme,
  normalizeIssuer,
  type IssuerIcon,
  type IssuerTheme,
} from './core/issuerTheme';

export const colors = {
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
  accent: '#4C8DFF',
  accentSoft: 'rgba(76,141,255,0.14)',
  accentDark: '#1E4FA8',
  violet: '#8B7CFF',
  violetSoft: 'rgba(139,124,255,0.14)',
  onVioletSoft: '#A99BFF',
  hintText: '#93A3CC',
  onWarningSoft: '#FBBF24',
  danger: '#FB7185',
  dangerSoft: 'rgba(251,113,133,0.14)',
  warning: '#FBBF24',
  success: '#38BDF8',
  successSoft: 'rgba(56,189,248,0.14)',
  onAccent: '#FFFFFF',
};

/** Degradados compartidos: evita que cada pantalla repita los colores anteriores. */
export const gradients = {
  brand: [colors.accent, colors.violet] as const,
  primary: [colors.accent, colors.accentDark] as const,
  background: ['#101A34', '#0A1020', colors.background] as const,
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
