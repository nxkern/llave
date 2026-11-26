import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

type Props = { children: ReactNode };

/** Fondo común: gradiente profundo + dos halos de color muy suaves. */
export default function Background({ children }: Props) {
  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#0D1A33', '#070C17', '#04070D']}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[styles.orb, styles.orbTeal]} />
      <View pointerEvents="none" style={[styles.orb, styles.orbViolet]} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#04070D', overflow: 'hidden' },
  content: { flex: 1 },
  orb: { position: 'absolute', borderRadius: 999 },
  orbTeal: {
    width: 320,
    height: 320,
    top: -140,
    right: -120,
    backgroundColor: 'rgba(45,212,191,0.16)',
  },
  orbViolet: {
    width: 300,
    height: 300,
    bottom: -160,
    left: -130,
    backgroundColor: 'rgba(129,140,248,0.12)',
  },
});
