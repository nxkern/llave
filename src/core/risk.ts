/**
 * Modelo local de riesgo (IA soberana, sin servicios externos).
 * Regresión logística entrenable sobre señales de intentos de autenticación.
 * Todo se ejecuta en el dispositivo o en el servidor propio.
 */

export type RiskFeatures = {
  /** Intentos fallidos recientes, normalizados 0..1. */
  attemptRate: number;
  /** Proporción de intentos separados por menos de 5 s. */
  burstiness: number;
  /** Actividad fuera del horario habitual. */
  offHours: number;
  /** Deriva de reloj detectada, normalizada. */
  drift: number;
  /** Dispositivo no visto antes. */
  newDevice: number;
  /** Fuentes de red distintas (distribución del ataque). */
  distributed: number;
};

export type RiskObservation = RiskFeatures & { label: 0 | 1 };

export type RiskWeights = {
  w: RiskFeatures;
  bias: number;
};

export type RiskResult = {
  score: number;
  level: 'low' | 'medium' | 'high';
  reasons: string[];
  block: boolean;
};

export const DEFAULT_WEIGHTS: RiskWeights = {
  w: {
    attemptRate: 1.8,
    burstiness: 1.3,
    offHours: 0.5,
    drift: 0.7,
    newDevice: 0.9,
    distributed: 1.1,
  },
  bias: -2.4,
};

const FEATURE_KEYS: Array<keyof RiskFeatures> = [
  'attemptRate',
  'burstiness',
  'offHours',
  'drift',
  'newDevice',
  'distributed',
];

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

export function sigmoid(value: number): number {
  return 1 / (1 + Math.exp(-value));
}

export function scoreRisk(features: RiskFeatures, weights: RiskWeights = DEFAULT_WEIGHTS): RiskResult {
  let z = weights.bias;
  for (const key of FEATURE_KEYS) z += clamp(features[key]) * weights.w[key];
  const score = sigmoid(z);

  const reasons: string[] = [];
  if (features.attemptRate > 0.4) reasons.push('muchos intentos fallidos');
  if (features.burstiness > 0.5) reasons.push('patrón de ráfaga');
  if (features.distributed > 0.4) reasons.push('múltiples orígenes de red');
  if (features.newDevice > 0.5) reasons.push('dispositivo nuevo');
  if (features.drift > 0.5) reasons.push('deriva de reloj elevada');
  if (features.offHours > 0.5) reasons.push('franja horaria inusual');

  const level = score < 0.35 ? 'low' : score < 0.7 ? 'medium' : 'high';
  return { score, level, reasons, block: score >= 0.85 };
}

/** Entrena el modelo local con descenso de gradiente; devuelve nuevos pesos. */
export function trainRiskModel(
  samples: RiskObservation[],
  epochs = 300,
  learningRate = 0.1,
  initial: RiskWeights = DEFAULT_WEIGHTS,
): RiskWeights {
  const weights: RiskWeights = { w: { ...initial.w }, bias: initial.bias };
  for (let epoch = 0; epoch < epochs; epoch++) {
    let dBias = 0;
    const dWeights: RiskFeatures = {
      attemptRate: 0,
      burstiness: 0,
      offHours: 0,
      drift: 0,
      newDevice: 0,
      distributed: 0,
    };
    for (const sample of samples) {
      let z = weights.bias;
      for (const key of FEATURE_KEYS) z += clamp(sample[key]) * weights.w[key];
      const error = sigmoid(z) - sample.label;
      dBias += error;
      for (const key of FEATURE_KEYS) dWeights[key] += error * clamp(sample[key]);
    }
    const size = Math.max(1, samples.length);
    weights.bias -= learningRate * (dBias / size);
    for (const key of FEATURE_KEYS) {
      weights.w[key] -= learningRate * (dWeights[key] / size);
    }
  }
  return weights;
}

/** Dataset sintético base, entrenado al arrancar: sin telemetría ni nube. */
export function sovereignRiskModel(): RiskWeights {
  return trainRiskModel([
    { attemptRate: 0, burstiness: 0, offHours: 0, drift: 0, newDevice: 0, distributed: 0, label: 0 },
    { attemptRate: 0.1, burstiness: 0, offHours: 0.2, drift: 0.1, newDevice: 0, distributed: 0, label: 0 },
    { attemptRate: 0.2, burstiness: 0.1, offHours: 0, drift: 0.2, newDevice: 1, distributed: 0, label: 0 },
    { attemptRate: 0.9, burstiness: 0.9, offHours: 0.8, drift: 0.2, newDevice: 1, distributed: 0.9, label: 1 },
    { attemptRate: 0.8, burstiness: 0.7, offHours: 0.2, drift: 0.1, newDevice: 0, distributed: 0.8, label: 1 },
    { attemptRate: 0.7, burstiness: 0.9, offHours: 0.5, drift: 0.3, newDevice: 1, distributed: 0.2, label: 1 },
  ]);
}

export function featuresFromAttempts(input: {
  failedAttempts: number;
  intervalsMs: number[];
  hour: number;
  driftSec?: number;
  newDevice?: boolean;
  distinctSources?: number;
}): RiskFeatures {
  const rapid = input.intervalsMs.filter((ms) => ms < 5000).length;
  return {
    attemptRate: clamp(input.failedAttempts / 10),
    burstiness: input.intervalsMs.length ? clamp(rapid / input.intervalsMs.length) : 0,
    offHours: input.hour >= 8 && input.hour <= 20 ? 0 : 1,
    drift: clamp(Math.abs(input.driftSec ?? 0) / 60),
    newDevice: input.newDevice ? 1 : 0,
    distributed: clamp((input.distinctSources ?? 1) / 5),
  };
}
