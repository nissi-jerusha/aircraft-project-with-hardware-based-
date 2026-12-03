import * as THREE from 'three';
import type { EnemyArchetype } from './types';

export interface AlienAircraftRig {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  flashMaterials: THREE.MeshStandardMaterial[];
  exhaustColor: number;
}

/**
 * Builds 4 distinct articulated 3D sci-fi alien craft oriented along -Z (forward),
 * each driven by real THREE.AnimationClip tracks via THREE.AnimationMixer.
 */
export function createAlienCraft(archetype: EnemyArchetype): AlienAircraftRig {
  if (archetype === 'scout') return buildAlienScout();
  if (archetype === 'interceptor') return buildAlienInterceptor();
  if (archetype === 'heavy') return buildHeavyAlienFighter();
  return buildAlienDrone();
}

function buildAlienScout(): AlienAircraftRig {
  const group = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.3,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.48,
    metalness: 0.46,
  });
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0xa855f7,
    emissive: 0x581c87,
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.22,
    clearcoat: 1.0,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });

  // Curved saucer-dart main hull
  const discGeo = new THREE.CylinderGeometry(2.3, 3.0, 0.85, 16);
  discGeo.scale(1.25, 0.72, 1.15);
  const disc = new THREE.Mesh(discGeo, shellMat);
  disc.castShadow = true;
  group.add(disc);

  // Translucent bio-dome canopy
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    domeMat,
  );
  dome.position.set(0, 0.2, -0.35);
  group.add(dome);

  // Rotating dorsal sensor ring
  const sensorRing = new THREE.Group();
  sensorRing.name = 'sensorRing';
  sensorRing.position.set(0, 0.42, 0.25);
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 8, 20), glowMat);
  ringMesh.rotation.x = Math.PI / 2;
  sensorRing.add(ringMesh);
  for (let i = 0; i < 3; i++) {
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), trimMat);
    const a = (i / 3) * Math.PI * 2;
    node.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45);
    sensorRing.add(node);
  }
  group.add(sensorRing);

  // Articulated forward pincer mandibles
  const mandibleGeo = new THREE.ConeGeometry(0.32, 3.3, 6);
  mandibleGeo.rotateX(-Math.PI / 2);

  const mandibleLeft = new THREE.Group();
  mandibleLeft.name = 'mandibleLeft';
  mandibleLeft.position.set(-1.35, -0.04, -1.6);
  const mLeftMesh = new THREE.Mesh(mandibleGeo, trimMat);
  mLeftMesh.position.z = -1.35;
  mandibleLeft.add(mLeftMesh);
  group.add(mandibleLeft);

  const mandibleRight = new THREE.Group();
  mandibleRight.name = 'mandibleRight';
  mandibleRight.position.set(1.35, -0.04, -1.6);
  const mRightMesh = new THREE.Mesh(mandibleGeo, trimMat);
  mRightMesh.position.z = -1.35;
  mandibleRight.add(mRightMesh);
  group.add(mandibleRight);

  // Animated twin plasma thrusters
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0x2dd4bf,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const thrusterGroup = new THREE.Group();
  thrusterGroup.name = 'thrusterGroup';
  thrusterGroup.position.set(0, 0, 2.55);
  const flameGeo = new THREE.ConeGeometry(0.32, 1.8, 8);
  flameGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.95, 0.95]) {
    const cone = new THREE.Mesh(flameGeo, thrusterMat);
    cone.position.set(sx, 0, 0.75);
    thrusterGroup.add(cone);
  }
  group.add(thrusterGroup);

  const clip = new THREE.AnimationClip('scoutIdle', 1.6, [
    new THREE.NumberKeyframeTrack('sensorRing.rotation[y]', [0, 1.6], [0, Math.PI * 2]),
    new THREE.NumberKeyframeTrack('mandibleLeft.rotation[y]', [0, 0.8, 1.6], [0.1, -0.14, 0.1]),
    new THREE.NumberKeyframeTrack('mandibleRight.rotation[y]', [0, 0.8, 1.6], [-0.1, 0.14, -0.1]),
    new THREE.VectorKeyframeTrack(
      'thrusterGroup.scale',
      [0, 0.4, 0.8, 1.2, 1.6],
      [1, 1, 0.85, 1.15, 1.15, 1.35, 1, 1, 0.9, 1.18, 1.18, 1.4, 1, 1, 0.85],
    ),
  ]);

  const mixer = new THREE.AnimationMixer(group);
  mixer.clipAction(clip).play();

  return {
    group,
    mixer,
    flashMaterials: [shellMat, trimMat],
    exhaustColor: 0x2dd4bf,
  };
}

function buildAlienInterceptor(): AlienAircraftRig {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764,
    roughness: 0.35,
    metalness: 0.7,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.32,
    metalness: 0.5,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });

  // Razor needle fuselage
  const fuseGeo = new THREE.ConeGeometry(0.72, 7.6, 6);
  fuseGeo.rotateX(-Math.PI / 2);
  fuseGeo.scale(1.15, 0.75, 1);
  const fuse = new THREE.Mesh(fuseGeo, bodyMat);
  fuse.castShadow = true;
  group.add(fuse);

  // Rotating reactor ring around mid-hull
  const coreRing = new THREE.Group();
  coreRing.name = 'coreRing';
  coreRing.position.set(0, 0, 0.65);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.11, 8, 18), coreMat);
  coreRing.add(ring);
  group.add(coreRing);

  // 4 Articulated X-scissor wings that sweep smoothly
  const wingGeo = new THREE.BoxGeometry(3.4, 0.1, 1.15);
  const makeWing = (name: string, xSide: number, ySide: number, baseAngle: number) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(xSide * 0.48, ySide * 0.16, 0.45);
    const blade = new THREE.Mesh(wingGeo, bladeMat);
    blade.position.x = xSide * 1.65;
    blade.rotation.y = xSide * -0.28;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), glowMat);
    tip.position.set(xSide * 3.25, 0, 0.4);
    pivot.add(blade, tip);
    pivot.rotation.z = baseAngle;
    group.add(pivot);
    return pivot;
  };

  makeWing('wingTopRight', 1, 1, 0.32);
  makeWing('wingBotRight', 1, -1, -0.32);
  makeWing('wingTopLeft', -1, 1, -0.32);
  makeWing('wingBotLeft', -1, -1, 0.32);

  // Pulsing rear plasma core
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const thrusterGroup = new THREE.Group();
  thrusterGroup.name = 'thrusterGroup';
  thrusterGroup.position.set(0, 0, 3.65);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 2.2, 8).rotateX(Math.PI / 2),
    thrusterMat,
  );
  flame.position.z = 0.9;
  thrusterGroup.add(flame);
  group.add(thrusterGroup);

  const clip = new THREE.AnimationClip('interceptorArticulate', 1.4, [
    new THREE.NumberKeyframeTrack('coreRing.rotation[z]', [0, 1.4], [0, Math.PI * 2]),
    new THREE.NumberKeyframeTrack('wingTopRight.rotation[z]', [0, 0.7, 1.4], [0.24, 0.55, 0.24]),
    new THREE.NumberKeyframeTrack('wingBotRight.rotation[z]', [0, 0.7, 1.4], [-0.24, -0.55, -0.24]),
    new THREE.NumberKeyframeTrack('wingTopLeft.rotation[z]', [0, 0.7, 1.4], [-0.24, -0.55, -0.24]),
    new THREE.NumberKeyframeTrack('wingBotLeft.rotation[z]', [0, 0.7, 1.4], [0.24, 0.55, 0.24]),
    new THREE.VectorKeyframeTrack(
      'thrusterGroup.scale',
      [0, 0.35, 0.7, 1.05, 1.4],
      [1, 1, 0.85, 1.2, 1.2, 1.42, 1, 1, 0.9, 1.22, 1.22, 1.45, 1, 1, 0.85],
    ),
  ]);

  const mixer = new THREE.AnimationMixer(group);
  mixer.clipAction(clip).play();

  return {
    group,
    mixer,
    flashMaterials: [bodyMat, bladeMat],
    exhaustColor: 0xf43f5e,
  };
}

function buildHeavyAlienFighter(): AlienAircraftRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b4b,
    roughness: 0.42,
    metalness: 0.68,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.34,
    metalness: 0.62,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });

  // Heavy stepped dreadnought carapace
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 8.2), hullMat);
  mainHull.castShadow = true;
  group.add(mainHull);

  const prow = new THREE.Mesh(
    new THREE.ConeGeometry(1.45, 3.2, 6).rotateX(-Math.PI / 2),
    armorMat,
  );
  prow.scale.set(1.25, 0.6, 1);
  prow.position.set(0, -0.05, -5.2);
  group.add(prow);

  // Dorsal energy shield emitter ring
  const coreRing = new THREE.Group();
  coreRing.name = 'coreRing';
  coreRing.position.set(0, 0.95, 0.2);
  const torus = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.16, 8, 20), coreMat);
  torus.rotation.x = Math.PI / 2;
  coreRing.add(torus);
  group.add(coreRing);

  // Articulated armored side shield-wings
  const makeShieldWing = (name: string, side: number) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(side * 1.75, 0, 0.4);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 4.4), hullMat);
    panel.position.x = side * 1.55;
    panel.castShadow = true;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.32, 0.55), armorMat);
    rib.position.set(side * 1.65, 0.1, -0.4);
    pivot.add(panel, rib);
    group.add(pivot);
  };
  makeShieldWing('shieldWingLeft', -1);
  makeShieldWing('shieldWingRight', 1);

  // Articulated under-wing plasma turrets
  const turretGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.9, 8).rotateX(Math.PI / 2);
  const turretLeft = new THREE.Group();
  turretLeft.name = 'turretLeft';
  turretLeft.position.set(-2.3, -0.6, -1.2);
  turretLeft.add(new THREE.Mesh(turretGeo, armorMat));
  group.add(turretLeft);

  const turretRight = new THREE.Group();
  turretRight.name = 'turretRight';
  turretRight.position.set(2.3, -0.6, -1.2);
  turretRight.add(new THREE.Mesh(turretGeo, armorMat));
  group.add(turretRight);

  // Quad rear engine plumes
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const thrusterGroup = new THREE.Group();
  thrusterGroup.name = 'thrusterGroup';
  thrusterGroup.position.set(0, 0, 4.2);
  const flameGeo = new THREE.ConeGeometry(0.4, 2.3, 8).rotateX(Math.PI / 2);
  for (const [tx, ty] of [
    [-1.1, 0.32],
    [1.1, 0.32],
    [-1.1, -0.32],
    [1.1, -0.32],
  ]) {
    const cone = new THREE.Mesh(flameGeo, thrusterMat);
    cone.position.set(tx, ty, 1.0);
    thrusterGroup.add(cone);
  }
  group.add(thrusterGroup);

  const clip = new THREE.AnimationClip('heavyGunship', 2.0, [
    new THREE.NumberKeyframeTrack('coreRing.rotation[y]', [0, 2.0], [0, Math.PI * 2]),
    new THREE.NumberKeyframeTrack('shieldWingLeft.rotation[z]', [0, 1.0, 2.0], [0.06, 0.32, 0.06]),
    new THREE.NumberKeyframeTrack('shieldWingRight.rotation[z]', [0, 1.0, 2.0], [-0.06, -0.32, -0.06]),
    new THREE.NumberKeyframeTrack('turretLeft.rotation[y]', [0, 1.0, 2.0], [-0.22, 0.22, -0.22]),
    new THREE.NumberKeyframeTrack('turretRight.rotation[y]', [0, 1.0, 2.0], [0.22, -0.22, 0.22]),
    new THREE.VectorKeyframeTrack(
      'thrusterGroup.scale',
      [0, 0.5, 1.0, 1.5, 2.0],
      [1, 1, 0.9, 1.18, 1.18, 1.35, 1, 1, 0.92, 1.16, 1.16, 1.32, 1, 1, 0.9],
    ),
  ]);

  const mixer = new THREE.AnimationMixer(group);
  mixer.clipAction(clip).play();

  return {
    group,
    mixer,
    flashMaterials: [hullMat, armorMat],
    exhaustColor: 0xfbbf24,
  };
}

function buildAlienDrone(): AlienAircraftRig {
  const group = new THREE.Group();

  const orbMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.72,
  });
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.3,
    metalness: 0.5,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });

  // Central bio-mechanical orb & glowing optic sensor
  const coreBody = new THREE.Group();
  coreBody.name = 'coreBody';
  const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), orbMat);
  sphere.castShadow = true;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 10), eyeMat);
  eye.position.set(0, 0, -0.92);
  coreBody.add(sphere, eye);
  group.add(coreBody);

  // 3 Fast-spinning armored rotor petals
  const rotorRing = new THREE.Group();
  rotorRing.name = 'rotorRing';
  const petalGeo = new THREE.ConeGeometry(0.45, 2.0, 5);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const arm = new THREE.Group();
    arm.rotation.z = a;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(0, 2.05, 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), glowMat);
    tip.position.set(0, 3.05, 0);
    arm.add(petal, tip);
    rotorRing.add(arm);
  }
  group.add(rotorRing);

  // Trailing plasma tail cone
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const thrusterGroup = new THREE.Group();
  thrusterGroup.name = 'thrusterGroup';
  thrusterGroup.position.set(0, 0, 1.15);
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 1.75, 8).rotateX(Math.PI / 2),
    thrusterMat,
  );
  tail.position.z = 0.75;
  thrusterGroup.add(tail);
  group.add(thrusterGroup);

  const clip = new THREE.AnimationClip('droneSwarm', 0.9, [
    new THREE.NumberKeyframeTrack('rotorRing.rotation[z]', [0, 0.9], [0, Math.PI * 2]),
    new THREE.NumberKeyframeTrack('coreBody.position[y]', [0, 0.45, 0.9], [-0.22, 0.28, -0.22]),
    new THREE.VectorKeyframeTrack(
      'thrusterGroup.scale',
      [0, 0.45, 0.9],
      [0.95, 0.95, 0.85, 1.25, 1.25, 1.4, 0.95, 0.95, 0.85],
    ),
  ]);

  const mixer = new THREE.AnimationMixer(group);
  mixer.clipAction(clip).play();

  return {
    group,
    mixer,
    flashMaterials: [orbMat, petalMat],
    exhaustColor: 0xfb923c,
  };
}
