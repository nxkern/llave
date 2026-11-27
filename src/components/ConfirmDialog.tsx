import { useMemo } from 'react';
import { Animated, Modal, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GradientButton from './GradientButton';
import { radius, shadow, useTheme, type ColorTokens } from '../theme';
import { useEnterAnimation } from '../hooks/useEnterAnimation';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Diálogo de confirmación propio. En React Native Web, `Alert.alert` ignora los
 * botones, así que usamos un Modal para que el borrado funcione en web y móvil.
 */
export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const enter = useEnterAnimation(visible);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.dialog, shadow.card, enter]} accessibilityRole="alert">
          <View style={[styles.icon, destructive ? styles.iconDanger : styles.iconAccent]}>
            <Ionicons
              name={destructive ? 'trash-outline' : 'shield-checkmark-outline'}
              size={24}
              color={destructive ? colors.danger : colors.accent}
            />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.row}>
            <GradientButton
              label={cancelLabel}
              onPress={onCancel}
              variant="ghost"
              style={styles.button}
            />
            <GradientButton
              label={confirmLabel}
              onPress={onConfirm}
              variant={destructive ? 'danger' : 'primary'}
              style={styles.button}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(2,5,12,0.72)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    dialog: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
      padding: 24,
    },
    icon: {
      width: 52,
      height: 52,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    iconDanger: { backgroundColor: colors.dangerSoft },
    iconAccent: { backgroundColor: colors.accentSoft },
    title: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
    message: { color: colors.muted, fontSize: 13.5, lineHeight: 20, marginTop: 8 },
    row: { flexDirection: 'row', gap: 10, marginTop: 24 },
    button: { flex: 1 },
  });
