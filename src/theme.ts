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

/** Tema reactivo. Los archivos que importaban `colors` siguen funcionando. */
export { ThemeProvider, useTheme } from './theme/ThemeContext';
export {
  darkColors,
  darkGradients,
  lightColors,
  lightGradients,
  resolveColors,
  resolveGradients,
  statusBarStyle,
  type ColorTokens,
  type GradientTokens,
  type ThemeMode,
} from './theme/tokens';

/** Valores por defecto (oscuro) para código fuera del provider, como tests o arranque. */
import { darkColors, darkGradients } from './theme/tokens';

export const colors = darkColors;
export const gradients = darkGradients;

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
    shadowColor: darkColors.accent,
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
