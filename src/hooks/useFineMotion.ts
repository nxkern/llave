import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { MOTION, motionDelay, motionDuration } from '../core/motion';

/**
 * Movimiento respetuoso con el sistema: si el usuario activó "reducir movimiento",
 * las animaciones terminan al instante y no se crean bucles.
 */
export function useFineMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReducedMotion(enabled);
      })
      .catch(() => {
        if (mounted) setReducedMotion(false);
      });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mounted) setReducedMotion(enabled);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return {
    reducedMotion,
    enter: motionDuration(MOTION.enter, reducedMotion),
    press: motionDuration(MOTION.press, reducedMotion),
    dot: motionDuration(MOTION.dot, reducedMotion),
    drift: motionDuration(MOTION.drift, reducedMotion),
    rise: reducedMotion ? 0 : MOTION.rise,
    float: reducedMotion ? 0 : MOTION.float,
    delay: (index: number) => motionDelay(index, reducedMotion),
  };
}
