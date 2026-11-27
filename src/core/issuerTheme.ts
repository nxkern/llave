/**
 * Registro local de emisores. No hay consultas a Internet ni descarga de logos:
 * los colores son constantes y los iconos son glifos ya incluidos en Ionicons
 * (marca cuando existe, genérico cuando no). Sirve igual con o sin servidor:
 * la app puede guardar cuentas y respaldarlas con PIN estando completamente offline.
 * La coincidencia usa `issuer` de la URI otpauth:// y, si no está en el mapa,
 * el alias visible de la cuenta.
 */

export type IssuerIcon =
  | 'business-outline'
  | 'card-outline'
  | 'cart-outline'
  | 'storefront-outline'
  | 'wallet-outline'
  | 'briefcase-outline'
  | 'key-outline'
  | 'receipt-outline'
  | 'shield-checkmark-outline'
  | 'logo-github'
  | 'logo-gitlab'
  | 'logo-bitbucket'
  | 'logo-discord'
  | 'logo-slack'
  | 'logo-google'
  | 'logo-microsoft'
  | 'logo-apple'
  | 'logo-amazon'
  | 'logo-facebook'
  | 'logo-instagram'
  | 'logo-whatsapp'
  | 'logo-x'
  | 'logo-linkedin'
  | 'logo-dropbox'
  | 'logo-paypal'
  | 'logo-steam'
  | 'logo-figma'
  | 'logo-vercel'
  | 'logo-wordpress'
  | 'logo-twitch';

export type IssuerTheme = {
  id: string;
  label: string;
  color: string;
  icon: IssuerIcon;
  short: string;
  aliases: readonly string[];
};

const ACCENTED: Record<string, string> = {
  á: 'a', à: 'a', ä: 'a', â: 'a', ã: 'a',
  é: 'e', è: 'e', ë: 'e', ê: 'e',
  í: 'i', ì: 'i', ï: 'i', î: 'i',
  ó: 'o', ò: 'o', ö: 'o', ô: 'o', õ: 'o',
  ú: 'u', ù: 'u', ü: 'u', û: 'u',
  ñ: 'n', ç: 'c',
};

/** Normaliza acentos, mayúsculas y puntuación para comparar nombres de emisores. */
export function normalizeIssuer(value?: string): string {
  const clean = (value ?? '')
    .toLowerCase()
    .split('')
    .map((char) => ACCENTED[char] ?? char)
    .join('');
  return clean.replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export const ISSUER_THEMES: readonly IssuerTheme[] = [
  {
    id: 'banesco',
    label: 'Banesco',
    color: '#2563EB',
    icon: 'business-outline',
    short: 'BA',
    aliases: ['banesco', 'banesco banca digital', 'banesco online'],
  },
  {
    id: 'bdv',
    label: 'Banco de Venezuela',
    color: '#E11D48',
    icon: 'briefcase-outline',
    short: 'BDV',
    aliases: [
      'banco de venezuela',
      'banco de venezuela banca online',
      'bdv',
      'banca online bdv',
    ],
  },
  {
    id: 'bancamiga',
    label: 'Bancamiga',
    color: '#0D9488',
    icon: 'wallet-outline',
    short: 'BM',
    aliases: ['bancamiga', 'bancamiga banca digital'],
  },
  {
    id: 'tesoro',
    label: 'Banco del Tesoro',
    color: '#F59E0B',
    icon: 'business-outline',
    short: 'BT',
    aliases: ['banco del tesoro', 'banco tesoro', 'tesoro banca digital'],
  },
  {
    id: 'bnc',
    label: 'Banco Nacional de Crédito',
    color: '#8B5CF6',
    icon: 'card-outline',
    short: 'BNC',
    aliases: ['bnc', 'banco nacional de credito', 'banco nacional de credito banca online'],
  },
  {
    id: 'bic',
    label: 'Banco BIC',
    color: '#0284C7',
    icon: 'storefront-outline',
    short: 'BIC',
    aliases: ['banco bic', 'bic venezuela', 'bic banca digital'],
  },
  {
    id: 'mercadopago',
    label: 'Mercado Pago',
    color: '#38BDF8',
    icon: 'cart-outline',
    short: 'MP',
    aliases: ['mercado pago', 'mercadopago', 'mercado pago venezuela'],
  },
  {
    id: 'github',
    label: 'GitHub',
    color: '#8957E5',
    icon: 'logo-github',
    short: 'GH',
    aliases: ['github', 'github.com', 'github actions'],
  },
  {
    id: 'gitlab',
    label: 'GitLab',
    color: '#E24329',
    icon: 'logo-gitlab',
    short: 'GL',
    aliases: ['gitlab', 'gitlab.com'],
  },
  {
    id: 'bitbucket',
    label: 'Bitbucket',
    color: '#0052CC',
    icon: 'logo-bitbucket',
    short: 'BB',
    aliases: ['bitbucket', 'bitbucket.org'],
  },
  {
    id: 'discord',
    label: 'Discord',
    color: '#5865F2',
    icon: 'logo-discord',
    short: 'DC',
    aliases: ['discord', 'discord app'],
  },
  {
    id: 'slack',
    label: 'Slack',
    color: '#4A154B',
    icon: 'logo-slack',
    short: 'SL',
    aliases: ['slack'],
  },
  {
    id: 'google',
    label: 'Google',
    color: '#1A73E8',
    icon: 'logo-google',
    short: 'GO',
    aliases: ['google', 'google account', 'gmail'],
  },
  {
    id: 'microsoft',
    label: 'Microsoft',
    color: '#0078D4',
    icon: 'logo-microsoft',
    short: 'MS',
    aliases: ['microsoft', 'microsoft account', 'outlook', 'office 365'],
  },
  {
    id: 'apple',
    label: 'Apple',
    color: '#5B6472',
    icon: 'logo-apple',
    short: 'AP',
    aliases: ['apple', 'apple id', 'icloud'],
  },
  {
    id: 'amazon',
    label: 'Amazon',
    color: '#B45309',
    icon: 'logo-amazon',
    short: 'AM',
    aliases: ['amazon', 'aws', 'amazon web services'],
  },
  {
    id: 'meta',
    label: 'Meta / Facebook',
    color: '#1877F2',
    icon: 'logo-facebook',
    short: 'ME',
    aliases: ['meta', 'facebook', 'facebook account'],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    color: '#C13584',
    icon: 'logo-instagram',
    short: 'IG',
    aliases: ['instagram'],
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    color: '#128C7E',
    icon: 'logo-whatsapp',
    short: 'WA',
    aliases: ['whatsapp', 'whatsapp business'],
  },
  {
    id: 'x',
    label: 'X / Twitter',
    color: '#1D4ED8',
    icon: 'logo-x',
    short: 'X',
    aliases: ['x', 'twitter', 'x com'],
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    color: '#0A66C2',
    icon: 'logo-linkedin',
    short: 'IN',
    aliases: ['linkedin'],
  },
  {
    id: 'dropbox',
    label: 'Dropbox',
    color: '#0061FF',
    icon: 'logo-dropbox',
    short: 'DB',
    aliases: ['dropbox'],
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare',
    color: '#C2410C',
    icon: 'shield-checkmark-outline',
    short: 'CF',
    aliases: ['cloudflare'],
  },
  {
    id: 'paypal',
    label: 'PayPal',
    color: '#1A3A8F',
    icon: 'logo-paypal',
    short: 'PP',
    aliases: ['paypal'],
  },
  {
    id: 'steam',
    label: 'Steam',
    color: '#1B2838',
    icon: 'logo-steam',
    short: 'ST',
    aliases: ['steam'],
  },
  {
    id: 'figma',
    label: 'Figma',
    color: '#B83313',
    icon: 'logo-figma',
    short: 'FG',
    aliases: ['figma'],
  },
  {
    id: 'notion',
    label: 'Notion',
    color: '#4B5563',
    icon: 'receipt-outline',
    short: 'NO',
    aliases: ['notion', 'notion.so'],
  },
  {
    id: 'vercel',
    label: 'Vercel',
    color: '#3F4658',
    icon: 'logo-vercel',
    short: 'VC',
    aliases: ['vercel'],
  },
  {
    id: 'wordpress',
    label: 'WordPress',
    color: '#21759B',
    icon: 'logo-wordpress',
    short: 'WP',
    aliases: ['wordpress'],
  },
  {
    id: 'twitch',
    label: 'Twitch',
    color: '#7A3CFF',
    icon: 'logo-twitch',
    short: 'TW',
    aliases: ['twitch'],
  },
  {
    id: 'llave',
    label: 'Llave Soberana',
    color: '#4C8DFF',
    icon: 'key-outline',
    short: 'LL',
    aliases: ['llave', 'llave soberana'],
  },
];

export const DEFAULT_ISSUER_THEME: IssuerTheme = {
  id: 'otro',
  label: 'Otro servicio',
  color: '#8B7CFF',
  icon: 'shield-checkmark-outline',
  short: '#',
  aliases: [],
};

function matches(name: string, theme: IssuerTheme): boolean {
  return theme.aliases.some((alias) => {
    const normalizedAlias = normalizeIssuer(alias);
    return (
      name === normalizedAlias ||
      name.startsWith(`${normalizedAlias} `) ||
      name.endsWith(` ${normalizedAlias}`) ||
      name.includes(` ${normalizedAlias} `)
    );
  });
}

/** Busca el emisor en los nombres dados, en orden de prioridad. */
export function findIssuerTheme(...names: Array<string | undefined>): IssuerTheme | null {
  const normalized = names.map(normalizeIssuer).filter(Boolean);
  for (const name of normalized) {
    for (const theme of ISSUER_THEMES) {
      if (matches(name, theme)) return theme;
    }
  }
  return null;
}

/**
 * Tema de una cuenta: primero el `issuer` de la URI, luego el alias visible y,
 * como último recurso, el texto de la URI original (por si el QR puso el nombre
 * del servicio en la etiqueta o en una URL y no en el parámetro `issuer`).
 */
export function issuerTheme(issuer?: string, alias?: string, rawUri?: string): IssuerTheme {
  return (
    findIssuerTheme(issuer, alias) ?? findIssuerTheme(rawUri) ?? DEFAULT_ISSUER_THEME
  );
}
