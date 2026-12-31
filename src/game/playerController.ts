import { MovementInput } from './playerState';

export interface ControllerCallbacks {
  onInteract: () => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onStartFromTitle: () => void;
  onGhostPrevTarget?: () => void;
  onGhostNextTarget?: () => void;
  onGhostToggleCam?: () => void;
  onPointerLockChange: (locked: boolean) => void;
  onUserGesture: () => void;
}

const MAX_PITCH = (82 * Math.PI) / 180;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Unified desktop (WASD + Arrows + PointerLock + click-drag fallback) and
 * mobile/Android touch (virtual joystick + multi-touch look drag + buttons) input controller.
 */
export class PlayerController {
  private keysPressed = new Set<string>();
  private callbacks: ControllerCallbacks;
  private canvas: HTMLCanvasElement;
  private isPlayingGetter: () => boolean;
  private isTitleGetter: () => boolean;

  private pointerLocked = false;
  private dragLooking = false;
  private lastDragX = 0;
  private lastDragY = 0;

  private pendingYawDelta = 0;
  private pendingPitchDelta = 0;
  private mouseSensitivity = 0.0022;

  // Mobile / Touch state
  private mobileMoveX = 0; // -1..1 right
  private mobileMoveY = 0; // -1..1 forward
  private mobileSprint = false;
  private mobileAltitude = 0; // -1..1 for Ghost freecam ascend/descend

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: ControllerCallbacks,
    isPlayingGetter: () => boolean,
    isTitleGetter: () => boolean,
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.isPlayingGetter = isPlayingGetter;
    this.isTitleGetter = isTitleGetter;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);

    this.canvas.addEventListener('mousedown', this.handleCanvasMouseDown);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('mouseup', this.handleWindowMouseUp);
  }

  private handleContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  public setSensitivity(value: number): void {
    this.mouseSensitivity = Math.max(0.0008, Math.min(0.006, value));
  }

  public getSensitivity(): number {
    return this.mouseSensitivity;
  }

  public requestPointerLock(): void {
    try {
      if (this.canvas.requestPointerLock) {
        const maybePromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {});
        }
      }
    } catch {
      // Fallback drag look remains active automatically if PointerLock is blocked
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }

  public clearInputs(): void {
    this.keysPressed.clear();
    this.dragLooking = false;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileSprint = false;
    this.mobileAltitude = 0;
    this.pendingYawDelta = 0;
    this.pendingPitchDelta = 0;
  }

  // === MOBILE TOUCH HOOKS ===
  public setMobileMove(x: number, y: number): void {
    this.mobileMoveX = x;
    this.mobileMoveY = y;
  }

  public setMobileSprint(active: boolean): void {
    this.mobileSprint = active;
  }

  public setMobileAltitude(val: number): void {
    this.mobileAltitude = Math.max(-1, Math.min(1, val));
  }

  public getGhostVerticalInput(): number {
    let vert = this.mobileAltitude;
    if (this.keysPressed.has('Space') || this.keysPressed.has('KeyR') || this.keysPressed.has('PageUp')) {
      vert += 1;
    }
    if (
      this.keysPressed.has('KeyC') ||
      this.keysPressed.has('ControlLeft') ||
      this.keysPressed.has('ControlRight') ||
      this.keysPressed.has('PageDown')
    ) {
      vert -= 1;
    }
    return Math.max(-1, Math.min(1, vert));
  }

  public applyTouchLookDelta(dx: number, dy: number): void {
    const touchScale = this.mouseSensitivity * 2.35;
    this.pendingYawDelta -= dx * touchScale;
    this.pendingPitchDelta -= dy * touchScale;
  }

  public getMovementInput(): MovementInput {
    let forward = this.mobileMoveY;
    let right = this.mobileMoveX;

    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) forward += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) forward -= 1;
    if (this.keysPressed.has('KeyD')) right += 1;
    if (this.keysPressed.has('KeyA')) right -= 1;

    // ArrowLeft / ArrowRight also gently steer or strafe (if Shift not held, turn yaw in consumeLookDeltas)
    const sprint =
      this.mobileSprint ||
      this.keysPressed.has('ShiftLeft') ||
      this.keysPressed.has('ShiftRight');

    return {
      forward: Math.max(-1, Math.min(1, forward)),
      right: Math.max(-1, Math.min(1, right)),
      sprint,
    };
  }

  public consumeLookDeltas(dt: number, currentYaw: number, currentPitch: number): { yaw: number; pitch: number } {
    let dyaw = this.pendingYawDelta;
    const dpitch = this.pendingPitchDelta;
    this.pendingYawDelta = 0;
    this.pendingPitchDelta = 0;

    const keyTurnSpeed = 2.05;
    if (this.keysPressed.has('ArrowLeft')) dyaw += keyTurnSpeed * dt;
    if (this.keysPressed.has('ArrowRight')) dyaw -= keyTurnSpeed * dt;

    const nextYaw = currentYaw + dyaw;
    const nextPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, currentPitch + dpitch));
    return { yaw: nextYaw, pitch: nextPitch };
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (isEditableElement(e.target)) return;

    this.callbacks.onUserGesture();

    if (this.isTitleGetter()) {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onStartFromTitle();
      }
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (!e.repeat) {
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.callbacks.onToggleMute();
      return;
    }

    if (!this.isPlayingGetter()) return;

    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'Tab',
        'ControlLeft',
        'ControlRight',
      ].includes(e.code)
    ) {
      e.preventDefault();
    }

    this.keysPressed.add(e.code);

    if (!e.repeat) {
      if (e.code === 'KeyE') {
        this.callbacks.onInteract();
      } else if (e.code === 'KeyQ') {
        this.callbacks.onGhostPrevTarget?.();
      } else if (e.code === 'KeyF') {
        this.callbacks.onToggleFlashlight();
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
        this.callbacks.onToggleCrouch();
      } else if (e.code === 'Space') {
        this.callbacks.onGhostNextTarget?.();
      } else if (e.code === 'KeyV' || e.code === 'Tab') {
        this.callbacks.onGhostToggleCam?.();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysPressed.clear();
    this.dragLooking = false;
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.keysPressed.clear();
      this.dragLooking = false;
    }
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.callbacks.onPointerLockChange(this.pointerLocked);
  };

  private handleCanvasMouseDown = (e: MouseEvent): void => {
    this.callbacks.onUserGesture();
    if (!this.isPlayingGetter()) return;

    if (!this.pointerLocked) {
      this.requestPointerLock();
      this.dragLooking = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    } else if (e.button === 0) {
      // Left-click while pointer-locked also interacts if looking at something
      this.callbacks.onInteract();
    }
  };

  private handleWindowMouseUp = (): void => {
    this.dragLooking = false;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.isPlayingGetter()) return;
    if (this.pointerLocked) {
      // Guard against browser first-frame PointerLock delta spikes
      if (Math.abs(e.movementX) > 280 || Math.abs(e.movementY) > 280) return;
      const mx = Math.max(-120, Math.min(120, e.movementX));
      const my = Math.max(-120, Math.min(120, e.movementY));
      this.pendingYawDelta -= mx * this.mouseSensitivity;
      this.pendingPitchDelta -= my * this.mouseSensitivity;
    } else if (this.dragLooking) {
      const dx = Math.max(-120, Math.min(120, e.clientX - this.lastDragX));
      const dy = Math.max(-120, Math.min(120, e.clientY - this.lastDragY));
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.pendingYawDelta -= dx * this.mouseSensitivity * 1.4;
      this.pendingPitchDelta -= dy * this.mouseSensitivity * 1.4;
    }
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('mousedown', this.handleCanvasMouseDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('mouseup', this.handleWindowMouseUp);
    this.exitPointerLock();
  }
}
