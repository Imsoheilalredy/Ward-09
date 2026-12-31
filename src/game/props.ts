import * as THREE from 'three';
import { DoorSpec, LockerSpec, NoteSpec, PickupSpec, PropPlacement } from './types';
import { createSignTexture, MaterialLibrary } from './textures';

/**
 * Helper to place a child mesh with bottom-center grounding convenience.
 */
function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a composite hinged hospital door with solid jamb frame, transom header,
 * door leaf, wire-glass vision panel, brushed lever handles, and lock badge.
 */
export function buildDoorAssembly(
  spec: DoorSpec,
  mats: MaterialLibrary,
): { group: THREE.Group; hingePivot: THREE.Group; interactMesh: THREE.Mesh; lockIndicator: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = spec.rotationY;

  const w = spec.width;
  const h = spec.height;

  // Frame jambs (left, right, top lintel)
  addBox(group, 0.1, h + 0.06, 0.28, -w / 2 - 0.04, h / 2, 0, mats.trimDark);
  addBox(group, 0.1, h + 0.06, 0.28, w / 2 + 0.04, h / 2, 0, mats.trimDark);
  addBox(group, w + 0.18, 0.12, 0.3, 0, h + 0.04, 0, mats.trimDark);

  // Hinge pivot anchored on the left jamb
  const hingePivot = new THREE.Group();
  hingePivot.position.set(-w / 2, 0, 0);
  group.add(hingePivot);

  const leafMat =
    spec.style === 'steel_heavy'
      ? mats.doorSteel
      : spec.style === 'storage_metal'
        ? mats.doorStorage
        : mats.doorWood;

  const leaf = addBox(hingePivot, w - 0.04, h - 0.04, 0.07, w / 2, h / 2, 0, leafMat, true);

  // Vision window cutout framing (hospital/wood doors)
  if (spec.style === 'wood_hospital') {
    addBox(hingePivot, 0.34, 0.56, 0.09, w * 0.55, h * 0.68, 0, mats.trimDark);
    addBox(hingePivot, 0.26, 0.48, 0.095, w * 0.55, h * 0.68, 0, mats.glassDirty);
  } else {
    // Steel reinforcement ribs
    addBox(hingePivot, w * 0.82, 0.06, 0.09, w / 2, h * 0.72, 0, mats.metalDark);
    addBox(hingePivot, w * 0.82, 0.06, 0.09, w / 2, h * 0.28, 0, mats.metalDark);
  }

  // Brushed chrome lever handles on both sides
  addBox(hingePivot, 0.16, 0.035, 0.18, w - 0.16, 1.02, 0, mats.metalChrome);
  addBox(hingePivot, 0.05, 0.14, 0.1, w - 0.11, 1.02, 0, mats.metalDark);

  // Small lock plate indicator (amber-rust when locked, hidden when unlocked)
  const lockIndicator = addBox(
    hingePivot,
    0.09,
    0.11,
    0.11,
    w - 0.11,
    0.88,
    0,
    spec.locked ? mats.brassKey : mats.metalDark,
  );
  lockIndicator.visible = spec.locked;

  leaf.userData = { interactableId: spec.id, interactableKind: 'door' };

  return { group, hingePivot, interactMesh: leaf, lockIndicator };
}

/**
 * Builds a composite low-poly steel hiding locker with an enclosed dark-steel hollow cavity
 * and a real 3D hinged door featuring THREE genuine physical horizontal viewing slits at eye height.
 * Players inside look directly through the actual geometric gaps into the live 3D hospital world
 * with authentic parallax and zero 2D screen overlays.
 */
export function buildLockerAssembly(
  spec: LockerSpec,
  mats: MaterialLibrary,
): { group: THREE.Group; doorPivot: THREE.Group; interactMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = spec.facingY;

  const w = 0.88;
  const h = 2.16;
  const d = 0.84;
  const t = 0.04;

  // Hollow shell: solid 3D back, left, right, top, bottom plinth (inward faces render cleanly from inside)
  addBox(group, w, h, t, 0, h / 2, -d / 2 + t / 2, mats.lockerBody);
  addBox(group, t, h, d, -w / 2 + t / 2, h / 2, 0, mats.lockerBody);
  addBox(group, t, h, d, w / 2 - t / 2, h / 2, 0, mats.lockerBody);
  addBox(group, w, t, d, 0, h - t / 2, 0, mats.lockerBody);
  addBox(group, w, 0.08, d, 0, 0.04, 0, mats.trimDark);

  // Subtle dark interior corner ribs & upper shelf (positioned high at 1.88m so head & slits stay unobstructed)
  addBox(group, w - 0.09, 0.03, d - 0.14, 0, 1.88, -0.02, mats.lockerInterior);
  addBox(group, 0.03, h - 0.12, 0.03, -w / 2 + t + 0.015, h / 2, -d / 2 + t + 0.015, mats.lockerInterior);
  addBox(group, 0.03, h - 0.12, 0.03, w / 2 - t - 0.015, h / 2, -d / 2 + t + 0.015, mats.lockerInterior);

  // Hinged 3D door anchored at front-left edge (+Z is outward facing)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-w / 2 + 0.03, 0, d / 2 - 0.02);
  group.add(doorPivot);

  const dw = w - 0.06; // 0.82m total door width
  const doorDepth = 0.034; // Authentic 3D thickness for slit parallax depth
  const stileW = 0.105; // Solid vertical side stiles flanking the 3 horizontal slits
  const slitWidth = dw - stileW * 2; // 0.61m wide open viewing slits
  const slitCenterX = dw / 2;

  // Vertical layout around eye height (1.55m):
  //   Bottom solid panel: 0.06 .. 1.405
  //   Slit 1 (open):      1.405 .. 1.475 (7.0cm open)
  //   Divider bar 1:      1.475 .. 1.515 (4.0cm solid steel)
  //   Slit 2 (open):      1.515 .. 1.585 (7.0cm open, dead-center at eye height 1.55m)
  //   Divider bar 2:      1.585 .. 1.625 (4.0cm solid steel)
  //   Slit 3 (open):      1.625 .. 1.695 (7.0cm open)
  //   Top solid panel:    1.695 .. 2.12

  // Solid bottom door panel
  const bottomH = 1.405 - 0.06;
  addBox(doorPivot, dw, bottomH, doorDepth, dw / 2, 0.06 + bottomH / 2, 0, mats.lockerDoor, true);

  // Solid top door panel
  const topH = 2.12 - 1.695;
  addBox(doorPivot, dw, topH, doorDepth, dw / 2, 1.695 + topH / 2, 0, mats.lockerDoor, true);

  // Left & right solid vertical door stiles framing the slit band (1.405 .. 1.695)
  const bandH = 1.695 - 1.405;
  const bandCy = 1.405 + bandH / 2;
  addBox(doorPivot, stileW, bandH, doorDepth, stileW / 2, bandCy, 0, mats.lockerDoor, true);
  addBox(doorPivot, stileW, bandH, doorDepth, dw - stileW / 2, bandCy, 0, mats.lockerDoor, true);

  // Two solid horizontal steel divider bars separating the THREE open horizontal slits
  addBox(doorPivot, slitWidth, 0.04, doorDepth + 0.004, slitCenterX, 1.495, 0, mats.lockerInterior, true);
  addBox(doorPivot, slitWidth, 0.04, doorDepth + 0.004, slitCenterX, 1.605, 0, mats.lockerInterior, true);

  // Crisp metallic inner rim strips along top & bottom edges of the slit cutout for unmistakable 3D silhouette
  addBox(doorPivot, slitWidth, 0.012, doorDepth + 0.008, slitCenterX, 1.405, 0, mats.metalDark);
  addBox(doorPivot, slitWidth, 0.012, doorDepth + 0.008, slitCenterX, 1.695, 0, mats.metalDark);

  // Recessed chrome pull handle (outside face only so interior stays clean)
  addBox(doorPivot, 0.045, 0.18, 0.045, dw - 0.09, 1.12, 0.032, mats.metalChrome);
  // Subtle rust scuff plate along bottom exterior
  addBox(doorPivot, dw - 0.12, 0.06, 0.014, dw / 2, 0.14, 0.02, mats.metalRust);

  // Invisible full-front raycast hitbox so targeting anywhere on the locker front/frame works smoothly without occluding slits
  const interactHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.06, h, 0.36),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  interactHitMesh.position.set(dw / 2, h / 2, -0.06);
  interactHitMesh.userData = { interactableId: spec.id, interactableKind: 'locker' };
  doorPivot.add(interactHitMesh);

  return { group, doorPivot, interactMesh: interactHitMesh };
}

/**
 * Builds composite 3D pickup meshes (battery pack, key, readable clinical note).
 */
export function buildPickupMesh(
  spec: PickupSpec,
  mats: MaterialLibrary,
): { group: THREE.Group; interactMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);

  if (spec.type === 'battery') {
    // 6-part industrial twin-cell flashlight battery pack
    const body = addBox(group, 0.16, 0.1, 0.09, 0, 0.05, 0, mats.batteryBody);
    addCyl(group, 0.036, 0.036, 0.11, 10, -0.04, 0.055, 0, mats.metalDark);
    addCyl(group, 0.036, 0.036, 0.11, 10, 0.04, 0.055, 0, mats.metalDark);
    addCyl(group, 0.016, 0.016, 0.025, 8, -0.04, 0.115, 0, mats.batteryCap);
    addCyl(group, 0.016, 0.016, 0.025, 8, 0.04, 0.115, 0, mats.batteryCap);
    addBox(group, 0.17, 0.025, 0.095, 0, 0.08, 0, mats.batteryCap);

    // Slightly enlarged invisible raycast hitbox so tapping/aiming on mobile is effortless
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.36, 0.42),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.y = 0.08;
    hitMesh.userData = { interactableId: spec.id, interactableKind: 'battery' };
    group.add(hitMesh);
    void body;
    return { group, interactMesh: hitMesh };
  }

  // Brass hospital key with keychain tag
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 14), mats.brassKey);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-0.08, 0.02, 0);
  group.add(ring);
  addBox(group, 0.16, 0.018, 0.024, 0.03, 0.02, 0, mats.brassKey);
  addBox(group, 0.02, 0.018, 0.045, 0.075, 0.02, 0.022, mats.brassKey);
  addBox(group, 0.02, 0.018, 0.038, 0.105, 0.02, 0.018, mats.brassKey);
  // Stamped institutional key tag
  addBox(group, 0.1, 0.014, 0.055, -0.15, 0.016, 0.03, mats.woodDesk);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.32, 0.45),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 0.08;
  hitMesh.userData = { interactableId: spec.id, interactableKind: 'key' };
  group.add(hitMesh);

  return { group, interactMesh: hitMesh };
}

export function buildNoteMesh(
  spec: NoteSpec,
  mats: MaterialLibrary,
): { group: THREE.Group; interactMesh: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = spec.rotationY;

  // Clipboard + aged clinical paper sheet + metal clip
  addBox(group, 0.28, 0.015, 0.36, 0, 0.008, 0, mats.woodDesk);
  addBox(group, 0.24, 0.018, 0.31, 0, 0.015, 0.01, mats.paperNote);
  addBox(group, 0.1, 0.025, 0.04, 0, 0.025, -0.15, mats.metalChrome);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.32, 0.5),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 0.08;
  hitMesh.userData = { interactableId: spec.id, interactableKind: 'note' };
  group.add(hitMesh);

  return { group, interactMesh: hitMesh };
}

/**
 * Builds composite 3-12 part grounded hospital furniture & atmospheric environmental props.
 */
export function buildPropMesh(
  spec: PropPlacement,
  mats: MaterialLibrary,
  maxAniso: number,
  extraTextures: THREE.Texture[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(spec.x, spec.y, spec.z);
  g.rotation.y = spec.rotationY;
  if (spec.scale) g.scale.setScalar(spec.scale);

  switch (spec.kind) {
    case 'reception_desk': {
      // Main wooden counter body + countertop overhang + raised glass partition + CRT monitor + desk lamp
      addBox(g, 3.8, 0.98, 1.05, 0, 0.49, 0, mats.woodDesk, true);
      addBox(g, 3.96, 0.08, 1.24, 0, 1.01, 0.04, mats.trimDark);
      // Lower kickplate
      addBox(g, 3.84, 0.14, 1.1, 0, 0.07, 0.02, mats.metalDark);
      // Protective glass divider frame posts
      addBox(g, 0.07, 1.1, 0.07, -1.8, 1.6, 0.52, mats.metalDark);
      addBox(g, 0.07, 1.1, 0.07, -0.5, 1.6, 0.52, mats.metalDark);
      addBox(g, 0.07, 1.1, 0.07, 0.5, 1.6, 0.52, mats.metalDark);
      addBox(g, 0.07, 1.1, 0.07, 1.8, 1.6, 0.52, mats.metalDark);
      addBox(g, 3.7, 0.06, 0.08, 0, 2.14, 0.52, mats.metalDark);
      // Dirty glass panes (leaving center intake window open at bottom)
      addBox(g, 1.24, 1.02, 0.03, -1.15, 1.58, 0.52, mats.glassDirty);
      addBox(g, 1.24, 1.02, 0.03, 1.15, 1.58, 0.52, mats.glassDirty);
      addBox(g, 0.94, 0.55, 0.03, 0, 1.82, 0.52, mats.glassDirty);
      // Old institutional CRT terminal on left end (with live screen surface for THE WATCHER Easter egg)
      addBox(g, 0.46, 0.4, 0.42, -1.25, 1.26, -0.05, mats.metalDark);
      addBox(g, 0.36, 0.28, 0.04, -1.25, 1.28, 0.16, mats.trimDark);
      const crtMat = new THREE.MeshBasicMaterial({ color: 0x0b100d });
      const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.24), crtMat);
      crtScreen.position.set(-1.25, 1.28, 0.184);
      g.add(crtScreen);
      g.userData.crtScreenMesh = crtScreen;
      // Stacked dusty patient folders
      addBox(g, 0.34, 0.12, 0.26, 1.25, 1.11, -0.1, mats.fabricMattress);
      break;
    }

    case 'hospital_bed': {
      // 4 tubular iron legs + casters
      const xs = [-0.46, 0.46];
      const zs = [-0.95, 0.95];
      for (const lx of xs) {
        for (const lz of zs) {
          addCyl(g, 0.025, 0.025, 0.52, 8, lx, 0.26, lz, mats.metalChrome);
          addCyl(g, 0.045, 0.045, 0.04, 8, lx, 0.045, lz, mats.trimDark);
        }
      }
      // Steel frame deck + stained mattress + pillow + folded blanket
      addBox(g, 1.02, 0.08, 2.02, 0, 0.52, 0, mats.metalDark, true);
      addBox(g, 0.94, 0.22, 1.92, 0, 0.67, 0, mats.fabricMattress, true);
      addBox(g, 0.62, 0.12, 0.36, 0.04, 0.82, -0.72, mats.fabricPillow);
      addBox(g, 0.96, 0.06, 0.72, 0, 0.8, 0.48, mats.wallHospital);
      // Headboard & footboard rails
      addBox(g, 1.02, 0.04, 0.04, 0, 1.18, -0.98, mats.metalChrome);
      addBox(g, 1.02, 0.04, 0.04, 0, 0.92, 0.98, mats.metalChrome);
      for (let i = -2; i <= 2; i++) {
        addCyl(g, 0.014, 0.014, 0.66, 6, i * 0.2, 0.85, -0.98, mats.metalChrome);
        addCyl(g, 0.014, 0.014, 0.42, 6, i * 0.2, 0.72, 0.98, mats.metalChrome);
      }
      break;
    }

    case 'exam_table': {
      // Heavy pedestal base + articulated frame + padded leatherette top + restraint straps + overhead lamp
      addBox(g, 0.76, 0.14, 1.15, 0, 0.07, 0, mats.metalDark);
      addCyl(g, 0.14, 0.18, 0.68, 10, 0, 0.46, 0, mats.metalChrome);
      addBox(g, 0.86, 0.1, 2.05, 0, 0.84, 0, mats.metalDark, true);
      addBox(g, 0.8, 0.12, 1.96, 0, 0.94, 0, mats.trimDark);
      // Restraint straps across chest & ankles
      addBox(g, 0.84, 0.04, 0.1, 0, 1.01, -0.35, mats.metalRust);
      addBox(g, 0.84, 0.04, 0.1, 0, 1.01, 0.58, mats.metalRust);
      // Overhead surgical lamp arm attached to side
      addCyl(g, 0.03, 0.03, 1.55, 8, -0.45, 1.55, -0.4, mats.metalChrome);
      addBox(g, 0.5, 0.04, 0.04, -0.2, 2.3, -0.4, mats.metalChrome);
      addCyl(g, 0.24, 0.34, 0.16, 12, 0.05, 2.2, -0.4, mats.metalDark);
      addCyl(g, 0.2, 0.2, 0.03, 12, 0.05, 2.11, -0.4, mats.fluorescentTube);
      break;
    }

    case 'gurney': {
      // Stretcher wheels, scissor legs, stainless rails, thin vinyl pad
      const xs = [-0.34, 0.34];
      const zs = [-0.82, 0.82];
      for (const lx of xs) {
        for (const lz of zs) {
          addCyl(g, 0.02, 0.02, 0.78, 6, lx, 0.42, lz, mats.metalChrome);
          addCyl(g, 0.06, 0.06, 0.04, 8, lx, 0.06, lz, mats.trimDark);
        }
      }
      addBox(g, 0.78, 0.07, 1.88, 0, 0.84, 0, mats.metalChrome, true);
      addBox(g, 0.7, 0.1, 1.78, 0, 0.92, 0, mats.fabricMattress);
      addBox(g, 0.72, 0.03, 1.4, 0, 0.34, 0, mats.metalDark);
      break;
    }

    case 'iv_stand': {
      addCyl(g, 0.02, 0.025, 1.85, 8, 0, 0.94, 0, mats.metalChrome);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const leg = addBox(g, 0.3, 0.03, 0.03, Math.cos(a) * 0.14, 0.05, Math.sin(a) * 0.14, mats.metalDark);
        leg.rotation.y = -a;
      }
      addBox(g, 0.32, 0.02, 0.02, 0, 1.85, 0, mats.metalChrome);
      // Hanging empty IV drip bag
      addBox(g, 0.1, 0.18, 0.04, 0.13, 1.7, 0, mats.glassDirty);
      break;
    }

    case 'wheelchair': {
      // Seat, backrest, push handles, two large side wheels, two front casters
      addBox(g, 0.5, 0.06, 0.48, 0, 0.5, 0, mats.trimDark, true);
      addBox(g, 0.5, 0.52, 0.06, 0, 0.76, -0.22, mats.trimDark, true);
      addBox(g, 0.04, 0.04, 0.52, -0.26, 0.68, 0, mats.metalChrome);
      addBox(g, 0.04, 0.04, 0.52, 0.26, 0.68, 0, mats.metalChrome);
      for (const sx of [-0.31, 0.31]) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 16), mats.metalDark);
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(sx, 0.33, -0.05);
        g.add(wheel);
        addCyl(g, 0.08, 0.08, 0.04, 8, sx * 0.85, 0.08, 0.28, mats.trimDark);
      }
      break;
    }

    case 'chair':
    case 'overturned_chair': {
      const chairRoot = new THREE.Group();
      addBox(chairRoot, 0.46, 0.05, 0.46, 0, 0.46, 0, mats.woodDesk, true);
      addBox(chairRoot, 0.46, 0.48, 0.05, 0, 0.72, -0.21, mats.woodDesk, true);
      for (const lx of [-0.19, 0.19]) {
        for (const lz of [-0.19, 0.19]) {
          addCyl(chairRoot, 0.02, 0.02, 0.46, 6, lx, 0.23, lz, mats.metalDark);
        }
      }
      if (spec.kind === 'overturned_chair') {
        chairRoot.rotation.z = Math.PI / 2 - 0.12;
        chairRoot.position.y = 0.24;
      }
      g.add(chairRoot);
      break;
    }

    case 'shelf_unit': {
      // Industrial steel shelving rack with 4 tiers + scattered supply boxes
      for (const lx of [-0.95, 0.95]) {
        for (const lz of [-0.32, 0.32]) {
          addBox(g, 0.05, 2.2, 0.05, lx, 1.1, lz, mats.metalDark);
        }
      }
      const heights = [0.16, 0.84, 1.5, 2.12];
      for (const hy of heights) {
        addBox(g, 1.94, 0.04, 0.68, 0, hy, 0, mats.metalRust, true);
      }
      // Storage boxes on shelves
      addBox(g, 0.46, 0.36, 0.44, -0.55, 0.36, 0, mats.woodDesk);
      addBox(g, 0.42, 0.32, 0.4, 0.45, 0.34, 0.04, mats.fabricMattress);
      addBox(g, 0.5, 0.34, 0.42, -0.35, 1.69, -0.02, mats.woodDesk);
      addBox(g, 0.36, 0.28, 0.36, 0.52, 1.66, 0.02, mats.metalDark);
      break;
    }

    case 'medicine_cabinet': {
      addBox(g, 1.35, 1.85, 0.52, 0, 0.925, 0, mats.lockerBody, true);
      addBox(g, 1.24, 0.85, 0.04, 0, 1.32, 0.26, mats.glassDirty);
      addBox(g, 1.24, 0.04, 0.44, 0, 1.28, 0, mats.metalChrome);
      addBox(g, 1.24, 0.04, 0.44, 0, 1.56, 0, mats.metalChrome);
      // Small medicine bottles inside
      addCyl(g, 0.04, 0.04, 0.14, 8, -0.36, 1.37, 0.05, mats.batteryCap);
      addCyl(g, 0.035, 0.035, 0.12, 8, -0.22, 1.36, 0.02, mats.paperNote);
      addCyl(g, 0.04, 0.04, 0.16, 8, 0.28, 1.38, 0.06, mats.metalRust);
      break;
    }

    case 'desk_small': {
      addBox(g, 1.24, 0.06, 0.72, 0, 0.76, 0, mats.woodDesk, true);
      addBox(g, 0.38, 0.72, 0.66, 0.4, 0.37, 0, mats.metalDark);
      addBox(g, 0.05, 0.74, 0.66, -0.56, 0.37, 0, mats.metalDark);
      // Drawer handles
      addBox(g, 0.12, 0.025, 0.04, 0.4, 0.56, 0.34, mats.metalChrome);
      addBox(g, 0.12, 0.025, 0.04, 0.4, 0.32, 0.34, mats.metalChrome);
      break;
    }

    case 'boiler_tank': {
      // Heavy riveted industrial basement boiler tank + exhaust stack + pressure gauge + pipe manifold
      addCyl(g, 0.78, 0.78, 2.2, 12, 0, 1.25, 0, mats.metalRust);
      addBox(g, 1.75, 0.18, 1.75, 0, 0.09, 0, mats.trimDark);
      addCyl(g, 0.82, 0.82, 0.08, 12, 0, 0.65, 0, mats.metalDark);
      addCyl(g, 0.82, 0.82, 0.08, 12, 0, 1.85, 0, mats.metalDark);
      addCyl(g, 0.22, 0.22, 0.75, 10, 0, 2.48, 0, mats.metalDark);
      // Pressure dial face
      addCyl(g, 0.14, 0.14, 0.08, 10, 0, 1.5, 0.8, mats.metalChrome);
      break;
    }

    case 'crate_stack': {
      addBox(g, 0.74, 0.64, 0.74, -0.18, 0.32, 0, mats.woodDesk, true);
      addBox(g, 0.58, 0.52, 0.58, 0.28, 0.26, 0.22, mats.metalRust, true);
      const topCrate = addBox(g, 0.52, 0.44, 0.52, -0.12, 0.86, 0.04, mats.woodDesk);
      topCrate.rotation.y = 0.28;
      break;
    }

    case 'fuse_box': {
      addBox(g, 0.54, 0.72, 0.18, 0, 0, 0, mats.metalDark);
      addBox(g, 0.46, 0.64, 0.04, 0, 0, 0.09, mats.lockerBody);
      addBox(g, 0.05, 0.22, 0.06, 0.29, 0.05, 0.02, mats.metalRust);
      addBox(g, 0.08, 0.08, 0.04, -0.14, 0.2, 0.11, mats.exitGlow);
      break;
    }

    case 'pipe_run': {
      // Twin rusted overhead steam conduits spanning the basement corridor
      const p1 = addCyl(g, 0.09, 0.09, 11.5, 8, 0, 0, 0, mats.metalRust);
      p1.rotation.z = Math.PI / 2;
      const p2 = addCyl(g, 0.06, 0.06, 11.5, 8, 0, -0.18, 0.12, mats.metalDark);
      p2.rotation.z = Math.PI / 2;
      for (let x = -4.5; x <= 4.5; x += 3) {
        addBox(g, 0.08, 0.36, 0.26, x, 0.04, 0.06, mats.trimDark);
      }
      break;
    }

    case 'exit_sign': {
      addBox(g, 0.68, 0.26, 0.12, 0, 0, 0, mats.trimDark);
      const signTex = createSignTexture('EXIT', '#152e20', '#70e096', maxAniso);
      extraTextures.push(signTex);
      const faceMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: 0x359c5b,
        emissiveMap: signTex,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      });
      addBox(g, 0.62, 0.2, 0.02, 0, 0, 0.065, faceMat);
      break;
    }

    case 'ward_sign': {
      addBox(g, 2.4, 0.44, 0.08, 0, 0, 0, mats.trimDark);
      const signTex = createSignTexture(spec.text ?? 'WARD 09', '#25312b', '#c9c4aa', maxAniso);
      extraTextures.push(signTex);
      const faceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: signTex,
        roughness: 0.65,
        metalness: 0.15,
      });
      addBox(g, 2.32, 0.36, 0.02, 0, 0, 0.045, faceMat);
      break;
    }

    case 'wall_clock': {
      const rim = addCyl(g, 0.25, 0.25, 0.07, 18, 0, 0, 0, mats.trimDark);
      rim.rotation.x = Math.PI / 2;

      // Crisp vintage dial texture with 12 hour markers
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#c8c2ab';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#232624';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(128, 128, 114, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const r1 = i % 3 === 0 ? 86 : 94;
        const r2 = 108;
        ctx.lineWidth = i % 3 === 0 ? 6 : 3;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
        ctx.lineTo(128 + Math.cos(a) * r2, 128 + Math.sin(a) * r2);
        ctx.stroke();
      }
      const dialTex = new THREE.CanvasTexture(c);
      dialTex.colorSpace = THREE.SRGBColorSpace;
      extraTextures.push(dialTex);
      const faceMat = new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.78,
        metalness: 0.05,
        emissive: 0x26241c,
        emissiveIntensity: 0.28,
      });
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.21, 20), faceMat);
      face.position.set(0, 0, 0.038);
      g.add(face);

      // Pivoted hour & minute hands so clocks can either tick naturally or freeze simultaneously at 03:17
      const hourPivot = new THREE.Group();
      hourPivot.position.set(0, 0, 0.046);
      addBox(hourPivot, 0.022, 0.115, 0.008, 0, 0.048, 0, mats.trimDark);
      g.add(hourPivot);

      const minutePivot = new THREE.Group();
      minutePivot.position.set(0, 0, 0.052);
      addBox(minutePivot, 0.014, 0.165, 0.008, 0, 0.072, 0, mats.trimDark);
      g.add(minutePivot);

      const pin = addCyl(g, 0.015, 0.015, 0.016, 8, 0, 0, 0.054, mats.metalChrome);
      pin.rotation.x = Math.PI / 2;

      g.userData.clockHands = { hourPivot, minutePivot };
      break;
    }
  }

  return g;
}
