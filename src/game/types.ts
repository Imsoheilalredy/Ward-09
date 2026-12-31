import { MatchModeId } from '../shared/difficulty';

export type GamePhase = 'title' | 'playing' | 'paused';

export type FloorLevel = 'ground' | 'basement';

export type ZoneId =
  | 'reception'
  | 'main_corridor'
  | 'east_wing'
  | 'service_corridor'
  | 'patient_101'
  | 'patient_102'
  | 'patient_103'
  | 'treatment_a'
  | 'treatment_b'
  | 'storage_a'
  | 'storage_b'
  | 'west_bypass'
  | 'northeast_annex'
  | 'stairwell'
  | 'basement_corridor'
  | 'basement_boiler'
  | 'basement_archive'
  | 'sublevel_tunnel'
  | 'room_000';

export interface AABB2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Vertical band this collider occupies so Ground & Basement colliders stay isolated */
  minY: number;
  maxY: number;
  /** If tied to a door, collider is bypassed while door is open */
  doorId?: string;
}

export interface RoomZone {
  id: ZoneId;
  label: string;
  floor: FloorLevel;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  ceilingHeight: number;
  wallStyle: 'hospital' | 'tile' | 'concrete' | 'storage';
  floorStyle: 'linoleum' | 'concrete' | 'grate';
}

export interface WallSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  baseY: number;
  height: number;
  thickness: number;
  style: 'hospital' | 'tile' | 'concrete' | 'storage' | 'glass_divider';
  /** Optional doorway gap centered along the wall (distance from start point) */
  doorway?: {
    offset: number;
    width: number;
    height: number;
    doorId?: string;
  };
}

export interface DoorSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  /** Rotation around Y axis: 0 means door lies along X axis (opens into Z), Math.PI/2 lies along Z axis */
  rotationY: number;
  width: number;
  height: number;
  locked: boolean;
  requiredKeyId?: string;
  requiredKeyLabel?: string;
  initialOpen?: boolean;
  style: 'wood_hospital' | 'steel_heavy' | 'storage_metal';
  swingDir?: 1 | -1;
}

export interface LockerSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  /** Facing direction angle (yaw in radians, 0 = facing +Z, Math.PI = facing -Z) */
  facingY: number;
  zoneId: ZoneId;
}

export interface PickupSpec {
  id: string;
  type: 'battery' | 'key';
  label: string;
  x: number;
  y: number;
  z: number;
  /** For keys, matches DoorSpec.requiredKeyId */
  keyId?: string;
  /** For batteries, battery percentage restored */
  chargeAmount?: number;
}

export interface NoteSpec {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  body: string[];
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface CeilingLightSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  flickerMode: 'steady' | 'subtle' | 'broken' | 'dead';
  flickerSeed: number;
  warmSodium?: boolean;
}

export interface PropPlacement {
  id: string;
  kind:
    | 'reception_desk'
    | 'hospital_bed'
    | 'exam_table'
    | 'shelf_unit'
    | 'iv_stand'
    | 'chair'
    | 'overturned_chair'
    | 'wheelchair'
    | 'medicine_cabinet'
    | 'boiler_tank'
    | 'crate_stack'
    | 'exit_sign'
    | 'wall_clock'
    | 'pipe_run'
    | 'gurney'
    | 'desk_small'
    | 'fuse_box'
    | 'ward_sign';
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale?: number;
  solid?: boolean;
  colliderHalfX?: number;
  colliderHalfZ?: number;
  text?: string;
}

export interface StairwaySpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Z coordinate at top (ground floor y = 0) */
  topZ: number;
  /** Z coordinate at bottom (basement y = -3.4) */
  bottomZ: number;
  topY: number;
  bottomY: number;
}

export interface InteractableTarget {
  id: string;
  kind: 'door' | 'locker' | 'battery' | 'key' | 'note' | 'breaker';
  label: string;
  prompt: string;
  subPrompt?: string;
  locked?: boolean;
  distance: number;
}

export interface ActiveNote {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  body: string[];
}

export interface HudSnapshot {
  phase: GamePhase;
  zoneLabel: string;
  floor: FloorLevel;
  battery: number;
  flashlightOn: boolean;
  flashlightFlickering: boolean;
  stamina: number;
  isCrouching: boolean;
  isSprinting: boolean;
  isHiding: boolean;
  hidingLockerLabel: string | null;
  keys: { id: string; label: string }[];
  notesFoundCount: number;
  totalNotesCount: number;
  interactTarget: InteractableTarget | null;
  statusToast: string | null;
  activeNote: ActiveNote | null;
  pointerLocked: boolean;
  isMuted: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  // Stage 02/03 LAN Multiplayer, Countdown, Power Events & Ghost Mode HUD telemetry
  isMultiplayer: boolean;
  matchStatus: 'lobby' | 'countdown' | 'playing' | 'ended';
  countdownSec: number;
  matchElapsedSec: number;
  powerState: 'normal' | 'surge' | 'blackout';
  connectionLost: boolean;
  isGhost: boolean;
  ghostSpectateMode: 'follow' | 'freecam';
  spectatingName: string | null;
  aliveCount: number;
  totalPlayers: number;
  patientCount: number;
  dangerLevel: number;
  eliminationFlash: boolean;
  // Stage 04 Horror Presentation, Animations & Accessibility state
  spawnIntroAlpha: number;
  chaseTransitionActive: boolean;
  ghostTransitionActive: boolean;
  jumpscarePulse: number;
  paAnnouncement: string | null;
  reducedFlashing: boolean;
  reducedIntensity: boolean;
  // Stage 05 Game Modes & Difficulty System HUD metadata
  matchMode: MatchModeId;
  matchModeLabel: string;
  matchModeShortTag: string;
  isCustomMatch: boolean;
  // Stage 06 Dynamic World, Match Events, Perception & Advanced Ghost HUD
  mapSeed: number;
  mapSeedCode: string;
  layoutTopologyLabel: string;
  activeEventLabel: string | null;
  activeEventNotice: string | null;
  emergencyLightsActive: boolean;
  alarmActive: boolean;
  perceptionDistortion: number;
  ghostBoundaryHit: boolean;
  ghostLivingSurvivorsCount: number;
  ghostSpectatingIndex: number;
  // Solo Survival & Escape mode telemetry
  soloBreakerActivated: boolean;
  soloObjective: string | null;
  soloOutcome: 'playing' | 'escaped' | 'caught';
  soloOutcomeStats: {
    survivalTimeSec: number;
    hidesUsed: number;
    doorsInteracted: number;
    notesFound: number;
    totalNotes: number;
    seedCode: string;
    topologyLabel: string;
    modeLabel: string;
    patientCount: number;
  } | null;
}

export interface PlayerSimulationState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  eyeHeight: number;
  isCrouching: boolean;
  isSprinting: boolean;
  stamina: number;
  staminaExhausted: boolean;
  battery: number;
  flashlightOn: boolean;
  flashlightFlickerFactor: number;
  isHiding: boolean;
  hidingLockerId: string | null;
  preHideX: number;
  preHideY: number;
  preHideZ: number;
  preHideYaw: number;
  stepDistanceAccum: number;
  bobPhase: number;
  inventoryKeys: Set<string>;
  collectedPickups: Set<string>;
  readNotes: Set<string>;
  openDoors: Set<string>;
  unlockedDoors: Set<string>;
}
