import { useMemo } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTypeScale } from '../hooks/useTypeScale';
import { useEnterAnimation } from '../hooks/useEnterAnimation';
import { radius, spacing, useTheme, type ColorTokens } from '../theme';

type Props = {
  visible: boolean;
  /** Avance entre 0 y 1. */
  progress: number;
  label: string;
  detail?: string;
};

/**
 * Cubre la pantalla mientras se deriva la clave del respaldo.
 *
 * Además de mostrar el avance, intercepta todos los toques: el PIN ya está
 * desactivado en PinPad, pero este overlay evita cambios de modo, volver o
 * cualquier otra acción mientras el PBKDF2 está cediendo turnos.
 */
export default function ProgressOverlay({ visible, progress, label, detail }: Props) {
  const { t } = useTypeScale();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const enter = useEnterAnimation(visible);
  if (!visible) return null;

  const safeProgress = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const percent = Math.round(safeProgress * 100);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: enter.opacity }]}
      pointerEvents="auto"
      accessible
      accessibilityViewIsModal
      accessibilityRole="alert"
      accessibilityLabel={`${label}. Progreso ${percent} por ciento. No cierres la app.`}
    >
      <Animated.View style={[styles.card, enter]}>
        <View style={styles.iconWrap}>
          <Ionicons name="lock-closed-outline" size={24} color={colors.accent} accessible={false} />
        </View>
        <Text style={[styles.title, { fontSize: t(17) }]} maxFontSizeMultiplier={1.3}>
          {label}
        </Text>
        <Text style={[styles.detail, { fontSize: t(12.5) }]} maxFontSizeMultiplier={1.3}>
          {detail ?? 'Mantén la app abierta. La operación termina en unos segundos.'}
        </Text>

        <View
          style={styles.track}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Avance ${percent} por ciento`}
        >
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
        <Text style={[styles.percent, { fontSize: t(12) }]} maxFontSizeMultiplier={1.3}>
          {percent}%
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    backdrop: {
      zIndex: 20,
      backgroundColor: 'rgba(2,5,12,0.78)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    card: {
      width: '100%',
      maxWidth: 340,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
      padding: spacing.lg,
      alignItems: 'center',
      gap: 10,
    },
    iconWrap: {
      width: 48,
      height: 48,
      borderRadius: 16,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { color: colors.text, fontWeight: '800', textAlign: 'center' },
    detail: { color: colors.muted, lineHeight: 19, textAlign: 'center' },
    track: {
      width: '100%',
      height: 9,
      borderRadius: 999,
      backgroundColor: colors.surfaceLight,
      overflow: 'hidden',
      marginTop: 4,
    },
    fill: { height: '100%', borderRadius: 999, backgroundColor: colors.accent },
    percent: { color: colors.accent, fontWeight: '800' },
  });
