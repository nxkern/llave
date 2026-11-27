import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useFineMotion } from '../hooks/useFineMotion';

type Props = { children: ReactNode };

/** Fondo común: degradado suave + dos halos que respiran muy lentamente. */
export default function Background({ children }: Props) {
  const { colors, gradients } = useTheme();
  const { reducedMotion, drift, float } = useFineMotion();
  const styles = useMemo(() => makeStyles(colors.background), [colors.background]);
  const orbA = useRef(new Animated.Value(0)).current;
  const orbB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion || drift === 0 || float === 0) {
      orbA.setValue(0);
      orbB.setValue(0);
      return;
    }
    const breathe = (value: Animated.Value, distance: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: distance,
            duration: drift,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration: drift,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
    const first = breathe(orbA, float);
    const second = breathe(orbB, -float);
    first.start();
    second.start();
    return () => {
      first.stop();
      second.stop();
      orbA.setValue(0);
      orbB.setValue(0);
    };
  }, [reducedMotion, drift, float, orbA, orbB]);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={gradients.background}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.orb, styles.orbBlue, { transform: [{ translateY: orbA }] }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.orb, styles.orbIndigo, { transform: [{ translateY: orbB }] }]}
      />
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
