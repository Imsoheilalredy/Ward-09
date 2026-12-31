import * as THREE from 'three';
import { NetworkPatientState, NetworkPlayerState } from '../shared/multiplayerTypes';

/**
 * Shared procedural textures & PBR materials for THE PATIENT.
 * Strictly ONE villain character design, texture set, geometry rig, and animation system
 * reused identically across ALL independent instances.
 */
export interface PatientSharedAssets {
  skinMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshStandardMaterial;
  gownMat: THREE.MeshStandardMaterial;
  darkHollowMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  headMats: THREE.MeshStandardMaterial[];
  geos: {
    shadow: THREE.CircleGeometry;
    thigh: THREE.BoxGeometry;
    shin: THREE.BoxGeometry;
    foot: THREE.BoxGeometry;
    torso: THREE.BoxGeometry;
    gownSkirt: THREE.CylinderGeometry;
    shoulders: THREE.BoxGeometry;
    neck: THREE.CylinderGeometry;
    head: THREE.BoxGeometry;
    hair: THREE.BoxGeometry;
    sleeve: THREE.BoxGeometry;
    upperArm: THREE.BoxGeometry;
    forearm: THREE.BoxGeometry;
    hand: THREE.BoxGeometry;
  };
  textures: THREE.Texture[];
  dispose: () => void;
}

export interface SurvivorSharedAssets {
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  flashMat: THREE.MeshStandardMaterial;
  geos: {
    leg: THREE.BoxGeometry;
    torso: THREE.BoxGeometry;
    collar: THREE.BoxGeometry;
    head: THREE.BoxGeometry;
    cap: THREE.BoxGeometry;
    arm: THREE.BoxGeometry;
    torch: THREE.CylinderGeometry;
    flashGlow: THREE.SphereGeometry;
  };
  dispose: () => void;
}

export interface PatientActor {
  id: string;
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  chaseBlend: number;
  appearScale: number;
  initialized: boolean;
}

export interface ApparitionActor {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  silhouetteMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface SurvivorActor {
  id: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  flashGlow: THREE.Mesh;
  nameSprite: THREE.Sprite;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  animTime: number;
  initialized: boolean;
  dispose: () => void;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.65)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createPatientFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Gaunt pale ash-gray skin
  ctx.fillStyle = '#8b8f84';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle grime & sunken pallor shading
  const browGrad = ctx.createLinearGradient(0, 40, 0, 140);
  browGrad.addColorStop(0, 'rgba(24, 28, 25, 0.45)');
  browGrad.addColorStop(1, 'rgba(24, 28, 25, 0)');
  ctx.fillStyle = browGrad;
  ctx.fillRect(0, 40, 256, 100);

  // Deep hollow eye sockets (disturbing, non-cartoonish)
  for (const ex of [82, 174]) {
    const g = ctx.createRadialGradient(ex, 114, 4, ex, 114, 28);
    g.addColorStop(0, '#0a0d0c');
    g.addColorStop(0.55, '#1b201e');
    g.addColorStop(1, 'rgba(139,143,132,0)');
    ctx.fillStyle = g;
    ctx.fillRect(ex - 30, 84, 60, 60);
  }

  // Hollow cheek contours & gaunt mouth shadow
  ctx.fillStyle = 'rgba(22, 24, 22, 0.52)';
  ctx.fillRect(92, 182, 72, 12);
  ctx.fillStyle = 'rgba(34, 38, 34, 0.32)';
  ctx.fillRect(46, 146, 24, 52);
  ctx.fillRect(186, 146, 24, 52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPatientGownTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Faded dirty institutional hospital gown
  ctx.fillStyle = '#737665';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric weave vertical lines
  ctx.fillStyle = 'rgba(28, 32, 28, 0.14)';
  for (let x = 0; x < 256; x += 6) {
    ctx.fillRect(x, 0, 2, 256);
  }

  // Dark weathered grime near bottom hem
  const hem = ctx.createLinearGradient(0, 150, 0, 256);
  hem.addColorStop(0, 'rgba(20, 22, 18, 0)');
  hem.addColorStop(1, 'rgba(18, 20, 16, 0.72)');
  ctx.fillStyle = hem;
  ctx.fillRect(0, 150, 256, 106);

  // Dried rust/seepage smudges
  const stains = [
    [76, 120, 34],
    [172, 175, 42],
    [130, 210, 48],
  ];
  for (const [sx, sy, sr] of stains) {
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, 'rgba(48, 30, 24, 0.44)');
    g.addColorStop(1, 'rgba(48, 30, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Faded institutional ward stamp "09"
  ctx.fillStyle = 'rgba(34, 42, 37, 0.55)';
  ctx.font = 'bold 42px "Special Elite", "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('09', 128, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPatientSharedAssets(): PatientSharedAssets {
  const faceTex = createPatientFaceTexture();
  const gownTex = createPatientGownTexture();
  const shadowTex = createContactShadowTexture();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x84897e,
    roughness: 0.86,
    metalness: 0.04,
  });

  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: faceTex,
    roughness: 0.84,
    metalness: 0.04,
  });

  const gownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: gownTex,
    roughness: 0.94,
    metalness: 0.02,
  });

  const darkHollowMat = new THREE.MeshStandardMaterial({
    color: 0x151918,
    roughness: 0.92,
    metalness: 0.05,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });

  const headMats = [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat];

  // Shared GPU geometries reused across ALL instances of THE PATIENT
  const geos = {
    shadow: new THREE.CircleGeometry(0.56, 14),
    thigh: new THREE.BoxGeometry(0.13, 0.48, 0.14),
    shin: new THREE.BoxGeometry(0.105, 0.46, 0.115),
    foot: new THREE.BoxGeometry(0.11, 0.07, 0.24),
    torso: new THREE.BoxGeometry(0.44, 0.66, 0.25),
    gownSkirt: new THREE.CylinderGeometry(0.22, 0.31, 0.56, 8),
    shoulders: new THREE.BoxGeometry(0.54, 0.14, 0.24),
    neck: new THREE.CylinderGeometry(0.065, 0.08, 0.15, 7),
    head: new THREE.BoxGeometry(0.23, 0.29, 0.24),
    hair: new THREE.BoxGeometry(0.24, 0.12, 0.22),
    sleeve: new THREE.BoxGeometry(0.13, 0.26, 0.13),
    upperArm: new THREE.BoxGeometry(0.095, 0.44, 0.095),
    forearm: new THREE.BoxGeometry(0.08, 0.46, 0.08),
    hand: new THREE.BoxGeometry(0.07, 0.18, 0.09),
  };

  return {
    skinMat,
    faceMat,
    gownMat,
    darkHollowMat,
    shadowMat,
    headMats,
    geos,
    textures: [faceTex, gownTex, shadowTex],
    dispose: () => {
      faceTex.dispose();
      gownTex.dispose();
      shadowTex.dispose();
      skinMat.dispose();
      faceMat.dispose();
      gownMat.dispose();
      darkHollowMat.dispose();
      shadowMat.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    },
  };
}

export function createSurvivorSharedAssets(): SurvivorSharedAssets {
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x353c38,
    roughness: 0.84,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x222625,
    roughness: 0.88,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xb29a86,
    roughness: 0.78,
    metalness: 0.02,
  });
  const flashMat = new THREE.MeshStandardMaterial({
    color: 0xefe7c4,
    emissive: 0xdccfa0,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const geos = {
    leg: new THREE.BoxGeometry(0.16, 0.82, 0.18),
    torso: new THREE.BoxGeometry(0.46, 0.62, 0.26),
    collar: new THREE.BoxGeometry(0.48, 0.1, 0.28),
    head: new THREE.BoxGeometry(0.24, 0.26, 0.24),
    cap: new THREE.BoxGeometry(0.26, 0.09, 0.26),
    arm: new THREE.BoxGeometry(0.13, 0.56, 0.14),
    torch: new THREE.CylinderGeometry(0.03, 0.025, 0.2, 7),
    flashGlow: new THREE.SphereGeometry(0.045, 7, 7),
  };

  return {
    jacketMat,
    pantsMat,
    skinMat,
    flashMat,
    geos,
    dispose: () => {
      jacketMat.dispose();
      pantsMat.dispose();
      skinMat.dispose();
      flashMat.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    },
  };
}

/**
 * Instantiates THE PATIENT — the single villain character model in WARD 09.
 * Every instance shares the exact same composite 3D geometry buffers, textures, and animation rig.
 */
export function createPatientActor(id: string, assets: PatientSharedAssets): PatientActor {
  const root = new THREE.Group();
  const g = assets.geos;

  // Grounded contact shadow disc
  const shadow = new THREE.Mesh(g.shadow, assets.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  // Articulated Legs (gaunt bare limbs emerging beneath tattered gown)
  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.96, 0);
    const thigh = new THREE.Mesh(g.thigh, assets.skinMat);
    thigh.position.y = -0.24;
    pivot.add(thigh);
    const shin = new THREE.Mesh(g.shin, assets.skinMat);
    shin.position.set(0, -0.68, -0.02);
    pivot.add(shin);
    const foot = new THREE.Mesh(g.foot, assets.skinMat);
    foot.position.set(0, -0.92, 0.05);
    pivot.add(foot);
    root.add(pivot);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.15);
  const rightLegPivot = makeLeg(0.15);

  // Hunched gaunt torso & stained hospital gown
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.96, 0);
  root.add(torsoPivot);

  const torso = new THREE.Mesh(g.torso, assets.gownMat);
  torso.position.set(0, 0.34, 0);
  torso.castShadow = true;
  torsoPivot.add(torso);

  const gownSkirt = new THREE.Mesh(g.gownSkirt, assets.gownMat);
  gownSkirt.position.set(0, -0.14, 0);
  torsoPivot.add(gownSkirt);

  const shoulders = new THREE.Mesh(g.shoulders, assets.gownMat);
  shoulders.position.set(0, 0.65, 0.03);
  torsoPivot.add(shoulders);

  // Elongated gaunt neck & head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, 0.06);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(g.neck, assets.skinMat);
  neck.position.set(0, 0.07, 0.02);
  neck.rotation.x = 0.22;
  headPivot.add(neck);

  const head = new THREE.Mesh(g.head, assets.headMats);
  head.position.set(0, 0.26, 0.05);
  head.castShadow = true;
  headPivot.add(head);

  const hair = new THREE.Mesh(g.hair, assets.darkHollowMat);
  hair.position.set(0, 0.37, 0.01);
  headPivot.add(hair);

  // Unnaturally long hanging arms with bony hands
  const makeArm = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.63, 0.03);
    const sleeve = new THREE.Mesh(g.sleeve, assets.gownMat);
    sleeve.position.y = -0.12;
    pivot.add(sleeve);
    const upper = new THREE.Mesh(g.upperArm, assets.skinMat);
    upper.position.y = -0.34;
    pivot.add(upper);
    const forearm = new THREE.Mesh(g.forearm, assets.skinMat);
    forearm.position.set(0, -0.74, 0.06);
    forearm.rotation.x = -0.22;
    pivot.add(forearm);
    const hand = new THREE.Mesh(g.hand, assets.skinMat);
    hand.position.set(0, -1.0, 0.12);
    pivot.add(hand);
    torsoPivot.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.32);
  const rightArmPivot = makeArm(0.32);

  return {
    id,
    root,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    currentX: 0,
    currentY: 0,
    currentZ: 0,
    currentYaw: 0,
    chaseBlend: 0,
    appearScale: 0.92,
    initialized: false,
  };
}

/**
 * Lightweight dark silhouette apparition strictly sharing THE PATIENT's exact geometry
 * for distant moving silhouettes, glass-window shadows, and corridor horror events.
 */
export function createApparitionActor(assets: PatientSharedAssets): ApparitionActor {
  const root = new THREE.Group();
  root.visible = false;
  const g = assets.geos;

  const silhouetteMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f0e,
    roughness: 0.96,
    metalness: 0.02,
    transparent: true,
    opacity: 0.0,
    depthWrite: true,
  });

  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.96, 0);
    const thigh = new THREE.Mesh(g.thigh, silhouetteMat);
    thigh.position.y = -0.24;
    pivot.add(thigh);
    const shin = new THREE.Mesh(g.shin, silhouetteMat);
    shin.position.set(0, -0.68, -0.02);
    pivot.add(shin);
    root.add(pivot);
  };
  makeLeg(-0.15);
  makeLeg(0.15);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.96, 0);
  root.add(torsoPivot);

  const torso = new THREE.Mesh(g.torso, silhouetteMat);
  torso.position.set(0, 0.34, 0);
  torsoPivot.add(torso);

  const skirt = new THREE.Mesh(g.gownSkirt, silhouetteMat);
  skirt.position.set(0, -0.14, 0);
  torsoPivot.add(skirt);

  const shoulders = new THREE.Mesh(g.shoulders, silhouetteMat);
  shoulders.position.set(0, 0.65, 0.03);
  torsoPivot.add(shoulders);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, 0.06);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(g.head, silhouetteMat);
  head.position.set(0, 0.26, 0.05);
  headPivot.add(head);

  const makeArm = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.63, 0.03);
    const upper = new THREE.Mesh(g.upperArm, silhouetteMat);
    upper.position.y = -0.34;
    pivot.add(upper);
    const forearm = new THREE.Mesh(g.forearm, silhouetteMat);
    forearm.position.set(0, -0.74, 0.06);
    forearm.rotation.x = -0.18;
    pivot.add(forearm);
    torsoPivot.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.32);
  const rightArmPivot = makeArm(0.32);

  return {
    root,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    silhouetteMat,
    dispose: () => {
      silhouetteMat.dispose();
    },
  };
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

/**
 * Updates a single instance of THE PATIENT with smooth network interpolation,
 * appearance settle, and smooth chase-lunge transition animations.
 */
export function updatePatientActor(
  actor: PatientActor,
  net: NetworkPatientState,
  dt: number,
  elapsed: number,
): void {
  if (!actor.initialized) {
    actor.currentX = net.x;
    actor.currentY = net.y;
    actor.currentZ = net.z;
    actor.currentYaw = net.yaw;
    actor.chaseBlend = net.state === 'chase' ? 1 : 0;
    actor.appearScale = 0.88;
    actor.initialized = true;
  } else {
    const posDamp = 1 - Math.exp(-12 * dt);
    actor.currentX += (net.x - actor.currentX) * posDamp;
    actor.currentY += (net.y - actor.currentY) * posDamp;
    actor.currentZ += (net.z - actor.currentZ) * posDamp;
    actor.currentYaw = dampAngle(actor.currentYaw, net.yaw, 11, dt);
  }

  // Smooth enemy appearance scale settle
  if (actor.appearScale < 0.999) {
    actor.appearScale += (1 - actor.appearScale) * (1 - Math.exp(-6.5 * dt));
    actor.root.scale.setScalar(actor.appearScale);
  }

  actor.root.position.set(actor.currentX, actor.currentY, actor.currentZ);
  actor.root.rotation.y = actor.currentYaw;

  const p = net.animPhase;
  const moveAmp = Math.min(1, net.speed / 2.2);
  const isChasing = net.state === 'chase';
  const isSearching = net.state === 'search' || net.state === 'investigate';

  // Smooth chase transition blend (0 = patrol/search, 1 = full aggressive lunge)
  const chaseTarget = isChasing ? 1 : 0;
  actor.chaseBlend += (chaseTarget - actor.chaseBlend) * (1 - Math.exp(-8.5 * dt));
  const cb = actor.chaseBlend;

  // Asymmetrical unsettling gait smoothly scaling into chase sprint
  const strideAmp = 0.36 + cb * 0.34;
  actor.leftLegPivot.rotation.x = Math.sin(p) * strideAmp * moveAmp;
  actor.rightLegPivot.rotation.x = -Math.sin(p) * strideAmp * moveAmp;

  // Hunched torso lean + erratic body sway
  const baseLean = isSearching ? 0.22 : 0.14;
  const targetLean = baseLean + cb * (0.36 - baseLean);
  actor.torsoPivot.rotation.x = targetLean + Math.abs(Math.sin(p)) * (0.06 + cb * 0.03) * moveAmp;
  actor.torsoPivot.rotation.z = Math.sin(p * 0.5) * (0.065 + cb * 0.04) * moveAmp;

  // Arms smoothly transition from eerie dangling to violent forward reach during chase
  const patrolLeftArm = -Math.sin(p) * 0.26 * moveAmp - 0.12;
  const patrolRightArm = Math.sin(p) * 0.26 * moveAmp - 0.12;
  const chaseLeftArm = -1.2 + Math.sin(p * 1.45) * 0.28;
  const chaseRightArm = -1.14 - Math.sin(p * 1.45) * 0.28;

  actor.leftArmPivot.rotation.x = patrolLeftArm + (chaseLeftArm - patrolLeftArm) * cb;
  actor.rightArmPivot.rotation.x = patrolRightArm + (chaseRightArm - patrolRightArm) * cb;
  actor.leftArmPivot.rotation.z = -0.06 - cb * 0.1;
  actor.rightArmPivot.rotation.z = 0.06 + cb * 0.1;

  // Unsettling mechanical head twitch & corridor scanning
  const twitchPulse = Math.sin(elapsed * 19.7 + p * 0.3) > 0.92 ? 0.28 : 0;
  const baseTilt = 0.19 - cb * 0.42;
  actor.headPivot.rotation.z = baseTilt + twitchPulse;
  actor.headPivot.rotation.y = isSearching
    ? Math.sin(elapsed * 2.4) * 0.55
    : Math.sin(elapsed * 1.3) * 0.12 + cb * Math.sin(elapsed * 34) * 0.08;
}

function createNameplateSprite(name: string, accentHex: string): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = 'rgba(10, 14, 12, 0.78)';
  ctx.fillRect(18, 12, 220, 40);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 12, 220, 40);

  ctx.fillStyle = '#e2decb';
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 0.29, 1);
  sprite.position.set(0, 2.08, 0);
  return { sprite, tex };
}

/**
 * Instantiates a synchronized remote human survivor avatar with floating nameplate and flashlight prop.
 * Shares geometries and common PBR materials across all players for mid-range mobile performance.
 */
export function createSurvivorActor(
  net: NetworkPlayerState,
  assets: SurvivorSharedAssets,
): SurvivorActor {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const g = assets.geos;
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(net.accentHex),
    roughness: 0.72,
    metalness: 0.08,
  });

  // Legs
  const makeLeg = (xOff: number) => {
    const p = new THREE.Group();
    p.position.set(xOff, 0.86, 0);
    const leg = new THREE.Mesh(g.leg, assets.pantsMat);
    leg.position.y = -0.41;
    p.add(leg);
    bodyGroup.add(p);
    return p;
  };
  const leftLegPivot = makeLeg(-0.13);
  const rightLegPivot = makeLeg(0.13);

  // Jacket Torso + collar accent band
  const torso = new THREE.Mesh(g.torso, assets.jacketMat);
  torso.position.set(0, 1.18, 0);
  bodyGroup.add(torso);

  const collar = new THREE.Mesh(g.collar, accentMat);
  collar.position.set(0, 1.44, 0);
  bodyGroup.add(collar);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  const head = new THREE.Mesh(g.head, assets.skinMat);
  head.position.y = 0.14;
  headGroup.add(head);
  const cap = new THREE.Mesh(g.cap, accentMat);
  cap.position.y = 0.26;
  headGroup.add(cap);
  bodyGroup.add(headGroup);

  // Arms (right arm holds flashlight pointing forward along -Z)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.3, 1.44, 0);
  const lArm = new THREE.Mesh(g.arm, assets.jacketMat);
  lArm.position.y = -0.26;
  leftArmPivot.add(lArm);
  bodyGroup.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.3, 1.44, 0);
  const rArm = new THREE.Mesh(g.arm, assets.jacketMat);
  rArm.position.y = -0.26;
  rightArmPivot.add(rArm);
  const torch = new THREE.Mesh(g.torch, assets.pantsMat);
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0, -0.52, -0.1);
  rightArmPivot.add(torch);
  const flashGlow = new THREE.Mesh(g.flashGlow, assets.flashMat);
  flashGlow.position.set(0, -0.52, -0.22);
  rightArmPivot.add(flashGlow);
  bodyGroup.add(rightArmPivot);

  const { sprite: nameSprite, tex: nameTex } = createNameplateSprite(net.name, net.accentHex);
  root.add(nameSprite);

  return {
    id: net.id,
    root,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    flashGlow,
    nameSprite,
    currentX: net.x,
    currentY: net.y,
    currentZ: net.z,
    currentYaw: net.yaw,
    animTime: 0,
    initialized: false,
    dispose: () => {
      accentMat.dispose();
      nameTex.dispose();
      (nameSprite.material as THREE.SpriteMaterial).dispose();
    },
  };
}

export function updateSurvivorActor(
  actor: SurvivorActor,
  net: NetworkPlayerState,
  dt: number,
): void {
  // Hide avatar completely if in Ghost Mode or concealed inside a locker
  const shouldShow = net.alive && !net.isGhost && !net.isHiding;
  actor.root.visible = shouldShow;
  if (!shouldShow) return;

  if (!actor.initialized) {
    actor.currentX = net.x;
    actor.currentY = net.y;
    actor.currentZ = net.z;
    actor.currentYaw = net.yaw;
    actor.initialized = true;
  } else {
    const posDamp = 1 - Math.exp(-14 * dt);
    actor.currentX += (net.x - actor.currentX) * posDamp;
    actor.currentY += (net.y - actor.currentY) * posDamp;
    actor.currentZ += (net.z - actor.currentZ) * posDamp;
    actor.currentYaw = dampAngle(actor.currentYaw, net.yaw, 14, dt);
  }

  actor.root.position.set(actor.currentX, actor.currentY, actor.currentZ);
  actor.root.rotation.y = actor.currentYaw;

  // Crouch posture scale & nameplate height
  const targetScaleY = net.isCrouching ? 0.72 : 1.0;
  actor.bodyGroup.scale.y += (targetScaleY - actor.bodyGroup.scale.y) * (1 - Math.exp(-10 * dt));
  actor.nameSprite.position.y = net.isCrouching ? 1.62 : 2.08;

  // Synced walk / sprint / crouch / idle limb animation
  const rate = net.anim === 'sprint' ? 11.5 : net.anim === 'walk' ? 7.2 : net.anim === 'crouch' ? 4.8 : 0;
  const amp = net.anim === 'sprint' ? 0.65 : net.anim === 'walk' ? 0.4 : net.anim === 'crouch' ? 0.25 : 0;
  actor.animTime += dt * rate;

  actor.leftLegPivot.rotation.x = Math.sin(actor.animTime) * amp;
  actor.rightLegPivot.rotation.x = -Math.sin(actor.animTime) * amp;
  actor.leftArmPivot.rotation.x = -Math.sin(actor.animTime) * amp * 0.75;

  // Raise right arm forward when holding active flashlight
  actor.rightArmPivot.rotation.x = net.flashlightOn
    ? 1.12 + net.pitch * 0.55
    : Math.sin(actor.animTime) * amp * 0.75;
  actor.flashGlow.visible = net.flashlightOn;
}
