import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ISSUER_THEME,
  ISSUER_THEMES,
  findIssuerTheme,
  issuerTheme,
  normalizeIssuer,
} from '../src/core/issuerTheme';

test('normaliza acentos, mayúsculas y puntuación', () => {
  assert.equal(normalizeIssuer('Banco de Venezuela – Banca Online'), 'banco de venezuela banca online');
  assert.equal(normalizeIssuer('BANCAMIGA'), 'bancamiga');
  assert.equal(normalizeIssuer('  B@ncos!  '), 'b ncos');
});

test('detecta bancos venezolanos por issuer o por alias', () => {
  assert.equal(findIssuerTheme('Banesco')?.id, 'banesco');
  assert.equal(findIssuerTheme('Banco de Venezuela')?.id, 'bdv');
  assert.equal(findIssuerTheme('BDV Banca Online')?.id, 'bdv');
  assert.equal(findIssuerTheme(undefined, 'Bancamiga')?.id, 'bancamiga');
  assert.equal(findIssuerTheme('Banco del Tesoro')?.id, 'tesoro');
  assert.equal(findIssuerTheme('Banco Nacional de Crédito')?.id, 'bnc');
  assert.equal(findIssuerTheme('BIC Venezuela')?.id, 'bic');
  assert.equal(findIssuerTheme('Mercado Pago')?.id, 'mercadopago');
});

test('reconoce plataformas globales sin depender de la red', () => {
  const expected: Record<string, string> = {
    GitHub: 'github',
    GitLab: 'gitlab',
    Discord: 'discord',
    'Google Authenticator': 'google',
    'Microsoft Authenticator': 'microsoft',
    'Apple ID': 'apple',
    'AWS (Amazon)': 'amazon',
    Facebook: 'meta',
    Instagram: 'instagram',
    Twitter: 'x',
    Slack: 'slack',
    Dropbox: 'dropbox',
    Cloudflare: 'cloudflare',
    PayPal: 'paypal',
  };
  for (const [name, id] of Object.entries(expected)) {
    assert.equal(issuerTheme(name).id, id, `issuer ${name}`);
  }
  assert.equal(issuerTheme('github.com')?.id, 'github');
  assert.equal(issuerTheme('GitHub')?.icon, 'logo-github');
});

test('el issuer conocido manda sobre el alias; si falta, se usa el alias', () => {
  assert.equal(issuerTheme('Banesco', 'Cuenta principal').id, 'banesco');
  assert.equal(issuerTheme('GitHub', 'Banesco').id, 'github');
  assert.equal(issuerTheme('Servicio desconocido', 'Banesco').id, 'banesco');
  assert.equal(issuerTheme('Servicio desconocido', 'Cuenta').id, DEFAULT_ISSUER_THEME.id);
  assert.equal(issuerTheme(undefined, undefined).color, DEFAULT_ISSUER_THEME.color);
});

test('detecta el emisor desde la URI completa aunque falte el parámetro issuer', () => {
  const githubUri =
    'otpauth://totp/GitHub:maria?secret=JBSWY3DPEHPK3PXP&algorithm=SHA1&digits=6&period=30';
  assert.equal(issuerTheme(undefined, 'maria', githubUri).id, 'github');
  assert.equal(
    issuerTheme(
      undefined,
      'maria',
      'otpauth://totp/maria?secret=JBSWY3DPEHPK3PXP&issuer=GitHub',
    ).id,
    'github',
  );
  assert.equal(
    issuerTheme(
      undefined,
      'equipo',
      'otpauth://totp/equipo?secret=JBSWY3DPEHPK3PXP&issuer=Discord',
    ).id,
    'discord',
  );
});

test('el registro es local, tiene ids únicos y usa colores e iconos de la app', () => {
  const ids = ISSUER_THEMES.map((theme) => theme.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ISSUER_THEMES.length >= 30);
  assert.ok(ISSUER_THEMES.every((theme) => /^#[0-9A-F]{6}$/i.test(theme.color)));
  assert.ok(ISSUER_THEMES.every((theme) => theme.aliases.length > 0));
  assert.ok(ISSUER_THEMES.some((theme) => theme.id === 'github'));
  assert.ok(ISSUER_THEMES.some((theme) => theme.id === 'bdv'));
});
