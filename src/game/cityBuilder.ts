import * as THREE from 'three';

export interface CityEnvironment {
  group: THREE.Group;
  getCityElevationAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number, cityLightFactor: number) => void;
  dispose: () => void;
}

export const CITY_CENTER_X = 0;
export const CITY_CENTER_Z = -428;
export const CITY_HALF_W = 410;
export const CITY_HALF_D = 336;
export const CITY_BASE_Y = 14;

function createCityGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Urban concrete/sidewalk base
    ctx.fillStyle = '#646e78';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle city block paving pattern
    ctx.fillStyle = '#56606a';
    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        ctx.fillRect(x + 6, y + 6, 52, 52);
      }
    }

    // Asphalt avenue grid
    const roadOffsets = [64, 192, 320, 448];
    for (const r of roadOffsets) {
      ctx.fillStyle = '#2b313a';
      ctx.fillRect(r - 12, 0, 24, 512);
      ctx.fillRect(0, r - 12, 512, 24);

      // Dashed lane dividers
      ctx.fillStyle = '#e2c057';
      for (let d = 4; d < 512; d += 18) {
        ctx.fillRect(r - 1, d, 2, 9);
        ctx.fillRect(d, r - 1, 9, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createWindowFacadeTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const emitCanvas = document.createElement('canvas');
  emitCanvas.width = size;
  emitCanvas.height = size;
  const eCtx = emitCanvas.getContext('2d');

  if (cCtx && eCtx) {
    cCtx.fillStyle = '#6c7c8e';
    cCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    const cols = 10;
    const rows = 14;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.abs(Math.sin(r * 19.3 + c * 43.7) * 43758.54) % 1;
        // Soft low-contrast architectural glass panes prevent sub-pixel shimmer at distance
        cCtx.fillStyle = hash > 0.5 ? '#8aa8c2' : '#7490a8';
        cCtx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 10);

        if (hash > 0.4) {
          eCtx.fillStyle =
            hash > 0.82 ? '#bae6fd' : hash > 0.6 ? '#fde68a' : '#fdba74';
          eCtx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 10);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;

  const emissiveMap = new THREE.CanvasTexture(emitCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.generateMipmaps = true;
  emissiveMap.minFilter = THREE.LinearMipmapLinearFilter;

  return { map, emissiveMap };
}

function createSportsFieldTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Red running track border
    ctx.fillStyle = '#9f3b2e';
    ctx.fillRect(0, 0, 512, 256);

    // Green turf infield
    ctx.fillStyle = '#2d7a3e';
    ctx.fillRect(46, 28, 420, 200);

    // Mowed grass stripes
    ctx.fillStyle = '#368a48';
    for (let x = 46; x < 466; x += 42) {
      ctx.fillRect(x, 28, 21, 200);
    }

    // Crisp pitch markings
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(54, 36, 404, 184);
    ctx.beginPath();
    ctx.moveTo(256, 36);
    ctx.lineTo(256, 220);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 128, 32, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function computeCityGroundHeight(x: number, z: number): number {
  const dx = Math.abs(x - CITY_CENTER_X) / (CITY_HALF_W + 45);
  const dz = Math.abs(z - CITY_CENTER_Z) / (CITY_HALF_D + 45);
  const boxDist = Math.max(dx, dz);
  if (boxDist <= 0.92) return CITY_BASE_Y;
  if (boxDist >= 1.12) return -10;
  const t = (boxDist - 0.92) / 0.2;
  const smooth = 1 - t * t * (3 - 2 * t);
  return -6 + (CITY_BASE_Y + 6) * smooth;
}

interface VehicleAgent {
  axis: 'x' | 'z';
  lanePos: number;
  coord: number;
  minCoord: number;
  maxCoord: number;
  speed: number;
  dir: 1 | -1;
  color: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

interface PedestrianAgent {
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  phase: number;
  speed: number;
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  heightScale: number;
}

export function createLivingCity(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): CityEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const dummy = new THREE.Object3D();

  // 1. Paved Metropolitan Peninsula Deck & Seawall
  const cityGroundTex = createCityGroundTexture();
  cityGroundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  disposables.push(cityGroundTex);

  const deckGeo = new THREE.BoxGeometry(
    CITY_HALF_W * 2,
    CITY_BASE_Y + 4,
    CITY_HALF_D * 2,
  );
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: cityGroundTex,
    roughness: 0.85,
    metalness: 0.08,
  });
  const seawallMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.82,
    metalness: 0.12,
  });
  disposables.push(deckGeo, deckMat, seawallMat);

  const deckMesh = new THREE.Mesh(deckGeo, [
    seawallMat,
    seawallMat,
    deckMat,
    seawallMat,
    seawallMat,
    seawallMat,
  ]);
  deckMesh.position.set(CITY_CENTER_X, (CITY_BASE_Y - 4) * 0.5, CITY_CENTER_Z);
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // 2. Coastal Highway Bridges connecting the Metropolis to neighboring Islands
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x2a313b,
    roughness: 0.82,
    metalness: 0.1,
  });
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.42,
    metalness: 0.58,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.72,
  });
  disposables.push(roadMat, bridgeSteelMat, cableMat);

  const buildBridge = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const bGroup = new THREE.Group();
    bGroup.position.set((x1 + x2) * 0.5, CITY_BASE_Y + 1.5, (z1 + z2) * 0.5);
    bGroup.rotation.y = angle;

    const spanGeo = new THREE.BoxGeometry(20, 2.2, length);
    const span = new THREE.Mesh(spanGeo, roadMat);
    span.receiveShadow = true;
    span.castShadow = !isSoftwareGl;
    bGroup.add(span);
    disposables.push(spanGeo);

    const towerGeo = new THREE.BoxGeometry(2.6, 36, 2.6);
    const crossGeo = new THREE.BoxGeometry(22, 2.4, 2.6);
    disposables.push(towerGeo, crossGeo);
    for (const tz of [-length * 0.24, length * 0.24]) {
      for (const tx of [-9.5, 9.5]) {
        const tower = new THREE.Mesh(towerGeo, bridgeSteelMat);
        tower.position.set(tx, 10, tz);
        bGroup.add(tower);
      }
      const cross = new THREE.Mesh(crossGeo, bridgeSteelMat);
      cross.position.set(0, 24, tz);
      bGroup.add(cross);
    }

    // Suspension arch cables
    for (const sx of [-9.5, 9.5]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 2, -length * 0.48),
        new THREE.Vector3(sx, 25, -length * 0.24),
        new THREE.Vector3(sx, 8, 0),
        new THREE.Vector3(sx, 25, length * 0.24),
        new THREE.Vector3(sx, 2, length * 0.48),
      ]);
      const cableGeo = new THREE.TubeGeometry(curve, 20, 0.45, 6, false);
      disposables.push(cableGeo);
      bGroup.add(new THREE.Mesh(cableGeo, cableMat));
    }

    group.add(bGroup);
  };

  // West Harbor Bridge -> western island & East Bay Bridge -> eastern island
  buildBridge(-CITY_HALF_W + 10, CITY_CENTER_Z + 120, -650, -340);
  buildBridge(CITY_HALF_W - 10, CITY_CENTER_Z - 40, 620, -420);

  // 3. Skyscrapers & Residential Districts (InstancedMesh with dynamic night lights)
  const { map: winMap, emissiveMap: winEmit } = createWindowFacadeTextures();
  winMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  disposables.push(winMap, winEmit);

  const skyscraperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winMap,
    emissive: new THREE.Color(0xffdca8),
    emissiveMap: winEmit,
    emissiveIntensity: 0.0,
    roughness: 0.44,
    metalness: 0.45,
  });
  const residentialMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winMap,
    emissive: new THREE.Color(0xffd28a),
    emissiveMap: winEmit,
    emissiveIntensity: 0.0,
    roughness: 0.68,
    metalness: 0.12,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.35,
  });
  disposables.push(skyscraperMat, residentialMat, roofMat);

  interface BldgSpec {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    color: number;
    isTower: boolean;
  }

  const skyscrapers: BldgSpec[] = [];
  const residential: BldgSpec[] = [];

  // Downtown skyscraper cluster (west-central waterfront)
  for (let gx = -280; gx <= 40; gx += 62) {
    for (let gz = -660; gz <= -320; gz += 62) {
      // Leave avenue corridors clear
      if (Math.abs((gx + 31) % 124) < 16) continue;
      const hash = Math.abs(Math.sin(gx * 0.13 + gz * 0.29) * 1000) % 1;
      const h = 55 + hash * 125;
      const w = 26 + (hash * 14);
      const d = 26 + ((1 - hash) * 14);
      const tints = [0xcbd5e1, 0x94a3b8, 0xb8d4e8, 0xd4d4d8, 0x93c5fd];
      skyscrapers.push({
        x: gx,
        z: gz,
        w,
        h,
        d,
        color: tints[Math.floor(hash * tints.length) % tints.length],
        isTower: true,
      });
      if (h > 105) {
        // Upper setback tier for sculpted skyscraper silhouette
        skyscrapers.push({
          x: gx,
          z: gz,
          w: w * 0.62,
          h: h + 28,
          d: d * 0.62,
          color: 0xe2e8f0,
          isTower: true,
        });
      }
    }
  }

  // Residential neighborhoods (warm varied terracotta, cream, sage, brick mid-rises)
  const resColors = [0xe6ccb2, 0xd4a373, 0xc97b63, 0xa3b18a, 0xdbeafe, 0xfde68a];
  for (let gx = 95; gx <= 355; gx += 46) {
    for (let gz = -690; gz <= -440; gz += 46) {
      const hash = Math.abs(Math.cos(gx * 0.21 - gz * 0.17) * 1000) % 1;
      const h = 16 + hash * 26;
      residential.push({
        x: gx,
        z: gz,
        w: 24 + (hash * 8),
        h,
        d: 24 + ((1 - hash) * 8),
        color: resColors[Math.floor(hash * resColors.length) % resColors.length],
        isTower: false,
      });
    }
  }
  // Additional residential blocks in southwest corner
  for (let gx = -340; gx <= -120; gx += 46) {
    for (let gz = -260; gz <= -135; gz += 46) {
      const hash = Math.abs(Math.sin(gx * 0.31 + gz * 0.19) * 1000) % 1;
      residential.push({
        x: gx,
        z: gz,
        w: 24,
        h: 14 + hash * 22,
        d: 24,
        color: resColors[Math.floor(hash * resColors.length) % resColors.length],
        isTower: false,
      });
    }
  }

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(unitBoxGeo);

  const towerMesh = new THREE.InstancedMesh(
    unitBoxGeo,
    skyscraperMat,
    skyscrapers.length,
  );
  towerMesh.castShadow = !isSoftwareGl;
  towerMesh.receiveShadow = true;
  const tmpColor = new THREE.Color();
  skyscrapers.forEach((b, idx) => {
    dummy.position.set(b.x, CITY_BASE_Y + b.h * 0.5, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    towerMesh.setMatrixAt(idx, dummy.matrix);
    towerMesh.setColorAt(idx, tmpColor.setHex(b.color));
  });
  towerMesh.instanceMatrix.needsUpdate = true;
  if (towerMesh.instanceColor) towerMesh.instanceColor.needsUpdate = true;
  towerMesh.computeBoundingSphere();
  group.add(towerMesh);

  const resMesh = new THREE.InstancedMesh(
    unitBoxGeo,
    residentialMat,
    residential.length,
  );
  resMesh.castShadow = !isSoftwareGl;
  resMesh.receiveShadow = true;
  residential.forEach((b, idx) => {
    dummy.position.set(b.x, CITY_BASE_Y + b.h * 0.5, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    resMesh.setMatrixAt(idx, dummy.matrix);
    resMesh.setColorAt(idx, tmpColor.setHex(b.color));
  });
  resMesh.instanceMatrix.needsUpdate = true;
  if (resMesh.instanceColor) resMesh.instanceColor.needsUpdate = true;
  resMesh.computeBoundingSphere();
  group.add(resMesh);

  // 4. Multicultural Architectural Landmarks
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xe7dfd3,
    roughness: 0.72,
    metalness: 0.08,
  });
  const domeCopperMat = new THREE.MeshStandardMaterial({
    color: 0x3b8c7c,
    roughness: 0.38,
    metalness: 0.52,
  });
  const pagodaRoofMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.55,
    metalness: 0.12,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    roughness: 0.76,
    metalness: 0.05,
  });
  const tileDomeMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.25,
    metalness: 0.35,
  });
  disposables.push(stoneMat, domeCopperMat, pagodaRoofMat, timberMat, tileDomeMat);

  // 4A. Classical Domed Civic Hall (European/Mediterranean plaza at x=80, z=-250)
  const civicGroup = new THREE.Group();
  civicGroup.position.set(80, CITY_BASE_Y, -250);
  const civicBase = new THREE.Mesh(new THREE.BoxGeometry(56, 16, 44), stoneMat);
  civicBase.position.y = 8;
  const civicDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(14, 15, 10, 16),
    stoneMat,
  );
  civicDrum.position.y = 21;
  const civicDome = new THREE.Mesh(
    new THREE.SphereGeometry(14, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    domeCopperMat,
  );
  civicDome.position.y = 26;
  civicGroup.add(civicBase, civicDrum, civicDome);
  group.add(civicGroup);

  // 4B. Tiered Pagoda Cultural Pavilion (East Asian heritage plaza at x=-150, z=-240)
  const pagodaGroup = new THREE.Group();
  pagodaGroup.position.set(-150, CITY_BASE_Y, -240);
  for (let tier = 0; tier < 3; tier++) {
    const scale = 1 - tier * 0.22;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(22 * scale, 10, 22 * scale),
      timberMat,
    );
    body.position.y = 5 + tier * 12.5;
    const eave = new THREE.Mesh(
      new THREE.ConeGeometry(21 * scale, 5.5, 4),
      pagodaRoofMat,
    );
    eave.rotation.y = Math.PI / 4;
    eave.position.y = 11.8 + tier * 12.5;
    pagodaGroup.add(body, eave);
  }
  group.add(pagodaGroup);

  // 4C. Courtyard Geometric Dome Cultural Center (Middle Eastern/North African at x=165, z=-370)
  const courtyardGroup = new THREE.Group();
  courtyardGroup.position.set(165, CITY_BASE_Y, -370);
  const courtWall = new THREE.Mesh(new THREE.BoxGeometry(44, 14, 44), stoneMat);
  courtWall.position.y = 7;
  const mainDome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    tileDomeMat,
  );
  mainDome.position.y = 15;
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.8, 28, 10),
    stoneMat,
  );
  spire.position.set(17, 14, -17);
  courtyardGroup.add(courtWall, mainDome, spire);
  group.add(courtyardGroup);

  // 5. University Campus & Sports Grounds (Southeast Quad: x=140..360, z=-330..-130)
  const campusQuadMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a47,
    roughness: 0.9,
    metalness: 0.02,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    color: 0x9a4a3a,
    roughness: 0.78,
    metalness: 0.05,
  });
  const pitchTex = createSportsFieldTexture();
  pitchTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const pitchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pitchTex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const bleacherMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.7,
    metalness: 0.15,
  });
  const floodlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  disposables.push(campusQuadMat, brickMat, pitchTex, pitchMat, bleacherMat, floodlightMat);

  // University Green Quad + Academic Buildings + Clocktower
  const quadLawn = new THREE.Mesh(
    new THREE.BoxGeometry(118, 0.4, 94),
    campusQuadMat,
  );
  quadLawn.position.set(175, CITY_BASE_Y + 0.24, -195);
  quadLawn.receiveShadow = true;
  group.add(quadLawn);

  const uniHall = new THREE.Mesh(new THREE.BoxGeometry(48, 18, 20), brickMat);
  uniHall.position.set(175, CITY_BASE_Y + 9, -238);
  const clockTower = new THREE.Mesh(new THREE.BoxGeometry(9, 40, 9), brickMat);
  clockTower.position.set(175, CITY_BASE_Y + 20, -238);
  const clockRoof = new THREE.Mesh(
    new THREE.ConeGeometry(7.2, 11, 4),
    domeCopperMat,
  );
  clockRoof.rotation.y = Math.PI / 4;
  clockRoof.position.set(175, CITY_BASE_Y + 45.5, -238);
  const libraryWing = new THREE.Mesh(
    new THREE.BoxGeometry(22, 14, 46),
    stoneMat,
  );
  libraryWing.position.set(126, CITY_BASE_Y + 7, -195);
  group.add(uniHall, clockTower, clockRoof, libraryWing);

  // Sports Stadium & Running Track (x=295, z=-210)
  const stadiumGroup = new THREE.Group();
  stadiumGroup.position.set(298, CITY_BASE_Y, -210);
  const pitchMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 54),
    pitchMat,
  );
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.y = 0.28;
  stadiumGroup.add(pitchMesh);

  const standN = new THREE.Mesh(new THREE.BoxGeometry(88, 10, 12), bleacherMat);
  standN.position.set(0, 5, -33);
  const standS = standN.clone();
  standS.position.set(0, 5, 33);
  stadiumGroup.add(standN, standS);

  const stadiumFloodBulbs: THREE.Mesh[] = [];
  for (const [fx, fz] of [
    [-46, -34],
    [46, -34],
    [-46, 34],
    [46, 34],
  ]) {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.1, 28, 6),
      roofMat,
    );
    mast.position.set(fx, 14, fz);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(6, 2.5, 2.2),
      floodlightMat,
    );
    bulb.position.set(fx, 28.5, fz);
    stadiumGroup.add(mast, bulb);
    stadiumFloodBulbs.push(bulb);
  }
  group.add(stadiumGroup);

  // 6. Central City Park & Fountain Plaza (x=-40, z=-210)
  const parkLawn = new THREE.Mesh(
    new THREE.BoxGeometry(130, 0.35, 110),
    campusQuadMat,
  );
  parkLawn.position.set(-40, CITY_BASE_Y + 0.22, -210);
  group.add(parkLawn);

  const fountainRim = new THREE.Mesh(
    new THREE.TorusGeometry(11, 1.4, 8, 20),
    stoneMat,
  );
  fountainRim.rotation.x = Math.PI / 2;
  fountainRim.position.set(-40, CITY_BASE_Y + 1.2, -210);
  const fountainWater = new THREE.Mesh(
    new THREE.CircleGeometry(10.5, 20),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.35,
    }),
  );
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(-40, CITY_BASE_Y + 1.1, -210);
  group.add(fountainRim, fountainWater);

  // Instanced City Park & Boulevard Trees
  const treeCanopyGeo = new THREE.DodecahedronGeometry(4.2, 1);
  const treeCanopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
  });
  const treeTrunkGeo = new THREE.CylinderGeometry(0.65, 0.9, 5, 6);
  const treeTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    roughness: 0.9,
  });
  disposables.push(treeCanopyGeo, treeCanopyMat, treeTrunkGeo, treeTrunkMat);

  const cityTreeCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < 65; i++) {
    const px = -95 + ((i * 37) % 110);
    const pz = -255 + ((i * 53) % 90);
    if (Math.hypot(px - -40, pz - -210) > 15) {
      cityTreeCoords.push([px, pz, 0.8 + (i % 4) * 0.2]);
    }
  }
  for (let i = 0; i < 45; i++) {
    const ux = 125 + ((i * 29) % 100);
    const uz = -230 + ((i * 41) % 72);
    cityTreeCoords.push([ux, uz, 0.85 + (i % 3) * 0.18]);
  }

  const cityTreeCanopies = new THREE.InstancedMesh(
    treeCanopyGeo,
    treeCanopyMat,
    cityTreeCoords.length,
  );
  const cityTreeTrunks = new THREE.InstancedMesh(
    treeTrunkGeo,
    treeTrunkMat,
    cityTreeCoords.length,
  );
  cityTreeCoords.forEach(([tx, tz, sc], idx) => {
    dummy.position.set(tx, CITY_BASE_Y + 2.5 * sc, tz);
    dummy.rotation.set(0, idx, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    cityTreeTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, CITY_BASE_Y + 6.4 * sc, tz);
    dummy.scale.set(sc * 1.15, sc, sc * 1.15);
    dummy.updateMatrix();
    cityTreeCanopies.setMatrixAt(idx, dummy.matrix);
    tmpColor.setHSL(0.3 + (idx % 5) * 0.025, 0.45, 0.34 + (idx % 3) * 0.05);
    cityTreeCanopies.setColorAt(idx, tmpColor);
  });
  cityTreeTrunks.instanceMatrix.needsUpdate = true;
  cityTreeCanopies.instanceMatrix.needsUpdate = true;
  if (cityTreeCanopies.instanceColor) cityTreeCanopies.instanceColor.needsUpdate = true;
  cityTreeTrunks.computeBoundingSphere();
  cityTreeCanopies.computeBoundingSphere();
  group.add(cityTreeTrunks, cityTreeCanopies);

  // 7. Streetlights (Poles + Emissive Bulbs turned on at dusk/night)
  const poleGeo = new THREE.CylinderGeometry(0.22, 0.32, 9.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.7,
  });
  const lampGeo = new THREE.SphereGeometry(0.85, 8, 6);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: new THREE.Color(0xfbbf24),
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });
  disposables.push(poleGeo, poleMat, lampGeo, lampMat);

  const lampCoords: Array<[number, number]> = [];
  for (const roadZ of [-612, -484, -356, -228]) {
    for (let lx = -360; lx <= 360; lx += 72) {
      lampCoords.push([lx, roadZ - 11]);
    }
  }
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], idx) => {
    dummy.position.set(lx, CITY_BASE_Y + 4.75, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, CITY_BASE_Y + 9.6, lz);
    dummy.updateMatrix();
    lamps.setMatrixAt(idx, dummy.matrix);
  });
  poles.instanceMatrix.needsUpdate = true;
  lamps.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  lamps.computeBoundingSphere();
  group.add(poles, lamps);

  // 8. Moving Vehicles on Avenues & Bridges (Cars, Buses, Headlights)
  const vehicleAgents: VehicleAgent[] = [];
  const vehColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xf8fafc, 0x6366f1];
  const avenueZs = [-676, -548, -420, -292, -164];
  const avenueXs = [-346, -218, -90, 38, 166, 294];

  for (let i = 0; i < 24; i++) {
    const isBus = i % 5 === 0;
    const az = avenueZs[i % avenueZs.length];
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    vehicleAgents.push({
      axis: 'x',
      lanePos: az + (dir === 1 ? 3.5 : -3.5),
      coord: -370 + ((i * 67) % 740),
      minCoord: -395,
      maxCoord: 395,
      speed: isBus ? 22 : 30 + (i % 4) * 5,
      dir,
      color: isBus ? 0xfacc15 : vehColors[i % vehColors.length],
      scaleX: isBus ? 9.5 : 4.8,
      scaleY: isBus ? 3.2 : 1.9,
      scaleZ: isBus ? 2.8 : 2.3,
    });
  }
  for (let i = 0; i < 20; i++) {
    const ax = avenueXs[i % avenueXs.length];
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    vehicleAgents.push({
      axis: 'z',
      lanePos: ax + (dir === 1 ? 3.5 : -3.5),
      coord: -730 + ((i * 73) % 620),
      minCoord: -745,
      maxCoord: -100,
      speed: 28 + (i % 5) * 4,
      dir,
      color: vehColors[(i + 2) % vehColors.length],
      scaleX: 2.3,
      scaleY: 1.9,
      scaleZ: 4.8,
    });
  }

  const carBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.45,
  });
  const carCabinMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.18,
    metalness: 0.85,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const headlightGeo = new THREE.SphereGeometry(0.65, 6, 4);
  disposables.push(carBodyMat, carCabinMat, headlightMat, headlightGeo);

  const carBodies = new THREE.InstancedMesh(
    unitBoxGeo,
    carBodyMat,
    vehicleAgents.length,
  );
  const carCabins = new THREE.InstancedMesh(
    unitBoxGeo,
    carCabinMat,
    vehicleAgents.length,
  );
  const carHeadlights = new THREE.InstancedMesh(
    headlightGeo,
    headlightMat,
    vehicleAgents.length,
  );
  carBodies.frustumCulled = false;
  carCabins.frustumCulled = false;
  carHeadlights.frustumCulled = false;

  vehicleAgents.forEach((v, idx) => {
    carBodies.setColorAt(idx, tmpColor.setHex(v.color));
  });
  if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;
  group.add(carBodies, carCabins, carHeadlights);

  // 9. Animated Diverse Walking Pedestrians along Sidewalks, Parks & Campus
  const pedestrians: PedestrianAgent[] = [];
  const skinTones = [0xf7d5b9, 0xe2b18b, 0xc68652, 0x8d5524, 0x5c3818];
  const shirtColors = [
    0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xec4899, 0xf8fafc, 0x14b8a6,
  ];
  const pantsColors = [0x1e293b, 0x334155, 0x475569, 0x3f2e21, 0x1d4ed8];
  const hairColors = [0x18181b, 0x451a03, 0x78350f, 0xd97706, 0x71717a];

  const walkingHubs: Array<[number, number, number, number]> = [
    [-40, -210, 48, 40], // Central Park plaza
    [175, -195, 45, 36], // University campus quad
    [80, -215, 32, 22], // Civic plaza sidewalks
    [-150, -205, 34, 24], // Cultural pavilion plaza
    [-120, -420, 95, 65], // Downtown promenade
    [220, -520, 75, 60], // Residential neighborhood streets
  ];

  for (let i = 0; i < 120; i++) {
    const hub = walkingHubs[i % walkingHubs.length];
    pedestrians.push({
      centerX: hub[0] + Math.sin(i * 1.7) * (hub[2] * 0.4),
      centerZ: hub[1] + Math.cos(i * 2.3) * (hub[3] * 0.4),
      radiusX: 8 + (i % 5) * 4.2,
      radiusZ: 7 + ((i * 3) % 5) * 3.8,
      phase: (i * 0.61) % (Math.PI * 2),
      speed: 0.35 + (i % 4) * 0.11,
      shirtColor: shirtColors[i % shirtColors.length],
      pantsColor: pantsColors[(i * 2) % pantsColors.length],
      skinColor: skinTones[i % skinTones.length],
      hairColor: hairColors[(i * 3) % hairColors.length],
      heightScale: 0.92 + (i % 5) * 0.045,
    });
  }

  const pedTorsoGeo = new THREE.BoxGeometry(0.95, 1.35, 0.55);
  const pedLegGeo = new THREE.BoxGeometry(0.75, 1.2, 0.48);
  const pedHeadGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const pedHairGeo = new THREE.SphereGeometry(0.44, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const pedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });
  disposables.push(pedTorsoGeo, pedLegGeo, pedHeadGeo, pedHairGeo, pedMat);

  const pedTorsos = new THREE.InstancedMesh(pedTorsoGeo, pedMat, pedestrians.length);
  const pedLegs = new THREE.InstancedMesh(pedLegGeo, pedMat, pedestrians.length);
  const pedHeads = new THREE.InstancedMesh(pedHeadGeo, pedMat, pedestrians.length);
  const pedHair = new THREE.InstancedMesh(pedHairGeo, pedMat, pedestrians.length);
  pedTorsos.frustumCulled = false;
  pedLegs.frustumCulled = false;
  pedHeads.frustumCulled = false;
  pedHair.frustumCulled = false;

  pedestrians.forEach((p, idx) => {
    pedTorsos.setColorAt(idx, tmpColor.setHex(p.shirtColor));
    pedLegs.setColorAt(idx, tmpColor.setHex(p.pantsColor));
    pedHeads.setColorAt(idx, tmpColor.setHex(p.skinColor));
    pedHair.setColorAt(idx, tmpColor.setHex(p.hairColor));
  });
  if (pedTorsos.instanceColor) pedTorsos.instanceColor.needsUpdate = true;
  if (pedLegs.instanceColor) pedLegs.instanceColor.needsUpdate = true;
  if (pedHeads.instanceColor) pedHeads.instanceColor.needsUpdate = true;
  if (pedHair.instanceColor) pedHair.instanceColor.needsUpdate = true;
  group.add(pedLegs, pedTorsos, pedHeads, pedHair);

  const update = (dt: number, timeSec: number, cityLightFactor: number) => {
    // Update night illumination cleanly (strictly zero during bright daylight)
    const emitLevel = cityLightFactor < 0.05 ? 0 : cityLightFactor;
    skyscraperMat.emissiveIntensity = emitLevel * 1.45;
    residentialMat.emissiveIntensity = emitLevel * 1.15;
    lampMat.emissiveIntensity = emitLevel * 2.2;
    const floodOn = cityLightFactor > 0.25;
    for (const bulb of stadiumFloodBulbs) {
      bulb.visible = floodOn;
    }
    carHeadlights.visible = cityLightFactor > 0.2;

    // Move vehicles smoothly along avenues
    for (let i = 0; i < vehicleAgents.length; i++) {
      const v = vehicleAgents[i];
      v.coord += v.speed * v.dir * dt;
      if (v.coord > v.maxCoord) v.coord = v.minCoord;
      if (v.coord < v.minCoord) v.coord = v.maxCoord;

      const wx = v.axis === 'x' ? v.coord : v.lanePos;
      const wz = v.axis === 'z' ? v.coord : v.lanePos;

      dummy.position.set(wx, CITY_BASE_Y + v.scaleY * 0.5, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(v.scaleX, v.scaleY, v.scaleZ);
      dummy.updateMatrix();
      carBodies.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx, CITY_BASE_Y + v.scaleY * 0.95, wz);
      dummy.scale.set(v.scaleX * 0.56, v.scaleY * 0.52, v.scaleZ * 0.8);
      dummy.updateMatrix();
      carCabins.setMatrixAt(i, dummy.matrix);

      const hlOffsetX = v.axis === 'x' ? v.dir * (v.scaleX * 0.52) : 0;
      const hlOffsetZ = v.axis === 'z' ? v.dir * (v.scaleZ * 0.52) : 0;
      dummy.position.set(wx + hlOffsetX, CITY_BASE_Y + 0.85, wz + hlOffsetZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carHeadlights.setMatrixAt(i, dummy.matrix);
    }
    carBodies.instanceMatrix.needsUpdate = true;
    carCabins.instanceMatrix.needsUpdate = true;
    if (carHeadlights.visible) {
      carHeadlights.instanceMatrix.needsUpdate = true;
    }

    // Animate walking pedestrians along sidewalk & plaza loops
    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];
      const ang = p.phase + timeSec * p.speed;
      const px = p.centerX + Math.cos(ang) * p.radiusX;
      const pz = p.centerZ + Math.sin(ang) * p.radiusZ;
      const heading = Math.atan2(-Math.sin(ang) * p.radiusX, Math.cos(ang) * p.radiusZ);
      const strideBob = Math.abs(Math.sin(ang * 8)) * 0.22;
      const s = p.heightScale;

      dummy.position.set(px, CITY_BASE_Y + 0.6 * s + strideBob * 0.4, pz);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      pedLegs.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, CITY_BASE_Y + 1.85 * s + strideBob, pz);
      dummy.rotation.set(0, heading, Math.sin(ang * 8) * 0.06);
      dummy.updateMatrix();
      pedTorsos.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, CITY_BASE_Y + 2.9 * s + strideBob, pz);
      dummy.rotation.set(0, heading, 0);
      dummy.updateMatrix();
      pedHeads.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, CITY_BASE_Y + 2.95 * s + strideBob, pz);
      dummy.updateMatrix();
      pedHair.setMatrixAt(i, dummy.matrix);
    }
    pedLegs.instanceMatrix.needsUpdate = true;
    pedTorsos.instanceMatrix.needsUpdate = true;
    pedHeads.instanceMatrix.needsUpdate = true;
    pedHair.instanceMatrix.needsUpdate = true;
  };

  // Run one initial tick so vehicles & pedestrians are placed before first render
  update(0.016, 0, 0);

  return {
    group,
    getCityElevationAt: computeCityGroundHeight,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
