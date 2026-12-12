import * as THREE from 'three';

export interface TokyoCartoonRegion {
  group: THREE.Group;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

export function createTokyoCartoonRegion(): TokyoCartoonRegion {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const centerX = -800;
  const centerZ = -200;
  const regionRadius = 380;

  // Ground base - vibrant cartoon green lawn and pavement
  const groundGeo = new THREE.PlaneGeometry(800, 800, 32, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.85,
    flatShading: true,
  });
  disposables.push(groundGeo, groundMat);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(centerX, 14, centerZ);
  ground.receiveShadow = true;
  group.add(ground);

  // Japanese Houses, Shops & Convenience Stores
  const houseGeo = new THREE.BoxGeometry(24, 20, 24);
  const roofGeo = new THREE.ConeGeometry(18, 11, 4);
  roofGeo.rotateY(Math.PI / 4);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.75, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55, flatShading: true });
  const shopMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, flatShading: true });
  disposables.push(houseGeo, roofGeo, wallMat, roofMat, shopMat);

  const housesGroup = new THREE.Group();
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const r = 130 + (i % 4) * 50;
    const hx = centerX + Math.cos(angle) * r;
    const hz = centerZ + Math.sin(angle) * r;

    const isShop = i % 3 === 0;
    const box = new THREE.Mesh(houseGeo, isShop ? shopMat : wallMat);
    box.position.set(hx, 24, hz);
    box.castShadow = true;
    box.receiveShadow = true;
    housesGroup.add(box);

    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(hx, 39, hz);
    roof.castShadow = true;
    housesGroup.add(roof);
  }
  group.add(housesGroup);

  // Park Playground & Slide
  const parkGroup = new THREE.Group();
  const slideGeo = new THREE.BoxGeometry(4, 14, 16);
  const slideMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  disposables.push(slideGeo, slideMat);
  const slide = new THREE.Mesh(slideGeo, slideMat);
  slide.position.set(centerX + 45, 21, centerZ + 35);
  slide.rotation.x = 0.38;
  parkGroup.add(slide);
  group.add(parkGroup);

  // Animated Cartoon Characters (Shin-chan, Hiroshi, Misae, Shiro, Friends)
  const characterGroups: Array<{
    group: THREE.Group;
    baseAngle: number;
    radius: number;
    speed: number;
    action: 'dance' | 'walk_dog' | 'shop' | 'play';
  }> = [];

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.7 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.6 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  disposables.push(skinMat, redMat, blueMat, whiteMat);

  // Create character groups with body parts
  for (let c = 0; c < 8; c++) {
    const charGrp = new THREE.Group();
    const bodyMat = c % 2 === 0 ? redMat : blueMat;
    const torsoGeo = new THREE.BoxGeometry(2.2, 3.0, 1.4);
    const headGeo = new THREE.SphereGeometry(1.5, 10, 10);

    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 2.5;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 4.6;

    charGrp.add(torso, head);
    charGrp.position.set(centerX + (c * 12), 16.5, centerZ + (c * 12));
    group.add(charGrp);

    const actionTypes: Array<'dance' | 'walk_dog' | 'shop' | 'play'> = ['dance', 'walk_dog', 'shop', 'play'];
    characterGroups.push({
      group: charGrp,
      baseAngle: (c / 8) * Math.PI * 2,
      radius: 55 + (c * 12),
      speed: 0.6 + (c * 0.15),
      action: actionTypes[c % actionTypes.length],
    });
  }

  return {
    group,
    getGroundHeightAt: (x: number, z: number) => {
      const dist = Math.hypot(x - centerX, z - centerZ);
      if (dist <= regionRadius) return 14;
      return -999;
    },
    update: (_dt: number, timeSec: number) => {
      for (const item of characterGroups) {
        if (item.action === 'dance') {
          item.group.rotation.y = timeSec * 4;
          item.group.position.y = 16.5 + Math.sin(timeSec * 10) * 1.5;
        } else {
          const angle = item.baseAngle + timeSec * item.speed * 0.3;
          item.group.position.x = centerX + Math.cos(angle) * item.radius;
          item.group.position.z = centerZ + Math.sin(angle) * item.radius;
          item.group.position.y = 16.5 + Math.abs(Math.sin(timeSec * 8)) * 0.5;
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
