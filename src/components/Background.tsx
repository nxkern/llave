import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

type Props = { children: ReactNode };

/** Fondo común: degradado suave + dos halos. Sigue el tema activo. */
export default function Background({ children }: Props) {
  const { colors, gradients } = useTheme();
  const styles = useMemo(() => makeStyles(colors.background), [colors.background]);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={gradients.background}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[styles.orb, styles.orbBlue]} />
      <View pointerEvents="none" style={[styles.orb, styles.orbIndigo]} />
      <SafeAreaView style={styles.content}>{children}</SafeAreaView>
    </View>
  );
}

const makeStyles = (background: string) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: background, overflow: 'hidden' },
    content: { flex: 1 },
    orb: { position: 'absolute', borderRadius: 999 },
    orbBlue: {
      width: 320,
      height: 320,
      top: -140,
      right: -120,
      backgroundColor: 'rgba(76,141,255,0.10)',
    },
    orbIndigo: {
      width: 300,
      height: 300,
      bottom: -160,
      left: -130,
      backgroundColor: 'rgba(139,124,255,0.08)',
    },
  });
