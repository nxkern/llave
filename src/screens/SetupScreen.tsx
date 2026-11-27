import { useState, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import PinPad from '../components/PinPad';
import { makePinRecord, verifyPin, type PinRecord } from '../core/auth';
import { radius, shadow, useTheme, type ColorTokens } from '../theme';

type Step = 'current' | 'create' | 'confirm';

type Props = {
  /** Si existe, el flujo es "cambiar PIN" y primero pide el actual. */
  pinRecord: PinRecord | null;
  onDone: (record: PinRecord) => void;
  onCancel?: () => void;
};

const COPY: Record<Step, { title: string; subtitle: string; label: string }> = {
  current: {
    title: 'PIN actual',
    subtitle: 'Confirma tu PIN para poder cambiarlo.',
    label: 'Verificar',
  },
  create: {
    title: 'Crea tu PIN',
    subtitle: '6 dígitos. Se guarda como un hash derivado, nunca en texto plano.',
    label: 'Continuar',
  },
  confirm: {
    title: 'Repite tu PIN',
    subtitle: 'Confirma los 6 dígitos para terminar.',
    label: 'Guardar',
  },
};

export default function SetupScreen({ pinRecord, onDone, onCancel }: Props) {
  const { colors, gradients } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [step, setStep] = useState<Step>(pinRecord ? 'current' : 'create');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (value: string) => {
    setPin(value);
    setError(null);
  };

  const submit = async () => {
    if (step === 'current') {
      if (!pinRecord || !verifyPin(pin, pinRecord)) {
        setError('PIN incorrecto');
        setPin('');
        return;
      }
      setPin('');
      setStep('create');
      return;
    }

    if (step === 'create') {
      setFirstPin(pin);
      setPin('');
      setStep('confirm');
      return;
    }

    if (pin !== firstPin) {
      setError('Los PIN no coinciden');
      setPin('');
      return;
    }

    setBusy(true);
    // Dejamos que React pinte el indicador antes de derivar la clave (~1 s).
    setTimeout(() => {
      try {
        const salt = Crypto.getRandomBytes(16);
        onDone(makePinRecord(pin, salt));
      } catch {
        setError('No se pudo guardar el PIN');
        setBusy(false);
      }
    }, 30);
  };

  const copy = COPY[step];

  return (
    <Background>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View
          style={styles.badge}
          accessible
          accessibilityRole="text"
          accessibilityLabel={pinRecord ? 'Cambiar PIN' : 'Primer inicio'}
        >
          <View style={styles.badgeDot} accessible={false} />
          <Text style={styles.badgeText}>{pinRecord ? 'CAMBIAR PIN' : 'PRIMER INICIO'}</Text>
        </View>

        <View style={[styles.logo, shadow.glow]}>
          <LinearGradient
            colors={gradients.brand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoFill}
          >
            <Ionicons name="key" size={30} color={colors.onAccent} />
          </LinearGradient>
        </View>

        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.subtitle}>{copy.subtitle}</Text>

        <PinPad
          value={pin}
          onChange={change}
          onSubmit={submit}
          busy={busy}
          error={error}
          submitLabel={copy.label}
        />

        {onCancel && step === 'current' && (
          <Pressable onPress={onCancel} style={styles.cancel}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        )}

        <View style={styles.footerCard}>
          <Ionicons name="lock-closed-outline" size={15} color={colors.accent} />
          <Text style={styles.footer}>
            Tus claves y tu PIN se quedan en este dispositivo. No hay cuenta, correo ni servidor.
          </Text>
        </View>
      </ScrollView>
    </Background>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    container: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      paddingBottom: 40,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      paddingHorizontal: 14,
      paddingVertical: 7,
      marginBottom: 22,
    },
    badgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
    badgeText: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
    logo: {
      width: 76,
      height: 76,
      borderRadius: 26,
      overflow: 'hidden',
      marginBottom: 22,
    },
    logoFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    title: {
      color: colors.text,
      fontSize: 32,
      fontWeight: '800',
      textAlign: 'center',
      letterSpacing: -0.7,
    },
    subtitle: {
      color: colors.muted,
      fontSize: 14,
      textAlign: 'center',
      marginTop: 10,
      marginBottom: 26,
      maxWidth: 330,
      lineHeight: 21,
    },
    cancel: { marginTop: 18, padding: 10 },
    cancelText: { color: colors.muted, fontSize: 14 },
    footerCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 34,
      maxWidth: 330,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.medium,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    footer: {
      flex: 1,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 17,
    },
  });
