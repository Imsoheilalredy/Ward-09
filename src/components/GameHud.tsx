import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  BatteryCharging,
  BatteryWarning,
  Bell,
  Camera,
  ChevronsUp,
  Clock,
  DoorClosed,
  DoorOpen,
  Eye,
  EyeOff,
  FileText,
  Flashlight,
  FlashlightOff,
  Footprints,
  KeyRound,
  Lock,
  LogOut,
  MousePointerClick,
  Pause,
  Radio,
  SkipBack,
  SkipForward,
  Unlock,
  User,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { HudSnapshot, InteractableTarget } from '../game/types';
import { PlatformProfile } from '../game/settings';

interface GameHudProps {
  hud: HudSnapshot;
  platformProfile: PlatformProfile;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onCloseNote: () => void;
  onRequestLock: () => void;
  onGhostPrevTarget?: () => void;
  onGhostNextTarget?: () => void;
  onGhostToggleCam?: () => void;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function getModeAccentClass(mode: HudSnapshot['matchMode']): string {
  if (mode === 'custom') return 'text-[#9ec3d9]';
  if (mode === 'hard') return 'text-[#e08877]';
  if (mode === 'easy') return 'text-[#9ac4a4]';
  return 'text-[#d9cb8c]';
}

function renderInteractIcon(target: InteractableTarget) {
  const cls = 'w-4 h-4 shrink-0';
  if (target.kind === 'door') {
    if (target.locked) return <Lock className={`${cls} text-[#d9846c]`} aria-hidden="true" />;
    if (target.prompt.startsWith('Unlock')) return <Unlock className={`${cls} text-[#d9cb8c]`} aria-hidden="true" />;
    if (target.prompt.startsWith('Close')) return <DoorClosed className={cls} aria-hidden="true" />;
    return <DoorOpen className={cls} aria-hidden="true" />;
  }
  if (target.kind === 'locker') return <EyeOff className={cls} aria-hidden="true" />;
  if (target.kind === 'key') return <KeyRound className={`${cls} text-[#d9cb8c]`} aria-hidden="true" />;
  if (target.kind === 'battery') return <BatteryCharging className={`${cls} text-[#9ac4a4]`} aria-hidden="true" />;
  if (target.kind === 'note') return <FileText className={cls} aria-hidden="true" />;
  if (target.kind === 'breaker') return <Zap className={`${cls} text-[#d9cb8c]`} aria-hidden="true" />;
  return null;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  platformProfile,
  onToggleMute,
  onOpenPause,
  onCloseNote,
  onRequestLock,
  onGhostPrevTarget,
  onGhostNextTarget,
  onGhostToggleCam,
}) => {
  const isMobile = platformProfile === 'mobile';
  const desktopBatterySegments = 8;
  const mobileBatterySegments = 5;
  const desktopFilled = Math.ceil((hud.battery / 100) * desktopBatterySegments);
  const mobileFilled = Math.ceil((hud.battery / 100) * mobileBatterySegments);
  const batteryLow = hud.battery <= 18;
  const batteryEmpty = hud.battery <= 0;

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none"
      data-testid={isMobile ? 'hud-profile-mobile' : 'hud-profile-desktop'}
    >
      {/* Subtle Film Grain Atmospheric Texture */}
      <div className="fixed inset-0 film-grain-overlay pointer-events-none" />

      {/* Atmospheric Edge Vignette */}
      <div
        className={`fixed inset-0 transition-opacity duration-300 ${
          hud.isCrouching && !hud.isGhost
            ? 'vignette-crouch opacity-95'
            : 'vignette-horror opacity-80'
        }`}
      />

      {/* Cold Spectral Vignette when in Ghost Mode */}
      {hud.isGhost && <div className="fixed inset-0 vignette-ghost pointer-events-none" />}

      {/* Subtle Threat Proximity / Chase Transition / Elimination Edge Tension */}
      {!hud.isGhost &&
        (hud.dangerLevel > 0.22 || hud.eliminationFlash || hud.chaseTransitionActive) && (
          <div
            className={`fixed inset-0 pointer-events-none transition-opacity duration-150 ${
              hud.chaseTransitionActive && !hud.reducedFlashing ? 'ward-chase-pulse' : ''
            }`}
            style={{
              background: hud.eliminationFlash
                ? 'radial-gradient(circle at center, rgba(130, 24, 18, 0.28) 32%, rgba(96, 16, 12, 0.7) 100%)'
                : 'radial-gradient(circle at center, rgba(95, 24, 18, 0) 54%, rgba(112, 26, 20, 0.46) 100%)',
              opacity: hud.eliminationFlash
                ? hud.reducedFlashing
                  ? 0.55
                  : 0.95
                : Math.min(
                    hud.reducedIntensity ? 0.55 : 0.95,
                    Math.max(
                      hud.chaseTransitionActive ? 0.52 : 0,
                      (hud.dangerLevel - 0.18) * 1.15,
                    ),
                  ),
            }}
          />
        )}

      {/* Stage 06: Subtle Emergency Lighting / Ward Alarm Atmospheric Edge */}
      {!hud.isGhost && (hud.emergencyLightsActive || hud.alarmActive) && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            background:
              'radial-gradient(circle at center, rgba(110, 26, 20, 0) 62%, rgba(128, 32, 22, 0.28) 100%)',
            opacity: hud.reducedFlashing ? 0.4 : hud.alarmActive ? 0.85 : 0.6,
          }}
        />
      )}

      {/* Stage 06: Subtle Psychological Perception Peripheral Haze (client-local, non-intrusive) */}
      {!hud.isGhost && hud.perceptionDistortion > 0.04 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            background:
              'radial-gradient(circle at center, rgba(10, 14, 13, 0) 48%, rgba(8, 12, 11, 0.72) 100%)',
            opacity: Math.min(hud.reducedFlashing ? 0.35 : 0.65, hud.perceptionDistortion),
          }}
        />
      )}

      {/* Controlled Non-Graphic Jumpscare Subtle Vignette Contraction */}
      {!hud.isGhost && hud.jumpscarePulse > 0.04 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(4, 6, 5, 0) 38%, rgba(4, 6, 5, 0.82) 100%)',
            opacity: Math.min(hud.reducedFlashing ? 0.35 : 0.78, hud.jumpscarePulse),
          }}
        />
      )}

      {/* Spawn Awaken Smooth Dark Fade-In Transition */}
      {hud.spawnIntroAlpha > 0.01 && (
        <div
          className="fixed inset-0 z-[8] pointer-events-none bg-[#040605]"
          style={{ opacity: Math.min(0.82, hud.spawnIntroAlpha * hud.spawnIntroAlpha) }}
        />
      )}

      {/* MINIMAL UNOBSTRUCTIVE LOCKER EXIT CUE (Real 3D locker & 3 viewing slits remain 100% unobstructed) */}
      {hud.isHiding && !hud.isGhost && (
        <div
          data-testid="locker-exit-hint"
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 bg-[#0a0f0d]/88 border border-[#3a4940] font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#dcd7c4] ${
            isMobile ? 'bottom-4' : 'bottom-6'
          }`}
        >
          <EyeOff className="w-3.5 h-3.5 text-[#9eb5a4]" aria-hidden="true" />
          <span className="text-[#9eb5a4]">Hidden</span>
          <span className="text-[#45544b]" aria-hidden="true">|</span>
          <LogOut className="w-3.5 h-3.5 text-[#d9cb8c]" aria-hidden="true" />
          <span>{isMobile ? 'Exit' : '[E] Exit'}</span>
        </div>
      )}

      {/* GHOST TRANSITION AWAKEN BANNER (2.6s Reveal on Elimination) */}
      {hud.isGhost && hud.ghostTransitionActive && (
        <div className="fixed inset-x-0 top-[22%] z-25 flex flex-col items-center pointer-events-none px-4">
          <div className="ward-ghost-awaken bg-[#081014]/92 border border-[#4a6572] px-6 py-3 text-center">
            <div className="flex items-center justify-center gap-2 font-display text-2xl sm:text-3xl tracking-[0.14em] uppercase text-[#b9d4df]">
              <Eye className="w-6 h-6 text-[#8eb4c2]" aria-hidden="true" />
              <span>Ghost Mode</span>
            </div>
            <div className="mt-1 font-document text-xs text-[#8eaab6]">
              Eliminated. Observe surviving players without interfering.
            </div>
          </div>
        </div>
      )}

      {/* STAGE 06: SYNCHRONIZED MATCH EVENT ALERT BANNER */}
      {hud.activeEventNotice && !hud.activeNote && hud.matchStatus !== 'countdown' && (
        <div
          data-testid="match-event-banner"
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1 bg-[#18100f]/92 border border-[#734237] font-mono-tech text-[11px] text-[#e6c4b5] max-w-[88vw] ${
            hud.isGhost
              ? isMobile
                ? 'top-[78px]'
                : 'top-[90px]'
              : isMobile
                ? 'top-[48px]'
                : 'top-[56px]'
          }`}
        >
          {hud.alarmActive ? (
            <Bell className="w-3.5 h-3.5 text-[#df7b63] shrink-0" aria-hidden="true" />
          ) : hud.powerState === 'blackout' ? (
            <ZapOff className="w-3.5 h-3.5 text-[#df7b63] shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-[#d9b675] shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{hud.activeEventNotice}</span>
        </div>
      )}

      {/* DISTANT HOSPITAL PA INTERCOM ANNOUNCEMENT CAPTION */}
      {hud.paAnnouncement && !hud.activeNote && hud.matchStatus !== 'countdown' && (
        <div
          data-testid="pa-announcement"
          className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 bg-[#0a0f0d]/90 border border-[#3a473f] font-document text-[11px] sm:text-xs text-[#cbc7b4] max-w-[88vw] ${
            hud.activeEventNotice || hud.isGhost
              ? isMobile
                ? 'top-[82px]'
                : 'top-[92px]'
              : isMobile
                ? 'top-[48px]'
                : 'top-[56px]'
          }`}
        >
          <Radio className="w-3.5 h-3.5 text-[#c7b97c] shrink-0" aria-hidden="true" />
          <span className="truncate">{hud.paAnnouncement}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PROFILE A: ICON-FIRST MINIMAL MOBILE LANDSCAPE HUD                    */}
      {/* ===================================================================== */}
      {isMobile ? (
        <>
          {/* Compact Top-Left Mobile Strip: Zone + Icon Battery & Stamina */}
          <div className="fixed top-2.5 left-4 safe-top z-20 flex flex-col gap-1 max-w-[44vw]">
            <div className="flex items-baseline gap-1.5">
              <span
                className="font-display text-base tracking-[0.08em] uppercase text-[#dcd8c6] hud-stroke truncate"
                data-testid="hud-zone"
              >
                {hud.zoneLabel}
              </span>
              <span className="font-mono-tech text-[10px] tracking-[0.12em] uppercase text-[#8f9a8e] hud-stroke shrink-0">
                {hud.floor === 'basement' ? 'B1' : 'F1'}
              </span>
            </div>

            {!hud.isGhost && (
              <div className="flex items-center gap-1.5">
                {/* Icon-only Battery Meter (Non-color-only state via icon swap + warning glyph) */}
                <div
                  className="flex items-center gap-1.5 bg-[#0b100e]/86 border border-[#2d3832] px-2 py-1"
                  aria-label={`Flashlight ${hud.flashlightOn ? 'on' : 'off'}, battery ${hud.battery}%`}
                >
                  {batteryLow ? (
                    <BatteryWarning className="w-3.5 h-3.5 text-[#d97762] shrink-0" aria-hidden="true" />
                  ) : hud.flashlightOn ? (
                    <Flashlight className="w-3.5 h-3.5 text-[#d9cb8c] shrink-0" aria-hidden="true" />
                  ) : (
                    <FlashlightOff className="w-3.5 h-3.5 text-[#7f8a7f] shrink-0" aria-hidden="true" />
                  )}
                  <div className="flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: mobileBatterySegments }).map((_, i) => {
                      const active = i < mobileFilled;
                      return (
                        <span
                          key={i}
                          className={`w-1.5 h-2 ${
                            active
                              ? batteryLow
                                ? 'bg-[#c25c44]'
                                : hud.flashlightOn
                                  ? 'bg-[#c9bd80]'
                                  : 'bg-[#5c6d63]'
                              : 'bg-[#1f2623]'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <span
                    className={`font-mono-tech text-[10px] tabular-nums ${
                      batteryLow ? 'text-[#d97762]' : 'text-[#d7d3c0]'
                    }`}
                    data-testid="hud-battery"
                  >
                    {hud.battery}%
                  </span>
                </div>

                {/* Compact Stamina Icon Strip */}
                {hud.stamina < 99 && (
                  <div
                    className="flex items-center gap-1 bg-[#0b100e]/86 border border-[#2d3832] px-1.5 py-1"
                    aria-label={`Stamina ${hud.stamina}%`}
                  >
                    <Footprints className="w-3 h-3 text-[#8ea393] shrink-0" aria-hidden="true" />
                    <div className="w-10 h-1.5 bg-[#18201c]">
                      <div
                        className="h-full bg-[#8ea393] transition-all duration-100"
                        style={{ width: `${hud.stamina}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Key Indicator */}
                {hud.keys.length > 0 && (
                  <div
                    className="flex items-center gap-1 bg-[#0b100e]/86 border border-[#4a442d] px-1.5 py-1 font-mono-tech text-[10px] text-[#d9cb8c]"
                    data-testid="hud-keys"
                    title={hud.keys.map((k) => k.label).join(', ')}
                  >
                    <KeyRound className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">{hud.keys.length}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Compact Top-Center Mobile Solo Objective Strip */}
          {!hud.isMultiplayer && hud.soloObjective && (
            <div
              className="fixed top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-2.5 py-1 bg-[#0b100e]/88 border border-[#324038] font-mono-tech text-[10px] text-[#cfd4c8] max-w-[44vw]"
              data-testid="solo-status-bar"
            >
              <span className={`uppercase tracking-wider font-semibold shrink-0 ${getModeAccentClass(hud.matchMode)}`}>
                {hud.isCustomMatch ? 'CUSTOM' : hud.matchModeShortTag}
              </span>
              <span
                className={`truncate ${hud.soloBreakerActivated ? 'text-[#9ac4a4] font-semibold' : 'text-[#dcd7c4]'}`}
                title={hud.soloObjective}
              >
                {hud.soloObjective}
              </span>
              <span className="flex items-center gap-1 tabular-nums text-[#d6c785] shrink-0">
                <Clock className="w-3 h-3 text-[#a69b6c]" aria-hidden="true" />
                {formatTimer(hud.matchElapsedSec)}
              </span>
            </div>
          )}

          {/* Compact Top-Center Mobile Multiplayer Status */}
          {hud.isMultiplayer && (
            <div
              className="fixed top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-2.5 py-1 bg-[#0b100e]/88 border border-[#324038] font-mono-tech text-[11px] text-[#cfd4c8]"
              data-testid="mp-status-bar"
            >
              <span
                data-testid="hud-difficulty-badge"
                className={`uppercase tracking-wider font-semibold ${getModeAccentClass(hud.matchMode)}`}
              >
                {hud.isCustomMatch ? 'CUSTOM' : hud.matchModeShortTag}
              </span>
              <span className="flex items-center gap-1 tabular-nums text-[#d8d3bf]">
                <Users className="w-3 h-3 text-[#8e9b90]" aria-hidden="true" />
                {hud.aliveCount}/{hud.totalPlayers}
              </span>
              <span className="flex items-center gap-1 tabular-nums text-[#d6c785]">
                <Clock className="w-3 h-3 text-[#a69b6c]" aria-hidden="true" />
                {formatTimer(hud.matchElapsedSec)}
              </span>
              {hud.powerState !== 'normal' && (
                <span className="flex items-center gap-1 text-[#d9846c] uppercase">
                  {hud.powerState === 'blackout' ? (
                    <ZapOff className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Zap className="w-3 h-3" aria-hidden="true" />
                  )}
                </span>
              )}
            </div>
          )}

          {/* Top-Right Mobile Icon-Only Utility Controls (>= 44x44px hit areas) */}
          <div className="fixed top-2.5 right-4 safe-top z-20 flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
              title={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-11 h-11 flex items-center justify-center bg-[#0d1210]/88 border border-[#344039] text-[#cfd4c8] cursor-pointer"
            >
              {hud.isMuted ? (
                <VolumeX className="w-5 h-5 text-[#c76d56]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-pause-btn"
              aria-label="Open pause menu"
              title="Pause menu"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenPause();
              }}
              className="w-11 h-11 flex items-center justify-center bg-[#0d1210]/88 border border-[#344039] text-[#cfd4c8] cursor-pointer"
            >
              <Pause className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : (
        /* ===================================================================== */
        /* PROFILE B: ICON-FIRST MINIMAL DESKTOP WIDESCREEN HUD                  */
        /* ===================================================================== */
        <>
          {/* TOP-LEFT: Quiet Zone Title & Minimal Icon Counters */}
          <div className="fixed top-5 left-6 z-20 flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <span
                className="font-display text-2xl tracking-[0.08em] uppercase text-[#dcd8c6] hud-stroke"
                data-testid="hud-zone"
              >
                {hud.zoneLabel}
              </span>
              <span className="font-mono-tech text-[11px] tracking-[0.14em] uppercase text-[#8f998d] hud-stroke">
                {hud.floor === 'basement' ? 'B1' : 'F1'}
              </span>
            </div>

            {!hud.isGhost && (
              <div className="flex items-center gap-3 text-xs font-mono-tech text-[#9da699] hud-stroke">
                <span
                  className="inline-flex items-center gap-1"
                  title={`Documents found: ${hud.notesFoundCount} of ${hud.totalNotesCount}`}
                >
                  <FileText className="w-3.5 h-3.5 text-[#8c9689]" aria-hidden="true" />
                  <span className="tabular-nums">
                    {hud.notesFoundCount}/{hud.totalNotesCount}
                  </span>
                </span>

                {hud.keys.length > 0 && (
                  <span
                    className="inline-flex items-center gap-1 text-[#cfc082]"
                    data-testid="hud-keys"
                    title={hud.keys.map((k) => k.label).join(', ')}
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{hud.keys.map((k) => k.label).join(', ')}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* TOP-CENTER: Compact Solo Objective & Survival Telemetry Strip */}
          {!hud.isMultiplayer && hud.soloObjective && (
            <div
              className="fixed top-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-1.5 bg-[#0b100e]/86 border border-[#324038] font-mono-tech text-xs text-[#cfd4c8] max-w-[54vw]"
              data-testid="solo-status-bar"
            >
              <span
                data-testid="hud-difficulty-badge"
                className={`uppercase tracking-[0.14em] font-semibold shrink-0 ${getModeAccentClass(hud.matchMode)}`}
              >
                {hud.isCustomMatch ? 'CUSTOM' : hud.matchModeShortTag}
              </span>
              <span className="text-[#3e4c44]" aria-hidden="true">|</span>
              <span
                className={`truncate ${hud.soloBreakerActivated ? 'text-[#9ac4a4] font-semibold' : 'text-[#dedac7]'}`}
                title={hud.soloObjective}
              >
                {hud.soloObjective}
              </span>
              <span className="text-[#3e4c44]" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums text-[#d6c785] shrink-0">
                <Clock className="w-3.5 h-3.5 text-[#a89c6a]" aria-hidden="true" />
                {formatTimer(hud.matchElapsedSec)}
              </span>
              {hud.powerState !== 'normal' && (
                <>
                  <span className="text-[#3e4c44]" aria-hidden="true">|</span>
                  <span className="inline-flex items-center gap-1 text-[#d9846c] uppercase tracking-wider shrink-0">
                    {hud.powerState === 'blackout' ? (
                      <>
                        <ZapOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Blackout</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Surge</span>
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
          )}

          {/* TOP-CENTER: Compact Icon-Led Desktop Multiplayer Status Strip */}
          {hud.isMultiplayer && (
            <div
              className="fixed top-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-1.5 bg-[#0b100e]/86 border border-[#324038] font-mono-tech text-xs text-[#cfd4c8]"
              data-testid="mp-status-bar"
            >
              <span
                data-testid="hud-difficulty-badge"
                className={`uppercase tracking-[0.14em] font-semibold ${getModeAccentClass(hud.matchMode)}`}
              >
                {hud.isCustomMatch ? 'CUSTOM' : hud.matchModeShortTag}
              </span>
              <span className="text-[#3e4c44]" aria-hidden="true">|</span>
              <span
                className="inline-flex items-center gap-1.5 tabular-nums text-[#d8d3bf]"
                title="Living survivors"
              >
                <Users className="w-3.5 h-3.5 text-[#8f9c91]" aria-hidden="true" />
                {hud.aliveCount}/{hud.totalPlayers}
              </span>
              <span className="text-[#3e4c44]" aria-hidden="true">|</span>
              <span
                className="inline-flex items-center gap-1.5 tabular-nums text-[#d6c785]"
                title="Match duration"
              >
                <Clock className="w-3.5 h-3.5 text-[#a89c6a]" aria-hidden="true" />
                {formatTimer(hud.matchElapsedSec)}
              </span>
              {hud.powerState !== 'normal' && (
                <>
                  <span className="text-[#3e4c44]" aria-hidden="true">|</span>
                  <span className="inline-flex items-center gap-1 text-[#d9846c] uppercase tracking-wider">
                    {hud.powerState === 'blackout' ? (
                      <>
                        <ZapOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Blackout</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Surge</span>
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
          )}

          {/* TOP-RIGHT: Icon-Only Desktop Utility Controls */}
          <div className="fixed top-5 right-6 z-20 flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 flex items-center justify-center bg-[#0d1210]/85 hover:bg-[#19221e] border border-[#344039] text-[#cfd4c8] transition-colors cursor-pointer"
              title={hud.isMuted ? 'Unmute (M)' : 'Mute (M)'}
            >
              {hud.isMuted ? (
                <VolumeX className="w-4 h-4 text-[#c76d56]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-pause-btn"
              aria-label="Pause menu (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenPause();
              }}
              className="w-10 h-10 flex items-center justify-center bg-[#0d1210]/85 hover:bg-[#19221e] border border-[#344039] text-[#cfd4c8] transition-colors cursor-pointer"
              title="Pause (Esc)"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* DESKTOP BOTTOM-LEFT: Minimal Icon Battery, Stamina & Posture Strip */}
          {!hud.isGhost && (
            <div className="fixed bottom-5 left-6 z-20 flex flex-col gap-1.5">
              {hud.stamina < 99 && (
                <div
                  className="flex items-center gap-2 bg-[#0c110f]/82 border border-[#2b3430] px-2.5 py-1 w-[178px]"
                  aria-label={`Stamina ${hud.stamina}%`}
                >
                  <Footprints className="w-3.5 h-3.5 text-[#8ea393] shrink-0" aria-hidden="true" />
                  <div className="flex-1 h-1.5 bg-[#161c1a]">
                    <div
                      className="h-full bg-[#8ea393] transition-all duration-100"
                      style={{ width: `${hud.stamina}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 bg-[#0c110f]/86 border border-[#2f3b34] px-2.5 py-1.5">
                {/* Flashlight icon + non-color-only state */}
                <span
                  className="inline-flex items-center gap-1"
                  title={
                    batteryEmpty
                      ? 'Battery depleted'
                      : hud.flashlightOn
                        ? 'Flashlight on (F)'
                        : 'Flashlight off (F)'
                  }
                >
                  {batteryLow ? (
                    <BatteryWarning className="w-4 h-4 text-[#d97762]" aria-hidden="true" />
                  ) : hud.flashlightOn ? (
                    <Flashlight className="w-4 h-4 text-[#d9cb8c]" aria-hidden="true" />
                  ) : (
                    <FlashlightOff className="w-4 h-4 text-[#6f7b72]" aria-hidden="true" />
                  )}
                </span>

                <div className="flex items-center gap-0.5 w-[74px]" aria-hidden="true">
                  {Array.from({ length: desktopBatterySegments }).map((_, i) => {
                    const filled = i < desktopFilled;
                    return (
                      <span
                        key={i}
                        className={`h-2 flex-1 ${
                          filled
                            ? batteryLow
                              ? 'bg-[#c25c44]'
                              : hud.flashlightOn
                                ? 'bg-[#cbbd7c]'
                                : 'bg-[#5c6e63]'
                            : 'bg-[#1a211e]'
                        }`}
                      />
                    );
                  })}
                </div>

                <span
                  className={`font-mono-tech text-[11px] tabular-nums w-8 text-right ${
                    batteryLow ? 'text-[#d97762]' : 'text-[#ddd8c5]'
                  }`}
                  data-testid="hud-battery"
                >
                  {hud.battery}%
                </span>

                <span className="text-[#2f3a34]" aria-hidden="true">|</span>

                {/* Icon-led Posture Indicator */}
                <span
                  className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#a5aea3]"
                  data-testid="hud-posture"
                  title="Current posture (Ctrl crouch · Shift sprint)"
                >
                  {hud.isHiding ? (
                    <EyeOff className="w-3.5 h-3.5 text-[#9eb5a4]" aria-hidden="true" />
                  ) : hud.isCrouching ? (
                    <ArrowDown className="w-3.5 h-3.5 text-[#9eb5a4]" aria-hidden="true" />
                  ) : hud.isSprinting ? (
                    <ChevronsUp className="w-3.5 h-3.5 text-[#d9cb8c]" aria-hidden="true" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-[#8a9488]" aria-hidden="true" />
                  )}
                  <span className="sr-only">
                    {hud.isHiding
                      ? 'Hiding'
                      : hud.isCrouching
                        ? 'Crouching'
                        : hud.isSprinting
                          ? 'Sprinting'
                          : 'Standing'}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Subtle Compact Pointer-Lock Button on Desktop when unlocked */}
          {!hud.pointerLocked && !hud.activeNote && !hud.isGhost && (
            <button
              type="button"
              tabIndex={-1}
              title="Click to lock mouse cursor, or drag scene to look around"
              onClick={(e) => {
                e.currentTarget.blur();
                onRequestLock();
              }}
              className="fixed bottom-5 right-6 z-20 pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0d1311]/86 hover:bg-[#19231f] border border-[#35433b] font-mono-tech text-[11px] text-[#aeb7ab] cursor-pointer"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-[#c7b97c]" aria-hidden="true" />
              <span>Lock Mouse</span>
            </button>
          )}
        </>
      )}

      {/* NETWORK RECONNECTION WARNING */}
      {hud.isMultiplayer && hud.connectionLost && (
        <div
          role="alert"
          data-testid="connection-lost-banner"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-1.5 bg-[#261412]/94 border border-[#8c493a] font-mono-tech text-xs uppercase tracking-wider text-[#e8b0a0] whitespace-nowrap"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Reconnecting...</span>
        </div>
      )}

      {/* SYNCHRONIZED MATCH START COUNTDOWN OVERLAY (3 · 2 · 1) */}
      {hud.isMultiplayer && hud.matchStatus === 'countdown' && (
        <div
          data-testid="match-countdown"
          className="fixed inset-0 z-25 flex flex-col items-center justify-center pointer-events-none bg-[#050807]/50"
        >
          <div className="ward-modal-reveal bg-[#0b100e]/94 border border-[#44544a] px-8 py-5 text-center min-w-[260px]">
            <div className="font-document text-xs uppercase tracking-[0.18em] text-[#98a296]">
              Last Survivor Wins
            </div>
            <div
              data-testid="countdown-difficulty-label"
              className={`mt-1 font-mono-tech text-[11px] uppercase tracking-[0.18em] font-semibold ${getModeAccentClass(hud.matchMode)}`}
            >
              {hud.matchModeLabel}
            </div>
            <div
              key={Math.max(1, Math.ceil(hud.countdownSec))}
              data-testid="countdown-value"
              className="ward-countdown-pulse font-display text-7xl sm:text-8xl text-[#ded297] tabular-nums leading-none my-2"
            >
              {Math.max(1, Math.ceil(hud.countdownSec))}
            </div>
            <div className="flex items-center justify-center gap-1.5 font-mono-tech text-xs text-[#b5bdb2]">
              <AlertTriangle className="w-3.5 h-3.5 text-[#d9846c]" aria-hidden="true" />
              <span>
                {hud.patientCount} {hud.patientCount === 1 ? 'Patient' : 'Patients'} Deployed
              </span>
            </div>
          </div>
        </div>
      )}

      {/* CENTER: Precision Crosshair & Compact Icon-Led Contextual Interaction Prompt */}
      {!hud.activeNote && !hud.isHiding && !hud.isGhost && hud.matchStatus !== 'countdown' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center pointer-events-none">
          <div className="relative flex items-center justify-center w-6 h-6">
            <span
              className={`rounded-full transition-all duration-150 ${
                hud.interactTarget
                  ? 'w-2 h-2 bg-[#d9cb8c] ring-2 ring-[#d9cb8c]/40'
                  : 'w-1 h-1 bg-[#d6d3c4]/70'
              }`}
            />
          </div>

          {hud.interactTarget && (
            <div
              className="mt-2.5 px-3 py-1.5 bg-[#0b100e]/92 border border-[#3d4c43] text-center"
              data-testid="interact-prompt"
            >
              <div className="flex items-center justify-center gap-2 font-display text-sm tracking-[0.08em] uppercase text-[#e4e0cd]">
                {renderInteractIcon(hud.interactTarget)}
                {!isMobile && !hud.interactTarget.locked && (
                  <span className="font-mono-tech text-[11px] px-1.5 py-0.5 bg-[#26332c] border border-[#52665a] text-[#d9cb8c] leading-none">
                    E
                  </span>
                )}
                <span className={hud.interactTarget.locked ? 'text-[#d9846c]' : ''}>
                  {hud.interactTarget.prompt}
                </span>
              </div>
              {hud.interactTarget.subPrompt && (
                <div className="mt-0.5 font-document text-[10px] text-[#95a093]">
                  {hud.interactTarget.subPrompt}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STATUS TOAST */}
      {hud.statusToast && !hud.activeNote && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 bg-[#0c1210]/92 border border-[#3e4f45] font-document text-xs tracking-wide text-[#dcd7c3] whitespace-nowrap max-w-[86vw] truncate ${
            isMobile ? 'bottom-16' : hud.isGhost ? 'bottom-24' : 'bottom-16'
          }`}
          data-testid="hud-toast"
        >
          {hud.statusToast}
        </div>
      )}

      {/* STAGE 06: DEDICATED GHOST SPECTATOR HUD (Distinct Spectral Framing & Non-Interactive Status) */}
      {hud.isGhost && (
        <>
          {/* Spectral Top Framing Bar */}
          <div
            data-testid="ghost-spectator-header"
            className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-1 bg-[#081217]/92 border border-[#476878] font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#a9cad6] ${
              isMobile ? 'top-[46px]' : 'top-[54px]'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-[#7fb5c9] shrink-0" aria-hidden="true" />
            <span>Spectator</span>
            <span className="text-[#395563]" aria-hidden="true">|</span>
            <span className="text-[#d4e4ea]">
              {hud.ghostSpectateMode === 'follow' ? 'Follow Cam' : 'Free Cam'}
            </span>
            {hud.ghostBoundaryHit && (
              <>
                <span className="text-[#395563]" aria-hidden="true">|</span>
                <span className="text-[#dfb07c]">Wing Boundary</span>
              </>
            )}
          </div>

          {/* Dedicated Bottom Ghost Control Dock */}
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto flex items-center gap-2 px-3 py-2 bg-[#081116]/94 border border-[#496978] max-w-[94vw] ${
              isMobile ? 'bottom-4' : 'bottom-5'
            }`}
            data-testid="ghost-hud-banner"
          >
            {!isMobile && (
              <button
                type="button"
                tabIndex={-1}
                title="Previous surviving player (Q)"
                aria-label="Previous surviving player"
                data-testid="ghost-prev-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onGhostPrevTarget?.();
                }}
                className="min-h-[34px] px-2 py-1 inline-flex items-center gap-1 bg-[#122028] hover:bg-[#1a2e38] border border-[#43606e] font-mono-tech text-[11px] uppercase text-[#c7dce4] cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                <span>[Q]</span>
              </button>
            )}

            <div className="flex items-center gap-2 px-1.5 min-w-0">
              <Eye className="w-4 h-4 text-[#84b8cc] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-mono-tech text-xs text-[#dce9ee] truncate leading-tight">
                  {hud.ghostSpectateMode === 'follow' && hud.spectatingName
                    ? `${hud.spectatingName}${
                        hud.ghostLivingSurvivorsCount > 0 && hud.ghostSpectatingIndex > 0
                          ? ` (${hud.ghostSpectatingIndex}/${hud.ghostLivingSurvivorsCount})`
                          : ''
                      }`
                    : 'Free Roam Camera'}
                </div>
                {!isMobile && (
                  <div className="font-mono-tech text-[10px] text-[#7ea1b0] leading-tight mt-0.5">
                    {hud.ghostSpectateMode === 'freecam'
                      ? 'WASD Fly · Space/C Altitude · Non-Interactive'
                      : 'Non-Interactive · Observing Living Survivors'}
                  </div>
                )}
              </div>
            </div>

            {!isMobile && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  title="Next surviving player (E / Space)"
                  aria-label="Next surviving player"
                  data-testid="ghost-next-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onGhostNextTarget?.();
                  }}
                  className="min-h-[34px] px-2 py-1 inline-flex items-center gap-1 bg-[#122028] hover:bg-[#1a2e38] border border-[#43606e] font-mono-tech text-[11px] uppercase text-[#c7dce4] cursor-pointer"
                >
                  <span>[E]</span>
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  title={
                    hud.ghostSpectateMode === 'follow'
                      ? 'Switch to Free Cam (V / Tab)'
                      : 'Follow Survivor (V / Tab)'
                  }
                  aria-label={
                    hud.ghostSpectateMode === 'follow' ? 'Switch to Free Cam' : 'Follow Survivor'
                  }
                  data-testid="ghost-toggle-cam-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onGhostToggleCam?.();
                  }}
                  className="min-h-[34px] px-2.5 py-1 inline-flex items-center gap-1.5 bg-[#152832] hover:bg-[#1e3744] border border-[#527788] font-mono-tech text-[11px] uppercase text-[#d8ebf2] cursor-pointer"
                >
                  {hud.ghostSpectateMode === 'follow' ? (
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <User className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{hud.ghostSpectateMode === 'follow' ? 'Free [V]' : 'Follow [V]'}</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* READABLE INSTITUTIONAL NOTE MODAL (Vintage Special Elite Document) */}
      {hud.activeNote && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#050807]/84 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={hud.activeNote.title}
            data-testid="note-modal"
            className="ward-modal-reveal w-full max-w-lg max-h-[90vh] overflow-y-auto modal-scroll bg-[#161a18] border border-[#4a574f] p-5 sm:p-7 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#313b35] pb-3 mb-4">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono-tech text-[11px] tracking-[0.16em] uppercase text-[#95a093]">
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{hud.activeNote.subtitle}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl tracking-wide text-[#e2decb] mt-1">
                  {hud.activeNote.title}
                </h2>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-mono-tech text-xs text-[#8e968b]">
                  {hud.activeNote.date}
                </span>
                <button
                  type="button"
                  onClick={onCloseNote}
                  aria-label="Close document"
                  title="Close (E / Esc)"
                  className="w-9 h-9 flex items-center justify-center bg-[#232c27] hover:bg-[#313e37] border border-[#4a5b51] text-[#e2decb] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-3.5 font-document text-sm sm:text-[15px] leading-relaxed text-[#ccc8b8]">
              {hud.activeNote.body.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            <div className="mt-6 pt-3.5 border-t border-[#313b35] flex items-center justify-between gap-3">
              <span className="font-mono-tech text-[11px] text-[#879084]">
                {isMobile ? 'Tap to resume' : '[E] or [Esc]'}
              </span>
              <button
                type="button"
                onClick={onCloseNote}
                className="min-h-[42px] px-4 py-1.5 inline-flex items-center gap-2 bg-[#374a3f] hover:bg-[#445c4e] text-[#e8e4d4] font-display text-base tracking-[0.12em] uppercase border border-[#607869] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
