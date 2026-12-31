/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Ward09Engine } from './game/engine';
import { NetworkClient } from './game/networkClient';
import { HudSnapshot } from './game/types';
import { NOTES } from './game/worldLayout';
import {
  detectBrowserPlatformEnv,
  GameSettings,
  isPortraitViewport,
  loadSettings,
  PlatformProfile,
  requestLandscapeOrientationLock,
  resolvePlatformProfile,
  sanitizeSettings,
  saveSettings,
} from './game/settings';
import { CustomMatchConfig, MatchModeId } from './shared/difficulty';
import {
  LanInfoResponse,
  LobbyConfigPayload,
  RoomStateSnapshot,
} from './shared/multiplayerTypes';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { LobbyModal } from './components/LobbyModal';
import { MatchEndModal } from './components/MatchEndModal';
import { SettingsPanel } from './components/SettingsPanel';
import { LandscapeGate } from './components/LandscapeGate';
import { SoloSetupModal } from './components/SoloSetupModal';
import { SoloOutcomeModal } from './components/SoloOutcomeModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  zoneLabel: 'Reception Lobby',
  floor: 'ground',
  battery: 100,
  flashlightOn: true,
  flashlightFlickering: false,
  stamina: 100,
  isCrouching: false,
  isSprinting: false,
  isHiding: false,
  hidingLockerLabel: null,
  keys: [],
  notesFoundCount: 0,
  totalNotesCount: NOTES.length,
  interactTarget: null,
  statusToast: null,
  activeNote: null,
  pointerLocked: false,
  isMuted: false,
  playerX: 0,
  playerY: 0,
  playerZ: 9.2,
  isMultiplayer: false,
  matchStatus: 'playing',
  countdownSec: 0,
  matchElapsedSec: 0,
  powerState: 'normal',
  connectionLost: false,
  isGhost: false,
  ghostSpectateMode: 'follow',
  spectatingName: null,
  aliveCount: 1,
  totalPlayers: 1,
  patientCount: 0,
  dangerLevel: 0,
  eliminationFlash: false,
  spawnIntroAlpha: 0,
  chaseTransitionActive: false,
  ghostTransitionActive: false,
  jumpscarePulse: 0,
  paAnnouncement: null,
  reducedFlashing: false,
  reducedIntensity: false,
  matchMode: 'medium',
  matchModeLabel: 'MODE 02 · MEDIUM',
  matchModeShortTag: 'MEDIUM',
  isCustomMatch: false,
  mapSeed: 10909,
  mapSeedCode: 'W09-010909',
  layoutTopologyLabel: 'East Service Wing',
  activeEventLabel: null,
  activeEventNotice: null,
  emergencyLightsActive: false,
  alarmActive: false,
  perceptionDistortion: 0,
  ghostBoundaryHit: false,
  ghostLivingSurvivorsCount: 0,
  ghostSpectatingIndex: 0,
  soloBreakerActivated: false,
  soloObjective: null,
  soloOutcome: 'playing',
  soloOutcomeStats: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Ward09Engine | null>(null);
  const netRef = useRef<NetworkClient | null>(null);
  const lastOutcomePlayedRef = useRef<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [platformEnv, setPlatformEnv] = useState(() => detectBrowserPlatformEnv());
  const [dismissedPortraitGate, setDismissedPortraitGate] = useState<boolean>(false);
  const [showTitleSettings, setShowTitleSettings] = useState<boolean>(false);
  const [showSoloSetup, setShowSoloSetup] = useState<boolean>(false);

  // Stage 02/03 LAN Multiplayer UI state
  const [showLobby, setShowLobby] = useState<boolean>(false);
  const [roomSnapshot, setRoomSnapshot] = useState<RoomStateSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyBusy, setLobbyBusy] = useState<boolean>(false);
  const [lanInfo, setLanInfo] = useState<LanInfoResponse>(() => ({
    port: 3000,
    urls: [typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'],
  }));

  const platformProfile: PlatformProfile = resolvePlatformProfile(
    settings.profilePreference,
    platformEnv,
  );
  const isPortrait = isPortraitViewport(platformEnv.width, platformEnv.height);
  const showLandscapeGate = platformProfile === 'mobile' && isPortrait && !dismissedPortraitGate;

  // Keep platform profile & orientation reactive on resize / rotation
  useEffect(() => {
    const handleViewportChange = () => {
      const env = detectBrowserPlatformEnv();
      setPlatformEnv(env);
      if (!isPortraitViewport(env.width, env.height)) {
        setDismissedPortraitGate(false);
      }
    };
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleViewportChange);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
    };
  }, []);

  // Expose active platform profile attribute on body for consistent styling & verification
  useEffect(() => {
    document.body.dataset.profile = platformProfile;
  }, [platformProfile]);

  // Prevent accidental pinch-zoom / browser gestures on mobile during active gameplay
  useEffect(() => {
    if (platformProfile !== 'mobile' || hud.phase !== 'playing') return;
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    return () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
    };
  }, [platformProfile, hud.phase]);

  // Mount WebGLRenderer & Three.js scene strictly ONCE
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new Ward09Engine(
      mountEl,
      (snapshot) => {
        setHud(snapshot);
      },
      autoStart,
    );
    engine.applySettings(settings);
    engineRef.current = engine;

    const net = new NetworkClient({
      onRoomState: (snap) => {
        setRoomSnapshot(snap);
        setLocalPlayerId(net.getSocketId());
        if (snap.status === 'lobby') {
          setShowLobby(true);
        }
        engine.applyServerSnapshot(snap);
      },
      onRoomTick: (snap) => {
        setRoomSnapshot(snap);
        engine.applyServerSnapshot(snap);
      },
      onMatchStarted: (snap) => {
        const sid = net.getSocketId();
        lastOutcomePlayedRef.current = null;
        setRoomSnapshot(snap);
        setLocalPlayerId(sid);
        setShowLobby(false);
        setShowTitleSettings(false);
        setLobbyError(null);
        if (sid) {
          engine.enterMultiplayerMatch(
            sid,
            snap,
            {
              onSendUpdate: (payload) => net.sendPlayerUpdate(payload),
              onSendInteract: (payload) => net.sendInteraction(payload),
              onEmitSound: (payload) => net.emitSound(payload),
            },
            false,
          );
        }
      },
      onPlayerEliminated: (ev) => {
        engine.handlePlayerEliminated(ev);
      },
      onToast: (message) => {
        engine.showServerToast(message);
      },
      onConnectionChange: (connected) => {
        engine.setConnectionLost(!connected);
        if (connected) {
          setLocalPlayerId(net.getSocketId());
        }
      },
    });
    netRef.current = net;



    return () => {
      net.dispose();
      netRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync persisted Stage 04 settings to engine
  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = sanitizeSettings({ ...prev, ...patch });
      saveSettings(next);
      engineRef.current?.applySettings(next);
      return next;
    });
  };

  // Play Victory or Defeat musical cue once when match ends
  useEffect(() => {
    if (!roomSnapshot || roomSnapshot.status !== 'ended') {
      lastOutcomePlayedRef.current = null;
      return;
    }
    const key = `${roomSnapshot.roomCode}_${Math.floor(roomSnapshot.elapsedSec)}`;
    if (lastOutcomePlayedRef.current === key) return;
    lastOutcomePlayedRef.current = key;

    const me = roomSnapshot.players.find((p) => p.id === localPlayerId);
    const localPlayerWon = Boolean(
      roomSnapshot.winner === 'survivor' &&
        localPlayerId &&
        (roomSnapshot.winnerPlayerId === localPlayerId || (me && me.alive && !me.isGhost)),
    );
    engineRef.current?.playMatchOutcomeCue(localPlayerWon);
  }, [roomSnapshot, localPlayerId]);

  const showMatchEnd = Boolean(roomSnapshot && roomSnapshot.status === 'ended');
  const showSoloOutcome = Boolean(
    !hud.isMultiplayer &&
      hud.phase === 'playing' &&
      hud.soloOutcome !== 'playing' &&
      hud.soloOutcomeStats,
  );
  const modalActive =
    showLobby ||
    showMatchEnd ||
    showTitleSettings ||
    showSoloSetup ||
    showSoloOutcome ||
    showLandscapeGate;

  useEffect(() => {
    engineRef.current?.setModalOpen(modalActive);
  }, [modalActive]);

  // === SOLO & MULTIPLAYER HANDLERS ===

  const handleStartSolo = () => {
    if (platformProfile === 'mobile') {
      requestLandscapeOrientationLock().catch(() => {});
    }
    setShowTitleSettings(false);
    setShowSoloSetup(true);
  };

  const handleLaunchSolo = (opts: {
    matchMode: MatchModeId;
    customConfig: CustomMatchConfig;
    seed: number;
  }) => {
    if (platformProfile === 'mobile') {
      requestLandscapeOrientationLock().catch(() => {});
    }
    setShowSoloSetup(false);
    engineRef.current?.startSoloWithConfig({
      matchMode: opts.matchMode,
      customConfig: opts.customConfig,
      seed: opts.seed,
      requestLock: platformProfile === 'desktop',
    });
  };

  const handleOpenMultiplayer = () => {
    if (platformProfile === 'mobile') {
      requestLandscapeOrientationLock().catch(() => {});
    }
    setShowTitleSettings(false);
    setLobbyError(null);
    setShowLobby(true);
    netRef.current?.connect();
    netRef.current?.fetchLanInfo().then((info) => {
      if (info.urls.length > 0) setLanInfo(info);
    });
  };

  const handleCreateRoom = async (
    playerName: string,
    maxPlayers: number,
    matchMode: MatchModeId,
    customConfig: CustomMatchConfig,
  ) => {
    if (!netRef.current) return;
    setLobbyError(null);
    setLobbyBusy(true);
    const res = await netRef.current.createRoom(
      playerName,
      maxPlayers,
      matchMode === 'custom' ? customConfig.patientCount : undefined,
      matchMode,
      customConfig,
    );
    setLobbyBusy(false);
    if (!res.ok || !res.snapshot) {
      setLobbyError(res.error ?? 'Failed to create room.');
      return;
    }
    setLocalPlayerId(netRef.current.getSocketId());
    setRoomSnapshot(res.snapshot);
  };

  const handleConfigureRoom = async (opts: LobbyConfigPayload) => {
    if (!netRef.current) return;
    const res = await netRef.current.configureRoom(opts);
    if (!res.ok && res.error) {
      setLobbyError(res.error);
    }
  };

  const handleJoinRoom = async (roomCode: string, playerName: string) => {
    if (!netRef.current) return;
    setLobbyError(null);
    setLobbyBusy(true);
    const res = await netRef.current.joinRoom(roomCode, playerName);
    setLobbyBusy(false);
    if (!res.ok || !res.snapshot) {
      setLobbyError(res.error ?? 'Unable to join room.');
      return;
    }
    setLocalPlayerId(netRef.current.getSocketId());
    setRoomSnapshot(res.snapshot);
  };

  const handleStartMatch = async () => {
    if (!netRef.current) return;
    setLobbyError(null);
    setLobbyBusy(true);
    const res = await netRef.current.startMatch();
    setLobbyBusy(false);
    if (!res.ok) {
      setLobbyError(res.error ?? 'Cannot start match yet.');
    }
  };

  const handleRematch = async () => {
    if (!netRef.current) return;
    setLobbyError(null);
    setLobbyBusy(true);
    const res = await netRef.current.rematch();
    setLobbyBusy(false);
    if (!res.ok) {
      setLobbyError(res.error ?? 'Unable to start rematch.');
    }
  };

  const handleLeaveRoom = () => {
    netRef.current?.leaveRoom();
    setRoomSnapshot(null);
    setShowLobby(false);
    setLobbyError(null);
    engineRef.current?.exitMultiplayerToTitle();
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#080b0a]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen Overlay over Live 3D Corridor Tour */}
      {hud.phase === 'title' && !showLobby && !showMatchEnd && !showTitleSettings && !showSoloSetup && (
        <TitleOverlay
          onStart={handleStartSolo}
          onOpenMultiplayer={handleOpenMultiplayer}
          onOpenSettings={() => setShowTitleSettings(true)}
          platformProfile={platformProfile}
        />
      )}

      {/* Title Screen Settings Modal */}
      {hud.phase === 'title' && showTitleSettings && !showLobby && !showMatchEnd && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-[#050807]/90"
          data-testid="title-settings-modal"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Audio and Horror Comfort Settings"
            className="ward-modal-reveal w-full max-w-lg max-h-[92vh] overflow-y-auto modal-scroll bg-[#121715] border border-[#3d4c43] p-4 sm:p-6"
          >
            <div className="flex items-baseline justify-between gap-3 border-b border-[#2b352f] pb-3 mb-4">
              <div>
                <div className="font-document text-xs uppercase tracking-[0.16em] text-[#8f998d]">
                  Ward 09 Configuration
                </div>
                <h2 className="font-display text-2xl sm:text-3xl tracking-[0.1em] uppercase text-[#e0dcc9]">
                  Audio &amp; Comfort
                </h2>
              </div>
              <button
                type="button"
                data-testid="close-title-settings-btn"
                onClick={() => setShowTitleSettings(false)}
                className="min-h-[38px] px-3.5 py-1.5 bg-[#19201d] hover:bg-[#232d28] border border-[#36443c] font-mono-tech text-xs uppercase text-[#c7cec3] cursor-pointer"
              >
                Done
              </button>
            </div>

            <SettingsPanel
              settings={settings}
              isMuted={hud.isMuted}
              onUpdateSettings={handleUpdateSettings}
              onToggleMute={() => engineRef.current?.toggleMute()}
            />
          </div>
        </div>
      )}

      {/* LAN Multiplayer Setup & Active Lobby Modal */}
      {showLobby && !showMatchEnd && (
        <LobbyModal
          room={roomSnapshot}
          localPlayerId={localPlayerId}
          lanInfo={lanInfo}
          errorMessage={lobbyError}
          busy={lobbyBusy}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onToggleReady={(ready) => netRef.current?.setReady(ready)}
          onConfigureRoom={handleConfigureRoom}
          onStartMatch={handleStartMatch}
          onLeaveRoom={handleLeaveRoom}
          onCloseToTitle={() => {
            setShowLobby(false);
            setLobbyError(null);
          }}
        />
      )}

      {/* Active First-Person / Ghost Mode HUD */}
      {hud.phase === 'playing' && !showMatchEnd && !showLobby && !showSoloOutcome && (
        <>
          <GameHud
            hud={hud}
            platformProfile={platformProfile}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onOpenPause={() => engineRef.current?.pauseGame()}
            onCloseNote={() => engineRef.current?.closeNote()}
            onRequestLock={() => engineRef.current?.requestPointerLock()}
            onGhostPrevTarget={() => engineRef.current?.cycleGhostSpectateTarget(-1)}
            onGhostNextTarget={() => engineRef.current?.cycleGhostSpectateTarget(1)}
            onGhostToggleCam={() => engineRef.current?.toggleGhostCameraMode()}
          />

          {platformProfile === 'mobile' && (
            <MobileControls
              hud={hud}
              onMoveChange={(x, y) => engineRef.current?.setMobileMove(x, y)}
              onLookDelta={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
              onInteract={() => engineRef.current?.triggerInteractFromUI()}
              onToggleFlashlight={() => engineRef.current?.triggerFlashlightFromUI()}
              onToggleCrouch={() => engineRef.current?.triggerCrouchFromUI()}
              onToggleSprint={(active) => engineRef.current?.setMobileSprint(active)}
              onGhostPrevTarget={() => engineRef.current?.cycleGhostSpectateTarget(-1)}
              onGhostNextTarget={() => engineRef.current?.cycleGhostSpectateTarget(1)}
              onGhostToggleCam={() => engineRef.current?.toggleGhostCameraMode()}
              onGhostAltitudeChange={(val) => engineRef.current?.setMobileAltitude(val)}
            />
          )}
        </>
      )}

      {/* Pause / Match Menu Modal */}
      {hud.phase === 'paused' && !showMatchEnd && !showLobby && (
        <PauseModal
          hud={hud}
          settings={settings}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.restartGame()}
          onReturnToTitle={() => engineRef.current?.returnToTitle()}
          onLeaveMultiplayer={handleLeaveRoom}
          onUpdateSettings={handleUpdateSettings}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Authoritative Match End Outcome Modal (Victory / Defeat + Stats + Rematch) */}
      {showMatchEnd && roomSnapshot && (
        <MatchEndModal
          room={roomSnapshot}
          localPlayerId={localPlayerId}
          busy={lobbyBusy}
          errorMessage={lobbyError}
          onRematch={handleRematch}
          onReturnToLobby={() => netRef.current?.returnToLobby()}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* Solo Survival Setup Modal (Difficulty, Custom Rules & Seed) */}
      {hud.phase === 'title' && showSoloSetup && !showLobby && !showMatchEnd && (
        <SoloSetupModal
          initialSeed={hud.mapSeed}
          onStartSolo={handleLaunchSolo}
          onClose={() => setShowSoloSetup(false)}
        />
      )}

      {/* Solo Survival Victory / Defeat Modal */}
      {showSoloOutcome && hud.soloOutcome !== 'playing' && hud.soloOutcomeStats && (
        <SoloOutcomeModal
          outcome={hud.soloOutcome}
          stats={hud.soloOutcomeStats}
          onRetrySameSeed={() => engineRef.current?.restartGame(true)}
          onNewSeed={() => engineRef.current?.restartGame(false)}
          onReturnToTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Mobile Portrait Orientation Gate (Enforces Landscape Mode) */}
      {showLandscapeGate && (
        <LandscapeGate onDismissFallback={() => setDismissedPortraitGate(true)} />
      )}
    </main>
  );
}
