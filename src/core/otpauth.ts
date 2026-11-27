export type OtpauthAccount = {
  label: string;
  issuer?: string;
  secret: string;
  period: number;
  digits: number;
  algorithm: string;
  /** Extensión de Llave: URL del servicio soberano que emitió el QR. */
  serverUrl?: string;
  /** Extensión de Llave: id de cuenta asignado por ese servicio. */
  accountId?: string;
};

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

/** Parsea una URI otpauth://totp/... sin depender de `URL`, que no está en todos los Hermes. */
/** Añade los parámetros privados de Llave a una URI otpauth estándar. */
export function withLlaveParams(
  uri: string,
  params: { serverUrl?: string; accountId?: string },
): string {
  let result = uri.trim();
  if (params.serverUrl && /^https?:\/\/[^\s/]+/i.test(params.serverUrl)) {
    result += `&x-llave-server=${encodeURIComponent(params.serverUrl)}`;
  }
  if (params.accountId && /^[a-f0-9]{24}$/.test(params.accountId)) {
    result += `&x-llave-account=${params.accountId}`;
  }
  return result;
}

export function parseOtpauth(uri: string): OtpauthAccount | null {
  const match = /^otpauth:\/\/totp\/([^?]+)\?(.*)$/i.exec(uri.trim());
  if (!match) return null;

  const params: Record<string, string> = {};
  for (const pair of match[2].split('&')) {
    const index = pair.indexOf('=');
    if (index < 0) continue;
    params[decode(pair.slice(0, index)).toLowerCase()] = decode(pair.slice(index + 1));
  }

  if (!params.secret) return null;

  const label = decode(match[1]);
  const issuerFromLabel = label.includes(':') ? label.slice(0, label.indexOf(':')) : undefined;
  const period = params.period ? Number(params.period) : 30;
  const digits = params.digits ? Number(params.digits) : 6;
  const rawServerUrl = params['x-llave-server'] ?? params['llave_server'];
  const serverUrl = rawServerUrl && /^https?:\/\/[^\s/]+/i.test(rawServerUrl) ? rawServerUrl : undefined;
  const rawAccountId = params['x-llave-account'];
  const accountId = rawAccountId && /^[a-f0-9]{24}$/.test(rawAccountId) ? rawAccountId : undefined;

  return {
    label: label.includes(':') ? label.slice(label.indexOf(':') + 1).trim() : label.trim(),
    issuer: params.issuer || issuerFromLabel,
    secret: params.secret.replace(/\s/g, ''),
    period: Number.isInteger(period) && period >= 15 && period <= 120 ? period : 30,
    digits: Number.isInteger(digits) && digits >= 6 && digits <= 8 ? digits : 6,
    algorithm: (params.algorithm || 'SHA1').toUpperCase(),
    serverUrl,
    accountId,
  };
}
