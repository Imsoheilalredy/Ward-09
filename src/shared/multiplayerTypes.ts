import {
  CustomMatchConfig,
  DifficultyRules,
  MatchModeId,
} from './difficulty';
import { MatchVariationSummary } from './hospitalGenerator';
import { ActiveMatchEvent } from './matchEvents';
import { SharedMatchSecrets } from './secrets';

export type MatchStatus = 'lobby' | 'countdown' | 'playing' | 'ended';

export type PlayerAnimState = 'idle' | 'walk' | 'sprint' | 'crouch' | 'hide' | 'ghost';

export type PatientAIState = 'patrol' | 'investigate' | 'chase' | 'search';

export type PowerEventState = 'normal' | 'surge' | 'blackout';

export type AmbientCueKind =
  | 'pipe_clang'
  | 'heavy_drag'
  | 'radio_static'
  | 'breaker_arc'
  | 'distant_scream'
  | 'whisper_corridor';

export interface AmbientEventCue {
  id: number;
  kind: AmbientCueKind;
  x: number;
  z: number;
}

export interface NetworkPlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  anim: PlayerAnimState;
  isCrouching: boolean;
  isHiding: boolean;
  hidingLockerId: string | null;
  flashlightOn: boolean;
  alive: boolean;
  isGhost: boolean;
  ready: boolean;
  isHost: boolean;
  accentHex: string;
  // Stage 03 authoritative match statistics
  survivalTimeSec: number;
  eliminationOrder: number | null;
  doorsInteracted: number;
  pickupsCollected: number;
  hidesUsed: number;
}

/**
 * Every enemy in WARD 09 is an independent instance of THE PATIENT.
 * There is strictly ONE villain character design, model, texture set, and AI architecture.
 */
export interface NetworkPatientState {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: PatientAIState;
  speed: number;
  animPhase: number;
  targetPlayerId: string | null;
}

export interface LobbyConfigPayload {
  maxPlayers?: number;
  patientCount?: number;
  matchMode?: MatchModeId;
  customConfig?: Partial<CustomMatchConfig>;
  /** Optional host-specified map seed (null/undefined = auto-randomize per match) */
  mapSeed?: number | null;
}

export interface RoomStateSnapshot {
  roomCode: string;
  hostId: string;
  status: MatchStatus;
  countdownSec: number;
  maxPlayers: number;
  patientCount: number;
  matchMode: MatchModeId;
  isCustomMatch: boolean;
  customConfig: CustomMatchConfig;
  difficultyRules: DifficultyRules;
  elapsedSec: number;
  breakerActivated: boolean;
  winner: 'survivor' | 'patients' | null;
  winnerPlayerId: string | null;
  winnerPlayerName: string | null;
  endReason: string | null;
  powerState: PowerEventState;
  powerEventRemainingSec: number;
  blackoutCount: number;
  ambientCue: AmbientEventCue | null;
  players: NetworkPlayerState[];
  patients: NetworkPatientState[];
  openDoors: string[];
  unlockedDoors: string[];
  collectedPickups: string[];
  secrets?: SharedMatchSecrets;
  // Stage 06 Authoritative Dynamic Hospital & Synchronized Random Match Events
  mapSeed: number;
  layoutSummary: MatchVariationSummary;
  activeEvents: ActiveMatchEvent[];
  temporarilyLockedDoors: string[];
  emergencyLightsActive: boolean;
  alarmActive: boolean;
  activeEventNotice: string | null;
}

export interface ClientPlayerUpdatePayload {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  anim: PlayerAnimState;
  isCrouching: boolean;
  isHiding: boolean;
  hidingLockerId: string | null;
  flashlightOn: boolean;
}

export interface ClientInteractPayload {
  kind: 'door' | 'pickup' | 'breaker';
  targetId: string;
}

export interface ClientSoundPayload {
  x: number;
  y: number;
  z: number;
  kind: 'sprint' | 'door' | 'locker' | 'breaker';
}

export interface LanInfoResponse {
  port: number;
  urls: string[];
}

export interface PlayerEliminatedEvent {
  playerId: string;
  playerName: string;
  patientId: string;
  remainingAlive: number;
}
