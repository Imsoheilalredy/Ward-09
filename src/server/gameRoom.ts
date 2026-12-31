import {
  BASEMENT_Y,
  buildWorldColliders,
  GROUND_Y,
  ROOM_000_DOOR,
} from '../game/worldLayout';
import {
  GeneratedHospitalLayout,
  generateHospitalLayout,
  normalizeMapSeed,
} from '../shared/hospitalGenerator';
import {
  ActiveMatchEvent,
  MatchEventKind,
  MatchEventScheduler,
} from '../shared/matchEvents';
import {
  createInactiveSharedSecrets,
  rollSharedMatchSecrets,
  SharedMatchSecrets,
} from '../shared/secrets';
import {
  CustomMatchConfig,
  DEFAULT_CUSTOM_MATCH_CONFIG,
  DifficultyRules,
  isValidMatchMode,
  MatchModeId,
  resolveDifficultyRules,
  sanitizeCustomConfig,
} from '../shared/difficulty';
import {
  AmbientCueKind,
  AmbientEventCue,
  ClientInteractPayload,
  ClientPlayerUpdatePayload,
  ClientSoundPayload,
  LobbyConfigPayload,
  MatchStatus,
  NetworkPlayerState,
  PlayerEliminatedEvent,
  PowerEventState,
  RoomStateSnapshot,
} from '../shared/multiplayerTypes';
import {
  PatientInstance,
  SuspiciousSound,
  TargetableSurvivor,
} from './patientAI';

export const MIN_PLAYERS_TO_START = 2;
export const COUNTDOWN_DURATION_SEC = 3.0;
export const BOILER_BREAKER_POS = { x: 1.84, y: BASEMENT_Y, z: -34.5 };

export const LOBBY_SPAWN_SLOTS = [
  { x: 0.0, y: GROUND_Y, z: 9.2, yaw: 0 },
  { x: -1.4, y: GROUND_Y, z: 9.2, yaw: 0 },
  { x: 1.4, y: GROUND_Y, z: 9.2, yaw: 0 },
  { x: 2.8, y: GROUND_Y, z: 9.2, yaw: 0 },
  { x: 0.0, y: GROUND_Y, z: 7.6, yaw: 0 },
  { x: -1.4, y: GROUND_Y, z: 7.6, yaw: 0 },
  { x: 1.4, y: GROUND_Y, z: 7.6, yaw: 0 },
  { x: 2.8, y: GROUND_Y, z: 7.6, yaw: 0 },
];

const SURVIVOR_ACCENT_PALETTE = [
  '#8ca393',
  '#b8a878',
  '#7e95a3',
  '#a68a7c',
  '#939e7a',
  '#9a8ba6',
  '#7c9e98',
  '#b09972',
];

const SOUND_RADII: Record<ClientSoundPayload['kind'], number> = {
  sprint: 11.5,
  door: 13.0,
  locker: 10.5,
  breaker: 18.0,
};

const AMBIENT_KINDS: AmbientCueKind[] = [
  'pipe_clang',
  'heavy_drag',
  'radio_static',
  'breaker_arc',
  'distant_scream',
  'whisper_corridor',
];

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Survivor';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Survivor';
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `W${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

export interface RoomTickEvents {
  eliminations: PlayerEliminatedEvent[];
  matchEnded: boolean;
  countdownFinished: boolean;
  powerChanged: PowerEventState | null;
  toast: string | null;
}

export class GameRoom {
  public readonly roomCode: string;
  public hostId: string;
  public status: MatchStatus = 'lobby';
  public countdownSec = 0;
  public maxPlayers: number;
  public patientCount: number;
  public matchMode: MatchModeId = 'medium';
  public customConfig: CustomMatchConfig = { ...DEFAULT_CUSTOM_MATCH_CONFIG };
  public difficultyRules: DifficultyRules = resolveDifficultyRules('medium');
  public elapsedSec = 0;
  public breakerActivated = false;
  public winner: 'survivor' | 'patients' | null = null;
  public winnerPlayerId: string | null = null;
  public winnerPlayerName: string | null = null;
  public endReason: string | null = null;

  // Stage 03 synchronized lighting, electrical failure & ambient horror state
  public powerState: PowerEventState = 'normal';
  public powerEventRemainingSec = 0;
  public blackoutCount = 0;
  public ambientCue: AmbientEventCue | null = null;

  // Stage 06 Authoritative Dynamic Hospital Generation & Synchronized Random Match Events
  public mapSeed: number;
  public customMapSeed: number | null = null;
  public layout: GeneratedHospitalLayout;
  public activeEvents: ActiveMatchEvent[] = [];
  public temporarilyLockedDoors = new Set<string>();
  public emergencyLightsActive = false;
  public alarmActive = false;
  public activeEventNotice: string | null = null;

  public players = new Map<string, NetworkPlayerState>();
  public patients: PatientInstance[] = [];
  public openDoors = new Set<string>();
  public unlockedDoors = new Set<string>();
  public collectedPickups = new Set<string>();
  public sharedKeys = new Set<string>();
  public secrets: SharedMatchSecrets = createInactiveSharedSecrets();

  private colliders = buildWorldColliders();
  private eventScheduler: MatchEventScheduler | null = null;
  private activeEventNoticeTimer = 0;
  private playerOrderCounter = 0;
  private eliminationCounter = 0;
  private nextAmbientEventTimer = 14;
  private ambientCueSeq = 0;

  constructor(
    roomCode: string,
    hostId: string,
    hostName: string,
    maxPlayers = 8,
    patientCount?: number,
    matchMode: MatchModeId = 'medium',
    customConfig?: Partial<CustomMatchConfig>,
  ) {
    this.roomCode = roomCode;
    this.hostId = hostId;
    this.maxPlayers = Math.max(MIN_PLAYERS_TO_START, Math.min(8, Math.round(maxPlayers)));
    this.matchMode = isValidMatchMode(matchMode) ? matchMode : 'medium';
    this.customConfig = sanitizeCustomConfig({
      ...customConfig,
      ...(this.matchMode === 'custom' && typeof patientCount === 'number'
        ? { patientCount }
        : {}),
    });
    this.difficultyRules = resolveDifficultyRules(this.matchMode, this.customConfig);
    if (
      typeof patientCount === 'number' &&
      Number.isFinite(patientCount) &&
      this.matchMode === 'medium' &&
      patientCount !== this.difficultyRules.patientCount
    ) {
      // Preserve backward compatibility with Stage 02/03 constructor calls passing explicit patientCount
      this.patientCount = Math.max(1, Math.min(6, Math.round(patientCount)));
      this.difficultyRules = {
        ...this.difficultyRules,
        patientCount: this.patientCount,
      };
    } else {
      this.patientCount = this.difficultyRules.patientCount;
    }
    this.mapSeed = normalizeMapSeed();
    this.layout = generateHospitalLayout(this.mapSeed, { room000Active: false });
    this.colliders = buildWorldColliders({
      room000Active: false,
      walls: this.layout.walls,
      doors: this.layout.doors,
      props: this.layout.props,
      lockers: this.layout.lockers,
    });
    this.addPlayer(hostId, hostName, true);
  }

  public addPlayer(socketId: string, rawName: string, isHost = false): { ok: boolean; error?: string } {
    if (this.players.has(socketId)) {
      return { ok: true };
    }
    if (this.status !== 'lobby') {
      return { ok: false, error: 'Match in progress — eliminated or new players cannot join mid-match.' };
    }
    if (this.players.size >= this.maxPlayers) {
      return { ok: false, error: `Room is full (${this.maxPlayers}/${this.maxPlayers} players).` };
    }

    const name = sanitizePlayerName(rawName);
    const slotIdx = this.players.size % LOBBY_SPAWN_SLOTS.length;
    const spawn = LOBBY_SPAWN_SLOTS[slotIdx];
    const accentHex = SURVIVOR_ACCENT_PALETTE[this.playerOrderCounter % SURVIVOR_ACCENT_PALETTE.length];
    this.playerOrderCounter += 1;

    this.players.set(socketId, {
      id: socketId,
      name,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yaw: spawn.yaw,
      pitch: 0,
      anim: 'idle',
      isCrouching: false,
      isHiding: false,
      hidingLockerId: null,
      flashlightOn: true,
      alive: true,
      isGhost: false,
      ready: isHost,
      isHost,
      accentHex,
      survivalTimeSec: 0,
      eliminationOrder: null,
      doorsInteracted: 0,
      pickupsCollected: 0,
      hidesUsed: 0,
    });

    return { ok: true };
  }

  public removePlayer(socketId: string): {
    isEmpty: boolean;
    matchEnded: boolean;
    removedName: string | null;
    newHostName: string | null;
  } {
    const existing = this.players.get(socketId);
    const removedName = existing?.name ?? null;
    this.players.delete(socketId);

    if (this.players.size === 0) {
      return { isEmpty: true, matchEnded: false, removedName, newHostName: null };
    }

    // Reassign host cleanly if host disconnected
    let newHostName: string | null = null;
    if (this.hostId === socketId) {
      const nextHost = this.players.values().next().value;
      if (nextHost) {
        this.hostId = nextHost.id;
        nextHost.isHost = true;
        if (this.status === 'lobby') {
          nextHost.ready = true;
        }
        newHostName = nextHost.name;
      }
    }

    let matchEnded = false;
    if (this.status === 'playing' || this.status === 'countdown') {
      matchEnded = this.checkMatchOutcome();
    }

    return { isEmpty: false, matchEnded, removedName, newHostName };
  }

  public setPlayerReady(socketId: string, ready: boolean): boolean {
    if (this.status !== 'lobby') return false;
    const p = this.players.get(socketId);
    if (!p) return false;
    p.ready = Boolean(ready);
    return true;
  }

  /**
   * Strictly host-authoritative lobby configuration.
   * Non-host clients and mid-match requests are unconditionally rejected.
   */
  public configureRoom(socketId: string, opts: LobbyConfigPayload): boolean {
    if (socketId !== this.hostId || this.status !== 'lobby') return false;

    if (typeof opts.maxPlayers === 'number' && Number.isFinite(opts.maxPlayers)) {
      this.maxPlayers = Math.max(
        Math.max(MIN_PLAYERS_TO_START, this.players.size),
        Math.min(8, Math.round(opts.maxPlayers)),
      );
    }

    if (opts.matchMode !== undefined && isValidMatchMode(opts.matchMode)) {
      this.matchMode = opts.matchMode;
    }

    if (opts.customConfig) {
      this.customConfig = sanitizeCustomConfig({
        ...this.customConfig,
        ...opts.customConfig,
      });
      if (opts.matchMode === undefined) {
        this.matchMode = 'custom';
      }
    }

    if (typeof opts.patientCount === 'number' && Number.isFinite(opts.patientCount)) {
      const clamped = Math.max(1, Math.min(6, Math.round(opts.patientCount)));
      if (this.matchMode === 'custom') {
        this.customConfig = sanitizeCustomConfig({
          ...this.customConfig,
          patientCount: clamped,
        });
      } else if (opts.matchMode === undefined && !opts.customConfig) {
        // Explicit patient count override switches into Custom Match so presets stay authentic
        this.matchMode = 'custom';
        this.customConfig = sanitizeCustomConfig({
          ...this.customConfig,
          patientCount: clamped,
        });
      }
    }

    if (opts.mapSeed !== undefined) {
      if (opts.mapSeed === null) {
        this.customMapSeed = null;
        this.mapSeed = normalizeMapSeed();
      } else if (typeof opts.mapSeed === 'number' && Number.isFinite(opts.mapSeed)) {
        this.customMapSeed = normalizeMapSeed(opts.mapSeed);
        this.mapSeed = this.customMapSeed;
      }
      this.layout = generateHospitalLayout(this.mapSeed, { room000Active: false });
      this.colliders = buildWorldColliders({
        room000Active: false,
        walls: this.layout.walls,
        doors: this.layout.doors,
        props: this.layout.props,
        lockers: this.layout.lockers,
      });
    }

    this.difficultyRules = resolveDifficultyRules(this.matchMode, this.customConfig);
    this.patientCount = this.difficultyRules.patientCount;
    return true;
  }

  public canStart(socketId: string): { ok: boolean; error?: string } {
    if (socketId !== this.hostId) {
      return { ok: false, error: 'Only the host can start the match.' };
    }
    if (this.status !== 'lobby') {
      return { ok: false, error: 'Match is not in lobby state.' };
    }
    if (this.players.size < MIN_PLAYERS_TO_START) {
      return {
        ok: false,
        error: `At least ${MIN_PLAYERS_TO_START} players required for Last Survivor Wins (4–8 recommended).`,
      };
    }
    for (const p of this.players.values()) {
      if (!p.ready) {
        return { ok: false, error: `Waiting for ${p.name} to mark Ready.` };
      }
    }
    return { ok: true };
  }

  /**
   * Simultaneous match spawning + 3-second synchronized countdown + randomized enemy spawns.
   */
  public startMatch(socketId: string): { ok: boolean; error?: string } {
    const check = this.canStart(socketId);
    if (!check.ok) return check;
    this.initializeMatchRun();
    return { ok: true };
  }

  /**
   * Host-triggered immediate Rematch from the Victory/Defeat screen with fresh randomized spawns.
   */
  public startRematch(socketId: string): { ok: boolean; error?: string } {
    if (socketId !== this.hostId) {
      return { ok: false, error: 'Only the host can initiate a rematch.' };
    }
    if (this.status !== 'ended') {
      return { ok: false, error: 'Match has not ended yet.' };
    }
    if (this.players.size < MIN_PLAYERS_TO_START) {
      return {
        ok: false,
        error: `At least ${MIN_PLAYERS_TO_START} connected players are required for a rematch.`,
      };
    }
    // Roll a fresh layout seed on rematch unless host intentionally locked a seed
    if (this.customMapSeed === null) {
      this.mapSeed = normalizeMapSeed();
    }
    this.initializeMatchRun();
    return { ok: true };
  }

  private initializeMatchRun(): void {
    this.status = 'countdown';
    this.countdownSec = COUNTDOWN_DURATION_SEC;
    this.elapsedSec = 0;
    this.breakerActivated = false;
    this.winner = null;
    this.winnerPlayerId = null;
    this.winnerPlayerName = null;
    this.endReason = null;
    this.eliminationCounter = 0;

    this.powerState = 'normal';
    this.powerEventRemainingSec = 0;
    this.blackoutCount = 0;
    this.ambientCue = null;
    this.activeEvents = [];
    this.temporarilyLockedDoors.clear();
    this.emergencyLightsActive = false;
    this.alarmActive = false;
    this.activeEventNotice = null;
    this.activeEventNoticeTimer = 0;

    this.nextAmbientEventTimer =
      this.difficultyRules.ambientEventMinSec +
      Math.random() * this.difficultyRules.ambientEventSpanSec;

    this.openDoors.clear();
    this.unlockedDoors.clear();
    this.collectedPickups.clear();
    this.sharedKeys.clear();

    // Generate authoritative seeded hospital layout + secrets synchronously for all clients
    if (this.customMapSeed !== null) {
      this.mapSeed = this.customMapSeed;
    } else if (!this.mapSeed) {
      this.mapSeed = normalizeMapSeed();
    }
    const secretSeed = ((this.mapSeed * 2654435761) >>> 0) || 17321;
    this.secrets = rollSharedMatchSecrets(secretSeed);
    this.layout = generateHospitalLayout(this.mapSeed, {
      room000Active: this.secrets.room000Active,
    });
    this.colliders = buildWorldColliders({
      room000Active: this.secrets.room000Active,
      walls: this.layout.walls,
      doors: this.layout.doors,
      props: this.layout.props,
      lockers: this.layout.lockers,
    });

    // Server-authoritative Random Match Event Scheduler with bounded per-match variety
    this.eventScheduler = new MatchEventScheduler({
      seed: this.mapSeed,
      frequency: this.difficultyRules.environmentalFrequency,
      routeShiftDoorIds: this.layout.routeShiftDoorIds,
      maxDistinctKindsPerMatch: this.layout.summary.eventBudget,
    });

    // Simultaneous spawn of all players at distinct unobstructed Reception Lobby slots
    let idx = 0;
    for (const p of this.players.values()) {
      const slot = LOBBY_SPAWN_SLOTS[idx % LOBBY_SPAWN_SLOTS.length];
      p.x = slot.x;
      p.y = slot.y;
      p.z = slot.z;
      p.yaw = slot.yaw;
      p.pitch = 0;
      p.anim = 'idle';
      p.isCrouching = false;
      p.isHiding = false;
      p.hidingLockerId = null;
      p.flashlightOn = true;
      p.alive = true;
      p.isGhost = false;
      p.survivalTimeSec = 0;
      p.eliminationOrder = null;
      p.doorsInteracted = 0;
      p.pickupsCollected = 0;
      p.hidesUsed = 0;
      idx += 1;
    }

    // Spawn multiple independent instances of THE PATIENT using dynamic layout spawn pool & waypoints
    const spawnPool = this.layout.patientSpawnWaypoints;
    this.patients = [];
    for (let i = 0; i < this.patientCount; i++) {
      const spawnWp = spawnPool[i % spawnPool.length];
      const seed = ((this.mapSeed * 31 + 1009 + i * 7919) >>> 0) % 900000 + 17;
      this.patients.push(
        new PatientInstance(
          `patient_${i + 1}`,
          spawnWp,
          seed,
          this.difficultyRules,
          this.layout.waypoints,
        ),
      );
    }
  }

  public returnToLobby(socketId: string): boolean {
    if (socketId !== this.hostId) return false;
    this.status = 'lobby';
    this.countdownSec = 0;
    this.winner = null;
    this.winnerPlayerId = null;
    this.winnerPlayerName = null;
    this.endReason = null;
    this.elapsedSec = 0;
    this.breakerActivated = false;
    this.powerState = 'normal';
    this.powerEventRemainingSec = 0;
    this.ambientCue = null;
    this.activeEvents = [];
    this.temporarilyLockedDoors.clear();
    this.emergencyLightsActive = false;
    this.alarmActive = false;
    this.activeEventNotice = null;
    this.eventScheduler = null;
    this.patients = [];
    this.secrets = createInactiveSharedSecrets();
    if (this.customMapSeed === null) {
      this.mapSeed = normalizeMapSeed();
    }
    this.layout = generateHospitalLayout(this.mapSeed, { room000Active: false });
    this.colliders = buildWorldColliders({
      room000Active: false,
      walls: this.layout.walls,
      doors: this.layout.doors,
      props: this.layout.props,
      lockers: this.layout.lockers,
    });
    for (const p of this.players.values()) {
      p.alive = true;
      p.isGhost = false;
      p.isHiding = false;
      p.hidingLockerId = null;
      p.ready = p.isHost;
    }
    return true;
  }

  /**
   * Validates and applies a client's movement/pose update.
   * Ghosts never affect world state or alive status.
   */
  public applyPlayerUpdate(socketId: string, payload: ClientPlayerUpdatePayload): void {
    if (this.status !== 'playing' && this.status !== 'countdown') return;
    const p = this.players.get(socketId);
    if (!p) return;

    if (
      !Number.isFinite(payload.x) ||
      !Number.isFinite(payload.y) ||
      !Number.isFinite(payload.z) ||
      !Number.isFinite(payload.yaw) ||
      !Number.isFinite(payload.pitch)
    ) {
      return;
    }

    // During countdown, allow looking around but keep spawn coordinates locked
    p.yaw = payload.yaw;
    p.pitch = Math.max(-1.5, Math.min(1.5, payload.pitch));
    if (this.status === 'countdown') return;

    // Clamp coordinates against the generated hospital bounds
    const b = this.layout.spectatorBounds;
    p.x = Math.max(b.minX - 1.5, Math.min(b.maxX + 1.5, payload.x));
    p.y = Math.max(-4.5, Math.min(3.5, payload.y));
    p.z = Math.max(b.minZ - 1.5, Math.min(b.maxZ + 1.5, payload.z));

    if (p.isGhost || !p.alive) {
      p.anim = 'ghost';
      p.isCrouching = false;
      p.isHiding = false;
      p.hidingLockerId = null;
      p.flashlightOn = false;
      return;
    }

    const wasHiding = p.isHiding;
    const validAnims = new Set(['idle', 'walk', 'sprint', 'crouch', 'hide']);
    p.anim = validAnims.has(payload.anim) ? payload.anim : 'idle';
    p.isCrouching = Boolean(payload.isCrouching);
    p.isHiding = Boolean(payload.isHiding);
    p.hidingLockerId = p.isHiding && typeof payload.hidingLockerId === 'string' ? payload.hidingLockerId : null;
    p.flashlightOn = Boolean(payload.flashlightOn);
    if (!wasHiding && p.isHiding) {
      p.hidesUsed += 1;
    }
  }

  /**
   * Server-authoritative world interaction (doors, pickups, B1 auxiliary breaker).
   * Strictly rejects ALL interactions from eliminated Ghost players!
   */
  public handleInteraction(
    socketId: string,
    payload: ClientInteractPayload,
  ): { ok: boolean; message?: string; sound?: ClientSoundPayload } {
    if (this.status !== 'playing') return { ok: false };
    const p = this.players.get(socketId);
    if (!p || !p.alive || p.isGhost) {
      return { ok: false, message: 'Ghost Spectators cannot interact with hospital objects.' };
    }

    if (payload.kind === 'door') {
      const door =
        this.layout.doors.find((d) => d.id === payload.targetId) ??
        (this.secrets.room000Active && payload.targetId === ROOM_000_DOOR.id
          ? ROOM_000_DOOR
          : undefined);
      if (!door) return { ok: false };
      const dist = Math.hypot(p.x - door.x, p.z - door.z);
      if (dist > 3.6 || Math.abs(p.y - door.y) > 1.8) {
        return { ok: false };
      }

      if (this.temporarilyLockedDoors.has(door.id)) {
        return {
          ok: false,
          message: `${door.label} temporarily sealed by Ward containment relay.`,
        };
      }

      const isLocked = door.locked && !this.unlockedDoors.has(door.id);
      if (isLocked) {
        if (door.requiredKeyId && this.sharedKeys.has(door.requiredKeyId)) {
          this.unlockedDoors.add(door.id);
          this.openDoors.add(door.id);
          p.doorsInteracted += 1;
          return {
            ok: true,
            message: `${p.name} unlocked ${door.label}`,
            sound: { x: door.x, y: door.y, z: door.z, kind: 'door' },
          };
        }
        return {
          ok: false,
          message: `Locked — Requires ${door.requiredKeyLabel ?? 'Key'}`,
        };
      }

      p.doorsInteracted += 1;
      if (this.openDoors.has(door.id)) {
        this.openDoors.delete(door.id);
        return {
          ok: true,
          message: `${p.name} closed ${door.label}`,
          sound: { x: door.x, y: door.y, z: door.z, kind: 'door' },
        };
      }
      this.openDoors.add(door.id);
      return {
        ok: true,
        message: `${p.name} opened ${door.label}`,
        sound: { x: door.x, y: door.y, z: door.z, kind: 'door' },
      };
    }

    if (payload.kind === 'pickup') {
      const pickup = this.layout.pickups.find((pk) => pk.id === payload.targetId);
      if (!pickup || this.collectedPickups.has(pickup.id)) return { ok: false };
      const dist = Math.hypot(p.x - pickup.x, p.z - pickup.z);
      if (dist > 3.6 || Math.abs(p.y - pickup.y) > 2.0) return { ok: false };

      this.collectedPickups.add(pickup.id);
      p.pickupsCollected += 1;
      if (pickup.type === 'key' && pickup.keyId) {
        this.sharedKeys.add(pickup.keyId);
        return { ok: true, message: `${p.name} acquired ${pickup.label}` };
      }
      return { ok: true, message: `Replaced battery cell (+${pickup.chargeAmount ?? 45}%)` };
    }

    // In Last Survivor Wins, flipping the B1 Breaker restores hospital lighting during an electrical failure
    // (at the risk of loud relay noise drawing THE PATIENT!).
    if (payload.kind === 'breaker' && payload.targetId === 'boiler_breaker') {
      const dist = Math.hypot(p.x - BOILER_BREAKER_POS.x, p.z - BOILER_BREAKER_POS.z);
      if (dist > 3.6 || Math.abs(p.y - BOILER_BREAKER_POS.y) > 1.8) return { ok: false };

      this.breakerActivated = true;
      this.eventScheduler?.stabilizePowerEvents();
      this.powerState = 'normal';
      this.powerEventRemainingSec = 0;
      this.emergencyLightsActive = false;
      this.activeEvents = this.eventScheduler?.getActiveEvents() ?? [];
      return {
        ok: true,
        message: `${p.name} reset the B1 Emergency Breaker — Ward lighting stabilized.`,
        sound: { x: BOILER_BREAKER_POS.x, y: BOILER_BREAKER_POS.y, z: BOILER_BREAKER_POS.z, kind: 'breaker' },
      };
    }

    return { ok: false };
  }

  /**
   * Routes suspicious player sound cues to all instances of THE PATIENT.
   * Ghosts never emit sound cues or influence enemy behavior.
   */
  public emitSound(socketId: string, sound: ClientSoundPayload): void {
    if (this.status !== 'playing') return;
    const p = this.players.get(socketId);
    if (!p || !p.alive || p.isGhost) return;
    if (!Number.isFinite(sound.x) || !Number.isFinite(sound.y) || !Number.isFinite(sound.z)) return;

    const baseRadius = SOUND_RADII[sound.kind] ?? 10;
    const radius =
      sound.kind === 'locker'
        ? baseRadius * this.difficultyRules.lockerNoiseMultiplier
        : baseRadius;
    const cue: SuspiciousSound = {
      x: sound.x,
      y: sound.y,
      z: sound.z,
      radius,
      timestamp: this.elapsedSec,
    };

    const basementDoor = this.layout.doors.find((d) => d.id === 'door_basement');
    const basementUnlocked = !basementDoor?.locked || this.unlockedDoors.has('door_basement');
    for (const patient of this.patients) {
      patient.hearSound(cue, basementUnlocked, this.temporarilyLockedDoors);
    }
  }

  /**
   * Triggers a specific synchronized match event if compatible with active events.
   */
  public triggerMatchEvent(kind: MatchEventKind): ActiveMatchEvent | null {
    if (!this.eventScheduler) return null;
    const ev = this.eventScheduler.triggerEvent(kind);
    if (!ev) return null;
    this.activeEvents = this.eventScheduler.getActiveEvents();
    this.activeEventNotice = ev.notice;
    this.activeEventNoticeTimer = Math.max(4.5, Math.min(7.0, ev.durationSec));
    if ((ev.kind === 'temp_door_lock' || ev.kind === 'route_shift') && ev.affectedDoorIds) {
      for (const doorId of ev.affectedDoorIds) {
        this.openDoors.delete(doorId);
      }
    }
    this.temporarilyLockedDoors = new Set(this.eventScheduler.getTemporarilyLockedDoors());
    this.emergencyLightsActive = this.activeEvents.some((e) => e.kind === 'emergency_lights');
    this.alarmActive = this.activeEvents.some((e) => e.kind === 'hospital_alarm');
    return ev;
  }

  /**
   * Authoritative server simulation step (20Hz):
   * - Runs synchronized 3-2-1 countdown
   * - Advances randomized lighting events, electrical failures & environmental sound cues
   * - Advances all independent instances of THE PATIENT
   * - Processes catches -> Ghost Spectator elimination & Last Survivor Wins outcome
   */
  public tick(dt: number): RoomTickEvents {
    const events: RoomTickEvents = {
      eliminations: [],
      matchEnded: false,
      countdownFinished: false,
      powerChanged: null,
      toast: null,
    };
    const safeDt = Math.min(Math.max(dt, 0), 0.1);

    if (this.status === 'countdown') {
      this.countdownSec = Math.max(0, this.countdownSec - safeDt);
      if (this.countdownSec <= 0) {
        this.status = 'playing';
        this.countdownSec = 0;
        events.countdownFinished = true;
      }
      return events;
    }

    if (this.status !== 'playing') return events;

    this.elapsedSec += safeDt;

    // Update live survival time for all living survivors
    for (const p of this.players.values()) {
      if (p.alive && !p.isGhost) {
        p.survivalTimeSec = Number(this.elapsedSec.toFixed(1));
      }
    }

    // 1. Server-Authoritative Random Match Event Scheduler (all 7 synchronized Stage 06 events)
    if (this.activeEventNoticeTimer > 0) {
      this.activeEventNoticeTimer = Math.max(0, this.activeEventNoticeTimer - safeDt);
      if (this.activeEventNoticeTimer <= 0) {
        this.activeEventNotice = null;
      }
    }

    if (this.eventScheduler) {
      const prevPower = this.powerState;
      const evTick = this.eventScheduler.update(safeDt);
      this.activeEvents = evTick.activeEvents;

      for (const started of evTick.started) {
        this.activeEventNotice = started.notice;
        this.activeEventNoticeTimer = Math.max(4.5, Math.min(7.0, started.durationSec));
        events.toast = started.notice;
        if (started.kind === 'power_outage') {
          this.blackoutCount += 1;
        }
        // Close any door newly sealed by temp_door_lock or route_shift
        if (
          (started.kind === 'temp_door_lock' || started.kind === 'route_shift') &&
          started.affectedDoorIds
        ) {
          for (const doorId of started.affectedDoorIds) {
            this.openDoors.delete(doorId);
          }
        }
      }

      for (const ended of evTick.ended) {
        if (ended.kind === 'power_outage') {
          events.toast = 'Auxiliary hospital lighting restored.';
        } else if (ended.kind === 'temp_door_lock' || ended.kind === 'route_shift') {
          events.toast = 'Containment relays released — interior doors unlocked.';
        }
      }

      // Derive synchronized lighting & lock flags cleanly from activeEvents
      const outageEv = this.activeEvents.find((e) => e.kind === 'power_outage');
      const surgeEv = this.activeEvents.find((e) => e.kind === 'electrical_surge');
      const emergEv = this.activeEvents.find((e) => e.kind === 'emergency_lights');
      const alarmEv = this.activeEvents.find((e) => e.kind === 'hospital_alarm');

      if (outageEv) {
        this.powerState = 'blackout';
        this.powerEventRemainingSec = outageEv.remainingSec;
      } else if (surgeEv) {
        this.powerState = 'surge';
        this.powerEventRemainingSec = surgeEv.remainingSec;
      } else {
        this.powerState = 'normal';
        this.powerEventRemainingSec = 0;
      }
      if (this.powerState !== prevPower) {
        events.powerChanged = this.powerState;
      }
      this.emergencyLightsActive = Boolean(emergEv);
      this.alarmActive = Boolean(alarmEv);
      this.temporarilyLockedDoors = new Set(this.eventScheduler.getTemporarilyLockedDoors());
    }

    // 2. Synchronized Randomized Ambient Environmental Sound Events (scaled by DifficultyRules)
    this.nextAmbientEventTimer -= safeDt;
    if (this.nextAmbientEventTimer <= 0) {
      this.nextAmbientEventTimer =
        this.difficultyRules.ambientEventMinSec +
        Math.random() * this.difficultyRules.ambientEventSpanSec;
      const wpList = this.layout.waypoints;
      const wp = wpList[Math.floor(Math.random() * wpList.length)];
      const kind = AMBIENT_KINDS[Math.floor(Math.random() * AMBIENT_KINDS.length)];
      this.ambientCueSeq += 1;
      this.ambientCue = {
        id: this.ambientCueSeq,
        kind,
        x: wp.x,
        z: wp.z,
      };
    }

    // 3. Build list of targetable living non-ghost survivors
    const survivors: TargetableSurvivor[] = [];
    for (const p of this.players.values()) {
      survivors.push({
        id: p.id,
        x: p.x,
        y: p.y,
        z: p.z,
        alive: p.alive,
        isGhost: p.isGhost,
        isHiding: p.isHiding,
        isCrouching: p.isCrouching,
        flashlightOn: p.flashlightOn,
      });
    }

    // Track current claimed chase targets so independent instances naturally spread across different players
    const claimedTargets = new Map<string, number>();
    for (const patient of this.patients) {
      if (patient.state === 'chase' && patient.targetPlayerId) {
        claimedTargets.set(
          patient.targetPlayerId,
          (claimedTargets.get(patient.targetPlayerId) ?? 0) + 1,
        );
      }
    }

    const basementDoorLocked = Boolean(
      this.layout.doors.find((d) => d.id === 'door_basement')?.locked,
    );
    const lockedDoorIds = new Set<string>();
    for (const d of this.layout.doors) {
      if (d.locked && !this.unlockedDoors.has(d.id)) {
        lockedDoorIds.add(d.id);
      }
    }

    // 4. Step each independent instance of THE PATIENT
    for (const patient of this.patients) {
      const { caughtPlayerId } = patient.step(
        safeDt,
        survivors,
        this.colliders,
        this.openDoors,
        this.unlockedDoors,
        claimedTargets,
        this.temporarilyLockedDoors,
        basementDoorLocked,
        lockedDoorIds,
      );

      if (caughtPlayerId) {
        const victim = this.players.get(caughtPlayerId);
        if (victim && victim.alive && !victim.isGhost) {
          this.eliminationCounter += 1;
          victim.alive = false;
          victim.isGhost = true;
          victim.isHiding = false;
          victim.hidingLockerId = null;
          victim.flashlightOn = false;
          victim.anim = 'ghost';
          victim.eliminationOrder = this.eliminationCounter;
          victim.survivalTimeSec = Number(this.elapsedSec.toFixed(1));

          const survEntry = survivors.find((s) => s.id === caughtPlayerId);
          if (survEntry) {
            survEntry.alive = false;
            survEntry.isGhost = true;
          }

          const remainingAlive = this.getAliveCount();
          events.eliminations.push({
            playerId: victim.id,
            playerName: victim.name,
            patientId: patient.id,
            remainingAlive,
          });
        }
      }
    }

    events.matchEnded = this.checkMatchOutcome();
    return events;
  }

  public getAliveCount(): number {
    let alive = 0;
    for (const p of this.players.values()) {
      if (p.alive && !p.isGhost) alive += 1;
    }
    return alive;
  }

  /**
   * CORE GAME MODE: LAST SURVIVOR WINS.
   * When only one player remains alive, that player is immediately declared the winner.
   */
  private checkMatchOutcome(): boolean {
    if (this.status !== 'playing' && this.status !== 'countdown') return false;

    const livingPlayers = Array.from(this.players.values()).filter((p) => p.alive && !p.isGhost);
    if (livingPlayers.length === 1) {
      const champion = livingPlayers[0];
      champion.survivalTimeSec = Number(this.elapsedSec.toFixed(1));
      this.status = 'ended';
      this.countdownSec = 0;
      this.winner = 'survivor';
      this.winnerPlayerId = champion.id;
      this.winnerPlayerName = champion.name;
      this.endReason = `${champion.name} is the last survivor of Ward 09.`;
      return true;
    }

    if (livingPlayers.length === 0) {
      this.status = 'ended';
      this.countdownSec = 0;
      this.winner = 'patients';
      this.winnerPlayerId = null;
      this.winnerPlayerName = null;
      this.endReason = 'No survivors remained in Ward 09.';
      return true;
    }

    return false;
  }

  public getSnapshot(): RoomStateSnapshot {
    return {
      roomCode: this.roomCode,
      hostId: this.hostId,
      status: this.status,
      countdownSec: Number(this.countdownSec.toFixed(2)),
      maxPlayers: this.maxPlayers,
      patientCount: this.patientCount,
      matchMode: this.matchMode,
      isCustomMatch: this.difficultyRules.isCustom,
      customConfig: { ...this.customConfig },
      difficultyRules: { ...this.difficultyRules },
      elapsedSec: Number(this.elapsedSec.toFixed(2)),
      breakerActivated: this.breakerActivated,
      winner: this.winner,
      winnerPlayerId: this.winnerPlayerId,
      winnerPlayerName: this.winnerPlayerName,
      endReason: this.endReason,
      powerState: this.powerState,
      powerEventRemainingSec: Number(this.powerEventRemainingSec.toFixed(2)),
      blackoutCount: this.blackoutCount,
      ambientCue: this.ambientCue,
      players: Array.from(this.players.values()),
      patients: this.patients.map((pt) => pt.toNetworkState()),
      openDoors: Array.from(this.openDoors),
      unlockedDoors: Array.from(this.unlockedDoors),
      collectedPickups: Array.from(this.collectedPickups),
      secrets: { ...this.secrets },
      mapSeed: this.mapSeed,
      layoutSummary: {
        ...this.layout.summary,
        activeShortcuts: [...this.layout.summary.activeShortcuts],
      },
      activeEvents: this.activeEvents.map((e) => ({
        ...e,
        affectedDoorIds: e.affectedDoorIds ? [...e.affectedDoorIds] : undefined,
      })),
      temporarilyLockedDoors: Array.from(this.temporarilyLockedDoors),
      emergencyLightsActive: this.emergencyLightsActive,
      alarmActive: this.alarmActive,
      activeEventNotice: this.activeEventNotice,
    };
  }
}

export class RoomRegistry {
  public rooms = new Map<string, GameRoom>();
  private socketToRoom = new Map<string, string>();

  public createRoom(
    hostId: string,
    hostName: string,
    maxPlayers = 8,
    patientCount?: number,
    matchMode: MatchModeId = 'medium',
    customConfig?: Partial<CustomMatchConfig>,
  ): GameRoom {
    this.leaveRoom(hostId);
    const code = generateRoomCode(new Set(this.rooms.keys()));
    const room = new GameRoom(
      code,
      hostId,
      hostName,
      maxPlayers,
      patientCount,
      matchMode,
      customConfig,
    );
    this.rooms.set(code, room);
    this.socketToRoom.set(hostId, code);
    return room;
  }

  public joinRoom(
    socketId: string,
    rawCode: string,
    playerName: string,
  ): { ok: boolean; room?: GameRoom; error?: string } {
    const code = sanitizeRoomCode(rawCode);
    if (code.length < 4) {
      return { ok: false, error: 'Enter a valid 4-character room code.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" was not found.` };
    }
    this.leaveRoom(socketId);
    const res = room.addPlayer(socketId, playerName, false);
    if (!res.ok) return { ok: false, error: res.error };
    this.socketToRoom.set(socketId, code);
    return { ok: true, room };
  }

  public getRoomForSocket(socketId: string): GameRoom | undefined {
    const code = this.socketToRoom.get(socketId);
    return code ? this.rooms.get(code) : undefined;
  }

  public leaveRoom(socketId: string): {
    room?: GameRoom;
    deleted: boolean;
    removedName: string | null;
    newHostName: string | null;
  } {
    const code = this.socketToRoom.get(socketId);
    if (!code) return { deleted: false, removedName: null, newHostName: null };
    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(code);
    if (!room) return { deleted: false, removedName: null, newHostName: null };

    const { isEmpty, removedName, newHostName } = room.removePlayer(socketId);
    if (isEmpty) {
      this.rooms.delete(code);
      return { deleted: true, removedName, newHostName: null };
    }
    return { room, deleted: false, removedName, newHostName };
  }
}
