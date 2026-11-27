/**
 * Registro local de emisores. No hay consultas a Internet ni descarga de logos:
 * cada cuenta se reconoce por un color y un icono genérico ya incluidos en la app.
 * La coincidencia usa `issuer` de la URI otpauth:// y, si no viene, el alias de la cuenta.
 */

export type IssuerIcon =
  | 'business-outline'
  | 'card-outline'
  | 'cart-outline'
  | 'storefront-outline'
  | 'wallet-outline'
  | 'briefcase-outline'
  | 'key-outline'
  | 'shield-checkmark-outline';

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

/** Tema de una cuenta: primero el issuer de la URI, luego su alias visible. */
export function issuerTheme(issuer?: string, alias?: string): IssuerTheme {
  return findIssuerTheme(issuer, alias) ?? DEFAULT_ISSUER_THEME;
}
