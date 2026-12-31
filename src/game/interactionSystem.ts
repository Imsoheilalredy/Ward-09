import * as THREE from 'three';
import { AABB2D, ActiveNote, InteractableTarget, NoteSpec, PlayerSimulationState } from './types';
import { BuiltWorld } from './worldBuilder';
import { applyPickup, enterLocker, exitLocker, interactWithDoor } from './playerState';
import { AudioManager } from './audioManager';
import { ClientInteractPayload, ClientSoundPayload } from '../shared/multiplayerTypes';

const MAX_INTERACT_DISTANCE = 2.75;
const CENTER_NDC = new THREE.Vector2(0, 0);

function isVisibleInHierarchy(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export interface InteractionResult {
  toast?: string;
  openedNote?: ActiveNote;
  lockerTransition?: 'enter' | 'exit';
}

export interface MultiplayerInteractOptions {
  isGhost?: boolean;
  isMultiplayer?: boolean;
  colliders?: AABB2D[];
  temporarilyLockedDoors?: Set<string>;
  formatNote?: (spec: NoteSpec) => ActiveNote;
  onNetworkInteract?: (
    payload: ClientInteractPayload,
    meta?: { pickupKind?: 'battery' | 'key'; chargeAmount?: number },
  ) => void;
  onEmitSound?: (payload: ClientSoundPayload) => void;
  onSoloBreaker?: () => { activated: boolean; toast: string };
}

export class InteractionSystem {
  private raycaster = new THREE.Raycaster();
  private currentTarget: InteractableTarget | null = null;

  constructor() {
    this.raycaster.far = MAX_INTERACT_DISTANCE;
  }

  public getCurrentTarget(): InteractableTarget | null {
    return this.currentTarget;
  }

  /**
   * Raycasts strictly against the small interactableMeshes list from screen center.
   * Ghosts are strictly non-interactive and never receive interactable targets.
   */
  public updateTarget(
    camera: THREE.Camera,
    world: BuiltWorld,
    state: PlayerSimulationState,
    isGhost = false,
    isMultiplayer = false,
    temporarilyLockedDoors?: Set<string>,
  ): InteractableTarget | null {
    if (isGhost) {
      this.currentTarget = null;
      return null;
    }

    if (state.isHiding && state.hidingLockerId) {
      const locker = world.lockers.get(state.hidingLockerId);
      this.currentTarget = {
        id: state.hidingLockerId,
        kind: 'locker',
        label: locker?.spec.label ?? 'Locker',
        prompt: 'Exit Locker',
        distance: 0,
      };
      return this.currentTarget;
    }

    this.raycaster.setFromCamera(CENTER_NDC, camera);
    const hits = this.raycaster.intersectObjects(world.interactableMeshes, false);

    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      if (!isVisibleInHierarchy(hit.object)) continue;
      if (hit.distance > MAX_INTERACT_DISTANCE) break;

      const id = hit.object.userData.interactableId as string | undefined;
      const kind = hit.object.userData.interactableKind as
        | 'door'
        | 'locker'
        | 'battery'
        | 'key'
        | 'note'
        | 'breaker'
        | undefined;
      if (!id || !kind) continue;

      if (kind === 'door') {
        const doorRuntime = world.doors.get(id);
        if (!doorRuntime) continue;
        const spec = doorRuntime.spec;
        const isTempSealed = Boolean(temporarilyLockedDoors?.has(id));
        if (isTempSealed) {
          this.currentTarget = {
            id,
            kind: 'door',
            label: spec.label,
            locked: true,
            prompt: `${spec.label} — Containment Seal`,
            subPrompt: 'Temporarily sealed by ward relay',
            distance: hit.distance,
          };
          return this.currentTarget;
        }
        const isLocked = spec.locked && !state.unlockedDoors.has(id);
        const hasKey = Boolean(spec.requiredKeyId && state.inventoryKeys.has(spec.requiredKeyId));
        const isOpen = state.openDoors.has(id);

        this.currentTarget = {
          id,
          kind: 'door',
          label: spec.label,
          locked: isLocked && !hasKey,
          prompt: isLocked
            ? hasKey
              ? `Unlock ${spec.label}`
              : `${spec.label} — Locked`
            : isOpen
              ? `Close ${spec.label}`
              : `Open ${spec.label}`,
          subPrompt: isLocked
            ? hasKey
              ? `Uses ${spec.requiredKeyLabel ?? 'Key'}`
              : `Requires ${spec.requiredKeyLabel ?? 'Key'}`
            : undefined,
          distance: hit.distance,
        };
        return this.currentTarget;
      }

      if (kind === 'locker') {
        const lockerRuntime = world.lockers.get(id);
        if (!lockerRuntime) continue;
        this.currentTarget = {
          id,
          kind: 'locker',
          label: lockerRuntime.spec.label,
          prompt: `Hide in ${lockerRuntime.spec.label}`,
          subPrompt: 'Safe concealment',
          distance: hit.distance,
        };
        return this.currentTarget;
      }

      if (kind === 'battery' || kind === 'key') {
        const pickup = world.pickups.get(id);
        if (!pickup || state.collectedPickups.has(id)) continue;
        this.currentTarget = {
          id,
          kind,
          label: pickup.spec.label,
          prompt: `Take ${pickup.spec.label}`,
          subPrompt:
            kind === 'battery'
              ? `+${pickup.spec.chargeAmount ?? 45}% Flashlight Charge`
              : isMultiplayer
                ? 'Unlocks restricted door (Shared Team Key)'
                : 'Unlocks restricted door',
          distance: hit.distance,
        };
        return this.currentTarget;
      }

      if (kind === 'note') {
        const note = world.notes.get(id);
        if (!note) continue;
        this.currentTarget = {
          id,
          kind: 'note',
          label: note.spec.title,
          prompt: `Read "${note.spec.title}"`,
          subPrompt: note.spec.subtitle,
          distance: hit.distance,
        };
        return this.currentTarget;
      }

      if (kind === 'breaker') {
        this.currentTarget = {
          id,
          kind: 'breaker',
          label: 'B1 Emergency Breaker',
          prompt: 'Reset B1 Emergency Breaker',
          subPrompt: isMultiplayer
            ? 'Stabilizes Ward lighting (Loud relay noise)'
            : 'Restores power & unlocks Reception Exit (Loud relay noise)',
          distance: hit.distance,
        };
        return this.currentTarget;
      }
    }

    this.currentTarget = null;
    return null;
  }

  /**
   * Executes interaction on the currently targeted object (or exits locker if hiding).
   * In multiplayer, doors, pickups, and the B1 breaker are strictly server-authoritative.
   */
  public triggerInteract(
    world: BuiltWorld,
    state: PlayerSimulationState,
    audio: AudioManager,
    options: MultiplayerInteractOptions = {},
  ): InteractionResult {
    if (options.isGhost) return {};

    // Exit locker if currently hiding (strictly blocks external interactions while inside)
    if (state.isHiding && state.hidingLockerId) {
      const lockerRuntime = world.lockers.get(state.hidingLockerId);
      if (lockerRuntime) {
        exitLocker(state, lockerRuntime.spec, options.colliders);
        lockerRuntime.targetAngle = -Math.PI * 0.45;
        window.setTimeout(() => {
          lockerRuntime.targetAngle = 0;
        }, 700);
        audio.playLockerSound(false);
        if (options.onEmitSound) {
          options.onEmitSound({
            x: lockerRuntime.spec.x,
            y: lockerRuntime.spec.y,
            z: lockerRuntime.spec.z,
            kind: 'locker',
          });
        }
        return { toast: `Exited ${lockerRuntime.spec.label}`, lockerTransition: 'exit' };
      }
      return {};
    }

    const target = this.currentTarget;
    if (!target) return {};

    if (target.kind === 'door') {
      const doorRuntime = world.doors.get(target.id);
      if (!doorRuntime) return {};
      const spec = doorRuntime.spec;
      const doorPos = { x: spec.x, y: spec.y, z: spec.z };
      const isTempSealed = Boolean(options.temporarilyLockedDoors?.has(spec.id));

      if (isTempSealed) {
        world.rattleDoor(spec.id);
        audio.playDoorSound('locked', spec.style, doorPos);
        if (options.isMultiplayer && options.onNetworkInteract) {
          options.onNetworkInteract({ kind: 'door', targetId: target.id });
          return {};
        }
        return { toast: `${spec.label} is temporarily sealed by ward containment.` };
      }

      if (options.isMultiplayer && options.onNetworkInteract) {
        const isLocked = spec.locked && !state.unlockedDoors.has(spec.id);
        const hasKey = Boolean(spec.requiredKeyId && state.inventoryKeys.has(spec.requiredKeyId));
        const isOpen = state.openDoors.has(spec.id);
        if (isLocked && !hasKey) {
          world.rattleDoor(spec.id);
          audio.playDoorSound('locked', spec.style, doorPos);
        } else if (isLocked) {
          audio.playDoorSound('unlock', spec.style, doorPos);
        } else if (isOpen) {
          audio.playDoorSound('close', spec.style, doorPos);
        } else {
          audio.playDoorSound('open', spec.style, doorPos);
        }

        options.onNetworkInteract({ kind: 'door', targetId: target.id });
        return {};
      }

      const res = interactWithDoor(state, spec);
      if (res.outcome === 'locked') {
        world.rattleDoor(spec.id);
        audio.playDoorSound('locked', spec.style, doorPos);
      } else if (res.outcome === 'unlocked') {
        audio.playDoorSound('unlock', spec.style, doorPos);
        options.onEmitSound?.({ x: spec.x, y: spec.y, z: spec.z, kind: 'door' });
      } else if (res.outcome === 'opened') {
        audio.playDoorSound('open', spec.style, doorPos);
        options.onEmitSound?.({ x: spec.x, y: spec.y, z: spec.z, kind: 'door' });
      } else {
        audio.playDoorSound('close', spec.style, doorPos);
        options.onEmitSound?.({ x: spec.x, y: spec.y, z: spec.z, kind: 'door' });
      }
      return { toast: res.message };
    }

    if (target.kind === 'locker') {
      const lockerRuntime = world.lockers.get(target.id);
      if (!lockerRuntime) return {};
      enterLocker(state, lockerRuntime.spec);
      lockerRuntime.targetAngle = -Math.PI * 0.42;
      window.setTimeout(() => {
        lockerRuntime.targetAngle = 0;
      }, 280);
      audio.playLockerSound(true);
      if (options.onEmitSound) {
        options.onEmitSound({
          x: lockerRuntime.spec.x,
          y: lockerRuntime.spec.y,
          z: lockerRuntime.spec.z,
          kind: 'locker',
        });
      }
      return { toast: `Concealed in ${lockerRuntime.spec.label}`, lockerTransition: 'enter' };
    }

    if (target.kind === 'battery' || target.kind === 'key') {
      const pickupRuntime = world.pickups.get(target.id);
      if (!pickupRuntime) return {};

      if (options.isMultiplayer && options.onNetworkInteract) {
        options.onNetworkInteract(
          { kind: 'pickup', targetId: target.id },
          { pickupKind: target.kind, chargeAmount: pickupRuntime.spec.chargeAmount ?? 45 },
        );
        return {};
      }

      const res = applyPickup(state, pickupRuntime.spec);
      if (res.collected) {
        pickupRuntime.group.visible = false;
        pickupRuntime.interactMesh.visible = false;
        audio.playPickupSound(target.kind);
      }
      return { toast: res.message };
    }

    if (target.kind === 'breaker') {
      if (options.isMultiplayer && options.onNetworkInteract) {
        audio.playDoorSound('unlock');
        options.onNetworkInteract({ kind: 'breaker', targetId: target.id });
        return {};
      }
      if (options.onSoloBreaker) {
        const res = options.onSoloBreaker();
        if (res.activated) {
          audio.playDoorSound('unlock');
        }
        return { toast: res.toast };
      }
      return { toast: 'Sub-Level B1 Emergency Breaker.' };
    }

    if (target.kind === 'note') {
      const noteRuntime = world.notes.get(target.id);
      if (!noteRuntime) return {};
      state.readNotes.add(noteRuntime.spec.id);
      audio.playPickupSound('note');
      const openedNote: ActiveNote = options.formatNote
        ? options.formatNote(noteRuntime.spec)
        : {
            id: noteRuntime.spec.id,
            title: noteRuntime.spec.title,
            subtitle: noteRuntime.spec.subtitle,
            date: noteRuntime.spec.date,
            body: noteRuntime.spec.body,
          };
      return { openedNote };
    }

    return {};
  }
}
