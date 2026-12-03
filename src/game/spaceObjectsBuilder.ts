import * as THREE from 'three';

export interface SpaceObjectsWorld {
  group: THREE.Group;
  update: (dt: number, timeSec: number, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

function createNebulaTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.45, midHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface AsteroidSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

export function createSpaceObjects(
  _renderer: THREE.WebGLRenderer,
): SpaceObjectsWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const dummy = new THREE.Object3D();

  // 1. Multi-layered Volumetric Nebulae Clouds
  const nebulaGroup = new THREE.Group();
  const nebTex1 = createNebulaTexture('rgba(192,132,252,0.52)', 'rgba(91,33,182,0.22)');
  const nebTex2 = createNebulaTexture('rgba(56,189,248,0.48)', 'rgba(14,116,144,0.2)');
  const nebTex3 = createNebulaTexture('rgba(251,146,60,0.42)', 'rgba(154,52,18,0.16)');
  disposables.push(nebTex1, nebTex2, nebTex3);

  const nebPlaneGeo = new THREE.PlaneGeometry(1800, 1200);
  disposables.push(nebPlaneGeo);
  const nebSpecs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    tex: THREE.CanvasTexture;
    scale: number;
  }> = [
    { pos: [-1600, 420, -2500], rot: [0.1, 0.4, 0.2], tex: nebTex1, scale: 1.5 },
    { pos: [1750, 320, -2400], rot: [-0.1, -0.5, -0.3], tex: nebTex2, scale: 1.4 },
    { pos: [120, 680, -3100], rot: [0.25, 0.05, 0.4], tex: nebTex3, scale: 1.7 },
    { pos: [-1900, -180, -1400], rot: [0, 0.9, 0.1], tex: nebTex2, scale: 1.2 },
    { pos: [1850, 220, -1100], rot: [0, -0.95, -0.2], tex: nebTex1, scale: 1.25 },
  ];

  nebSpecs.forEach((n) => {
    const mat = new THREE.MeshBasicMaterial({
      map: n.tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const mesh = new THREE.Mesh(nebPlaneGeo, mat);
    mesh.position.set(n.pos[0], n.pos[1], n.pos[2]);
    mesh.rotation.set(n.rot[0], n.rot[1], n.rot[2]);
    mesh.scale.setScalar(n.scale);
    nebulaGroup.add(mesh);
    disposables.push(mat);
  });
  group.add(nebulaGroup);

  // 2. Tumbling Asteroid Belt Field (InstancedMesh)
  const asteroidGeo = new THREE.DodecahedronGeometry(6.5, 1);
  const aPos = asteroidGeo.attributes.position;
  for (let i = 0; i < aPos.count; i++) {
    const n = 0.78 + 0.35 * Math.sin(i * 4.3);
    aPos.setXYZ(i, aPos.getX(i) * n, aPos.getY(i) * (n * 0.84), aPos.getZ(i) * n);
  }
  asteroidGeo.computeVertexNormals();
  const asteroidMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.18,
    flatShading: true,
  });
  disposables.push(asteroidGeo, asteroidMat);

  const asteroids: AsteroidSpec[] = [];
  for (let i = 0; i < 140; i++) {
    const ang = i * 2.39996;
    const rad = 260 + (i % 18) * 78;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad - 260;
    // Keep clear corridor around Orbital Dock Alpha (0, 150, -160) & Space Station
    if (Math.hypot(x, z + 160) < 145) continue;
    asteroids.push({
      x,
      y: 120 + ((i % 9) - 4) * 32,
      z,
      scale: 0.55 + (i % 6) * 0.42,
      rotSpeedX: 0.15 + (i % 4) * 0.12,
      rotSpeedY: 0.2 + ((i * 3) % 5) * 0.11,
    });
  }

  const asteroidMesh = new THREE.InstancedMesh(
    asteroidGeo,
    asteroidMat,
    asteroids.length,
  );
  const tmpColor = new THREE.Color();
  asteroids.forEach((a, idx) => {
    tmpColor.setHex(idx % 3 === 0 ? 0x64748b : idx % 3 === 1 ? 0x78716c : 0x475569);
    asteroidMesh.setColorAt(idx, tmpColor);
  });
  if (asteroidMesh.instanceColor) asteroidMesh.instanceColor.needsUpdate = true;
  asteroidMesh.frustumCulled = false;
  group.add(asteroidMesh);

  // 3. Rotating Orbital Space Station (x: -240, y: 205, z: -420)
  const stationGroup = new THREE.Group();
  stationGroup.position.set(-240, 205, -420);
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.72,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.2,
    metalness: 0.85,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  disposables.push(hullMat, solarMat, beaconMat);

  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.78,
  });
  disposables.push(trimDarkMat);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(8, 12, 110, 12), hullMat);
  const spireRingTop = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 10, 12), trimDarkMat);
  spireRingTop.position.y = 28;
  const spireRingBot = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 12, 12), trimDarkMat);
  spireRingBot.position.y = -24;
  stationGroup.add(spire, spireRingTop, spireRingBot);

  const habRing = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(48, 6.2, 10, 28), trimDarkMat);
  torus.rotation.x = Math.PI / 2;
  habRing.add(torus);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(96, 3.6, 3.6), hullMat);
    spoke.rotation.y = (i * Math.PI) / 4;
    habRing.add(spoke);
    const pod = new THREE.Mesh(new THREE.BoxGeometry(10, 9, 14), hullMat);
    const ang = (i * Math.PI) / 2;
    pod.position.set(Math.cos(ang) * 48, 0, Math.sin(ang) * 48);
    pod.rotation.y = -ang;
    habRing.add(pod);
  }
  stationGroup.add(habRing);

  const solarWing = new THREE.Mesh(new THREE.BoxGeometry(144, 1.2, 22), solarMat);
  solarWing.position.y = 32;
  stationGroup.add(solarWing);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(4.5, 10, 10), beaconMat);
  beacon.position.y = 60;
  stationGroup.add(beacon);
  group.add(stationGroup);

  // 4. Two Colossal Alien Motherships hovering along outer orbital flank
  const mothershipMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b4b,
    roughness: 0.34,
    metalness: 0.78,
  });
  const mothershipArmorMat = new THREE.MeshStandardMaterial({
    color: 0x312e81,
    roughness: 0.42,
    metalness: 0.7,
  });
  const mothershipGlow = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
  const mothershipGold = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  disposables.push(mothershipMat, mothershipArmorMat, mothershipGlow, mothershipGold);

  const mothershipRings: THREE.Group[] = [];
  const buildMothership = (mx: number, my: number, mz: number, yaw: number) => {
    const ms = new THREE.Group();
    ms.position.set(mx, my, mz);
    ms.rotation.y = yaw;

    // Tapered hexagonal warship spine
    const hullGeo = new THREE.CylinderGeometry(24, 38, 195, 6);
    hullGeo.rotateX(Math.PI / 2);
    hullGeo.scale(1.3, 0.46, 1);
    const hull = new THREE.Mesh(hullGeo, mothershipMat);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 65), mothershipArmorMat);
    bridge.position.set(0, 14, 18);

    const prow = new THREE.Mesh(
      new THREE.ConeGeometry(30, 78, 6).rotateX(-Math.PI / 2),
      mothershipArmorMat,
    );
    prow.scale.set(1.25, 0.48, 1);
    prow.position.z = -132;

    // Swept flank wings
    const wingGeo = new THREE.BoxGeometry(118, 6, 48);
    const wings = new THREE.Mesh(wingGeo, mothershipArmorMat);
    wings.position.set(0, -2, 24);
    ms.add(hull, bridge, prow, wings);

    // Tilted sleek propulsion halo ring
    const ringPivot = new THREE.Group();
    ringPivot.rotation.x = 0.24;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(54, 2.2, 8, 32), mothershipGlow);
    ringPivot.add(ring);
    ms.add(ringPivot);
    mothershipRings.push(ringPivot);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(14, 1), mothershipGold);
    core.position.set(0, 12, -28);
    ms.add(core);
    group.add(ms);
  };

  buildMothership(380, 265, -720, -0.35);
  buildMothership(-520, 290, -860, 0.42);

  const update = (_dt: number, timeSec: number, playerPos: THREE.Vector3) => {
    nebulaGroup.position.set(playerPos.x * 0.45, playerPos.y * 0.35, playerPos.z * 0.45);
    habRing.rotation.y = timeSec * 0.28;
    for (let i = 0; i < mothershipRings.length; i++) {
      mothershipRings[i].rotation.z = timeSec * (i === 0 ? 0.35 : -0.35);
    }

    for (let i = 0; i < asteroids.length; i++) {
      const a = asteroids[i];
      dummy.position.set(a.x, a.y, a.z);
      dummy.rotation.set(timeSec * a.rotSpeedX, timeSec * a.rotSpeedY, i * 0.4);
      dummy.scale.setScalar(a.scale);
      dummy.updateMatrix();
      asteroidMesh.setMatrixAt(i, dummy.matrix);
    }
    asteroidMesh.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
