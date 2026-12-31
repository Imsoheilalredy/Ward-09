import * as THREE from 'three';

export interface MaterialLibrary {
  wallHospital: THREE.MeshStandardMaterial;
  wallTile: THREE.MeshStandardMaterial;
  wallStorage: THREE.MeshStandardMaterial;
  wallConcrete: THREE.MeshStandardMaterial;
  floorLinoleum: THREE.MeshStandardMaterial;
  floorConcrete: THREE.MeshStandardMaterial;
  ceilingAcoustic: THREE.MeshStandardMaterial;
  ceilingConcrete: THREE.MeshStandardMaterial;
  doorWood: THREE.MeshStandardMaterial;
  doorSteel: THREE.MeshStandardMaterial;
  doorStorage: THREE.MeshStandardMaterial;
  lockerBody: THREE.MeshStandardMaterial;
  lockerDoor: THREE.MeshStandardMaterial;
  lockerInterior: THREE.MeshStandardMaterial;
  glassDirty: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalRust: THREE.MeshStandardMaterial;
  metalChrome: THREE.MeshStandardMaterial;
  woodDesk: THREE.MeshStandardMaterial;
  fabricMattress: THREE.MeshStandardMaterial;
  fabricPillow: THREE.MeshStandardMaterial;
  paperNote: THREE.MeshStandardMaterial;
  brassKey: THREE.MeshStandardMaterial;
  batteryBody: THREE.MeshStandardMaterial;
  batteryCap: THREE.MeshStandardMaterial;
  trimDark: THREE.MeshStandardMaterial;
  exitGlow: THREE.MeshStandardMaterial;
  fluorescentTube: THREE.MeshStandardMaterial;
  sodiumBulb: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function createHospitalWallTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRand(101);

  // Upper faded institutional yellow-ochre plaster
  ctx.fillStyle = '#807a5e';
  ctx.fillRect(0, 0, 512, 290);

  // Lower dirty hospital green wainscoting
  ctx.fillStyle = '#384b41';
  ctx.fillRect(0, 290, 512, 222);

  // Chair rail / molding trim
  ctx.fillStyle = '#252d28';
  ctx.fillRect(0, 282, 512, 16);
  ctx.fillStyle = '#4c5f53';
  ctx.fillRect(0, 282, 512, 3);

  // Baseboard dark charcoal strip
  ctx.fillStyle = '#1b1f1e';
  ctx.fillRect(0, 476, 512, 36);

  // Organic weathered plaster mottling (soft radial gradients, zero hard circles)
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 68;
    const isDark = rand() > 0.35;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (isDark) {
      g.addColorStop(0, `rgba(24, 28, 23, ${0.07 + rand() * 0.1})`);
      g.addColorStop(1, 'rgba(24, 28, 23, 0)');
    } else {
      g.addColorStop(0, `rgba(148, 142, 112, ${0.05 + rand() * 0.07})`);
      g.addColorStop(1, 'rgba(148, 142, 112, 0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Subtle horizontal ceiling & lower-wall ambient occlusion / damp bands
  const topBand = ctx.createLinearGradient(0, 0, 0, 88);
  topBand.addColorStop(0, 'rgba(14, 17, 15, 0.55)');
  topBand.addColorStop(1, 'rgba(14, 17, 15, 0)');
  ctx.fillStyle = topBand;
  ctx.fillRect(0, 0, 512, 88);

  const railShadow = ctx.createLinearGradient(0, 296, 0, 340);
  railShadow.addColorStop(0, 'rgba(14, 18, 16, 0.42)');
  railShadow.addColorStop(1, 'rgba(14, 18, 16, 0)');
  ctx.fillStyle = railShadow;
  ctx.fillRect(0, 296, 512, 44);

  // Fine vertical roller & brush-stroke plaster texture grain
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 1 + rand() * 3;
    const h = 14 + rand() * 44;
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(18, 22, 19, ${0.03 + rand() * 0.05})`
        : `rgba(160, 154, 126, ${0.02 + rand() * 0.04})`;
    ctx.fillRect(x, y, w, h);
  }

  // Vertical water & rust seepage streaks from top and chair rail
  for (let i = 0; i < 48; i++) {
    const x = rand() * 512;
    const startY = rand() > 0.45 ? 0 : 288;
    const len = 45 + rand() * 190;
    const grad = ctx.createLinearGradient(x, startY, x, startY + len);
    grad.addColorStop(0, `rgba(26, 28, 20, ${0.24 + rand() * 0.22})`);
    grad.addColorStop(1, 'rgba(26, 28, 20, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, startY, 1.5 + rand() * 5, len);
  }

  // Hairline cracks
  ctx.strokeStyle = 'rgba(20, 22, 19, 0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    let cx = rand() * 512;
    let cy = rand() * 450;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 24;
      cy += 8 + rand() * 24;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Bump map (grayscale plaster grain + chair rail relief)
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#d0d0d0';
  bctx.fillRect(0, 141, 256, 8);
  bctx.fillStyle = '#b5b5b5';
  bctx.fillRect(0, 238, 256, 18);
  for (let i = 0; i < 1200; i++) {
    const v = 100 + Math.floor(rand() * 56);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 5, 2 + rand() * 5);
  }

  return {
    map: finalizeTexture(c, true, 1, 1, maxAniso),
    bump: finalizeTexture(b, false, 1, 1, maxAniso),
  };
}

function createTileWallTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRand(202);

  // Clinical dirty seafoam-gray glazed tiles
  ctx.fillStyle = '#536159';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 256);

  const cols = 8;
  const rows = 8;
  const tw = 512 / cols;
  const th = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const shade = (rand() - 0.5) * 16;
      const rr = Math.min(255, Math.max(0, 78 + shade));
      const gg = Math.min(255, Math.max(0, 92 + shade));
      const bb = Math.min(255, Math.max(0, 83 + shade));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(col * tw + 2, r * th + 2, tw - 4, th - 4);
    }
  }

  // Dirty grout lines
  ctx.strokeStyle = '#202623';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 2;
  for (let i = 0; i <= cols; i++) {
    ctx.beginPath();
    ctx.moveTo(i * tw, 0);
    ctx.lineTo(i * tw, 512);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo((i * tw) / 2, 0);
    bctx.lineTo((i * tw) / 2, 256);
    bctx.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    ctx.beginPath();
    ctx.moveTo(0, j * th);
    ctx.lineTo(512, j * th);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(0, (j * th) / 2);
    bctx.lineTo(256, (j * th) / 2);
    bctx.stroke();
  }

  // Grime smudges
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(26, 28, 22, ${0.05 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 512, 8 + rand() * 28, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeTexture(c, true, 1, 1, maxAniso),
    bump: finalizeTexture(b, false, 1, 1, maxAniso),
  };
}

function createConcreteTextures(maxAniso: number, baseHex: string, seed: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRand(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Formwork seam lines
  ctx.strokeStyle = 'rgba(12, 14, 14, 0.45)';
  ctx.lineWidth = 2;
  for (let y = 128; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Aggregate pits & damp blotches
  for (let i = 0; i < 1100; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const size = 2 + rand() * 14;
    const dark = rand() > 0.4;
    ctx.fillStyle = dark
      ? `rgba(12, 14, 15, ${0.05 + rand() * 0.12})`
      : `rgba(108, 112, 106, ${0.03 + rand() * 0.08})`;
    ctx.fillRect(x, y, size, size);

    const v = dark ? 60 + Math.floor(rand() * 40) : 130 + Math.floor(rand() * 50);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x / 2, y / 2, size / 2, size / 2);
  }

  // Damp water streaks
  for (let i = 0; i < 28; i++) {
    const x = rand() * 512;
    const grad = ctx.createLinearGradient(x, 0, x, 240 + rand() * 240);
    grad.addColorStop(0, 'rgba(10, 12, 11, 0.35)');
    grad.addColorStop(1, 'rgba(10, 12, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 6 + rand() * 16, 480);
  }

  return {
    map: finalizeTexture(c, true, 1, 1, maxAniso),
    bump: finalizeTexture(b, false, 1, 1, maxAniso),
  };
}

function createLinoleumFloorTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(256, 256);
  const rand = seededRand(303);

  ctx.fillStyle = '#2d312e';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 256, 256);

  const tiles = 4;
  const ts = 512 / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let col = 0; col < tiles; col++) {
      const alt = (r + col) % 2 === 0;
      const base = alt ? [52, 57, 52] : [41, 45, 42];
      const jitter = (rand() - 0.5) * 10;
      ctx.fillStyle = `rgb(${base[0] + jitter},${base[1] + jitter},${base[2] + jitter})`;
      ctx.fillRect(col * ts + 2, r * ts + 2, ts - 4, ts - 4);
    }
  }

  // Scuff marks & shoe drags
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(18, 20, 18, ${0.06 + rand() * 0.14})`
        : `rgba(92, 90, 74, ${0.03 + rand() * 0.08})`;
    ctx.fillRect(rand() * 512, rand() * 512, 4 + rand() * 24, 2 + rand() * 10);
  }

  // Grout seams
  ctx.strokeStyle = '#181b19';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#404040';
  bctx.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * ts, 0);
    ctx.lineTo(i * ts, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * ts);
    ctx.lineTo(512, i * ts);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo((i * ts) / 2, 0);
    bctx.lineTo((i * ts) / 2, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, (i * ts) / 2);
    bctx.lineTo(256, (i * ts) / 2);
    bctx.stroke();
  }

  return {
    map: finalizeTexture(c, true, 1, 1, maxAniso),
    bump: finalizeTexture(b, false, 1, 1, maxAniso),
  };
}

function createCeilingTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = seededRand(404);

  ctx.fillStyle = '#5d5c4e';
  ctx.fillRect(0, 0, 512, 512);

  // Drop-ceiling grid
  const step = 128;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const shade = (rand() - 0.5) * 14;
      ctx.fillStyle = `rgb(${88 + shade}, ${87 + shade}, ${74 + shade})`;
      ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
    }
  }

  // Acoustic speckles & brown water stains
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(28, 28, 22, ${0.08 + rand() * 0.14})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  for (let i = 0; i < 8; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rad = 24 + rand() * 64;
    const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, 'rgba(46, 40, 26, 0.36)');
    g.addColorStop(1, 'rgba(46, 40, 26, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#383a34';
  ctx.lineWidth = 6;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  return finalizeTexture(c, true, 1, 1, maxAniso);
}

function createDoorTexture(
  maxAniso: number,
  baseColor: string,
  accentColor: string,
  seed: number,
) {
  const [c, ctx] = makeCanvas(256, 512);
  const rand = seededRand(seed);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);

  // Recessed panel outline
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 34, 208, 175);
  ctx.strokeRect(24, 240, 208, 175);

  // Metal kickplate at bottom
  ctx.fillStyle = '#3c403e';
  ctx.fillRect(8, 438, 240, 68);

  // Scratches & wear near handle height
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(18, 20, 18, ${0.06 + rand() * 0.14})`;
    ctx.fillRect(rand() * 256, rand() * 512, 2 + rand() * 14, 1 + rand() * 4);
  }

  return finalizeTexture(c, true, 1, 1, maxAniso);
}

function createLockerDoorTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 512);
  const rand = seededRand(606);

  ctx.fillStyle = '#363e3b';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical brushed-steel sheen & panel seam
  ctx.strokeStyle = '#202624';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 496);

  // Faint institutional stencil strip on lower steel panel (no fake upper louver bars)
  ctx.fillStyle = 'rgba(20, 24, 22, 0.32)';
  ctx.fillRect(28, 392, 200, 6);
  ctx.fillRect(28, 412, 200, 6);

  // Rust edges & scratches
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle =
      rand() > 0.65
        ? `rgba(92, 56, 36, ${0.08 + rand() * 0.18})`
        : `rgba(20, 24, 22, ${0.08 + rand() * 0.14})`;
    ctx.fillRect(rand() * 256, rand() * 512, 3 + rand() * 16, 2 + rand() * 8);
  }

  return finalizeTexture(c, true, 1, 1, maxAniso);
}

export function createSignTexture(
  text: string,
  bgHex: string,
  fgHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = fgHex;
  ctx.font = 'bold 28px "Special Elite", "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  // Light weathering
  ctx.fillStyle = 'rgba(15, 18, 16, 0.14)';
  ctx.fillRect(0, 0, 512, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialLibrary(maxAniso: number): MaterialLibrary {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const hosp = createHospitalWallTextures(maxAniso);
  trackTex(hosp.map);
  trackTex(hosp.bump);

  const tile = createTileWallTextures(maxAniso);
  trackTex(tile.map);
  trackTex(tile.bump);

  const stor = createConcreteTextures(maxAniso, '#454842', 501);
  trackTex(stor.map);
  trackTex(stor.bump);

  const conc = createConcreteTextures(maxAniso, '#2f3435', 502);
  trackTex(conc.map);
  trackTex(conc.bump);

  const lino = createLinoleumFloorTextures(maxAniso);
  trackTex(lino.map);
  trackTex(lino.bump);

  const floorConc = createConcreteTextures(maxAniso, '#262a2b', 503);
  trackTex(floorConc.map);
  trackTex(floorConc.bump);

  const ceilAcoust = trackTex(createCeilingTextures(maxAniso));
  const doorWoodTex = trackTex(createDoorTexture(maxAniso, '#525343', '#383a2f', 610));
  const doorSteelTex = trackTex(createDoorTexture(maxAniso, '#363b3c', '#202425', 611));
  const doorStorTex = trackTex(createDoorTexture(maxAniso, '#414944', '#2a302d', 612));
  const lockerDoorTex = trackTex(createLockerDoorTexture(maxAniso));

  // Procedural roughness micro-variation map so flashlight beams catch damp floor patches & dull plaster
  const createRoughnessMap = (seed: number, baseMin: number, baseMax: number) => {
    const [rc, rctx] = makeCanvas(256, 256);
    const rand = seededRand(seed);
    const baseMid = Math.floor((baseMin + baseMax) * 0.5);
    rctx.fillStyle = `rgb(${baseMid},${baseMid},${baseMid})`;
    rctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 85; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const rad = 14 + rand() * 48;
      const val = Math.floor(baseMin + rand() * (baseMax - baseMin));
      const g = rctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, `rgba(${val},${val},${val},0.55)`);
      g.addColorStop(1, `rgba(${val},${val},${val},0)`);
      rctx.fillStyle = g;
      rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    return trackTex(finalizeTexture(rc, false, 1, 1, maxAniso));
  };

  const dampFloorRough = createRoughnessMap(701, 95, 225);
  const plasterRough = createRoughnessMap(702, 180, 245);

  const wallHospital = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hosp.map,
      bumpMap: hosp.bump,
      bumpScale: 0.036,
      roughnessMap: plasterRough,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const wallTile = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tile.map,
      bumpMap: tile.bump,
      bumpScale: 0.038,
      roughnessMap: dampFloorRough,
      roughness: 0.52,
      metalness: 0.08,
    }),
  );

  const wallStorage = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stor.map,
      bumpMap: stor.bump,
      bumpScale: 0.042,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const wallConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: conc.map,
      bumpMap: conc.bump,
      bumpScale: 0.055,
      roughnessMap: dampFloorRough,
      roughness: 0.94,
      metalness: 0.05,
    }),
  );

  const floorLinoleum = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lino.map,
      bumpMap: lino.bump,
      bumpScale: 0.024,
      roughnessMap: dampFloorRough,
      roughness: 0.68,
      metalness: 0.08,
    }),
  );

  const floorConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorConc.map,
      bumpMap: floorConc.bump,
      bumpScale: 0.045,
      roughnessMap: dampFloorRough,
      roughness: 0.88,
      metalness: 0.07,
    }),
  );

  const ceilingAcoustic = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ceilAcoust,
      roughness: 0.95,
      metalness: 0.02,
    }),
  );

  const ceilingConcrete = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3f3f,
      map: conc.map,
      roughness: 0.96,
      metalness: 0.04,
    }),
  );

  const doorWood = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorWoodTex,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );

  const doorSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorSteelTex,
      roughness: 0.52,
      metalness: 0.58,
    }),
  );

  const doorStorage = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorStorTex,
      roughness: 0.62,
      metalness: 0.35,
    }),
  );

  const lockerBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x303734,
      roughness: 0.58,
      metalness: 0.62,
    }),
  );

  const lockerDoor = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lockerDoorTex,
      roughness: 0.52,
      metalness: 0.62,
    }),
  );

  const lockerInterior = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222926,
      roughness: 0.76,
      metalness: 0.48,
    }),
  );

  const glassDirty = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a8e86,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );

  const metalDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f2e,
      roughness: 0.45,
      metalness: 0.72,
    }),
  );

  const metalRust = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x583f32,
      roughness: 0.78,
      metalness: 0.48,
    }),
  );

  const metalChrome = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaab2ae,
      roughness: 0.22,
      metalness: 0.86,
    }),
  );

  const woodDesk = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b4032,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );

  const fabricMattress = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b7866,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const fabricPillow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f8c7a,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const paperNote = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8c0a6,
      roughness: 0.92,
      metalness: 0.0,
      emissive: 0x2b281e,
      emissiveIntensity: 0.25,
    }),
  );

  const brassKey = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2a152,
      roughness: 0.28,
      metalness: 0.88,
      emissive: 0x3b2f10,
      emissiveIntensity: 0.35,
    }),
  );

  const batteryBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e4a3d,
      roughness: 0.42,
      metalness: 0.35,
      emissive: 0x162b21,
      emissiveIntensity: 0.3,
    }),
  );

  const batteryCap = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc49c48,
      roughness: 0.25,
      metalness: 0.85,
      emissive: 0x2f230a,
      emissiveIntensity: 0.25,
    }),
  );

  const trimDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2120,
      roughness: 0.82,
      metalness: 0.15,
    }),
  );

  const exitGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4ca86c,
      emissive: 0x329658,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    }),
  );

  const fluorescentTube = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcebe1,
      emissive: 0xbce0cb,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  const sodiumBulb = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8c484,
      emissive: 0xd99b43,
      emissiveIntensity: 2.0,
      roughness: 0.25,
    }),
  );

  return {
    wallHospital,
    wallTile,
    wallStorage,
    wallConcrete,
    floorLinoleum,
    floorConcrete,
    ceilingAcoustic,
    ceilingConcrete,
    doorWood,
    doorSteel,
    doorStorage,
    lockerBody,
    lockerDoor,
    lockerInterior,
    glassDirty,
    metalDark,
    metalRust,
    metalChrome,
    woodDesk,
    fabricMattress,
    fabricPillow,
    paperNote,
    brassKey,
    batteryBody,
    batteryCap,
    trimDark,
    exitGlow,
    fluorescentTube,
    sodiumBulb,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
