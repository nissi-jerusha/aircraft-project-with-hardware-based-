import * as THREE from 'three';
import type { EnemyArchetype } from './types';

function createPanelNormalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#505050';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = '#9a9a9a';
    for (let x = 8; x < 256; x += 32) {
      for (let y = 8; y < 256; y += 32) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

let sharedBumpTex: THREE.CanvasTexture | null = null;
function getBumpTex(): THREE.CanvasTexture {
  if (!sharedBumpTex) sharedBumpTex = createPanelNormalTexture();
  return sharedBumpTex;
}

export interface PlayerAircraftRig {
  group: THREE.Group;
  exteriorGroup: THREE.Group;
  cockpitFrame: THREE.Group;
  afterburners: THREE.Mesh[];
  boostCores: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  muzzleLeft: THREE.Object3D;
  muzzleRight: THREE.Object3D;
  muzzleFlashLeft: THREE.Mesh;
  muzzleFlashRight: THREE.Mesh;
}

/**
 * Builds a 12-part procedural twin-engine air superiority fighter oriented along -Z (forward).
 */
export function createPlayerFighter(isSoftwareGl: boolean): PlayerAircraftRig {
  const group = new THREE.Group();
  const exteriorGroup = new THREE.Group();
  group.add(exteriorGroup);

  const bumpMap = getBumpTex();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x7c8ea3,
    roughness: 0.34,
    metalness: 0.72,
    bumpMap,
    bumpScale: 0.016,
  });

  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x3b4859,
    roughness: 0.56,
    metalness: 0.45,
    bumpMap,
    bumpScale: 0.012,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.36,
    metalness: 0.48,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x162032,
    roughness: 0.48,
    metalness: 0.78,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.44 : 0.82,
    transmission: isSoftwareGl ? 0 : 0.72,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const burnerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  // 1. Sleek Lathe fuselage + dorsal avionics spine
  const lathePts = [
    new THREE.Vector2(0.01, -4.45),
    new THREE.Vector2(0.28, -3.55),
    new THREE.Vector2(0.58, -2.0),
    new THREE.Vector2(0.74, 0.2),
    new THREE.Vector2(0.7, 2.2),
    new THREE.Vector2(0.52, 3.65),
    new THREE.Vector2(0.32, 3.9),
  ];
  const fuselageGeo = new THREE.LatheGeometry(lathePts, 18);
  fuselageGeo.rotateX(Math.PI / 2);
  fuselageGeo.scale(1.16, 0.72, 1);
  const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  exteriorGroup.add(fuselage);

  const spineGeo = new THREE.BoxGeometry(0.46, 0.32, 4.2);
  const spine = new THREE.Mesh(spineGeo, hullMat);
  spine.position.set(0, 0.44, 0.95);
  exteriorGroup.add(spine);

  // 2. Nose radome tip + pitot probe
  const radomeGeo = new THREE.ConeGeometry(0.3, 1.4, 14);
  radomeGeo.rotateX(-Math.PI / 2);
  const radome = new THREE.Mesh(radomeGeo, darkTrimMat);
  radome.position.set(0, -0.02, -4.3);
  radome.castShadow = true;
  exteriorGroup.add(radome);

  // 3. Swept main wings + LERX (Leading-Edge Root Extension) strakes
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.42, -1.35);
  wingShape.lineTo(4.7, 1.38);
  wingShape.lineTo(4.7, 2.18);
  wingShape.lineTo(0.58, 1.92);
  wingShape.closePath();

  const extrudeWing = {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
    bevelSegments: 2,
  };
  const rightWingGeo = new THREE.ExtrudeGeometry(wingShape, extrudeWing);
  rightWingGeo.rotateX(Math.PI / 2);
  const rightWing = new THREE.Mesh(rightWingGeo, wingMat);
  rightWing.position.set(0, 0.02, 0);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  exteriorGroup.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  exteriorGroup.add(leftWing);

  // LERX forward wing root strakes
  const lerxShape = new THREE.Shape();
  lerxShape.moveTo(0.45, -2.55);
  lerxShape.lineTo(1.22, -1.05);
  lerxShape.lineTo(0.55, -0.95);
  lerxShape.closePath();
  const lerxGeo = new THREE.ExtrudeGeometry(lerxShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  lerxGeo.rotateX(Math.PI / 2);
  const rightLerx = new THREE.Mesh(lerxGeo, hullMat);
  rightLerx.position.set(0, 0.05, 0);
  exteriorGroup.add(rightLerx);
  const leftLerx = rightLerx.clone();
  leftLerx.scale.x = -1;
  exteriorGroup.add(leftLerx);

  // 4. Wingtip missile rails, under-wing missiles, orange trim & nav lights
  const railGeo = new THREE.BoxGeometry(0.14, 0.12, 1.65);
  const missileBodyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.55,
  });
  const missileNoseMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.3,
    metalness: 0.4,
  });
  const mBodyGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.7, 8).rotateX(Math.PI / 2);
  const mNoseGeo = new THREE.ConeGeometry(0.08, 0.35, 8).rotateX(-Math.PI / 2);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, accentMat);
    rail.position.set(side * 4.68, 0.0, 1.75);
    exteriorGroup.add(rail);

    // Wingtip Sidewinder
    const msl = new THREE.Mesh(mBodyGeo, missileBodyMat);
    msl.position.set(side * 4.74, -0.02, 1.6);
    const mNose = new THREE.Mesh(mNoseGeo, missileNoseMat);
    mNose.position.set(side * 4.74, -0.02, 0.6);
    exteriorGroup.add(msl, mNose);

    // Inner wing pylon + missile
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.9), darkTrimMat);
    pylon.position.set(side * 2.45, -0.14, 0.75);
    const uMsl = new THREE.Mesh(mBodyGeo, missileBodyMat);
    uMsl.position.set(side * 2.45, -0.28, 0.65);
    const uNose = new THREE.Mesh(mNoseGeo, missileNoseMat);
    uNose.position.set(side * 2.45, -0.28, -0.35);
    exteriorGroup.add(pylon, uMsl, uNose);
  }

  const navGeo = new THREE.SphereGeometry(0.12, 8, 8);
  const leftNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  leftNav.position.set(-4.72, 0.08, 1.35);
  exteriorGroup.add(leftNav);

  const rightNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  rightNav.position.set(4.72, 0.08, 1.35);
  exteriorGroup.add(rightNav);

  // 5. Horizontal rear elevators
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.45, 2.3);
  tailShape.lineTo(2.15, 3.45);
  tailShape.lineTo(2.15, 3.88);
  tailShape.lineTo(0.45, 3.65);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  tailGeo.rotateX(Math.PI / 2);
  const rightTail = new THREE.Mesh(tailGeo, wingMat);
  rightTail.castShadow = true;
  exteriorGroup.add(rightTail);

  const leftTail = rightTail.clone();
  leftTail.scale.x = -1;
  exteriorGroup.add(leftTail);

  // 6. Twin canted vertical stabilizers with accent tips
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.25, 0);
  finShape.lineTo(1.55, 1.4);
  finShape.lineTo(0.75, 1.4);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  finGeo.rotateY(Math.PI / 2);

  const rightFin = new THREE.Mesh(finGeo, hullMat);
  rightFin.position.set(0.68, 0.22, 2.25);
  rightFin.rotation.z = -0.24;
  rightFin.castShadow = true;
  exteriorGroup.add(rightFin);

  const leftFin = new THREE.Mesh(finGeo, hullMat);
  leftFin.position.set(-0.68, 0.22, 2.25);
  leftFin.rotation.z = 0.24;
  leftFin.castShadow = true;
  exteriorGroup.add(leftFin);

  // 7. Twin intakes & recessed gun barrels
  const intakeGeo = new THREE.BoxGeometry(0.44, 0.36, 1.9);
  const gunGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.1, 8).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(intakeGeo, darkTrimMat);
    intake.position.set(side * 0.72, -0.14, -0.75);
    intake.castShadow = true;
    exteriorGroup.add(intake);

    const barrel = new THREE.Mesh(gunGeo, darkTrimMat);
    barrel.position.set(side * 1.35, -0.05, -1.45);
    exteriorGroup.add(barrel);
  }

  // 8. Bubble cockpit canopy + visible ejection seat & gold-visored pilot helmet
  const pilotSeat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.34), darkTrimMat);
  pilotSeat.position.set(0, 0.36, -1.18);
  const pilotHelmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.75 }),
  );
  pilotHelmet.position.set(0, 0.58, -1.32);
  exteriorGroup.add(pilotSeat, pilotHelmet);

  const canopyGeo = new THREE.CapsuleGeometry(0.38, 1.6, 8, 14);
  canopyGeo.rotateX(Math.PI / 2);
  canopyGeo.scale(1, 0.85, 1);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.45, -1.35);
  canopy.renderOrder = 2;
  exteriorGroup.add(canopy);

  // 9. Twin stepped exhaust nozzles + turbine ring + depthWrite:false afterburners
  const nozzleGeo = new THREE.CylinderGeometry(0.25, 0.32, 0.68, 12);
  nozzleGeo.rotateX(Math.PI / 2);
  const turbineGlowGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.12, 10).rotateX(Math.PI / 2);
  const turbineGlowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  const flameGeo = new THREE.ConeGeometry(0.21, 1.55, 10);
  flameGeo.rotateX(Math.PI / 2);
  const boostCoreGeo = new THREE.ConeGeometry(0.32, 2.75, 10);
  boostCoreGeo.rotateX(Math.PI / 2);
  const boostCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const afterburners: THREE.Mesh[] = [];
  const boostCores: THREE.Mesh[] = [];
  for (const side of [-0.38, 0.38]) {
    const nozzle = new THREE.Mesh(nozzleGeo, darkTrimMat);
    nozzle.position.set(side, 0, 3.82);
    exteriorGroup.add(nozzle);

    const ring = new THREE.Mesh(turbineGlowGeo, turbineGlowMat);
    ring.position.set(side, 0, 4.14);
    exteriorGroup.add(ring);

    const flame = new THREE.Mesh(flameGeo, burnerMat);
    flame.position.set(side, 0, 4.78);
    exteriorGroup.add(flame);
    afterburners.push(flame);

    const core = new THREE.Mesh(boostCoreGeo, boostCoreMat);
    core.position.set(side, 0, 5.28);
    core.visible = false;
    exteriorGroup.add(core);
    boostCores.push(core);
  }

  // 10. Cockpit camera interior HUD frame (visible in cockpit camera mode)
  const cockpitFrame = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.72,
    metalness: 0.45,
  });
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const mfdScreenMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.42,
  });
  const mfdRadarMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.46,
  });
  const glassHudMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Glare shield & angled instrument console
  const glareShield = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.24, 0.42),
    dashMat,
  );
  glareShield.position.set(0, 0.36, -1.96);
  glareShield.rotation.x = 0.14;
  cockpitFrame.add(glareShield);

  const leftMfd = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), mfdScreenMat);
  leftMfd.position.set(-0.22, 0.42, -1.76);
  leftMfd.rotation.x = -0.35;
  cockpitFrame.add(leftMfd);

  const rightMfd = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), mfdRadarMat);
  rightMfd.position.set(0.22, 0.42, -1.76);
  rightMfd.rotation.x = -0.35;
  cockpitFrame.add(rightMfd);

  // Sleek canopy windscreen arch rails
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 0.38, -1.78),
    new THREE.Vector3(-0.38, 0.82, -1.96),
    new THREE.Vector3(0, 0.99, -2.06),
    new THREE.Vector3(0.38, 0.82, -1.96),
    new THREE.Vector3(0.48, 0.38, -1.78),
  ]);
  const archGeo = new THREE.TubeGeometry(archCurve, 22, 0.013, 8, false);
  const canopyArch = new THREE.Mesh(archGeo, strutMat);
  cockpitFrame.add(canopyArch);

  // HUD combiner glass & compact combiner posts seated flush on glare shield
  const hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), glassHudMat);
  hudGlass.position.set(0, 0.54, -1.92);
  hudGlass.rotation.x = -0.28;
  cockpitFrame.add(hudGlass);

  const hudPostGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.09, 6);
  const lPost = new THREE.Mesh(hudPostGeo, strutMat);
  lPost.position.set(-0.12, 0.51, -1.92);
  lPost.rotation.x = -0.28;
  cockpitFrame.add(lPost);

  const rPost = new THREE.Mesh(hudPostGeo, strutMat);
  rPost.position.set(0.12, 0.51, -1.92);
  rPost.rotation.x = -0.28;
  cockpitFrame.add(rPost);

  // Subtle matte anti-glare nose tip visible downrange through windscreen
  const noseRef = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.8, 12),
    wingMat,
  );
  noseRef.rotation.x = -Math.PI / 2;
  noseRef.scale.set(1.05, 1, 0.58);
  noseRef.position.set(0, 0.1, -3.15);
  cockpitFrame.add(noseRef);

  cockpitFrame.visible = false;
  group.add(cockpitFrame);

  // 11. Automatic defensive energy shield dome
  const shieldGeo = new THREE.IcosahedronGeometry(5.6, 2);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // 12. Gun muzzle anchors & visible muzzle flashes
  const flashGeo = new THREE.ConeGeometry(0.24, 1.35, 8);
  flashGeo.rotateX(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const muzzleLeft = new THREE.Object3D();
  muzzleLeft.position.set(-1.35, -0.05, -1.9);
  group.add(muzzleLeft);

  const muzzleFlashLeft = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlashLeft.position.set(0, 0, -0.65);
  muzzleFlashLeft.visible = false;
  muzzleLeft.add(muzzleFlashLeft);

  const muzzleRight = new THREE.Object3D();
  muzzleRight.position.set(1.35, -0.05, -1.9);
  group.add(muzzleRight);

  const muzzleFlashRight = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlashRight.position.set(0, 0, -0.65);
  muzzleFlashRight.visible = false;
  muzzleRight.add(muzzleFlashRight);

  return {
    group,
    exteriorGroup,
    cockpitFrame,
    afterburners,
    boostCores,
    shieldMesh,
    muzzleLeft,
    muzzleRight,
    muzzleFlashLeft,
    muzzleFlashRight,
  };
}

/**
 * Builds distinct composite 3D enemy fighter silhouettes oriented along -Z (forward).
 */
export function createEnemyFighter(archetype: EnemyArchetype): THREE.Group {
  const group = new THREE.Group();

  const palette =
    archetype === 'heavy'
      ? { body: 0x18181b, wing: 0x27272a, trim: 0xef4444, glow: 0xf97316 }
      : archetype === 'scout'
        ? { body: 0x3f4d3b, wing: 0x52614d, trim: 0xf59e0b, glow: 0xfacc15 }
        : { body: 0x475569, wing: 0x64748b, trim: 0xe11d48, glow: 0xf43f5e };

  const bodyMat = new THREE.MeshStandardMaterial({
    color: palette.body,
    roughness: 0.48,
    metalness: 0.58,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: palette.wing,
    roughness: 0.72,
    metalness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    roughness: 0.36,
    metalness: 0.42,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.14,
    metalness: 0.85,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: palette.glow });

  // Fuselage
  const fuselageGeo = new THREE.ConeGeometry(0.68, 7.6, 10);
  fuselageGeo.rotateX(-Math.PI / 2);
  fuselageGeo.scale(1.1, 0.68, 1);
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.castShadow = true;
  group.add(fuselage);

  // Wings tailored per archetype
  const wingShape = new THREE.Shape();
  if (archetype === 'interceptor') {
    // Forward-swept interceptor wing
    wingShape.moveTo(0.35, 0.2);
    wingShape.lineTo(4.1, -1.1);
    wingShape.lineTo(4.1, -0.35);
    wingShape.lineTo(0.45, 1.5);
  } else if (archetype === 'heavy') {
    // Wide heavy strike wing
    wingShape.moveTo(0.4, -0.9);
    wingShape.lineTo(4.9, 0.4);
    wingShape.lineTo(4.9, 1.65);
    wingShape.lineTo(0.5, 1.75);
  } else {
    // Scout / Drone delta wing
    wingShape.moveTo(0.3, -1.6);
    wingShape.lineTo(4.5, 2.1);
    wingShape.lineTo(4.5, 2.7);
    wingShape.lineTo(0.45, 2.5);
  }
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rWing = new THREE.Mesh(wingGeo, wingMat);
  rWing.castShadow = true;
  group.add(rWing);

  const lWing = rWing.clone();
  lWing.scale.x = -1;
  group.add(lWing);

  // Trim stripes / pods
  const podGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.8, 8);
  podGeo.rotateX(Math.PI / 2);
  const rPod = new THREE.Mesh(podGeo, trimMat);
  rPod.position.set(archetype === 'heavy' ? 2.4 : 3.2, -0.1, 0.8);
  group.add(rPod);

  const lPod = new THREE.Mesh(podGeo, trimMat);
  lPod.position.set(archetype === 'heavy' ? -2.4 : -3.2, -0.1, 0.8);
  group.add(lPod);

  // Canopy
  const canopy = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 1.25, 6, 10),
    canopyMat,
  );
  canopy.rotation.x = Math.PI / 2;
  canopy.position.set(0, 0.4, -1.0);
  group.add(canopy);

  // Vertical stabilizer
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 1.45), trimMat);
  fin.position.set(0, 0.72, 2.5);
  fin.rotation.x = -0.32;
  group.add(fin);

  // Afterburner
  const burner = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1.35, 8),
    glowMat,
  );
  burner.rotation.x = Math.PI / 2;
  burner.position.set(0, 0, 4.3);
  group.add(burner);

  group.userData.flashMaterials = [bodyMat, wingMat, trimMat];
  return group;
}
