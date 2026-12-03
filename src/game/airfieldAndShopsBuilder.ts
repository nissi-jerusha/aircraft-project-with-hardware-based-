import * as THREE from 'three';
import type { ShopType, WorldId } from './types';
import type { ShopNodeSpec, WalkColliderBox } from './landingAndEconomyMath';

export interface AirfieldAndShopsRig {
  earthGroup: THREE.Group;
  alienGroup: THREE.Group;
  spaceGroup: THREE.Group;
  getShopNodes: (worldId: WorldId) => ShopNodeSpec[];
  getColliders: (worldId: WorldId) => WalkColliderBox[];
  update: (dt: number, timeSec: number, worldId: WorldId, nightFactor: number) => void;
  dispose: () => void;
}

interface AnimatedWalker {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  mode: 'keeper' | 'crew' | 'customer';
  originX: number;
  originZ: number;
  radius: number;
  phase: number;
  speed: number;
}

interface MovingShuttle {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  lane: number;
  coord: number;
  minC: number;
  maxC: number;
  speed: number;
  dir: 1 | -1;
}

function createSignCanvasTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 62, 468);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px monospace';
    ctx.fillText(subtitle, 256, 100, 468);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRunwaySurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#272c35';
    ctx.fillRect(0, 0, 256, 512);

    // Edge stripes
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 0, 6, 512);
    ctx.fillRect(240, 0, 6, 512);

    // Threshold piano keys
    for (let x = 28; x <= 212; x += 28) {
      if (Math.abs(x - 122) < 18) continue;
      ctx.fillRect(x, 18, 16, 46);
      ctx.fillRect(x, 448, 16, 46);
    }

    // Centerline dashes
    ctx.fillStyle = '#fbbf24';
    for (let y = 85; y < 425; y += 44) {
      ctx.fillRect(124, y, 8, 24);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createAirfieldAndShops(
  renderer: THREE.WebGLRenderer,
): AirfieldAndShopsRig {
  const earthGroup = new THREE.Group();
  const alienGroup = new THREE.Group();
  const spaceGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const shopNodesByWorld: Record<WorldId, ShopNodeSpec[]> = {
    earth: [],
    alien: [],
    space: [],
  };
  const collidersByWorld: Record<WorldId, WalkColliderBox[]> = {
    earth: [],
    alien: [],
    space: [],
  };
  const walkersByWorld: Record<WorldId, AnimatedWalker[]> = {
    earth: [],
    alien: [],
    space: [],
  };
  const shuttles: MovingShuttle[] = [];
  const streetBulbs: THREE.MeshBasicMaterial[] = [];

  // Shared materials
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.86,
    metalness: 0.08,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.8,
    metalness: 0.1,
  });
  const grassFieldMat = new THREE.MeshStandardMaterial({
    color: 0x3b7d44,
    roughness: 0.92,
    metalness: 0.02,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.14,
    metalness: 0.65,
    emissive: 0x0284c7,
    emissiveIntensity: 0.3,
  });
  const woodCounterMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.7,
    metalness: 0.06,
  });
  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.48,
    metalness: 0.35,
  });
  const runwayTex = createRunwaySurfaceTexture();
  runwayTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const runwayMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: runwayTex,
    roughness: 0.78,
    metalness: 0.08,
  });
  const platMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.68,
  });
  const glowCyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const glowAmberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  disposables.push(
    asphaltMat,
    concreteMat,
    grassFieldMat,
    glassMat,
    woodCounterMat,
    shelfMat,
    runwayTex,
    runwayMat,
    platMat,
    glowCyanMat,
    glowAmberMat,
  );

  const spawnWalker = (
    targetGroup: THREE.Group,
    worldId: WorldId,
    x: number,
    y: number,
    z: number,
    shirtHex: number,
    pantsHex: number,
    mode: 'keeper' | 'crew' | 'customer',
    radius = 0,
    phase = 0,
  ) => {
    const walker = new THREE.Group();
    walker.position.set(x, y, z);

    const torsoMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.8 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.75 });
    const hatMat = new THREE.MeshStandardMaterial({
      color: mode === 'crew' ? 0xfacc15 : mode === 'keeper' ? 0xf8fafc : 0x334155,
      roughness: 0.5,
    });
    disposables.push(torsoMat, legMat, headMat, hatMat);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.34), torsoMat);
    torso.position.y = 1.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), headMat);
    head.position.y = 2.08;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.14, 8), hatMat);
    cap.position.y = 2.26;

    const legGeo = new THREE.BoxGeometry(0.24, 0.88, 0.24);
    const armGeo = new THREE.BoxGeometry(0.18, 0.68, 0.18);
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.16, 0.44, 0);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.16, 0.44, 0);
    const leftArm = new THREE.Mesh(armGeo, torsoMat);
    leftArm.position.set(-0.42, 1.4, 0);
    const rightArm = new THREE.Mesh(armGeo, torsoMat);
    rightArm.position.set(0.42, 1.4, 0);

    walker.add(torso, head, cap, leftLeg, rightLeg, leftArm, rightArm);
    targetGroup.add(walker);

    walkersByWorld[worldId].push({
      root: walker,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      mode,
      originX: x,
      originZ: z,
      radius,
      phase,
      speed: mode === 'customer' ? 0.55 : mode === 'crew' ? 0.7 : 0,
    });
  };

  const buildShopBuilding = (opts: {
    targetGroup: THREE.Group;
    worldId: WorldId;
    id: string;
    name: string;
    type: ShopType;
    keeperName: string;
    x: number;
    y: number;
    z: number;
    rotY: number;
    wallColor: number;
    awningColor: number;
    signBg: string;
    signAccent: string;
    signSub: string;
  }) => {
    const b = new THREE.Group();
    b.position.set(opts.x, opts.y, opts.z);
    b.rotation.y = opts.rotY;

    const wallMat = new THREE.MeshStandardMaterial({
      color: opts.wallColor,
      roughness: 0.62,
      metalness: 0.18,
    });
    const awningMat = new THREE.MeshStandardMaterial({
      color: opts.awningColor,
      roughness: 0.42,
      metalness: 0.28,
    });
    const signTex = createSignCanvasTexture(
      opts.name.toUpperCase(),
      opts.signSub,
      opts.signBg,
      opts.signAccent,
    );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    disposables.push(wallMat, awningMat, signTex, signMat);

    // Main shop walls (left, right, back, roof) with open storefront facing +Z local
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.2, 1.2), wallMat);
    backWall.position.set(0, 3.6, -5.4);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.2, 12), wallMat);
    leftWall.position.set(-7.4, 3.6, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.2, 12), wallMat);
    rightWall.position.set(7.4, 3.6, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(17.6, 1.2, 14), awningMat);
    roof.position.set(0, 7.6, 0.5);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 12), concreteMat);
    floor.position.set(0, 0.15, 0);

    // Glass display windows & framed doorway
    const glassL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 0.25), glassMat);
    glassL.position.set(-4.3, 2.5, 5.6);
    const glassR = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 0.25), glassMat);
    glassR.position.set(4.3, 2.5, 5.6);
    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.0, 0.5), wallMat);
    doorHeader.position.set(0, 5.8, 5.6);

    // Interior counter, shelves & interior lighting bulb
    const counter = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.6, 1.8), woodCounterMat);
    counter.position.set(0, 0.9, -1.6);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.0, 0.9), shelfMat);
    shelf.position.set(0, 2.5, -4.3);
    const interiorGlow = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.25, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    );
    interiorGlow.position.set(0, 6.7, 0);

    // Crisp signboard above awning
    const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 3.4), signMat);
    signBoard.position.set(0, 9.5, 6.8);

    b.add(
      backWall,
      leftWall,
      rightWall,
      roof,
      floor,
      glassL,
      glassR,
      doorHeader,
      counter,
      shelf,
      interiorGlow,
      signBoard,
    );

    // Fuel pumps if Petrol/Fuel Station
    if (opts.type === 'fuel') {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(18, 0.8, 10), awningMat);
      canopy.position.set(0, 6.8, 12);
      b.add(canopy);
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5 });
      const pumpMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
      disposables.push(pillarMat, pumpMat);
      for (const px of [-6.5, 6.5]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 6.8, 8), pillarMat);
        pil.position.set(px, 3.4, 12);
        b.add(pil);
      }
      for (const px of [-2.8, 2.8]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.1, 1.3), pumpMat);
        pump.position.set(px, 1.6, 12);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 0.1), glowCyanMat);
        screen.position.set(px, 2.35, 12.68);
        b.add(pump, screen);
      }
    }

    // Service gantry bay if Aircraft Service Station
    if (opts.type === 'service') {
      const toolMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 });
      disposables.push(toolMat);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 1.6), toolMat);
      rack.position.set(5.5, 1.2, 8.2);
      b.add(rack);
    }

    opts.targetGroup.add(b);

    // World-space collider for building footprint + interaction anchor right in front of door
    const cos = Math.cos(opts.rotY);
    const sin = Math.sin(opts.rotY);
    const frontX = opts.x + sin * 8.2;
    const frontZ = opts.z + cos * 8.2;
    const keeperX = opts.x + sin * 2.2;
    const keeperZ = opts.z + cos * 2.2;

    const halfW = Math.abs(cos) * 8.4 + Math.abs(sin) * 6.5;
    const halfD = Math.abs(sin) * 8.4 + Math.abs(cos) * 6.5;
    collidersByWorld[opts.worldId].push({
      minX: opts.x - halfW,
      maxX: opts.x + halfW,
      minZ: opts.z - halfD,
      maxZ: opts.z + halfD,
      yMin: opts.y - 1,
      yMax: opts.y + 10,
    });

    shopNodesByWorld[opts.worldId].push({
      id: opts.id,
      worldId: opts.worldId,
      name: opts.name,
      type: opts.type,
      keeperName: opts.keeperName,
      x: frontX,
      y: opts.y,
      z: frontZ,
      interactRadius: opts.type === 'fuel' ? 16.5 : 11.5,
    });

    // Animated shopkeeper behind counter
    spawnWalker(
      opts.targetGroup,
      opts.worldId,
      keeperX,
      opts.y + 0.15,
      keeperZ,
      opts.type === 'fuel' ? 0xef4444 : opts.type === 'service' ? 0x0284c7 : 0x10b981,
      0x1e293b,
      'keeper',
      0,
      opts.x * 0.1,
    );
  };

  const buildParkedCar = (
    targetGroup: THREE.Group,
    worldId: WorldId,
    x: number,
    y: number,
    z: number,
    rotY: number,
    colorHex: number,
  ) => {
    const car = new THREE.Group();
    car.position.set(x, y, z);
    car.rotation.y = rotY;
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.45 });
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.8 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 });
    disposables.push(bodyMat, cabMat, tireMat);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 5.4), bodyMat);
    chassis.position.y = 0.78;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 2.7), cabMat);
    cabin.position.set(0, 1.65, -0.2);
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.36, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-1.25, -1.65],
      [1.25, -1.65],
      [-1.25, 1.65],
      [1.25, 1.65],
    ]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.45, wz);
      car.add(w);
    }
    car.add(chassis, cabin);
    targetGroup.add(car);

    collidersByWorld[worldId].push({
      minX: x - 2.4,
      maxX: x + 2.4,
      minZ: z - 2.8,
      maxZ: z + 2.8,
      yMin: y - 1,
      yMax: y + 3,
    });
  };

  // =========================================================================
  // 1. EARTH: Skybay International Airport, Open Field, West Strip & Skyport
  // =========================================================================
  const earthDeck = new THREE.Mesh(new THREE.BoxGeometry(505, 18, 320), concreteMat);
  earthDeck.position.set(2.5, 5, 80);
  earthDeck.receiveShadow = true;
  earthGroup.add(earthDeck);

  // Open grassy field landing zone on west side (x=-185, z=95)
  const openFieldMesh = new THREE.Mesh(new THREE.BoxGeometry(108, 0.4, 182), grassFieldMat);
  openFieldMesh.position.set(-185, 14.2, 95);
  openFieldMesh.receiveShadow = true;
  earthGroup.add(openFieldMesh);

  // Main Paved Airport Runway (x=20, z=85)
  const runwayMesh = new THREE.Mesh(new THREE.BoxGeometry(72, 0.45, 272), runwayMat);
  runwayMesh.position.set(20, 14.25, 85);
  runwayMesh.receiveShadow = true;
  earthGroup.add(runwayMesh);

  // Airport Control Tower (x=82, z=-34)
  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(16, 30, 16), concreteMat);
  towerBase.position.set(82, 14 + 15, -34);
  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(11, 8, 9, 8), glassMat);
  towerCab.position.set(82, 14 + 34, -34);
  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(12, 5, 8), platMat);
  towerRoof.position.set(82, 14 + 41, -34);
  earthGroup.add(towerBase, towerCab, towerRoof);
  collidersByWorld.earth.push({
    minX: 72,
    maxX: 92,
    minZ: -44,
    maxZ: -24,
    yMin: 13,
    yMax: 55,
  });

  // Sidewalk Promenade & Road Strip right alongside East Runway Apron
  const roadSlab = new THREE.Mesh(new THREE.BoxGeometry(16, 0.25, 250), asphaltMat);
  roadSlab.position.set(80, 14.15, 85);
  earthGroup.add(roadSlab);

  // Interactive Airport Shops along East Terminal Promenade (facing -X toward runway!)
  buildShopBuilding({
    targetGroup: earthGroup,
    worldId: 'earth',
    id: 'earth-fuel-1',
    name: 'Skybay Petrol & Jet Fuel',
    type: 'fuel',
    keeperName: 'Chief Refueler Mara',
    x: 118,
    y: 14,
    z: 148,
    rotY: -Math.PI / 2,
    wallColor: 0xe2e8f0,
    awningColor: 0xdc2626,
    signBg: '#7f1d1d',
    signAccent: '#fde047',
    signSub: 'AIRCRAFT FUEL · REFUELING SERVICE',
  });

  buildShopBuilding({
    targetGroup: earthGroup,
    worldId: 'earth',
    id: 'earth-service-1',
    name: 'Apex Aircraft Service',
    type: 'service',
    keeperName: 'Lead Mechanic Cole',
    x: 118,
    y: 14,
    z: 92,
    rotY: -Math.PI / 2,
    wallColor: 0xcbd5e1,
    awningColor: 0x0284c7,
    signBg: '#0c4a6e',
    signAccent: '#38bdf8',
    signSub: 'REPAIRS · HEALTH · AMMO REFILL',
  });

  buildShopBuilding({
    targetGroup: earthGroup,
    worldId: 'earth',
    id: 'earth-snack-1',
    name: 'Runway Snack Shop',
    type: 'snack',
    keeperName: 'Chef Lin',
    x: 118,
    y: 14,
    z: 36,
    rotY: -Math.PI / 2,
    wallColor: 0xfef3c7,
    awningColor: 0xd97706,
    signBg: '#78350f',
    signAccent: '#fbbf24',
    signSub: 'BURGERS · SANDWICHES · DRINKS',
  });

  buildShopBuilding({
    targetGroup: earthGroup,
    worldId: 'earth',
    id: 'earth-conv-1',
    name: 'Terminal Convenience Store',
    type: 'convenience',
    keeperName: 'Clerk Nia',
    x: 118,
    y: 14,
    z: -20,
    rotY: -Math.PI / 2,
    wallColor: 0xd1fae5,
    awningColor: 0x059669,
    signBg: '#064e3b',
    signAccent: '#34d399',
    signSub: '24/7 RATIONS · WATER · SUPPLIES',
  });

  // Airport Streetlights & Trees
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
  disposables.push(poleMat, trunkMat, leafMat);

  for (let lz = -35; lz <= 185; lz += 44) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 8, 6), poleMat);
    pole.position.set(68, 18, lz);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    streetBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), bulbMat);
    bulb.position.set(68, 22.2, lz);
    earthGroup.add(pole, bulb);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 4.5, 6), trunkMat);
    trunk.position.set(96, 16.25, lz + 14);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(3.1, 1), leafMat);
    crown.position.set(96, 19.8, lz + 14);
    earthGroup.add(trunk, crown);
  }

  // Parked vehicles + Moving Airport Shuttle + Crew/Customers
  buildParkedCar(earthGroup, 'earth', 71, 14, 118, 0, 0x3b82f6);
  buildParkedCar(earthGroup, 'earth', 71, 14, 62, 0.15, 0xf59e0b);
  buildParkedCar(earthGroup, 'earth', 71, 14, 8, -0.1, 0xef4444);

  spawnWalker(earthGroup, 'earth', 64, 14, 110, 0xfacc15, 0x1e293b, 'crew', 10, 0.4);
  spawnWalker(earthGroup, 'earth', 64, 14, 30, 0xfacc15, 0x1e293b, 'crew', 9, 2.2);
  spawnWalker(earthGroup, 'earth', 98, 14, 42, 0x6366f1, 0x334155, 'customer', 8, 1.1);
  spawnWalker(earthGroup, 'earth', 98, 14, -12, 0xec4899, 0x334155, 'customer', 9, 3.8);

  // Moving Airport Shuttle Bus on airport road (x=80)
  const shuttle = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 7.6), glowAmberMat);
  sBody.position.y = 1.4;
  shuttle.add(sBody);
  earthGroup.add(shuttle);
  shuttles.push({
    mesh: shuttle,
    axis: 'z',
    lane: 80,
    coord: 10,
    minC: -35,
    maxC: 195,
    speed: 14,
    dir: 1,
  });

  // Earth West Coastal Airstrip Deck (-440, 14, 120) + Small Outpost
  const westDeck = new THREE.Mesh(new THREE.BoxGeometry(150, 18, 220), concreteMat);
  westDeck.position.set(-440, 5, 120);
  earthGroup.add(westDeck);
  const westRunway = new THREE.Mesh(new THREE.BoxGeometry(46, 0.45, 192), runwayMat);
  westRunway.position.set(-440, 14.25, 120);
  earthGroup.add(westRunway);

  buildShopBuilding({
    targetGroup: earthGroup,
    worldId: 'earth',
    id: 'earth-west-fuel',
    name: 'West Isle Fuel & Snacks',
    type: 'fuel',
    keeperName: 'Outpost Attendant Kai',
    x: -386,
    y: 14,
    z: 120,
    rotY: -Math.PI / 2,
    wallColor: 0xf1f5f9,
    awningColor: 0x0ea5e9,
    signBg: '#0f172a',
    signAccent: '#38bdf8',
    signSub: 'COASTAL FUEL · AIRFIELD SERVICES',
  });

  // Earth Futuristic Skyport Platform (x=0, y=68, z=-875)
  const buildFuturisticPlatform = (
    targetGroup: THREE.Group,
    worldId: WorldId,
    x: number,
    y: number,
    z: number,
    radius: number,
    prefix: string,
  ) => {
    const plat = new THREE.Group();
    plat.position.set(x, y, z);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.82, 4, 8), platMat);
    deck.position.y = -2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 1, 0.9, 8, 24), glowCyanMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.25;
    const padRing = new THREE.Mesh(new THREE.RingGeometry(18, 21, 24), glowAmberMat);
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.2;
    plat.add(deck, rim, padRing);
    targetGroup.add(plat);

    buildShopBuilding({
      targetGroup,
      worldId,
      id: `${prefix}-fuel`,
      name: 'Plasma Fuel Station',
      type: 'fuel',
      keeperName: 'Tech Unit Vega',
      x: x + radius * 0.56,
      y,
      z: z - 16,
      rotY: -Math.PI / 2,
      wallColor: 0x334155,
      awningColor: 0x06b6d4,
      signBg: '#083344',
      signAccent: '#22d3ee',
      signSub: 'FUEL STATION · FULL TANK SERVICE',
    });

    buildShopBuilding({
      targetGroup,
      worldId,
      id: `${prefix}-service`,
      name: 'Skyport Service & Cafe',
      type: 'service',
      keeperName: 'Engineer Zara',
      x: x + radius * 0.56,
      y,
      z: z + 16,
      rotY: -Math.PI / 2,
      wallColor: 0x1e293b,
      awningColor: 0xf59e0b,
      signBg: '#451a03',
      signAccent: '#fbbf24',
      signSub: 'REPAIRS · HEALTH · AMMO REFILL',
    });

    buildShopBuilding({
      targetGroup,
      worldId,
      id: `${prefix}-snack`,
      name: 'Orbital Snack Lounge',
      type: 'snack',
      keeperName: 'Chef Orion',
      x: x - radius * 0.56,
      y,
      z,
      rotY: Math.PI / 2,
      wallColor: 0x312e81,
      awningColor: 0xa855f7,
      signBg: '#3b0764',
      signAccent: '#e879f9',
      signSub: 'SANDWICH · BURGER · WATER · JUICE',
    });

    spawnWalker(targetGroup, worldId, x - 14, y, z + 20, 0x22d3ee, 0x0f172a, 'crew', 10, 0.7);
  };

  buildFuturisticPlatform(earthGroup, 'earth', 0, 68, -875, 58, 'skyport');

  // =========================================================================
  // 2. ALIEN PLANET: Xylar Horizon Futuristic Platform & Salt Flat Markers
  // =========================================================================
  buildFuturisticPlatform(alienGroup, 'alien', 0, 22, -180, 64, 'xylar');
  const saltStrip = new THREE.Mesh(new THREE.BoxGeometry(110, 0.4, 175), asphaltMat);
  saltStrip.position.set(-360, 12.15, 120);
  alienGroup.add(saltStrip);

  // =========================================================================
  // 3. OUTER SPACE: Orbital Dock Alpha Platform & Research Deck Bravo
  // =========================================================================
  buildFuturisticPlatform(spaceGroup, 'space', 0, 150, -160, 65, 'orbital');
  const deckBravo = new THREE.Mesh(new THREE.BoxGeometry(72, 4, 176), platMat);
  deckBravo.position.set(280, 160, -420);
  const deckBravoRunway = new THREE.Mesh(new THREE.BoxGeometry(62, 0.4, 166), runwayMat);
  deckBravoRunway.position.set(280, 162.2, -420);
  spaceGroup.add(deckBravo, deckBravoRunway);

  const update = (dt: number, timeSec: number, worldId: WorldId, nightFactor: number) => {
    for (const mat of streetBulbs) {
      mat.color.setHex(nightFactor > 0.25 ? 0xfef08a : 0xcbd5e1);
    }

    if (worldId === 'earth') {
      for (const s of shuttles) {
        s.coord += s.speed * s.dir * dt;
        if (s.coord > s.maxC) s.dir = -1;
        if (s.coord < s.minC) s.dir = 1;
        s.mesh.position.set(s.lane, 14.1, s.coord);
      }
    }

    const walkers = walkersByWorld[worldId];
    for (const w of walkers) {
      if (w.mode === 'keeper') {
        w.rightArm.rotation.x = -0.35 + Math.sin(timeSec * 3.2 + w.phase) * 0.22;
      } else {
        const ang = w.phase + timeSec * w.speed;
        const nx = w.originX + Math.cos(ang) * w.radius;
        const nz = w.originZ + Math.sin(ang) * w.radius;
        const heading = Math.atan2(-Math.sin(ang), Math.cos(ang));
        w.root.position.set(nx, w.root.position.y, nz);
        w.root.rotation.y = heading;
        const swing = Math.sin(ang * 9) * 0.55;
        w.leftLeg.rotation.x = swing;
        w.rightLeg.rotation.x = -swing;
        w.leftArm.rotation.x = -swing * 0.7;
        w.rightArm.rotation.x = swing * 0.7;
      }
    }
  };

  return {
    earthGroup,
    alienGroup,
    spaceGroup,
    getShopNodes: (worldId) => shopNodesByWorld[worldId],
    getColliders: (worldId) => collidersByWorld[worldId],
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
