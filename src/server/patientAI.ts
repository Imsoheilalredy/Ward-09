import { AABB2D } from '../game/types';
import { groundHeightAt, resolvePlayerCollision } from '../game/collision';
import { BASEMENT_Y, GROUND_Y } from '../game/worldLayout';
import { DifficultyRules, resolveDifficultyRules } from '../shared/difficulty';
import { NetworkPatientState, PatientAIState } from '../shared/multiplayerTypes';

export interface WaypointNode {
  id: string;
  x: number;
  y: number;
  z: number;
  neighbors: string[];
  doorEdges?: Record<string, string>;
}

export interface TargetableSurvivor {
  id: string;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  isGhost: boolean;
  isHiding: boolean;
  isCrouching: boolean;
  flashlightOn: boolean;
}

export interface SuspiciousSound {
  x: number;
  y: number;
  z: number;
  radius: number;
  timestamp: number;
}

/**
 * Interconnected hospital navigation waypoint graph shared by all instances of THE PATIENT.
 * Every edge follows verified open corridors, doorways, or the basement stairwell.
 */
export const HOSPITAL_WAYPOINTS: WaypointNode[] = [
  // Reception & Main Corridor Spine
  { id: 'rec_center', x: 0, y: GROUND_Y, z: 6.5, neighbors: ['mc_south', 'rec_east'] },
  { id: 'rec_east', x: 3.4, y: GROUND_Y, z: 6.8, neighbors: ['rec_center'] },
  { id: 'mc_south', x: 0, y: GROUND_Y, z: 1.5, neighbors: ['rec_center', 'mc_1'] },
  { id: 'mc_1', x: 0, y: GROUND_Y, z: -3.0, neighbors: ['mc_south', 'mc_2', 'ew_1', 'p101_in'] },
  { id: 'mc_2', x: 0, y: GROUND_Y, z: -10.5, neighbors: ['mc_1', 'mc_3', 'treat_w', 'p102_in'] },
  { id: 'mc_3', x: 0, y: GROUND_Y, z: -18.0, neighbors: ['mc_2', 'sc_1'] },

  // Patient Rooms West
  { id: 'p101_in', x: -4.6, y: GROUND_Y, z: -3.0, neighbors: ['mc_1'] },
  { id: 'p102_in', x: -4.6, y: GROUND_Y, z: -10.5, neighbors: ['mc_2'] },

  // East Wing Loop & Storage A
  { id: 'ew_1', x: 6.5, y: GROUND_Y, z: -3.0, neighbors: ['mc_1', 'ew_2'] },
  { id: 'ew_2', x: 10.5, y: GROUND_Y, z: -3.0, neighbors: ['ew_1', 'ew_3', 'stora_in'] },
  { id: 'ew_3', x: 14.0, y: GROUND_Y, z: -3.0, neighbors: ['ew_2', 'ec_mid'] },
  { id: 'stora_in', x: 10.5, y: GROUND_Y, z: 1.8, neighbors: ['ew_2'] },

  // East Connector & Patient 103
  { id: 'ec_mid', x: 14.0, y: GROUND_Y, z: -10.5, neighbors: ['ew_3', 'sc_2', 'p103_in'] },
  { id: 'p103_in', x: 18.5, y: GROUND_Y, z: -10.5, neighbors: ['ec_mid'] },

  // Treatment Suite 04 (with both entrances)
  { id: 'treat_w', x: 4.5, y: GROUND_Y, z: -13.2, neighbors: ['mc_2', 'treat_n'] },
  { id: 'treat_n', x: 7.0, y: GROUND_Y, z: -14.5, neighbors: ['treat_w', 'sc_1'] },

  // North Service Corridor
  { id: 'sc_1', x: 7.0, y: GROUND_Y, z: -18.0, neighbors: ['mc_3', 'treat_n', 'sc_2'] },
  { id: 'sc_2', x: 12.0, y: GROUND_Y, z: -18.0, neighbors: ['sc_1', 'ec_mid', 'stair_top'] },

  // Stairwell & Sub-Level Basement
  { id: 'stair_top', x: 12.0, y: GROUND_Y, z: -20.8, neighbors: ['sc_2', 'stair_bot'] },
  { id: 'stair_bot', x: 12.0, y: BASEMENT_Y, z: -31.8, neighbors: ['stair_top', 'base_mid'] },
  { id: 'base_mid', x: 8.0, y: BASEMENT_Y, z: -32.0, neighbors: ['stair_bot', 'base_west', 'arch_in'] },
  { id: 'base_west', x: 3.5, y: BASEMENT_Y, z: -32.0, neighbors: ['base_mid', 'boiler_in'] },
  { id: 'boiler_in', x: -1.2, y: BASEMENT_Y, z: -32.2, neighbors: ['base_west'] },
  { id: 'arch_in', x: 8.0, y: BASEMENT_Y, z: -36.5, neighbors: ['base_mid'] },
];

const WAYPOINT_MAP = new Map<string, WaypointNode>(
  HOSPITAL_WAYPOINTS.map((wp) => [wp.id, wp]),
);

/** Distinct distant spawn locations across the hospital for randomized spawning of THE PATIENT */
export const PATIENT_SPAWN_WAYPOINTS = [
  'mc_3',
  'ec_mid',
  'sc_1',
  'ew_3',
  'p102_in',
  'p103_in',
  'treat_n',
  'base_mid',
];

/**
 * Selects randomized distinct spawn waypoints for independent instances of THE PATIENT.
 */
export function pickRandomizedPatientSpawns(count: number, rng: () => number = Math.random): string[] {
  const pool = [...PATIENT_SPAWN_WAYPOINTS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(pool[i % pool.length]);
  }
  return result;
}

const PATIENT_RADIUS = 0.36;
const BASE_PATROL_SPEED = 1.9;
const BASE_INVESTIGATE_SPEED = 2.55;
const BASE_SEARCH_SPEED = 2.3;
const BASE_CHASE_SPEED = 3.7;
const CATCH_DISTANCE = 1.15;
const BASE_INVESTIGATE_TIMEOUT_SEC = 7.5;

/**
 * 2D segment-vs-AABB intersection test on the active vertical floor band.
 * Used for genuine line-of-sight occlusion behind hospital walls and closed doors.
 */
export function hasLineOfSight(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  colliders: AABB2D[],
  openDoors: Set<string>,
): boolean {
  if (Math.abs(y1 - y2) > 1.8) return false;
  const eyeY = (y1 + y2) * 0.5 + 1.35;

  const dx = x2 - x1;
  const dz = z2 - z1;
  if (dx * dx + dz * dz < 0.0064) return true;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    if (box.doorId && openDoors.has(box.doorId)) continue;
    // Skip low furniture (only full walls/doors/lockers occlude sight at eye level)
    if (box.maxY < eyeY || box.minY > eyeY) continue;
    // Ignore lockers themselves for sight occlusion when checking outside targets
    if (box.id.startsWith('col_locker_')) continue;
    // If observer is actively stepping through an unlocked door frame, that leaf does not self-occlude
    if (
      box.doorId &&
      x1 >= box.minX &&
      x1 <= box.maxX &&
      z1 >= box.minZ &&
      z1 <= box.maxZ
    ) {
      continue;
    }

    let tmin = 0;
    let tmax = 1;

    if (Math.abs(dx) < 1e-6) {
      if (x1 < box.minX || x1 > box.maxX) continue;
    } else {
      const invD = 1 / dx;
      let t1 = (box.minX - x1) * invD;
      let t2 = (box.maxX - x1) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (z1 < box.minZ || z1 > box.maxZ) continue;
    } else {
      const invD = 1 / dz;
      let t1 = (box.minZ - z1) * invD;
      let t2 = (box.maxZ - z1) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmax >= 0 && tmin <= 1) {
      return false;
    }
  }

  return true;
}

/**
 * Finds the nearest waypoint to a world position on the matching floor band.
 */
export function findNearestWaypoint(
  x: number,
  y: number,
  z: number,
  waypoints: WaypointNode[] = HOSPITAL_WAYPOINTS,
): WaypointNode {
  let best = waypoints[0] ?? HOSPITAL_WAYPOINTS[0];
  let bestDistSq = Infinity;
  for (const wp of waypoints) {
    const dy = (wp.y - y) * 3.0;
    const dx = wp.x - x;
    const dz = wp.z - z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = wp;
    }
  }
  return best;
}

/**
 * Breadth-first shortest waypoint path between two nodes (tiny graph -> sub-millisecond).
 * Avoids traversing locked Basement stairwell edges and temporarily sealed match-event doors.
 */
export function findWaypointPath(
  startId: string,
  goalId: string,
  basementUnlocked: boolean,
  waypoints: WaypointNode[] = HOSPITAL_WAYPOINTS,
  blockedDoors?: Set<string>,
): string[] {
  if (startId === goalId) return [startId];
  const map =
    waypoints === HOSPITAL_WAYPOINTS
      ? WAYPOINT_MAP
      : new Map(waypoints.map((w) => [w.id, w]));
  const queue: string[][] = [[startId]];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const path = queue.shift()!;
    const last = path[path.length - 1];
    const node = map.get(last);
    if (!node) continue;

    for (const nextId of node.neighbors) {
      if (visited.has(nextId)) continue;
      // Block stairwell traversal if basement door isn't unlocked yet
      if (
        !basementUnlocked &&
        (((last === 'sc_2' || last === 'sc_east') && nextId === 'stair_top') ||
          (last === 'stair_top' && (nextId === 'sc_2' || nextId === 'sc_east')))
      ) {
        continue;
      }
      // Respect temporarily locked / route-shifted doors
      const edgeDoor = node.doorEdges?.[nextId];
      if (edgeDoor && blockedDoors?.has(edgeDoor)) {
        continue;
      }
      const nextPath = [...path, nextId];
      if (nextId === goalId) return nextPath;
      visited.add(nextId);
      queue.push(nextPath);
    }
  }

  return [startId];
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Single unified AI architecture for THE PATIENT.
 * Multiple independent instances of this class operate concurrently inside the hospital.
 */
export class PatientInstance {
  public readonly id: string;
  public readonly rules: DifficultyRules;
  public x: number;
  public y: number;
  public z: number;
  public yaw: number;
  public state: PatientAIState = 'patrol';
  public speed = 0;
  public animPhase = 0;
  public targetPlayerId: string | null = null;

  private path: string[] = [];
  private currentWaypointId: string;
  private prevWaypointId: string | null = null;
  private lastKnownX = 0;
  private lastKnownY = 0;
  private lastKnownZ = 0;
  private timeSinceSeen = 0;
  private stateTimer = 0;
  private pauseTimer = 0;
  private rngState: number;
  private waypoints: WaypointNode[];
  private waypointMap: Map<string, WaypointNode>;

  constructor(
    id: string,
    spawnWaypointId: string,
    seed: number,
    rules: DifficultyRules = resolveDifficultyRules('medium'),
    waypoints: WaypointNode[] = HOSPITAL_WAYPOINTS,
  ) {
    this.id = id;
    this.rules = rules;
    this.waypoints = waypoints.length > 0 ? waypoints : HOSPITAL_WAYPOINTS;
    this.waypointMap = new Map(this.waypoints.map((w) => [w.id, w]));
    const wp = this.waypointMap.get(spawnWaypointId) ?? this.waypoints[4] ?? this.waypoints[0];
    this.x = wp.x;
    this.y = wp.y;
    this.z = wp.z;
    this.yaw = 0;
    this.currentWaypointId = wp.id;
    this.rngState = Math.max(1, seed % 2147483647);
  }

  private rand(): number {
    this.rngState = (this.rngState * 16807) % 2147483647;
    return (this.rngState - 1) / 2147483646;
  }

  /**
   * Alerts this instance to a suspicious sound (sprinting footsteps, creaking doors, locker slams).
   * Hearing range and investigation persistence scale with active DifficultyRules.
   */
  public hearSound(
    sound: SuspiciousSound,
    basementUnlocked: boolean,
    blockedDoors?: Set<string>,
  ): boolean {
    if (this.state === 'chase') return false;
    if (Math.abs(sound.y - this.y) > 2.2) return false;
    const effectiveRadius = sound.radius * this.rules.soundHearingMultiplier;
    const dist = Math.hypot(sound.x - this.x, sound.z - this.z);
    if (dist > effectiveRadius) return false;

    this.state = 'investigate';
    this.stateTimer = BASE_INVESTIGATE_TIMEOUT_SEC * this.rules.investigateDurationMultiplier;
    this.lastKnownX = sound.x;
    this.lastKnownY = sound.y;
    this.lastKnownZ = sound.z;
    this.pauseTimer = 0;

    const startWp = findNearestWaypoint(this.x, this.y, this.z, this.waypoints);
    const goalWp = findNearestWaypoint(sound.x, sound.y, sound.z, this.waypoints);
    this.path = findWaypointPath(startWp.id, goalWp.id, basementUnlocked, this.waypoints, blockedDoors);
    return true;
  }

  /**
   * Advances this instance of THE PATIENT by dt seconds.
   * Returns the ID of a caught survivor if elimination occurred on this tick.
   */
  public step(
    dt: number,
    survivors: TargetableSurvivor[],
    colliders: AABB2D[],
    openDoors: Set<string>,
    unlockedDoors: Set<string>,
    claimedTargets: Map<string, number>,
    temporarilyLockedDoors?: Set<string>,
    basementDoorLocked = true,
    lockedDoorIds?: Set<string>,
  ): { caughtPlayerId: string | null } {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    const basementUnlocked = !basementDoorLocked || unlockedDoors.has('door_basement');
    const speedMult = this.rules.enemySpeedMultiplier;
    const patrolSpeed = BASE_PATROL_SPEED * speedMult;
    const investigateSpeed = BASE_INVESTIGATE_SPEED * speedMult;
    const searchSpeed = BASE_SEARCH_SPEED * speedMult;
    const chaseSpeed = BASE_CHASE_SPEED * speedMult;

    // 1. Perception: scan all living, non-ghost, non-hiding survivors
    const detected = this.selectBestVisibleTarget(
      survivors,
      colliders,
      openDoors,
      claimedTargets,
    );

    if (detected) {
      this.targetPlayerId = detected.id;
      this.lastKnownX = detected.x;
      this.lastKnownY = detected.y;
      this.lastKnownZ = detected.z;
      this.timeSinceSeen = 0;
      this.state = 'chase';
      this.pauseTimer = 0;
    } else if (this.state === 'chase') {
      // Inspect whether current chased target ducked into a locker right in front of THE PATIENT
      const rawTarget = survivors.find(
        (s) => s.id === this.targetPlayerId && s.alive && !s.isGhost,
      );

      if (rawTarget && rawTarget.isHiding) {
        const hideDist = Math.hypot(rawTarget.x - this.x, rawTarget.z - this.z);
        const sawHide =
          Math.abs(rawTarget.y - this.y) <= 1.6 &&
          hasLineOfSight(this.x, this.y, this.z, rawTarget.x, rawTarget.y, rawTarget.z, colliders, openDoors);

        // Hard mode strict hiding: ducking into a locker directly in front of a chasing Patient gets flushed!
        if (
          this.rules.lockerFlushDistance > 0 &&
          sawHide &&
          hideDist <= this.rules.lockerFlushDistance
        ) {
          this.targetPlayerId = null;
          this.state = 'patrol';
          this.pauseTimer = this.rules.postCatchPauseSec;
          this.path = [];
          return { caughtPlayerId: rawTarget.id };
        }

        // Medium / Hard witnessed hide: Patient sweeps the locker's immediate corridor longer
        if (
          this.rules.witnessHideDistance > 0 &&
          sawHide &&
          hideDist <= this.rules.witnessHideDistance
        ) {
          this.lastKnownX = rawTarget.x;
          this.lastKnownY = rawTarget.y;
          this.lastKnownZ = rawTarget.z;
          this.enterSearchState(basementUnlocked, 1.25, temporarilyLockedDoors);
        } else {
          // Easy forgiving hiding or unseen hide: break off quickly with recovery pause
          this.enterSearchState(
            basementUnlocked,
            this.rules.hidingForgiveness === 'forgiving' ? 0.65 : 1.0,
            temporarilyLockedDoors,
          );
          if (this.rules.hidingForgiveness === 'forgiving') {
            this.pauseTimer = this.rules.postEscapeRecoveryPauseSec;
          }
        }
      } else if (!rawTarget) {
        // Target died or disconnected -> search last known area
        this.enterSearchState(basementUnlocked, 1.0, temporarilyLockedDoors);
      } else {
        this.timeSinceSeen += safeDt;
        if (this.timeSinceSeen >= this.rules.loseSightGraceSec) {
          this.enterSearchState(basementUnlocked, 1.0, temporarilyLockedDoors);
        }
      }
    }

    // 2. Check catch distance against ANY living unhidden survivor nearby (must not catch through walls)
    for (const s of survivors) {
      if (!s.alive || s.isGhost || s.isHiding) continue;
      if (Math.abs(s.y - this.y) > 1.2) continue;
      const d = Math.hypot(s.x - this.x, s.z - this.z);
      if (
        d <= CATCH_DISTANCE &&
        hasLineOfSight(this.x, this.y, this.z, s.x, s.y, s.z, colliders, openDoors)
      ) {
        // Caught! Reset to patrol briefly after eliminating target
        this.targetPlayerId = null;
        this.state = 'patrol';
        this.pauseTimer = this.rules.postCatchPauseSec;
        this.path = [];
        return { caughtPlayerId: s.id };
      }
    }

    // 3. Movement & State Execution
    if (this.pauseTimer > 0) {
      this.pauseTimer -= safeDt;
      this.speed = 0;
      this.animPhase += safeDt * 1.4;
      // Subtle scanning head/body sway while pausing; keep search/investigate timer ticking
      if (this.state === 'search' || this.state === 'investigate') {
        this.yaw += Math.sin(this.animPhase * 2.1) * 0.9 * safeDt;
        this.stateTimer -= safeDt;
        if (this.stateTimer <= 0) {
          this.targetPlayerId = null;
          this.state = 'patrol';
          this.path = [];
          this.pauseTimer = this.rules.postEscapeRecoveryPauseSec;
        }
      }
      return { caughtPlayerId: null };
    }

    if (this.state === 'chase') {
      // Only pursue lastKnown coordinates (updated strictly when player is visibly spotted)
      const goalX = this.lastKnownX;
      const goalY = this.lastKnownY;
      const goalZ = this.lastKnownZ;

      const directSight = hasLineOfSight(
        this.x,
        this.y,
        this.z,
        goalX,
        goalY,
        goalZ,
        colliders,
        openDoors,
      );

      if (directSight) {
        this.moveToward(goalX, goalZ, chaseSpeed, safeDt, colliders, openDoors, temporarilyLockedDoors, lockedDoorIds);
      } else {
        // Navigate via waypoint path toward target's last known position
        const startWp = findNearestWaypoint(this.x, this.y, this.z, this.waypoints);
        const goalWp = findNearestWaypoint(goalX, goalY, goalZ, this.waypoints);
        if (this.path.length === 0 || this.path[this.path.length - 1] !== goalWp.id) {
          this.path = findWaypointPath(
            startWp.id,
            goalWp.id,
            basementUnlocked,
            this.waypoints,
            temporarilyLockedDoors,
          );
        }
        this.followPath(chaseSpeed, safeDt, colliders, openDoors, temporarilyLockedDoors, lockedDoorIds);
      }
    } else if (this.state === 'investigate') {
      this.stateTimer -= safeDt;
      if (this.stateTimer <= 0) {
        this.state = 'patrol';
        this.path = [];
        this.pauseTimer = this.rules.postEscapeRecoveryPauseSec * 0.5;
      } else if (this.path.length > 0) {
        const arrived = this.followPath(
          investigateSpeed,
          safeDt,
          colliders,
          openDoors,
          temporarilyLockedDoors,
          lockedDoorIds,
        );
        if (arrived) {
          this.pauseTimer = 1.4 / Math.max(0.75, speedMult);
          this.state = 'search';
          this.stateTimer = Math.max(2.4, this.rules.searchDurationSec * 0.55);
        }
      } else {
        const dist = Math.hypot(this.lastKnownX - this.x, this.lastKnownZ - this.z);
        if (dist > 0.65) {
          this.moveToward(
            this.lastKnownX,
            this.lastKnownZ,
            investigateSpeed,
            safeDt,
            colliders,
            openDoors,
            temporarilyLockedDoors,
            lockedDoorIds,
          );
        } else {
          this.pauseTimer = 1.4 / Math.max(0.75, speedMult);
          this.state = 'search';
          this.stateTimer = Math.max(2.4, this.rules.searchDurationSec * 0.55);
        }
      }
    } else if (this.state === 'search') {
      this.stateTimer -= safeDt;
      if (this.stateTimer <= 0) {
        // Lost track of player -> return to patrol with difficulty-scaled recovery pause
        this.targetPlayerId = null;
        this.state = 'patrol';
        this.path = [];
        this.pauseTimer = this.rules.postEscapeRecoveryPauseSec;
      } else {
        if (this.path.length === 0) {
          // Pick an adjacent waypoint near last known area to sweep
          const near = findNearestWaypoint(this.x, this.y, this.z, this.waypoints);
          const candidates = near.neighbors.filter((nid) => {
            if (
              !basementUnlocked &&
              (((near.id === 'sc_2' || near.id === 'sc_east') && nid === 'stair_top') ||
                (near.id === 'stair_top' && (nid === 'sc_2' || nid === 'sc_east')))
            ) {
              return false;
            }
            const edgeDoor = near.doorEdges?.[nid];
            if (edgeDoor && temporarilyLockedDoors?.has(edgeDoor)) return false;
            return true;
          });
          if (candidates.length > 0) {
            const pick = candidates[Math.floor(this.rand() * candidates.length)];
            this.path = [pick];
          }
        }
        const arrived = this.followPath(
          searchSpeed,
          safeDt,
          colliders,
          openDoors,
          temporarilyLockedDoors,
          lockedDoorIds,
        );
        if (arrived) {
          this.pauseTimer = 1.15 / Math.max(0.75, speedMult);
        }
      }
    } else {
      // DYNAMIC PATROL ROUTES across hospital corridors & wings
      if (this.path.length === 0) {
        const current =
          this.waypointMap.get(this.currentWaypointId) ??
          findNearestWaypoint(this.x, this.y, this.z, this.waypoints);
        // Pick a dynamic distant patrol destination across accessible hospital nodes
        const accessible = this.waypoints.filter((wp) => {
          if (wp.id === current.id || wp.id === this.prevWaypointId) return false;
          if (!basementUnlocked && wp.y < -1.0) return false;
          return true;
        });

        if (accessible.length > 0) {
          const targetWp = accessible[Math.floor(this.rand() * accessible.length)];
          const fullRoute = findWaypointPath(
            current.id,
            targetWp.id,
            basementUnlocked,
            this.waypoints,
            temporarilyLockedDoors,
          );
          const routeSteps = fullRoute.length > 1 ? fullRoute.slice(1) : [targetWp.id];
          this.prevWaypointId = current.id;
          this.path = routeSteps;
        }
      }
      const arrived = this.followPath(
        patrolSpeed,
        safeDt,
        colliders,
        openDoors,
        temporarilyLockedDoors,
        lockedDoorIds,
      );
      if (arrived && this.rand() < 0.35) {
        this.pauseTimer = (0.65 + this.rand() * 1.1) / Math.max(0.8, speedMult);
      }
    }

    return { caughtPlayerId: null };
  }

  private enterSearchState(
    basementUnlocked: boolean,
    durationScale = 1.0,
    blockedDoors?: Set<string>,
  ): void {
    this.state = 'search';
    this.stateTimer = this.rules.searchDurationSec * durationScale;
    this.targetPlayerId = null;
    const startWp = findNearestWaypoint(this.x, this.y, this.z, this.waypoints);
    const goalWp = findNearestWaypoint(this.lastKnownX, this.lastKnownY, this.lastKnownZ, this.waypoints);
    this.path = findWaypointPath(startWp.id, goalWp.id, basementUnlocked, this.waypoints, blockedDoors);
  }

  private selectBestVisibleTarget(
    survivors: TargetableSurvivor[],
    colliders: AABB2D[],
    openDoors: Set<string>,
    claimedTargets: Map<string, number>,
  ): TargetableSurvivor | null {
    let best: TargetableSurvivor | null = null;
    let bestScore = Infinity;

    for (const s of survivors) {
      if (!s.alive || s.isGhost || s.isHiding) continue;
      if (Math.abs(s.y - this.y) > 1.7) continue;

      const dx = s.x - this.x;
      const dz = s.z - this.z;
      const dist = Math.hypot(dx, dz);

      // Flashlight increases visibility range; crouching reduces visibility range; scaled by difficulty
      const baseRange = (s.flashlightOn ? 14.5 : s.isCrouching ? 7.5 : 11.2) * this.rules.detectionRangeMultiplier;
      if (dist > baseRange) continue;

      // Check field of view (scaled cone in front, or 360deg close-range awareness)
      const angleToPlayer = Math.atan2(dx, dz);
      const yawDiff = Math.abs(normalizeAngle(angleToPlayer - this.yaw));
      const inCone =
        dist <= this.rules.closeAwarenessDist ||
        yawDiff <= this.rules.fovConeRadians ||
        this.targetPlayerId === s.id;
      if (!inCone) continue;

      if (!hasLineOfSight(this.x, this.y, this.z, s.x, s.y, s.z, colliders, openDoors)) {
        continue;
      }

      // Dynamic multi-instance target selection:
      // Spread instances across targets; on higher targetSelectionAggression, prioritize exposed/lit & closer prey
      const claimCount = claimedTargets.get(s.id) ?? 0;
      const isAlreadyMyTarget = this.targetPlayerId === s.id;
      const stickiness = isAlreadyMyTarget ? -(1.9 / this.rules.targetSelectionAggression) : 0;
      const spreadPenalty = isAlreadyMyTarget ? 0 : claimCount * (7.5 / Math.sqrt(this.rules.targetSelectionAggression));
      const exposureBonus =
        this.rules.targetSelectionAggression > 1.15 && s.flashlightOn
          ? -1.6
          : this.rules.targetSelectionAggression > 1.15 && !s.isCrouching
            ? -0.6
            : 0;
      const score = dist + stickiness + spreadPenalty + exposureBonus;

      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }

    return best;
  }

  private followPath(
    moveSpeed: number,
    dt: number,
    colliders: AABB2D[],
    openDoors: Set<string>,
    blockedDoors?: Set<string>,
    lockedDoorIds?: Set<string>,
  ): boolean {
    if (this.path.length === 0) return true;
    const wp = this.waypointMap.get(this.path[0]);
    if (!wp) {
      this.path.shift();
      return this.path.length === 0;
    }

    const dist = Math.hypot(wp.x - this.x, wp.z - this.z);
    if (dist < 0.45) {
      this.currentWaypointId = wp.id;
      this.path.shift();
      return this.path.length === 0;
    }

    this.moveToward(wp.x, wp.z, moveSpeed, dt, colliders, openDoors, blockedDoors, lockedDoorIds);
    return false;
  }

  private moveToward(
    tx: number,
    tz: number,
    moveSpeed: number,
    dt: number,
    colliders: AABB2D[],
    openDoors: Set<string>,
    blockedDoors?: Set<string>,
    lockedDoorIds?: Set<string>,
  ): void {
    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) {
      this.speed = 0;
      return;
    }

    const step = Math.min(dist, moveSpeed * dt);
    const nx = this.x + (dx / dist) * step;
    const nz = this.z + (dz / dist) * step;

    // Resolve against walls (ignore unlocked doors since THE PATIENT pushes through hospital corridors,
    // while strictly respecting all dynamically locked and temporarily sealed containment doors)
    const allPassableDoors = new Set<string>(openDoors);
    for (const box of colliders) {
      if (!box.doorId) continue;
      const isLocked = lockedDoorIds
        ? lockedDoorIds.has(box.doorId)
        : box.doorId === 'door_basement' || box.doorId === 'door_storage_b';
      if (!isLocked && !blockedDoors?.has(box.doorId)) {
        allPassableDoors.add(box.doorId);
      }
    }

    const res = resolvePlayerCollision(nx, nz, this.y, PATIENT_RADIUS, colliders, allPassableDoors);
    const actualMoved = Math.hypot(res.x - this.x, res.z - this.z);
    this.x = res.x;
    this.z = res.z;

    const targetY = groundHeightAt(this.x, this.z, this.y);
    this.y += (targetY - this.y) * (1 - Math.exp(-14 * dt));

    // Smooth yaw turn toward movement direction (+Z is yaw = 0 for character models)
    const desiredYaw = Math.atan2(dx, dz);
    const deltaYaw = normalizeAngle(desiredYaw - this.yaw);
    this.yaw += deltaYaw * (1 - Math.exp(-10 * dt));

    this.speed = dt > 0 ? actualMoved / dt : 0;
    this.animPhase += actualMoved * (this.state === 'chase' ? 3.2 : 2.3);
  }

  public toNetworkState(): NetworkPatientState {
    return {
      id: this.id,
      x: Number(this.x.toFixed(3)),
      y: Number(this.y.toFixed(3)),
      z: Number(this.z.toFixed(3)),
      yaw: Number(this.yaw.toFixed(3)),
      state: this.state,
      speed: Number(this.speed.toFixed(2)),
      animPhase: Number(this.animPhase.toFixed(3)),
      targetPlayerId: this.targetPlayerId,
    };
  }
}
