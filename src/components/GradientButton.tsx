import { useEffect, useMemo, useRef, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { radius, shadow, useTheme, type ColorTokens } from '../theme';
import { useFineMotion } from '../hooks/useFineMotion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  label: string;
  onPress: () => void;
  icon?: ComponentProps<typeof Ionicons>['name'];
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger';
  style?: StyleProp<ViewStyle>;
};

export default function GradientButton({
  label,
  onPress,
  icon,
  loading = false,
  disabled = false,
  variant = 'primary',
  style,
}: Props) {
  const { colors, gradients } = useTheme();
  const { reducedMotion, press } = useFineMotion();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const scale = useRef(new Animated.Value(1)).current;
  const inactive = disabled || loading;

  useEffect(() => () => scale.stopAnimation(), [scale]);

  const animatePress = (toValue: number) => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }
    Animated.timing(scale, {
      toValue,
      duration: press,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };
  const foreground =
    variant === 'primary' ? colors.onAccent : variant === 'danger' ? colors.onAccent : colors.accent;

  const content = (
    <View style={styles.content}>
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={19} color={foreground} /> : null}
          <Text style={[styles.label, { color: foreground }]}>{label}</Text>
        </>
      )}
    </View>
  );

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        if (!inactive) animatePress(0.985);
      }}
      onPressOut={() => animatePress(1)}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[
        styles.wrapper,
        variant === 'primary' && shadow.glow,
        variant === 'ghost' && styles.ghost,
        variant === 'danger' && styles.danger,
        inactive && styles.disabled,
        style,
        { transform: [{ scale }] },
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={gradients.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fill}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={styles.fill}>{content}</View>
      )}
    </AnimatedPressable>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    wrapper: {
      height: 54,
      borderRadius: radius.medium,
      overflow: 'hidden',
      // En web evita el anillo de foco del navegador; en móvil no hace nada.
      outlineColor: colors.accent,
    },
    fill: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    label: { fontSize: 16, fontWeight: '800', letterSpacing: 0.1 },
    ghost: {
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    danger: { backgroundColor: colors.danger },
    disabled: { opacity: 0.45 },
  });
