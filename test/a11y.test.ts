import assert from 'node:assert/strict';
import test from 'node:test';

import {
  chipLabel,
  contrastRatio,
  offsetButtonLabel,
  scaledFontSize,
} from '../src/core/a11y';

test('scaledFontSize aplica escala, tope y redondeo', () => {
  assert.equal(scaledFontSize(16, 1), 16);
  assert.equal(scaledFontSize(16, 1.2), 19);
  assert.equal(scaledFontSize(16, 2), 21); // tope 1.3 por defecto
  assert.equal(scaledFontSize(40, 1.5, 1.3), 52);
  assert.equal(scaledFontSize(13, 0.8), 13); // no reduce bajo 1
  assert.equal(scaledFontSize(13, Number.NaN), 13);
});

test('chipLabel y offsetButtonLabel generan etiquetas claras', () => {
  assert.equal(chipLabel('Algoritmo', 'SHA-256'), 'Algoritmo SHA-256');
  assert.equal(chipLabel('Algoritmo', 'SHA-1'), 'Algoritmo SHA-1');
  assert.equal(offsetButtonLabel(-5), 'Quitar cinco segundos de desfase');
  assert.equal(offsetButtonLabel(5), 'Añadir cinco segundos de desfase');
});

test('tokens nuevos de contraste superan 4.5:1 en texto pequeño', () => {
  assert.ok(contrastRatio('#A99BFF', '#1B1538') >= 4.5); // onVioletSoft oscuro / violeta suave aprox
  assert.ok(contrastRatio('#93A3CC', '#070B18') >= 4.5); // hintText oscuro / fondo
  assert.ok(contrastRatio('#FBBF24', '#2A2210') >= 4.5); // onWarningSoft oscuro / warning suave aprox

  // Tema claro (tokens propuestos)
  assert.ok(contrastRatio('#6D28D9', '#EDE9FE') >= 4.5);
  assert.ok(contrastRatio('#5A6785', '#F5F7FB') >= 4.5);
  assert.ok(contrastRatio('#92400E', '#FEF3C7') >= 4.5);
});
