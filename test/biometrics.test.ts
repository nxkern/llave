import assert from 'node:assert/strict';
import test from 'node:test';

import {
  authenticateBiometrics,
  biometricsSupported,
  getBiometricsAvailability,
  type BiometricsApi,
} from '../src/core/biometrics';

function api(overrides: Partial<BiometricsApi> = {}): BiometricsApi {
  return {
    hasHardwareAsync: async () => true,
    isEnrolledAsync: async () => true,
    authenticateAsync: async () => ({ success: true }),
    ...overrides,
  };
}

test('la biometría solo se soporta en Android e iOS', () => {
  assert.equal(biometricsSupported('android'), true);
  assert.equal(biometricsSupported('ios'), true);
  assert.equal(biometricsSupported('web'), false);
  assert.equal(biometricsSupported('windows'), false);
});

test('la disponibilidad distingue falta de hardware o enrolamiento', async () => {
  assert.deepEqual(await getBiometricsAvailability('web', api()), {
    available: false,
    reason: 'unsupported',
  });
  assert.deepEqual(
    await getBiometricsAvailability('android', api({ hasHardwareAsync: async () => false })),
    { available: false, reason: 'no_hardware' },
  );
  assert.deepEqual(
    await getBiometricsAvailability('ios', api({ isEnrolledAsync: async () => false })),
    { available: false, reason: 'not_enrolled' },
  );
  assert.deepEqual(await getBiometricsAvailability('ios', api()), { available: true });
});

test('la disponibilidad falla en cerrado ante errores nativos', async () => {
  const result = await getBiometricsAvailability(
    'android',
    api({ hasHardwareAsync: async () => { throw new Error('nativo'); } }),
  );
  assert.deepEqual(result, { available: false, reason: 'error' });
});

test('autenticar solo acepta éxito explícito y no usa fallback del dispositivo', async () => {
  let options: Record<string, unknown> | undefined;
  const ok = await authenticateBiometrics('ios', {
    ...api(),
    authenticateAsync: async (received) => {
      options = received as Record<string, unknown>;
      return { success: true };
    },
  });
  assert.equal(ok, true);
  assert.equal(options?.disableDeviceFallback, true);
  assert.equal(options?.cancelLabel, 'Usar PIN');

  assert.equal(
    await authenticateBiometrics('android', api({ authenticateAsync: async () => ({ success: false }) })),
    false,
  );
  assert.equal(
    await authenticateBiometrics('android', api({ authenticateAsync: async () => { throw new Error('fallo'); } })),
    false,
  );
  assert.equal(await authenticateBiometrics('web', api()), false);
});
