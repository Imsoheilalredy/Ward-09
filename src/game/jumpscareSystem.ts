import { DOORS } from './worldLayout';

export type JumpscareKind =
  | 'corridor_apparition'
  | 'window_silhouette'
  | 'doorway_figure'
  | 'power_drop_sound'
  | 'brief_patient_flash';

export interface ActiveJumpscareEvent {
  id: number;
  kind: JumpscareKind;
  durationSec: number;
  elapsedSec: number;
  /** World coordinates for 3D apparition/silhouette or spatial sound origin */
  worldX: number;
  worldY: number;
  worldZ: number;
  /** Facing yaw for 3D figure */
  facingYaw: number;
  /** Optional slide target for silhouette walking past window/doorway */
  slideDx: number;
  slideDz: number;
  /** Scales subtle camera tremor & vignette (0..1, lowered under reducedIntensity) */
  intensityScale: number;
  /** Whether local lighting dips momentarily (softened under reducedFlashing) */
  lightDipStrength: number;
  /** Delayed distant sound offset for power_drop_sound */
  delayedSoundDelaySec: number;
  delayedSoundPlayed: boolean;
  /** Atmospheric English-only cue text (optional subtle whisper/intercom cue) */
  cueText: string | null;
}

export interface JumpscareContext {
  dt: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  isPlaying: boolean;
  isGhost: boolean;
  isHiding: boolean;
  inCountdown: boolean;
  modalOpen: boolean;
  dangerLevel: number;
  reducedFlashing: boolean;
  reducedIntensity: boolean;
}

export const ALL_JUMPSCARE_KINDS: JumpscareKind[] = [
  'corridor_apparition',
  'window_silhouette',
  'doorway_figure',
  'power_drop_sound',
  'brief_patient_flash',
];

const GLASS_DIVIDER_WINDOW_POS = { x: -2.2, y: 0, z: 3.4 };

function seededNext(state: { seed: number }): number {
  state.seed = (state.seed * 16807) % 2147483647;
  if (state.seed <= 0) state.seed += 2147483646;
  return (state.seed - 1) / 2147483646;
}

function clampToHospitalFootprint(x: number, y: number, z: number): { x: number; y: number; z: number } {
  const isBasement = y < -1.5;
  if (isBasement) {
    return {
      x: Math.max(-4.8, Math.min(12.2, x)),
      y: -3.4,
      z: Math.max(-39.5, Math.min(-30.2, z)),
    };
  }
  return {
    x: Math.max(-7.6, Math.min(20.6, x)),
    y: 0,
    z: Math.max(-19.5, Math.min(10.8, z)),
  };
}

/**
 * Computes a clean, non-overlapping world anchor for each non-graphic horror event
 * so apparitions appear down corridors, behind glass, or in doorways without ever
 * clipping into the player's camera or interrupting movement.
 */
export function computeJumpscarePlacement(
  kind: JumpscareKind,
  playerX: number,
  playerY: number,
  playerZ: number,
  playerYaw: number,
): {
  worldX: number;
  worldY: number;
  worldZ: number;
  facingYaw: number;
  slideDx: number;
  slideDz: number;
} {
  // Three.js YXZ forward direction is (-sin(yaw), 0, -cos(yaw))
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  const floorY = playerY < -1.5 ? -3.4 : 0;

  if (kind === 'window_silhouette') {
    const distToReceptionGlass = Math.hypot(
      playerX - GLASS_DIVIDER_WINDOW_POS.x,
      playerZ - GLASS_DIVIDER_WINDOW_POS.z,
    );
    if (floorY === 0 && distToReceptionGlass < 11.5) {
      return {
        worldX: GLASS_DIVIDER_WINDOW_POS.x - 1.2,
        worldY: 0,
        worldZ: GLASS_DIVIDER_WINDOW_POS.z - 0.85,
        facingYaw: Math.PI * 0.5,
        slideDx: 2.5,
        slideDz: 0,
      };
    }
    // Otherwise glide across the far field perpendicular to player's gaze
    const base = clampToHospitalFootprint(
      playerX + fwdX * 8.5 - rightX * 1.9,
      floorY,
      playerZ + fwdZ * 8.5 - rightZ * 1.9,
    );
    return {
      worldX: base.x,
      worldY: base.y,
      worldZ: base.z,
      facingYaw: playerYaw + Math.PI * 0.5,
      slideDx: rightX * 3.6,
      slideDz: rightZ * 3.6,
    };
  }

  if (kind === 'doorway_figure') {
    // Pick nearest doorway roughly in front of the player on the same floor
    let bestDoor = DOORS[0];
    let bestScore = Infinity;
    for (const d of DOORS) {
      if (Math.abs(d.y - floorY) > 1.5) continue;
      const dx = d.x - playerX;
      const dz = d.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.5 || dist > 15) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      const score = dist - dot * 6.5;
      if (score < bestScore) {
        bestScore = score;
        bestDoor = d;
      }
    }
    const toPlayerYaw = Math.atan2(playerX - bestDoor.x, playerZ - bestDoor.z);
    return {
      worldX: bestDoor.x,
      worldY: bestDoor.y,
      worldZ: bestDoor.z,
      facingYaw: toPlayerYaw,
      slideDx: rightX * 0.65,
      slideDz: rightZ * 0.65,
    };
  }

  if (kind === 'power_drop_sound') {
    // Sound originates behind/beside the player in darkness
    const behind = clampToHospitalFootprint(
      playerX - fwdX * 7.5 + rightX * 3.2,
      floorY,
      playerZ - fwdZ * 7.5 + rightZ * 3.2,
    );
    return {
      worldX: behind.x,
      worldY: behind.y,
      worldZ: behind.z,
      facingYaw: playerYaw,
      slideDx: 0,
      slideDz: 0,
    };
  }

  if (kind === 'brief_patient_flash') {
    const pos = clampToHospitalFootprint(
      playerX + fwdX * 6.2 + rightX * 0.35,
      floorY,
      playerZ + fwdZ * 6.2 + rightZ * 0.35,
    );
    const toPlayerYaw = Math.atan2(playerX - pos.x, playerZ - pos.z);
    return {
      worldX: pos.x,
      worldY: pos.y,
      worldZ: pos.z,
      facingYaw: toPlayerYaw,
      slideDx: 0,
      slideDz: 0,
    };
  }

  // corridor_apparition: standing still down the corridor ahead
  const pos = clampToHospitalFootprint(
    playerX + fwdX * 9.8,
    floorY,
    playerZ + fwdZ * 9.8,
  );
  const toPlayerYaw = Math.atan2(playerX - pos.x, playerZ - pos.z);
  return {
    worldX: pos.x,
    worldY: pos.y,
    worldZ: pos.z,
    facingYaw: toPlayerYaw,
    slideDx: 0,
    slideDz: 0,
  };
}

/**
 * Controlled non-graphic horror event director:
 * - Prevents excessive repetition (tracks recent history so the same scare never repeats back-to-back)
 * - Uses unpredictable organic spacing (24–46 seconds between events)
 * - Never interrupts essential player movement or mouse controls
 * - Automatically softens intensity/flashing based on accessibility settings
 */
export class JumpscareDirector {
  private rng = { seed: 492871 };
  private cooldownSec = 19.0;
  private eventSeq = 0;
  private activeEvent: ActiveJumpscareEvent | null = null;
  private recentKinds: JumpscareKind[] = [];

  constructor(seed = 492871) {
    this.rng.seed = Math.max(1, Math.floor(seed));
    this.cooldownSec = 18 + seededNext(this.rng) * 10;
  }

  public reset(): void {
    this.activeEvent = null;
    this.recentKinds = [];
    this.cooldownSec = 18 + seededNext(this.rng) * 10;
  }

  public getActiveEvent(): ActiveJumpscareEvent | null {
    return this.activeEvent;
  }

  public getCooldownRemaining(): number {
    return this.cooldownSec;
  }

  private pickNextKind(ctx: JumpscareContext): JumpscareKind {
    // Filter out the last 2 kinds to avoid repetition & predictability
    const excluded = new Set(this.recentKinds.slice(-2));
    const candidates = ALL_JUMPSCARE_KINDS.filter((k) => {
      if (excluded.has(k)) return false;
      // Avoid sudden phantom flash when already actively hiding inside a locker
      if (ctx.isHiding && k === 'brief_patient_flash') return false;
      return true;
    });
    const pool = candidates.length > 0 ? candidates : ALL_JUMPSCARE_KINDS;
    const picked = pool[Math.floor(seededNext(this.rng) * pool.length)];
    this.recentKinds.push(picked);
    if (this.recentKinds.length > 4) {
      this.recentKinds.shift();
    }
    return picked;
  }

  public triggerSpecific(kind: JumpscareKind, ctx: JumpscareContext): ActiveJumpscareEvent {
    const placement = computeJumpscarePlacement(
      kind,
      ctx.playerX,
      ctx.playerY,
      ctx.playerZ,
      ctx.playerYaw,
    );

    const intensityBase = ctx.reducedIntensity ? 0.32 : 1.0;
    const lightDipBase = ctx.reducedFlashing ? 0.2 : 1.0;

    let durationSec = 1.15;
    let lightDipStrength = 0.35 * lightDipBase;
    let delayedSoundDelaySec = 0;
    let cueText: string | null = null;

    switch (kind) {
      case 'corridor_apparition':
        durationSec = 1.35;
        lightDipStrength = 0.55 * lightDipBase;
        cueText = 'Something stood at the far end of the corridor.';
        break;
      case 'window_silhouette':
        durationSec = 1.65;
        lightDipStrength = 0.18 * lightDipBase;
        cueText = 'A shadow passed behind the observation glass.';
        break;
      case 'doorway_figure':
        durationSec = 1.1;
        lightDipStrength = 0.42 * lightDipBase;
        cueText = 'A figure withdrew into the dark doorway.';
        break;
      case 'power_drop_sound':
        durationSec = 2.1;
        lightDipStrength = ctx.reducedFlashing ? 0.35 : 0.92;
        delayedSoundDelaySec = 0.48;
        cueText = 'The overhead circuit dipped — something moved in the dark.';
        break;
      case 'brief_patient_flash':
        durationSec = 0.72;
        lightDipStrength = 0.65 * lightDipBase;
        cueText = null;
        break;
    }

    this.eventSeq += 1;
    this.activeEvent = {
      id: this.eventSeq,
      kind,
      durationSec,
      elapsedSec: 0,
      worldX: placement.worldX,
      worldY: placement.worldY,
      worldZ: placement.worldZ,
      facingYaw: placement.facingYaw,
      slideDx: placement.slideDx,
      slideDz: placement.slideDz,
      intensityScale: intensityBase,
      lightDipStrength,
      delayedSoundDelaySec,
      delayedSoundPlayed: delayedSoundDelaySec <= 0,
      cueText,
    };

    // Unpredictable spacing between 26 and 48 seconds (longer if reducedIntensity enabled)
    const minWait = ctx.reducedIntensity ? 38 : 26;
    const span = ctx.reducedIntensity ? 26 : 22;
    this.cooldownSec = minWait + seededNext(this.rng) * span;
    return this.activeEvent;
  }

  public update(ctx: JumpscareContext): {
    started: ActiveJumpscareEvent | null;
    delayedSoundEvent: ActiveJumpscareEvent | null;
    active: ActiveJumpscareEvent | null;
  } {
    let started: ActiveJumpscareEvent | null = null;
    let delayedSoundEvent: ActiveJumpscareEvent | null = null;

    if (!ctx.isPlaying || ctx.isGhost || ctx.inCountdown || ctx.modalOpen) {
      if (ctx.isGhost || ctx.inCountdown) {
        this.activeEvent = null;
      }
      return { started: null, delayedSoundEvent: null, active: this.activeEvent };
    }

    // Advance active event
    if (this.activeEvent) {
      this.activeEvent.elapsedSec += ctx.dt;
      if (
        !this.activeEvent.delayedSoundPlayed &&
        this.activeEvent.elapsedSec >= this.activeEvent.delayedSoundDelaySec
      ) {
        this.activeEvent.delayedSoundPlayed = true;
        delayedSoundEvent = this.activeEvent;
      }
      if (this.activeEvent.elapsedSec >= this.activeEvent.durationSec) {
        this.activeEvent = null;
      }
      return { started: null, delayedSoundEvent, active: this.activeEvent };
    }

    // Don't double-pile a synthetic scare while an actual Patient is right on top of the player
    if (ctx.dangerLevel > 0.72) {
      return { started: null, delayedSoundEvent: null, active: null };
    }

    this.cooldownSec -= ctx.dt;
    if (this.cooldownSec <= 0) {
      const kind = this.pickNextKind(ctx);
      started = this.triggerSpecific(kind, ctx);
    }

    return { started, delayedSoundEvent, active: this.activeEvent };
  }
}
