import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import ConfirmDialog from '../components/ConfirmDialog';
import PinPad from '../components/PinPad';
import { authenticateBiometrics, getBiometricsAvailability } from '../core/biometrics';
import { lockDurationForAttempt, verifyPin, type PinRecord } from '../core/auth';
import { radius, shadow, useTheme, type ColorTokens } from '../theme';
import { useEnterAnimation } from '../hooks/useEnterAnimation';
import { AppState } from 'react-native';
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
    const { colors, gradients } = useTheme();
    const styles = useMemo(() => makeStyles(colors), [colors]);
    const logoEnter = useEnterAnimation(true);
    const [pin, setPin] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [bioBusy, setBioBusy] = useState(false);
    const [bioAvailable, setBioAvailable] = useState(false);
    const [now, setNow] = useState(Date.now());
    const [confirmReset, setConfirmReset] = useState(false);
    const autoBioTried = useRef(false);
    const [foregroundTick, setForegroundTick] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const remainingLockMs = Math.max(0, settings.lockedUntil - now);
    const secondsLeft = Math.ceil(remainingLockMs / 1000);
    const locked = remainingLockMs > 0;

    useEffect(() => {
        let mounted = true;
        if (!settings.biometricsEnabled) {
            setBioAvailable(false);
            return () => {
                mounted = false;
            };
        }
        void getBiometricsAvailability(Platform.OS, LocalAuthentication).then((result) => {
            if (mounted) setBioAvailable(result.available);
        });
        return () => {
            mounted = false;
        };
    }, [settings.biometricsEnabled]);

    const tryBiometrics = useCallback(async () => {
        if (!settings.biometricsEnabled || !bioAvailable || locked || busy || bioBusy) return;

        const ok = await authenticateBiometrics(Platform.OS, LocalAuthentication, 'Desbloquear Llave');
        setBioBusy(false);
        if (ok) onSuccess();
    }, [bioAvailable, bioBusy, busy, locked, onSuccess, settings.biometricsEnabled]);

    useEffect(() => {
        if (!settings.biometricsEnabled || !bioAvailable || locked || autoBioTried.current) return;
        autoBioTried.current = true;
        void tryBiometrics();
    }, [bioAvailable, locked, settings.biometricsEnabled, tryBiometrics]);

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (nextAppState) => {

            if (nextAppState === "active") {
                autoBioTried.current = false
                setForegroundTick((tick) => tick + 1);
            } else if (nextAppState === "background") {
                try {
                    void LocalAuthentication.cancelAuthenticate();
                } catch (e) { }
            }
        })
        return () => subscription.remove()
    }, [])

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
                <Animated.View style={[styles.logo, shadow.glow, logoEnter]}>
                    <LinearGradient
                        colors={gradients.brand}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.logoFill}
                    >
                        <Ionicons name="key" size={34} color={colors.onAccent} />
                    </LinearGradient>
                </Animated.View>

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

                {settings.biometricsEnabled && bioAvailable && !locked ? (
                    <Pressable
                        style={({ pressed }) => [styles.bioButton, pressed && styles.bioPressed]}
                        onPress={() => void tryBiometrics()}
                        disabled={bioBusy || busy}
                        accessibilityRole="button"
                        accessibilityLabel="Desbloquear con biometría"
                    >
                        <Ionicons name="finger-print-outline" size={16} color={colors.accent} />
                        <Text style={styles.bioText}>{bioBusy ? 'Verificando...' : 'Usar biometría'}</Text>
                    </Pressable>
                ) : null}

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

const makeStyles = (colors: ColorTokens) =>
    StyleSheet.create({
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
        bioButton: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginTop: 18,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: 'rgba(76,141,255,0.28)',
            backgroundColor: colors.accentSoft,
        },
        bioPressed: { opacity: 0.7 },
        bioText: { color: colors.accent, fontSize: 12.5, fontWeight: '700' },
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
