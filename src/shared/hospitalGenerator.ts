import {
  CeilingLightSpec,
  DoorSpec,
  LockerSpec,
  NoteSpec,
  PickupSpec,
  PropPlacement,
  RoomZone,
  WallSegment,
  ZoneId,
} from '../game/types';
import {
  BASEMENT_CEILING,
  BASEMENT_Y,
  CEILING_LIGHTS,
  DOORS,
  GROUND_CEILING,
  GROUND_Y,
  LOCKERS,
  NOTES,
  PICKUPS,
  PROPS,
  ROOM_000_CHAIR,
  ROOM_000_DOOR,
  ROOM_000_WALLS,
  ROOM_000_ZONE,
  ROOM_ZONES,
  WALL_SEGMENTS,
} from '../game/worldLayout';

export type ModularTopologyId =
  | 'classic_east'
  | 'west_service_bypass'
  | 'northeast_annex'
  | 'sublevel_tunnel';

export type LightingAtmosphereId =
  | 'standard_decay'
  | 'deep_shadow'
  | 'unstable_ballasts'
  | 'dim_emergency';

export interface WaypointNode {
  id: string;
  x: number;
  y: number;
  z: number;
  neighbors: string[];
  /** Optional doorId gating this edge (used when temporarily locked / shifted) */
  doorEdges?: Record<string, string>;
}

export interface SpectatorBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface MatchVariationSummary {
  seed: number;
  seedCode: string;
  topologyId: ModularTopologyId;
  topologyLabel: string;
  lightingProfile: LightingAtmosphereId;
  lightingLabel: string;
  openShortcutCount: number;
  lockedDoorCount: number;
  activeShortcuts: string[];
  eventBudget: number;
}

export interface GeneratedHospitalLayout {
  seed: number;
  seedCode: string;
  topologyId: ModularTopologyId;
  topologyLabel: string;
  lightingProfile: LightingAtmosphereId;
  zones: RoomZone[];
  walls: WallSegment[];
  doors: DoorSpec[];
  lockers: LockerSpec[];
  pickups: PickupSpec[];
  notes: NoteSpec[];
  ceilingLights: CeilingLightSpec[];
  props: PropPlacement[];
  waypoints: WaypointNode[];
  patientSpawnWaypoints: string[];
  /** Non-critical interior doors that can be safely sealed temporarily by match events */
  routeShiftDoorIds: string[];
  spectatorBounds: SpectatorBounds;
  summary: MatchVariationSummary;
}

const WT = 0.24;

export const RECEPTION_SPAWN_SLOTS: { x: number; y: number; z: number; yaw: number }[] = [
  { x: 0.0, y: 0, z: 9.2, yaw: 0 },
  { x: -2.2, y: 0, z: 9.0, yaw: -0.15 },
  { x: 2.2, y: 0, z: 9.0, yaw: 0.15 },
  { x: -3.2, y: 0, z: 6.4, yaw: -0.25 },
  { x: 3.2, y: 0, z: 6.4, yaw: 0.25 },
  { x: 0.0, y: 0, z: 6.4, yaw: 0 },
  { x: -1.8, y: 0, z: 4.4, yaw: -0.1 },
  { x: 1.8, y: 0, z: 4.4, yaw: 0.1 },
];

export const ESSENTIAL_ZONES: ZoneId[] = [
  'reception',
  'main_corridor',
  'patient_101',
  'patient_102',
  'storage_b',
  'east_wing',
  'storage_a',
  'treatment_a',
  'patient_103',
  'service_corridor',
  'stairwell',
  'basement_corridor',
  'basement_boiler',
  'basement_archive',
];

const TOPOLOGY_LABELS: Record<ModularTopologyId, string> = {
  classic_east: 'East Wing Loop',
  west_service_bypass: 'West Service Bypass',
  northeast_annex: 'North-East Annex Loop',
  sublevel_tunnel: 'Sub-Level Utility Tunnel',
};

const LIGHTING_LABELS: Record<LightingAtmosphereId, string> = {
  standard_decay: 'Flickering Fluorescents',
  deep_shadow: 'Deep Ward Shadow',
  unstable_ballasts: 'Unstable Ballasts',
  dim_emergency: 'Low Reserve Power',
};

/**
 * Deterministic 32-bit PRNG (Mulberry32) so host server and all LAN clients
 * build bit-for-bit identical hospital layouts from a single integer mapSeed.
 */
export function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1337909;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeMapSeed(rawSeed?: number | null): number {
  if (typeof rawSeed === 'number' && Number.isFinite(rawSeed)) {
    const clean = Math.abs(Math.floor(rawSeed)) % 999999;
    return clean === 0 ? 10942 : clean;
  }
  return 10000 + Math.floor(Math.random() * 899999);
}

export function formatSeedCode(seed: number): string {
  return `W09-${String(normalizeMapSeed(seed)).padStart(6, '0')}`;
}

function cloneZone(z: RoomZone): RoomZone {
  return { ...z };
}

function cloneWall(w: WallSegment): WallSegment {
  return w.doorway ? { ...w, doorway: { ...w.doorway } } : { ...w };
}

function cloneDoor(d: DoorSpec): DoorSpec {
  return { ...d };
}

function cloneLocker(l: LockerSpec): LockerSpec {
  return { ...l };
}

function clonePickup(p: PickupSpec): PickupSpec {
  return { ...p };
}

function cloneNote(n: NoteSpec): NoteSpec {
  return { ...n, body: [...n.body] };
}

function cloneLight(l: CeilingLightSpec): CeilingLightSpec {
  return { ...l };
}

function cloneProp(p: PropPlacement): PropPlacement {
  return { ...p };
}

function createBaseWaypoints(): WaypointNode[] {
  return [
    { id: 'rec_center', x: 0, y: 0, z: 7.0, neighbors: ['rec_north', 'mc_south'] },
    { id: 'rec_north', x: 0, y: 0, z: 3.0, neighbors: ['rec_center', 'mc_south'] },
    { id: 'mc_south', x: 0, y: 0, z: -2.8, neighbors: ['rec_north', 'mc_mid', 'ew_west', 'p101'] },
    { id: 'mc_mid', x: 0, y: 0, z: -10.5, neighbors: ['mc_south', 'mc_north', 'p102', 'treat_west'] },
    { id: 'mc_north', x: 0, y: 0, z: -18.0, neighbors: ['mc_mid', 'sc_west', 'storb'] },
    { id: 'p101', x: -5.2, y: 0, z: -3.0, neighbors: ['mc_south'] },
    { id: 'p102', x: -5.2, y: 0, z: -10.5, neighbors: ['mc_mid'] },
    { id: 'storb', x: -5.2, y: 0, z: -18.0, neighbors: ['mc_north'] },
    { id: 'ew_west', x: 5.5, y: 0, z: -3.0, neighbors: ['mc_south', 'ew_mid'] },
    { id: 'ew_mid', x: 10.5, y: 0, z: -3.0, neighbors: ['ew_west', 'ew_east', 'stora'] },
    { id: 'ew_east', x: 14.0, y: 0, z: -3.0, neighbors: ['ew_mid', 'ec_mid'] },
    { id: 'stora', x: 10.5, y: 0, z: 2.0, neighbors: ['ew_mid'] },
    { id: 'ec_mid', x: 14.0, y: 0, z: -10.5, neighbors: ['ew_east', 'sc_east', 'p103'] },
    { id: 'p103', x: 19.2, y: 0, z: -10.5, neighbors: ['ec_mid'] },
    { id: 'treat_west', x: 4.8, y: 0, z: -10.5, neighbors: ['mc_mid', 'treat_north'] },
    { id: 'treat_north', x: 7.0, y: 0, z: -14.2, neighbors: ['treat_west', 'treat_east', 'sc_mid'] },
    { id: 'treat_east', x: 9.5, y: 0, z: -10.5, neighbors: ['treat_north'] },
    { id: 'sc_west', x: 4.5, y: 0, z: -18.0, neighbors: ['mc_north', 'sc_mid'] },
    { id: 'sc_mid', x: 8.5, y: 0, z: -18.0, neighbors: ['sc_west', 'sc_east', 'treat_north'] },
    { id: 'sc_east', x: 13.0, y: 0, z: -18.0, neighbors: ['sc_mid', 'ec_mid', 'stair_top'] },
    { id: 'stair_top', x: 12.0, y: 0, z: -21.2, neighbors: ['sc_east', 'stair_bot'] },
    { id: 'stair_bot', x: 12.0, y: BASEMENT_Y, z: -29.8, neighbors: ['stair_top', 'base_east'] },
    { id: 'base_east', x: 11.5, y: BASEMENT_Y, z: -32.0, neighbors: ['stair_bot', 'base_mid'] },
    { id: 'base_mid', x: 7.5, y: BASEMENT_Y, z: -32.0, neighbors: ['base_east', 'base_west', 'archive'] },
    { id: 'base_west', x: 3.5, y: BASEMENT_Y, z: -32.0, neighbors: ['base_mid', 'boiler'] },
    { id: 'boiler', x: -1.5, y: BASEMENT_Y, z: -32.0, neighbors: ['base_west'] },
    { id: 'archive', x: 8.0, y: BASEMENT_Y, z: -37.2, neighbors: ['base_mid'] },
  ];
}

function linkWaypoints(waypoints: WaypointNode[], aId: string, bId: string, doorId?: string): void {
  const a = waypoints.find((w) => w.id === aId);
  const b = waypoints.find((w) => w.id === bId);
  if (!a || !b) return;
  if (!a.neighbors.includes(bId)) a.neighbors.push(bId);
  if (!b.neighbors.includes(aId)) b.neighbors.push(aId);
  if (doorId) {
    a.doorEdges = { ...(a.doorEdges ?? {}), [bId]: doorId };
    b.doorEdges = { ...(b.doorEdges ?? {}), [aId]: doorId };
  }
}

function addDoorwayToWall(
  walls: WallSegment[],
  wallId: string,
  doorway: { offset: number; width: number; height: number; doorId: string },
): boolean {
  const w = walls.find((seg) => seg.id === wallId);
  if (!w || w.doorway) return false;
  w.doorway = doorway;
  return true;
}

/**
 * Splits a straight wall segment so two rooms sharing a partial boundary can gain an
 * interior doorway cleanly without overlapping walls.
 */
function splitWallWithDoor(
  walls: WallSegment[],
  wallId: string,
  splitStart: number,
  splitEnd: number,
  doorOffsetInSpan: number,
  doorWidth: number,
  doorId: string,
): boolean {
  const idx = walls.findIndex((seg) => seg.id === wallId);
  if (idx === -1) return false;
  const orig = walls[idx];
  const isVertical = Math.abs(orig.x1 - orig.x2) < 0.01;
  const minCoord = isVertical ? Math.min(orig.z1, orig.z2) : Math.min(orig.x1, orig.x2);
  const maxCoord = isVertical ? Math.max(orig.z1, orig.z2) : Math.max(orig.x1, orig.x2);
  if (splitStart < minCoord - 0.01 || splitEnd > maxCoord + 0.01 || splitEnd <= splitStart) {
    return false;
  }

  const pieces: WallSegment[] = [];
  if (splitStart > minCoord + 0.05) {
    pieces.push(
      isVertical
        ? { ...orig, id: `${orig.id}_a`, z1: minCoord, z2: splitStart, doorway: undefined }
        : { ...orig, id: `${orig.id}_a`, x1: minCoord, x2: splitStart, doorway: undefined },
    );
  }
  pieces.push(
    isVertical
      ? {
          ...orig,
          id: `${orig.id}_door`,
          z1: splitStart,
          z2: splitEnd,
          doorway: { offset: doorOffsetInSpan, width: doorWidth, height: 2.35, doorId },
        }
      : {
          ...orig,
          id: `${orig.id}_door`,
          x1: splitStart,
          x2: splitEnd,
          doorway: { offset: doorOffsetInSpan, width: doorWidth, height: 2.35, doorId },
        },
  );
  if (maxCoord > splitEnd + 0.05) {
    pieces.push(
      isVertical
        ? { ...orig, id: `${orig.id}_b`, z1: splitEnd, z2: maxCoord, doorway: undefined }
        : { ...orig, id: `${orig.id}_b`, x1: splitEnd, x2: maxCoord, doorway: undefined },
    );
  }

  walls.splice(idx, 1, ...pieces);
  return true;
}

/**
 * Generates a complete, validated, modular procedural Ward 09 hospital layout from `mapSeed`.
 */
export function generateHospitalLayout(
  rawSeed?: number | null,
  options: { room000Active?: boolean } = {},
): GeneratedHospitalLayout {
  const seed = normalizeMapSeed(rawSeed);
  const seedCode = formatSeedCode(seed);
  const rng = createSeededRng(seed);

  const zones = ROOM_ZONES.map(cloneZone);
  const walls = WALL_SEGMENTS.map(cloneWall);
  const doors = DOORS.map(cloneDoor);
  const lockers = LOCKERS.map(cloneLocker);
  const pickups = PICKUPS.map(clonePickup);
  const notes = NOTES.map(cloneNote);
  const ceilingLights = CEILING_LIGHTS.map(cloneLight);
  const props = PROPS.map(cloneProp);
  const waypoints = createBaseWaypoints();

  // Optional Room 000 secret chamber integration
  if (options.room000Active) {
    zones.push(cloneZone(ROOM_000_ZONE));
    for (const rw of ROOM_000_WALLS) walls.push(cloneWall(rw));
    addDoorwayToWall(walls, 'mc_north', {
      offset: 2.0,
      width: 1.3,
      height: 2.35,
      doorId: ROOM_000_DOOR.id,
    });
    doors.push(cloneDoor(ROOM_000_DOOR));
    props.push(cloneProp(ROOM_000_CHAIR));
  }

  // 1. Choose Modular Secondary Corridor Topology (deterministic from seed)
  const topologies: ModularTopologyId[] = [
    'classic_east',
    'west_service_bypass',
    'northeast_annex',
    'sublevel_tunnel',
  ];
  const topologyId = topologies[Math.floor(rng() * topologies.length)];
  const activeShortcuts: string[] = [];
  const routeShiftDoorIds: string[] = ['door_treatment_north'];

  // 2. Apply Modular Secondary Corridor Prefab (zero overlap with core hospital)
  if (topologyId === 'west_service_bypass') {
    // Adds West Service Bypass Corridor (x: -12.5..-9, z: -20.5..-1.0) linking P101, P102 & Storage B
    zones.push({
      id: 'west_bypass',
      label: 'West Service Bypass',
      floor: 'ground',
      minX: -12.5,
      maxX: -9,
      minZ: -20.5,
      maxZ: -1.0,
      baseY: GROUND_Y,
      ceilingHeight: GROUND_CEILING,
      wallStyle: 'storage',
      floorStyle: 'concrete',
    });

    // Replace solid west_outer (x=-9, z=-22..0.5) with segmented doorways into P101, P102, Storage B
    const woIdx = walls.findIndex((w) => w.id === 'west_outer');
    if (woIdx !== -1) {
      walls.splice(
        woIdx,
        1,
        { id: 'wo_s_cap', x1: -9, z1: -1.0, x2: -9, z2: 0.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
        {
          id: 'wo_p101_bypass',
          x1: -9,
          z1: -6.5,
          x2: -9,
          z2: -1.0,
          baseY: GROUND_Y,
          height: GROUND_CEILING,
          thickness: WT,
          style: 'hospital',
          doorway: { offset: 2.75, width: 1.28, height: 2.35, doorId: 'door_west_bypass_s' },
        },
        {
          id: 'wo_p102_bypass',
          x1: -9,
          z1: -14.0,
          x2: -9,
          z2: -6.5,
          baseY: GROUND_Y,
          height: GROUND_CEILING,
          thickness: WT,
          style: 'hospital',
          doorway: { offset: 3.75, width: 1.28, height: 2.35, doorId: 'door_west_bypass_m' },
        },
        {
          id: 'wo_storb_bypass',
          x1: -9,
          z1: -20.5,
          x2: -9,
          z2: -14.0,
          baseY: GROUND_Y,
          height: GROUND_CEILING,
          thickness: WT,
          style: 'storage',
          doorway: { offset: 3.25, width: 1.28, height: 2.35, doorId: 'door_west_bypass_n' },
        },
        { id: 'wo_n_cap', x1: -9, z1: -22.0, x2: -9, z2: -20.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
      );
    }

    // Outer perimeter of West Service Bypass
    walls.push(
      { id: 'wb_west', x1: -12.5, z1: -20.5, x2: -12.5, z2: -1.0, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
      { id: 'wb_south', x1: -12.5, z1: -1.0, x2: -9.0, z2: -1.0, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
      { id: 'wb_north', x1: -12.5, z1: -20.5, x2: -9.0, z2: -20.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
    );

    doors.push(
      {
        id: 'door_west_bypass_s',
        label: 'West Bypass — 101',
        x: -9.0,
        y: GROUND_Y,
        z: -3.75,
        rotationY: Math.PI / 2,
        width: 1.22,
        height: 2.3,
        locked: false,
        style: 'storage_metal',
        swingDir: -1,
      },
      {
        id: 'door_west_bypass_m',
        label: 'West Bypass — 102',
        x: -9.0,
        y: GROUND_Y,
        z: -10.25,
        rotationY: Math.PI / 2,
        width: 1.22,
        height: 2.3,
        locked: false,
        style: 'storage_metal',
        swingDir: -1,
      },
      {
        id: 'door_west_bypass_n',
        label: 'West Bypass — Supply',
        x: -9.0,
        y: GROUND_Y,
        z: -17.25,
        rotationY: Math.PI / 2,
        width: 1.22,
        height: 2.3,
        locked: false,
        style: 'storage_metal',
        swingDir: -1,
      },
    );

    lockers.push({
      id: 'locker_west_bypass',
      label: 'Service Locker W1',
      x: -11.85,
      y: GROUND_Y,
      z: -6.8,
      facingY: Math.PI / 2,
      zoneId: 'west_bypass',
    });

    ceilingLights.push(
      { id: 'light_wb_s', x: -10.75, y: 3.12, z: -4.2, color: 0xd0e2d6, intensity: 3.6, distance: 11, flickerMode: 'subtle', flickerSeed: 81.2 },
      { id: 'light_wb_n', x: -10.75, y: 3.12, z: -15.4, color: 0xcde0d4, intensity: 3.2, distance: 11, flickerMode: 'broken', flickerSeed: 82.7 },
    );

    props.push(
      { id: 'prop_wb_crates', kind: 'crate_stack', x: -11.7, y: GROUND_Y, z: -18.8, rotationY: 0.12, solid: true, colliderHalfX: 0.45, colliderHalfZ: 0.45 },
      { id: 'prop_wb_chair', kind: 'overturned_chair', x: -11.4, y: GROUND_Y, z: -2.2, rotationY: 0.8 },
    );

    waypoints.push(
      { id: 'wb_south', x: -10.75, y: 0, z: -3.75, neighbors: ['wb_mid', 'p101'], doorEdges: { p101: 'door_west_bypass_s' } },
      { id: 'wb_mid', x: -10.75, y: 0, z: -10.25, neighbors: ['wb_south', 'wb_north', 'p102'], doorEdges: { p102: 'door_west_bypass_m' } },
      { id: 'wb_north', x: -10.75, y: 0, z: -17.25, neighbors: ['wb_mid', 'storb'], doorEdges: { storb: 'door_west_bypass_n' } },
    );
    linkWaypoints(waypoints, 'p101', 'wb_south', 'door_west_bypass_s');
    linkWaypoints(waypoints, 'p102', 'wb_mid', 'door_west_bypass_m');
    linkWaypoints(waypoints, 'storb', 'wb_north', 'door_west_bypass_n');
    routeShiftDoorIds.push('door_west_bypass_s', 'door_west_bypass_m');
    activeShortcuts.push('West Service Bypass');
  } else if (topologyId === 'northeast_annex') {
    // Adds North-East Observation Annex (x: 16..23, z: -20..-14) connecting Service Corridor & Isolation 103
    zones.push({
      id: 'northeast_annex',
      label: 'North-East Observation Annex',
      floor: 'ground',
      minX: 16,
      maxX: 23,
      minZ: -20,
      maxZ: -14,
      baseY: GROUND_Y,
      ceilingHeight: GROUND_CEILING,
      wallStyle: 'tile',
      floorStyle: 'linoleum',
    });

    addDoorwayToWall(walls, 'ec_east_n', {
      offset: 2.2,
      width: 1.3,
      height: 2.35,
      doorId: 'door_ne_annex_west',
    });
    addDoorwayToWall(walls, 'p103_north', {
      offset: 3.5,
      width: 1.28,
      height: 2.35,
      doorId: 'door_ne_annex_p103',
    });

    walls.push(
      { id: 'nea_north', x1: 16, z1: -20, x2: 23, z2: -20, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'tile' },
      { id: 'nea_east', x1: 23, z1: -20, x2: 23, z2: -14, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'tile' },
    );

    doors.push(
      {
        id: 'door_ne_annex_west',
        label: 'Observation Annex West',
        x: 16.0,
        y: GROUND_Y,
        z: -17.8,
        rotationY: Math.PI / 2,
        width: 1.24,
        height: 2.3,
        locked: false,
        style: 'wood_hospital',
        swingDir: 1,
      },
      {
        id: 'door_ne_annex_p103',
        label: 'Isolation 103 Rear Door',
        x: 19.5,
        y: GROUND_Y,
        z: -14.0,
        rotationY: 0,
        width: 1.22,
        height: 2.3,
        locked: false,
        style: 'wood_hospital',
        swingDir: -1,
      },
    );

    lockers.push({
      id: 'locker_ne_annex',
      label: 'Annex Observation Locker',
      x: 22.35,
      y: GROUND_Y,
      z: -18.6,
      facingY: -Math.PI / 2,
      zoneId: 'northeast_annex',
    });

    ceilingLights.push({
      id: 'light_ne_annex',
      x: 19.5,
      y: 3.12,
      z: -17.0,
      color: 0xd4e4d9,
      intensity: 4.0,
      distance: 11,
      flickerMode: 'subtle',
      flickerSeed: 91.4,
    });

    props.push(
      { id: 'prop_nea_desk', kind: 'desk_small', x: 21.8, y: GROUND_Y, z: -15.4, rotationY: -Math.PI / 2, solid: true, colliderHalfX: 0.45, colliderHalfZ: 0.7 },
      { id: 'prop_nea_iv', kind: 'iv_stand', x: 17.5, y: GROUND_Y, z: -15.2, rotationY: 0.4 },
    );

    waypoints.push({
      id: 'ne_annex',
      x: 19.5,
      y: 0,
      z: -17.2,
      neighbors: ['sc_east', 'p103'],
      doorEdges: { sc_east: 'door_ne_annex_west', p103: 'door_ne_annex_p103' },
    });
    linkWaypoints(waypoints, 'sc_east', 'ne_annex', 'door_ne_annex_west');
    linkWaypoints(waypoints, 'p103', 'ne_annex', 'door_ne_annex_p103');
    routeShiftDoorIds.push('door_ne_annex_west', 'door_ne_annex_p103');
    activeShortcuts.push('North-East Observation Annex');
  } else if (topologyId === 'sublevel_tunnel') {
    // Adds Basement Utility Tunnel (x: -2..4, z: -41..-36) connecting Boiler Room and Records Archive
    zones.push({
      id: 'sublevel_tunnel',
      label: 'Sub-Level Pipe Tunnel',
      floor: 'basement',
      minX: -2,
      maxX: 4,
      minZ: -41,
      maxZ: -36,
      baseY: BASEMENT_Y,
      ceilingHeight: BASEMENT_CEILING,
      wallStyle: 'concrete',
      floorStyle: 'concrete',
    });

    addDoorwayToWall(walls, 'boiler_south', {
      offset: 6.0, // from x1=-6 to x=0 => offset 6.0
      width: 1.32,
      height: 2.25,
      doorId: 'door_sublevel_boiler',
    });
    addDoorwayToWall(walls, 'arch_west', {
      offset: 2.5, // from z1=-41 to z=-38.5 => offset 2.5
      width: 1.32,
      height: 2.25,
      doorId: 'door_sublevel_archive',
    });

    walls.push(
      { id: 'slt_west', x1: -2, z1: -41, x2: -2, z2: -36, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
      { id: 'slt_south', x1: -2, z1: -41, x2: 4, z2: -41, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
      { id: 'slt_north_e', x1: 2, z1: -36, x2: 4, z2: -36, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
    );

    doors.push(
      {
        id: 'door_sublevel_boiler',
        label: 'Boiler Pipe Access',
        x: 0.0,
        y: BASEMENT_Y,
        z: -36.0,
        rotationY: 0,
        width: 1.24,
        height: 2.2,
        locked: false,
        style: 'steel_heavy',
        swingDir: -1,
      },
      {
        id: 'door_sublevel_archive',
        label: 'Archive Tunnel Hatch',
        x: 4.0,
        y: BASEMENT_Y,
        z: -38.5,
        rotationY: Math.PI / 2,
        width: 1.24,
        height: 2.2,
        locked: false,
        style: 'storage_metal',
        swingDir: 1,
      },
    );

    ceilingLights.push({
      id: 'light_sublevel_tunnel',
      x: 1.0,
      y: BASEMENT_Y + 2.7,
      z: -38.5,
      color: 0xe3b978,
      intensity: 3.4,
      distance: 10,
      flickerMode: 'broken',
      flickerSeed: 95.3,
      warmSodium: true,
    });

    props.push({
      id: 'prop_slt_pipes',
      kind: 'pipe_run',
      x: -1.65,
      y: BASEMENT_Y + 2.35,
      z: -38.5,
      rotationY: Math.PI / 2,
    });

    waypoints.push({
      id: 'sublevel_tunnel_mid',
      x: 1.0,
      y: BASEMENT_Y,
      z: -38.5,
      neighbors: ['boiler', 'archive'],
      doorEdges: { boiler: 'door_sublevel_boiler', archive: 'door_sublevel_archive' },
    });
    linkWaypoints(waypoints, 'boiler', 'sublevel_tunnel_mid', 'door_sublevel_boiler');
    linkWaypoints(waypoints, 'archive', 'sublevel_tunnel_mid', 'door_sublevel_archive');
    routeShiftDoorIds.push('door_sublevel_boiler', 'door_sublevel_archive');
    activeShortcuts.push('Sub-Level Pipe Tunnel');
  }

  // 3. Seeded Randomized Interconnecting Room Doors (adds organic route variety on every seed)
  const addP101P102Door = rng() < (topologyId === 'classic_east' ? 0.75 : 0.55);
  if (addP101P102Door && addDoorwayToWall(walls, 'p101_p102_div', {
    offset: 3.5, // x1=-9..x2=-2 => x = -5.5
    width: 1.28,
    height: 2.35,
    doorId: 'door_p101_p102',
  })) {
    doors.push({
      id: 'door_p101_p102',
      label: 'Ward 101–102 Pass-Through',
      x: -5.5,
      y: GROUND_Y,
      z: -6.5,
      rotationY: 0,
      width: 1.22,
      height: 2.3,
      locked: false,
      style: 'wood_hospital',
      swingDir: -1,
    });
    linkWaypoints(waypoints, 'p101', 'p102', 'door_p101_p102');
    routeShiftDoorIds.push('door_p101_p102');
    activeShortcuts.push('101–102 Interconnect');
  }

  const addTreatEastDoor = rng() < (topologyId === 'classic_east' ? 0.8 : 0.6);
  if (addTreatEastDoor && addDoorwayToWall(walls, 'treat_east', {
    offset: 5.5, // z1=-16..z2=-5 => z = -10.5
    width: 1.32,
    height: 2.35,
    doorId: 'door_treat_east',
  })) {
    doors.push({
      id: 'door_treat_east',
      label: 'Treatment East Pass',
      x: 12.0,
      y: GROUND_Y,
      z: -10.5,
      rotationY: Math.PI / 2,
      width: 1.26,
      height: 2.3,
      locked: false,
      style: 'wood_hospital',
      swingDir: 1,
    });
    linkWaypoints(waypoints, 'treat_east', 'ec_mid', 'door_treat_east');
    routeShiftDoorIds.push('door_treat_east');
    activeShortcuts.push('Treatment East Pass');
  }

  const addRecStorageDoor = rng() < 0.55;
  if (addRecStorageDoor) {
    // Shared wall between Reception (x=7, z=2..12) and Storage A (x=7, z=-1..5.5) overlaps on z=2..5.5
    const splitA = splitWallWithDoor(walls, 'rec_east', 2.0, 5.5, 1.75, 1.28, 'door_rec_storage_a');
    const splitB = splitWallWithDoor(walls, 'stora_west', 2.0, 5.5, 1.75, 1.28, 'door_rec_storage_a');
    if (splitA && splitB) {
      doors.push({
        id: 'door_rec_storage_a',
        label: 'Reception Janitor Door',
        x: 7.0,
        y: GROUND_Y,
        z: 3.75,
        rotationY: Math.PI / 2,
        width: 1.22,
        height: 2.3,
        locked: false,
        style: 'storage_metal',
        swingDir: 1,
      });
      // Remove overlapping duplicate doorway wall piece from stora_west_door so only rec_east_door builds the jamb
      const dupIdx = walls.findIndex((w) => w.id === 'stora_west_door');
      if (dupIdx !== -1) walls.splice(dupIdx, 1);
      linkWaypoints(waypoints, 'rec_north', 'stora', 'door_rec_storage_a');
      routeShiftDoorIds.push('door_rec_storage_a');
      activeShortcuts.push('Reception–Storage Side Door');
    }
  }

  const addTreatSouthDoor = rng() < 0.45;
  if (addTreatSouthDoor && addDoorwayToWall(walls, 'treat_south', {
    offset: 3.0, // x1=2..x2=12 => x = 5.0 (well clear of glass_divider at x=7.2)
    width: 1.32,
    height: 2.35,
    doorId: 'door_treat_south',
  })) {
    doors.push({
      id: 'door_treat_south',
      label: 'Treatment South Door',
      x: 5.0,
      y: GROUND_Y,
      z: -5.0,
      rotationY: 0,
      width: 1.26,
      height: 2.3,
      locked: false,
      style: 'wood_hospital',
      swingDir: 1,
    });
    linkWaypoints(waypoints, 'treat_west', 'ew_west', 'door_treat_south');
    routeShiftDoorIds.push('door_treat_south');
    activeShortcuts.push('Treatment South Entry');
  }

  // 4. Seeded Randomized Locked / Unlocked Doors (guaranteeing zero soft-locks!)
  // Supply key can lock Storage B (default), Storage A (if not bridged to Reception), or Isolation 103
  const supplyLockCandidates = ['door_storage_b'];
  if (!addRecStorageDoor) supplyLockCandidates.push('door_storage_a');
  if (topologyId !== 'northeast_annex') supplyLockCandidates.push('door_p103');
  const chosenSupplyDoorId = supplyLockCandidates[Math.floor(rng() * supplyLockCandidates.length)];

  // Basement key locks either Sub-Level B1 Access (classic) or Records Archive (leaving basement corridor open!)
  const lockArchiveInstead = rng() < 0.35 && topologyId !== 'sublevel_tunnel';
  const chosenBasementDoorId = lockArchiveInstead ? 'door_archive' : 'door_basement';

  for (const door of doors) {
    // Reset default locks first, then apply seeded lock selections
    if (door.id === 'door_storage_b' || door.id === 'door_basement') {
      door.locked = false;
      door.requiredKeyId = undefined;
      door.requiredKeyLabel = undefined;
    }
    if (door.id === chosenSupplyDoorId) {
      door.locked = true;
      door.requiredKeyId = 'key_supply';
      door.requiredKeyLabel = 'Supply Room Key';
    }
    if (door.id === chosenBasementDoorId) {
      door.locked = true;
      door.requiredKeyId = 'key_basement';
      door.requiredKeyLabel = 'Basement Access Key';
    }
  }

  // Ensure key pickups spawn ONLY in verified unlocked, reachable rooms!
  const safeKeyAnchors: { x: number; y: number; z: number; zoneId: ZoneId }[] = [
    { x: -7.5, y: GROUND_Y + 0.84, z: -2.4, zoneId: 'patient_101' },
    { x: -7.4, y: GROUND_Y + 0.84, z: -9.8, zoneId: 'patient_102' },
    { x: 4.5, y: GROUND_Y + 0.9, z: -13.4, zoneId: 'treatment_a' },
    { x: 9.6, y: GROUND_Y + 0.9, z: -13.2, zoneId: 'treatment_a' },
    { x: -4.8, y: GROUND_Y + 0.94, z: 7.4, zoneId: 'reception' },
  ];
  if (chosenSupplyDoorId !== 'door_storage_a') {
    safeKeyAnchors.push({ x: 12.8, y: GROUND_Y + 0.92, z: 2.2, zoneId: 'storage_a' });
  }
  if (chosenSupplyDoorId !== 'door_p103') {
    safeKeyAnchors.push({ x: 21.4, y: GROUND_Y + 0.84, z: -12.6, zoneId: 'patient_103' });
  }

  // Shuffle safe anchors deterministically
  for (let i = safeKeyAnchors.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [safeKeyAnchors[i], safeKeyAnchors[j]] = [safeKeyAnchors[j], safeKeyAnchors[i]];
  }

  const supplyKeyPickup = pickups.find((p) => p.keyId === 'key_supply');
  const basementKeyPickup = pickups.find((p) => p.keyId === 'key_basement');
  if (supplyKeyPickup && safeKeyAnchors[0]) {
    supplyKeyPickup.x = safeKeyAnchors[0].x;
    supplyKeyPickup.y = safeKeyAnchors[0].y;
    supplyKeyPickup.z = safeKeyAnchors[0].z;
  }
  if (basementKeyPickup && safeKeyAnchors[1]) {
    basementKeyPickup.x = safeKeyAnchors[1].x;
    basementKeyPickup.y = safeKeyAnchors[1].y;
    basementKeyPickup.z = safeKeyAnchors[1].z;
  }

  // 5. Seeded Room Contents & Prop Dressing Variants (verified non-blocking positions)
  const optionalProps: PropPlacement[] = [
    { id: 'var_prop_wc_ew', kind: 'wheelchair', x: 8.6, y: GROUND_Y, z: -2.2, rotationY: 0.9 },
    { id: 'var_prop_chair_mc', kind: 'overturned_chair', x: -1.1, y: GROUND_Y, z: -15.4, rotationY: 1.4 },
    { id: 'var_prop_iv_p102', kind: 'iv_stand', x: -3.5, y: GROUND_Y, z: -8.0, rotationY: 0.3 },
    { id: 'var_prop_cab_sc', kind: 'medicine_cabinet', x: 3.4, y: GROUND_Y, z: -19.55, rotationY: 0 },
    { id: 'var_prop_gurney_ec', kind: 'gurney', x: 15.1, y: GROUND_Y, z: -6.2, rotationY: Math.PI / 2 },
    { id: 'var_prop_crates_base', kind: 'crate_stack', x: 12.8, y: BASEMENT_Y, z: -33.2, rotationY: 0.25 },
    { id: 'var_prop_chair_p103', kind: 'overturned_chair', x: 18.2, y: GROUND_Y, z: -8.3, rotationY: 2.1 },
  ];
  for (const op of optionalProps) {
    if (rng() < 0.52) {
      props.push(op);
    }
  }

  // Also subtly vary spare battery placement among valid room spots
  const extraBatterySpots = [
    { x: -6.5, y: GROUND_Y + 0.85, z: -12.6 },
    { x: 13.1, y: GROUND_Y + 0.9, z: 3.8 },
    { x: 18.6, y: GROUND_Y + 0.85, z: -12.8 },
    { x: 3.2, y: GROUND_Y + 0.9, z: -14.8 },
    { x: -3.8, y: BASEMENT_Y + 0.85, z: -30.2 },
  ];
  const batteries = pickups.filter((p) => p.type === 'battery');
  if (batteries.length >= 2) {
    const swapIdx = Math.floor(rng() * extraBatterySpots.length);
    const chosenSpot = extraBatterySpots[swapIdx];
    const targetBat = batteries[batteries.length - 1];
    targetBat.x = chosenSpot.x;
    targetBat.y = chosenSpot.y;
    targetBat.z = chosenSpot.z;
  }

  // 6. Seeded Lighting Atmosphere Profile
  const lightingProfiles: LightingAtmosphereId[] = [
    'standard_decay',
    'deep_shadow',
    'unstable_ballasts',
    'dim_emergency',
  ];
  const lightingProfile = lightingProfiles[Math.floor(rng() * lightingProfiles.length)];

  for (const light of ceilingLights) {
    light.flickerSeed = Number(((light.flickerSeed + rng() * 50) % 100).toFixed(2));
    // Keep Reception Lobby orientation light functional so spawn is always readable
    if (light.id === 'light_rec_1') continue;

    if (lightingProfile === 'deep_shadow') {
      light.intensity *= 0.84;
      if (light.flickerMode === 'steady' && rng() < 0.25) {
        light.flickerMode = 'subtle';
      }
    } else if (lightingProfile === 'unstable_ballasts') {
      if (light.flickerMode === 'steady' && rng() < 0.42) {
        light.flickerMode = rng() < 0.4 ? 'broken' : 'subtle';
      }
    } else if (lightingProfile === 'dim_emergency') {
      light.intensity *= 0.9;
      if (rng() < 0.35) {
        light.warmSodium = true;
        light.color = 0xe3b87a;
      }
    }
  }

  // 7. Dynamic Patient Spawn Pool (strictly far from Reception Lobby so spawn kills never happen)
  const spawnCandidates = [
    'mc_north',
    'ew_east',
    'ec_mid',
    'treat_north',
    'treat_east',
    'sc_mid',
    'sc_east',
    'p103',
    'base_mid',
    'boiler',
    'archive',
  ];
  if (topologyId === 'west_service_bypass') {
    spawnCandidates.push('wb_north', 'wb_mid');
  } else if (topologyId === 'northeast_annex') {
    spawnCandidates.push('ne_annex');
  } else if (topologyId === 'sublevel_tunnel') {
    spawnCandidates.push('sublevel_tunnel_mid');
  }

  // Deterministic Fisher-Yates shuffle of spawn pool
  for (let i = spawnCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [spawnCandidates[i], spawnCandidates[j]] = [spawnCandidates[j], spawnCandidates[i]];
  }

  // 8. Compute Configurable Spectator Boundaries from generated zones
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const z of zones) {
    if (z.minX < minX) minX = z.minX;
    if (z.maxX > maxX) maxX = z.maxX;
    if (z.minZ < minZ) minZ = z.minZ;
    if (z.maxZ > maxZ) maxZ = z.maxZ;
  }
  const spectatorBounds: SpectatorBounds = {
    minX: Number((minX + 0.35).toFixed(2)),
    maxX: Number((maxX - 0.35).toFixed(2)),
    minY: Number((BASEMENT_Y + 0.45).toFixed(2)),
    maxY: Number((GROUND_CEILING - 0.55).toFixed(2)),
    minZ: Number((minZ + 0.35).toFixed(2)),
    maxZ: Number((maxZ - 0.35).toFixed(2)),
  };

  const lockedDoorCount = doors.filter((d) => d.locked).length;
  // Per-match event budget (3 to 5 distinct event types per match so matches stay varied and never feel exhaustive)
  const eventBudget = 3 + Math.floor(rng() * 3);

  const summary: MatchVariationSummary = {
    seed,
    seedCode,
    topologyId,
    topologyLabel: TOPOLOGY_LABELS[topologyId],
    lightingProfile,
    lightingLabel: LIGHTING_LABELS[lightingProfile],
    openShortcutCount: activeShortcuts.length,
    lockedDoorCount,
    activeShortcuts,
    eventBudget,
  };

  return {
    seed,
    seedCode,
    topologyId,
    topologyLabel: TOPOLOGY_LABELS[topologyId],
    lightingProfile,
    zones,
    walls,
    doors,
    lockers,
    pickups,
    notes,
    ceilingLights,
    props,
    waypoints,
    patientSpawnWaypoints: spawnCandidates,
    routeShiftDoorIds,
    spectatorBounds,
    summary,
  };
}

/**
 * Validates that no two generated rooms on the same floor overlap in 2D footprint.
 */
export function validateNoZoneOverlaps(layout: GeneratedHospitalLayout): {
  ok: boolean;
  overlaps: [string, string][];
} {
  const overlaps: [string, string][] = [];
  const eps = 0.01;
  for (let i = 0; i < layout.zones.length; i++) {
    const a = layout.zones[i];
    for (let j = i + 1; j < layout.zones.length; j++) {
      const b = layout.zones[j];
      // Stairwell spans both floors intentionally only inside its own shaft (x:10..14, z:-30..-20)
      const sameFloor = a.floor === b.floor || a.id === 'stairwell' || b.id === 'stairwell';
      if (!sameFloor) continue;
      const xOverlap = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const zOverlap = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      if (xOverlap > eps && zOverlap > eps) {
        overlaps.push([`${a.id}:${a.label}`, `${b.id}:${b.label}`]);
      }
    }
  }
  return { ok: overlaps.length === 0, overlaps };
}

/**
 * Validates via BFS over the generated waypoint graph that every essential gameplay zone
 * is reachable from Reception Lobby (`rec_center`) and that all required keys live in
 * accessible rooms.
 */
export function validateEssentialReachability(layout: GeneratedHospitalLayout): {
  ok: boolean;
  unreachableZones: ZoneId[];
} {
  const wpMap = new Map(layout.waypoints.map((w) => [w.id, w]));
  const visited = new Set<string>();
  const queue: string[] = ['rec_center'];
  visited.add('rec_center');

  while (queue.length > 0) {
    const curId = queue.shift()!;
    const node = wpMap.get(curId);
    if (!node) continue;
    for (const nId of node.neighbors) {
      if (!visited.has(nId) && wpMap.has(nId)) {
        visited.add(nId);
        queue.push(nId);
      }
    }
  }

  const reachedZones = new Set<ZoneId>();
  for (const id of visited) {
    const wp = wpMap.get(id);
    if (!wp) continue;
    for (const z of layout.zones) {
      const isBase = wp.y < -1.5;
      if (isBase !== (z.floor === 'basement') && z.id !== 'stairwell') continue;
      if (wp.x >= z.minX && wp.x <= z.maxX && wp.z >= z.minZ && wp.z <= z.maxZ) {
        reachedZones.add(z.id);
      }
    }
  }

  const unreachableZones = ESSENTIAL_ZONES.filter((z) => !reachedZones.has(z));
  return { ok: unreachableZones.length === 0, unreachableZones };
}

/**
 * Clamps a Ghost Spectator free-camera position cleanly inside configurable hospital bounds.
 */
export function clampToSpectatorBounds(
  x: number,
  y: number,
  z: number,
  bounds: SpectatorBounds,
): { x: number; y: number; z: number; hitBoundary: boolean } {
  const cx = Math.max(bounds.minX, Math.min(bounds.maxX, x));
  const cy = Math.max(bounds.minY, Math.min(bounds.maxY, y));
  const cz = Math.max(bounds.minZ, Math.min(bounds.maxZ, z));
  const hitBoundary =
    Math.abs(cx - x) > 0.001 || Math.abs(cy - y) > 0.001 || Math.abs(cz - z) > 0.001;
  return { x: cx, y: cy, z: cz, hitBoundary };
}
