import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { useFineMotion } from './useFineMotion';

/**
 * Entrada corta y callada: aparecer + subir 8 px. Solo opacidad y transform,
 * así que corre en el hilo nativo y no obliga a recalcular layout.
 */
export function useEnterAnimation(visible = true, distance = 8) {
  const { reducedMotion, enter } = useFineMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(distance)).current;

  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      translateY.setValue(distance);
      return;
    }
    if (reducedMotion || enter === 0) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    opacity.setValue(0);
    translateY.setValue(distance);
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: enter,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: enter,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [visible, reducedMotion, enter, distance, opacity, translateY]);

  return { opacity, transform: [{ translateY }] };
}
