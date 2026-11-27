import { useState, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import Background from '../components/Background';
import GradientButton from '../components/GradientButton';
import { parseOtpauth } from '../core/otpauth';
import { radius, useTheme, type ColorTokens } from '../theme';

type Props = {
  onScanned: (uri: string) => void;
  onCancel: () => void;
};

export default function ScanQrScreen({ onScanned, onCancel }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  const accept = (value: string) => {
    if (locked) return;
    const uri = value.trim();
    if (!parseOtpauth(uri)) {
      setError('Ese código no es una URI otpauth:// válida.');
      return;
    }
    setLocked(true);
    setError(null);
    onScanned(uri);
  };

  const handleBarcode = (result: BarcodeScanningResult) => accept(result.data);

  return (
    <Background>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Pressable onPress={onCancel} style={styles.back} accessibilityRole="button">
          <View style={styles.backIcon}>
            <Ionicons name="arrow-back" size={18} color={colors.text} />
          </View>
          <Text style={styles.backText}>Volver</Text>
        </Pressable>

        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Ionicons name="scan-outline" size={24} color={colors.accent} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>Escanear QR</Text>
            <Text style={styles.subtitle}>
              Apunta al código que te entrega la plataforma. La semilla y la URL del servicio se
              leen automáticamente.
            </Text>
          </View>
        </View>

        {!permission ? (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>Preparando la cámara…</Text>
          </View>
        ) : !permission.granted ? (
          <View style={styles.placeholder}>
            <Ionicons name="camera-outline" size={34} color={colors.muted} />
            <Text style={styles.placeholderText}>
              Llave necesita acceso a la cámara para leer el QR.
            </Text>
            <GradientButton
              label="Permitir cámara"
              icon="camera-outline"
              onPress={() => void requestPermission()}
              style={styles.action}
            />
          </View>
        ) : (
          <View style={styles.cameraCard}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcode}
            />
            <View pointerEvents="none" style={styles.frame} />
            <Text style={styles.cameraHint}>Centra el código dentro del recuadro</Text>
          </View>
        )}

        {error ? (
          <View style={styles.errorRow}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardLabel}>¿SIN CÁMARA?</Text>
          <TextInput
            style={styles.input}
            value={manual}
            onChangeText={(text) => {
              setManual(text);
              setError(null);
            }}
            placeholder="Pega aquí la URI otpauth://"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <GradientButton
            label="Usar código pegado"
            icon="clipboard-outline"
            variant="ghost"
            onPress={() => accept(manual)}
            style={styles.action}
          />
        </View>
      </ScrollView>
    </Background>
  );
}

const makeStyles = (colors: ColorTokens) =>
  StyleSheet.create({
    container: { padding: 22, paddingTop: 18, paddingBottom: 40, gap: 18 },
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
    cameraCard: {
      borderRadius: radius.large,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceSolid,
    },
    camera: { width: '100%', aspectRatio: 1 },
    frame: {
      position: 'absolute',
      top: '18%',
      left: '18%',
      width: '64%',
      height: '64%',
      borderRadius: radius.medium,
      borderWidth: 2,
      borderColor: colors.accent,
      opacity: 0.8,
    },
    cameraHint: {
      position: 'absolute',
      bottom: 12,
      alignSelf: 'center',
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
      backgroundColor: 'rgba(0,0,0,0.45)',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
    },
    placeholder: {
      minHeight: 260,
      borderRadius: radius.large,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      padding: 22,
    },
    placeholderText: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
    card: {
      borderRadius: radius.large,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 16,
      gap: 12,
    },
    cardLabel: { color: colors.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
    input: {
      minHeight: 52,
      borderRadius: radius.medium,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: 'rgba(0,0,0,0.25)',
      color: colors.text,
      paddingHorizontal: 14,
      fontSize: 14,
    },
    action: { alignSelf: 'stretch' },
    errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    error: { color: colors.danger, fontSize: 13, flexShrink: 1 },
  });
