import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import ConfirmDialog from '../components/ConfirmDialog';
import PinPad from '../components/PinPad';
import { lockDurationForAttempt, verifyPin, type PinRecord } from '../core/auth';
import { colors, gradients, radius, shadow } from '../theme';
import type { Settings } from '../storage/storage';

type Props = {
  pinRecord: PinRecord;
  settings: Settings;
  onSettingsChange: (settings: Settings) => void;
  onSuccess: () => void;
  onReset: () => void;
};

export default function UnlockScreen({
  pinRecord,
  settings,
  onSettingsChange,
  onSuccess,
  onReset,
}: Props) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remainingLockMs = Math.max(0, settings.lockedUntil - now);
  const secondsLeft = Math.ceil(remainingLockMs / 1000);
  const locked = remainingLockMs > 0;

  const submit = () => {
    if (locked) return;

    setBusy(true);
    // Pequeña pausa para que el derivado del PIN no bloquee el render.
    setTimeout(() => {
      if (verifyPin(pin, pinRecord)) {
        onSettingsChange({ ...settings, failedAttempts: 0, lockedUntil: 0 });
        setBusy(false);
        onSuccess();
        return;
      }

      const attempts = settings.failedAttempts + 1;
      const duration = lockDurationForAttempt(attempts);
      onSettingsChange({
        ...settings,
        failedAttempts: attempts,
        lockedUntil: duration > 0 ? Date.now() + duration : 0,
      });
      setError(
        duration > 0
          ? `Demasiados intentos. Espera ${Math.ceil(duration / 1000)} s.`
          : `PIN incorrecto (${attempts}/5)`,
      );
      setPin('');
      setBusy(false);
    }, 30);
  };

  const reset = () => {
    setConfirmReset(true);
  };

  return (
    <Background>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={[styles.logo, shadow.glow]}>
          <LinearGradient
            colors={gradients.brand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoFill}
          >
            <Ionicons name="finger-print" size={34} color={colors.onAccent} />
          </LinearGradient>
        </View>

        <Text style={styles.title}>Llave</Text>
        <Text style={styles.subtitle}>
          {locked
            ? 'Bloqueado por seguridad. Espera un momento antes de reintentar.'
            : 'Ingresa tu PIN para ver tus códigos.'}
        </Text>

        {locked ? (
          <View style={styles.lockCard}>
            <Ionicons name="time-outline" size={17} color={colors.warning} />
            <Text style={styles.lockText}>Reintenta en {secondsLeft} s</Text>
          </View>
        ) : null}

        <PinPad
          value={pin}
          onChange={(value) => {
            setPin(value);
            setError(null);
          }}
          onSubmit={submit}
          disabled={locked}
          busy={busy}
          error={error}
          submitLabel="Desbloquear"
        />

        <Pressable onPress={reset} style={styles.reset}>
          <Ionicons name="trash-outline" size={14} color={colors.faint} />
          <Text style={styles.resetText}>Borrar datos y empezar de nuevo</Text>
        </Pressable>

        <Text style={styles.footer}>Códigos que caducan cada 30 segundos, sin conexión.</Text>
      </ScrollView>

      <ConfirmDialog
        visible={confirmReset}
        title="Borrar todos los datos"
        message="Se eliminarán el PIN y todas las cuentas de este dispositivo. No se puede deshacer."
        confirmLabel="Borrar todo"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          onReset();
        }}
      />
    </Background>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    paddingBottom: 44,
  },
  logo: {
    width: 82,
    height: 82,
    borderRadius: 28,
    overflow: 'hidden',
    marginBottom: 22,
  },
  logoFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22,
    maxWidth: 320,
    lineHeight: 21,
  },
  lockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(251,191,36,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.25)',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 18,
  },
  lockText: { color: colors.warning, fontSize: 12.5, fontWeight: '700' },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 32,
    padding: 10,
  },
  resetText: { color: colors.faint, fontSize: 12.5, textDecorationLine: 'underline' },
  footer: { color: colors.faint, fontSize: 11.5, marginTop: 18, textAlign: 'center' },
});
