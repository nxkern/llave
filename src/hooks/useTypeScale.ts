import { useWindowDimensions } from 'react-native';
import { FONT_SCALE_CAP, FONT_SCALE_LARGE_THRESHOLD, scaledFontSize } from '../core/a11y';

export function useTypeScale() {
  const { fontScale } = useWindowDimensions();
  const safeScale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  return {
    scale: safeScale,
    isLarge: safeScale > FONT_SCALE_LARGE_THRESHOLD,
    t: (base: number, cap = FONT_SCALE_CAP) => scaledFontSize(base, safeScale, cap),
  };
}
