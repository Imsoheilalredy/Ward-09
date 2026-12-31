import * as THREE from 'three';
import {
  BASEMENT_CEILING,
  BASEMENT_Y,
  CEILING_LIGHTS,
  DOORS,
  GROUND_CEILING,
  GROUND_Y,
  LOCKERS,
  NOTES,
  PICKUPS,
  PROPS,
  ROOM_000_CHAIR,
  ROOM_000_DOOR,
  ROOM_000_WALLS,
  ROOM_000_ZONE,
  ROOM_ZONES,
  STAIRWAY,
  WALL_SEGMENTS,
} from './worldLayout';
import { CeilingLightSpec, DoorSpec, LockerSpec, NoteSpec, PickupSpec } from './types';
import { GeneratedHospitalLayout } from '../shared/hospitalGenerator';
import { PowerEventState } from '../shared/multiplayerTypes';
import { createSignTexture, MaterialLibrary } from './textures';
import {
  buildDoorAssembly,
  buildLockerAssembly,
  buildNoteMesh,
  buildPickupMesh,
  buildPropMesh,
} from './props';

export interface DoorRuntime {
  spec: DoorSpec;
  hingePivot: THREE.Group;
  interactMesh: THREE.Mesh;
  lockIndicator: THREE.Mesh;
  currentAngle: number;
  targetAngle: number;
}

export interface LockerRuntime {
  spec: LockerSpec;
  doorPivot: THREE.Group;
  interactMesh: THREE.Mesh;
  currentAngle: number;
  targetAngle: number;
}

export interface PickupRuntime {
  spec: PickupSpec;
  group: THREE.Group;
  interactMesh: THREE.Mesh;
  baseY: number;
}

export interface NoteRuntime {
  spec: NoteSpec;
  group: THREE.Group;
  interactMesh: THREE.Mesh;
}

export interface FixtureRuntime {
  spec: CeilingLightSpec;
  group: THREE.Group;
  tubeMat: THREE.MeshStandardMaterial;
  coneMat: THREE.MeshBasicMaterial;
  flickerValue: number;
  position: THREE.Vector3;
}

export interface WallClockRuntime {
  id: string;
  hourPivot: THREE.Group;
  minutePivot: THREE.Group;
  baseMinutes: number;
}

export interface BuiltWorld {
  root: THREE.Group;
  doors: Map<string, DoorRuntime>;
  lockers: Map<string, LockerRuntime>;
  pickups: Map<string, PickupRuntime>;
  notes: Map<string, NoteRuntime>;
  fixtures: FixtureRuntime[];
  pooledLights: THREE.PointLight[];
  interactableMeshes: THREE.Object3D[];
  dustPoints: THREE.Points;
  wallClocks: WallClockRuntime[];
  crtScreenMesh: THREE.Mesh | null;
  setRoom000Active: (active: boolean) => void;
  setFrozenClockTime: (time: '03:17' | null) => void;
  rattleDoor: (doorId: string) => void;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    openDoors: Set<string>,
    unlockedDoors: Set<string>,
    powerState?: PowerEventState,
    reducedFlashing?: boolean,
    localLightDip?: number,
    temporarilyLockedDoors?: Set<string>,
    emergencyLightsActive?: boolean,
    alarmActive?: boolean,
  ) => { nearestFlickerDrop: boolean; lightProximity: number };
  dispose: () => void;
}

/**
 * Scales UVs on a BoxGeometry so shared textures repeat proportionally across any wall length
 * without cloning materials per wall.
 */
function createWallBoxGeometry(
  len: number,
  height: number,
  thickness: number,
  tileWidth: number,
  stretchVertical: boolean,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(len, height, thickness);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;

  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);

    if (ny > 0.5) {
      uv.setXY(i, u * (len / tileWidth), v * (thickness / tileWidth));
    } else if (nx > 0.5) {
      uv.setXY(i, u * (thickness / tileWidth), stretchVertical ? v : v * (height / tileWidth));
    } else {
      const worldY = pos.getY(i) + height * 0.5;
      const vCoord = stretchVertical ? worldY / GROUND_CEILING : v * (height / tileWidth);
      uv.setXY(i, u * (len / tileWidth), vCoord);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createTiledPlaneGeometry(w: number, d: number, tileSize: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * (w / tileSize), uv.getY(i) * (d / tileSize));
  }
  uv.needsUpdate = true;
  return geo;
}

function computeFixtureFlicker(
  spec: CeilingLightSpec,
  t: number,
  powerState: PowerEventState,
  reducedFlashing: boolean,
): number {
  if (spec.flickerMode === 'dead') return 0;
  if (powerState === 'blackout') return 0;

  let base: number;
  if (spec.flickerMode === 'steady') {
    base = 0.96 + Math.sin(t * 2.4 + spec.flickerSeed) * 0.04;
  } else if (spec.flickerMode === 'subtle') {
    if (reducedFlashing) {
      base = 0.88 + Math.sin(t * 1.9 + spec.flickerSeed) * 0.1;
    } else {
      const s = Math.sin(t * 17.3 + spec.flickerSeed * 4.1) * Math.sin(t * 3.7 + spec.flickerSeed);
      base = s < -0.78 ? 0.55 : 0.94 + Math.sin(t * 5.2 + spec.flickerSeed) * 0.06;
    }
  } else {
    // 'broken': erratic fluorescent ballast bursts (smoothed gently if reducedFlashing is enabled)
    if (reducedFlashing) {
      base = 0.62 + Math.sin(t * 1.4 + spec.flickerSeed) * 0.28;
    } else {
      const cycle = (t * 0.85 + spec.flickerSeed) % 5.4;
      if (cycle > 4.2 && cycle < 4.95) {
        const buzz = Math.sin(t * 62 + spec.flickerSeed * 9);
        base = buzz > 0.25 ? 0.9 : 0.08;
      } else if (cycle > 1.7 && cycle < 2.05) {
        base = 0.14;
      } else {
        base = 0.88 + Math.sin(t * 11 + spec.flickerSeed) * 0.1;
      }
    }
  }

  if (powerState === 'surge') {
    if (reducedFlashing) {
      return Math.max(0.32, base * (0.68 + Math.sin(t * 3.2 + spec.flickerSeed) * 0.22));
    }
    const pulse = Math.sin(t * 43 + spec.flickerSeed * 11.7) * Math.cos(t * 19.3 + spec.flickerSeed);
    if (pulse < -0.35) return 0.08;
    if (pulse > 0.55) return Math.min(1.38, base * 1.32);
    return base * 0.62;
  }

  return base;
}

export function buildHospitalWorld(
  scene: THREE.Scene,
  mats: MaterialLibrary,
  maxAniso: number,
  layout?: GeneratedHospitalLayout,
): BuiltWorld {
  const activeZones = layout?.zones ?? ROOM_ZONES;
  const activeWalls = layout?.walls ?? WALL_SEGMENTS;
  const activeDoors = layout?.doors ?? DOORS;
  const activeLockers = layout?.lockers ?? LOCKERS;
  const activePickups = layout?.pickups ?? PICKUPS;
  const activeNotes = layout?.notes ?? NOTES;
  const activeProps = layout?.props ?? PROPS;
  const activeCeilingLights = layout?.ceilingLights ?? CEILING_LIGHTS;

  const root = new THREE.Group();
  scene.add(root);

  const extraTextures: THREE.Texture[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // === 1. FLOORS & CEILINGS PER ROOM ZONE ===
  for (const zone of activeZones) {
    if (zone.id === 'stairwell' || zone.id === 'room_000') continue; // Built separately with sloped ceiling/toggle group
    const w = zone.maxX - zone.minX;
    const d = zone.maxZ - zone.minZ;
    const cx = (zone.minX + zone.maxX) * 0.5;
    const cz = (zone.minZ + zone.maxZ) * 0.5;

    const floorGeo = trackGeo(createTiledPlaneGeometry(w, d, 2.2));
    const floorMat = zone.floorStyle === 'concrete' ? mats.floorConcrete : mats.floorLinoleum;
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, zone.baseY, cz);
    floor.receiveShadow = true;
    root.add(floor);

    const ceilGeo = trackGeo(createTiledPlaneGeometry(w, d, 2.4));
    const ceilMat = zone.floor === 'basement' ? mats.ceilingConcrete : mats.ceilingAcoustic;
    const ceil = new THREE.Mesh(ceilGeo, ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, zone.baseY + zone.ceilingHeight, cz);
    root.add(ceil);
  }

  // === 2. CONCRETE STAIRWELL (Steps, Landing, Sloped Ceiling, Steel Handrails) ===
  {
    const swW = STAIRWAY.maxX - STAIRWAY.minX;
    const swCx = (STAIRWAY.minX + STAIRWAY.maxX) * 0.5;
    const topLanding = new THREE.Mesh(
      trackGeo(createTiledPlaneGeometry(swW, 0.8, 2.0)),
      mats.floorConcrete,
    );
    topLanding.rotation.x = -Math.PI / 2;
    topLanding.position.set(swCx, GROUND_Y, -20.4);
    topLanding.receiveShadow = true;
    root.add(topLanding);

    const botLanding = new THREE.Mesh(
      trackGeo(createTiledPlaneGeometry(swW, 1.0, 2.0)),
      mats.floorConcrete,
    );
    botLanding.rotation.x = -Math.PI / 2;
    botLanding.position.set(swCx, BASEMENT_Y, -29.5);
    botLanding.receiveShadow = true;
    root.add(botLanding);

    const stepCount = 17;
    const totalRun = STAIRWAY.topZ - STAIRWAY.bottomZ; // 8.6m
    const totalDrop = STAIRWAY.topY - STAIRWAY.bottomY; // 3.4m
    const stepD = totalRun / stepCount;
    const stepH = totalDrop / stepCount;

    const stepGeo = trackGeo(new THREE.BoxGeometry(swW - 0.16, stepH + 0.14, stepD + 0.04));
    for (let i = 0; i < stepCount; i++) {
      const mesh = new THREE.Mesh(stepGeo, mats.floorConcrete);
      const sy = GROUND_Y - (i + 0.5) * stepH - 0.07;
      const sz = STAIRWAY.topZ - (i + 0.5) * stepD;
      mesh.position.set(swCx, sy, sz);
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    // Stairwell ceiling & north end bulkhead wall
    const stairCeil = new THREE.Mesh(
      trackGeo(createTiledPlaneGeometry(swW, 10.2, 2.4)),
      mats.ceilingConcrete,
    );
    stairCeil.rotation.x = Math.PI / 2;
    stairCeil.position.set(swCx, GROUND_Y + GROUND_CEILING, -25.0);
    root.add(stairCeil);

    // Header wall separating ground stairwell ceiling from basement corridor ceiling at z = -30
    const dropWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(swW, GROUND_CEILING + 0.8, 0.24)),
      mats.wallConcrete,
    );
    dropWall.position.set(swCx, BASEMENT_Y + BASEMENT_CEILING + (GROUND_CEILING + 0.8) * 0.5, -30.0);
    root.add(dropWall);

    // Steel handrails along both stairwell walls
    const railLen = Math.hypot(totalRun, totalDrop);
    const railAngle = Math.atan2(totalDrop, totalRun);
    const railGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, railLen, 8));
    for (const rx of [STAIRWAY.minX + 0.22, STAIRWAY.maxX - 0.22]) {
      const rail = new THREE.Mesh(railGeo, mats.metalRust);
      rail.position.set(rx, (GROUND_Y + BASEMENT_Y) * 0.5 + 0.92, (STAIRWAY.topZ + STAIRWAY.bottomZ) * 0.5);
      rail.rotation.x = Math.PI / 2 + railAngle;
      root.add(rail);
    }
  }

  // === 3. WALL SEGMENTS WITH FRAMED DOORWAY CUTOUTS ===
  const getWallMat = (style: string) => {
    if (style === 'tile') return mats.wallTile;
    if (style === 'storage') return mats.wallStorage;
    if (style === 'concrete') return mats.wallConcrete;
    return mats.wallHospital;
  };

  let mcNorthSealedMesh: THREE.Mesh | null = null;
  for (const wall of activeWalls) {
    if (wall.id.startsWith('r000_')) continue;
    const dx = wall.x2 - wall.x1;
    const dz = wall.z2 - wall.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const angle = Math.atan2(-dz, dx);
    const ux = dx / len;
    const uz = dz / len;

    if (wall.style === 'glass_divider') {
      // Lower tiled half-wall + dirty observation glass upper panel + steel framing
      const lowerH = 1.1;
      const lowerGeo = trackGeo(createWallBoxGeometry(len, lowerH, wall.thickness, 2.2, false));
      const lower = new THREE.Mesh(lowerGeo, mats.wallTile);
      lower.position.set((wall.x1 + wall.x2) * 0.5, wall.baseY + lowerH * 0.5, (wall.z1 + wall.z2) * 0.5);
      lower.rotation.y = angle;
      root.add(lower);

      const glassH = 1.45;
      const glassGeo = trackGeo(new THREE.BoxGeometry(len - 0.1, glassH, 0.04));
      const glass = new THREE.Mesh(glassGeo, mats.glassDirty);
      glass.position.set((wall.x1 + wall.x2) * 0.5, wall.baseY + lowerH + glassH * 0.5, (wall.z1 + wall.z2) * 0.5);
      glass.rotation.y = angle;
      root.add(glass);

      const topH = wall.height - lowerH - glassH;
      const topGeo = trackGeo(new THREE.BoxGeometry(len, topH, wall.thickness));
      const topBar = new THREE.Mesh(topGeo, mats.trimDark);
      topBar.position.set((wall.x1 + wall.x2) * 0.5, wall.baseY + wall.height - topH * 0.5, (wall.z1 + wall.z2) * 0.5);
      topBar.rotation.y = angle;
      root.add(topBar);
      continue;
    }

    const mat = getWallMat(wall.style);
    const stretchV = wall.style === 'hospital';

    const addWallPiece = (startOffset: number, segLen: number, yBottom: number, segH: number): THREE.Mesh | null => {
      if (segLen < 0.05 || segH < 0.05) return null;
      const mid = startOffset + segLen * 0.5;
      const geo = trackGeo(createWallBoxGeometry(segLen, segH, wall.thickness, 3.0, stretchV));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wall.x1 + ux * mid, yBottom + segH * 0.5, wall.z1 + uz * mid);
      mesh.rotation.y = angle;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };

    if (!wall.doorway) {
      const builtMesh = addWallPiece(0, len, wall.baseY, wall.height);
      if (wall.id === 'mc_north') {
        mcNorthSealedMesh = builtMesh;
      }
    } else {
      const gapStart = Math.max(0, wall.doorway.offset - wall.doorway.width * 0.5);
      const gapEnd = Math.min(len, wall.doorway.offset + wall.doorway.width * 0.5);
      addWallPiece(0, gapStart, wall.baseY, wall.height);
      addWallPiece(gapEnd, len - gapEnd, wall.baseY, wall.height);
      // Transom lintel wall above doorway
      const transomH = wall.height - wall.doorway.height;
      if (transomH > 0.05) {
        addWallPiece(gapStart, gapEnd - gapStart, wall.baseY + wall.doorway.height, transomH);
      }
    }
  }

  // Decorative open archway pillars between Reception and Main Corridor
  for (const ax of [-1.92, 1.92]) {
    const pillar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, GROUND_CEILING, 0.36)),
      mats.trimDark,
    );
    pillar.position.set(ax, GROUND_CEILING * 0.5, 2.0);
    root.add(pillar);
  }
  const archHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.1, 0.58, 0.36)),
    mats.trimDark,
  );
  archHeader.position.set(0, GROUND_CEILING - 0.29, 2.0);
  root.add(archHeader);

  // === 4. INTERACTABLE DOORS, LOCKERS, PICKUPS, NOTES ===
  const interactableMeshes: THREE.Object3D[] = [];
  const doors = new Map<string, DoorRuntime>();
  for (const spec of activeDoors) {
    if (spec.id === ROOM_000_DOOR.id) continue;
    const built = buildDoorAssembly(spec, mats);
    root.add(built.group);
    interactableMeshes.push(built.interactMesh);
    doors.set(spec.id, {
      spec,
      hingePivot: built.hingePivot,
      interactMesh: built.interactMesh,
      lockIndicator: built.lockIndicator,
      currentAngle: 0,
      targetAngle: 0,
    });
  }

  const lockers = new Map<string, LockerRuntime>();
  for (const spec of activeLockers) {
    const built = buildLockerAssembly(spec, mats);
    root.add(built.group);
    interactableMeshes.push(built.interactMesh);
    lockers.set(spec.id, {
      spec,
      doorPivot: built.doorPivot,
      interactMesh: built.interactMesh,
      currentAngle: 0,
      targetAngle: 0,
    });
  }

  const pickups = new Map<string, PickupRuntime>();
  for (const spec of activePickups) {
    const built = buildPickupMesh(spec, mats);
    root.add(built.group);
    interactableMeshes.push(built.interactMesh);
    pickups.set(spec.id, {
      spec,
      group: built.group,
      interactMesh: built.interactMesh,
      baseY: spec.y,
    });
  }

  const notes = new Map<string, NoteRuntime>();
  for (const spec of activeNotes) {
    const built = buildNoteMesh(spec, mats);
    root.add(built.group);
    interactableMeshes.push(built.interactMesh);
    notes.set(spec.id, {
      spec,
      group: built.group,
      interactMesh: built.interactMesh,
    });
  }

  // === 5. COMPOSITE LOW-POLY HOSPITAL PROPS + SECRET EASTER EGG HOOKS ===
  const wallClocks: WallClockRuntime[] = [];
  let crtScreenMesh: THREE.Mesh | null = null;
  let mcExitSignGroup: THREE.Group | null = null;
  const clockBaseOffsets = [612, 854, 135]; // Varied institutional times when 03:17 anomaly is inactive

  for (const prop of activeProps) {
    if (prop.id === ROOM_000_CHAIR.id) continue;
    const meshGroup = buildPropMesh(prop, mats, maxAniso, extraTextures);
    root.add(meshGroup);
    if (prop.id === 'prop_mc_exit') {
      mcExitSignGroup = meshGroup;
    }
    if (prop.id === 'prop_rec_desk' && meshGroup.userData.crtScreenMesh) {
      crtScreenMesh = meshGroup.userData.crtScreenMesh as THREE.Mesh;
    }
    if (prop.kind === 'wall_clock' && meshGroup.userData.clockHands) {
      const hands = meshGroup.userData.clockHands as {
        hourPivot: THREE.Group;
        minutePivot: THREE.Group;
      };
      wallClocks.push({
        id: prop.id,
        hourPivot: hands.hourPivot,
        minutePivot: hands.minutePivot,
        baseMinutes: clockBaseOffsets[wallClocks.length % clockBaseOffsets.length],
      });
    }
    if (prop.id === 'prop_boiler_fuse') {
      const breakerHit = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.85, 1.0, 0.6)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      breakerHit.position.set(prop.x, prop.y, prop.z);
      breakerHit.userData = { interactableId: 'boiler_breaker', interactableKind: 'breaker' };
      root.add(breakerHit);
      interactableMeshes.push(breakerHit);
    }
  }

  // === 5b. RARE SECRET MAP VARIANT: ROOM 000 (Hidden by default; synchronized server-side) ===
  const room000Group = new THREE.Group();
  room000Group.visible = false;
  root.add(room000Group);

  {
    const rW = ROOM_000_ZONE.maxX - ROOM_000_ZONE.minX;
    const rD = ROOM_000_ZONE.maxZ - ROOM_000_ZONE.minZ;
    const rCx = (ROOM_000_ZONE.minX + ROOM_000_ZONE.maxX) * 0.5;
    const rCz = (ROOM_000_ZONE.minZ + ROOM_000_ZONE.maxZ) * 0.5;

    const rFloor = new THREE.Mesh(
      trackGeo(createTiledPlaneGeometry(rW, rD, 2.2)),
      mats.floorConcrete,
    );
    rFloor.rotation.x = -Math.PI / 2;
    rFloor.position.set(rCx, GROUND_Y, rCz);
    rFloor.receiveShadow = true;
    room000Group.add(rFloor);

    const rCeil = new THREE.Mesh(
      trackGeo(createTiledPlaneGeometry(rW, rD, 2.4)),
      mats.ceilingConcrete,
    );
    rCeil.rotation.x = Math.PI / 2;
    rCeil.position.set(rCx, GROUND_Y + GROUND_CEILING, rCz);
    room000Group.add(rCeil);

    // Doorway-framed replacement for mc_north (x: -2..2 at z = -22, leaving 1.3m gap at center)
    const sideLen = 1.35;
    const leftSeg = new THREE.Mesh(
      trackGeo(createWallBoxGeometry(sideLen, GROUND_CEILING, 0.24, 3.0, true)),
      mats.wallHospital,
    );
    leftSeg.position.set(-2 + sideLen / 2, GROUND_CEILING / 2, -22);
    room000Group.add(leftSeg);

    const rightSeg = new THREE.Mesh(
      trackGeo(createWallBoxGeometry(sideLen, GROUND_CEILING, 0.24, 3.0, true)),
      mats.wallHospital,
    );
    rightSeg.position.set(2 - sideLen / 2, GROUND_CEILING / 2, -22);
    room000Group.add(rightSeg);

    const transomH = GROUND_CEILING - 2.35;
    const transom = new THREE.Mesh(
      trackGeo(createWallBoxGeometry(1.3, transomH, 0.24, 3.0, true)),
      mats.wallHospital,
    );
    transom.position.set(0, 2.35 + transomH / 2, -22);
    room000Group.add(transom);

    // Stark "000" door plate above the Room 000 doorway
    const plaqueTex = createSignTexture('000', '#181c1a', '#cfcbb8', maxAniso);
    extraTextures.push(plaqueTex);
    const plaqueMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.72,
        metalness: 0.25,
      }),
    );
    const plaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.22, 0.04)), plaqueMat);
    plaque.position.set(0, 2.66, -21.86);
    room000Group.add(plaque);

    // Three stark concrete walls of Room 000
    for (const rw of ROOM_000_WALLS) {
      const dx = rw.x2 - rw.x1;
      const dz = rw.z2 - rw.z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(-dz, dx);
      const mesh = new THREE.Mesh(
        trackGeo(createWallBoxGeometry(len, rw.height, rw.thickness, 2.6, false)),
        mats.wallConcrete,
      );
      mesh.position.set((rw.x1 + rw.x2) * 0.5, rw.baseY + rw.height * 0.5, (rw.z1 + rw.z2) * 0.5);
      mesh.rotation.y = angle;
      mesh.receiveShadow = true;
      room000Group.add(mesh);
    }

    // Room 000 unlocked door assembly
    const builtR000Door = buildDoorAssembly(ROOM_000_DOOR, mats);
    room000Group.add(builtR000Door.group);
    interactableMeshes.push(builtR000Door.interactMesh);
    doors.set(ROOM_000_DOOR.id, {
      spec: ROOM_000_DOOR,
      hingePivot: builtR000Door.hingePivot,
      interactMesh: builtR000Door.interactMesh,
      lockIndicator: builtR000Door.lockIndicator,
      currentAngle: 0,
      targetAngle: 0,
    });

    // Solitary wooden chair centered inside the empty stark chamber
    const loneChair = buildPropMesh(ROOM_000_CHAIR, mats, maxAniso, extraTextures);
    room000Group.add(loneChair);

    // Dim solitary steady ceiling bulb directly over the lone chair
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe3e6d6,
        emissive: 0xc2ccb8,
        emissiveIntensity: 1.5,
        roughness: 0.3,
      }),
    );
    const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 6)), mats.trimDark);
    cord.position.set(0, GROUND_CEILING - 0.22, -25.2);
    room000Group.add(cord);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 8)), bulbMat);
    bulb.position.set(0, GROUND_CEILING - 0.46, -25.2);
    room000Group.add(bulb);
    const r000Light = new THREE.PointLight(0xc2ccb8, 2.2, 7.5, 1.8);
    r000Light.position.set(0, GROUND_CEILING - 0.65, -25.2);
    room000Group.add(r000Light);
  }

  // === 6. CEILING FLUORESCENT / SODIUM FIXTURES + SOFT GRADIENT VOLUMETRIC HAZE + 4 POOLED POINT LIGHTS ===
  const housingGeo = trackGeo(new THREE.BoxGeometry(1.36, 0.08, 0.28));
  const tubeGeo = trackGeo(new THREE.BoxGeometry(1.22, 0.045, 0.14));
  const cageGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.12, 8));
  const coneGeo = trackGeo(new THREE.CylinderGeometry(0.28, 1.55, 2.35, 16, 1, true));

  // Soft vertical-falloff alpha map so volumetric light shafts fade organically with zero hard edges
  const hazeCanvas = document.createElement('canvas');
  hazeCanvas.width = 64;
  hazeCanvas.height = 128;
  const hctx = hazeCanvas.getContext('2d')!;
  const hGrad = hctx.createLinearGradient(0, 0, 0, 128);
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.12, 'rgba(255,255,255,0.68)');
  hGrad.addColorStop(0.42, 'rgba(255,255,255,0.24)');
  hGrad.addColorStop(0.85, 'rgba(255,255,255,0.03)');
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  hctx.fillStyle = hGrad;
  hctx.fillRect(0, 0, 64, 128);
  const hazeAlphaTex = new THREE.CanvasTexture(hazeCanvas);
  extraTextures.push(hazeAlphaTex);

  const fixtures: FixtureRuntime[] = [];

  for (const lightSpec of activeCeilingLights) {
    const fGroup = new THREE.Group();
    fGroup.position.set(lightSpec.x, lightSpec.y, lightSpec.z);

    const tubeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: lightSpec.warmSodium ? 0xf2c885 : 0xdcece2,
        emissive: lightSpec.color,
        emissiveIntensity: 2.0,
        roughness: 0.25,
      }),
    );

    if (lightSpec.warmSodium) {
      const cage = new THREE.Mesh(cageGeo, mats.metalRust);
      fGroup.add(cage);
      const bulb = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.11, 8, 8)),
        tubeMat,
      );
      bulb.position.y = -0.06;
      fGroup.add(bulb);
    } else {
      const housing = new THREE.Mesh(housingGeo, mats.metalDark);
      fGroup.add(housing);
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.y = -0.05;
      fGroup.add(tube);
    }

    // Soft gradient volumetric-style haze shaft beneath fixture
    const coneMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: lightSpec.color,
        alphaMap: hazeAlphaTex,
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = -1.24;
    fGroup.add(cone);

    root.add(fGroup);

    fixtures.push({
      spec: lightSpec,
      group: fGroup,
      tubeMat,
      coneMat,
      flickerValue: 1,
      position: new THREE.Vector3(lightSpec.x, lightSpec.y - 0.18, lightSpec.z),
    });
  }

  // Strictly 4 active dynamic PointLights pooled to the 4 closest fixtures around the player
  // Keeps shader cost constant and silky smooth on mid-range Android GPUs!
  const pooledLights: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i++) {
    const pl = new THREE.PointLight(0xcbe3d4, 0, 12, 1.85);
    pl.castShadow = false;
    scene.add(pl);
    pooledLights.push(pl);
  }

  // === 6b. UNSETTLING GROUNDED CORRIDOR SHADOW DECALS (Zero shadow-map overhead) ===
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const sGrad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(3, 5, 4, 0.72)');
  sGrad.addColorStop(0.55, 'rgba(3, 5, 4, 0.34)');
  sGrad.addColorStop(1, 'rgba(3, 5, 4, 0)');
  sctx.fillStyle = sGrad;
  sctx.fillRect(0, 0, 128, 128);
  const shadowDecalTex = new THREE.CanvasTexture(shadowCanvas);
  extraTextures.push(shadowDecalTex);

  const shadowDecalMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowDecalTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
  );
  const shadowDecalGeo = trackGeo(new THREE.PlaneGeometry(2.8, 3.6));
  const darkCornerAnchors: Array<[number, number, number, number]> = [
    [-1.4, GROUND_Y, -3.2, 0.15],
    [1.3, GROUND_Y, -9.8, -0.2],
    [5.8, GROUND_Y, -14.5, 0.8],
    [13.4, GROUND_Y, -14.2, -0.5],
    [0.2, GROUND_Y, -17.8, 0.1],
    [1.4, BASEMENT_Y, -33.2, 0.3],
    [7.2, BASEMENT_Y, -36.0, -0.4],
  ];
  for (const [sx, sy, sz, rot] of darkCornerAnchors) {
    const decal = new THREE.Mesh(shadowDecalGeo, shadowDecalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = rot;
    decal.position.set(sx, sy + 0.014, sz);
    root.add(decal);
  }

  // === 7. FLOATING HOSPITAL DUST MOTES (Soft Radial Sprite Buffer, Zero GC Drift) ===
  const dustCount = 300;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBaseY = new Float32Array(dustCount);
  const dustPhases = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const isBasement = i >= 230;
    let yVal: number;
    if (isBasement) {
      dustPositions[i * 3] = -5 + Math.random() * 18;
      yVal = BASEMENT_Y + 0.3 + Math.random() * 2.2;
      dustPositions[i * 3 + 2] = -40 + Math.random() * 11;
    } else {
      dustPositions[i * 3] = -8 + Math.random() * 30;
      yVal = 0.25 + Math.random() * 2.7;
      dustPositions[i * 3 + 2] = -21 + Math.random() * 32;
    }
    dustPositions[i * 3 + 1] = yVal;
    dustBaseY[i] = yVal;
    dustPhases[i] = Math.random() * Math.PI * 2;
  }

  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mctx = moteCanvas.getContext('2d')!;
  const mGrad = mctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  mGrad.addColorStop(0, 'rgba(232, 234, 218, 0.95)');
  mGrad.addColorStop(0.45, 'rgba(195, 204, 184, 0.45)');
  mGrad.addColorStop(1, 'rgba(195, 204, 184, 0)');
  mctx.fillStyle = mGrad;
  mctx.fillRect(0, 0, 32, 32);
  const moteTex = new THREE.CanvasTexture(moteCanvas);
  extraTextures.push(moteTex);

  const dustGeo = trackGeo(new THREE.BufferGeometry());
  const dustPosAttr = new THREE.BufferAttribute(dustPositions, 3);
  dustGeo.setAttribute('position', dustPosAttr);
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xc5ccb9,
      map: moteTex,
      size: 0.075,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  root.add(dustPoints);

  // Scratch array to sort nearest fixtures without GC allocations per frame
  const rankedIndices = fixtures.map((_, i) => i);
  const distSqCache = new Float32Array(fixtures.length);
  const doorRattleTimers = new Map<string, number>();
  let prevPrimaryFlicker = 1;

  let frozenClockTime: '03:17' | null = null;

  const setRoom000Active = (active: boolean) => {
    room000Group.visible = active;
    if (mcNorthSealedMesh) {
      mcNorthSealedMesh.visible = !active;
    }
    if (mcExitSignGroup) {
      mcExitSignGroup.visible = !active;
    }
  };

  const setFrozenClockTime = (time: '03:17' | null) => {
    frozenClockTime = time;
  };

  const rattleDoor = (doorId: string) => {
    if (doors.has(doorId)) {
      doorRattleTimers.set(doorId, 0.28);
    }
  };

  const update = (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    openDoors: Set<string>,
    unlockedDoors: Set<string>,
    powerState: PowerEventState = 'normal',
    reducedFlashing = false,
    localLightDip = 0,
    temporarilyLockedDoors?: Set<string>,
    emergencyLightsActive = false,
    alarmActive = false,
  ) => {
    const damp = 1 - Math.exp(-8.5 * dt);

    // Update wall clocks (either frozen identically at 03:17 or ticking slowly at normal varied times)
    for (const clk of wallClocks) {
      if (frozenClockTime === '03:17') {
        const hourFrac = (3 + 17 / 60) / 12;
        const minFrac = 17 / 60;
        clk.hourPivot.rotation.z = -hourFrac * Math.PI * 2;
        clk.minutePivot.rotation.z = -minFrac * Math.PI * 2;
      } else {
        const totalMinutes = clk.baseMinutes + elapsed / 60;
        const hourFrac = ((totalMinutes / 60) % 12) / 12;
        const minFrac = (totalMinutes % 60) / 60;
        clk.hourPivot.rotation.z = -hourFrac * Math.PI * 2;
        clk.minutePivot.rotation.z = -minFrac * Math.PI * 2;
      }
    }

    // Animate door hinges + locked/temporarily-sealed indicators + rattle impulse
    doors.forEach((d) => {
      const isTempLocked = Boolean(temporarilyLockedDoors?.has(d.spec.id));
      const isOpen = !isTempLocked && openDoors.has(d.spec.id);
      const swing = (d.spec.swingDir ?? 1) * (Math.PI * 0.48);
      d.targetAngle = isOpen ? swing : 0;
      d.currentAngle += (d.targetAngle - d.currentAngle) * damp;

      let rattleOffset = 0;
      const rattleLeft = doorRattleTimers.get(d.spec.id);
      if (rattleLeft && rattleLeft > 0) {
        const next = Math.max(0, rattleLeft - dt);
        doorRattleTimers.set(d.spec.id, next);
        rattleOffset = Math.sin(elapsed * 65) * 0.028 * (next / 0.28);
      }
      d.hingePivot.rotation.y = d.currentAngle + rattleOffset;

      const isPermLocked = d.spec.locked && !unlockedDoors.has(d.spec.id);
      d.lockIndicator.visible = isPermLocked || isTempLocked;
    });

    // Animate locker doors
    lockers.forEach((l) => {
      l.currentAngle += (l.targetAngle - l.currentAngle) * damp;
      l.doorPivot.rotation.y = l.currentAngle;
    });

    // Gentle hover gleam on uncollected keys/batteries so they read clearly in dim light
    pickups.forEach((p) => {
      if (p.group.visible) {
        p.group.position.y = p.baseY + Math.sin(elapsed * 2.2 + p.spec.x) * 0.008;
      }
    });

    // Organic per-mote slow air current drift (zero GC allocations)
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3 + 1] =
        dustBaseY[i] + Math.sin(elapsed * 0.52 + dustPhases[i]) * 0.12;
    }
    dustPosAttr.needsUpdate = true;
    dustPoints.position.x = Math.cos(elapsed * 0.18) * 0.09;

    const dipMultiplier = Math.max(0.08, 1 - Math.max(0, Math.min(0.92, localLightDip)));
    const redOverlayActive = emergencyLightsActive || alarmActive;
    const emergencyPulse = reducedFlashing
      ? 0.72
      : alarmActive
        ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 5.2))
        : 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(elapsed * 2.1));

    // Update fixture flickers, emergency/alarm tint, subtle air-draft sway & rank closest 4 fixtures
    for (let i = 0; i < fixtures.length; i++) {
      const f = fixtures[i];
      let fl = computeFixtureFlicker(f.spec, elapsed, powerState, reducedFlashing) * dipMultiplier;
      if (redOverlayActive && powerState !== 'blackout') {
        fl = Math.max(0.28, fl * 0.72) * emergencyPulse;
      } else if (emergencyLightsActive && powerState === 'blackout') {
        fl = 0.48 * emergencyPulse;
      }
      f.flickerValue = fl;

      const activeHex = redOverlayActive
        ? alarmActive
          ? 0xd44030
          : 0xb8472e
        : f.spec.color;
      f.tubeMat.emissive.setHex(activeHex);
      f.coneMat.color.setHex(activeHex);
      f.tubeMat.emissiveIntensity =
        powerState === 'blackout' && !redOverlayActive ? 0.02 : 0.18 + fl * 2.15;
      f.coneMat.opacity = fl * (redOverlayActive ? 0.082 : f.spec.warmSodium ? 0.072 : 0.056);

      // Subtle unsettling draft sway on broken/sodium ceiling fixtures
      if (f.spec.flickerMode === 'broken' || f.spec.warmSodium) {
        f.group.rotation.z = Math.sin(elapsed * 0.9 + f.spec.flickerSeed) * 0.018;
      }

      const dx = f.position.x - playerX;
      const dy = (f.position.y - (playerY + 1.5)) * 2.4; // Weight floor separation heavily
      const dz = f.position.z - playerZ;
      distSqCache[i] = dx * dx + dy * dy + dz * dz;
    }

    // Partial selection sort for top 4 closest fixtures (O(N), zero allocations)
    for (let k = 0; k < Math.min(4, rankedIndices.length); k++) {
      let best = k;
      for (let j = k + 1; j < rankedIndices.length; j++) {
        if (distSqCache[rankedIndices[j]] < distSqCache[rankedIndices[best]]) {
          best = j;
        }
      }
      const tmp = rankedIndices[k];
      rankedIndices[k] = rankedIndices[best];
      rankedIndices[best] = tmp;
    }

    let nearestFlickerDrop = false;
    let lightProximity = 0;

    for (let k = 0; k < pooledLights.length; k++) {
      const idx = rankedIndices[k];
      const f = fixtures[idx];
      const pl = pooledLights[k];
      pl.position.copy(f.position);
      const pooledHex = redOverlayActive
        ? alarmActive
          ? 0xd63e2e
          : 0xb8472e
        : f.spec.color;
      pl.color.setHex(pooledHex);
      pl.distance = f.spec.distance;
      pl.intensity = f.spec.intensity * f.flickerValue * (redOverlayActive ? 0.92 : 1.0);

      if (k === 0) {
        const d = Math.sqrt(distSqCache[idx]);
        lightProximity = Math.max(0, Math.min(1, 1 - d / 11));
        if (!reducedFlashing && prevPrimaryFlicker > 0.5 && f.flickerValue < 0.22 && d < 9) {
          nearestFlickerDrop = true;
        }
        prevPrimaryFlicker = f.flickerValue;
      }
    }

    return { nearestFlickerDrop, lightProximity };
  };

  const dispose = () => {
    scene.remove(root);
    pooledLights.forEach((l) => scene.remove(l));
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    extraTextures.forEach((t) => t.dispose());
  };

  return {
    root,
    doors,
    lockers,
    pickups,
    notes,
    fixtures,
    pooledLights,
    interactableMeshes,
    dustPoints,
    wallClocks,
    crtScreenMesh,
    setRoom000Active,
    setFrozenClockTime,
    rattleDoor,
    update,
    dispose,
  };
}
