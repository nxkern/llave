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

test('el issuer manda sobre el alias y lo desconocido cae al tema neutro', () => {
  assert.equal(issuerTheme('Banesco', 'Cuenta principal').id, 'banesco');
  assert.equal(issuerTheme('GitHub', 'Banesco').id, 'banesco');
  assert.equal(issuerTheme('GitHub', 'Cuenta').id, DEFAULT_ISSUER_THEME.id);
  assert.equal(issuerTheme(undefined, undefined).color, DEFAULT_ISSUER_THEME.color);
});

test('el registro es local y no incluye plataformas externas todavía', () => {
  assert.ok(ISSUER_THEMES.length >= 7);
  assert.ok(ISSUER_THEMES.every((theme) => theme.color.startsWith('#')));
  assert.ok(!ISSUER_THEMES.some((theme) => theme.id === 'github'));
});
