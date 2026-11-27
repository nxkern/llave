import assert from 'node:assert/strict';
import test from 'node:test';
import { activateScreenGuard, screenGuardSupported, SCREEN_GUARD_KEY } from '../src/core/screenGuard';

function fakeApi(overrides: Partial<Parameters<typeof activateScreenGuard>[1]> = {}) {
  const calls: string[] = [];
  return {
    calls,
    api: {
      preventScreenCaptureAsync: async (key?: string) => {
        calls.push(`prevent:${key}`);
      },
      enableAppSwitcherProtectionAsync: async (intensity?: number) => {
        calls.push(`switcher:${intensity}`);
      },
      ...overrides,
    },
  };
}

test('la protección solo se activa en móvil', () => {
  assert.equal(screenGuardSupported('android'), true);
  assert.equal(screenGuardSupported('ios'), true);
  assert.equal(screenGuardSupported('web'), false);
  assert.equal(screenGuardSupported('windows'), false);
});

test('Android bloquea capturas con una clave única', async () => {
  const { api, calls } = fakeApi();
  assert.equal(await activateScreenGuard('android', api), true);
  assert.deepEqual(calls, [`prevent:${SCREEN_GUARD_KEY}`]);
});

test('iOS refuerza el bloqueo con desenfoque del app switcher', async () => {
  const { api, calls } = fakeApi();
  assert.equal(await activateScreenGuard('ios', api), true);
  assert.deepEqual(calls, [`prevent:${SCREEN_GUARD_KEY}`, 'switcher:1']);
});

test('web no llama a la API nativa', async () => {
  const { api, calls } = fakeApi();
  assert.equal(await activateScreenGuard('web', api), false);
  assert.deepEqual(calls, []);
});

test('un fallo nativo no deja la app en estado engañoso', async () => {
  const { api } = fakeApi({
    preventScreenCaptureAsync: async () => {
      throw new Error('unavailable');
    },
  });
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(await activateScreenGuard('android', api), false);
  } finally {
    console.error = original;
  }
});

test('si el desenfoque de iOS falla, el bloqueo principal sigue activo', async () => {
  const { api } = fakeApi({
    enableAppSwitcherProtectionAsync: async () => {
      throw new Error('old iOS');
    },
  });
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(await activateScreenGuard('ios', api), true);
  } finally {
    console.error = original;
  }
});
