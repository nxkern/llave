/**
 * Capa anti-capturas de Llave.
 *
 * Android: `preventScreenCaptureAsync` aplica FLAG_SECURE (bloquea capturas,
 * grabaciones y la miniatura del app switcher).
 * iOS: la misma llamada bloquea capturas/grabaciones en iOS 13+, y se refuerza
 * con un desenfoque cuando la app deja de estar en primer plano.
 * Web: el navegador no expone esta API; la app sigue funcionando sin protección.
 *
 * La API se inyecta para poder probar la lógica sin cargar módulos nativos.
 */
export type ScreenCaptureApi = {
  preventScreenCaptureAsync: (key?: string) => Promise<void>;
  enableAppSwitcherProtectionAsync?: (blurIntensity?: number) => Promise<void>;
};

export const SCREEN_GUARD_KEY = 'llave-global';

export function screenGuardSupported(platform: string): boolean {
  return platform === 'android' || platform === 'ios';
}

export async function activateScreenGuard(
  platform: string,
  api: ScreenCaptureApi,
): Promise<boolean> {
  if (!screenGuardSupported(platform)) return false;

  try {
    await api.preventScreenCaptureAsync(SCREEN_GUARD_KEY);
  } catch (error) {
    console.error('[Llave] No se pudo bloquear la captura de pantalla:', error);
    return false;
  }

  if (platform === 'ios' && api.enableAppSwitcherProtectionAsync) {
    try {
      await api.enableAppSwitcherProtectionAsync(1);
    } catch (error) {
      // El bloqueo principal ya está activo; el desenfoque es una capa extra.
      console.error('[Llave] No se pudo ocultar la vista previa en iOS:', error);
    }
  }

  return true;
}
