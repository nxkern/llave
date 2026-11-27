import { useMemo, useRef, useState } from 'react';
import { useTypeScale } from '../hooks/useTypeScale';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewInstance, } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import GradientButton from '../components/GradientButton';
import PinPad from '../components/PinPad';
import ProgressOverlay from '../components/ProgressOverlay';
import { verifyPin, type PinRecord } from '../core/auth';
import { createOperationLock } from '../core/operationLock';
import {
  BackupFailure, createBackupAsync, mergeAccounts, readBackupAsync, type BackupService, } from '../core/backup';
import type { Account, ServiceConfig } from '../storage/storage';
import { canWriteBackupFiles, pickBackupText, writeAndShareBackup } from '../storage/backupFile';
import { downloadBackupFromVault, uploadBackupToVault } from '../storage/backupVault';
import { mono, radius, spacing, useTheme, type ColorTokens } from '../theme';

type Props = {
  accounts: Account[];
  serviceConfig: ServiceConfig | null;
  pinRecord: PinRecord;
  onImported: (accounts: Account[], service?: BackupService) => void;
  onBack: () => void;
};

type Mode = 'export' | 'import';

/** Deja que React pinte el overlay antes de arrancar el trabajo pesado. */
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function describeBackupError(error: unknown): string {
  if (error instanceof BackupFailure) {
    const messages: Record<string, string> = {
      invalid_format: 'Ese archivo no es un respaldo de Llave.',
      unsupported_version: 'La versión de ese respaldo no es soportada.',
      invalid_pin: 'El PIN debe tener 6 dígitos.',
      wrong_pin_or_modified: 'PIN incorrecto o archivo modificado.',
      invalid_content: 'El respaldo contiene datos inválidos.',
      too_large: 'El respaldo supera el tamaño máximo permitido.',
    };
    return messages[error.code] ?? 'No se pudo procesar el respaldo.';
  }
  return error instanceof Error ? error.message : 'No se pudo procesar el respaldo.';
}

export default function BackupScreen({
  accounts,
  serviceConfig,
  pinRecord,
  onImported,
  onBack,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [mode, setMode] = useState<Mode>('export');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [exportedText, setExportedText] = useState('');
  const [importText, setImportText] = useState('');
  const { t } = useTypeScale();
  // setBusy no es sincrónico: el cerrojo evita dos exportaciones por doble tap
  // y el ref bloquea los toques antes de que React llegue a renderizar.
  const lock = useMemo(createOperationLock, []);
  const shieldRef = useRef<ViewInstance | null>(null);

  const beginOperation = (label: string): boolean => {
    if (!lock.begin()) return false;
    shieldRef.current?.setNativeProps({ pointerEvents: 'none' });
    setBusy(true);
    setProgress(0);
    setProgressLabel(label);
    setError(null);
    setMessage(null);
    return true;
  };

  const endOperation = () => {
    lock.end();
    shieldRef.current?.setNativeProps({ pointerEvents: 'auto' });
    setBusy(false);
    setProgress(0);
    setProgressLabel('');
  };

  const goBack = () => {
    if (lock.isBusy()) return;
    onBack();
  };

  const switchMode = (next: Mode) => {
    if (lock.isBusy()) return;
    setMode(next);
    setPin('');
    setError(null);
    setMessage(null);
  };

  const backupService = (): BackupService | undefined => {
    if (!serviceConfig?.url) return undefined;
    const result: BackupService = { url: serviceConfig.url, deviceId: serviceConfig.deviceId };
    if (serviceConfig.accountId) result.accountId = serviceConfig.accountId;
    if (serviceConfig.alias) result.alias = serviceConfig.alias;
    return result;
  };

  const handleExport = async () => {
    if (!beginOperation('Generando respaldo cifrado')) return;
    await yieldToUi();
    try {
      if (!verifyPin(pin, pinRecord)) {
        setError('PIN incorrecto. El respaldo se cifraría con un PIN que no puedes recordar.');
        return;
      }
      const random = Crypto.getRandomBytes(28);
      const file = await createBackupAsync(
        { accounts, service: backupService() },
        pin,
        {
          salt: random.subarray(0, 16),
          iv: random.subarray(16, 28),
        },
        Date.now(),
        (done, total) => setProgress(total > 0 ? done / total : 0),
      );
      const text = JSON.stringify(file);
      setExportedText(text);
      setProgress(1);
      setProgressLabel('Guardando respaldo');
      if (await canWriteBackupFiles()) {
        await writeAndShareBackup(text);
        setMessage('Respaldo cifrado creado y compartido. Guárdalo fuera del teléfono.');
      } else {
        setMessage('Respaldo cifrado listo. Cópialo y guárdalo fuera del teléfono.');
      }
      setPin('');
    } catch (caught) {
      setError(describeBackupError(caught));
    } finally {
      endOperation();
    }
  };

  const handlePick = async () => {
    setError(null);
    setMessage(null);
    try {
      const text = await pickBackupText();
      if (text !== null) {
        setImportText(text);
        setMessage('Archivo seleccionado. Introduce el PIN con el que se creó.');
      }
    } catch (caught) {
      setError(describeBackupError(caught));
    }
  };

  const handleImport = async () => {
    if (!beginOperation('Abriendo respaldo cifrado')) return;
    await yieldToUi();
    try {
      const parsed: unknown = JSON.parse(importText.trim());
      const opened = await readBackupAsync(
        parsed,
        pin,
        (done, total) => setProgress(total > 0 ? done / total : 0),
      );
      const merged = mergeAccounts(accounts, opened.accounts);
      onImported(merged.accounts, opened.service);
      setMessage(
        `Importadas ${merged.added} cuentas nuevas; ${merged.skipped} ya existían y se conservaron.`,
      );
      setPin('');
    } catch (caught) {
      setError(
        caught instanceof SyntaxError
          ? 'El texto pegado no es un JSON válido.'
          : describeBackupError(caught),
      );
    } finally {
      endOperation();
    }
  };

  const handleVaultUpload = async () => {
    if (!serviceConfig || !exportedText) return;
    if (!beginOperation('Subiendo a la bóveda soberana')) return;
    await yieldToUi();
    try {
      const stored = await uploadBackupToVault(serviceConfig, exportedText);
      setMessage(
        `Respaldo guardado en la bóveda soberana (${stored.size} bytes). Sigue necesitando tu PIN para abrirlo.`,
      );
    } catch (caught) {
      setError(describeBackupError(caught));
    } finally {
      endOperation();
    }
  };

  const handleVaultDownload = async () => {
    if (!serviceConfig) return;
    if (!beginOperation('Bajando de la bóveda soberana')) return;
    await yieldToUi();
    try {
      const stored = await downloadBackupFromVault(serviceConfig);
      setImportText(stored.backup);
      setMessage('Respaldo bajado de la bóveda. Introduce el PIN con el que se creó.');
    } catch (caught) {
      setError(describeBackupError(caught));
    } finally {
      endOperation();
    }
  };

  const canShare = Platform.OS !== 'web';
  const vaultReady = Boolean(serviceConfig?.url && serviceConfig.accountId);
  const vaultAuthorized = vaultReady && Boolean(serviceConfig?.backupToken);

  return (
    <Background>
      <View ref={shieldRef} style={styles.screen} pointerEvents={busy ? 'none' : 'auto'}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Pressable onPress={goBack} style={styles.back} accessibilityRole="button" disabled={busy}>
          <View style={styles.backIcon}>
            <Ionicons name="arrow-back" size={18} color={colors.text} />
          </View>
          <Text style={styles.backText}>Volver</Text>
        </Pressable>

        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Ionicons name="save-outline" size={24} color={colors.accent} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>Respaldo cifrado</Text>
            <Text style={styles.subtitle}>
              Exporta todas tus cuentas y restáuralas después de reinstalar Llave. Sin tu PIN, el
              archivo es inútil.
            </Text>
          </View>
        </View>

        <View style={styles.modeRow}>
          <Pressable
            onPress={() => switchMode('export')}
            style={[styles.modeChip, mode === 'export' && styles.modeChipActive]}
            accessibilityRole="button"
            accessibilityLabel="Exportar respaldo"
            accessibilityState={{ selected: mode === 'export', disabled: busy }}
            disabled={busy}
          >
            <Ionicons name="download-outline" size={15} color={mode === 'export' ? colors.onAccent : colors.muted} accessible={false} />
            <Text style={[styles.modeText, mode === 'export' && styles.modeTextActive, { fontSize: t(14) }]} maxFontSizeMultiplier={1.3}>Exportar</Text>
          </Pressable>
          <Pressable
            onPress={() => switchMode('import')}
            style={[styles.modeChip, mode === 'import' && styles.modeChipActive]}
            accessibilityRole="button"
            accessibilityLabel="Importar respaldo"
            accessibilityState={{ selected: mode === 'import', disabled: busy }}
            disabled={busy}
          >
            <Ionicons name="cloud-upload-outline" size={15} color={mode === 'import' ? colors.onAccent : colors.muted} accessible={false} />
            <Text style={[styles.modeText, mode === 'import' && styles.modeTextActive, { fontSize: t(14) }]} maxFontSizeMultiplier={1.3}>Importar</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="lock-closed-outline" size={15} color={colors.accent} />
            <Text style={styles.cardTitle}>Cómo protegemos el archivo</Text>
          </View>
          <Text style={styles.cardText}>
            PBKDF2-HMAC-SHA1 con sal aleatoria y 100 000 iteraciones deriva una clave AES-256-GCM.
            El PIN nunca se guarda en el archivo, y el JWT del servicio queda fuera. Si lo subes a
            la bóveda soberana, el servidor guarda ese mismo JSON cifrado sin poder leerlo.
          </Text>
        </View>

        {mode === 'import' ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>ARCHIVO DE RESPALDO</Text>
            {vaultAuthorized ? (
              <GradientButton
                label="Bajar de la bóveda soberana"
                icon="download-outline"
                variant="ghost"
                onPress={() => void handleVaultDownload()}
                disabled={busy}
                style={styles.action}
              />
            ) : null}
            {vaultReady && !vaultAuthorized ? (
              <Text style={styles.hint}>
                Configura el token de bóveda en Servicio soberano para descargar respaldos.
              </Text>
            ) : null}
            {canShare ? (
              <GradientButton
                label="Elegir archivo .json"
                icon="folder-open-outline"
                variant="ghost"
                onPress={() => void handlePick()}
                style={styles.action}
              />
            ) : null}
            <TextInput
              style={[styles.input, styles.jsonInput]}
              value={importText}
              onChangeText={(text) => {
                setImportText(text);
                setError(null);
              }}
              placeholder={canShare ? 'O pega aquí el contenido del respaldo' : 'Pega aquí el contenido del respaldo'}
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
            />
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardLabel}>
            {mode === 'export' ? 'TU PIN ACTUAL' : 'PIN DEL RESPALDO'}
          </Text>
          <Text style={styles.hint}>
            {mode === 'export'
              ? 'Se verifica antes de cifrar para que nunca generes un respaldo que no puedas abrir.'
              : 'Usa el PIN que tenías cuando generaste el archivo, aunque hayas creado otro al reinstalar.'}
          </Text>
          <PinPad
            value={pin}
            onChange={(value) => {
              setPin(value);
              setError(null);
            }}
            onSubmit={() => void (mode === 'export' ? handleExport() : handleImport())}
            busy={busy}
            error={error}
            submitLabel={mode === 'export' ? 'Generar y compartir' : 'Importar cuentas'}
          />
        </View>

        {message ? (
          <View style={styles.messageRow}>
            <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            <Text style={styles.message}>{message}</Text>
          </View>
        ) : null}

        {mode === 'export' && exportedText ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>CONTENIDO CIFRADO</Text>
            <TextInput
              style={[styles.input, styles.jsonInput]}
              value={exportedText}
              editable={false}
              multiline
              autoCapitalize="none"
            />
            <GradientButton
              label="Copiar respaldo"
              icon="copy-outline"
              variant="ghost"
              onPress={() => void Clipboard.setStringAsync(exportedText)}
              style={styles.action}
            />
            {vaultAuthorized ? (
              <GradientButton
                label="Subir a la bóveda soberana"
                icon="cloud-upload-outline"
                variant="ghost"
                onPress={() => void handleVaultUpload()}
                disabled={busy}
                style={styles.action}
              />
            ) : null}
            {vaultReady && !vaultAuthorized ? (
              <Text style={styles.hint}>
                Configura el token de bóveda en Servicio soberano para subir respaldos.
              </Text>
            ) : null}
          </View>
        ) : null}
        </ScrollView>
      </View>

      <ProgressOverlay
        visible={busy}
        progress={progress}
        label={progressLabel || 'Procesando respaldo'}
        detail="No cierres la app ni vuelvas a tocar el botón: el cifrado se está generando."
      />
    </Background>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    screen: { flex: 1 },
    container: { padding: spacing.lg, paddingBottom: 48, gap: 16 },
    back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10 },
    backIcon: {
      width: 34,
      height: 34,
      borderRadius: radius.small,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    backText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
    header: { flexDirection: 'row', gap: 14, alignItems: 'center' },
    headerIcon: {
      width: 50,
      height: 50,
      borderRadius: radius.medium,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerText: { flex: 1, gap: 4 },
    title: { color: colors.text, fontSize: 25, fontWeight: '800' },
    subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
    modeRow: { flexDirection: 'row', gap: 10 },
    modeChip: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 12,
      borderRadius: radius.medium,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    modeChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    modeText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
    modeTextActive: { color: colors.onAccent },
    card: {
      borderRadius: radius.large,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 16,
      gap: 10,
    },
    cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    cardText: { color: colors.muted, fontSize: 12.5, lineHeight: 19 },
    cardLabel: { color: colors.hintText, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
    hint: { color: colors.hintText, fontSize: 12, lineHeight: 18 },
    input: {
      minHeight: 52,
      borderRadius: radius.medium,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: 'rgba(0,0,0,0.25)',
      color: colors.text,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 12,
    },
    jsonInput: { minHeight: 110, fontFamily: mono, lineHeight: 18 },
    action: { alignSelf: 'stretch' },
    messageRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    message: { color: colors.success, fontSize: 13, flexShrink: 1, lineHeight: 19 },
  });
