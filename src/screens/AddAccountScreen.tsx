import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import GradientButton from '../components/GradientButton';
import { chipLabel } from '../core/a11y';
import { useTypeScale } from '../hooks/useTypeScale';
import { parseOtpauth } from '../core/otpauth';
import { makeSeed, SEED_BYTES } from '../core/seed';
import { totp } from '../core/totp';
import type { HashAlgorithm } from '../core/hmac';
import { DEFAULT_ISSUER_THEME, issuerTheme, mono, radius, useTheme, type ColorTokens } from '../theme';
import type { Account } from '../storage/storage';

type Props = {
  onSave: (account: Account) => void;
  onCancel: () => void;
  initialInput?: string;
  onScan: () => void;
};

export default function AddAccountScreen({ onSave, onCancel, initialInput = '', onScan }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [alias, setAlias] = useState(() => parseOtpauth(initialInput)?.label ?? '');
  const [input, setInput] = useState(initialInput);
  // SHA-1 es el valor por defecto histórico: los secretos que vienen de otras
  // apps (Google Authenticator, Authy, etc.) casi siempre usan SHA-1.
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>('SHA1');
  const [error, setError] = useState<string | null>(null);
  const { t } = useTypeScale();

  const parsed = useMemo(() => parseOtpauth(input), [input]);

  const secret = parsed?.secret ?? input.trim().replace(/\s/g, '');
  const period = parsed?.period ?? 30;
  const digits = parsed?.digits ?? 6;
  const effectiveAlgorithm = (parsed?.algorithm as HashAlgorithm) || algorithm;
  const brand = useMemo(
    () => issuerTheme(parsed?.issuer, alias, input),
    [parsed?.issuer, alias, input],
  );
  const knownIssuer = brand.id !== DEFAULT_ISSUER_THEME.id;

  const preview = useMemo(() => {
    if (!secret) return null;
    try {
      return totp(secret, Date.now(), period, digits, 0, effectiveAlgorithm).code;
    } catch {
      return null;
    }
  }, [secret, period, digits, effectiveAlgorithm]);

  const generate = () => {
    const seed = makeSeed(Crypto.getRandomBytes(SEED_BYTES[algorithm]), {
      issuer: 'Llave',
      label: alias.trim() || 'cuenta',
      algorithm,
    });
    setInput(seed.uri);
    if (!alias) setAlias('cuenta');
    setError(null);
  };

  const changeInput = (text: string) => {
    setInput(text);
    setError(null);
    const next = parseOtpauth(text);
    if (next && !alias) setAlias(next.label);
  };

  const save = () => {
    if (!alias.trim()) {
      setError('Pon un nombre para reconocer la cuenta.');
      return;
    }
    if (!secret) {
      setError('Pega la clave secreta o una URI otpauth://');
      return;
    }
    if (!['SHA1', 'SHA256', 'SHA512'].includes(effectiveAlgorithm)) {
      setError('Algoritmo no soportado. Usa SHA-1, SHA-256 o SHA-512.');
      return;
    }
    if (!preview) {
      setError('La clave no es válida. Debe estar en Base32 (A-Z, 2-7).');
      return;
    }

    const id = Array.from(Crypto.getRandomBytes(12))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');

    onSave({
      id,
      alias: alias.trim(),
      issuer:
        parsed?.issuer ?? (knownIssuer ? brand.label : undefined),
      secret,
      algorithm: effectiveAlgorithm,
      period,
      digits,
      createdAt: Date.now(),
    });
  };

  return (
    <Background>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Pressable onPress={onCancel} style={styles.back} accessibilityRole="button">
            <View style={styles.backIcon}>
              <Ionicons name="arrow-back" size={18} color={colors.text} />
            </View>
            <Text style={styles.backText}>Volver</Text>
          </Pressable>

          <Text style={styles.title}>Agregar cuenta</Text>
          <Text style={styles.subtitle}>
            Pega la URI del servicio, escribe su clave Base32 o genera una semilla local.
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>NOMBRE</Text>
            <TextInput
              style={styles.input}
              value={alias}
              onChangeText={(text) => {
                setAlias(text);
                setError(null);
              }}
              placeholder="Ej. Banco, Gmail, GitHub"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
            />
            {knownIssuer ? (
              <View style={styles.detectedRow}>
                <View style={[styles.detectedAvatar, { backgroundColor: brand.color }]}>
                  <Ionicons name={brand.icon} size={13} color={colors.onAccent} />
                </View>
                <Text style={styles.detectedText}>
                  Emisor detectado: {brand.label} · color e icono locales
                </Text>
              </View>
            ) : parsed?.issuer ? (
              <Text style={[styles.unknownText, { fontSize: t(11.5), color: colors.hintText }]} maxFontSizeMultiplier={1.3}>
                Emisor del servicio: {parsed.issuer} (sin tema local)
              </Text>
            ) : null}
          </View>

          <View style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardLabel}>SECRETO</Text>
              <View
                style={styles.securePill}
                accessible
                accessibilityRole="text"
                accessibilityLabel="Secreto local"
              >
                <Ionicons name="lock-closed" size={10} color={colors.accent} accessible={false} />
                <Text style={[styles.secureText, { fontSize: t(9.5) }]} maxFontSizeMultiplier={1.3}>local</Text>
              </View>
            </View>

            {!parsed && (
              <>
                <Text style={styles.algorithmLabel}>Algoritmo</Text>
                <View style={styles.algorithmRow}>
                  {(['SHA1', 'SHA256', 'SHA512'] as HashAlgorithm[]).map((item) => {
                    const active = algorithm === item;
                    const label = item.replace('SHA', 'SHA-');
                    return (
                      <Pressable
                        key={item}
                        onPress={() => setAlgorithm(item)}
                        style={[styles.algorithmChip, active && styles.algorithmActive]}
                        accessibilityRole="button"
                        accessibilityLabel={chipLabel('Algoritmo', label)}
                        accessibilityState={{ selected: active }}
                      >
                        <Text
                          style={[styles.algorithmText, active && styles.algorithmTextActive, { fontSize: t(11.5) }]}
                          maxFontSizeMultiplier={1.3}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.fieldHelp, { fontSize: t(10.5), color: colors.hintText }]} maxFontSizeMultiplier={1.3}>
                  SHA-1 es el habitual. Usa SHA-256/512 solo si el servicio lo indica; una URI
                  otpauth:// trae el algoritmo correcto.
                </Text>
              </>
            )}

            <TextInput
              style={[styles.input, styles.secretInput, { fontSize: t(12.5) }]}
              value={input}
              onChangeText={changeInput}
              placeholder="JBSWY3DPEHPK3PXP o otpauth://totp/..."
              placeholderTextColor={colors.faint}
              autoCapitalize={input.trim().toLowerCase().startsWith('otpauth://') ? 'none' : 'characters'}
              autoCorrect={false}
              multiline
              accessibilityLabel="Secreto TOTP o URI otpauth"
              maxFontSizeMultiplier={1.3}
            />

            <Pressable
              onPress={onScan}
              style={styles.scanButton}
              accessibilityRole="button"
              accessibilityLabel="Escanear código QR del servicio"
              hitSlop={6}
            >
              <Ionicons name="scan-outline" size={16} color={colors.accent} accessible={false} />
              <Text style={[styles.generateText, { fontSize: t(13) }]} maxFontSizeMultiplier={1.3}>Escanear QR del servicio</Text>
            </Pressable>

            <Pressable
              onPress={generate}
              style={styles.generateButton}
              accessibilityRole="button"
              accessibilityLabel="Generar semilla local aleatoria"
              hitSlop={6}
            >
              <Ionicons name="sparkles-outline" size={16} color={colors.accent} accessible={false} />
              <Text style={[styles.generateText, { fontSize: t(13) }]} maxFontSizeMultiplier={1.3}>Generar semilla local (CSPRNG)</Text>
            </Pressable>
          </View>

          {preview ? (
            <View style={styles.preview}>
              <View style={styles.previewHeader}>
                <Text style={styles.previewLabel}>VISTA PREVIA</Text>
                <View
                  style={styles.algoPill}
                  accessible
                  accessibilityRole="text"
                  accessibilityLabel={chipLabel('Algoritmo', effectiveAlgorithm)}
                >
                  <Text style={[styles.algoText, { fontSize: t(9), color: colors.onVioletSoft }]} maxFontSizeMultiplier={1.3}>{effectiveAlgorithm}</Text>
                </View>
              </View>
              <Text style={styles.previewCode}>{preview}</Text>
              <Text style={styles.previewHelp}>
                El código real aparecerá en la pantalla principal y cambiará en segundos.
              </Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}

          <GradientButton
            label="Guardar cuenta"
            icon="checkmark"
            onPress={save}
            style={styles.saveButton}
          />

          <View style={styles.notice}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
            <Text style={styles.noticeText}>
              El secreto se guarda cifrado solo en tu dispositivo, sin copia en la nube. Para
              validar contra tu propio servidor, usa Ajustes → Servicio soberano.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Background>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    flex: { flex: 1 },
    container: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 40 },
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
    title: { color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.7, marginTop: 18 },
    subtitle: { color: colors.muted, fontSize: 13.5, lineHeight: 20, marginTop: 6, marginBottom: 22 },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
      padding: 16,
      marginBottom: 14,
    },
    cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardLabel: {
      color: colors.faint,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.6,
      marginBottom: 9,
    },
    securePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: colors.accentSoft,
      marginBottom: 9,
    },
    secureText: { color: colors.accent, fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
    detectedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
    detectedAvatar: {
      width: 26,
      height: 26,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detectedText: { color: colors.muted, fontSize: 11.5, flexShrink: 1 },
    unknownText: { color: colors.hintText, fontSize: 11.5, marginTop: 10 },
    input: {
      backgroundColor: 'rgba(0,0,0,0.20)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.medium,
      paddingHorizontal: 14,
      paddingVertical: 13,
      color: colors.text,
      fontSize: 15,
    },
    secretInput: {
      minHeight: 92,
      textAlignVertical: 'top',
      fontFamily: mono,
      fontSize: 13,
    },
    algorithmLabel: { color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 8 },
    algorithmRow: {
      flexDirection: 'row',
      gap: 6,
      backgroundColor: 'rgba(0,0,0,0.20)',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.medium,
      padding: 4,
    },
    algorithmChip: {
      flex: 1,
      minHeight: 44,
      paddingVertical: 10,
      borderRadius: radius.small,
      alignItems: 'center',
      justifyContent: 'center',
    },
    algorithmActive: { backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent },
    algorithmText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
    algorithmTextActive: { color: colors.accent },
    fieldHelp: { color: colors.hintText, fontSize: 10.5, lineHeight: 15, marginTop: 8, marginBottom: 12 },
    generateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 12,
      alignSelf: 'flex-start',
      paddingVertical: 4,
    },
    generateText: { color: colors.accent, fontSize: 12.5, fontWeight: '700' },
    scanButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 10,
      alignSelf: 'flex-start',
      paddingVertical: 4,
    },
    preview: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: 'rgba(76,141,255,0.30)',
      borderRadius: radius.xl,
      padding: 18,
      alignItems: 'center',
      marginBottom: 14,
    },
    previewHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
    },
    previewLabel: {
      color: colors.accent,
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 1.5,
    },
    previewCode: {
      color: colors.text,
      fontSize: 34,
      fontWeight: '800',
      letterSpacing: 3,
      fontFamily: mono,
      marginTop: 10,
    },
    previewHelp: { color: colors.muted, fontSize: 10.5, marginTop: 6, textAlign: 'center' },
    algoPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(139,124,255,0.16)',
    },
    algoText: { color: colors.onVioletSoft, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginBottom: 12,
      paddingHorizontal: 2,
    },
    error: { flex: 1, color: colors.danger, fontSize: 12.5, lineHeight: 18 },
    saveButton: { marginTop: 4 },
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 22,
      paddingHorizontal: 4,
    },
    noticeText: { flex: 1, color: colors.faint, fontSize: 11, lineHeight: 17 },
  });
