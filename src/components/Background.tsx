import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, gradients } from '../theme';

type Props = { children: ReactNode };

/** Fondo común: gradiente profundo + dos halos de color muy suaves. */
export default function Background({ children }: Props) {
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, overflow: 'hidden' },
  content: { flex: 1 },
  orb: { position: 'absolute', borderRadius: 999 },
  orbBlue: {
    width: 320,
    height: 320,
    top: -140,
    right: -120,
    backgroundColor: 'rgba(76,141,255,0.16)',
  },
  orbIndigo: {
    width: 300,
    height: 300,
    bottom: -160,
    left: -130,
    backgroundColor: 'rgba(139,124,255,0.12)',
  },
});
