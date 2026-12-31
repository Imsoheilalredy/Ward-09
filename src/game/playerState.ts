import { AABB2D, DoorSpec, LockerSpec, PickupSpec, PlayerSimulationState } from './types';
import { groundHeightAt, PLAYER_RADIUS, resolvePlayerCollision } from './collision';
import { PLAYER_SPAWN } from './worldLayout';

export const STAND_EYE_HEIGHT = 1.66;
export const CROUCH_EYE_HEIGHT = 1.04;
export const LOCKER_EYE_HEIGHT = 1.55;
export const LOCKER_MAX_YAW_OFFSET = 0.52;
export const LOCKER_MAX_PITCH = 0.26;
export const WALK_SPEED = 2.85;
export const SPRINT_SPEED = 4.95;
export const CROUCH_SPEED = 1.55;
export const BATTERY_DRAIN_PER_SEC = 1.45;
export const LOW_BATTERY_THRESHOLD = 18;
export const STAMINA_DRAIN_PER_SEC = 26;
export const STAMINA_RECOVER_PER_SEC = 17;

export interface MovementInput {
  /** Forward/backward intent [-1, 1], +1 = forward */
  forward: number;
  /** Strafe intent [-1, 1], +1 = right */
  right: number;
  sprint: boolean;
}

export interface StepResult {
  footstepTriggered: boolean;
  footstepWeight: 'crouch' | 'walk' | 'sprint';
  batteryDied: boolean;
}

export function createInitialPlayerState(): PlayerSimulationState {
  return {
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    vx: 0,
    vz: 0,
    yaw: PLAYER_SPAWN.yaw,
    pitch: PLAYER_SPAWN.pitch,
    eyeHeight: STAND_EYE_HEIGHT,
    isCrouching: false,
    isSprinting: false,
    stamina: 100,
    staminaExhausted: false,
    battery: 100,
    flashlightOn: true,
    flashlightFlickerFactor: 1,
    isHiding: false,
    hidingLockerId: null,
    preHideX: PLAYER_SPAWN.x,
    preHideY: PLAYER_SPAWN.y,
    preHideZ: PLAYER_SPAWN.z,
    preHideYaw: PLAYER_SPAWN.yaw,
    stepDistanceAccum: 0,
    bobPhase: 0,
    inventoryKeys: new Set<string>(),
    collectedPickups: new Set<string>(),
    readNotes: new Set<string>(),
    openDoors: new Set<string>(),
    unlockedDoors: new Set<string>(),
  };
}

/**
 * Toggles crouch state (disabled while hiding inside a locker).
 */
export function toggleCrouch(state: PlayerSimulationState): boolean {
  if (state.isHiding) return false;
  state.isCrouching = !state.isCrouching;
  if (state.isCrouching) {
    state.isSprinting = false;
  }
  return state.isCrouching;
}

/**
 * Toggles the flashlight; disabled while concealed inside a locker or when battery is depleted.
 */
export function toggleFlashlight(state: PlayerSimulationState): boolean {
  if (state.isHiding) {
    state.flashlightOn = false;
    return false;
  }
  if (!state.flashlightOn && state.battery <= 0.01) {
    state.flashlightOn = false;
    return false;
  }
  state.flashlightOn = !state.flashlightOn;
  return state.flashlightOn;
}

/**
 * Computes deterministic flicker multiplier [0..1] when battery is low.
 */
export function computeLowBatteryFlicker(battery: number, elapsedTime: number): number {
  if (battery <= 0) return 0;
  if (battery > LOW_BATTERY_THRESHOLD) return 1;
  const severity = 1 - battery / LOW_BATTERY_THRESHOLD; // 0..1
  const wave =
    Math.sin(elapsedTime * 23.7) * 0.5 +
    Math.sin(elapsedTime * 57.3) * 0.3 +
    Math.sin(elapsedTime * 11.2) * 0.2;
  if (wave < -0.35 + severity * 0.55) {
    return Math.max(0.08, 0.35 - severity * 0.25);
  }
  return 0.72 + (1 - severity) * 0.28;
}

/**
 * Advances player physics, collision, stamina, crouch eye-height damping, and flashlight battery.
 */
export function stepPlayerSimulation(
  state: PlayerSimulationState,
  input: MovementInput,
  dt: number,
  elapsedTime: number,
  colliders: AABB2D[],
  batteryDrainMultiplier = 1.0,
): StepResult {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  const safeBatteryMult =
    Number.isFinite(batteryDrainMultiplier) && batteryDrainMultiplier > 0
      ? batteryDrainMultiplier
      : 1.0;
  let footstepTriggered = false;
  let footstepWeight: 'crouch' | 'walk' | 'sprint' = 'walk';
  let batteryDied = false;

  // 1. Flashlight battery drain & low-battery flicker (scaled by active match difficulty)
  if (state.flashlightOn) {
    const prevBattery = state.battery;
    state.battery = Math.max(
      0,
      state.battery - BATTERY_DRAIN_PER_SEC * safeBatteryMult * safeDt,
    );
    if (state.battery <= 0 && prevBattery > 0) {
      state.flashlightOn = false;
      state.flashlightFlickerFactor = 0;
      batteryDied = true;
    } else {
      state.flashlightFlickerFactor = computeLowBatteryFlicker(state.battery, elapsedTime);
    }
  } else {
    state.flashlightFlickerFactor = 0;
  }

  // 2. If hiding inside a locker, lock movement and align eyes squarely with the 3 physical door slits
  if (state.isHiding) {
    state.vx = 0;
    state.vz = 0;
    state.isSprinting = false;
    state.stamina = Math.min(100, state.stamina + STAMINA_RECOVER_PER_SEC * safeDt);
    if (state.stamina >= 25) state.staminaExhausted = false;
    const damp = 1 - Math.exp(-12 * safeDt);
    state.eyeHeight += (LOCKER_EYE_HEIGHT - state.eyeHeight) * damp;
    return { footstepTriggered: false, footstepWeight: 'crouch', batteryDied };
  }

  // 3. Movement vector in world XZ from yaw (yaw = 0 faces -Z)
  let inFwd = input.forward;
  let inRight = input.right;
  const mag = Math.hypot(inFwd, inRight);
  if (mag > 1) {
    inFwd /= mag;
    inRight /= mag;
  }

  const isMoving = mag > 0.08;
  const wantsSprint = input.sprint && isMoving && !state.isCrouching && inFwd > -0.2;

  if (wantsSprint && !state.staminaExhausted && state.stamina > 0) {
    state.isSprinting = true;
    state.stamina = Math.max(0, state.stamina - STAMINA_DRAIN_PER_SEC * safeDt);
    if (state.stamina <= 0.1) {
      state.staminaExhausted = true;
      state.isSprinting = false;
    }
  } else {
    state.isSprinting = false;
    const recoverRate = isMoving ? STAMINA_RECOVER_PER_SEC * 0.72 : STAMINA_RECOVER_PER_SEC;
    state.stamina = Math.min(100, state.stamina + recoverRate * safeDt);
    if (state.staminaExhausted && state.stamina >= 24) {
      state.staminaExhausted = false;
    }
  }

  const moveSpeed = state.isCrouching
    ? CROUCH_SPEED
    : state.isSprinting
      ? SPRINT_SPEED
      : WALK_SPEED;

  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  // Forward vector = (-sinY, -cosY), Right vector = (cosY, -sinY)
  const targetVx = (-sinY * inFwd + cosY * inRight) * moveSpeed;
  const targetVz = (-cosY * inFwd - sinY * inRight) * moveSpeed;

  const accel = isMoving ? 14 : 16;
  const blend = 1 - Math.exp(-accel * safeDt);
  state.vx += (targetVx - state.vx) * blend;
  state.vz += (targetVz - state.vz) * blend;

  const prevX = state.x;
  const prevZ = state.z;
  const nextX = state.x + state.vx * safeDt;
  const nextZ = state.z + state.vz * safeDt;

  const resolved = resolvePlayerCollision(
    nextX,
    nextZ,
    state.y,
    PLAYER_RADIUS,
    colliders,
    state.openDoors,
  );
  state.x = resolved.x;
  state.z = resolved.z;

  // Smooth floor height interpolation (stairs)
  const targetFloorY = groundHeightAt(state.x, state.z, state.y);
  const floorDamp = 1 - Math.exp(-16 * safeDt);
  state.y += (targetFloorY - state.y) * floorDamp;

  // Smooth crouch eye height damping
  const targetEye = state.isCrouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
  const eyeDamp = 1 - Math.exp(-11 * safeDt);
  state.eyeHeight += (targetEye - state.eyeHeight) * eyeDamp;

  // Distance-synced head bob & footstep trigger
  const movedDist = Math.hypot(state.x - prevX, state.z - prevZ);
  if (movedDist > 0.001) {
    const strideLen = state.isSprinting ? 1.55 : state.isCrouching ? 1.15 : 1.38;
    state.bobPhase += (movedDist / strideLen) * Math.PI * 2;
    state.stepDistanceAccum += movedDist;

    if (state.stepDistanceAccum >= strideLen) {
      state.stepDistanceAccum -= strideLen;
      footstepTriggered = true;
      footstepWeight = state.isSprinting ? 'sprint' : state.isCrouching ? 'crouch' : 'walk';
    }
  } else {
    state.stepDistanceAccum *= 0.9;
  }

  return { footstepTriggered, footstepWeight, batteryDied };
}

/**
 * Attempts to interact with a door (unlock with key if locked, otherwise toggle open/closed).
 */
export function interactWithDoor(
  state: PlayerSimulationState,
  door: DoorSpec,
): { outcome: 'opened' | 'closed' | 'unlocked' | 'locked'; message: string } {
  const isStillLocked = door.locked && !state.unlockedDoors.has(door.id);

  if (isStillLocked) {
    if (door.requiredKeyId && state.inventoryKeys.has(door.requiredKeyId)) {
      state.unlockedDoors.add(door.id);
      state.openDoors.add(door.id);
      return {
        outcome: 'unlocked',
        message: `Unlocked ${door.label} with ${door.requiredKeyLabel ?? 'Key'}`,
      };
    }
    return {
      outcome: 'locked',
      message: `Locked — Requires ${door.requiredKeyLabel ?? 'Key'}`,
    };
  }

  if (state.openDoors.has(door.id)) {
    state.openDoors.delete(door.id);
    return { outcome: 'closed', message: `Closed ${door.label}` };
  }

  state.openDoors.add(door.id);
  return { outcome: 'opened', message: `Opened ${door.label}` };
}

/**
 * Enters a designated hiding locker. Saves return pose, disables flashlight for stealth,
 * and aligns camera directly with the three 3D door viewing slits.
 */
export function enterLocker(state: PlayerSimulationState, locker: LockerSpec): void {
  state.preHideX = state.x;
  state.preHideY = state.y;
  state.preHideZ = state.z;
  state.preHideYaw = state.yaw;

  state.isHiding = true;
  state.hidingLockerId = locker.id;
  state.isCrouching = false;
  state.isSprinting = false;
  state.flashlightOn = false;
  state.vx = 0;
  state.vz = 0;
  state.x = locker.x;
  state.y = locker.y;
  state.z = locker.z;
  state.eyeHeight = LOCKER_EYE_HEIGHT;
  // Outward vector of locker is (sin(facingY), cos(facingY)); camera forward is (-sin(yaw), -cos(yaw))
  state.yaw = locker.facingY + Math.PI;
  state.pitch = 0;
}

/**
 * Exits the current hiding locker cleanly in front of the locker door, resolving world collisions
 * so the player never clips into adjacent walls or furniture on exit.
 */
export function exitLocker(
  state: PlayerSimulationState,
  locker: LockerSpec,
  colliders?: AABB2D[],
): void {
  const stepOutDist = 0.94;
  let exitX = locker.x + Math.sin(locker.facingY) * stepOutDist;
  let exitZ = locker.z + Math.cos(locker.facingY) * stepOutDist;

  if (colliders && colliders.length > 0) {
    const resolved = resolvePlayerCollision(
      exitX,
      exitZ,
      locker.y,
      PLAYER_RADIUS,
      colliders,
      state.openDoors,
    );
    exitX = resolved.x;
    exitZ = resolved.z;
  }

  state.x = exitX;
  state.y = locker.y;
  state.z = exitZ;
  state.vx = 0;
  state.vz = 0;
  state.isCrouching = false;
  state.isSprinting = false;
  state.eyeHeight = STAND_EYE_HEIGHT;
  state.yaw = locker.facingY + Math.PI;
  state.pitch = 0;
  state.isHiding = false;
  state.hidingLockerId = null;
}

/**
 * Clamps camera look angles while hiding inside a locker to natural restricted neck movement.
 */
export function clampLockerLook(
  yaw: number,
  pitch: number,
  lockerFacingY: number,
): { yaw: number; pitch: number } {
  const centerYaw = lockerFacingY + Math.PI;
  let diff = yaw - centerYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const clampedDiff = Math.max(-LOCKER_MAX_YAW_OFFSET, Math.min(LOCKER_MAX_YAW_OFFSET, diff));
  const clampedPitch = Math.max(-LOCKER_MAX_PITCH, Math.min(LOCKER_MAX_PITCH, pitch));

  return { yaw: centerYaw + clampedDiff, pitch: clampedPitch };
}

/**
 * Computes a strictly bounded world-space camera head offset inside the locker cavity
 * so rotating the head creates authentic 3D parallax through the three fixed door viewing slits
 * while guaranteeing zero clipping against the locker door or interior steel walls.
 */
export function computeLockerHeadOffset(
  yaw: number,
  pitch: number,
  lockerFacingY: number,
): { offsetX: number; offsetY: number; offsetZ: number; localForward: number; localLateral: number } {
  const clamped = clampLockerLook(yaw, pitch, lockerFacingY);
  const centerYaw = lockerFacingY + Math.PI;
  let yawDiff = clamped.yaw - centerYaw;
  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

  const yawNorm = yawDiff / LOCKER_MAX_YAW_OFFSET; // [-1, 1]
  const pitchNorm = clamped.pitch / LOCKER_MAX_PITCH; // [-1, 1]

  // Locker interior cavity spans local Z in [-0.38, +0.38], inner door face at +0.383.
  // Keep camera at localForward in [0.09, 0.135] (>= 0.245m behind the door slats -> zero near-plane clipping)
  // and localLateral in [-0.085, +0.085] (>= 0.30m clear of side steel walls).
  const localForward = 0.10 + Math.abs(yawNorm) * 0.032;
  // Turning head left (+yawDiff) leans slightly right/left around neck pivot for crisp slit parallax
  const localLateral = -yawNorm * 0.082;
  const offsetY = pitchNorm * 0.032;

  // Locker outward forward vector = (sin(facingY), cos(facingY))
  // Locker outward right vector = (-cos(facingY), sin(facingY))
  const fwdX = Math.sin(lockerFacingY);
  const fwdZ = Math.cos(lockerFacingY);
  const rightX = -Math.cos(lockerFacingY);
  const rightZ = Math.sin(lockerFacingY);

  return {
    offsetX: fwdX * localForward + rightX * localLateral,
    offsetY,
    offsetZ: fwdZ * localForward + rightZ * localLateral,
    localForward,
    localLateral,
  };
}

/**
 * Applies a battery or key pickup to player state.
 */
export function applyPickup(
  state: PlayerSimulationState,
  pickup: PickupSpec,
): { collected: boolean; message: string } {
  if (state.collectedPickups.has(pickup.id)) {
    return { collected: false, message: '' };
  }

  if (pickup.type === 'battery') {
    if (state.battery >= 99.5) {
      return { collected: false, message: 'Flashlight battery already full' };
    }
    state.collectedPickups.add(pickup.id);
    const amount = pickup.chargeAmount ?? 45;
    state.battery = Math.min(100, state.battery + amount);
    return {
      collected: true,
      message: `Replaced battery cell (+${Math.round(amount)}%)`,
    };
  }

  if (pickup.type === 'key' && pickup.keyId) {
    state.collectedPickups.add(pickup.id);
    state.inventoryKeys.add(pickup.keyId);
    return {
      collected: true,
      message: `Acquired ${pickup.label}`,
    };
  }

  return { collected: false, message: '' };
}
