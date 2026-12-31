import { createSeededRng } from '../shared/hospitalGenerator';

export type PerceptionAnomalyKind =
  | 'distant_silhouette'
  | 'shadow_movement'
  | 'false_footsteps'
  | 'unusual_sound'
  | 'visual_distortion';

export interface ActivePerceptionCue {
  id: number;
  kind: PerceptionAnomalyKind;
  elapsedSec: number;
  durationSec: number;
  /** Client-local world anchor for purely atmospheric illusion (never authoritative) */
  worldX: number;
  worldY: number;
  worldZ: number;
  facingYaw: number;
  slideDx: number;
  slideDz: number;
  intensity: number;
}

export interface PerceptionUpdateInput {
  dt: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  isPlaying: boolean;
  isGhost: boolean;
  isHiding: boolean;
  inDarkness: boolean;
  powerOutage: boolean;
  proximityDanger: number;
  alone: boolean;
  reducedFlashing: boolean;
  reducedIntensity: boolean;
}

export interface PerceptionTickOutput {
  /** Subtle internal sanity level (0..100). Higher stress lowers sanity softly. */
  sanity: number;
  /** Subtle peripheral visual distortion strength (0..1), strictly non-obstructive */
  distortionStrength: number;
  /** Subtle camera Dutch tilt radians (clamped softly) */
  tiltRadians: number;
  /** Subtle micro FOV breathing offset in degrees */
  fovOffsetDeg: number;
  /** Newly started purely client-local illusion cue this frame */
  startedCue: ActivePerceptionCue | null;
  /** Currently active visual silhouette/shadow illusion (if any) */
  activeVisualCue: ActivePerceptionCue | null;
}

/**
 * Subtle corridor intersections where a fleeting distant figure or moving shadow
 * can briefly appear without ever pretending to be an authoritative player or villain.
 */
const SILHOUETTE_ANCHORS: { x: number; y: number; z: number }[] = [
  { x: 0, y: 0, z: -16.8 },
  { x: 0, y: 0, z: -6.2 },
  { x: 9.8, y: 0, z: -3.0 },
  { x: 14.0, y: 0, z: -13.5 },
  { x: 6.5, y: 0, z: -18.0 },
  { x: 11.2, y: 0, z: -18.0 },
  { x: 7.5, y: -3.4, z: -32.0 },
  { x: 12.0, y: -3.4, z: -32.0 },
];

/**
 * Client-local Sanity & Perception System.
 * Strictly atmospheric and unpredictable — NEVER alters authoritative player positions,
 * elimination notices, door states, or network packets.
 */
export class PerceptionSystem {
  private rng: () => number;
  private sanity = 100;
  private cooldownSec = 16;
  private nextCueId = 1;
  private activeCue: ActivePerceptionCue | null = null;
  private distortionLevel = 0;
  private phase = 0;
  private lastKind: PerceptionAnomalyKind | null = null;

  constructor(seed: number) {
    this.rng = createSeededRng((seed ^ 0x9931f) >>> 0);
    this.cooldownSec = 15 + this.rng() * 14;
  }

  public reset(seed?: number): void {
    if (typeof seed === 'number') {
      this.rng = createSeededRng((seed ^ 0x9931f) >>> 0);
    }
    this.sanity = 100;
    this.cooldownSec = 15 + this.rng() * 14;
    this.activeCue = null;
    this.distortionLevel = 0;
    this.phase = 0;
    this.lastKind = null;
  }

  public getSanity(): number {
    return Number(this.sanity.toFixed(1));
  }

  public update(input: PerceptionUpdateInput): PerceptionTickOutput {
    const dt = Math.max(0, Math.min(0.1, input.dt));
    this.phase += dt;

    if (!input.isPlaying || input.isGhost) {
      this.activeCue = null;
      this.distortionLevel = Math.max(0, this.distortionLevel - dt * 2.5);
      return {
        sanity: this.sanity,
        distortionStrength: this.distortionLevel,
        tiltRadians: 0,
        fovOffsetDeg: 0,
        startedCue: null,
        activeVisualCue: null,
      };
    }

    // 1. Subtle sanity drift driven by darkness, power outages, isolation, and proximity danger
    let drainRate = 0;
    if (input.inDarkness) drainRate += 1.4;
    if (input.powerOutage) drainRate += 1.9;
    if (input.alone) drainRate += 0.55;
    if (input.proximityDanger > 0.25) drainRate += input.proximityDanger * 3.8;

    const recoveryRate = !input.inDarkness && !input.powerOutage && input.proximityDanger < 0.15 ? 2.4 : 0.2;
    this.sanity = Math.max(12, Math.min(100, this.sanity + (recoveryRate - drainRate) * dt));

    const stressFactor = Math.max(0, Math.min(1, (100 - this.sanity) / 88));
    const accessibilityScale = input.reducedIntensity ? 0.45 : 1.0;

    // 2. Advance active local illusion cue & dismiss immediately if player walks too close
    let startedCue: ActivePerceptionCue | null = null;
    if (this.activeCue) {
      this.activeCue.elapsedSec += dt;
      const dist = Math.hypot(
        this.activeCue.worldX - input.playerX,
        this.activeCue.worldZ - input.playerZ,
      );
      const expired = this.activeCue.elapsedSec >= this.activeCue.durationSec;
      const tooClose =
        (this.activeCue.kind === 'distant_silhouette' ||
          this.activeCue.kind === 'shadow_movement') &&
        dist < 3.6;

      if (expired || tooClose) {
        this.activeCue = null;
      }
    }

    // 3. Roll new unpredictable perception anomaly when stress is present & cooldown elapsed
    const speedUp = 1 + stressFactor * 1.15;
    this.cooldownSec -= dt * speedUp;

    if (!this.activeCue && this.cooldownSec <= 0 && !input.isHiding) {
      const triggerChance = 0.28 + stressFactor * 0.55;
      if (this.rng() <= triggerChance) {
        startedCue = this.createAnomalyCue(input, stressFactor, accessibilityScale);
        if (startedCue) {
          this.activeCue = startedCue;
          this.lastKind = startedCue.kind;
        }
      }
      this.cooldownSec = 14 + this.rng() * 18;
    }

    // 4. Smoothly compute subtle visual distortion, micro-tilt, and micro-FOV drift
    const cueDistortion =
      this.activeCue && this.activeCue.kind === 'visual_distortion'
        ? Math.sin(
            Math.min(1, this.activeCue.elapsedSec / this.activeCue.durationSec) * Math.PI,
          ) *
          this.activeCue.intensity *
          (input.reducedFlashing ? 0.35 : 0.85)
        : 0;
    const baselineDistortion = stressFactor * 0.24 * accessibilityScale;
    const targetDistortion = Math.min(0.65, baselineDistortion + cueDistortion);
    this.distortionLevel += (targetDistortion - this.distortionLevel) * Math.min(1, dt * 4.5);

    const tiltRadians =
      this.distortionLevel > 0.08 && !input.reducedIntensity
        ? Math.sin(this.phase * 1.35) * this.distortionLevel * 0.022
        : 0;
    const fovOffsetDeg =
      this.distortionLevel > 0.08 && !input.reducedFlashing
        ? Math.sin(this.phase * 1.8) * this.distortionLevel * 1.35
        : 0;

    const activeVisualCue =
      this.activeCue &&
      (this.activeCue.kind === 'distant_silhouette' ||
        this.activeCue.kind === 'shadow_movement')
        ? { ...this.activeCue }
        : null;

    return {
      sanity: Number(this.sanity.toFixed(1)),
      distortionStrength: Number(this.distortionLevel.toFixed(3)),
      tiltRadians,
      fovOffsetDeg,
      startedCue: startedCue ? { ...startedCue } : null,
      activeVisualCue,
    };
  }

  private createAnomalyCue(
    input: PerceptionUpdateInput,
    stress: number,
    accessibilityScale: number,
  ): ActivePerceptionCue | null {
    const kinds: PerceptionAnomalyKind[] = [
      'distant_silhouette',
      'shadow_movement',
      'false_footsteps',
      'unusual_sound',
      'visual_distortion',
    ].filter((k) => k !== this.lastKind) as PerceptionAnomalyKind[];

    const kind = kinds[Math.floor(this.rng() * kinds.length)];
    const id = this.nextCueId++;
    const intensity = Math.min(1, (0.45 + stress * 0.55) * accessibilityScale);

    if (kind === 'distant_silhouette' || kind === 'shadow_movement') {
      const fwdX = -Math.sin(input.playerYaw);
      const fwdZ = -Math.cos(input.playerYaw);
      const sameFloor = SILHOUETTE_ANCHORS.filter(
        (a) => Math.abs(a.y - input.playerY) < 1.0,
      );
      // Pick an anchor reasonably ahead & distant (6.5m to 20m) so it feels ambiguous and eerie
      let best = sameFloor[0];
      let bestScore = -Infinity;
      for (const anchor of sameFloor) {
        const dx = anchor.x - input.playerX;
        const dz = anchor.z - input.playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 6.0 || dist > 22.0) continue;
        const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, dist);
        if (dot < 0.25) continue;
        const score = dot * 10 - Math.abs(dist - 11.5) * 0.5 + this.rng() * 1.5;
        if (score > bestScore) {
          bestScore = score;
          best = anchor;
        }
      }

      if (!best || bestScore === -Infinity) {
        // Fallback to purely auditory perception cue if player is facing a close wall
        return {
          id,
          kind: 'unusual_sound',
          elapsedSec: 0,
          durationSec: 1.4,
          worldX: input.playerX + (this.rng() - 0.5) * 14,
          worldY: input.playerY,
          worldZ: input.playerZ + (this.rng() - 0.5) * 14,
          facingYaw: 0,
          slideDx: 0,
          slideDz: 0,
          intensity,
        };
      }

      const facingYaw = Math.atan2(input.playerX - best.x, input.playerZ - best.z);
      const sideX = Math.cos(input.playerYaw);
      const sideZ = -Math.sin(input.playerYaw);
      const slideDir = this.rng() < 0.5 ? 1 : -1;

      return {
        id,
        kind,
        elapsedSec: 0,
        durationSec: kind === 'shadow_movement' ? 1.15 : 1.65,
        worldX: best.x,
        worldY: best.y,
        worldZ: best.z,
        facingYaw,
        slideDx: kind === 'shadow_movement' ? sideX * slideDir * 2.1 : sideX * slideDir * 0.45,
        slideDz: kind === 'shadow_movement' ? sideZ * slideDir * 2.1 : sideZ * slideDir * 0.45,
        intensity,
      };
    }

    if (kind === 'false_footsteps' || kind === 'unusual_sound') {
      const angle = input.playerYaw + (this.rng() < 0.5 ? 1 : -1) * (0.9 + this.rng() * 1.4);
      const dist = 7.5 + this.rng() * 8.5;
      return {
        id,
        kind,
        elapsedSec: 0,
        durationSec: kind === 'false_footsteps' ? 1.8 : 1.5,
        worldX: input.playerX - Math.sin(angle) * dist,
        worldY: input.playerY,
        worldZ: input.playerZ - Math.cos(angle) * dist,
        facingYaw: 0,
        slideDx: 0,
        slideDz: 0,
        intensity,
      };
    }

    // visual_distortion
    return {
      id,
      kind: 'visual_distortion',
      elapsedSec: 0,
      durationSec: 2.2 + this.rng() * 1.4,
      worldX: input.playerX,
      worldY: input.playerY,
      worldZ: input.playerZ,
      facingYaw: 0,
      slideDx: 0,
      slideDz: 0,
      intensity,
    };
  }
}
