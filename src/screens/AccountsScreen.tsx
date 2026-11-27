import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as LocalAuthentication from 'expo-local-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import ConfirmDialog from '../components/ConfirmDialog';
import GradientButton from '../components/GradientButton';
import { getBiometricsAvailability } from '../core/biometrics';
import { chipLabel, offsetButtonLabel } from '../core/a11y';
import { useTypeScale } from '../hooks/useTypeScale';
import { useEnterAnimation } from '../hooks/useEnterAnimation';
import { totp } from '../core/totp';
import { issuerTheme, mono, radius, shadow, useTheme, type ColorTokens, type ThemeMode } from '../theme';
import type { Account, Settings } from '../storage/storage';

type Props = {
  accounts: Account[];
  settings: Settings;
  screenGuardActive: boolean;
  onSettingsChange: (settings: Settings) => void;
  onThemeModeChange: (mode: ThemeMode) => void;
  onAdd: () => void;
  onBackup: () => void;
  onDelete: (id: string) => void;
  onLock: () => void;
  onService: () => void;
  onChangePin: () => void;
  onReset: () => void;
};

function formatCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

export default function AccountsScreen({
  accounts,
  settings,
  screenGuardActive,
  onSettingsChange,
  onThemeModeChange,
  onAdd,
  onBackup,
  onDelete,
  onLock,
  onService,
  onChangePin,
  onReset,
}: Props) {
  const { colors, gradients } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [now, setNow] = useState(Date.now());
  const [showSettings, setShowSettings] = useState(false);
  const sheetEnter = useEnterAnimation(showSettings);
  const headerEnter = useEnterAnimation(true);
  const [pendingDelete, setPendingDelete] = useState<Account | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const { t, isLarge } = useTypeScale();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    void getBiometricsAvailability(Platform.OS, LocalAuthentication).then((result) => {
      if (mounted) setBiometricsAvailable(result.available);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(null), 1600);
    return () => clearTimeout(timer);
  }, [copiedId]);

  const codes = useMemo(
    () =>
      accounts.map((account) => {
        try {
          return totp(
            account.secret,
            now,
            account.period,
            account.digits,
            settings.offsetSec,
            account.algorithm,
          );
        } catch {
          return null;
        }
      }),
    [accounts, now, settings.offsetSec],
  );

  const remove = (account: Account) => {
    setPendingDelete(account);
  };

  const copy = async (account: Account, code: string) => {
    await Clipboard.setStringAsync(code);
    setCopiedId(account.id);
  };

  const changeOffset = (delta: number) => {
    const next = Math.max(-300, Math.min(300, settings.offsetSec + delta));
    onSettingsChange({ ...settings, offsetSec: next });
  };

  const reset = () => {
    setShowSettings(false);
    setConfirmReset(true);
  };

  const header = (
    <Animated.View style={[styles.header, headerEnter]}>
      <View style={styles.headerTop}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>LLAVE · TOTP</Text>
          <Text style={styles.title}>Mis códigos</Text>
          <Text style={styles.subtitle}>Se generan en tu dispositivo, sin internet.</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => onSettingsChange({ ...settings, hideCodes: !settings.hideCodes })}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={settings.hideCodes ? 'Mostrar códigos' : 'Ocultar códigos'}
          >
            <Ionicons
              name={settings.hideCodes ? 'eye-off-outline' : 'eye-outline'}
              size={21}
              color={settings.hideCodes ? colors.accent : colors.text}
            />
          </Pressable>
          <Pressable
            onPress={() => setShowSettings(true)}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Ajustes"
          >
            <Ionicons name="settings-outline" size={21} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <View
        style={styles.securityPill}
        accessible
        accessibilityRole="text"
        accessibilityLabel="Cifrado local con AES-256"
      >
        <Ionicons name="shield-checkmark" size={13} color={colors.accent} accessible={false} />
        <Text style={[styles.securityText, { fontSize: t(11) }]} maxFontSizeMultiplier={1.3}>
          Cifrado local · AES-256
        </Text>
      </View>

      <View
        style={[styles.securityPill, styles.guardPill]}
        accessible
        accessibilityRole="text"
        accessibilityLabel={screenGuardActive ? 'Protección anticapturas activa' : 'Protección anticapturas inactiva'}
      >
        <Ionicons
          name={screenGuardActive ? 'eye-off-outline' : 'information-circle-outline'}
          size={13}
          color={screenGuardActive ? colors.accent : colors.hintText}
          accessible={false}
        />
        <Text
          style={[styles.securityText, !screenGuardActive && styles.guardInactive, { fontSize: t(11) }]}
          maxFontSizeMultiplier={1.3}
        >
          {screenGuardActive ? 'Capturas bloqueadas' : 'Anti-capturas: solo en móvil'}
        </Text>
      </View>

      {settings.offsetSec !== 0 && (
        <View
          style={styles.offsetBadge}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Desfase de reloj: ${settings.offsetSec} segundos`}
        >
          <Ionicons name="time-outline" size={12} color={colors.onWarningSoft} accessible={false} />
          <Text style={[styles.offsetText, { fontSize: t(11.5) }]} maxFontSizeMultiplier={1.3}>
            Reloj ajustado {settings.offsetSec > 0 ? '+' : ''}
            {settings.offsetSec} s
          </Text>
        </View>
      )}

      {accounts.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="key-outline" size={28} color={colors.accent} />
          </View>
          <Text style={styles.emptyTitle}>Tu primera llave</Text>
          <Text style={styles.emptyText}>
            Agrega un secreto TOTP o pega la URI otpauth:// que te dio tu servicio.
          </Text>
        </View>
      ) : (
        <View style={styles.sectionRow}>
          <Text style={styles.sectionLabel}>
            {accounts.length} {accounts.length === 1 ? 'cuenta' : 'cuentas'}
          </Text>
          <Text style={[styles.sectionHint, { fontSize: t(10.5), color: colors.hintText }]} maxFontSizeMultiplier={1.3}>
            Toca un código para copiarlo
          </Text>
        </View>
      )}
    </Animated.View>
  );

  return (
    <Background>
      <View style={styles.safe}>
        <FlatList
          data={accounts}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => {
            const result = codes[index];
            const progress = result ? result.remainingMs / (item.period * 1000) : 0;
            const copied = copiedId === item.id;
            const brand = issuerTheme(item.issuer, item.alias);

            return (
              <View style={[styles.card, shadow.card, { borderLeftColor: brand.color }]}>
                <View style={styles.cardTop}>
                  <View style={styles.accountRow}>
                    <View
                      style={[styles.avatar, { backgroundColor: brand.color }]}
                      accessibilityLabel={`Emisor ${brand.label}`}
                    >
                      <Ionicons name={brand.icon} size={18} color={colors.onAccent} />
                    </View>
                    <View style={styles.cardInfo}>
                      <Text style={[styles.alias, { fontSize: t(16) }]} numberOfLines={isLarge ? 2 : 1} maxFontSizeMultiplier={1.3}>
                        {item.alias}
                      </Text>
                      <Text style={[styles.issuer, { fontSize: t(11.5) }]} numberOfLines={isLarge ? 2 : 1} maxFontSizeMultiplier={1.3}>
                        {item.issuer || brand.label}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => remove(item)}
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Eliminar ${item.alias}`}
                  >
                    <Ionicons name="trash-outline" size={17} color={colors.faint} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => result && copy(item, result.code)}
                  style={({ pressed }) => [styles.codeButton, pressed && styles.codePressed]}
                  accessibilityRole="button"
                  accessibilityLabel={settings.hideCodes ? 'Código oculto, tocar para copiar' : 'Copiar código'}
                >
                  <Text style={[styles.code, { fontSize: t(40, 1.2) }]} maxFontSizeMultiplier={1.2}>
                    {result
                      ? settings.hideCodes
                        ? '•'.repeat(item.digits)
                        : formatCode(result.code)
                      : '------'}
                  </Text>
                  <View style={styles.copyRow} accessible={false}>
                    <Ionicons
                      name={copied ? 'checkmark-circle' : 'copy-outline'}
                      size={13}
                      color={copied ? colors.accent : colors.hintText}
                      accessible={false}
                    />
                    <Text
                      style={[styles.copyHint, copied && styles.copyHintDone, { fontSize: t(10.5), color: copied ? colors.accent : colors.hintText }]}
                      maxFontSizeMultiplier={1.3}
                    >
                      {copied ? 'Copiado' : 'Copiar código'}
                    </Text>
                  </View>
                </Pressable>

                <View style={styles.track}>
                  <LinearGradient
                    colors={gradients.brand}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[
                      styles.fill,
                      { width: `${Math.max(0, progress) * 100}%` as `${number}%` },
                    ]}
                  />
                </View>

                <View style={styles.metaRow}>
                  <View
                    style={styles.metaItem}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={result ? `${Math.ceil(result.remainingMs / 1000)} segundos restantes` : 'Código inválido'}
                  >
                    <Ionicons name="time-outline" size={12} color={colors.muted} accessible={false} />
                    <Text style={[styles.metaText, { fontSize: t(10.5) }]} maxFontSizeMultiplier={1.3}>
                      {result ? `${Math.ceil(result.remainingMs / 1000)} s` : 'inválida'}
                    </Text>
                  </View>
                  <View style={styles.dotSep} accessible={false} />
                  <Text
                    style={[styles.metaText, { fontSize: t(10.5) }]}
                    maxFontSizeMultiplier={1.3}
                    accessibilityRole="text"
                    accessibilityLabel={`${item.period} segundos, ${item.digits} dígitos`}
                  >
                    {item.period} s · {item.digits} dígitos
                  </Text>
                  <View
                    style={styles.algoPill}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={chipLabel('Algoritmo', item.algorithm)}
                  >
                    <Text style={[styles.algoText, { fontSize: t(9), color: colors.onVioletSoft }]} maxFontSizeMultiplier={1.3}>
                      {item.algorithm}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />

        {!showSettings && pendingDelete === null && !confirmReset && (
          <GradientButton
            label="Agregar cuenta"
            icon="add"
            onPress={onAdd}
            style={styles.addButton}
          />
        )}

        <Modal
          visible={showSettings}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSettings(false)}
        >
          <View style={styles.backdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setShowSettings(false)}
              accessibilityLabel="Cerrar ajustes"
            />
            <Animated.ScrollView
              style={[styles.sheet, sheetEnter]}
              contentContainerStyle={styles.sheetContent}
              showsVerticalScrollIndicator={false}
              accessibilityLabel="Ajustes"
            >
              <View style={styles.handle} />
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Ajustes</Text>
                <Pressable
                  onPress={() => setShowSettings(false)}
                  style={styles.sheetClose}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar ajustes"
                >
                  <Ionicons name="close" size={19} color={colors.muted} />
                </Pressable>
              </View>

              <View style={styles.settingCard}>
                <View style={styles.settingTitleRow}>
                  <Ionicons name="time-outline" size={15} color={colors.accent} />
                  <Text style={styles.settingLabel}>Reloj del dispositivo</Text>
                </View>
                <Text style={styles.settingHelp}>
                  Si los códigos no coinciden con los del servicio, corrige aquí la diferencia.
                </Text>
                <View style={styles.offsetRow}>
                  <Pressable
                    onPress={() => changeOffset(-5)}
                    style={styles.offsetButton}
                    accessibilityRole="button"
                    accessibilityLabel={offsetButtonLabel(-5)}
                    hitSlop={8}
                  >
                    <Ionicons name="remove" size={Math.round(t(18))} color={colors.text} accessible={false} />
                  </Pressable>
                  <View
                    style={styles.offsetValueWrap}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={`Desfase ${settings.offsetSec > 0 ? 'más' : settings.offsetSec < 0 ? 'menos' : ''} ${Math.abs(settings.offsetSec)} segundos`.replace(/\s+/g, ' ').trim()}
                  >
                    <Text style={[styles.offsetValue, { fontSize: t(20) }]} maxFontSizeMultiplier={1.3}>
                      {settings.offsetSec > 0 ? '+' : ''}
                      {settings.offsetSec} s
                    </Text>
                    <Text style={[styles.offsetUnit, { fontSize: t(9.5), color: colors.hintText }]} maxFontSizeMultiplier={1.3}>desfase</Text>
                  </View>
                  <Pressable
                    onPress={() => changeOffset(5)}
                    style={styles.offsetButton}
                    accessibilityRole="button"
                    accessibilityLabel={offsetButtonLabel(5)}
                    hitSlop={8}
                  >
                    <Ionicons name="add" size={Math.round(t(18))} color={colors.text} accessible={false} />
                  </Pressable>
                </View>
              </View>

              <View style={[styles.settingCard, styles.settingCardGap]}>
                <View style={styles.settingTitleRow}>
                  <Ionicons name="contrast-outline" size={15} color={colors.accent} />
                  <Text style={styles.settingLabel}>Apariencia</Text>
                </View>
                <Text style={styles.settingHelp}>
                  Elige el tema. “Sistema” sigue la preferencia de tu dispositivo; tu elección se guarda
                  en este teléfono y no afecta a los códigos ni al respaldo.
                </Text>
                <View style={styles.themeRow}>
                  {(['dark', 'light', 'system'] as const).map((mode) => {
                    const active = (settings.themeMode ?? 'dark') === mode;
                    const label = mode === 'dark' ? 'Oscuro' : mode === 'light' ? 'Claro' : 'Sistema';
                    const icon = mode === 'dark' ? 'moon' : mode === 'light' ? 'sunny' : 'phone-portrait-outline';
                    return (
                      <Pressable
                        key={mode}
                        onPress={() => onThemeModeChange(mode)}
                        style={[styles.themeOption, active && styles.themeOptionActive]}
                        accessibilityRole="button"
                        accessibilityLabel={`Tema ${label}`}
                        accessibilityState={{ selected: active }}
                      >
                        <Ionicons
                          name={icon}
                          size={17}
                          color={active ? colors.onAccent : colors.muted}
                          accessible={false}
                        />
                        <Text style={[styles.themeOptionText, active && styles.themeOptionTextActive]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.settingCard, styles.settingCardGap]}>
                <View style={styles.bioRow}>
                  <View style={styles.bioInfo}>
                    <View style={styles.settingTitleRow}>
                      <Ionicons name="eye-off-outline" size={15} color={colors.accent} />
                      <Text style={styles.settingLabel}>Ocultar códigos</Text>
                    </View>
                    <Text style={styles.settingHelp}>
                      Oculta visualmente los códigos para evitar miradas laterales. Siguen generándose
                      y puedes copiarlos aunque no se vean.
                    </Text>
                  </View>
                  <Switch
                    value={settings.hideCodes}
                    onValueChange={(value) => onSettingsChange({ ...settings, hideCodes: value })}
                    trackColor={{ false: colors.surfaceLight, true: 'rgba(76,141,255,0.45)' }}
                    thumbColor={settings.hideCodes ? colors.accent : colors.faint}
                    ios_backgroundColor={colors.surfaceLight}
                    accessibilityLabel="Ocultar códigos en pantalla"
                  />
                </View>
              </View>

              <View style={[styles.settingCard, styles.settingCardGap]}>
                <View style={styles.bioRow}>
                  <View style={styles.bioInfo}>
                    <View style={styles.settingTitleRow}>
                      <Ionicons name="finger-print-outline" size={15} color={colors.accent} />
                      <Text style={styles.settingLabel}>Desbloqueo biométrico</Text>
                    </View>
                    <Text style={styles.settingHelp}>
                      Usa Face ID, Touch ID o huella para entrar más rápido. El PIN de 6 dígitos sigue
                      siendo el respaldo y se pedirá si la biometría falla o no está disponible. Llave
                      no guarda tu PIN en el llavero.
                    </Text>
                    {!biometricsAvailable ? (
                      <Text style={styles.bioUnavailable}>
                        No disponible en este dispositivo o navegador.
                      </Text>
                    ) : null}
                  </View>
                  <Switch
                    value={settings.biometricsEnabled}
                    disabled={!biometricsAvailable && !settings.biometricsEnabled}
                    onValueChange={(value) => onSettingsChange({ ...settings, biometricsEnabled: value })}
                    trackColor={{ false: colors.surfaceLight, true: 'rgba(76,141,255,0.45)' }}
                    thumbColor={settings.biometricsEnabled ? colors.accent : colors.faint}
                    ios_backgroundColor={colors.surfaceLight}
                    accessibilityLabel="Activar desbloqueo biométrico"
                  />
                </View>
              </View>

              <View style={styles.sheetList}>
                <Pressable
                  style={styles.sheetItem}
                  onPress={() => {
                    setShowSettings(false);
                    onService();
                  }}
                >
                  <View style={styles.sheetItemIcon}>
                    <Ionicons name="server-outline" size={17} color={colors.accent} />
                  </View>
                  <Text style={styles.sheetItemText}>Servicio soberano</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                </Pressable>

                <Pressable
                  style={styles.sheetItem}
                  onPress={() => {
                    setShowSettings(false);
                    onBackup();
                  }}
                >
                  <View style={styles.sheetItemIcon}>
                    <Ionicons name="archive-outline" size={17} color={colors.violet} />
                  </View>
                  <Text style={styles.sheetItemText}>Respaldo cifrado</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                </Pressable>

                <Pressable
                  style={styles.sheetItem}
                  onPress={() => {
                    setShowSettings(false);
                    onChangePin();
                  }}
                >
                  <View style={styles.sheetItemIcon}>
                    <Ionicons name="key-outline" size={17} color={colors.violet} />
                  </View>
                  <Text style={styles.sheetItemText}>Cambiar PIN</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                </Pressable>

                <Pressable
                  style={styles.sheetItem}
                  onPress={() => {
                    setShowSettings(false);
                    onLock();
                  }}
                >
                  <View style={styles.sheetItemIcon}>
                    <Ionicons name="lock-closed-outline" size={17} color={colors.text} />
                  </View>
                  <Text style={styles.sheetItemText}>Bloquear ahora</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                </Pressable>

                <Pressable style={[styles.sheetItem, styles.sheetItemLast]} onPress={reset}>
                  <View style={[styles.sheetItemIcon, styles.sheetItemIconDanger]}>
                    <Ionicons name="trash-outline" size={17} color={colors.danger} />
                  </View>
                  <Text style={[styles.sheetItemText, styles.dangerText]}>
                    Borrar todos los datos
                  </Text>
                </Pressable>
              </View>
            </Animated.ScrollView>
          </View>
        </Modal>

        <ConfirmDialog
          visible={pendingDelete !== null}
          title="Eliminar cuenta"
          message={pendingDelete ? `¿Quitar "${pendingDelete.alias}" de este dispositivo?` : ''}
          confirmLabel="Eliminar"
          destructive
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            if (pendingDelete) onDelete(pendingDelete.id);
            setPendingDelete(null);
          }}
        />

        <ConfirmDialog
          visible={confirmReset}
          title="Borrar todos los datos"
          message="Se eliminarán el PIN, las cuentas y la configuración del servidor. No se puede deshacer."
          confirmLabel="Borrar todo"
          destructive
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            setConfirmReset(false);
            onReset();
          }}
        />
      </View>
    </Background>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    safe: { flex: 1 },
    listContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 110, flexGrow: 1 },
    header: { marginBottom: 16 },
    headerTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    headerText: { flex: 1, paddingRight: 12 },
    headerActions: { flexDirection: 'row', gap: 8 },
    eyebrow: {
      color: colors.accent,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.8,
      marginBottom: 6,
    },
    title: { color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
    subtitle: { color: colors.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: 15,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    securityPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      marginTop: 16,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.accentSoft,
    },
    securityText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
    guardPill: { marginTop: 8, backgroundColor: colors.surfaceLight },
    guardInactive: { color: colors.hintText },
    offsetBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(251,191,36,0.10)',
    },
    offsetText: { color: colors.onWarningSoft, fontSize: 11.5 },
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 24,
      marginBottom: 10,
    },
    sectionLabel: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    sectionHint: { color: colors.hintText, fontSize: 10.5 },
    empty: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
      padding: 28,
      alignItems: 'center',
      marginTop: 24,
    },
    emptyIcon: {
      width: 62,
      height: 62,
      borderRadius: 22,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    emptyText: {
      color: colors.muted,
      fontSize: 13,
      textAlign: 'center',
      lineHeight: 20,
      marginTop: 8,
      maxWidth: 280,
    },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderLeftWidth: 3,
      borderColor: colors.border,
      borderRadius: radius.xl,
      padding: 18,
      marginBottom: 14,
    },
    cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    accountRow: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 11 },
    avatar: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    cardInfo: { flex: 1 },
    alias: { color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
    issuer: { color: colors.muted, fontSize: 11.5, marginTop: 2 },
    deleteButton: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    codeButton: { alignItems: 'center', paddingTop: 16, paddingBottom: 14 },
    codePressed: { opacity: 0.7 },
    code: {
      color: colors.text,
      fontSize: 40,
      fontWeight: '800',
      letterSpacing: 3,
      fontFamily: mono,
    },
    copyRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
    copyHint: { color: colors.hintText, fontSize: 10.5 },
    copyHintDone: { color: colors.accent, fontWeight: '700' },
    track: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.surfaceLight,
      overflow: 'hidden',
    },
    fill: { height: '100%', borderRadius: 2 },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 11, gap: 7 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    metaText: { color: colors.muted, fontSize: 10.5 },
    dotSep: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.faint },
    algoPill: {
      marginLeft: 'auto',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: colors.violetSoft,
    },
    algoText: { color: colors.onVioletSoft, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
    addButton: { position: 'absolute', left: 20, right: 20, bottom: 22 },
    pressed: { opacity: 0.6 },
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,12,0.72)', justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: colors.surfaceElevated,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      // flexGrow: 0 evita que ocupe toda la pantalla; el tope lo hace escrollable.
      flexGrow: 0,
      maxHeight: '92%',
    },
    sheetContent: { paddingHorizontal: 20, paddingBottom: 30 },
    handle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderStrong,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 14,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    sheetTitle: { color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
    sheetClose: {
      width: 32,
      height: 32,
      borderRadius: 11,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.large,
      padding: 15,
    },
    settingCardGap: { marginTop: 12 },
    settingTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    settingLabel: { color: colors.text, fontSize: 14, fontWeight: '700' },
    settingHelp: { color: colors.muted, fontSize: 11.5, lineHeight: 17, marginTop: 6 },
    bioRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    bioInfo: { flex: 1 },
    bioUnavailable: { color: colors.faint, fontSize: 11, marginTop: 8, lineHeight: 16 },
    themeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
    themeOption: {
      flex: 1,
      minHeight: 48,
      borderRadius: radius.medium,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.chipIdle,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    themeOptionActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    themeOptionText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    themeOptionTextActive: { color: colors.onAccent },
    offsetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
    },
    offsetButton: {
      minWidth: 44,
      minHeight: 44,
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: colors.surfaceLight,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    offsetValueWrap: { alignItems: 'center' },
    offsetValue: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
    offsetUnit: { color: colors.hintText, fontSize: 9.5, letterSpacing: 0.8, textTransform: 'uppercase' },
    sheetList: { marginTop: 14 },
    sheetItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    sheetItemLast: { borderBottomWidth: 0 },
    sheetItemIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetItemIconDanger: { backgroundColor: colors.dangerSoft },
    sheetItemText: { flex: 1, color: colors.text, fontSize: 14.5, fontWeight: '600' },
    dangerText: { color: colors.danger },
  });
