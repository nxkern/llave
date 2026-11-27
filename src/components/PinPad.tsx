import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GradientButton from './GradientButton';
import { radius, useTheme, type ColorTokens } from '../theme';
import { useFineMotion } from '../hooks/useFineMotion';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  maxLength?: number;
  disabled?: boolean;
  busy?: boolean;
  error?: string | null;
  submitLabel?: string;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'delete'];

type PinDotProps = {
  filled: boolean;
  style: StyleProp<ViewStyle>;
  filledStyle: StyleProp<ViewStyle>;
  reducedMotion: boolean;
  dot: number;
};

function PinDot({ filled, style, filledStyle, reducedMotion, dot }: PinDotProps) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!filled || reducedMotion || dot === 0) {
      scale.setValue(1);
      return;
    }
    const pop = Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.12,
        duration: dot / 2,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: dot / 2,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    pop.start();
    return () => pop.stop();
  }, [filled, reducedMotion, dot, scale]);

  return <Animated.View style={[style, filled && filledStyle, { transform: [{ scale }] }]} />;
}

export default function PinPad({
  value,
  onChange,
  onSubmit,
  maxLength = 6,
  disabled = false,
  busy = false,
  error = null,
  submitLabel = 'Continuar',
}: Props) {
  const { colors } = useTheme();
  const { reducedMotion, dot } = useFineMotion();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const complete = value.length === maxLength;

  return (
    <View style={styles.wrapper}>
      <View style={styles.dots} accessibilityLabel={`${value.length} de ${maxLength} dígitos`}>
        {Array.from({ length: maxLength }).map((_, index) => (
          <PinDot
            key={index}
            filled={index < value.length}
            style={styles.dot}
            filledStyle={styles.dotFilled}
            reducedMotion={reducedMotion}
            dot={dot}
          />
        ))}
      </View>

      <Text style={[styles.error, !error && styles.errorHidden]}>{error || ' '}</Text>

      <View style={styles.keypad}>
        {KEYS.map((key, index) => {
          if (!key) return <View key={index} style={styles.key} />;
          const isDelete = key === 'delete';
          const keyDisabled = disabled || busy || (!isDelete && complete);
          return (
            <Pressable
              key={index}
              style={({ pressed }) => [
                styles.key,
                pressed && !keyDisabled && styles.keyPressed,
                keyDisabled && styles.keyDisabled,
              ]}
              disabled={keyDisabled}
              onPress={() => onChange(isDelete ? value.slice(0, -1) : value + key)}
              accessibilityRole="button"
              accessibilityLabel={isDelete ? 'Borrar' : `Tecla ${key}`}
              hitSlop={4}
            >
              {isDelete ? (
                <Ionicons name="backspace-outline" size={24} color={colors.muted} />
              ) : (
                <Text style={styles.keyText}>{key}</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <GradientButton
        label={submitLabel}
        onPress={onSubmit}
        loading={busy}
        disabled={!complete || disabled}
        icon="arrow-forward"
        style={styles.submit}
      />
    </View>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    wrapper: { width: '100%', alignItems: 'center' },
    dots: { flexDirection: 'row', gap: 10, marginTop: 6 },
    dot: {
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    dotFilled: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
      shadowColor: colors.accent,
      shadowOpacity: 0.6,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 0 },
      elevation: 4,
    },
    error: { color: colors.danger, fontSize: 13, marginTop: 14, minHeight: 18 },
    errorHidden: { opacity: 0 },
    keypad: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 10,
      maxWidth: 310,
      marginTop: 4,
    },
    key: {
      width: 86,
      height: 62,
      borderRadius: radius.large,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyPressed: {
      backgroundColor: colors.surfaceLight,
      borderColor: colors.borderStrong,
      transform: [{ scale: 0.97 }],
    },
    keyDisabled: { opacity: 0.35 },
    keyText: { color: colors.text, fontSize: 26, fontWeight: '600' },
    submit: { marginTop: 22, width: 286 },
  });
