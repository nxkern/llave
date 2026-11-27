/**
 * Biometría opcional (Face ID / Touch ID / huella). Solo desbloquea la app:
 * nunca guarda el PIN ni reemplaza el hash PBKDF2. El PIN sigue siendo el
 * respaldo y la fuente de verdad para exportar/importar respaldos.
 *
 * La API se inyecta para poder probar la lógica sin cargar módulos nativos.
 */
export type BiometricsApi = {
  hasHardwareAsync: () => Promise<boolean>;
  isEnrolledAsync: () => Promise<boolean>;
  authenticateAsync: (options?: {
    promptMessage?: string;
    cancelLabel?: string;
    disableDeviceFallback?: boolean;
    fallbackLabel?: string;
  }) => Promise<{ success: boolean; error?: string }>;
};

export type BiometricsAvailability = {
  available: boolean;
  reason?: 'unsupported' | 'no_hardware' | 'not_enrolled' | 'error';
};

export function biometricsSupported(platform: string): boolean {
  return platform === 'android' || platform === 'ios';
}

export async function getBiometricsAvailability(
  platform: string,
  api: BiometricsApi,
): Promise<BiometricsAvailability> {
  if (!biometricsSupported(platform)) return { available: false, reason: 'unsupported' };
  try {
    const [hasHardware, enrolled] = await Promise.all([
      api.hasHardwareAsync(),
      api.isEnrolledAsync(),
    ]);
    if (!hasHardware) return { available: false, reason: 'no_hardware' };
    if (!enrolled) return { available: false, reason: 'not_enrolled' };
    return { available: true };
  } catch {
    return { available: false, reason: 'error' };
  }
}

export async function authenticateBiometrics(
  platform: string,
  api: BiometricsApi,
  promptMessage = 'Desbloquear Llave',
): Promise<boolean> {
  if (!biometricsSupported(platform)) return false;
  try {
    const result = await api.authenticateAsync({
      promptMessage,
      cancelLabel: 'Usar PIN',
      disableDeviceFallback: true,
    });
    return result.success === true;
  } catch {
    return false;
  }
}
