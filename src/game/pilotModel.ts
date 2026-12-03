import * as THREE from 'three';

export interface PilotRig {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  torsoGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  updateAnimation: (dt: number, timeSec: number, moveSpeed: number) => void;
  dispose: () => void;
}

/**
 * Builds an articulated third-person flight pilot character (bottom pivot at y = 0)
 * with smooth walking gait and subtle idle breathing animations.
 */
export function createPilotCharacter(): PilotRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.15,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.55,
    metalness: 0.2,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b89c,
    roughness: 0.72,
    metalness: 0.05,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.45,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.12,
    metalness: 0.85,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  disposables.push(suitMat, vestMat, bootMat, skinMat, helmetMat, visorMat, shadowMat);

  // Ground contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.62, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);
  disposables.push(shadowGeo);

  // Torso & head assembly (pivoted above hips)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.05, 0);
  group.add(torsoGroup);

  const torsoGeo = new THREE.BoxGeometry(0.68, 0.85, 0.38);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 0.42;
  torso.castShadow = true;
  torsoGroup.add(torso);

  const vestGeo = new THREE.BoxGeometry(0.72, 0.52, 0.42);
  const vest = new THREE.Mesh(vestGeo, vestMat);
  vest.position.y = 0.48;
  torsoGroup.add(vest);

  // Head & pilot helmet facing -Z forward
  const headGeo = new THREE.SphereGeometry(0.24, 12, 10);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.08, 0);
  torsoGroup.add(head);

  const helmetGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const helmet = new THREE.Mesh(helmetGeo, helmetMat);
  helmet.position.set(0, 1.12, 0.02);
  torsoGroup.add(helmet);

  const visorGeo = new THREE.BoxGeometry(0.36, 0.16, 0.16);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 1.11, -0.2);
  torsoGroup.add(visor);

  // Articulated Left & Right Arms
  const armGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
  const handGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 0.78, 0);
  const lArmMesh = new THREE.Mesh(armGeo, suitMat);
  lArmMesh.position.y = -0.32;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.y = -0.7;
  leftArm.add(lArmMesh, lHand);
  torsoGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.46, 0.78, 0);
  const rArmMesh = new THREE.Mesh(armGeo, suitMat);
  rArmMesh.position.y = -0.32;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.y = -0.7;
  rightArm.add(rArmMesh, rHand);
  torsoGroup.add(rightArm);

  // Articulated Left & Right Legs + Boots
  const legGeo = new THREE.BoxGeometry(0.25, 0.78, 0.26);
  const bootGeo = new THREE.BoxGeometry(0.27, 0.26, 0.36);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 1.04, 0);
  const lLegMesh = new THREE.Mesh(legGeo, suitMat);
  lLegMesh.position.y = -0.4;
  const lBoot = new THREE.Mesh(bootGeo, bootMat);
  lBoot.position.set(0, -0.9, -0.05);
  leftLeg.add(lLegMesh, lBoot);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 1.04, 0);
  const rLegMesh = new THREE.Mesh(legGeo, suitMat);
  rLegMesh.position.y = -0.4;
  const rBoot = new THREE.Mesh(bootGeo, bootMat);
  rBoot.position.set(0, -0.9, -0.05);
  rightLeg.add(rLegMesh, rBoot);
  group.add(rightLeg);

  disposables.push(torsoGeo, vestGeo, headGeo, helmetGeo, visorGeo, armGeo, handGeo, legGeo, bootGeo);

  let walkCycle = 0;

  const updateAnimation = (dt: number, timeSec: number, moveSpeed: number) => {
    const isMoving = moveSpeed > 0.4;
    if (isMoving) {
      walkCycle += dt * moveSpeed * 0.9;
      const swing = Math.sin(walkCycle) * 0.62;
      const bob = Math.abs(Math.cos(walkCycle)) * 0.08;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;
      torsoGroup.position.y = 1.05 + bob;
      torsoGroup.rotation.z = Math.sin(walkCycle) * 0.03;
    } else {
      const relaxAlpha = 1 - Math.exp(-10 * dt);
      leftLeg.rotation.x *= 1 - relaxAlpha;
      rightLeg.rotation.x *= 1 - relaxAlpha;
      leftArm.rotation.x *= 1 - relaxAlpha;
      rightArm.rotation.x *= 1 - relaxAlpha;
      torsoGroup.position.y = 1.05 + Math.sin(timeSec * 2.4) * 0.025;
      torsoGroup.rotation.z *= 1 - relaxAlpha;
    }
  };

  return {
    group,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    torsoGroup,
    shadowDisc,
    updateAnimation,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
