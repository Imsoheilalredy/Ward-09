import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ActiveNote, GamePhase, HudSnapshot, PlayerSimulationState, ZoneId } from './types';
import {
  buildWorldColliders,
  getZoneAt,
  NOTES,
  PICKUPS,
} from './worldLayout';
import {
  clampLockerLook,
  computeLockerHeadOffset,
  createInitialPlayerState,
  LOW_BATTERY_THRESHOLD,
  stepPlayerSimulation,
  toggleCrouch,
  toggleFlashlight,
} from './playerState';
import { createMaterialLibrary, MaterialLibrary } from './textures';
import { buildHospitalWorld, BuiltWorld } from './worldBuilder';
import { AudioManager } from './audioManager';
import { InteractionSystem } from './interactionSystem';
import { PlayerController } from './playerController';
import {
  ApparitionActor,
  createApparitionActor,
  createPatientActor,
  createPatientSharedAssets,
  createSurvivorActor,
  createSurvivorSharedAssets,
  PatientActor,
  PatientSharedAssets,
  SurvivorActor,
  SurvivorSharedAssets,
  updatePatientActor,
  updateSurvivorActor,
} from './characterModels';
import { DEFAULT_SETTINGS, GameSettings } from './settings';
import { ActiveJumpscareEvent, JumpscareDirector } from './jumpscareSystem';
import { CustomMatchConfig, DifficultyRules, MatchModeId, resolveDifficultyRules } from '../shared/difficulty';
import { PatientInstance, SuspiciousSound, TargetableSurvivor } from '../server/patientAI';
import {
  buildNoteWithSecrets,
  createInactiveLocalSecrets,
  createInactiveSharedSecrets,
  LocalPlayerSecrets,
  PHANTOM_INTERCOM_LINES,
  rollLocalPlayerSecrets,
  rollSharedMatchSecrets,
  selectUnvisitedWatcherVantage,
  SharedMatchSecrets,
  WatcherCameraVantage,
} from '../shared/secrets';
import {
  ClientInteractPayload,
  ClientPlayerUpdatePayload,
  ClientSoundPayload,
  MatchStatus,
  PlayerAnimState,
  PlayerEliminatedEvent,
  PowerEventState,
  RoomStateSnapshot,
} from '../shared/multiplayerTypes';
import {
  clampToSpectatorBounds,
  formatSeedCode,
  GeneratedHospitalLayout,
  generateHospitalLayout,
  normalizeMapSeed,
} from '../shared/hospitalGenerator';
import { ActiveMatchEvent, MatchEventKind, MatchEventScheduler } from '../shared/matchEvents';
import { ActivePerceptionCue, PerceptionSystem } from './perceptionSystem';
import { evaluateEnemyProximityHorror } from './proximityHorror';

const KEY_LABELS: Record<string, string> = {
  key_supply: 'Supply Room Key',
  key_basement: 'Basement Key',
};

export interface MultiplayerEngineHooks {
  onSendUpdate: (payload: ClientPlayerUpdatePayload) => void;
  onSendInteract: (
    payload: ClientInteractPayload,
  ) => Promise<{ ok: boolean; message?: string }>;
  onEmitSound: (payload: ClientSoundPayload) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

export class Ward09Engine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private fog: THREE.FogExp2;
  private camera: THREE.PerspectiveCamera;
  private materials: MaterialLibrary;
  private maxAniso = 1;
  private world: BuiltWorld;
  private audio: AudioManager;
  private interaction: InteractionSystem;
  private controller: PlayerController;

  // Stage 06 Dynamic Seeded Hospital Layout, Match Events, Perception & Proximity Horror
  private currentMapSeed: number;
  private currentLayout: GeneratedHospitalLayout;
  private soloEventScheduler: MatchEventScheduler | null = null;
  private soloPowerState: PowerEventState = 'normal';
  private temporarilyLockedDoors = new Set<string>();
  private emergencyLightsActive = false;
  private alarmActive = false;
  private alarmPulseCooldown = 0;
  private activeEventLabel: string | null = null;
  private activeEventNotice: string | null = null;
  private seenMatchEventIds = new Set<number>();
  private perceptionSystem = new PerceptionSystem(Date.now() % 2147483640);
  private perceptionActor: ApparitionActor;
  private perceptionDistortion = 0;
  private perceptionFovOffset = 0;
  private perceptionRollOffset = 0;
  private proximityFlashlightMult = 1;
  private proximityFlashlightUnstable = false;
  private proximityAmbientLowpassHz = 2400;
  private ghostBoundaryHit = false;

  // Stage 02/03 Character Actors (strictly ONE shared design for THE PATIENT + pooled Survivors)
  private patientAssets: PatientSharedAssets;
  private survivorAssets: SurvivorSharedAssets;
  private patientActors = new Map<string, PatientActor>();
  private survivorActors = new Map<string, SurvivorActor>();
  private apparition: ApparitionActor;
  private reflectionActor: ApparitionActor;

  // Stage 04 Settings, Jumpscare Director, PA Intercom & Transition Animations
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private jumpscareDirector = new JumpscareDirector(Date.now() % 2147483640);
  private spawnIntroTimer = 0;
  private ghostTransitionTimer = 0;
  private chaseTransitionTimer = 0;
  private wasChasedNear = false;
  private eliminationTiltTimer = 0;
  private cameraTrauma = 0;
  private jumpscarePulse = 0;
  private localLightDip = 0;
  private paCooldown = 28.0;
  private paAnnouncementText: string | null = null;
  private paAnnouncementTimer = 0;

  // Stage 05.5 Smooth Locker Transition & Rare Secrets (Shared + Client-Local)
  private lockerCamStartPos = new THREE.Vector3();
  private lockerCamBlend = 1;
  private readonly lockerTransitionDuration = 0.26;
  private forceAllSecrets = false;
  private sharedSecrets: SharedMatchSecrets = createInactiveSharedSecrets();
  private localSecrets: LocalPlayerSecrets = createInactiveLocalSecrets();
  private appliedRoom000Active = false;
  private visitedZones = new Set<ZoneId>();
  private reflectionSeen = false;
  private reflectionConsumed = false;
  private watcherRenderTarget: THREE.WebGLRenderTarget | null = null;
  private watcherCamera: THREE.PerspectiveCamera | null = null;
  private watcherMaterial: THREE.ShaderMaterial | null = null;
  private watcherCrtOrigMat: THREE.Material | THREE.Material[] | null = null;
  private watcherLastRender = -10;
  private watcherVantage: WatcherCameraVantage | null = null;

  private colliders = buildWorldColliders();
  private playerState: PlayerSimulationState = createInitialPlayerState();
  private phase: GamePhase = 'title';
  private modalOpen = false;
  private activeNote: ActiveNote | null = null;
  private pointerLocked = false;
  private statusToast: string | null = null;
  private toastTimer = 0;

  // Stage 02/03 Multiplayer, Countdown, Power Events & Ghost Mode state
  private isMultiplayer = false;
  private localPlayerId: string | null = null;
  private roomSnapshot: RoomStateSnapshot | null = null;
  private networkHooks: MultiplayerEngineHooks | null = null;
  private isGhost = false;
  private ghostSpectateMode: 'follow' | 'freecam' = 'follow';
  private spectateTargetId: string | null = null;
  private ghostCamX = 0;
  private ghostCamY = 1.7;
  private ghostCamZ = 9.0;
  private dangerLevel = 0;
  private eliminationFlashTimer = 0;
  private lastNetSend = 0;
  private sprintSoundCooldown = 0;
  private lastPowerState: PowerEventState = 'normal';
  private lastAmbientCueId = 0;
  private lastCountdownInt = 0;
  private lastMatchStatus: MatchStatus = 'lobby';
  private connectionLost = false;
  private activeDifficultyRules: DifficultyRules = resolveDifficultyRules('medium');

  // Solo Survival & Escape mode state (client-side PatientInstance AI)
  private soloPatients: PatientInstance[] = [];
  private soloElapsedSec = 0;
  private soloBreakerActivated = false;
  private soloOutcome: 'playing' | 'escaped' | 'caught' = 'playing';
  private soloHidesUsed = 0;
  private soloDoorsInteracted = 0;

  // Flashlight rig
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightBeamCone: THREE.Mesh;
  private flashlightBeamMat: THREE.MeshBasicMaterial;
  private flashlightFill: THREE.PointLight;

  // Reusable scratch math helpers (Zero GC in render loop)
  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _up = new THREE.Vector3(0, 1, 0);
  private _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private _flashPos = new THREE.Vector3();
  private _flashLook = new THREE.Vector3();
  private _smoothedFlashLook = new THREE.Vector3(0, 1.5, 4);

  // Timing & pacing
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private lastHudPublish = 0;
  private currentFov = 72;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void, autoStart = false) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobileDevice = detectMobileDevice();

    // 1. Renderer setup (ACES Filmic, sRGB, software-WebGL & mid-range Android GPU guards)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    const maxDpr = this.isSoftwareGl ? 1 : this.isMobileDevice ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    const enableShadows = !this.isSoftwareGl && !this.isMobileDevice;
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'ward09-canvas');
    container.appendChild(this.renderer.domElement);

    // 2. Scene, atmospheric volumetric-style fog & studio RoomEnvironment
    this.scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x090d0c);
    this.scene.background = fogColor;
    this.fog = new THREE.FogExp2(0x090d0c, 0.064);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.24;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0x52655d, 0x141817, 0.42);
    this.scene.add(hemi);

    // 3. Camera (tight near plane so physical 3D locker slats and interior never clip)
    this.camera = new THREE.PerspectiveCamera(72, width / height, 0.05, 46);
    this.scene.add(this.camera);

    // 4. Flashlight SpotLight
    this.flashlight = new THREE.SpotLight(0xefe8d2, 9.5, 22, Math.PI / 5.4, 0.62, 1.55);
    this.flashlight.castShadow = enableShadows;
    if (this.flashlight.castShadow) {
      this.flashlight.shadow.mapSize.width = 1024;
      this.flashlight.shadow.mapSize.height = 1024;
      this.flashlight.shadow.camera.near = 0.25;
      this.flashlight.shadow.camera.far = 22;
      this.flashlight.shadow.bias = -0.0005;
      this.flashlight.shadow.normalBias = 0.02;
    }
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.flashlightFill = new THREE.PointLight(0xe4dec6, 1.35, 6.0, 1.85);
    this.scene.add(this.flashlightFill);

    const beamGeo = new THREE.BufferGeometry();
    this.flashlightBeamMat = new THREE.MeshBasicMaterial({ visible: false });
    this.flashlightBeamCone = new THREE.Mesh(beamGeo, this.flashlightBeamMat);
    this.flashlightBeamCone.visible = false;

    // 5. Materials, Seeded Modular Hospital World, Shared Character Assets, Audio, Interaction & Controller
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.materials = createMaterialLibrary(this.maxAniso);

    const urlParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const rawSeedParam = urlParams?.get('seed');
    const parsedSeed = rawSeedParam ? Number.parseInt(rawSeedParam, 10) : NaN;
    this.currentMapSeed = Number.isFinite(parsedSeed)
      ? normalizeMapSeed(parsedSeed)
      : normalizeMapSeed((Date.now() ^ Math.floor(Math.random() * 999999)) >>> 0);
    this.currentLayout = generateHospitalLayout(this.currentMapSeed, { room000Active: false });
    this.world = buildHospitalWorld(this.scene, this.materials, this.maxAniso, this.currentLayout);
    this.colliders = buildWorldColliders({
      room000Active: false,
      walls: this.currentLayout.walls,
      doors: this.currentLayout.doors,
      props: this.currentLayout.props,
      lockers: this.currentLayout.lockers,
    });
    if (this.world.crtScreenMesh) {
      this.watcherCrtOrigMat = this.world.crtScreenMesh.material;
    }
    document.body.dataset.mapSeed = String(this.currentMapSeed);
    document.body.dataset.topology = this.currentLayout.topologyId;

    this.patientAssets = createPatientSharedAssets();
    this.survivorAssets = createSurvivorSharedAssets();
    this.apparition = createApparitionActor(this.patientAssets);
    this.scene.add(this.apparition.root);
    this.reflectionActor = createApparitionActor(this.patientAssets);
    this.scene.add(this.reflectionActor.root);
    this.perceptionActor = createApparitionActor(this.patientAssets);
    this.scene.add(this.perceptionActor.root);
    this.forceAllSecrets = urlParams?.get('secrets') === 'all';
    this.audio = new AudioManager();
    this.audio.applySettings(this.settings);
    this.interaction = new InteractionSystem();

    this.controller = new PlayerController(
      this.renderer.domElement,
      {
        onInteract: () => this.handleInteract(),
        onToggleFlashlight: () => this.handleToggleFlashlight(),
        onToggleCrouch: () => this.handleToggleCrouch(),
        onTogglePause: () => this.handleEscapeOrPause(),
        onToggleMute: () => this.toggleMute(),
        onStartFromTitle: () => {
          if (!this.modalOpen) {
            this.startGame();
          }
        },
        onGhostPrevTarget: () => this.cycleGhostSpectateTarget(-1),
        onGhostNextTarget: () => {
          if (this.isGhost && this.ghostSpectateMode !== 'freecam') {
            this.cycleGhostSpectateTarget(1);
          }
        },
        onGhostToggleCam: () => this.toggleGhostCameraMode(),
        onPointerLockChange: (locked) => {
          this.pointerLocked = locked;
          this.publishHud(true);
        },
        onUserGesture: () => {
          this.audio.unlock();
        },
      },
      () => this.phase === 'playing' && !this.activeNote && !this.modalOpen,
      () => this.phase === 'title' && !this.modalOpen,
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    if (autoStart) {
      this.startGame(false, false);
    } else {
      this.setBodyState('title');
      this.publishHud(true);
    }

    this.lastTimestamp = performance.now();
    this.tick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private setBodyState(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    document.body.dataset.mode = this.isMultiplayer ? 'multiplayer' : 'solo';
    document.body.dataset.ghost = String(this.isGhost);
    document.body.dataset.hiding = String(this.playerState.isHiding);
    document.body.dataset.crouching = String(this.playerState.isCrouching);
    document.body.dataset.flashlight = String(this.playerState.flashlightOn);
    document.body.dataset.difficulty = this.activeDifficultyRules.mode;
  }

  private showToast(msg: string): void {
    if (!msg) return;
    this.statusToast = msg;
    this.toastTimer = 3.0;
    this.publishHud(true);
  }

  // === PUBLIC CONTROLS FOR REACT UI, MULTIPLAYER & MOBILE TOUCH ===

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.controller.clearInputs();
      this.controller.exitPointerLock();
    }
  }

  public showServerToast(msg: string): void {
    this.showToast(msg);
  }

  public setConnectionLost(lost: boolean): void {
    if (this.connectionLost === lost) return;
    this.connectionLost = lost;
    this.publishHud(true);
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.controller.setSensitivity(this.settings.sensitivity);
    this.audio.applySettings(this.settings);
    this.publishHud(true);
  }

  public playMatchOutcomeCue(won: boolean): void {
    this.audio.unlock();
    if (won) {
      this.audio.playVictoryCue();
    } else {
      this.audio.playDefeatCue();
    }
  }

  private getLocalPlayerName(): string {
    if (this.isMultiplayer && this.roomSnapshot && this.localPlayerId) {
      const me = this.roomSnapshot.players.find((pl) => pl.id === this.localPlayerId);
      if (me?.name) return me.name;
    }
    try {
      const stored = localStorage.getItem('ward09_player_name');
      if (stored && stored.trim().length > 0) return stored.trim();
    } catch {
      // ignore storage errors
    }
    return 'Survivor';
  }

  private getMatchPlayerNames(): string[] {
    if (this.isMultiplayer && this.roomSnapshot && this.roomSnapshot.players.length > 0) {
      return this.roomSnapshot.players.map((pl) => pl.name);
    }
    return [this.getLocalPlayerName()];
  }

  private applyHospitalLayout(seed: number, room000Active: boolean): void {
    const normalizedSeed = normalizeMapSeed(seed);
    if (
      normalizedSeed === this.currentMapSeed &&
      room000Active === this.appliedRoom000Active
    ) {
      return;
    }
    this.resetWatcherScreen();
    this.world.dispose();
    this.currentMapSeed = normalizedSeed;
    this.appliedRoom000Active = room000Active;
    this.currentLayout = generateHospitalLayout(normalizedSeed, { room000Active });
    this.world = buildHospitalWorld(this.scene, this.materials, this.maxAniso, this.currentLayout);
    this.world.setRoom000Active(room000Active);
    this.watcherCrtOrigMat = this.world.crtScreenMesh?.material ?? null;
    this.world.setFrozenClockTime(this.sharedSecrets.frozenClockTime);
    this.colliders = buildWorldColliders({
      room000Active,
      walls: this.currentLayout.walls,
      doors: this.currentLayout.doors,
      props: this.currentLayout.props,
      lockers: this.currentLayout.lockers,
    });
    document.body.dataset.mapSeed = String(this.currentMapSeed);
    document.body.dataset.topology = this.currentLayout.topologyId;
    document.body.dataset.room000 = String(room000Active);
  }

  private applySharedSecrets(secrets: SharedMatchSecrets): void {
    this.sharedSecrets = secrets;
    if (this.appliedRoom000Active !== secrets.room000Active) {
      this.applyHospitalLayout(this.currentMapSeed, secrets.room000Active);
    } else {
      this.world.setRoom000Active(secrets.room000Active);
    }
    this.world.setFrozenClockTime(secrets.frozenClockTime);
    document.body.dataset.room000 = String(secrets.room000Active);
    document.body.dataset.frozenClock = secrets.frozenClockTime ?? '';
  }

  private resetWatcherScreen(): void {
    if (this.world.crtScreenMesh && this.watcherCrtOrigMat) {
      this.world.crtScreenMesh.material = this.watcherCrtOrigMat;
    }
  }

  private rollLocalSecretsForSession(seed: number): void {
    this.localSecrets = rollLocalPlayerSecrets(seed, this.forceAllSecrets);
    this.visitedZones.clear();
    this.reflectionSeen = false;
    this.reflectionConsumed = false;
    this.reflectionActor.root.visible = false;
    this.watcherLastRender = -10;
    this.watcherVantage = null;
    if (!this.localSecrets.watcherMonitorActive) {
      this.resetWatcherScreen();
    }
  }

  private rollSoloSecrets(): void {
    const seed = this.currentMapSeed;
    this.applySharedSecrets(rollSharedMatchSecrets(seed, this.forceAllSecrets));
    this.rollLocalSecretsForSession((seed * 2654435761) >>> 0);
  }

  private initSoloEventScheduler(): void {
    this.seenMatchEventIds.clear();
    this.temporarilyLockedDoors.clear();
    this.emergencyLightsActive = false;
    this.alarmActive = false;
    this.alarmPulseCooldown = 0;
    this.soloPowerState = 'normal';
    this.activeEventLabel = null;
    this.activeEventNotice = null;
    this.soloEventScheduler = new MatchEventScheduler({
      seed: (this.currentMapSeed ^ 0x51a7) >>> 0,
      frequency: this.activeDifficultyRules.environmentalFrequency,
      routeShiftDoorIds: this.currentLayout.routeShiftDoorIds,
      maxDistinctKindsPerMatch: this.currentLayout.summary.eventBudget,
    });

    // Optional deterministic URL test hook (?event=emergency_lights etc.) for solo verification
    if (typeof window !== 'undefined') {
      const evParam = new URLSearchParams(window.location.search).get('event') as MatchEventKind | null;
      if (
        evParam &&
        [
          'power_outage',
          'emergency_lights',
          'hospital_alarm',
          'temp_door_lock',
          'intercom_broadcast',
          'electrical_surge',
          'route_shift',
        ].includes(evParam)
      ) {
        const started = this.soloEventScheduler.triggerEvent(evParam);
        if (started) {
          this.handleStartedMatchEvent(started, true);
          this.syncSoloEventFlags(this.soloEventScheduler.getActiveEvents());
        }
      }
    }
  }

  private syncSoloEventFlags(activeEvents: ActiveMatchEvent[]): void {
    const outageEv = activeEvents.find((e) => e.kind === 'power_outage');
    const surgeEv = activeEvents.find((e) => e.kind === 'electrical_surge');
    const emergEv = activeEvents.find((e) => e.kind === 'emergency_lights');
    const alarmEv = activeEvents.find((e) => e.kind === 'hospital_alarm');

    const nextPower: PowerEventState = outageEv ? 'blackout' : surgeEv ? 'surge' : 'normal';
    if (nextPower !== this.soloPowerState) {
      this.soloPowerState = nextPower;
      this.audio.playPowerEventSound(nextPower);
    }
    this.emergencyLightsActive = Boolean(emergEv);
    this.alarmActive = Boolean(alarmEv);
    this.temporarilyLockedDoors = new Set(
      this.soloEventScheduler?.getTemporarilyLockedDoors() ?? [],
    );
    this.activeEventLabel = activeEvents[0]?.label ?? null;
    this.activeEventNotice = activeEvents[0]?.notice ?? null;
    document.body.dataset.activeEvent = this.activeEventLabel ?? '';
  }

  private handleStartedMatchEvent(ev: ActiveMatchEvent, isSolo: boolean): void {
    if (this.seenMatchEventIds.has(ev.id)) return;
    this.seenMatchEventIds.add(ev.id);

    if (ev.kind === 'intercom_broadcast' && ev.intercomLine) {
      const speakerAnchors = [
        { x: 0, y: 0, z: 6.5 },
        { x: 0, y: 0, z: -8.5 },
        { x: 10.5, y: 0, z: -8.5 },
      ];
      const chosen = speakerAnchors[ev.id % speakerAnchors.length];
      this.paAnnouncementText = this.audio.playHospitalAnnouncement(
        chosen.x,
        chosen.y,
        chosen.z,
        ev.intercomLine,
      );
      this.paAnnouncementTimer = 6.2;
    } else if (ev.kind === 'temp_door_lock' || ev.kind === 'route_shift') {
      this.audio.playContainmentLockSound();
      if (isSolo && ev.affectedDoorIds) {
        for (const doorId of ev.affectedDoorIds) {
          this.playerState.openDoors.delete(doorId);
        }
      }
    } else if (ev.kind === 'hospital_alarm') {
      this.audio.playHospitalAlarmPulse(this.settings.reducedIntensity);
      this.alarmPulseCooldown = 2.4;
    }
  }

  public requestPointerLock(): void {
    this.audio.unlock();
    if (this.phase === 'playing' && !this.activeNote && !this.modalOpen) {
      this.controller.requestPointerLock();
    }
  }

  private spawnSoloPatients(): void {
    this.clearNetworkActors();
    this.soloPatients = [];
    const spawnPool = this.currentLayout.patientSpawnWaypoints;
    const count = this.activeDifficultyRules.patientCount;
    for (let i = 0; i < count; i++) {
      const spawnWp = spawnPool[i % spawnPool.length];
      const seed = ((this.currentMapSeed * 31 + 1009 + i * 7919) >>> 0) % 900000 + 17;
      const pt = new PatientInstance(
        `solo_patient_${i + 1}`,
        spawnWp,
        seed,
        this.activeDifficultyRules,
        this.currentLayout.waypoints,
      );
      this.soloPatients.push(pt);
      const actor = createPatientActor(pt.id, this.patientAssets);
      this.scene.add(actor.root);
      this.patientActors.set(pt.id, actor);
    }
  }

  private emitSoloSound(sound: ClientSoundPayload): void {
    if (this.isMultiplayer || this.phase !== 'playing' || this.soloOutcome !== 'playing') return;
    const baseRadii: Record<ClientSoundPayload['kind'], number> = {
      sprint: 11.5,
      door: 13.0,
      locker: 10.5,
      breaker: 19.0,
    };
    const baseRadius = baseRadii[sound.kind] ?? 10;
    const radius =
      sound.kind === 'locker'
        ? baseRadius * this.activeDifficultyRules.lockerNoiseMultiplier
        : baseRadius;
    const cue: SuspiciousSound = {
      x: sound.x,
      y: sound.y,
      z: sound.z,
      radius,
      timestamp: this.soloElapsedSec,
    };
    const basementDoor = this.currentLayout.doors.find((d) => d.id === 'door_basement');
    const basementUnlocked = !basementDoor?.locked || this.playerState.unlockedDoors.has('door_basement');
    for (const pt of this.soloPatients) {
      pt.hearSound(cue, basementUnlocked, this.temporarilyLockedDoors);
    }
  }

  private handleSoloBreaker(): { activated: boolean; toast: string } {
    if (this.soloBreakerActivated) {
      return {
        activated: false,
        toast: 'Breaker already online — escape through the Reception South Exit!',
      };
    }
    this.soloBreakerActivated = true;
    this.soloEventScheduler?.stabilizePowerEvents();
    this.soloPowerState = 'normal';
    this.emergencyLightsActive = false;
    this.emitSoloSound({ x: 1.84, y: -3.4, z: -34.5, kind: 'breaker' });
    this.audio.playPowerEventSound('normal');
    return {
      activated: true,
      toast: 'B1 Emergency Breaker online! Return to the Reception South Exit to escape!',
    };
  }

  public startSoloWithConfig(opts: {
    matchMode: MatchModeId;
    customConfig?: Partial<CustomMatchConfig>;
    seed?: number | null;
    requestLock?: boolean;
  }): void {
    this.isMultiplayer = false;
    this.activeDifficultyRules = resolveDifficultyRules(opts.matchMode, opts.customConfig);
    const chosenSeed = normalizeMapSeed(opts.seed);
    this.applyHospitalLayout(chosenSeed, false);
    this.resetWorldVisuals();
    this.playerState = createInitialPlayerState();
    this.soloElapsedSec = 0;
    this.soloBreakerActivated = false;
    this.soloOutcome = 'playing';
    this.soloHidesUsed = 0;
    this.soloDoorsInteracted = 0;
    this.dangerLevel = 0;
    this.wasChasedNear = false;
    this.activeNote = null;
    this.statusToast = null;
    this.toastTimer = 0;
    this.rollSoloSecrets();
    this.initSoloEventScheduler();
    this.spawnSoloPatients();
    this.startGame(opts.requestLock ?? true, true);
    this.showToast(
      `${this.activeDifficultyRules.badgeLabel} · ${this.currentLayout.summary.topologyLabel} (${formatSeedCode(this.currentMapSeed)})`,
    );
  }

  public startGame(requestLock = true, unlockAudio = true): void {
    if (unlockAudio) {
      this.audio.unlock();
    }
    this.audio.setPaused(false);
    this.activeNote = null;
    this.controller.clearInputs();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (!this.isMultiplayer && this.phase === 'title') {
      if (this.soloPatients.length === 0) {
        this.soloElapsedSec = 0;
        this.soloBreakerActivated = false;
        this.soloOutcome = 'playing';
        this.soloHidesUsed = 0;
        this.soloDoorsInteracted = 0;
        this.rollSoloSecrets();
        this.initSoloEventScheduler();
        this.spawnSoloPatients();
      }
    }
    this.spawnIntroTimer = 0.55;
    this.lockerCamBlend = 1;
    this.jumpscareDirector.reset();
    this.perceptionSystem.reset((this.currentMapSeed ^ 0x3c6ef372) >>> 0);
    this.perceptionDistortion = 0;
    this.perceptionFovOffset = 0;
    this.perceptionRollOffset = 0;
    this.apparition.root.visible = false;
    this.reflectionActor.root.visible = false;
    this.perceptionActor.root.visible = false;
    this.paCooldown = this.forceAllSecrets ? 4.0 : 26 + Math.random() * 18;
    if (unlockAudio) {
      this.audio.playSpawnAwakenCue();
    }
    this.setBodyState('playing');
    if (requestLock) {
      this.controller.requestPointerLock();
    }
    this.syncCameraToPlayer(0.016);
    this.publishHud(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.activeNote = null;
    this.controller.clearInputs();
    this.controller.exitPointerLock();
    if (!this.isMultiplayer) {
      this.audio.setPaused(true);
    }
    this.setBodyState('paused');
    this.publishHud(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.controller.clearInputs();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.setBodyState('playing');
    this.publishHud(true);
  }

  public restartGame(sameSeed = false): void {
    if (this.isMultiplayer) return;
    const nextSeed = sameSeed
      ? this.currentMapSeed
      : normalizeMapSeed(
          (this.currentMapSeed + 104729 + Math.floor(Math.random() * 50000)) >>> 0,
        );
    this.applyHospitalLayout(nextSeed, false);
    this.resetWorldVisuals();
    this.playerState = createInitialPlayerState();
    this.soloElapsedSec = 0;
    this.soloBreakerActivated = false;
    this.soloOutcome = 'playing';
    this.soloHidesUsed = 0;
    this.soloDoorsInteracted = 0;
    this.dangerLevel = 0;
    this.wasChasedNear = false;
    this.activeNote = null;
    this.statusToast = null;
    this.toastTimer = 0;
    this.rollSoloSecrets();
    this.initSoloEventScheduler();
    this.spawnSoloPatients();
    this.startGame(false);
    this.showToast(
      `Entered Ward 09 · ${this.currentLayout.summary.topologyLabel} (${formatSeedCode(this.currentMapSeed)})`,
    );
  }

  public returnToTitle(): void {
    this.activeNote = null;
    this.controller.clearInputs();
    this.controller.exitPointerLock();
    this.audio.setPaused(true);
    this.audio.updateThreatProximity(0.016, 999, false);
    if (!this.isMultiplayer) {
      this.clearNetworkActors();
      this.soloPatients = [];
      this.soloOutcome = 'playing';
      this.dangerLevel = 0;
      this.wasChasedNear = false;
    }
    this.setBodyState('title');
    this.publishHud(true);
  }

  private resetWorldVisuals(): void {
    this.world.pickups.forEach((p) => {
      p.group.visible = true;
      p.interactMesh.visible = true;
    });
    this.world.doors.forEach((d) => {
      d.currentAngle = 0;
      d.targetAngle = 0;
      d.hingePivot.rotation.y = 0;
      d.lockIndicator.visible = d.spec.locked;
    });
    this.world.lockers.forEach((l) => {
      l.currentAngle = 0;
      l.targetAngle = 0;
      l.doorPivot.rotation.y = 0;
    });
  }

  private clearNetworkActors(): void {
    for (const actor of this.patientActors.values()) {
      this.scene.remove(actor.root);
    }
    this.patientActors.clear();

    for (const actor of this.survivorActors.values()) {
      this.scene.remove(actor.root);
      actor.dispose();
    }
    this.survivorActors.clear();
  }

  /**
   * Transitions engine into a live authoritative LAN multiplayer match.
   */
  public enterMultiplayerMatch(
    localPlayerId: string,
    snapshot: RoomStateSnapshot,
    hooks: MultiplayerEngineHooks,
    requestLock = false,
  ): void {
    this.clearNetworkActors();
    this.resetWorldVisuals();

    this.isMultiplayer = true;
    this.soloEventScheduler = null;
    this.seenMatchEventIds.clear();
    this.localPlayerId = localPlayerId;
    this.networkHooks = hooks;
    this.roomSnapshot = snapshot;
    this.activeDifficultyRules =
      snapshot.difficultyRules ?? resolveDifficultyRules(snapshot.matchMode ?? 'medium', snapshot.customConfig);
    this.isGhost = false;
    this.ghostSpectateMode = 'follow';
    this.spectateTargetId = null;
    this.ghostBoundaryHit = false;
    this.dangerLevel = 0;
    this.eliminationFlashTimer = 0;
    this.lastPowerState = snapshot.powerState ?? 'normal';
    this.lastAmbientCueId = snapshot.ambientCue?.id ?? 0;
    this.lastCountdownInt = snapshot.status === 'countdown' ? Math.ceil(snapshot.countdownSec) : 0;
    this.lastMatchStatus = snapshot.status;
    this.activeNote = null;
    this.modalOpen = false;

    // Synchronize the authoritative seeded hospital layout before placing players
    this.applyHospitalLayout(
      snapshot.mapSeed ?? this.currentMapSeed,
      Boolean(snapshot.secrets?.room000Active),
    );
    this.resetWorldVisuals();

    this.playerState = createInitialPlayerState();
    const me = snapshot.players.find((pl) => pl.id === localPlayerId);
    if (me) {
      this.playerState.x = me.x;
      this.playerState.y = me.y;
      this.playerState.z = me.z;
      this.playerState.yaw = me.yaw;
      this.playerState.pitch = me.pitch;
    }

    // Roll client-local secrets independently per player for this match
    let idHash = 1337;
    for (let i = 0; i < localPlayerId.length; i++) {
      idHash = (idHash * 31 + localPlayerId.charCodeAt(i)) >>> 0;
    }
    this.rollLocalSecretsForSession(((snapshot.secrets?.seed ?? Date.now()) ^ idHash) >>> 0);

    this.applyServerSnapshot(snapshot);
    this.startGame(requestLock, true);
    if (snapshot.status === 'countdown') {
      this.audio.playCountdownTick(false);
    } else {
      this.showToast(`Survive — ${snapshot.patientCount} Instances of The Patient Active`);
    }
  }

  /**
   * Synchronizes authoritative server state (seeded map layout, match events, countdown,
   * power events, ambient cues, doors, pickups, players, instances of The Patient, Ghost Mode,
   * and shared match secrets).
   */
  public applyServerSnapshot(snapshot: RoomStateSnapshot): void {
    const prevStatus = this.lastMatchStatus;
    this.roomSnapshot = snapshot;
    this.lastMatchStatus = snapshot.status;
    if (snapshot.difficultyRules) {
      this.activeDifficultyRules = snapshot.difficultyRules;
      document.body.dataset.difficulty = snapshot.difficultyRules.mode;
    }
    if (typeof snapshot.mapSeed === 'number') {
      this.applyHospitalLayout(snapshot.mapSeed, Boolean(snapshot.secrets?.room000Active));
    }
    if (snapshot.secrets) {
      this.applySharedSecrets(snapshot.secrets);
    }

    // Stage 06: Sync authoritative random match events, containment door seals & emergency lighting
    this.temporarilyLockedDoors = new Set(snapshot.temporarilyLockedDoors ?? []);
    this.emergencyLightsActive = Boolean(snapshot.emergencyLightsActive);
    this.alarmActive = Boolean(snapshot.alarmActive);
    this.activeEventNotice = snapshot.activeEventNotice ?? null;
    this.activeEventLabel = snapshot.activeEvents?.[0]?.label ?? null;
    document.body.dataset.activeEvent = this.activeEventLabel ?? '';
    if (snapshot.activeEvents && snapshot.activeEvents.length > 0) {
      for (const ev of snapshot.activeEvents) {
        this.handleStartedMatchEvent(ev, false);
      }
    }

    // 0. Countdown audio cues & transition into live survival
    if (snapshot.status === 'countdown') {
      const nextInt = Math.max(1, Math.ceil(snapshot.countdownSec));
      if (nextInt !== this.lastCountdownInt && nextInt > 0) {
        this.lastCountdownInt = nextInt;
        this.audio.playCountdownTick(false);
      }
    } else if (prevStatus === 'countdown' && snapshot.status === 'playing') {
      this.lastCountdownInt = 0;
      this.spawnIntroTimer = 0.75;
      this.audio.playCountdownTick(true);
      this.audio.playSpawnAwakenCue();
      const modeTag = this.activeDifficultyRules.badgeLabel;
      this.showToast(`${modeTag} — ${snapshot.patientCount} Instances of The Patient Hunting`);
    }

    // 0b. Synchronized power grid transitions (lighting surges & electrical blackouts)
    if (snapshot.powerState !== this.lastPowerState) {
      this.lastPowerState = snapshot.powerState;
      this.audio.playPowerEventSound(snapshot.powerState);
    }

    // 0c. Synchronized spatial ambient horror sound events
    if (snapshot.ambientCue && snapshot.ambientCue.id !== this.lastAmbientCueId) {
      this.lastAmbientCueId = snapshot.ambientCue.id;
      this.audio.playSpatialAmbientCue(
        snapshot.ambientCue.kind,
        this.camera.position.x,
        this.camera.position.z,
        this.playerState.yaw,
        snapshot.ambientCue.x,
        snapshot.ambientCue.z,
      );
    }

    // 1. Sync authoritative world doors & pickups
    this.playerState.openDoors = new Set(snapshot.openDoors);
    this.playerState.unlockedDoors = new Set(snapshot.unlockedDoors);
    this.playerState.collectedPickups = new Set(snapshot.collectedPickups);

    // Sync shared team keys from collected pickups in the active seeded layout
    const teamKeys = new Set<string>();
    for (const pk of this.currentLayout.pickups) {
      if (pk.type === 'key' && pk.keyId && this.playerState.collectedPickups.has(pk.id)) {
        teamKeys.add(pk.keyId);
      }
    }
    this.playerState.inventoryKeys = teamKeys;

    // Update pickup mesh visibility
    this.world.pickups.forEach((runtime, id) => {
      const taken = this.playerState.collectedPickups.has(id);
      runtime.group.visible = !taken;
      runtime.interactMesh.visible = !taken;
    });

    // 2. Check authoritative Ghost Mode / elimination state for local player
    if (this.localPlayerId) {
      const me = snapshot.players.find((pl) => pl.id === this.localPlayerId);
      if (me && (me.isGhost || !me.alive) && !this.isGhost) {
        this.activateGhostMode();
      }
    }

    // 3. Reconcile independent instances of THE PATIENT (all strictly using identical model/assets)
    const activePatientIds = new Set<string>();
    for (const netPatient of snapshot.patients) {
      activePatientIds.add(netPatient.id);
      if (!this.patientActors.has(netPatient.id)) {
        const actor = createPatientActor(netPatient.id, this.patientAssets);
        this.scene.add(actor.root);
        this.patientActors.set(netPatient.id, actor);
      }
    }
    for (const [id, actor] of this.patientActors.entries()) {
      if (!activePatientIds.has(id)) {
        this.scene.remove(actor.root);
        this.patientActors.delete(id);
      }
    }

    // 4. Reconcile synchronized remote human survivors (reusing pooled SurvivorSharedAssets)
    const activeRemoteIds = new Set<string>();
    for (const netPlayer of snapshot.players) {
      if (netPlayer.id === this.localPlayerId) continue;
      activeRemoteIds.add(netPlayer.id);
      if (!this.survivorActors.has(netPlayer.id)) {
        const actor = createSurvivorActor(netPlayer, this.survivorAssets);
        this.scene.add(actor.root);
        this.survivorActors.set(netPlayer.id, actor);
      }
    }
    for (const [id, actor] of this.survivorActors.entries()) {
      if (!activeRemoteIds.has(id)) {
        this.scene.remove(actor.root);
        actor.dispose();
        this.survivorActors.delete(id);
      }
    }

    // 5. If server ended the match or returned room to lobby, release pointer lock cleanly
    if (snapshot.status === 'ended' || snapshot.status === 'lobby') {
      this.controller.clearInputs();
      this.controller.exitPointerLock();
      this.audio.updateThreatProximity(0.016, 999, false);
      this.dangerLevel = 0;
      if (snapshot.status === 'lobby' && this.phase !== 'title') {
        this.clearNetworkActors();
        this.isGhost = false;
        this.setBodyState('title');
      }
    }
  }

  private activateGhostMode(): void {
    this.isGhost = true;
    this.playerState.isHiding = false;
    this.playerState.hidingLockerId = null;
    this.playerState.flashlightOn = false;
    this.activeNote = null;
    this.dangerLevel = 0;
    this.audio.updateThreatProximity(0.016, 999, false);

    // Initialize free-cam anchor at current player position
    this.ghostCamX = this.camera.position.x;
    this.ghostCamY = Math.max(-3.0, this.camera.position.y);
    this.ghostCamZ = this.camera.position.z;

    // Pick first living survivor to spectate, or fallback to free roam
    const living = this.getLivingSurvivors();
    if (living.length > 0) {
      this.ghostSpectateMode = 'follow';
      this.spectateTargetId = living[0].id;
    } else {
      this.ghostSpectateMode = 'freecam';
      this.spectateTargetId = null;
    }

    this.ghostTransitionTimer = 2.6;
    this.apparition.root.visible = false;
    this.perceptionActor.root.visible = false;
    this.perceptionDistortion = 0;
    this.ghostBoundaryHit = false;
    this.audio.playGhostTransitionCue();

    document.body.dataset.ghost = 'true';
    document.body.dataset.hiding = 'false';
    document.body.dataset.flashlight = 'false';
    this.publishHud(true);
  }

  public handlePlayerEliminated(ev: PlayerEliminatedEvent): void {
    this.audio.playEliminationSting();
    if (ev.playerId === this.localPlayerId) {
      this.eliminationFlashTimer = this.settings.reducedFlashing ? 0.55 : 1.1;
      this.eliminationTiltTimer = 0.65;
      this.cameraTrauma = this.settings.reducedIntensity ? 0.25 : 0.7;
      if (!this.isGhost) {
        this.activateGhostMode();
      }
      this.showToast('Caught by The Patient — Entered Ghost Mode');
    } else {
      this.showToast(`${ev.playerName} was caught by The Patient (${ev.remainingAlive} left)`);
    }
  }

  public exitMultiplayerToTitle(): void {
    this.clearNetworkActors();
    this.resetWorldVisuals();
    this.isMultiplayer = false;
    this.soloEventScheduler = null;
    this.seenMatchEventIds.clear();
    this.temporarilyLockedDoors.clear();
    this.emergencyLightsActive = false;
    this.alarmActive = false;
    this.activeEventLabel = null;
    this.activeEventNotice = null;
    this.localPlayerId = null;
    this.roomSnapshot = null;
    this.networkHooks = null;
    this.isGhost = false;
    this.ghostSpectateMode = 'follow';
    this.spectateTargetId = null;
    this.ghostBoundaryHit = false;
    this.dangerLevel = 0;
    this.eliminationFlashTimer = 0;
    this.statusToast = null;
    this.toastTimer = 0;
    this.connectionLost = false;
    this.activeDifficultyRules = resolveDifficultyRules('medium');
    this.applySharedSecrets(createInactiveSharedSecrets());
    this.localSecrets = createInactiveLocalSecrets();
    this.reflectionActor.root.visible = false;
    this.perceptionActor.root.visible = false;
    this.perceptionDistortion = 0;
    this.resetWatcherScreen();
    this.playerState = createInitialPlayerState();
    this.returnToTitle();
  }

  private getLivingSurvivors() {
    if (!this.roomSnapshot) return [];
    return this.roomSnapshot.players.filter(
      (pl) => pl.alive && !pl.isGhost && pl.id !== this.localPlayerId,
    );
  }

  public cycleGhostSpectateTarget(direction: 1 | -1 = 1): void {
    if (!this.isGhost || this.phase !== 'playing') return;
    const living = this.getLivingSurvivors();
    if (living.length === 0) {
      this.ghostSpectateMode = 'freecam';
      this.spectateTargetId = null;
      this.showToast('No living survivors remaining — Ghost Free Cam');
      this.publishHud(true);
      return;
    }
    this.ghostSpectateMode = 'follow';
    this.ghostBoundaryHit = false;
    const idx = living.findIndex((s) => s.id === this.spectateTargetId);
    const nextIdx =
      idx < 0
        ? 0
        : (idx + direction + living.length) % living.length;
    const next = living[nextIdx];
    this.spectateTargetId = next.id;
    this.showToast(`Spectating ${next.name}`);
    this.publishHud(true);
  }

  public toggleGhostCameraMode(): void {
    if (!this.isGhost || this.phase !== 'playing') return;
    if (this.ghostSpectateMode === 'follow') {
      this.ghostSpectateMode = 'freecam';
      this.ghostCamX = this.camera.position.x;
      this.ghostCamY = this.camera.position.y;
      this.ghostCamZ = this.camera.position.z;
      this.ghostBoundaryHit = false;
      this.showToast('Ghost Mode — Free Roam Camera');
    } else {
      const living = this.getLivingSurvivors();
      if (living.length > 0) {
        this.ghostSpectateMode = 'follow';
        this.ghostBoundaryHit = false;
        if (!living.some((s) => s.id === this.spectateTargetId)) {
          this.spectateTargetId = living[0].id;
        }
        const target = living.find((s) => s.id === this.spectateTargetId);
        this.showToast(`Ghost Mode — Spectating ${target?.name ?? 'Survivor'}`);
      } else {
        this.showToast('No living survivors to follow');
      }
    }
    this.publishHud(true);
  }

  public closeNote(): void {
    if (!this.activeNote) return;
    this.activeNote = null;
    this.controller.clearInputs();
    this.publishHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.getMuted());
    this.publishHud(true);
  }

  public setSensitivity(val: number): void {
    this.controller.setSensitivity(val);
  }

  public getSensitivity(): number {
    return this.controller.getSensitivity();
  }

  // Mobile touch bridges
  public setMobileMove(x: number, y: number): void {
    this.audio.unlock();
    this.controller.setMobileMove(x, y);
  }

  public setMobileSprint(active: boolean): void {
    this.audio.unlock();
    this.controller.setMobileSprint(active);
  }

  public setMobileAltitude(val: number): void {
    this.audio.unlock();
    this.controller.setMobileAltitude(val);
  }

  public applyTouchLook(dx: number, dy: number): void {
    this.audio.unlock();
    if (this.phase === 'playing' && !this.activeNote && !this.modalOpen) {
      this.controller.applyTouchLookDelta(dx, dy);
    }
  }

  public triggerInteractFromUI(): void {
    this.audio.unlock();
    this.handleInteract();
  }

  public triggerFlashlightFromUI(): void {
    this.audio.unlock();
    this.handleToggleFlashlight();
  }

  public triggerCrouchFromUI(): void {
    this.audio.unlock();
    this.handleToggleCrouch();
  }

  // === INTERNAL ACTION HANDLERS ===

  private handleEscapeOrPause(): void {
    if (this.modalOpen) return;
    if (this.activeNote) {
      this.closeNote();
      return;
    }
    if (this.phase === 'playing') {
      this.pauseGame();
    } else if (this.phase === 'paused') {
      this.resumeGame();
    }
  }

  private handleInteract(): void {
    if (this.phase !== 'playing' || this.modalOpen) return;
    if (this.isGhost) {
      // Ghosts cannot interact with the world; [E] switches to the next living survivor
      this.cycleGhostSpectateTarget(1);
      return;
    }
    if (this.isMultiplayer && this.roomSnapshot?.status === 'countdown') return;
    if (this.activeNote) {
      this.closeNote();
      return;
    }

    const prevCamX = this.camera.position.x;
    const prevCamY = this.camera.position.y;
    const prevCamZ = this.camera.position.z;

    const res = this.interaction.triggerInteract(this.world, this.playerState, this.audio, {
      isGhost: this.isGhost,
      isMultiplayer: this.isMultiplayer,
      colliders: this.colliders,
      temporarilyLockedDoors: this.temporarilyLockedDoors,
      formatNote: (spec) =>
        buildNoteWithSecrets(
          spec,
          this.getLocalPlayerName(),
          this.getMatchPlayerNames(),
          this.sharedSecrets,
          this.localSecrets,
        ),
      onNetworkInteract: (payload, meta) => {
        if (!this.networkHooks) return;
        this.networkHooks.onSendInteract(payload).then((ack) => {
          if (!ack.ok) {
            if (ack.message) this.showToast(ack.message);
            return;
          }
          if (payload.kind === 'pickup') {
            if (meta?.pickupKind === 'battery') {
              this.playerState.battery = Math.min(
                100,
                this.playerState.battery + (meta.chargeAmount ?? 45),
              );
              this.audio.playPickupSound('battery');
            } else {
              this.audio.playPickupSound('key');
            }
          }
          if (ack.message) {
            this.showToast(ack.message);
          }
          this.publishHud(true);
        });
      },
      onEmitSound: (sound) => {
        if (this.isMultiplayer) {
          this.networkHooks?.onEmitSound(sound);
        } else {
          if (sound.kind === 'door') this.soloDoorsInteracted += 1;
          this.emitSoloSound(sound);
        }
      },
      onSoloBreaker: () => this.handleSoloBreaker(),
    });

    if (res.lockerTransition) {
      this.lockerCamStartPos.set(prevCamX, prevCamY, prevCamZ);
      this.lockerCamBlend = 0;
      if (!this.isMultiplayer && res.lockerTransition === 'enter') {
        this.soloHidesUsed += 1;
      }
    }
    if (res.openedNote) {
      this.activeNote = res.openedNote;
      this.controller.clearInputs();
      this.controller.exitPointerLock();
    }
    if (res.toast) {
      this.showToast(res.toast);
    }
    document.body.dataset.hiding = String(this.playerState.isHiding);
    document.body.dataset.flashlight = String(this.playerState.flashlightOn);
    document.body.dataset.crouching = String(this.playerState.isCrouching);
    this.publishHud(true);
  }

  private handleToggleFlashlight(): void {
    if (this.phase !== 'playing' || this.activeNote || this.modalOpen || this.isGhost) return;
    if (this.playerState.isHiding) return;
    const turnedOn = toggleFlashlight(this.playerState);
    this.audio.playFlashlightClick(turnedOn);
    if (!turnedOn && this.playerState.battery <= 0.01) {
      this.showToast('Flashlight battery depleted — find spare cells');
    }
    document.body.dataset.flashlight = String(this.playerState.flashlightOn);
    this.publishHud(true);
  }

  private handleToggleCrouch(): void {
    if (this.phase !== 'playing' || this.activeNote || this.modalOpen || this.isGhost) return;
    if (this.playerState.isHiding) return;
    toggleCrouch(this.playerState);
    document.body.dataset.crouching = String(this.playerState.isCrouching);
    this.publishHud(true);
  }

  // === MAIN LOOP & RENDERING ===

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.disposed) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateTitleCameraTour(elapsed: number): void {
    const z = 5.5 - ((elapsed * 0.42) % 12.0);
    const swayX = Math.sin(elapsed * 0.32) * 0.55;
    const swayY = 1.62 + Math.sin(elapsed * 0.65) * 0.05;
    this.camera.position.set(swayX, swayY, z);
    this.camera.lookAt(Math.sin(elapsed * 0.25) * 0.35, 1.48, z - 8.5);

    this.flashlight.intensity = 0;
    this.flashlightFill.intensity = 0;
    this.flashlightBeamCone.visible = false;
  }

  private syncCameraToPlayer(dt: number): void {
    const p = this.playerState;
    const speed = Math.hypot(p.vx, p.vz);
    const bobAmp = p.isHiding ? 0 : p.isSprinting ? 0.055 : p.isCrouching ? 0.018 : 0.032;
    const moveBlend = Math.min(1, speed / 2.2);
    const bobY = Math.sin(p.bobPhase) * bobAmp * moveBlend;
    const bobX = Math.cos(p.bobPhase * 0.5) * bobAmp * 0.55 * moveBlend;

    // Subtle spawn wake-up pitch settle & micro-tremor (never locks player aim)
    const spawnEase = this.spawnIntroTimer > 0 ? this.spawnIntroTimer / 0.55 : 0;
    const spawnPitchOffset = -spawnEase * spawnEase * 0.12;
    const traumaAmp = this.cameraTrauma * this.cameraTrauma * (this.settings.reducedIntensity ? 0.008 : 0.022);
    const tremorYaw = traumaAmp > 0.0001 ? Math.sin(this.elapsedTime * 46) * traumaAmp : 0;
    const tremorPitch = traumaAmp > 0.0001 ? Math.cos(this.elapsedTime * 53) * traumaAmp * 0.75 : 0;
    const tremorRoll = traumaAmp > 0.0001 ? Math.sin(this.elapsedTime * 37) * traumaAmp * 0.9 : 0;

    this._euler.set(
      p.pitch + spawnPitchOffset + tremorPitch,
      p.yaw + tremorYaw,
      tremorRoll + this.perceptionRollOffset,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(this._euler);
    this._forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this._right.crossVectors(this._forward, this._up).normalize();

    let offsetX = this._right.x * bobX;
    let offsetY = 0;
    let offsetZ = this._right.z * bobX;
    if (p.isHiding && p.hidingLockerId) {
      const locker = this.world.lockers.get(p.hidingLockerId);
      if (locker) {
        const headOffset = computeLockerHeadOffset(p.yaw, p.pitch, locker.spec.facingY);
        offsetX = headOffset.offsetX;
        offsetY = headOffset.offsetY;
        offsetZ = headOffset.offsetZ;
      }
    }

    const desiredCamX = p.x + offsetX;
    const desiredCamY = p.y + p.eyeHeight + offsetY + bobY - spawnEase * 0.14;
    const desiredCamZ = p.z + offsetZ;

    if (this.lockerCamBlend < 1) {
      this.lockerCamBlend = Math.min(1, this.lockerCamBlend + dt / this.lockerTransitionDuration);
      const ease = 1 - Math.pow(1 - this.lockerCamBlend, 3);
      this.camera.position.set(
        this.lockerCamStartPos.x + (desiredCamX - this.lockerCamStartPos.x) * ease,
        this.lockerCamStartPos.y + (desiredCamY - this.lockerCamStartPos.y) * ease,
        this.lockerCamStartPos.z + (desiredCamZ - this.lockerCamStartPos.z) * ease,
      );
    } else {
      this.camera.position.set(desiredCamX, desiredCamY, desiredCamZ);
    }

    const baseFov = p.isSprinting
      ? 77.5
      : p.isHiding
        ? 66
        : this.chaseTransitionTimer > 0
          ? 75.5
          : 72;
    const targetFov = baseFov + this.perceptionFovOffset;
    const fovDamp = 1 - Math.exp(-7.5 * dt);
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * fovDamp;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this._flashPos
      .copy(this.camera.position)
      .addScaledVector(this._right, 0.14)
      .addScaledVector(this._forward, 0.18);
    this._flashPos.y -= 0.12;
    this.flashlight.position.copy(this._flashPos);
    this.flashlightFill.position.copy(this.camera.position).addScaledVector(this._forward, 0.45);

    this._flashLook.copy(this.camera.position).addScaledVector(this._forward, 8.0);
    const lookDamp = 1 - Math.exp(-18 * dt);
    this._smoothedFlashLook.lerp(this._flashLook, lookDamp);
    this.flashlightTarget.position.copy(this._smoothedFlashLook);

    const flashActive = p.flashlightOn && p.battery > 0 && !p.isHiding;
    const flicker = flashActive ? p.flashlightFlickerFactor * this.proximityFlashlightMult : 0;
    this.flashlight.intensity = flashActive ? 12.5 * flicker : 0;
    this.flashlightFill.intensity = flashActive ? 1.45 * flicker : 0;
  }

  private updateGhostSpectator(dt: number): void {
    const p = this.playerState;
    const look = this.controller.consumeLookDeltas(dt, p.yaw, p.pitch);
    p.yaw = look.yaw;
    p.pitch = look.pitch;

    const elimTilt =
      this.eliminationTiltTimer > 0 ? Math.sin((this.eliminationTiltTimer / 0.65) * Math.PI) * 0.22 : 0;
    this._euler.set(p.pitch, p.yaw, elimTilt, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
    this._forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this._right.crossVectors(this._forward, this._up).normalize();

    // Ghosts carry no physical flashlight and cannot interact, emit sound, or trigger AI
    this.flashlight.intensity = 0;
    this.flashlightFill.intensity = 0;

    // Gentle wider spectral FOV
    const targetFov = 78;
    const fovDamp = 1 - Math.exp(-6 * dt);
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * fovDamp;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const bounds = this.currentLayout.spectatorBounds;
    const living = this.getLivingSurvivors();
    if (this.ghostSpectateMode === 'follow') {
      this.ghostBoundaryHit = false;
      let target = living.find((s) => s.id === this.spectateTargetId);
      if (!target && living.length > 0) {
        target = living[0];
        this.spectateTargetId = target.id;
      }

      if (target) {
        const actor = this.survivorActors.get(target.id);
        const tx = actor && actor.initialized ? actor.currentX : target.x;
        const ty = actor && actor.initialized ? actor.currentY : target.y;
        const tz = actor && actor.initialized ? actor.currentZ : target.z;
        // Smooth over-shoulder spectator vantage clamped inside active facility bounds
        const rawX = tx - this._forward.x * 0.82;
        const rawY = ty + (target.isCrouching ? 1.42 : 1.82) - this._forward.y * 0.28;
        const rawZ = tz - this._forward.z * 0.82;
        const clampedTarget = clampToSpectatorBounds(rawX, rawY, rawZ, bounds);
        const followDamp = 1 - Math.exp(-8.5 * dt);
        this.ghostCamX += (clampedTarget.x - this.ghostCamX) * followDamp;
        this.ghostCamY += (clampedTarget.y - this.ghostCamY) * followDamp;
        this.ghostCamZ += (clampedTarget.z - this.ghostCamZ) * followDamp;
      } else {
        this.ghostSpectateMode = 'freecam';
        this.spectateTargetId = null;
      }
    }

    if (this.ghostSpectateMode === 'freecam') {
      const moveInput = this.controller.getMovementInput();
      const vertInput = this.controller.getGhostVerticalInput();
      const flySpeed = moveInput.sprint ? 7.4 : 4.4;
      const nextX =
        this.ghostCamX +
        (this._forward.x * moveInput.forward + this._right.x * moveInput.right) * flySpeed * dt;
      const nextY =
        this.ghostCamY +
        (this._forward.y * moveInput.forward * flySpeed + vertInput * 3.4) * dt;
      const nextZ =
        this.ghostCamZ +
        (this._forward.z * moveInput.forward + this._right.z * moveInput.right) * flySpeed * dt;

      // Enforce configurable seeded hospital spectator boundaries
      const clamped = clampToSpectatorBounds(nextX, nextY, nextZ, bounds);
      this.ghostCamX = clamped.x;
      this.ghostCamY = clamped.y;
      this.ghostCamZ = clamped.z;
      this.ghostBoundaryHit = clamped.hitBoundary;
    }

    this.camera.position.set(this.ghostCamX, this.ghostCamY, this.ghostCamZ);
    p.x = this.ghostCamX;
    p.y = this.ghostCamY < -1.5 ? -3.4 : 0;
    p.z = this.ghostCamZ;
  }

  private updateNetworkActors(dt: number): void {
    if (!this.roomSnapshot) return;

    for (const netPatient of this.roomSnapshot.patients) {
      const actor = this.patientActors.get(netPatient.id);
      if (actor) {
        updatePatientActor(actor, netPatient, dt, this.elapsedTime);
      }
    }

    for (const netPlayer of this.roomSnapshot.players) {
      if (netPlayer.id === this.localPlayerId) continue;
      const actor = this.survivorActors.get(netPlayer.id);
      if (actor) {
        updateSurvivorActor(actor, netPlayer, dt);
      }
    }
  }

  private updateApparitionVisual(ev: ActiveJumpscareEvent | null): void {
    if (!ev || ev.kind === 'power_drop_sound') {
      this.apparition.root.visible = false;
      this.localLightDip = ev ? ev.lightDipStrength * Math.sin(Math.min(1, ev.elapsedSec / ev.durationSec) * Math.PI) : 0;
      return;
    }

    const t = Math.max(0, Math.min(1, ev.elapsedSec / ev.durationSec));
    this.apparition.root.visible = true;

    // Fade in swiftly, hold unsettlingly, fade out into darkness
    const fadeIn = Math.min(1, t / 0.14);
    const fadeOut = Math.min(1, (1 - t) / 0.26);
    const opacity = Math.min(fadeIn, fadeOut) * (ev.kind === 'brief_patient_flash' ? 0.9 : 0.78);
    this.apparition.silhouetteMat.opacity = opacity;

    // Animate position & eerie posture per variation
    let px = ev.worldX;
    let pz = ev.worldZ;
    if (ev.kind === 'window_silhouette') {
      px += ev.slideDx * t;
      pz += ev.slideDz * t;
    } else if (ev.kind === 'doorway_figure') {
      // Lean into doorway, then withdraw sideways into darkness
      const withdraw = Math.max(0, (t - 0.55) / 0.45);
      px += ev.slideDx * withdraw;
      pz += ev.slideDz * withdraw;
    }

    this.apparition.root.position.set(px, ev.worldY, pz);
    this.apparition.root.rotation.y = ev.facingYaw;

    // Unnatural neck cock & slight twitch
    const twitch = Math.sin(this.elapsedTime * 22) * 0.04;
    this.apparition.headPivot.rotation.z = 0.24 + twitch;
    this.apparition.torsoPivot.rotation.x = ev.kind === 'brief_patient_flash' ? 0.28 : 0.14;
    this.apparition.leftArmPivot.rotation.x = ev.kind === 'brief_patient_flash' ? -0.95 : -0.15;
    this.apparition.rightArmPivot.rotation.x = ev.kind === 'brief_patient_flash' ? -0.9 : -0.12;

    this.localLightDip = ev.lightDipStrength * Math.sin(t * Math.PI);
  }

  /**
   * Stage 06: Renders purely client-local atmospheric perception anomalies
   * (brief distant silhouettes, shadow movement, subtle peripheral distortion).
   * Never fakes player positions, eliminations, or network events.
   */
  private updatePerceptionVisual(
    ev: ActivePerceptionCue | null,
    distortion: number,
    tiltRadians: number,
    fovOffsetDeg: number,
  ): void {
    this.perceptionDistortion = distortion;
    this.perceptionRollOffset = tiltRadians;
    this.perceptionFovOffset = fovOffsetDeg;

    if (
      !ev ||
      (ev.kind !== 'distant_silhouette' && ev.kind !== 'shadow_movement')
    ) {
      this.perceptionActor.root.visible = false;
      return;
    }

    const t = Math.max(0, Math.min(1, ev.elapsedSec / ev.durationSec));
    const fadeIn = Math.min(1, t / 0.18);
    const fadeOut = Math.min(1, (1 - t) / 0.3);
    const maxOpacity = ev.kind === 'distant_silhouette' ? 0.42 : 0.34;
    this.perceptionActor.root.visible = true;
    this.perceptionActor.silhouetteMat.opacity = Math.min(fadeIn, fadeOut) * maxOpacity * ev.intensity;
    this.perceptionActor.root.position.set(
      ev.worldX + ev.slideDx * t,
      ev.worldY,
      ev.worldZ + ev.slideDz * t,
    );
    this.perceptionActor.root.rotation.y = ev.facingYaw;
    this.perceptionActor.headPivot.rotation.z = 0.16;
    this.perceptionActor.torsoPivot.rotation.x = 0.08;
    this.perceptionActor.leftArmPivot.rotation.x = -0.1;
    this.perceptionActor.rightArmPivot.rotation.x = -0.08;
  }

  /**
   * Easter Egg #3: THE WRONG REFLECTION (Client-Local).
   * When looking into the Treatment Suite 04 observation glass, briefly reveals
   * a translucent silhouette of THE PATIENT standing behind the player that vanishes
   * permanently the moment the player turns around.
   */
  private updateWrongReflection(): void {
    if (
      this.phase !== 'playing' ||
      this.isGhost ||
      this.playerState.isHiding ||
      !this.localSecrets.wrongReflectionActive ||
      this.reflectionConsumed
    ) {
      this.reflectionActor.root.visible = false;
      return;
    }

    const p = this.playerState;
    const glassX = 7.2;
    const inTreatmentGlassZone =
      Math.abs(p.y) < 0.5 &&
      p.z >= -13.2 &&
      p.z <= -5.2 &&
      Math.abs(p.x - glassX) >= 0.7 &&
      Math.abs(p.x - glassX) <= 4.3;

    if (!inTreatmentGlassZone) {
      this.reflectionActor.root.visible = false;
      return;
    }

    const dirToGlassX = Math.sign(glassX - p.x) || 1;
    const facingGlassDot = this._forward.x * dirToGlassX;

    if (facingGlassDot > 0.45) {
      const mirroredPlayerX = glassX + (glassX - p.x);
      const rx = mirroredPlayerX + dirToGlassX * 1.15;
      const rz = p.z;
      this.reflectionActor.root.visible = true;
      this.reflectionActor.root.position.set(rx, 0, rz);
      this.reflectionActor.root.rotation.y = Math.atan2(p.x - rx, p.z - rz);
      this.reflectionActor.headPivot.rotation.z = 0.22;
      this.reflectionActor.torsoPivot.rotation.x = 0.1;
      this.reflectionActor.leftArmPivot.rotation.x = -0.1;
      this.reflectionActor.rightArmPivot.rotation.x = -0.1;
      this.reflectionActor.silhouetteMat.opacity = 0.44;
      this.reflectionSeen = true;
    } else if (this.reflectionSeen && facingGlassDot < 0.15) {
      this.reflectionActor.root.visible = false;
      this.reflectionConsumed = true;
    } else {
      this.reflectionActor.root.visible = false;
    }
  }

  /**
   * Easter Egg #6: THE WATCHER (Client-Local).
   * Throttled, zero-stall GPU monochrome green-phosphor CCTV feed rendered onto the
   * Reception desk CRT monitor showing an unvisited room in Ward 09.
   */
  private updateWatcherMonitor(): void {
    const crt = this.world.crtScreenMesh;
    if (!crt || !this.localSecrets.watcherMonitorActive || this.phase !== 'playing') {
      return;
    }

    const p = this.playerState;
    const currentZone = getZoneAt(p.x, p.y, p.z, this.currentLayout.zones).id;
    this.visitedZones.add(currentZone);

    if (this.watcherMaterial) {
      this.watcherMaterial.uniforms.uTime.value = this.elapsedTime;
    }

    // Only refresh offscreen CCTV render target when near Reception Desk (-5.45, 7.1) at ~0.9 FPS
    const distToDesk = Math.hypot(p.x - -5.45, p.z - 7.1);
    if (distToDesk > 11.5 || this.elapsedTime - this.watcherLastRender < 1.15) {
      return;
    }
    this.watcherLastRender = this.elapsedTime;

    const nextVantage = selectUnvisitedWatcherVantage(
      this.visitedZones,
      this.sharedSecrets.seed + 17,
    );
    if (nextVantage) {
      this.watcherVantage = nextVantage;
    }
    if (!this.watcherVantage) return;

    const W = 160;
    const H = 120;
    if (!this.watcherRenderTarget) {
      this.watcherRenderTarget = new THREE.WebGLRenderTarget(W, H, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: true,
      });
      this.watcherCamera = new THREE.PerspectiveCamera(60, W / H, 0.1, 24);
      this.watcherMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uFeed: { value: this.watcherRenderTarget.texture },
          uTime: { value: this.elapsedTime },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uFeed;
          uniform float uTime;
          varying vec2 vUv;
          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          void main() {
            vec3 col = texture2D(uFeed, vUv).rgb;
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            float boosted = clamp(pow(max(lum, 0.001), 0.54) * 1.05 + 0.08, 0.0, 1.0);
            float scan = 0.84 + 0.16 * sin(vUv.y * 240.0);
            float grain = (hash(floor(vUv * vec2(160.0, 120.0)) + floor(uTime * 10.0)) - 0.5) * 0.09;
            vec2 centered = vUv - 0.5;
            float vig = clamp(1.0 - dot(centered, centered) * 1.45, 0.25, 1.0);
            float g = clamp((boosted + grain) * scan * vig, 0.0, 1.0);
            vec3 phosphor = vec3(g * 0.28, g * 0.94, g * 0.46);
            // Blinking top-right REC indicator dot
            float recBlink = step(0.5, fract(uTime * 0.7));
            float recDot = step(length((vUv - vec2(0.89, 0.89)) * vec2(1.33, 1.0)), 0.045) * recBlink;
            phosphor = mix(phosphor, vec3(0.9, 0.22, 0.18), recDot);
            gl_FragColor = vec4(phosphor, 1.0);
          }
        `,
      });
    }

    if (crt.material !== this.watcherMaterial && this.watcherMaterial) {
      crt.material = this.watcherMaterial;
    }
    if (!this.watcherCamera) return;

    const v = this.watcherVantage;
    this.watcherCamera.position.set(v.pos[0], v.pos[1], v.pos[2]);
    this.watcherCamera.lookAt(v.lookAt[0], v.lookAt[1], v.lookAt[2]);

    const prevTarget = this.renderer.getRenderTarget();
    const prevFogDensity = this.fog.density;
    this.fog.density = 0.046;
    this.renderer.setRenderTarget(this.watcherRenderTarget);
    this.renderer.render(this.scene, this.watcherCamera);
    this.renderer.setRenderTarget(prevTarget);
    this.fog.density = prevFogDensity;
  }

  private computeLocalAnimState(): PlayerAnimState {
    if (this.isGhost) return 'ghost';
    const p = this.playerState;
    if (p.isHiding) return 'hide';
    const speed = Math.hypot(p.vx, p.vz);
    if (speed < 0.12) return p.isCrouching ? 'crouch' : 'idle';
    if (p.isCrouching) return 'crouch';
    if (p.isSprinting) return 'sprint';
    return 'walk';
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase !== 'paused' || this.isMultiplayer) {
      this.elapsedTime += dt;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.statusToast = null;
        this.publishHud(true);
      }
    }

    if (this.eliminationFlashTimer > 0) {
      this.eliminationFlashTimer = Math.max(0, this.eliminationFlashTimer - dt);
    }
    if (this.eliminationTiltTimer > 0) {
      this.eliminationTiltTimer = Math.max(0, this.eliminationTiltTimer - dt);
    }
    if (this.spawnIntroTimer > 0) {
      this.spawnIntroTimer = Math.max(0, this.spawnIntroTimer - dt);
    }
    if (this.ghostTransitionTimer > 0) {
      this.ghostTransitionTimer = Math.max(0, this.ghostTransitionTimer - dt);
    }
    if (this.chaseTransitionTimer > 0) {
      this.chaseTransitionTimer = Math.max(0, this.chaseTransitionTimer - dt);
    }
    if (this.cameraTrauma > 0) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.45);
    }
    if (this.jumpscarePulse > 0) {
      this.jumpscarePulse = Math.max(0, this.jumpscarePulse - dt * 1.3);
    }
    if (this.paAnnouncementTimer > 0) {
      this.paAnnouncementTimer = Math.max(0, this.paAnnouncementTimer - dt);
      if (this.paAnnouncementTimer <= 0) {
        this.paAnnouncementText = null;
      }
    }
    if (this.sprintSoundCooldown > 0) {
      this.sprintSoundCooldown = Math.max(0, this.sprintSoundCooldown - dt);
    }

    // Stage 06: Solo random match event scheduler (mirrors server-authoritative MP events)
    if (!this.isMultiplayer && this.phase === 'playing' && !this.modalOpen && this.soloEventScheduler) {
      const evStep = this.soloEventScheduler.update(dt);
      for (const started of evStep.started) {
        this.handleStartedMatchEvent(started, true);
      }
      this.syncSoloEventFlags(evStep.activeEvents);
    }

    const activePowerState: PowerEventState = this.isMultiplayer
      ? this.roomSnapshot?.powerState ?? 'normal'
      : this.soloPowerState;

    // Periodic hospital alarm klaxon pulse while ward alarm event is active
    if (this.alarmActive && this.phase === 'playing' && !this.modalOpen) {
      this.alarmPulseCooldown -= dt;
      if (this.alarmPulseCooldown <= 0) {
        this.alarmPulseCooldown = 2.6;
        this.audio.playHospitalAlarmPulse(this.settings.reducedIntensity);
      }
    }

    // Gently thicken atmospheric fog during hospital electrical blackouts or deep-shadow seeds
    const profileFog: Record<string, number> = {
      deep_shadow: 0.064,
      dim_emergency: 0.056,
      unstable_ballasts: 0.052,
      standard_decay: 0.048,
    };
    const baseFog = profileFog[this.currentLayout.lightingProfile] ?? 0.05;
    const targetFogDensity = activePowerState === 'blackout' ? baseFog + 0.015 : baseFog;
    this.fog.density += (targetFogDensity - this.fog.density) * (1 - Math.exp(-3.5 * dt));

    if (this.phase === 'title') {
      this.apparition.root.visible = false;
      this.perceptionActor.root.visible = false;
      this.localLightDip = 0;
      this.updateTitleCameraTour(this.elapsedTime);
      this.world.update(
        dt,
        this.elapsedTime,
        this.camera.position.x,
        0,
        this.camera.position.z,
        this.playerState.openDoors,
        this.playerState.unlockedDoors,
        'normal',
        this.settings.reducedFlashing,
        0,
      );
    } else if (this.phase === 'playing' || (this.phase === 'paused' && this.isMultiplayer)) {
      const p = this.playerState;
      const inCountdown = this.isMultiplayer && this.roomSnapshot?.status === 'countdown';

      if (this.phase === 'playing' && !this.modalOpen) {
        if (this.isGhost) {
          this.updateGhostSpectator(dt);
          this.interaction.updateTarget(this.camera, this.world, p, true, true);
          this.dangerLevel = 0;
          this.audio.updateThreatProximity(dt, 999, false);

          // Low-rate heartbeat update so server tracks ghost connection cleanly
          if (this.isMultiplayer && this.networkHooks && now - this.lastNetSend >= 200) {
            this.lastNetSend = now;
            this.networkHooks.onSendUpdate({
              x: p.x,
              y: p.y,
              z: p.z,
              yaw: p.yaw,
              pitch: p.pitch,
              anim: 'ghost',
              isCrouching: false,
              isHiding: false,
              hidingLockerId: null,
              flashlightOn: false,
            });
          }
        } else {
          if (!this.activeNote) {
            const look = this.controller.consumeLookDeltas(dt, p.yaw, p.pitch);
            if (p.isHiding && p.hidingLockerId) {
              const locker = this.world.lockers.get(p.hidingLockerId);
              if (locker) {
                const clamped = clampLockerLook(look.yaw, look.pitch, locker.spec.facingY);
                p.yaw = clamped.yaw;
                p.pitch = clamped.pitch;
              }
            } else {
              p.yaw = look.yaw;
              p.pitch = look.pitch;
            }

            const moveInput = inCountdown
              ? { forward: 0, right: 0, sprint: false }
              : this.controller.getMovementInput();
            const stepRes = stepPlayerSimulation(
              p,
              moveInput,
              dt,
              this.elapsedTime,
              this.colliders,
              this.activeDifficultyRules.batteryDrainMultiplier,
            );

            const isBasement = p.y < -1.5;
            if (stepRes.footstepTriggered && !inCountdown) {
              this.audio.playFootstep(stepRes.footstepWeight, isBasement);
              if (p.isSprinting && this.sprintSoundCooldown <= 0) {
                this.sprintSoundCooldown = 0.55;
                if (this.isMultiplayer && this.networkHooks) {
                  this.networkHooks.onEmitSound({
                    x: p.x,
                    y: p.y,
                    z: p.z,
                    kind: 'sprint',
                  });
                } else if (!this.isMultiplayer) {
                  this.emitSoloSound({
                    x: p.x,
                    y: p.y,
                    z: p.z,
                    kind: 'sprint',
                  });
                }
              }
            }
            if (stepRes.batteryDied) {
              this.audio.playFlashlightClick(false);
              this.showToast('Flashlight battery depleted');
              document.body.dataset.flashlight = 'false';
            }
          }

          this.syncCameraToPlayer(dt);

          // 20Hz authoritative pose & animation sync to LAN host server
          if (this.isMultiplayer && this.networkHooks && now - this.lastNetSend >= 50) {
            this.lastNetSend = now;
            this.networkHooks.onSendUpdate({
              x: p.x,
              y: p.y,
              z: p.z,
              yaw: p.yaw,
              pitch: p.pitch,
              anim: inCountdown ? 'idle' : this.computeLocalAnimState(),
              isCrouching: p.isCrouching,
              isHiding: p.isHiding,
              hidingLockerId: p.hidingLockerId,
              flashlightOn: p.flashlightOn && p.battery > 0 && !p.isHiding,
            });
          }

          // Solo Survival AI simulation (independent PatientInstance enemies + Escape win condition)
          let soloPatientStates: ReturnType<PatientInstance['toNetworkState']>[] = [];
          if (!this.isMultiplayer && this.soloOutcome === 'playing') {
            this.soloElapsedSec += dt;
            const localTarget: TargetableSurvivor = {
              id: 'solo_player',
              x: p.x,
              y: p.y,
              z: p.z,
              alive: true,
              isGhost: false,
              isHiding: p.isHiding,
              isCrouching: p.isCrouching,
              flashlightOn: p.flashlightOn && p.battery > 0 && !p.isHiding,
            };
            const basementDoorLocked = Boolean(
              this.currentLayout.doors.find((d) => d.id === 'door_basement')?.locked,
            );
            const lockedDoorIds = new Set<string>();
            for (const d of this.currentLayout.doors) {
              if (d.locked && !p.unlockedDoors.has(d.id)) {
                lockedDoorIds.add(d.id);
              }
            }
            const claimedTargets = new Map<string, number>();
            for (const pt of this.soloPatients) {
              if (pt.state === 'chase' && pt.targetPlayerId) {
                claimedTargets.set(
                  pt.targetPlayerId,
                  (claimedTargets.get(pt.targetPlayerId) ?? 0) + 1,
                );
              }
            }
            for (const pt of this.soloPatients) {
              const { caughtPlayerId } = pt.step(
                dt,
                [localTarget],
                this.colliders,
                p.openDoors,
                p.unlockedDoors,
                claimedTargets,
                this.temporarilyLockedDoors,
                basementDoorLocked,
                lockedDoorIds,
              );
              const netState = pt.toNetworkState();
              soloPatientStates.push(netState);
              const actor = this.patientActors.get(pt.id);
              if (actor) {
                updatePatientActor(actor, netState, dt, this.elapsedTime);
              }
              if (caughtPlayerId && this.soloOutcome === 'playing') {
                this.soloOutcome = 'caught';
                this.eliminationFlashTimer = this.settings.reducedFlashing ? 0.55 : 1.05;
                this.cameraTrauma = this.settings.reducedIntensity ? 0.25 : 0.65;
                this.controller.clearInputs();
                this.controller.exitPointerLock();
                this.audio.playEliminationSting();
                this.audio.playDefeatCue();
                this.publishHud(true);
                break;
              }
            }

            // Solo Escape Win Condition: B1 Breaker activated + reached Reception South Exit
            if (
              this.soloOutcome === 'playing' &&
              this.soloBreakerActivated &&
              p.y > -1.0 &&
              p.z >= 10.2 &&
              Math.abs(p.x) <= 2.8
            ) {
              this.soloOutcome = 'escaped';
              this.controller.clearInputs();
              this.controller.exitPointerLock();
              this.audio.updateThreatProximity(dt, 999, false);
              this.audio.playVictoryCue();
              this.publishHud(true);
            }
          }

          // Stage 06: Consistent enemy proximity horror (flashlight instability, acoustic muffling, heartbeat)
          const activePatientsForHorror =
            this.isMultiplayer && !inCountdown && this.roomSnapshot
              ? this.roomSnapshot.patients
              : soloPatientStates;
          const prox = evaluateEnemyProximityHorror({
            playerX: p.x,
            playerY: p.y,
            playerZ: p.z,
            isGhost: false,
            elapsedTime: this.elapsedTime,
            reducedFlashing: this.settings.reducedFlashing,
            reducedIntensity: this.settings.reducedIntensity,
            patients: activePatientsForHorror,
          });
          this.dangerLevel = prox.proximityIntensity;
          this.proximityFlashlightMult = prox.flashlightMultiplier;
          this.proximityFlashlightUnstable = prox.flashlightUnstable;
          this.proximityAmbientLowpassHz = prox.ambientLowpassHz;

          if (prox.chasingNear && !this.wasChasedNear) {
            this.chaseTransitionTimer = 1.6;
            this.cameraTrauma = Math.max(
              this.cameraTrauma,
              this.settings.reducedIntensity ? 0.2 : 0.45,
            );
            this.audio.playChaseTransitionSting();
          }
          this.wasChasedNear = prox.chasingNear;
          this.audio.updateThreatProximity(dt, prox.nearestDist, prox.chasingNear);

          if (!this.activeNote && !inCountdown) {
            this.interaction.updateTarget(
              this.camera,
              this.world,
              p,
              false,
              this.isMultiplayer,
              this.temporarilyLockedDoors,
            );
          }
        }
      }

      // Synchronize 3D Web Audio listener with active camera orientation
      this.audio.updateListener(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        this._forward.x,
        this._forward.y,
        this._forward.z,
        this._up.x,
        this._up.y,
        this._up.z,
        p.yaw,
      );

      // Update controlled non-graphic Jumpscare Director & 3D Apparition silhouette
      const scareTick = this.jumpscareDirector.update({
        dt: dt * this.activeDifficultyRules.jumpscareRateMultiplier,
        playerX: p.x,
        playerY: p.y,
        playerZ: p.z,
        playerYaw: p.yaw,
        isPlaying: this.phase === 'playing' && !this.activeNote,
        isGhost: this.isGhost,
        isHiding: p.isHiding,
        inCountdown,
        modalOpen: this.modalOpen,
        dangerLevel: this.dangerLevel,
        reducedFlashing: this.settings.reducedFlashing,
        reducedIntensity: this.settings.reducedIntensity,
      });

      if (scareTick.started) {
        const ev = scareTick.started;
        this.audio.playJumpscareCue(
          ev.kind,
          ev.worldX,
          ev.worldY,
          ev.worldZ,
          this.settings.reducedIntensity,
        );
        this.cameraTrauma = Math.max(this.cameraTrauma, 0.36 * ev.intensityScale);
        this.jumpscarePulse = Math.max(
          this.jumpscarePulse,
          (this.settings.reducedFlashing ? 0.35 : 0.85) * ev.intensityScale,
        );
      }
      if (scareTick.delayedSoundEvent) {
        const ev = scareTick.delayedSoundEvent;
        this.audio.playJumpscareDelayedSound(
          ev.worldX,
          ev.worldY,
          ev.worldZ,
          this.settings.reducedIntensity,
        );
      }
      this.updateApparitionVisual(scareTick.active);

      // Stage 06: Subtle client-local Sanity & Perception anomalies (never fakes authoritative state)
      const isAlone =
        !this.isMultiplayer ||
        !this.roomSnapshot ||
        !this.roomSnapshot.players.some(
          (pl) =>
            pl.id !== this.localPlayerId &&
            pl.alive &&
            !pl.isGhost &&
            Math.hypot(pl.x - p.x, pl.z - p.z) < 10.5,
        );
      const percTick = this.perceptionSystem.update({
        dt,
        playerX: p.x,
        playerY: p.y,
        playerZ: p.z,
        playerYaw: p.yaw,
        isPlaying: this.phase === 'playing' && !this.activeNote && !inCountdown && !this.modalOpen,
        isGhost: this.isGhost,
        isHiding: p.isHiding,
        inDarkness: !(p.flashlightOn && p.battery > 0) || p.y < -1.5,
        powerOutage: activePowerState === 'blackout',
        proximityDanger: this.dangerLevel,
        alone: isAlone,
        reducedFlashing: this.settings.reducedFlashing,
        reducedIntensity: this.settings.reducedIntensity,
      });
      if (percTick.startedCue) {
        const pev = percTick.startedCue;
        if (pev.kind === 'false_footsteps' || pev.kind === 'unusual_sound') {
          this.audio.playPerceptionCue(
            pev.kind,
            pev.worldX,
            pev.worldY,
            pev.worldZ,
            this.settings.reducedIntensity,
          );
        }
      }
      this.updatePerceptionVisual(
        percTick.activeVisualCue,
        percTick.distortionStrength,
        percTick.tiltRadians,
        percTick.fovOffsetDeg,
      );

      // Periodic distant hospital PA intercom announcements (English-only + THE INTERCOM Easter egg)
      if (this.phase === 'playing' && !this.modalOpen && !inCountdown) {
        this.paCooldown -= dt;
        if (this.paCooldown <= 0) {
          this.paCooldown = 38 + Math.random() * 28;
          const speakerAnchors = [
            { x: 0, y: 0, z: 6.5 },
            { x: 0, y: 0, z: -8.5 },
            { x: 10.5, y: 0, z: -8.5 },
            { x: 4.5, y: -3.4, z: -34.5 },
          ];
          const chosen = speakerAnchors[Math.floor(Math.random() * speakerAnchors.length)];
          let overrideLine: string | undefined;
          if (
            this.sharedSecrets.phantomIntercomActive &&
            (this.forceAllSecrets || Math.random() < 0.55)
          ) {
            overrideLine =
              PHANTOM_INTERCOM_LINES[Math.floor(Math.random() * PHANTOM_INTERCOM_LINES.length)];
          }
          this.paAnnouncementText = this.audio.playHospitalAnnouncement(
            chosen.x,
            chosen.y,
            chosen.z,
            overrideLine,
          );
          this.paAnnouncementTimer = 5.5;
          this.publishHud(true);
        }
      }

      // Stage 05.5 Client-local visual Easter eggs (THE WRONG REFLECTION & THE WATCHER)
      this.updateWrongReflection();
      this.updateWatcherMonitor();

      // Update world doors, fixtures, pooled lights, and synchronized 3D characters
      const worldInfo = this.world.update(
        dt,
        this.elapsedTime,
        this.camera.position.x,
        p.y,
        this.camera.position.z,
        p.openDoors,
        p.unlockedDoors,
        activePowerState,
        this.settings.reducedFlashing,
        this.localLightDip,
        this.temporarilyLockedDoors,
        this.emergencyLightsActive,
        this.alarmActive,
      );

      if (this.isMultiplayer) {
        this.updateNetworkActors(dt);
        if (this.roomSnapshot && this.roomSnapshot.status === 'playing') {
          const remotePlayers = this.roomSnapshot.players.filter(
            (pl) => pl.id !== this.localPlayerId,
          );
          this.audio.updateSpatialEntities(
            dt,
            this.camera.position.x,
            p.y,
            this.camera.position.z,
            p.yaw,
            this.roomSnapshot.patients,
            remotePlayers,
          );
        }
      } else if (this.phase === 'playing' && this.soloOutcome === 'playing' && this.soloPatients.length > 0) {
        this.audio.updateSpatialEntities(
          dt,
          this.camera.position.x,
          p.y,
          this.camera.position.z,
          p.yaw,
          this.soloPatients.map((pt) => pt.toNetworkState()),
          [],
        );
      }

      this.audio.update(
        dt,
        worldInfo.lightProximity,
        worldInfo.nearestFlickerDrop,
        p.y < -1.5,
        p.isHiding,
        activePowerState,
        this.dangerLevel,
        this.isGhost,
        this.isGhost ? 1450 : this.proximityAmbientLowpassHz,
      );

      if (now - this.lastHudPublish >= 120) {
        this.publishHud(false);
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private publishHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPublish < 100) return;
    this.lastHudPublish = now;

    const p = this.playerState;
    const zone = getZoneAt(p.x, p.y, p.z, this.currentLayout.zones);
    const hidingLocker = p.hidingLockerId ? this.world.lockers.get(p.hidingLockerId) : null;

    const keys = Array.from(p.inventoryKeys).map((id) => ({
      id,
      label:
        KEY_LABELS[id] ??
        this.currentLayout.pickups.find((pk) => pk.keyId === id)?.label ??
        PICKUPS.find((pk) => pk.keyId === id)?.label ??
        id,
    }));

    const snap = this.roomSnapshot;
    const livingSpectatable = this.getLivingSurvivors();
    const aliveCount = snap
      ? snap.players.filter((pl) => pl.alive && !pl.isGhost).length
      : 1;
    const totalPlayers = snap ? snap.players.length : 1;
    const matchStatus: MatchStatus = snap?.status ?? 'playing';
    const countdownSec = snap && snap.status === 'countdown' ? Math.max(0, snap.countdownSec) : 0;
    const matchElapsedSec = snap
      ? Math.max(0, Math.floor(snap.elapsedSec))
      : Math.max(0, Math.floor(this.soloElapsedSec));
    const powerState: PowerEventState = this.isMultiplayer
      ? snap?.powerState ?? 'normal'
      : this.soloPowerState;
    const spectatedIdx =
      this.isGhost && this.ghostSpectateMode === 'follow' && this.spectateTargetId
        ? livingSpectatable.findIndex((pl) => pl.id === this.spectateTargetId)
        : -1;
    const spectatedPlayer = spectatedIdx >= 0 ? livingSpectatable[spectatedIdx] : null;

    this.onHudUpdate({
      phase: this.phase,
      zoneLabel: zone.label,
      floor: zone.floor,
      battery: Math.round(p.battery),
      flashlightOn: p.flashlightOn,
      flashlightFlickering:
        p.flashlightOn &&
        p.battery > 0 &&
        (p.battery <= LOW_BATTERY_THRESHOLD || this.proximityFlashlightUnstable),
      stamina: Math.round(p.stamina),
      isCrouching: p.isCrouching,
      isSprinting: p.isSprinting,
      isHiding: p.isHiding,
      hidingLockerLabel: hidingLocker?.spec.label ?? null,
      keys,
      notesFoundCount: p.readNotes.size,
      totalNotesCount: NOTES.length,
      interactTarget:
        this.activeNote || this.isGhost || matchStatus === 'countdown'
          ? null
          : this.interaction.getCurrentTarget(),
      statusToast: this.statusToast,
      activeNote: this.activeNote,
      pointerLocked: this.pointerLocked,
      isMuted: this.audio.getMuted(),
      playerX: Number(p.x.toFixed(2)),
      playerY: Number(p.y.toFixed(2)),
      playerZ: Number(p.z.toFixed(2)),
      isMultiplayer: this.isMultiplayer,
      matchStatus,
      countdownSec,
      matchElapsedSec,
      powerState,
      connectionLost: this.connectionLost,
      isGhost: this.isGhost,
      ghostSpectateMode: this.ghostSpectateMode,
      spectatingName: spectatedPlayer?.name ?? null,
      aliveCount,
      totalPlayers,
      patientCount: snap ? snap.patients.length : this.soloPatients.length,
      dangerLevel: Number(this.dangerLevel.toFixed(2)),
      eliminationFlash: this.eliminationFlashTimer > 0,
      spawnIntroAlpha: Number(Math.min(1, this.spawnIntroTimer / 0.55).toFixed(2)),
      chaseTransitionActive: this.chaseTransitionTimer > 0,
      ghostTransitionActive: this.ghostTransitionTimer > 0,
      jumpscarePulse: Number(this.jumpscarePulse.toFixed(2)),
      paAnnouncement: this.paAnnouncementText,
      reducedFlashing: this.settings.reducedFlashing,
      reducedIntensity: this.settings.reducedIntensity,
      matchMode: this.activeDifficultyRules.mode,
      matchModeLabel: this.activeDifficultyRules.badgeLabel,
      matchModeShortTag: this.activeDifficultyRules.shortTag,
      isCustomMatch: this.activeDifficultyRules.isCustom,
      mapSeed: this.currentMapSeed,
      mapSeedCode: formatSeedCode(this.currentMapSeed),
      layoutTopologyLabel: this.currentLayout.summary.topologyLabel,
      activeEventLabel: this.activeEventLabel,
      activeEventNotice: this.activeEventNotice,
      emergencyLightsActive: this.emergencyLightsActive,
      alarmActive: this.alarmActive,
      perceptionDistortion: Number(this.perceptionDistortion.toFixed(2)),
      ghostBoundaryHit: this.ghostBoundaryHit,
      ghostLivingSurvivorsCount: livingSpectatable.length,
      ghostSpectatingIndex: spectatedIdx >= 0 ? spectatedIdx + 1 : 0,
      soloBreakerActivated: this.soloBreakerActivated,
      soloObjective: this.isMultiplayer
        ? null
        : this.soloBreakerActivated
          ? 'Escape via Reception South Exit'
          : this.currentLayout.doors.some(
                (d) => d.id === 'door_basement' && d.locked && !p.unlockedDoors.has('door_basement'),
              ) && !p.inventoryKeys.has('key_basement')
            ? 'Find Basement Key & Reset B1 Breaker'
            : 'Reset B1 Emergency Breaker in Boiler Room',
      soloOutcome: this.soloOutcome,
      soloOutcomeStats:
        !this.isMultiplayer && this.soloOutcome !== 'playing'
          ? {
              survivalTimeSec: Math.floor(this.soloElapsedSec),
              hidesUsed: this.soloHidesUsed,
              doorsInteracted: this.soloDoorsInteracted,
              notesFound: p.readNotes.size,
              totalNotes: NOTES.length,
              seedCode: formatSeedCode(this.currentMapSeed),
              topologyLabel: this.currentLayout.summary.topologyLabel,
              modeLabel: this.activeDifficultyRules.badgeLabel,
              patientCount: this.soloPatients.length,
            }
          : null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.clearNetworkActors();
    this.scene.remove(this.apparition.root);
    this.apparition.dispose();
    this.scene.remove(this.reflectionActor.root);
    this.reflectionActor.dispose();
    this.scene.remove(this.perceptionActor.root);
    this.perceptionActor.dispose();
    this.watcherRenderTarget?.dispose();
    this.watcherMaterial?.dispose();
    this.patientAssets.dispose();
    this.survivorAssets.dispose();
    this.controller.dispose();
    this.audio.dispose();
    this.world.dispose();
    this.materials.dispose();
    this.flashlightBeamCone.geometry.dispose();
    this.flashlightBeamMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
