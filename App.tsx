import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import * as ScreenCapture from 'expo-screen-capture';
import AddAccountScreen from './src/screens/AddAccountScreen';
import AccountsScreen from './src/screens/AccountsScreen';
import BackupScreen from './src/screens/BackupScreen';
import ServiceScreen from './src/screens/ServiceScreen';
import ScanQrScreen from './src/screens/ScanQrScreen';
import SetupScreen from './src/screens/SetupScreen';
import UnlockScreen from './src/screens/UnlockScreen';
import type { PinRecord } from './src/core/auth';
import { parseOtpauth } from './src/core/otpauth';
import { activateScreenGuard } from './src/core/screenGuard';
import type { BackupService } from './src/core/backup';
import {
    clearAll,
    DEFAULT_SETTINGS,
    loadAccounts,
    loadPin,
    loadServiceConfig,
    loadSettings,
    saveAccounts,
    savePin,
    saveServiceConfig,
    saveSettings,
    type Account,
    type ServiceConfig,
    type Settings,
} from './src/storage/storage';
import { ThemeProvider, useTheme, type ThemeMode } from './src/theme';
import { isAppLockSuspended } from './src/core/appLockGuard';

type Phase = 'loading' | 'setup' | 'unlock' | 'list' | 'add' | 'scan' | 'service' | 'backup';

const BOOT_TIMEOUT_MS = 10000;

function describeError(error: unknown): string {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    return String(error);
}

function AppContent({ onThemeModeChange }: { onThemeModeChange: (mode: ThemeMode) => void }) {
    const { colors, statusStyle } = useTheme();
    const styles = useMemo(() => makeStyles(colors), [colors]);
    const [phase, setPhase] = useState<Phase>('loading');
    const [bootError, setBootError] = useState<string | null>(null);
    const [bootAttempt, setBootAttempt] = useState(0);
    const [setupMode, setSetupMode] = useState<'create' | 'change'>('create');
    const [pinRecord, setPinRecord] = useState<PinRecord | null>(null);
    const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [serviceConfig, setServiceConfig] = useState<ServiceConfig | null>(null);
    const [pendingUri, setPendingUri] = useState('');
    const [screenGuardActive, setScreenGuardActive] = useState(false);

    // Protección anti-capturas durante toda la sesión, incluida la pantalla del PIN.
    useEffect(() => {
        let mounted = true;
        void activateScreenGuard(Platform.OS, ScreenCapture).then((active) => {
            if (mounted) setScreenGuardActive(active);
        });
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () => reject(new Error('El almacenamiento seguro no respondió. Revisa los permisos de la app.')),
                BOOT_TIMEOUT_MS,
            );
        });

        Promise.race([
            Promise.all([loadPin(), loadSettings(), loadAccounts(), loadServiceConfig()]),
            timeout,
        ])
            .then(([pin, savedSettings, savedAccounts, savedService]) => {
                if (!mounted) return;
                setPinRecord(pin);
                setSettings(savedSettings);
                onThemeModeChange(savedSettings.themeMode ?? 'dark');
                setAccounts(savedAccounts);
                setServiceConfig(
                    savedService ?? {
                        url: '',
                        deviceId: Array.from(Crypto.getRandomBytes(16))
                            .map((byte) => byte.toString(16).padStart(2, '0'))
                            .join(''),
                    },
                );
                setBootError(null);
                setPhase(pin ? 'unlock' : 'setup');
            })
            .catch((error: unknown) => {
                console.error('[Llave] Error al iniciar:', error);
                if (!mounted) return;
                setBootError(describeError(error));
            })
            .finally(() => {
                if (timer) clearTimeout(timer);
            });

        return () => {
            mounted = false;
            if (timer) clearTimeout(timer);
        };
    }, [bootAttempt, onThemeModeChange]);

    // Al pasar a segundo plano se pide el PIN otra vez al volver.
    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state !== 'background' && !isAppLockSuspended()) {
                setPhase((current) =>
                    current === 'list' || current === 'add' || current === 'scan' ||
                        current === 'service' || current === 'backup'
                        ? 'unlock'
                        : current,
                );
            }
        });
        return () => subscription.remove();
    }, []);

    const updateSettings = (next: Settings) => {
        setSettings(next);
        void saveSettings(next);
    };

    const updateThemeMode = (mode: ThemeMode) => {
        onThemeModeChange(mode);
        updateSettings({ ...settings, themeMode: mode });
    };

    const finishSetup = (record: PinRecord) => {
        setPinRecord(record);
        void savePin(record);
        setPhase('list');
    };

    const addAccount = (account: Account) => {
        const next = [...accounts, account];
        setAccounts(next);
        void saveAccounts(next);
        setPhase('list');
    };

    const saveEnrolledAccount = (account: Account) => {
        const next = [...accounts, account];
        setAccounts(next);
        void saveAccounts(next);
    };

    const updateService = (next: ServiceConfig) => {
        setServiceConfig(next);
        void saveServiceConfig(next);
    };

    const handleScannedUri = (uri: string) => {
        const parsed = parseOtpauth(uri);
        if ((parsed?.serverUrl || parsed?.accountId) && serviceConfig) {
            updateService({
                ...serviceConfig,
                url: parsed.serverUrl ?? serviceConfig.url,
                accountId: parsed.accountId ?? serviceConfig.accountId,
                token: undefined,
                tokenExpiresAt: undefined,
            });
        }
        setPendingUri(uri);
        setPhase('add');
    };

    const startScan = () => {
        setPendingUri('');
        setPhase('scan');
    };

    const startBackup = () => setPhase('backup');

    const importBackup = (nextAccounts: Account[], service?: BackupService) => {
        setAccounts(nextAccounts);
        void saveAccounts(nextAccounts);
        if (service) {
            updateService({
                ...service,
                backupToken: serviceConfig?.backupToken,
                token: undefined,
                tokenExpiresAt: undefined,
            });
        }
    };

    const finishScan = (account: Account) => {
        setPendingUri('');
        addAccount(account);
    };

    const deleteAccount = (id: string) => {
        const next = accounts.filter((account) => account.id !== id);
        setAccounts(next);
        void saveAccounts(next);
    };

    const resetEverything = async () => {
        await clearAll();
        setPinRecord(null);
        // El tema es una preferencia visual, no un secreto: se conserva tras el borrado.
        const resetSettings: Settings = { ...DEFAULT_SETTINGS, themeMode: settings.themeMode };
        setSettings(resetSettings);
        void saveSettings(resetSettings);
        setAccounts([]);
        setServiceConfig(null);
        setSetupMode('create');
        setPhase('setup');
    };

    if (bootError) {
        return (
            <SafeAreaView style={styles.loading}>
                <StatusBar style={statusStyle} />
                <Text style={styles.errorTitle}>No se pudo abrir Llave</Text>
                <Text style={styles.errorMessage}>{bootError}</Text>
                <Pressable
                    style={styles.retryButton}
                    onPress={() => {
                        setBootError(null);
                        setPhase('loading');
                        setBootAttempt((value) => value + 1);
                    }}
                    accessibilityRole="button"
                >
                    <Text style={styles.retryText}>Reintentar</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    if (phase === 'loading') {
        return (
            <SafeAreaView style={styles.loading}>
                <StatusBar style={statusStyle} />
                <ActivityIndicator color={colors.accent} size="large" />
            </SafeAreaView>
        );
    }

    if (phase === 'setup') {
        return (
            <>
                <StatusBar style={statusStyle} />
                <SetupScreen
                    pinRecord={setupMode === 'change' ? pinRecord : null}
                    onDone={finishSetup}
                    onCancel={pinRecord ? () => setPhase('list') : undefined}
                />
            </>
        );
    }

    if (phase === 'unlock' && pinRecord) {
        return (
            <>
                <StatusBar style={statusStyle} />
                <UnlockScreen
                    pinRecord={pinRecord}
                    settings={settings}
                    onSettingsChange={updateSettings}
                    onSuccess={() => setPhase('list')}
                    onReset={resetEverything}
                />
            </>
        );
    }

    if (phase === 'scan') {
        return (
            <>
                <StatusBar style={statusStyle} />
                <ScanQrScreen onScanned={handleScannedUri} onCancel={() => setPhase('list')} />
            </>
        );
    }

    if (phase === 'add') {
        return (
            <>
                <StatusBar style={statusStyle} />
                <AddAccountScreen
                    initialInput={pendingUri}
                    onSave={finishScan}
                    onScan={startScan}
                    onCancel={() => {
                        setPendingUri('');
                        setPhase('list');
                    }}
                />
            </>
        );
    }

    if (phase === 'backup' && pinRecord) {
        return (
            <>
                <StatusBar style={statusStyle} />
                <BackupScreen
                    accounts={accounts}
                    serviceConfig={serviceConfig}
                    pinRecord={pinRecord}
                    onImported={importBackup}
                    onBack={() => setPhase('list')}
                />
            </>
        );
    }

    if (phase === 'service' && serviceConfig) {
        return (
            <>
                <StatusBar style={statusStyle} />
                <ServiceScreen
                    config={serviceConfig}
                    accounts={accounts}
                    onConfigChange={updateService}
                    onEnrolled={saveEnrolledAccount}
                    onDrift={(seconds) => updateSettings({ ...settings, offsetSec: seconds })}
                    onBack={() => setPhase('list')}
                />
            </>
        );
    }

    return (
        <>
            <StatusBar style={statusStyle} />
            <AccountsScreen
                accounts={accounts}
                settings={settings}
                screenGuardActive={screenGuardActive}
                onSettingsChange={updateSettings}
                onThemeModeChange={updateThemeMode}
                onAdd={startScan}
                onBackup={startBackup}
                onDelete={deleteAccount}
                onLock={() => setPhase('unlock')}
                onService={() => setPhase('service')}
                onChangePin={() => {
                    setSetupMode('change');
                    setPhase('setup');
                }}
                onReset={resetEverything}
            />
        </>
    );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
    StyleSheet.create({
        loading: {
            flex: 1,
            backgroundColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
        },
        errorTitle: { color: colors.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
        errorMessage: {
            color: colors.muted,
            fontSize: 13,
            textAlign: 'center',
            lineHeight: 19,
            marginTop: 12,
        },
        retryButton: {
            marginTop: 24,
            backgroundColor: colors.accent,
            borderRadius: 12,
            paddingHorizontal: 24,
            paddingVertical: 12,
        },
        retryText: { color: colors.onAccent, fontWeight: '700' },
    });

/** Provider global: tema reactivo + insets compartidos. */
export default function App() {
    return (
        <SafeAreaProvider>
            <ThemeHost />
        </SafeAreaProvider>
    );
}

/** El modo se guarda en Settings; aquí se conecta con el provider. */
function ThemeHost() {
    const [mode, setMode] = useState<NonNullable<Settings['themeMode']>>('dark');
    return (
        <ThemeProvider mode={mode} onModeChange={setMode}>
            <AppContent onThemeModeChange={setMode} />
        </ThemeProvider>
    );
}
