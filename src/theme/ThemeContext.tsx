import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import {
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
} from './tokens';

type ThemeValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  colors: ColorTokens;
  gradients: GradientTokens;
  systemIsDark: boolean;
  statusStyle: 'light' | 'dark';
};

const darkValue: ThemeValue = {
  mode: 'dark',
  setMode: () => {},
  colors: darkColors,
  gradients: darkGradients,
  systemIsDark: true,
  statusStyle: 'light',
};

const ThemeContext = createContext<ThemeValue>(darkValue);

/** Proveedor sin estado interno del modo: la app persiste la preferencia en Settings. */
export function ThemeProvider({
  mode,
  onModeChange,
  children,
}: {
  mode: ThemeMode;
  onModeChange: (mode: ThemeMode) => void;
  children: ReactNode;
}) {
  const scheme = useColorScheme();
  const [systemIsDark, setSystemIsDark] = useState(scheme === 'dark');

  useEffect(() => {
    setSystemIsDark(scheme === 'dark');
  }, [scheme]);

  const value = useMemo<ThemeValue>(() => {
    const dark = mode === 'system' ? systemIsDark : mode === 'dark';
    return {
      mode,
      setMode: onModeChange,
      colors: dark ? darkColors : lightColors,
      gradients: dark ? darkGradients : lightGradients,
      systemIsDark,
      statusStyle: statusBarStyle(mode, systemIsDark),
    };
  }, [mode, onModeChange, systemIsDark]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

export { resolveColors, resolveGradients };
