import { NetworkPatientState } from '../shared/multiplayerTypes';

export interface ProximityHorrorTelemetry {
  nearestDist: number;
  /** Normalized proximity intensity (0 = far/safe, 1 = immediate threat) */
  proximityIntensity: number;
  /** Flashlight intensity multiplier (1 = steady, <1 = subtle instability dip/flicker) */
  flashlightMultiplier: number;
  /** True when flashlight beam is experiencing proximity interference */
  flashlightUnstable: boolean;
  /** Target ambient lowpass cutoff in Hz (muffles room tone as Patient closes in) */
  ambientLowpassHz: number;
  /** Tension drone target gain (0..1) */
  tensionTarget: number;
  /** Patient directional breathing cadence in seconds */
  breathingIntervalSec: number;
  /** True when any Patient is actively chasing within close range */
  chasingNear: boolean;
  /** Closest Patient coordinates for directional audio cues */
  nearestPatient: NetworkPatientState | null;
}

export interface ProximityInput {
  playerX: number;
  playerY: number;
  playerZ: number;
  patients: NetworkPatientState[];
  elapsedTime: number;
  reducedFlashing: boolean;
  reducedIntensity: boolean;
  isGhost: boolean;
}

/**
 * Pure, consistent Enemy Proximity Horror evaluator.
 * Produces identical distance curves and flashlight/audio horror parameters for every
 * living player so multiplayer horror tension stays fair and consistent.
 */
export function evaluateEnemyProximityHorror(input: ProximityInput): ProximityHorrorTelemetry {
  if (input.isGhost || input.patients.length === 0) {
    return {
      nearestDist: Infinity,
      proximityIntensity: 0,
      flashlightMultiplier: 1,
      flashlightUnstable: false,
      ambientLowpassHz: 1800,
      tensionTarget: 0,
      breathingIntervalSec: 2.4,
      chasingNear: false,
      nearestPatient: null,
    };
  }

  let nearestDist = Infinity;
  let nearestPatient: NetworkPatientState | null = null;
  let chasingNear = false;

  for (const pt of input.patients) {
    // Weight vertical floor separation so basement/ground floor threats feel distinct
    const dist =
      Math.hypot(pt.x - input.playerX, pt.z - input.playerZ) +
      Math.abs(pt.y - input.playerY) * 2.1;
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestPatient = pt;
    }
    if (pt.state === 'chase' && dist < 14.5) {
      chasingNear = true;
    }
  }

  // Smooth S-curve intensity over 18m -> 1.6m range
  const linearProx = Math.max(0, Math.min(1, 1 - (nearestDist - 1.6) / 16.4));
  const proximityIntensity = linearProx * linearProx * (3 - 2 * linearProx);

  // Subtle flashlight instability starts within ~11m, intensifies inside 6m
  const instabilityRaw = Math.max(0, Math.min(1, 1 - (nearestDist - 1.8) / 9.5));
  let flashlightMultiplier = 1;
  let flashlightUnstable = false;

  if (instabilityRaw > 0.08) {
    flashlightUnstable = true;
    const t = input.elapsedTime;
    if (input.reducedFlashing) {
      // Gentle slow dimming wave without rapid strobing
      const gentleWave = 0.5 + 0.5 * Math.sin(t * 2.8);
      flashlightMultiplier = 1 - instabilityRaw * 0.24 * gentleWave;
    } else {
      // Organic eerie ballast flutter + occasional micro-dip
      const w1 = Math.sin(t * 17.3);
      const w2 = Math.sin(t * 31.7 + 1.4);
      const microDip = w1 * w2 > 0.62 ? 0.36 : 0.12;
      const dip = instabilityRaw * (microDip + (chasingNear ? 0.14 : 0));
      flashlightMultiplier = Math.max(0.32, 1 - dip);
    }
  }

  const intensityScale = input.reducedIntensity ? 0.65 : 1.0;
  // Smooth environmental audio shift: corridor ambience subtly narrows & darkens as threat approaches
  const ambientLowpassHz = Math.round(1800 - proximityIntensity * 1180 * intensityScale);
  const tensionTarget = Math.min(
    1,
    (proximityIntensity * 0.85 + (chasingNear ? 0.25 : 0)) * intensityScale,
  );
  const breathingIntervalSec = Math.max(0.68, 2.2 - proximityIntensity * 1.42);

  return {
    nearestDist,
    proximityIntensity: Number(proximityIntensity.toFixed(3)),
    flashlightMultiplier: Number(flashlightMultiplier.toFixed(3)),
    flashlightUnstable,
    ambientLowpassHz,
    tensionTarget: Number(tensionTarget.toFixed(3)),
    breathingIntervalSec: Number(breathingIntervalSec.toFixed(2)),
    chasingNear,
    nearestPatient,
  };
}
