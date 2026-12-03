import * as THREE from 'three';

export interface AlienWorld {
  group: THREE.Group;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

interface AlienSpireCluster {
  x: number;
  z: number;
  radius: number;
  height: number;
  seed: number;
}

const ALIEN_MOUNTAINS: AlienSpireCluster[] = [
  { x: -640, z: -560, radius: 260, height: 210, seed: 1.4 },
  { x: 660, z: -520, radius: 290, height: 245, seed: 2.8 },
  { x: -740, z: 420, radius: 270, height: 195, seed: 4.1 },
  { x: 680, z: 490, radius: 310, height: 230, seed: 5.7 },
  { x: 40, z: -980, radius: 360, height: 270, seed: 6.9 },
  { x: -960, z: -80, radius: 280, height: 225, seed: 8.2 },
  { x: 960, z: -40, radius: 285, height: 215, seed: 9.6 },
];

function riverCurveX(z: number): number {
  return Math.sin(z * 0.0045) * 185 + Math.cos(z * 0.0021) * 75;
}

export function computeAlienGroundHeight(x: number, z: number): number {
  // Flat salt-flat landing basin around (-360, 120)
  const flatDist = Math.hypot(x - -360, z - 120);
  if (flatDist < 115) {
    return 12;
  }

  // Horizon outpost terrace plateau around (0, -180)
  const platDist = Math.hypot(x - 0, z - -180);
  if (platDist < 120) {
    return 18;
  }

  // Bioluminescent river trench meandering north-south
  const rx = riverCurveX(z);
  const distToRiver = Math.abs(x - rx);
  let base =
    14 +
    Math.sin(x * 0.008) * Math.cos(z * 0.008) * 10 +
    Math.sin((x + z) * 0.015) * 4;

  if (distToRiver < 52) {
    const bankT = Math.max(0, (distToRiver - 22) / 30);
    base = 2 + (base - 2) * (bankT * bankT);
  }

  for (const m of ALIEN_MOUNTAINS) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d > m.radius) continue;
    const norm = Math.max(0, 1 - d / m.radius);
    const terrace = Math.floor(norm * 5) / 5;
    const h = 16 + (norm * 0.65 + terrace * 0.35) * m.height;
    if (h > base) base = h;
  }

  return base;
}

function createAlienSoilTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#23163b';
    ctx.fillRect(0, 0, 512, 512);

    // Bioluminescent mineral veins
    for (let i = 0; i < 160; i++) {
      const x = (((Math.sin(i * 19.7) * 43758.5) % 1) + 1) % 1 * 512;
      const y = (((Math.cos(i * 41.3) * 29431.2) % 1) + 1) % 1 * 512;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(45, 212, 191, 0.16)'
          : i % 3 === 1
            ? 'rgba(168, 85, 247, 0.18)'
            : 'rgba(15, 118, 110, 0.14)';
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + (i % 7) * 4, 8 + (i % 5) * 3, (i % 4) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

export function createAlienWorld(renderer: THREE.WebGLRenderer): AlienWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // 1. Alien Terrain Mesh
  const soilTex = createAlienSoilTexture();
  soilTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  disposables.push(soilTex);

  const terrainGeo = new THREE.PlaneGeometry(3400, 3400, 112, 112);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cValley = new THREE.Color(0x1f1438);
  const cRidge = new THREE.Color(0x4c1d95);
  const cPeak = new THREE.Color(0x2dd4bf);
  const cBasin = new THREE.Color(0x312e81);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = computeAlienGroundHeight(x, z);
    pos.setY(i, h);

    if (h < 6) {
      tmpColor.setHex(0x0d9488);
    } else if (Math.hypot(x - -360, z - 120) < 115) {
      tmpColor.copy(cBasin);
    } else if (h < 45) {
      tmpColor.copy(cValley).lerp(cRidge, (h - 6) / 39);
    } else {
      tmpColor.copy(cRidge).lerp(cPeak, Math.min(1, (h - 45) / 140));
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: soilTex,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.14,
    flatShading: true,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // 2. Glowing Bioluminescent River Plane
  const riverPts: THREE.Vector3[] = [];
  for (let z = -1500; z <= 1500; z += 75) {
    riverPts.push(new THREE.Vector3(riverCurveX(z), 4.8, z));
  }
  const riverCurve = new THREE.CatmullRomCurve3(riverPts);
  const riverGeo = new THREE.TubeGeometry(riverCurve, 84, 24, 6, false);
  riverGeo.scale(1, 0.12, 1);
  const riverMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.86,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  group.add(riverMesh);
  disposables.push(riverGeo, riverMat);

  // 3. Crystalline Hexagonal Alien Mountain Spires
  const crystalGeo = new THREE.CylinderGeometry(1.5, 9.5, 58, 6);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.58,
    emissive: 0x4c1d95,
    emissiveIntensity: 0.45,
    flatShading: true,
  });
  disposables.push(crystalGeo, crystalMat);

  const spirePositions: Array<{ x: number; y: number; z: number; sx: number; sy: number; tilt: number }> = [];
  for (let i = 0; i < 110; i++) {
    const m = ALIEN_MOUNTAINS[i % ALIEN_MOUNTAINS.length];
    const ang = (i * 2.39996) % (Math.PI * 2);
    const r = 15 + ((i * 29) % 100) / 100 * (m.radius * 0.75);
    const sx = m.x + Math.cos(ang) * r;
    const sz = m.z + Math.sin(ang) * r;
    const sy = computeAlienGroundHeight(sx, sz);
    spirePositions.push({
      x: sx,
      y: sy,
      z: sz,
      sx: 0.75 + (i % 4) * 0.35,
      sy: 0.7 + ((i * 3) % 5) * 0.35,
      tilt: ((i % 7) - 3) * 0.08,
    });
  }
  const spires = new THREE.InstancedMesh(crystalGeo, crystalMat, spirePositions.length);
  spirePositions.forEach((sp, idx) => {
    dummy.position.set(sp.x, sp.y + 18 * sp.sy, sp.z);
    dummy.rotation.set(sp.tilt, idx * 0.6, sp.tilt * 0.8);
    dummy.scale.set(sp.sx, sp.sy, sp.sx);
    dummy.updateMatrix();
    spires.setMatrixAt(idx, dummy.matrix);
    tmpColor.setHex(idx % 3 === 0 ? 0x2dd4bf : idx % 3 === 1 ? 0xa855f7 : 0x38bdf8);
    spires.setColorAt(idx, tmpColor);
  });
  spires.instanceMatrix.needsUpdate = true;
  if (spires.instanceColor) spires.instanceColor.needsUpdate = true;
  spires.computeBoundingSphere();
  group.add(spires);

  // 4. Unusual Alien Bioluminescent Mushroom Flora & Coral Fronds (InstancedMesh)
  const stalkGeo = new THREE.CylinderGeometry(0.7, 1.3, 14, 7);
  const capGeo = new THREE.SphereGeometry(5.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const stalkMat = new THREE.MeshStandardMaterial({
    color: 0x312e81,
    roughness: 0.75,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xec4899,
    emissiveIntensity: 0.55,
    roughness: 0.32,
  });
  disposables.push(stalkGeo, capGeo, stalkMat, capMat);

  const floraSpecs: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (let i = 0; i < 240; i++) {
    const ang = i * 2.39996;
    const rad = 135 + (i * 3.9);
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad - 120;
    if (Math.hypot(fx - -360, fz - 120) < 110) continue;
    if (Math.hypot(fx, fz + 180) < 110) continue;
    const fy = computeAlienGroundHeight(fx, fz);
    if (fy > 7 && fy < 85) {
      floraSpecs.push({ x: fx, y: fy, z: fz, s: 0.65 + (i % 5) * 0.24 });
    }
  }

  const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, floraSpecs.length);
  const caps = new THREE.InstancedMesh(capGeo, capMat, floraSpecs.length);
  floraSpecs.forEach((f, idx) => {
    dummy.position.set(f.x, f.y + 6.5 * f.s, f.z);
    dummy.rotation.set(0, idx * 0.9, 0);
    dummy.scale.set(f.s, f.s, f.s);
    dummy.updateMatrix();
    stalks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(f.x, f.y + 13.5 * f.s, f.z);
    dummy.scale.set(f.s * 1.1, f.s * 0.8, f.s * 1.1);
    dummy.updateMatrix();
    caps.setMatrixAt(idx, dummy.matrix);
    tmpColor.setHex(idx % 3 === 0 ? 0xf472b6 : idx % 3 === 1 ? 0x2dd4bf : 0xc084fc);
    caps.setColorAt(idx, tmpColor);
  });
  stalks.instanceMatrix.needsUpdate = true;
  caps.instanceMatrix.needsUpdate = true;
  if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
  stalks.computeBoundingSphere();
  caps.computeBoundingSphere();
  group.add(stalks, caps);

  // 5. Floating Alien Monoliths & Rotating Citadel Cores
  const monolithMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.72,
  });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const monolithGeo = new THREE.CylinderGeometry(8, 14, 52, 6);
  const coreGeo = new THREE.OctahedronGeometry(9.5, 0);
  disposables.push(monolithMat, coreMat, monolithGeo, coreGeo);

  const floatingCores: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const monolithCoords: Array<[number, number]> = [
    [-260, -290],
    [290, -260],
    [320, 220],
    [-210, 390],
  ];
  monolithCoords.forEach(([mx, mz], idx) => {
    const gy = computeAlienGroundHeight(mx, mz);
    const plinth = new THREE.Mesh(monolithGeo, monolithMat);
    plinth.position.set(mx, gy + 24, mz);
    group.add(plinth);

    const orb = new THREE.Mesh(coreGeo, coreMat);
    orb.position.set(mx, gy + 66, mz);
    group.add(orb);
    floatingCores.push({ mesh: orb, baseY: gy + 66, phase: idx * 1.3 });
  });

  const update = (_dt: number, timeSec: number) => {
    for (const c of floatingCores) {
      c.mesh.rotation.y = timeSec * 0.9 + c.phase;
      c.mesh.rotation.x = Math.sin(timeSec * 0.7 + c.phase) * 0.25;
      c.mesh.position.y = c.baseY + Math.sin(timeSec * 1.8 + c.phase) * 4.5;
    }
    riverMat.opacity = 0.78 + Math.sin(timeSec * 2.1) * 0.1;
  };

  return {
    group,
    getGroundHeightAt: computeAlienGroundHeight,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
