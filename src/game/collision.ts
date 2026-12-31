import { AABB2D } from './types';
import { BASEMENT_Y, GROUND_Y, STAIRWAY } from './worldLayout';

export const PLAYER_RADIUS = 0.36;

/**
 * Computes the walkable floor Y elevation at (x, z) given the player's current Y.
 * Smoothly interpolates down the concrete stairwell between Ground (0) and Basement (-3.4).
 */
export function groundHeightAt(x: number, z: number, currentY = GROUND_Y): number {
  if (
    x >= STAIRWAY.minX - 0.2 &&
    x <= STAIRWAY.maxX + 0.2 &&
    z >= STAIRWAY.minZ - 0.4 &&
    z <= STAIRWAY.maxZ + 0.4
  ) {
    if (z >= STAIRWAY.topZ) return STAIRWAY.topY;
    if (z <= STAIRWAY.bottomZ) return STAIRWAY.bottomY;
    const t = (STAIRWAY.topZ - z) / (STAIRWAY.topZ - STAIRWAY.bottomZ);
    const clamped = Math.max(0, Math.min(1, t));
    return STAIRWAY.topY + (STAIRWAY.bottomY - STAIRWAY.topY) * clamped;
  }

  // In basement footprint (south of z = -28)
  if (z <= -28.0 && currentY < -1.4) {
    return BASEMENT_Y;
  }

  return currentY < -1.7 ? BASEMENT_Y : GROUND_Y;
}

/**
 * Resolves 2D circle-vs-AABB sliding collision against all active colliders overlapping
 * the player's vertical span [playerY + 0.1, playerY + 1.7].
 * Performs 3 iterative push-out passes so corners never jitter or snag.
 */
export function resolvePlayerCollision(
  targetX: number,
  targetZ: number,
  playerY: number,
  radius: number,
  colliders: AABB2D[],
  openDoors: Set<string>,
): { x: number; z: number; collided: boolean } {
  let x = targetX;
  let z = targetZ;
  let collided = false;

  const pMinY = playerY + 0.15;
  const pMaxY = playerY + 1.65;

  for (let pass = 0; pass < 3; pass++) {
    let passHit = false;

    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (box.doorId && openDoors.has(box.doorId)) continue;
      if (box.maxY <= pMinY || box.minY >= pMaxY) continue;

      const closestX = Math.max(box.minX, Math.min(x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));

      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        passHit = true;

        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          x += (dx / dist) * overlap;
          z += (dz / dist) * overlap;
        } else {
          // Center inside box: push out along minimum penetration axis
          const penLeft = Math.abs(x - box.minX);
          const penRight = Math.abs(box.maxX - x);
          const penTop = Math.abs(z - box.minZ);
          const penBottom = Math.abs(box.maxZ - z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);

          if (minPen === penLeft) x = box.minX - radius;
          else if (minPen === penRight) x = box.maxX + radius;
          else if (minPen === penTop) z = box.minZ - radius;
          else z = box.maxZ + radius;
        }
      }
    }

    if (!passHit) break;
  }

  return { x, z, collided };
}

/**
 * Checks if a straight segment from (x1, z1) to (x2, z2) at floor Y is clear of colliders.
 * Useful for both testing world connectivity and validating exit positions from lockers.
 */
export function isPositionClear(
  x: number,
  z: number,
  y: number,
  radius: number,
  colliders: AABB2D[],
  openDoors: Set<string>,
): boolean {
  const res = resolvePlayerCollision(x, z, y, radius, colliders, openDoors);
  return !res.collided;
}
