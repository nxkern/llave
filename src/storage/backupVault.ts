import type { ServiceConfig } from './storage';

/**
 * Cliente de la bóveda soberana opcional. El servidor recibe exactamente el mismo
 * JSON cifrado que se exporta a archivo: nunca ve el PIN ni las semillas.
 */

type VaultResponse = Record<string, unknown>;

export type VaultUploadResult = { stored: boolean; createdAt: number; size: number };
export type VaultDownloadResult = { backup: string; createdAt: number };

function vaultBase(config: ServiceConfig, needsDevice: boolean): string {
  const base = config.url?.trim().replace(/\/$/, '') ?? '';
  if (!/^https?:\/\/[^\s/]+/i.test(base)) {
    throw new Error('Configura la URL del servidor soberano antes de usar la bóveda.');
  }
  if (!config.accountId || (needsDevice && !config.deviceId)) {
    throw new Error('Inscribe una cuenta en el servidor para habilitar la bóveda.');
  }
  return base;
}

async function request(
  config: ServiceConfig,
  path: string,
  method: 'GET' | 'PUT',
  body?: unknown,
): Promise<VaultResponse> {
  // Descargar solo necesita el accountId: el deviceId cambia al reinstalar.
  const base = vaultBase(config, method === 'PUT');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.backupToken) {
    // Un mismo token sirve para BACKUP_TOKEN o para ADMIN_TOKEN: el servidor
    // decide cuál de los dos encabezados acepta.
    headers['x-backup-token'] = config.backupToken;
    headers['x-admin-token'] = config.backupToken;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await response.json()) as VaultResponse;
    if (!response.ok) {
      throw new Error(String(data.error ?? `Error del servidor (${response.status})`));
    }
    return data;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('El servidor no respondió a tiempo.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadBackupToVault(
  config: ServiceConfig,
  backup: string,
): Promise<VaultUploadResult> {
  const data = await request(config, '/api/backup', 'PUT', {
    accountId: config.accountId,
    deviceId: config.deviceId,
    backup,
  });
  if (typeof data.createdAt !== 'number' || typeof data.size !== 'number') {
    throw new Error('Respuesta de bóveda inválida.');
  }
  return { stored: data.stored === true, createdAt: data.createdAt, size: data.size };
}

export async function downloadBackupFromVault(
  config: ServiceConfig,
): Promise<VaultDownloadResult> {
  const device = config.deviceId ? `&deviceId=${encodeURIComponent(config.deviceId)}` : '';
  const query = `?accountId=${encodeURIComponent(config.accountId ?? '')}${device}`;
  const data = await request(config, `/api/backup${query}`, 'GET');
  if (typeof data.backup !== 'string' || typeof data.createdAt !== 'number') {
    throw new Error('Respuesta de bóveda inválida.');
  }
  return { backup: data.backup, createdAt: data.createdAt };
}
