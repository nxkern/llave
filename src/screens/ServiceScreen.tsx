import { useMemo, useState } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View, } from 'react-native';
import * as Crypto from 'expo-crypto';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import GradientButton from '../components/GradientButton';
import { base32Encode } from '../core/base32';
import { utf8Encode } from '../core/bytes';
import { parseOtpauth } from '../core/otpauth';
import { totp } from '../core/totp';
import { mono, radius, shadow, useTheme, type ColorTokens } from '../theme';
import type { Account, ServiceConfig } from '../storage/storage';

type Props = {
  config: ServiceConfig;
  accounts: Account[];
  onConfigChange: (config: ServiceConfig) => void;
  onEnrolled: (account: Account) => void;
  onDrift: (seconds: number) => void;
  onBack: () => void;
};

type Response = { status: number; data: Record<string, unknown> };

export default function ServiceScreen({
  config,
  accounts,
  onConfigChange,
  onEnrolled,
  onDrift,
  onBack,
}: Props) {
  const { colors, gradients } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [url, setUrl] = useState(config.url);
  const [alias, setAlias] = useState('');
  const [backupToken, setBackupToken] = useState(config.backupToken ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const account = accounts.find((item) => item.serverId === config.accountId);

  // Vectores oficiales RFC 6238 calculados aquí mismo: si algo falla, se ve en pantalla.
  const diagnostics = useMemo(() => {
    const keys = {
      SHA1: base32Encode(utf8Encode('12345678901234567890')),
      SHA256: base32Encode(utf8Encode('12345678901234567890123456789012')),
      SHA512: base32Encode(
        utf8Encode('1234567890123456789012345678901234567890123456789012345678901234'),
      ),
    };
    const expected = { SHA1: '94287082', SHA256: '46119246', SHA512: '90693936' };
    return (['SHA1', 'SHA256', 'SHA512'] as const).map((algorithm) => {
      const actual = totp(keys[algorithm], 59_000, 30, 8, 0, algorithm).code;
      return { algorithm, actual, ok: actual === expected[algorithm] };
    });
  }, []);

  const request = async (path: string, method: 'GET' | 'POST', body?: unknown): Promise<Response> => {
    const base = url.trim().replace(/\/$/, '');
    if (!/^https?:\/\/[^\s/]+/i.test(base)) {
      throw new Error('Escribe la URL del servidor, por ejemplo http://192.168.1.10:8787');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const data = (await response.json()) as Record<string, unknown>;
      return { status: response.status, data };
    } finally {
      clearTimeout(timer);
    }
  };

  const report = (text: string, error = false) => {
    setMessage(text);
    setIsError(error);
  };

  const saveUrl = () => {
    onConfigChange({ ...config, url: url.trim() });
    report('Servidor guardado en este dispositivo.');
  };

  const saveBackupToken = () => {
    onConfigChange({ ...config, url: url.trim(), backupToken: backupToken.trim() || undefined });
    report('Token de bóveda guardado. Ya puedes subir y bajar respaldos cifrados.');
  };

  const enroll = async () => {
    if (!alias.trim()) {
      report('Escribe un nombre para la cuenta.', true);
      return;
    }
    setBusy('enroll');
    try {
      const response = await request('/api/enroll', 'POST', { alias: alias.trim() });
      if (response.status !== 201) throw new Error(String(response.data.error ?? 'No se pudo inscribir'));

      const uri = String(response.data.uri);
      const parsed = parseOtpauth(uri);
      if (!parsed) throw new Error('El servidor devolvió una URI inválida');
      const id = Array.from(Crypto.getRandomBytes(12))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');

      onEnrolled({
        id,
        alias: alias.trim(),
        issuer: parsed.issuer,
        secret: parsed.secret,
        algorithm: parsed.algorithm as Account['algorithm'],
        period: parsed.period,
        digits: parsed.digits,
        createdAt: Date.now(),
        serverId: String(response.data.accountId),
      });
      onConfigChange({
        ...config,
        url: url.trim(),
        accountId: String(response.data.accountId),
        alias: alias.trim(),
        token: undefined,
        tokenExpiresAt: undefined,
      });
      setAlias('');
      report('Cuenta inscrita. La semilla se mostró una sola vez y quedó cifrada localmente.');
    } catch (error) {
      report(error instanceof Error ? error.message : 'Error al inscribir', true);
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    if (!config.accountId || !account) {
      report('Primero inscribe una cuenta en el servidor.', true);
      return;
    }
    setBusy('verify');
    try {
      const code = totp(
        account.secret,
        Date.now(),
        account.period,
        account.digits,
        0,
        account.algorithm,
      ).code;
      const response = await request('/api/verify', 'POST', {
        accountId: config.accountId,
        code,
        deviceId: config.deviceId,
      });
      setResult(response.data);
      if (response.status === 200 && typeof response.data.token === 'string') {
        const expiresIn = Number(response.data.expiresIn ?? 300);
        onConfigChange({
          ...config,
          token: response.data.token,
          tokenExpiresAt: Date.now() + expiresIn * 1000,
        });
        onDrift(Number(response.data.driftSteps ?? 0) * account.period);
        report(`Código validado. Deriva corregida: ${response.data.driftSteps} paso(s).`);
      } else {
        report(String(response.data.error ?? 'Código rechazado'), true);
      }
    } catch (error) {
      report(error instanceof Error ? error.message : 'Error al validar', true);
    } finally {
      setBusy(null);
    }
  };

  const checkSession = async () => {
    if (!config.token) {
      report('No hay una sesión válida todavía.', true);
      return;
    }
    setBusy('session');
    try {
      const response = await request('/api/session', 'POST', { token: config.token });
      setResult(response.data);
      report(
        response.status === 200 ? 'Sesión activa y firmada localmente.' : 'Sesión vencida o inválida.',
        response.status !== 200,
      );
    } catch (error) {
      report(error instanceof Error ? error.message : 'Error al consultar sesión', true);
    } finally {
      setBusy(null);
    }
  };

  const field = (label: string, value: string) => (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );

  return (
    <Background>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onBack} style={styles.back} accessibilityRole="button">
          <View style={styles.backIcon}>
            <Ionicons name="arrow-back" size={18} color={colors.text} />
          </View>
          <Text style={styles.backText}>Volver</Text>
        </Pressable>

        <View style={styles.header}>
          <View style={[styles.headerIcon, shadow.glow]}>
            <LinearGradient
              colors={gradients.brand}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerIconFill}
            >
              <Ionicons name="server" size={24} color={colors.onAccent} />
            </LinearGradient>
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>Servicio soberano</Text>
            <Text style={styles.subtitle}>
              Inscripción, validación y sesiones contra tu propio servidor.
            </Text>
          </View>
        </View>

        <View style={styles.diagCard}>
          <View style={styles.diagHeader}>
            <Ionicons name="pulse-outline" size={15} color={colors.accent} />
            <Text style={styles.diagTitle}>Diagnóstico TOTP · RFC 6238</Text>
          </View>
          {diagnostics.map((item) => (
            <View key={item.algorithm} style={styles.diagRow}>
              <Text style={styles.diagAlgo}>{item.algorithm}</Text>
              <Text style={styles.diagCode}>{item.actual}</Text>
              <Ionicons
                name={item.ok ? 'checkmark-circle' : 'close-circle'}
                size={15}
                color={item.ok ? colors.success : colors.danger}
              />
              <Text style={[styles.diagStatus, { color: item.ok ? colors.success : colors.danger }]}>
                {item.ok ? 'OK' : 'FALLO'}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>SERVIDOR</Text>
          <TextInput
            style={styles.input}
            value={url}
            onChangeText={(text) => {
              setUrl(text);
              setMessage(null);
            }}
            placeholder="http://192.168.1.10:8787"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <GradientButton
            label="Guardar URL"
            icon="save-outline"
            variant="ghost"
            onPress={saveUrl}
            style={styles.smallButton}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>BÓVEDA DE RESPALDOS (OPCIONAL)</Text>
          <TextInput
            style={styles.input}
            value={backupToken}
            onChangeText={(text) => {
              setBackupToken(text);
              setMessage(null);
            }}
            placeholder="BACKUP_TOKEN o ADMIN_TOKEN"
            placeholderTextColor={colors.faint}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <GradientButton
            label="Guardar token de bóveda"
            icon="lock-closed-outline"
            variant="ghost"
            onPress={saveBackupToken}
            style={styles.smallButton}
          />
          <Text style={styles.noticeText}>
            El token solo abre el depósito. El servidor guarda el archivo cifrado tal cual y nunca recibe tu PIN.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <View
              style={styles.stepBadge}
              accessible
              accessibilityRole="text"
              accessibilityLabel="Paso 1"
            >
              <Text style={styles.stepText}>1</Text>
            </View>
            <Text style={styles.sectionTitle}>Inscribir cuenta</Text>
          </View>
          <TextInput
            style={styles.input}
            value={alias}
            onChangeText={setAlias}
            placeholder="Nombre de la cuenta"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
          />
          <GradientButton
            label="Registrar en el servidor"
            icon="cloud-upload-outline"
            onPress={enroll}
            loading={busy === 'enroll'}
            disabled={busy !== null && busy !== 'enroll'}
          />
        </View>

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <View
              style={styles.stepBadge}
              accessible
              accessibilityRole="text"
              accessibilityLabel="Paso 2"
            >
              <Text style={styles.stepText}>2</Text>
            </View>
            <Text style={styles.sectionTitle}>Validar y sesión</Text>
          </View>

          {config.accountId ? field('Cuenta del servidor', config.accountId) : null}
          {config.tokenExpiresAt
            ? field('Sesión válida hasta', new Date(config.tokenExpiresAt).toLocaleTimeString())
            : null}

          <GradientButton
            label="Validar código actual"
            icon="shield-checkmark-outline"
            onPress={verify}
            loading={busy === 'verify'}
            disabled={busy !== null && busy !== 'verify'}
            style={styles.actionButton}
          />
          <GradientButton
            label="Verificar sesión (JWT)"
            icon="key-outline"
            variant="ghost"
            onPress={checkSession}
            loading={busy === 'session'}
            disabled={busy !== null && busy !== 'session'}
            style={styles.smallButton}
          />
        </View>

        {result ? (
          <View style={styles.result}>
            <View style={styles.resultHeader}>
              <Ionicons name="code-slash-outline" size={14} color={colors.violet} />
              <Text style={styles.resultTitle}>Respuesta del servicio</Text>
            </View>
            <Text style={styles.resultText}>{JSON.stringify(result, null, 2)}</Text>
          </View>
        ) : null}

        {message ? (
          <View style={[styles.message, isError && styles.messageError]}>
            <Ionicons
              name={isError ? 'alert-circle' : 'checkmark-circle'}
              size={16}
              color={isError ? colors.danger : colors.accent}
            />
            <Text style={[styles.messageText, isError && styles.messageTextError]}>{message}</Text>
          </View>
        ) : null}

        <View style={styles.notice}>
          <Ionicons name="lock-closed-outline" size={15} color={colors.faint} />
          <Text style={styles.noticeText}>
            Para usar el celular, inicia el servidor en la misma red y usa la IP local. En
            producción, coloca el servicio detrás de HTTPS con un proxy propio.
          </Text>
        </View>
      </ScrollView>
    </Background>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    container: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 48 },
    back: { flexDirection: 'row', alignItems: 'center', gap: 9, alignSelf: 'flex-start', paddingVertical: 6 },
    backIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    backText: { color: colors.muted, fontSize: 14 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18, marginBottom: 20 },
    headerIcon: { width: 54, height: 54, borderRadius: 19, overflow: 'hidden' },
    headerIconFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    headerText: { flex: 1 },
    title: { color: colors.text, fontSize: 25, fontWeight: '800', letterSpacing: -0.6 },
    subtitle: { color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 },
    diagCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.large,
      padding: 15,
      marginBottom: 14,
    },
    diagHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 },
    diagTitle: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
    diagRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
    diagAlgo: { color: colors.muted, fontSize: 11, fontWeight: '700', width: 52 },
    diagCode: { color: colors.text, fontSize: 12.5, fontFamily: mono, flex: 1 },
    diagStatus: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
      padding: 16,
      marginBottom: 14,
    },
    cardLabel: {
      color: colors.faint,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.6,
      marginBottom: 9,
    },
    input: {
      backgroundColor: 'rgba(0,0,0,0.20)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.medium,
      paddingHorizontal: 14,
      paddingVertical: 13,
      color: colors.text,
      fontSize: 14,
      marginBottom: 10,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 13 },
    stepBadge: {
      width: 24,
      height: 24,
      borderRadius: 8,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepText: { color: colors.accent, fontSize: 12, fontWeight: '800' },
    sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
    smallButton: { height: 46, marginTop: 2 },
    actionButton: { marginTop: 4 },
    field: {
      backgroundColor: 'rgba(0,0,0,0.18)',
      borderRadius: radius.medium,
      paddingHorizontal: 13,
      paddingVertical: 10,
      marginBottom: 9,
    },
    fieldLabel: { color: colors.faint, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6 },
    fieldValue: { color: colors.text, fontSize: 12.5, fontFamily: mono, marginTop: 3 },
    result: {
      backgroundColor: 'rgba(139,124,255,0.07)',
      borderWidth: 1,
      borderColor: 'rgba(139,124,255,0.20)',
      borderRadius: radius.large,
      padding: 15,
      marginBottom: 14,
    },
    resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    resultTitle: { color: colors.violet, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
    resultText: { color: colors.muted, fontSize: 10.5, fontFamily: mono, lineHeight: 16 },
    message: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.accentSoft,
      borderRadius: radius.medium,
      padding: 12,
      marginBottom: 14,
    },
    messageError: { backgroundColor: colors.dangerSoft },
    messageText: { flex: 1, color: colors.accent, fontSize: 12, lineHeight: 18 },
    messageTextError: { color: colors.danger },
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      paddingHorizontal: 4,
    },
    noticeText: { flex: 1, color: colors.faint, fontSize: 11, lineHeight: 17 },
  });
