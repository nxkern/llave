/**
 * Movimiento sutil: duraciones cortas y solo propiedades compositoras
 * (opacity/transform). Nada de layout, sombras ni bucles percolándose en JS.
 * Funciones puras, sin React Native, para poder verificarlas con node:test.
 */

export const MOTION = {
  /** Entradas de pantalla y paneles. */
  enter: 180,
  /** Respuesta al pulsar un botón. */
  press: 110,
  /** Transición del punto del PIN al rellenarse. */
  dot: 140,
  /** Flotación del fondo: muy lenta para no llamar la atención. */
  drift: 7000,
  /** Desplazamiento máximo en píxeles de las entradas. */
  rise: 8,
  /** Amplitud de la flotación del fondo. */
  float: 10,
} as const;

/** Con movimiento reducido la animación ocurre en 0 ms: mismo estado final. */
export function motionDuration(ms: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : Math.max(0, ms);
}

/** Retraso escalonado, acotado para no competir con el contenido. */
export function motionDelay(index: number, reducedMotion: boolean, step = 28, max = 140): number {
  if (reducedMotion) return 0;
  const safeIndex = Number.isFinite(index) ? Math.max(0, index) : 0;
  return Math.min(safeIndex * step, max);
}
