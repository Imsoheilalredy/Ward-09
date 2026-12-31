import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  BatteryWarning,
  Camera,
  ChevronsUp,
  DoorClosed,
  DoorOpen,
  Eye,
  EyeOff,
  FileText,
  Flashlight,
  FlashlightOff,
  Hand,
  KeyRound,
  Lock,
  LogOut,
  SkipBack,
  SkipForward,
  Unlock,
  Zap,
} from 'lucide-react';
import { HudSnapshot, InteractableTarget } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMoveChange: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onInteract: () => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onToggleSprint: (active: boolean) => void;
  onGhostPrevTarget?: () => void;
  onGhostNextTarget?: () => void;
  onGhostToggleCam?: () => void;
  onGhostAltitudeChange?: (val: number) => void;
}

const STICK_RADIUS = 42;

function getContextInteractMeta(
  isHiding: boolean,
  target: InteractableTarget | null,
): { icon: React.ReactNode; caption: string | null; ariaLabel: string } {
  const cls = 'w-6 h-6';
  if (isHiding) {
    return {
      icon: <LogOut className={cls} aria-hidden="true" />,
      caption: 'Exit',
      ariaLabel: 'Exit locker',
    };
  }
  if (!target) {
    return {
      icon: <Hand className="w-5 h-5" aria-hidden="true" />,
      caption: null,
      ariaLabel: 'Interact',
    };
  }
  if (target.kind === 'door') {
    if (target.locked) {
      return {
        icon: <Lock className={cls} aria-hidden="true" />,
        caption: 'Locked',
        ariaLabel: 'Door locked',
      };
    }
    if (target.prompt.startsWith('Unlock')) {
      return {
        icon: <Unlock className={cls} aria-hidden="true" />,
        caption: 'Unlock',
        ariaLabel: 'Unlock door',
      };
    }
    if (target.prompt.startsWith('Close')) {
      return {
        icon: <DoorClosed className={cls} aria-hidden="true" />,
        caption: 'Close',
        ariaLabel: 'Close door',
      };
    }
    return {
      icon: <DoorOpen className={cls} aria-hidden="true" />,
      caption: 'Open',
      ariaLabel: 'Open door',
    };
  }
  if (target.kind === 'locker') {
    return {
      icon: <EyeOff className={cls} aria-hidden="true" />,
      caption: 'Hide',
      ariaLabel: 'Hide inside locker',
    };
  }
  if (target.kind === 'battery') {
    return {
      icon: <BatteryCharging className={cls} aria-hidden="true" />,
      caption: 'Take',
      ariaLabel: 'Take battery cell',
    };
  }
  if (target.kind === 'key') {
    return {
      icon: <KeyRound className={cls} aria-hidden="true" />,
      caption: 'Key',
      ariaLabel: 'Take key',
    };
  }
  if (target.kind === 'note') {
    return {
      icon: <FileText className={cls} aria-hidden="true" />,
      caption: 'Read',
      ariaLabel: 'Read document',
    };
  }
  if (target.kind === 'breaker') {
    return {
      icon: <Zap className={cls} aria-hidden="true" />,
      caption: 'Power',
      ariaLabel: 'Inspect breaker',
    };
  }
  return {
    icon: <Hand className={cls} aria-hidden="true" />,
    caption: 'Use',
    ariaLabel: target.prompt,
  };
}

/**
 * Icon-First Android / Mobile Landscape Touch Interface:
 * - Left-side virtual analog joystick (tracked by touch.identifier)
 * - Right-side camera touch surface supporting smooth head look (including inside lockers)
 * - Accessible >= 48x48px icon buttons with distinct state icons & contextual micro-captions
 */
export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMoveChange,
  onLookDelta,
  onInteract,
  onToggleFlashlight,
  onToggleCrouch,
  onToggleSprint,
  onGhostPrevTarget,
  onGhostNextTarget,
  onGhostToggleCam,
  onGhostAltitudeChange,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprintToggle, setSprintToggle] = useState(false);

  // Keep sprint button state synced when player hides, crouches, becomes ghost, or pauses
  useEffect(() => {
    if (sprintToggle && (hud.isHiding || hud.isCrouching || hud.isGhost || hud.phase !== 'playing')) {
      setSprintToggle(false);
      onToggleSprint(false);
    }
  }, [sprintToggle, hud.isHiding, hud.isCrouching, hud.isGhost, hud.phase, onToggleSprint]);

  const stickTouchId = useRef<number | null>(null);
  const stickOrigin = useRef({ x: 0, y: 0 });

  const lookTouchId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });

  const handleStickStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchId.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    stickTouchId.current = touch.identifier;
    stickOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateStick(touch.clientX, touch.clientY);
  };

  const handleStickMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchId.current) {
        updateStick(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleStickEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchId.current) {
        stickTouchId.current = null;
        setKnobOffset({ x: 0, y: 0 });
        onMoveChange(0, 0);
        break;
      }
    }
  };

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - stickOrigin.current.x;
    const dy = clientY - stickOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, STICK_RADIUS);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;

    setKnobOffset({ x: kx, y: ky });
    const normX = kx / STICK_RADIUS;
    const normY = -ky / STICK_RADIUS;
    onMoveChange(normX, normY);
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    lookTouchId.current = touch.identifier;
    lastLookPos.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lastLookPos.current.x;
        const dy = t.clientY - lastLookPos.current.y;
        lastLookPos.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx, dy);
        break;
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
        break;
      }
    }
  };

  const handleSprintPress = () => {
    const next = !sprintToggle;
    setSprintToggle(next);
    onToggleSprint(next);
  };

  if (hud.activeNote) return null;

  const hasActionTarget = Boolean(hud.interactTarget) || hud.isHiding;
  const isLockedTarget = Boolean(hud.interactTarget?.locked);
  const contextMeta = getContextInteractMeta(hud.isHiding, hud.interactTarget);
  const showStick = hud.isGhost ? hud.ghostSpectateMode === 'freecam' : !hud.isHiding;
  const batteryLow = hud.battery <= 18;

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none touch-none"
      data-testid="mobile-controls"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Right-half touch drag surface for first-person camera look (full width while hiding) */}
      <div
        className={`fixed top-14 right-0 bottom-0 pointer-events-auto touch-none ${
          hud.isHiding ? 'left-0' : 'left-[42%]'
        }`}
        aria-label="Camera look area"
        data-testid="mobile-look-area"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Bottom-Left Virtual Movement Joystick */}
      {showStick && (
        <div
          className="fixed bottom-4 left-5 safe-bottom w-[112px] h-[112px] rounded-full bg-[#0c1210]/72 border border-[#3e4f45] flex items-center justify-center pointer-events-auto touch-none"
          aria-label="Movement joystick"
          data-testid="mobile-joystick"
          onTouchStart={handleStickStart}
          onTouchMove={handleStickMove}
          onTouchEnd={handleStickEnd}
          onTouchCancel={handleStickEnd}
        >
          <div className="w-14 h-14 rounded-full border border-[#2c3831]/80 pointer-events-none" />
          <div
            className="absolute w-11 h-11 rounded-full bg-[#35463c]/95 border border-[#728779] shadow-lg pointer-events-none"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      )}

      {/* Bottom-Right Icon-First Controls: Ghost Spectator vs Living Ergonomic Cluster */}
      {hud.isGhost ? (
        <div className="fixed bottom-4 right-5 safe-bottom z-30 flex flex-col items-end gap-2 pointer-events-auto">
          {hud.ghostSpectateMode === 'freecam' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Ascend free camera"
                title="Ascend"
                onTouchStart={() => onGhostAltitudeChange?.(1)}
                onTouchEnd={() => onGhostAltitudeChange?.(0)}
                onTouchCancel={() => onGhostAltitudeChange?.(0)}
                onMouseDown={() => onGhostAltitudeChange?.(1)}
                onMouseUp={() => onGhostAltitudeChange?.(0)}
                onMouseLeave={() => onGhostAltitudeChange?.(0)}
                className="w-12 h-12 flex items-center justify-center bg-[#0f1c22]/92 border border-[#466370] text-[#cfe4ec] cursor-pointer touch-none"
              >
                <ArrowUp className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Descend free camera"
                title="Descend"
                onTouchStart={() => onGhostAltitudeChange?.(-1)}
                onTouchEnd={() => onGhostAltitudeChange?.(0)}
                onTouchCancel={() => onGhostAltitudeChange?.(0)}
                onMouseDown={() => onGhostAltitudeChange?.(-1)}
                onMouseUp={() => onGhostAltitudeChange?.(0)}
                onMouseLeave={() => onGhostAltitudeChange?.(0)}
                className="w-12 h-12 flex items-center justify-center bg-[#0f1c22]/92 border border-[#466370] text-[#cfe4ec] cursor-pointer touch-none"
              >
                <ArrowDown className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous surviving player"
              title="Previous survivor"
              onClick={onGhostPrevTarget}
              className="w-[50px] h-[50px] flex flex-col items-center justify-center gap-0.5 bg-[#122028]/92 border border-[#4a6572] text-[#d5e4ea] cursor-pointer touch-none"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
              <span className="font-mono-tech text-[9px] uppercase tracking-wider">Prev</span>
            </button>
            <button
              type="button"
              aria-label="Next surviving player"
              title="Next survivor"
              onClick={onGhostNextTarget}
              className="w-[50px] h-[50px] flex flex-col items-center justify-center gap-0.5 bg-[#122028]/92 border border-[#4a6572] text-[#d5e4ea] cursor-pointer touch-none"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
              <span className="font-mono-tech text-[9px] uppercase tracking-wider">Next</span>
            </button>
            <button
              type="button"
              aria-label={
                hud.ghostSpectateMode === 'follow' ? 'Switch to free camera' : 'Follow survivor'
              }
              title={hud.ghostSpectateMode === 'follow' ? 'Free cam' : 'Follow'}
              onClick={onGhostToggleCam}
              className="w-[54px] h-[50px] flex flex-col items-center justify-center gap-0.5 bg-[#152832]/94 border border-[#547b8c] text-[#d8ebf2] cursor-pointer touch-none"
            >
              {hud.ghostSpectateMode === 'follow' ? (
                <Camera className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="font-mono-tech text-[9px] uppercase tracking-wider">
                {hud.ghostSpectateMode === 'follow' ? 'Free' : 'Follow'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="fixed bottom-4 right-5 safe-bottom z-30 flex flex-col items-end gap-2.5 pointer-events-auto">
          {/* Primary Context-Sensitive Icon Interaction Button (60x60px) */}
          <button
            type="button"
            data-testid="mobile-interact-btn"
            aria-label={contextMeta.ariaLabel}
            title={contextMeta.ariaLabel}
            onClick={onInteract}
            className={`w-[62px] h-[62px] flex flex-col items-center justify-center gap-0.5 border transition-colors cursor-pointer touch-none ${
              isLockedTarget
                ? 'bg-[#2a1715]/94 border-[#a85b47] text-[#e6aa99]'
                : hasActionTarget
                  ? 'bg-[#3d5245]/95 border-[#c9bd80] text-[#f0ecdc]'
                  : 'bg-[#101614]/84 border-[#344139] text-[#8d968a]'
            }`}
          >
            {contextMeta.icon}
            {contextMeta.caption && (
              <span className="font-mono-tech text-[9px] uppercase tracking-wider leading-none">
                {contextMeta.caption}
              </span>
            )}
          </button>

          {/* Icon-Only Secondary Action Row (48x48px accessible hit areas) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="mobile-flashlight-btn"
              aria-label={hud.flashlightOn ? 'Turn flashlight off' : 'Turn flashlight on'}
              title={hud.flashlightOn ? 'Flashlight on' : 'Flashlight off'}
              onClick={onToggleFlashlight}
              disabled={hud.isHiding}
              className={`relative w-12 h-12 flex items-center justify-center border transition-colors cursor-pointer touch-none disabled:opacity-40 ${
                hud.flashlightOn
                  ? 'bg-[#36473d]/95 border-[#c9bd80] text-[#ede9d8]'
                  : 'bg-[#0f1513]/86 border-[#323e37] text-[#98a196]'
              }`}
            >
              {batteryLow && !hud.isHiding ? (
                <BatteryWarning className="w-5 h-5 text-[#d97762]" aria-hidden="true" />
              ) : hud.flashlightOn ? (
                <Flashlight className="w-5 h-5" aria-hidden="true" />
              ) : (
                <FlashlightOff className="w-5 h-5" aria-hidden="true" />
              )}
              {hud.flashlightOn && (
                <span className="absolute bottom-1 w-3 h-0.5 bg-[#d9cb8c]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-testid="mobile-crouch-btn"
              aria-label={hud.isCrouching ? 'Stand up' : 'Crouch'}
              title={hud.isCrouching ? 'Standing' : 'Crouch'}
              onClick={onToggleCrouch}
              disabled={hud.isHiding}
              className={`relative w-12 h-12 flex items-center justify-center border transition-colors cursor-pointer touch-none disabled:opacity-40 ${
                hud.isCrouching
                  ? 'bg-[#36473d]/95 border-[#8aa393] text-[#ede9d8]'
                  : 'bg-[#0f1513]/86 border-[#323e37] text-[#98a196]'
              }`}
            >
              <ArrowDown className="w-5 h-5" aria-hidden="true" />
              {hud.isCrouching && (
                <span className="absolute bottom-1 w-3 h-0.5 bg-[#9ac4a4]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-testid="mobile-sprint-btn"
              aria-label={sprintToggle ? 'Disable sprint' : 'Enable sprint'}
              title={sprintToggle ? 'Sprint active' : 'Sprint'}
              onClick={handleSprintPress}
              disabled={hud.isHiding}
              className={`relative w-12 h-12 flex items-center justify-center border transition-colors cursor-pointer touch-none disabled:opacity-40 ${
                sprintToggle
                  ? 'bg-[#425245]/95 border-[#c9bd80] text-[#ede9d8]'
                  : 'bg-[#0f1513]/86 border-[#323e37] text-[#98a196]'
              }`}
            >
              <ChevronsUp className="w-5 h-5" aria-hidden="true" />
              {sprintToggle && (
                <span className="absolute bottom-1 w-3 h-0.5 bg-[#d9cb8c]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
