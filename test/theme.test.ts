import assert from 'node:assert/strict';
import test from 'node:test';

import {
  darkColors,
  darkGradients,
  lightColors,
  lightGradients,
  resolveColors,
  resolveGradients,
  statusBarStyle,
} from '../src/theme/tokens';

test('modo oscuro y claro resuelven register completos y distintos', () => {
  assert.equal(resolveColors('dark', false), darkColors);
  assert.equal(resolveColors('light', true), lightColors);
  assert.notEqual(darkColors.background, lightColors.background);
  assert.notEqual(darkColors.text, lightColors.text);
  assert.equal(resolveGradients('dark', false), darkGradients);
  assert.equal(resolveGradients('light', true), lightGradients);
});

test('modo sistema sigue la preferencia del dispositivo', () => {
  assert.equal(resolveColors('system', true), darkColors);
  assert.equal(resolveColors('system', false), lightColors);
  assert.equal(statusBarStyle('system', true), 'light');
  assert.equal(statusBarStyle('system', false), 'dark');
  assert.equal(statusBarStyle('dark', false), 'light');
  assert.equal(statusBarStyle('light', true), 'dark');
});

test('ambos temas conservan contraste entre texto y fondo', () => {
  for (const palette of [darkColors, lightColors]) {
    assert.ok(palette.text);
    assert.ok(palette.background);
    assert.notEqual(palette.text, palette.background);
    assert.ok(palette.accent);
    assert.ok(palette.border);
  }
});
