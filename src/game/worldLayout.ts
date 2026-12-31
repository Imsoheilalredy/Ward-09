import {
  AABB2D,
  CeilingLightSpec,
  DoorSpec,
  LockerSpec,
  NoteSpec,
  PickupSpec,
  PropPlacement,
  RoomZone,
  StairwaySpec,
  WallSegment,
} from './types';

export const GROUND_Y = 0;
export const GROUND_CEILING = 3.2;
export const BASEMENT_Y = -3.4;
export const BASEMENT_CEILING = 2.8;

export const PLAYER_SPAWN = {
  x: 0,
  y: GROUND_Y,
  z: 9.2,
  /** yaw = 0 faces straight -Z down the Main Corridor */
  yaw: 0,
  pitch: -0.02,
};

export const STAIRWAY: StairwaySpec = {
  minX: 10,
  maxX: 14,
  minZ: -30,
  maxZ: -20,
  topZ: -20.6,
  bottomZ: -29.2,
  topY: GROUND_Y,
  bottomY: BASEMENT_Y,
};

export const ROOM_ZONES: RoomZone[] = [
  {
    id: 'reception',
    label: 'Reception Lobby',
    floor: 'ground',
    minX: -7,
    maxX: 7,
    minZ: 2,
    maxZ: 12,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'main_corridor',
    label: 'Main Corridor — Ward 09',
    floor: 'ground',
    minX: -2,
    maxX: 2,
    minZ: -22,
    maxZ: 2,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'patient_101',
    label: 'Patient Room 101',
    floor: 'ground',
    minX: -9,
    maxX: -2,
    minZ: -6.5,
    maxZ: 0.5,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'patient_102',
    label: 'Patient Room 102',
    floor: 'ground',
    minX: -9,
    maxX: -2,
    minZ: -14,
    maxZ: -6.5,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'storage_b',
    label: 'Restricted Supply B',
    floor: 'ground',
    minX: -9,
    maxX: -2,
    minZ: -22,
    maxZ: -14,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'storage',
    floorStyle: 'concrete',
  },
  {
    id: 'east_wing',
    label: 'East Wing Corridor',
    floor: 'ground',
    minX: 2,
    maxX: 16,
    minZ: -5,
    maxZ: -1,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'east_wing',
    label: 'East Wing Connector',
    floor: 'ground',
    minX: 12,
    maxX: 16,
    minZ: -16,
    maxZ: -5,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'storage_a',
    label: 'Janitor Storage A',
    floor: 'ground',
    minX: 7,
    maxX: 14,
    minZ: -1,
    maxZ: 5.5,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'storage',
    floorStyle: 'concrete',
  },
  {
    id: 'treatment_a',
    label: 'Treatment Suite 04',
    floor: 'ground',
    minX: 2,
    maxX: 12,
    minZ: -16,
    maxZ: -5,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'tile',
    floorStyle: 'linoleum',
  },
  {
    id: 'patient_103',
    label: 'Isolation Room 103',
    floor: 'ground',
    minX: 16,
    maxX: 23,
    minZ: -14,
    maxZ: -7,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'hospital',
    floorStyle: 'linoleum',
  },
  {
    id: 'service_corridor',
    label: 'North Service Corridor',
    floor: 'ground',
    minX: 2,
    maxX: 16,
    minZ: -20,
    maxZ: -16,
    baseY: GROUND_Y,
    ceilingHeight: GROUND_CEILING,
    wallStyle: 'storage',
    floorStyle: 'linoleum',
  },
  {
    id: 'stairwell',
    label: 'Sub-Level Stairwell',
    floor: 'basement',
    minX: 10,
    maxX: 14,
    minZ: -30,
    maxZ: -20,
    baseY: BASEMENT_Y,
    ceilingHeight: GROUND_CEILING + Math.abs(BASEMENT_Y),
    wallStyle: 'concrete',
    floorStyle: 'concrete',
  },
  {
    id: 'basement_corridor',
    label: 'Sub-Level B1 Corridor',
    floor: 'basement',
    minX: 2,
    maxX: 14,
    minZ: -34,
    maxZ: -30,
    baseY: BASEMENT_Y,
    ceilingHeight: BASEMENT_CEILING,
    wallStyle: 'concrete',
    floorStyle: 'concrete',
  },
  {
    id: 'basement_boiler',
    label: 'Basement Boiler Room',
    floor: 'basement',
    minX: -6,
    maxX: 2,
    minZ: -36,
    maxZ: -28,
    baseY: BASEMENT_Y,
    ceilingHeight: BASEMENT_CEILING,
    wallStyle: 'concrete',
    floorStyle: 'concrete',
  },
  {
    id: 'basement_archive',
    label: 'Sub-Level Records Archive',
    floor: 'basement',
    minX: 4,
    maxX: 12,
    minZ: -41,
    maxZ: -34,
    baseY: BASEMENT_Y,
    ceilingHeight: BASEMENT_CEILING,
    wallStyle: 'concrete',
    floorStyle: 'concrete',
  },
];

const WT = 0.24; // standard wall thickness

export const WALL_SEGMENTS: WallSegment[] = [
  // === RECEPTION LOBBY ===
  { id: 'rec_south', x1: -7, z1: 12, x2: 7, z2: 12, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'rec_west', x1: -7, z1: 2, x2: -7, z2: 12, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'rec_east', x1: 7, z1: 2, x2: 7, z2: 12, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'rec_north_w', x1: -7, z1: 2, x2: -2, z2: 2, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'rec_north_e', x1: 2, z1: 2, x2: 7, z2: 2, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },

  // === MAIN CORRIDOR WEST WALL (with doors to P101, P102, Storage B) ===
  { id: 'mc_west_gap0', x1: -2, z1: 0.5, x2: -2, z2: 2, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  {
    id: 'mc_west_p101',
    x1: -2,
    z1: -6.5,
    x2: -2,
    z2: 0.5,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'hospital',
    doorway: { offset: 3.5, width: 1.3, height: 2.35, doorId: 'door_p101' },
  },
  {
    id: 'mc_west_p102',
    x1: -2,
    z1: -14,
    x2: -2,
    z2: -6.5,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'hospital',
    doorway: { offset: 3.5, width: 1.3, height: 2.35, doorId: 'door_p102' },
  },
  {
    id: 'mc_west_storb',
    x1: -2,
    z1: -22,
    x2: -2,
    z2: -14,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'hospital',
    doorway: { offset: 4.0, width: 1.3, height: 2.35, doorId: 'door_storage_b' },
  },
  // Main Corridor North Dead-End Wall
  { id: 'mc_north', x1: -2, z1: -22, x2: 2, z2: -22, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },

  // === MAIN CORRIDOR EAST WALL ===
  { id: 'mc_east_s', x1: 2, z1: -1, x2: 2, z2: 2, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  // Open 4m passage at z = -5..-1 into East Wing
  {
    id: 'mc_east_treat',
    x1: 2,
    z1: -16,
    x2: 2,
    z2: -5,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'hospital',
    doorway: { offset: 5.5, width: 1.35, height: 2.35, doorId: 'door_treatment_a' },
  },
  // Open 4m passage at z = -20..-16 into Service Corridor
  { id: 'mc_east_n', x1: 2, z1: -22, x2: 2, z2: -20, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },

  // === WEST WING ROOMS OUTER & DIVIDING WALLS (P101, P102, Storage B) ===
  { id: 'west_outer', x1: -9, z1: -22, x2: -9, z2: 0.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'p101_south', x1: -9, z1: 0.5, x2: -2, z2: 0.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'p101_p102_div', x1: -9, z1: -6.5, x2: -2, z2: -6.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'p102_storb_div', x1: -9, z1: -14, x2: -2, z2: -14, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
  { id: 'storb_north', x1: -9, z1: -22, x2: -2, z2: -22, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },

  // === EAST WING & STORAGE A ===
  { id: 'ew_south_w', x1: 2, z1: -1, x2: 7, z2: -1, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  {
    id: 'ew_south_stora',
    x1: 7,
    z1: -1,
    x2: 14,
    z2: -1,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'hospital',
    doorway: { offset: 3.5, width: 1.3, height: 2.35, doorId: 'door_storage_a' },
  },
  { id: 'ew_south_e', x1: 14, z1: -1, x2: 16, z2: -1, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'stora_west', x1: 7, z1: -1, x2: 7, z2: 5.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
  { id: 'stora_east', x1: 14, z1: -1, x2: 14, z2: 5.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
  { id: 'stora_south', x1: 7, z1: 5.5, x2: 14, z2: 5.5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },

  // === TREATMENT SUITE A WALLS ===
  { id: 'treat_south', x1: 2, z1: -5, x2: 12, z2: -5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'tile' },
  { id: 'treat_east', x1: 12, z1: -16, x2: 12, z2: -5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'tile' },
  {
    id: 'treat_north',
    x1: 2,
    z1: -16,
    x2: 12,
    z2: -16,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'tile',
    doorway: { offset: 5.0, width: 1.35, height: 2.35, doorId: 'door_treatment_north' },
  },
  // Interior half-wall glass observation divider inside Treatment Suite A (leaves 2.6m walkthrough on North side)
  { id: 'treat_glass_div', x1: 7.2, z1: -12.5, x2: 7.2, z2: -5, baseY: GROUND_Y, height: GROUND_CEILING, thickness: 0.16, style: 'glass_divider' },

  // === EAST CONNECTOR & PATIENT ROOM 103 ===
  { id: 'ec_east_s', x1: 16, z1: -7, x2: 16, z2: -1, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  {
    id: 'ec_east_p103',
    x1: 16,
    z1: -14,
    x2: 16,
    z2: -7,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'hospital',
    doorway: { offset: 3.5, width: 1.3, height: 2.35, doorId: 'door_p103' },
  },
  { id: 'ec_east_n', x1: 16, z1: -20, x2: 16, z2: -14, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'p103_north', x1: 16, z1: -14, x2: 23, z2: -14, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'p103_south', x1: 16, z1: -7, x2: 23, z2: -7, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },
  { id: 'p103_east', x1: 23, z1: -14, x2: 23, z2: -7, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'hospital' },

  // === SERVICE CORRIDOR NORTH WALL (with locked Basement Steel Door) ===
  { id: 'sc_north_w', x1: 2, z1: -20, x2: 10, z2: -20, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },
  {
    id: 'sc_north_stair',
    x1: 10,
    z1: -20,
    x2: 14,
    z2: -20,
    baseY: GROUND_Y,
    height: GROUND_CEILING,
    thickness: WT,
    style: 'concrete',
    doorway: { offset: 2.0, width: 1.4, height: 2.35, doorId: 'door_basement' },
  },
  { id: 'sc_north_e', x1: 14, z1: -20, x2: 16, z2: -20, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'storage' },

  // === STAIRWELL SHAFT WALLS (Full height spanning basement to ground ceiling) ===
  { id: 'stair_west', x1: 10, z1: -30, x2: 10, z2: -20, baseY: BASEMENT_Y, height: GROUND_CEILING + Math.abs(BASEMENT_Y), thickness: WT, style: 'concrete' },
  { id: 'stair_east', x1: 14, z1: -30, x2: 14, z2: -20, baseY: BASEMENT_Y, height: GROUND_CEILING + Math.abs(BASEMENT_Y), thickness: WT, style: 'concrete' },

  // === SUB-LEVEL BASEMENT CORRIDOR ===
  { id: 'base_c_north_w', x1: 2, z1: -30, x2: 10, z2: -30, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  { id: 'base_c_east', x1: 14, z1: -34, x2: 14, z2: -30, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  { id: 'base_c_south_w', x1: 2, z1: -34, x2: 4, z2: -34, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  {
    id: 'base_c_south_arch',
    x1: 4,
    z1: -34,
    x2: 12,
    z2: -34,
    baseY: BASEMENT_Y,
    height: BASEMENT_CEILING,
    thickness: WT,
    style: 'concrete',
    doorway: { offset: 4.0, width: 1.35, height: 2.25, doorId: 'door_archive' },
  },
  { id: 'base_c_south_e', x1: 12, z1: -34, x2: 14, z2: -34, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },

  // === BASEMENT BOILER ROOM ===
  {
    id: 'boiler_east',
    x1: 2,
    z1: -36,
    x2: 2,
    z2: -28,
    baseY: BASEMENT_Y,
    height: BASEMENT_CEILING,
    thickness: WT,
    style: 'concrete',
    doorway: { offset: 4.0, width: 1.4, height: 2.25, doorId: 'door_boiler' },
  },
  { id: 'boiler_west', x1: -6, z1: -36, x2: -6, z2: -28, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  { id: 'boiler_north', x1: -6, z1: -28, x2: 2, z2: -28, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  { id: 'boiler_south', x1: -6, z1: -36, x2: 2, z2: -36, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },

  // === BASEMENT ARCHIVE ===
  { id: 'arch_west', x1: 4, z1: -41, x2: 4, z2: -34, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  { id: 'arch_east', x1: 12, z1: -41, x2: 12, z2: -34, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
  { id: 'arch_south', x1: 4, z1: -41, x2: 12, z2: -41, baseY: BASEMENT_Y, height: BASEMENT_CEILING, thickness: WT, style: 'concrete' },
];

// === RARE SECRET MAP VARIANT: ROOM 000 (North of Main Corridor z = -22..-27.6) ===
export const ROOM_000_ZONE: RoomZone = {
  id: 'room_000',
  label: 'Room 000',
  floor: 'ground',
  minX: -2.2,
  maxX: 2.2,
  minZ: -27.6,
  maxZ: -22.0,
  baseY: GROUND_Y,
  ceilingHeight: GROUND_CEILING,
  wallStyle: 'concrete',
  floorStyle: 'concrete',
};

export const ROOM_000_WALLS: WallSegment[] = [
  { id: 'r000_west', x1: -2.2, z1: -27.6, x2: -2.2, z2: -22.0, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'concrete' },
  { id: 'r000_east', x1: 2.2, z1: -27.6, x2: 2.2, z2: -22.0, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'concrete' },
  { id: 'r000_north', x1: -2.2, z1: -27.6, x2: 2.2, z2: -27.6, baseY: GROUND_Y, height: GROUND_CEILING, thickness: WT, style: 'concrete' },
];

export const ROOM_000_DOOR: DoorSpec = {
  id: 'door_room000',
  label: 'Room 000',
  x: 0,
  y: GROUND_Y,
  z: -22.0,
  rotationY: 0,
  width: 1.24,
  height: 2.3,
  locked: false,
  style: 'wood_hospital',
  swingDir: -1,
};

export const ROOM_000_CHAIR: PropPlacement = {
  id: 'prop_r000_chair',
  kind: 'chair',
  x: 0,
  y: GROUND_Y,
  z: -25.2,
  rotationY: 0,
  solid: true,
  colliderHalfX: 0.34,
  colliderHalfZ: 0.34,
};

export const DOORS: DoorSpec[] = [
  {
    id: 'door_p101',
    label: 'Patient Room 101',
    x: -2,
    y: GROUND_Y,
    z: -3.0,
    rotationY: Math.PI / 2,
    width: 1.24,
    height: 2.3,
    locked: false,
    style: 'wood_hospital',
    swingDir: 1,
  },
  {
    id: 'door_p102',
    label: 'Patient Room 102',
    x: -2,
    y: GROUND_Y,
    z: -10.5,
    rotationY: Math.PI / 2,
    width: 1.24,
    height: 2.3,
    locked: false,
    style: 'wood_hospital',
    swingDir: -1,
  },
  {
    id: 'door_storage_b',
    label: 'Restricted Supply B',
    x: -2,
    y: GROUND_Y,
    z: -18.0,
    rotationY: Math.PI / 2,
    width: 1.24,
    height: 2.3,
    locked: true,
    requiredKeyId: 'key_supply',
    requiredKeyLabel: 'Supply Room Key',
    style: 'storage_metal',
    swingDir: 1,
  },
  {
    id: 'door_treatment_a',
    label: 'Treatment Suite 04',
    x: 2,
    y: GROUND_Y,
    z: -10.5,
    rotationY: Math.PI / 2,
    width: 1.28,
    height: 2.3,
    locked: false,
    style: 'wood_hospital',
    swingDir: 1,
  },
  {
    id: 'door_treatment_north',
    label: 'Treatment North Exit',
    x: 7.0,
    y: GROUND_Y,
    z: -16.0,
    rotationY: 0,
    width: 1.28,
    height: 2.3,
    locked: false,
    style: 'wood_hospital',
    swingDir: -1,
  },
  {
    id: 'door_storage_a',
    label: 'Janitor Storage A',
    x: 10.5,
    y: GROUND_Y,
    z: -1.0,
    rotationY: 0,
    width: 1.24,
    height: 2.3,
    locked: false,
    style: 'storage_metal',
    swingDir: 1,
  },
  {
    id: 'door_p103',
    label: 'Isolation Room 103',
    x: 16.0,
    y: GROUND_Y,
    z: -10.5,
    rotationY: Math.PI / 2,
    width: 1.24,
    height: 2.3,
    locked: false,
    style: 'wood_hospital',
    swingDir: 1,
  },
  {
    id: 'door_basement',
    label: 'Sub-Level B1 Access',
    x: 12.0,
    y: GROUND_Y,
    z: -20.0,
    rotationY: 0,
    width: 1.32,
    height: 2.3,
    locked: true,
    requiredKeyId: 'key_basement',
    requiredKeyLabel: 'Basement Access Key',
    style: 'steel_heavy',
    swingDir: -1,
  },
  {
    id: 'door_boiler',
    label: 'Boiler Room',
    x: 2.0,
    y: BASEMENT_Y,
    z: -32.0,
    rotationY: Math.PI / 2,
    width: 1.32,
    height: 2.2,
    locked: false,
    style: 'steel_heavy',
    swingDir: 1,
  },
  {
    id: 'door_archive',
    label: 'Records Archive',
    x: 8.0,
    y: BASEMENT_Y,
    z: -34.0,
    rotationY: 0,
    width: 1.28,
    height: 2.2,
    locked: false,
    style: 'storage_metal',
    swingDir: -1,
  },
];

export const LOCKERS: LockerSpec[] = [
  {
    id: 'locker_reception',
    label: 'Staff Locker 01',
    x: -6.35,
    y: GROUND_Y,
    z: 3.1,
    facingY: Math.PI / 2, // faces +X into reception
    zoneId: 'reception',
  },
  {
    id: 'locker_p101',
    label: 'Wardrobe Locker 101',
    x: -8.35,
    y: GROUND_Y,
    z: -0.6,
    facingY: Math.PI / 2,
    zoneId: 'patient_101',
  },
  {
    id: 'locker_treatment',
    label: 'Utility Locker 04',
    x: 11.35,
    y: GROUND_Y,
    z: -6.2,
    facingY: -Math.PI / 2, // faces -X
    zoneId: 'treatment_a',
  },
  {
    id: 'locker_storage_a',
    label: 'Janitor Locker A',
    x: 7.65,
    y: GROUND_Y,
    z: 4.3,
    facingY: Math.PI / 2,
    zoneId: 'storage_a',
  },
  {
    id: 'locker_p103',
    label: 'Isolation Locker 103',
    x: 22.35,
    y: GROUND_Y,
    z: -8.2,
    facingY: -Math.PI / 2,
    zoneId: 'patient_103',
  },
  {
    id: 'locker_basement',
    label: 'Boiler Locker B1',
    x: -1.2,
    y: BASEMENT_Y,
    z: -35.35,
    facingY: 0,
    zoneId: 'basement_boiler',
  },
];

export const PICKUPS: PickupSpec[] = [
  {
    id: 'key_supply_pickup',
    type: 'key',
    label: 'Supply Room Key',
    keyId: 'key_supply',
    x: -3.55,
    y: GROUND_Y + 1.07,
    z: 6.45,
  },
  {
    id: 'key_basement_pickup',
    type: 'key',
    label: 'Basement Access Key',
    keyId: 'key_basement',
    x: 9.6,
    y: GROUND_Y + 0.86,
    z: -9.8,
  },
  {
    id: 'batt_storage_a',
    type: 'battery',
    label: 'Alkaline Battery Pack',
    chargeAmount: 45,
    x: 12.6,
    y: GROUND_Y + 0.94,
    z: 2.2,
  },
  {
    id: 'batt_storage_b',
    type: 'battery',
    label: 'Heavy-Duty Battery Pack',
    chargeAmount: 60,
    x: -7.5,
    y: GROUND_Y + 0.94,
    z: -18.2,
  },
  {
    id: 'batt_p103',
    type: 'battery',
    label: 'Alkaline Battery Pack',
    chargeAmount: 45,
    x: 21.1,
    y: GROUND_Y + 0.78,
    z: -12.6,
  },
  {
    id: 'batt_basement',
    type: 'battery',
    label: 'Industrial Battery Cell',
    chargeAmount: 65,
    x: -3.6,
    y: BASEMENT_Y + 0.86,
    z: -34.2,
  },
];

export const NOTES: NoteSpec[] = [
  {
    id: 'note_reception',
    title: 'Admission Shift Handover',
    subtitle: 'WARD 09 — FRONT DESK LOG',
    date: 'October 14, 1989',
    x: -3.55,
    y: GROUND_Y + 1.07,
    z: 7.75,
    rotationY: 0.25,
    body: [
      'Night orderly did not report for 23:00 rounds. Main corridor ballasts #2 and #4 continue cycling despite replacing both starters.',
      'Supply Room B has been padlocked until inventory is audited. The spare brass key remains here on the admissions counter.',
      'If the basement intercom hums again after midnight, do not answer it. Lock the steel stairwell door and wait until morning shift.',
    ],
  },
  {
    id: 'note_p102',
    title: 'Patient Observation Sheet #102',
    subtitle: 'CLINICAL INTAKE RECORD',
    date: 'October 17, 1989',
    x: -7.4,
    y: GROUND_Y + 0.79,
    z: -12.6,
    rotationY: -0.4,
    body: [
      'Subject insists footsteps pace the east wing corridor whenever the fluorescent tubes dim. Corridor cameras show empty linoleum.',
      'Requested transfer out of Ward 09 three times this week. Found hiding inside the metal wardrobe locker at 03:15 claiming the floorboards breathed.',
    ],
  },
  {
    id: 'note_treatment',
    title: 'Sub-Level Evacuation Notice',
    subtitle: 'DIRECTORATE MEMORANDUM — SUITE 04',
    date: 'October 22, 1989',
    x: 9.6,
    y: GROUND_Y + 0.86,
    z: -10.8,
    rotationY: 0.15,
    body: [
      'Effective immediately, all treatment schedules in Suite 04 are suspended pending municipal inspection of Sub-Level B1.',
      'The heavy stairwell door at the north service corridor has been secured. Maintenance personnel requiring boiler access must sign out the Basement Key from this desk.',
    ],
  },
  {
    id: 'note_basement',
    title: 'Boiler Room Maintenance Tag',
    subtitle: 'SUB-LEVEL B1 — ENGINEERING',
    date: 'October 29, 1989',
    x: -3.6,
    y: BASEMENT_Y + 0.86,
    z: -33.2,
    rotationY: -0.2,
    body: [
      'Pressure valves shut off manually. Auxiliary lighting circuit draws erratic current from the archive wing even with the main breaker pulled.',
      'We are sealing the ward at dawn. Whoever inspects Stage 01 next: carry spare cells and stay out of the open corridors when the lights cut out.',
    ],
  },
];

export const CEILING_LIGHTS: CeilingLightSpec[] = [
  // Reception
  { id: 'l_rec_1', x: 0, y: GROUND_CEILING - 0.12, z: 8.2, color: 0xd4e6d8, intensity: 4.8, distance: 12, flickerMode: 'steady', flickerSeed: 1.1 },
  { id: 'l_rec_2', x: -3.8, y: GROUND_CEILING - 0.12, z: 5.5, color: 0xe3dfc3, intensity: 3.4, distance: 10, flickerMode: 'subtle', flickerSeed: 2.3 },
  // Main Corridor (long rhythmic flickering pools!)
  { id: 'l_mc_1', x: 0, y: GROUND_CEILING - 0.12, z: -1.5, color: 0xcbe3d4, intensity: 4.6, distance: 11, flickerMode: 'subtle', flickerSeed: 3.7 },
  { id: 'l_mc_2', x: 0, y: GROUND_CEILING - 0.12, z: -8.0, color: 0xcbe3d4, intensity: 4.4, distance: 11, flickerMode: 'broken', flickerSeed: 5.4 },
  { id: 'l_mc_3', x: 0, y: GROUND_CEILING - 0.12, z: -14.5, color: 0xcbe3d4, intensity: 3.8, distance: 11, flickerMode: 'subtle', flickerSeed: 7.2 },
  { id: 'l_mc_4', x: 0, y: GROUND_CEILING - 0.12, z: -20.0, color: 0xc8e0cf, intensity: 4.2, distance: 10, flickerMode: 'broken', flickerSeed: 9.1 },
  // Patient Rooms & Storage B
  { id: 'l_p101', x: -5.5, y: GROUND_CEILING - 0.12, z: -3.0, color: 0xd8dec8, intensity: 3.0, distance: 9, flickerMode: 'subtle', flickerSeed: 11.4 },
  { id: 'l_p102', x: -5.5, y: GROUND_CEILING - 0.12, z: -10.2, color: 0xd8dec8, intensity: 2.4, distance: 9, flickerMode: 'broken', flickerSeed: 13.8 },
  { id: 'l_storb', x: -5.5, y: GROUND_CEILING - 0.12, z: -18.0, color: 0xd9cfa8, intensity: 2.8, distance: 9, flickerMode: 'subtle', flickerSeed: 15.2 },
  // East Wing & Connector & Storage A
  { id: 'l_ew_1', x: 7.0, y: GROUND_CEILING - 0.12, z: -3.0, color: 0xcbe3d4, intensity: 4.0, distance: 11, flickerMode: 'steady', flickerSeed: 17.5 },
  { id: 'l_ew_2', x: 14.0, y: GROUND_CEILING - 0.12, z: -3.0, color: 0xcbe3d4, intensity: 3.6, distance: 10, flickerMode: 'broken', flickerSeed: 19.1 },
  { id: 'l_ec_1', x: 14.0, y: GROUND_CEILING - 0.12, z: -10.5, color: 0xcbe3d4, intensity: 3.8, distance: 11, flickerMode: 'subtle', flickerSeed: 21.3 },
  { id: 'l_stora', x: 10.5, y: GROUND_CEILING - 0.12, z: 2.2, color: 0xd9cfa8, intensity: 2.6, distance: 9, flickerMode: 'subtle', flickerSeed: 23.0 },
  // Treatment Suite A (clinical sickly green-white)
  { id: 'l_treat_1', x: 4.8, y: GROUND_CEILING - 0.12, z: -10.5, color: 0xc3e6d6, intensity: 4.6, distance: 11, flickerMode: 'steady', flickerSeed: 25.6 },
  { id: 'l_treat_2', x: 9.6, y: GROUND_CEILING - 0.12, z: -10.5, color: 0xcfe8da, intensity: 4.2, distance: 10, flickerMode: 'broken', flickerSeed: 27.9 },
  // Patient 103
  { id: 'l_p103', x: 19.5, y: GROUND_CEILING - 0.12, z: -10.5, color: 0xd8dec8, intensity: 2.4, distance: 9, flickerMode: 'broken', flickerSeed: 29.4 },
  // Service Corridor
  { id: 'l_sc_1', x: 8.0, y: GROUND_CEILING - 0.12, z: -18.0, color: 0xd2dfc6, intensity: 3.8, distance: 11, flickerMode: 'subtle', flickerSeed: 31.8 },
  { id: 'l_sc_2', x: 13.5, y: GROUND_CEILING - 0.12, z: -18.0, color: 0xd2dfc6, intensity: 3.4, distance: 10, flickerMode: 'steady', flickerSeed: 33.2 },
  // Stairwell & Basement (warm sickly sodium amber!)
  { id: 'l_stair', x: 12.0, y: GROUND_Y + 0.9, z: -25.2, color: 0xd9a760, intensity: 4.0, distance: 11, flickerMode: 'subtle', flickerSeed: 35.7, warmSodium: true },
  { id: 'l_base_1', x: 10.0, y: BASEMENT_Y + BASEMENT_CEILING - 0.12, z: -32.0, color: 0xd9a760, intensity: 3.8, distance: 11, flickerMode: 'broken', flickerSeed: 37.3, warmSodium: true },
  { id: 'l_base_2', x: 4.5, y: BASEMENT_Y + BASEMENT_CEILING - 0.12, z: -32.0, color: 0xd9a760, intensity: 3.4, distance: 10, flickerMode: 'subtle', flickerSeed: 39.6, warmSodium: true },
  { id: 'l_boiler', x: -2.0, y: BASEMENT_Y + BASEMENT_CEILING - 0.12, z: -32.0, color: 0xd49650, intensity: 4.2, distance: 12, flickerMode: 'broken', flickerSeed: 41.2, warmSodium: true },
  { id: 'l_archive', x: 8.0, y: BASEMENT_Y + BASEMENT_CEILING - 0.12, z: -37.5, color: 0xc9b584, intensity: 3.0, distance: 10, flickerMode: 'subtle', flickerSeed: 43.5, warmSodium: true },
];

export const PROPS: PropPlacement[] = [
  // === RECEPTION ===
  { id: 'prop_rec_desk', kind: 'reception_desk', x: -4.2, y: GROUND_Y, z: 7.1, rotationY: Math.PI / 2, solid: true, colliderHalfX: 0.85, colliderHalfZ: 2.1 },
  { id: 'prop_rec_sign', kind: 'ward_sign', x: 0, y: GROUND_Y + 2.88, z: 2.21, rotationY: 0, text: 'WARD 09 — PSYCHIATRIC INTAKE' },
  { id: 'prop_rec_clock', kind: 'wall_clock', x: 6.84, y: GROUND_Y + 2.2, z: 7.0, rotationY: -Math.PI / 2 },
  { id: 'prop_rec_chair1', kind: 'chair', x: 5.9, y: GROUND_Y, z: 5.5, rotationY: -Math.PI / 2, solid: true, colliderHalfX: 0.35, colliderHalfZ: 0.35 },
  { id: 'prop_rec_chair2', kind: 'chair', x: 5.9, y: GROUND_Y, z: 7.2, rotationY: -Math.PI / 2, solid: true, colliderHalfX: 0.35, colliderHalfZ: 0.35 },
  { id: 'prop_rec_chair3', kind: 'overturned_chair', x: 4.6, y: GROUND_Y, z: 3.8, rotationY: 0.7 },
  { id: 'prop_rec_wheelchair', kind: 'wheelchair', x: 5.4, y: GROUND_Y, z: 10.1, rotationY: -2.2, solid: true, colliderHalfX: 0.45, colliderHalfZ: 0.45 },

  // === MAIN CORRIDOR ===
  { id: 'prop_mc_gurney', kind: 'gurney', x: 1.15, y: GROUND_Y, z: -8.6, rotationY: 0.08, solid: true, colliderHalfX: 0.48, colliderHalfZ: 1.05 },
  { id: 'prop_mc_clock', kind: 'wall_clock', x: 1.84, y: GROUND_Y + 2.25, z: -7.0, rotationY: -Math.PI / 2 },
  { id: 'prop_mc_exit', kind: 'exit_sign', x: 0, y: GROUND_Y + 2.75, z: -21.82, rotationY: 0 },
  { id: 'prop_mc_chair', kind: 'overturned_chair', x: -1.1, y: GROUND_Y, z: -15.6, rotationY: 1.2 },

  // === PATIENT ROOM 101 ===
  { id: 'prop_p101_bed', kind: 'hospital_bed', x: -7.2, y: GROUND_Y, z: -4.2, rotationY: Math.PI / 2, solid: true, colliderHalfX: 1.15, colliderHalfZ: 0.6 },
  { id: 'prop_p101_iv', kind: 'iv_stand', x: -6.2, y: GROUND_Y, z: -5.5, rotationY: 0.4 },
  { id: 'prop_p101_chair', kind: 'chair', x: -4.2, y: GROUND_Y, z: -5.3, rotationY: 0.3, solid: true, colliderHalfX: 0.35, colliderHalfZ: 0.35 },

  // === PATIENT ROOM 102 ===
  { id: 'prop_p102_bed', kind: 'hospital_bed', x: -7.2, y: GROUND_Y, z: -8.8, rotationY: Math.PI / 2, solid: true, colliderHalfX: 1.15, colliderHalfZ: 0.6 },
  { id: 'prop_p102_desk', kind: 'desk_small', x: -7.4, y: GROUND_Y, z: -12.6, rotationY: 0, solid: true, colliderHalfX: 0.65, colliderHalfZ: 0.45 },
  { id: 'prop_p102_wheelchair', kind: 'wheelchair', x: -4.4, y: GROUND_Y, z: -12.3, rotationY: 2.5, solid: true, colliderHalfX: 0.45, colliderHalfZ: 0.45 },

  // === STORAGE ROOM B (LOCKED) ===
  { id: 'prop_storb_shelf1', kind: 'shelf_unit', x: -7.7, y: GROUND_Y, z: -18.2, rotationY: Math.PI / 2, solid: true, colliderHalfX: 0.48, colliderHalfZ: 1.1 },
  { id: 'prop_storb_shelf2', kind: 'shelf_unit', x: -5.4, y: GROUND_Y, z: -21.1, rotationY: 0, solid: true, colliderHalfX: 1.1, colliderHalfZ: 0.48 },
  { id: 'prop_storb_crates', kind: 'crate_stack', x: -3.5, y: GROUND_Y, z: -15.4, rotationY: 0.2, solid: true, colliderHalfX: 0.65, colliderHalfZ: 0.65 },

  // === STORAGE ROOM A ===
  { id: 'prop_stora_shelf1', kind: 'shelf_unit', x: 12.8, y: GROUND_Y, z: 2.2, rotationY: -Math.PI / 2, solid: true, colliderHalfX: 0.48, colliderHalfZ: 1.1 },
  { id: 'prop_stora_crates', kind: 'crate_stack', x: 11.4, y: GROUND_Y, z: 4.3, rotationY: -0.15, solid: true, colliderHalfX: 0.65, colliderHalfZ: 0.65 },
  { id: 'prop_stora_fuse', kind: 'fuse_box', x: 13.84, y: GROUND_Y + 1.45, z: -0.1, rotationY: -Math.PI / 2 },

  // === TREATMENT SUITE 04 ===
  { id: 'prop_treat_table', kind: 'exam_table', x: 4.7, y: GROUND_Y, z: -9.8, rotationY: 0, solid: true, colliderHalfX: 0.65, colliderHalfZ: 1.2 },
  { id: 'prop_treat_iv', kind: 'iv_stand', x: 3.4, y: GROUND_Y, z: -8.3, rotationY: 0 },
  { id: 'prop_treat_cab', kind: 'medicine_cabinet', x: 4.8, y: GROUND_Y, z: -5.45, rotationY: 0, solid: true, colliderHalfX: 0.75, colliderHalfZ: 0.35 },
  { id: 'prop_treat_desk', kind: 'desk_small', x: 9.6, y: GROUND_Y, z: -10.3, rotationY: Math.PI / 2, solid: true, colliderHalfX: 0.55, colliderHalfZ: 0.85 },
  { id: 'prop_treat_chair', kind: 'chair', x: 10.6, y: GROUND_Y, z: -10.3, rotationY: -Math.PI / 2 },
  { id: 'prop_treat_clock', kind: 'wall_clock', x: 11.84, y: GROUND_Y + 2.25, z: -8.8, rotationY: -Math.PI / 2 },
  { id: 'prop_treat_sign', kind: 'ward_sign', x: 4.8, y: GROUND_Y + 2.55, z: -5.16, rotationY: 0, text: 'TREATMENT SUITE 04 — AUTHORIZED ONLY' },

  // === EAST WING & ISOLATION 103 ===
  { id: 'prop_ew_exit', kind: 'exit_sign', x: 15.82, y: GROUND_Y + 2.75, z: -3.0, rotationY: -Math.PI / 2 },
  { id: 'prop_p103_bed', kind: 'hospital_bed', x: 20.6, y: GROUND_Y, z: -9.8, rotationY: -Math.PI / 2, solid: true, colliderHalfX: 1.15, colliderHalfZ: 0.6 },
  { id: 'prop_p103_desk', kind: 'desk_small', x: 21.1, y: GROUND_Y, z: -12.6, rotationY: 0, solid: true, colliderHalfX: 0.65, colliderHalfZ: 0.45 },
  { id: 'prop_p103_chair', kind: 'overturned_chair', x: 18.2, y: GROUND_Y, z: -12.2, rotationY: -0.8 },

  // === SERVICE CORRIDOR ===
  { id: 'prop_sc_sign', kind: 'ward_sign', x: 12.0, y: GROUND_Y + 2.68, z: -19.84, rotationY: 0, text: 'SUB-LEVEL B1 — BOILER & ARCHIVES' },
  { id: 'prop_sc_crates', kind: 'crate_stack', x: 3.4, y: GROUND_Y, z: -19.1, rotationY: 0.1, solid: true, colliderHalfX: 0.6, colliderHalfZ: 0.6 },

  // === BASEMENT CORRIDOR, BOILER & ARCHIVE ===
  { id: 'prop_base_pipe1', kind: 'pipe_run', x: 8.0, y: BASEMENT_Y + 2.45, z: -30.25, rotationY: 0 },
  { id: 'prop_boiler_1', kind: 'boiler_tank', x: -3.8, y: BASEMENT_Y, z: -30.5, rotationY: 0, solid: true, colliderHalfX: 1.05, colliderHalfZ: 1.05 },
  { id: 'prop_boiler_2', kind: 'boiler_tank', x: -0.8, y: BASEMENT_Y, z: -29.8, rotationY: 0.5, solid: true, colliderHalfX: 1.05, colliderHalfZ: 1.05 },
  { id: 'prop_boiler_desk', kind: 'desk_small', x: -3.6, y: BASEMENT_Y, z: -33.7, rotationY: Math.PI / 2, solid: true, colliderHalfX: 0.55, colliderHalfZ: 0.85 },
  { id: 'prop_boiler_fuse', kind: 'fuse_box', x: 1.84, y: BASEMENT_Y + 1.4, z: -34.5, rotationY: -Math.PI / 2 },
  { id: 'prop_arch_shelf1', kind: 'shelf_unit', x: 5.3, y: BASEMENT_Y, z: -38.0, rotationY: Math.PI / 2, solid: true, colliderHalfX: 0.48, colliderHalfZ: 1.1 },
  { id: 'prop_arch_shelf2', kind: 'shelf_unit', x: 10.7, y: BASEMENT_Y, z: -38.0, rotationY: -Math.PI / 2, solid: true, colliderHalfX: 0.48, colliderHalfZ: 1.1 },
  { id: 'prop_arch_gurney', kind: 'gurney', x: 8.0, y: BASEMENT_Y, z: -39.4, rotationY: Math.PI / 2, solid: true, colliderHalfX: 1.05, colliderHalfZ: 0.48 },
];

export interface WorldColliderOptions {
  room000Active?: boolean;
  walls?: WallSegment[];
  doors?: DoorSpec[];
  props?: PropPlacement[];
  lockers?: LockerSpec[];
}

/**
 * Generates axis-aligned 2D+Y colliders from all walls, closed doors, lockers, and solid props.
 * Pure deterministic function shared between the runtime engine, server GameRoom, and unit tests.
 */
export function buildWorldColliders(options: WorldColliderOptions = {}): AABB2D[] {
  const colliders: AABB2D[] = [];
  const room000Active = Boolean(options.room000Active);
  const sourceWalls = options.walls ?? WALL_SEGMENTS;
  const hasRoom000Walls = sourceWalls.some((w) => w.id === 'r000_north');

  const activeWalls: WallSegment[] = sourceWalls.map((wall) => {
    if (room000Active && !hasRoom000Walls && wall.id === 'mc_north') {
      return {
        ...wall,
        doorway: { offset: 2.0, width: 1.3, height: 2.35, doorId: ROOM_000_DOOR.id },
      };
    }
    return wall;
  });
  if (room000Active && !hasRoom000Walls) {
    activeWalls.push(...ROOM_000_WALLS);
  }

  for (const wall of activeWalls) {
    const dx = wall.x2 - wall.x1;
    const dz = wall.z2 - wall.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) continue;

    const halfT = wall.thickness * 0.5;
    const minY = wall.baseY;
    const maxY = wall.baseY + wall.height;

    const isHorizontal = Math.abs(dz) < 0.01;

    if (!wall.doorway) {
      if (isHorizontal) {
        colliders.push({
          id: wall.id,
          minX: Math.min(wall.x1, wall.x2) - halfT,
          maxX: Math.max(wall.x1, wall.x2) + halfT,
          minZ: wall.z1 - halfT,
          maxZ: wall.z1 + halfT,
          minY,
          maxY,
        });
      } else {
        colliders.push({
          id: wall.id,
          minX: wall.x1 - halfT,
          maxX: wall.x1 + halfT,
          minZ: Math.min(wall.z1, wall.z2) - halfT,
          maxZ: Math.max(wall.z1, wall.z2) + halfT,
          minY,
          maxY,
        });
      }
    } else {
      const gapStart = Math.max(0, wall.doorway.offset - wall.doorway.width * 0.5);
      const gapEnd = Math.min(len, wall.doorway.offset + wall.doorway.width * 0.5);
      const ux = dx / len;
      const uz = dz / len;

      // Segment before doorway
      if (gapStart > 0.05) {
        const ax = wall.x1;
        const az = wall.z1;
        const bx = wall.x1 + ux * gapStart;
        const bz = wall.z1 + uz * gapStart;
        colliders.push({
          id: `${wall.id}_a`,
          minX: Math.min(ax, bx) - (isHorizontal ? 0 : halfT),
          maxX: Math.max(ax, bx) + (isHorizontal ? 0 : halfT),
          minZ: Math.min(az, bz) - (isHorizontal ? halfT : 0),
          maxZ: Math.max(az, bz) + (isHorizontal ? halfT : 0),
          minY,
          maxY,
        });
      }

      // Segment after doorway
      if (len - gapEnd > 0.05) {
        const ax = wall.x1 + ux * gapEnd;
        const az = wall.z1 + uz * gapEnd;
        const bx = wall.x2;
        const bz = wall.z2;
        colliders.push({
          id: `${wall.id}_b`,
          minX: Math.min(ax, bx) - (isHorizontal ? 0 : halfT),
          maxX: Math.max(ax, bx) + (isHorizontal ? 0 : halfT),
          minZ: Math.min(az, bz) - (isHorizontal ? halfT : 0),
          maxZ: Math.max(az, bz) + (isHorizontal ? halfT : 0),
          minY,
          maxY,
        });
      }
    }
  }

  // Door dynamic colliders (skipped when doorId is in openDoors)
  const sourceDoors = options.doors ?? DOORS;
  const hasRoom000Door = sourceDoors.some((d) => d.id === ROOM_000_DOOR.id);
  const activeDoors = room000Active && !hasRoom000Door ? [...sourceDoors, ROOM_000_DOOR] : sourceDoors;
  for (const door of activeDoors) {
    const isAlongX = Math.abs(Math.sin(door.rotationY)) < 0.5;
    const halfW = door.width * 0.5;
    const halfT = 0.14;
    colliders.push({
      id: `col_${door.id}`,
      minX: door.x - (isAlongX ? halfW : halfT),
      maxX: door.x + (isAlongX ? halfW : halfT),
      minZ: door.z - (isAlongX ? halfT : halfW),
      maxZ: door.z + (isAlongX ? halfT : halfW),
      minY: door.y,
      maxY: door.y + door.height,
      doorId: door.id,
    });
  }

  // Solid furniture props
  const sourceProps = options.props ?? PROPS;
  const hasRoom000Chair = sourceProps.some((pr) => pr.id === ROOM_000_CHAIR.id);
  const activeProps = room000Active && !hasRoom000Chair ? [...sourceProps, ROOM_000_CHAIR] : sourceProps;
  for (const prop of activeProps) {
    if (!prop.solid) continue;
    const hx = prop.colliderHalfX ?? 0.5;
    const hz = prop.colliderHalfZ ?? 0.5;
    colliders.push({
      id: `col_${prop.id}`,
      minX: prop.x - hx,
      maxX: prop.x + hx,
      minZ: prop.z - hz,
      maxZ: prop.z + hz,
      minY: prop.y,
      maxY: prop.y + 2.0,
    });
  }

  // Lockers as solid boxes when outside
  const sourceLockers = options.lockers ?? LOCKERS;
  for (const locker of sourceLockers) {
    colliders.push({
      id: `col_${locker.id}`,
      minX: locker.x - 0.42,
      maxX: locker.x + 0.42,
      minZ: locker.z - 0.42,
      maxZ: locker.z + 0.42,
      minY: locker.y,
      maxY: locker.y + 2.2,
    });
  }

  return colliders;
}

export function getZoneAt(x: number, y: number, z: number, zones: RoomZone[] = ROOM_ZONES): RoomZone {
  // Prioritize stairwell when inside stairway bounds
  if (
    x >= STAIRWAY.minX &&
    x <= STAIRWAY.maxX &&
    z >= STAIRWAY.minZ &&
    z <= STAIRWAY.maxZ
  ) {
    const stairZone = zones.find((r) => r.id === 'stairwell');
    if (stairZone) return stairZone;
  }

  const isBasement = y < -1.5;
  if (
    !isBasement &&
    x >= ROOM_000_ZONE.minX &&
    x <= ROOM_000_ZONE.maxX &&
    z >= ROOM_000_ZONE.minZ &&
    z < ROOM_000_ZONE.maxZ
  ) {
    return ROOM_000_ZONE;
  }

  for (const zone of zones) {
    if (zone.id === 'stairwell') continue;
    if ((zone.floor === 'basement') !== isBasement) continue;
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone;
    }
  }
  return zones[0] ?? ROOM_ZONES[0];
}
