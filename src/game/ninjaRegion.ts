import * as THREE from 'three';

export interface NinjaRegion {
  group: THREE.Group;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

export function createNinjaRegion(): NinjaRegion {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const centerX = -500;
  const centerZ = -1000;
  const regionRadius = 380;

  const groundGeo = new THREE.PlaneGeometry(800, 800, 32, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x14532d,
    roughness: 0.88,
    flatShading: true,
  });
  disposables.push(groundGeo, groundMat);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(centerX, 15, centerZ);
  ground.receiveShadow = true;
  group.add(ground);

  // Pagoda school
  const pagodaGeo = new THREE.BoxGeometry(26, 45, 26);
  const pagodaMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
  disposables.push(pagodaGeo, pagodaMat);
  const pagoda = new THREE.Mesh(pagodaGeo, pagodaMat);
  pagoda.position.set(centerX, 37.5, centerZ);
  group.add(pagoda);

  // Animated ninja characters
  const ninjaGeo = new THREE.CapsuleGeometry(1.0, 3.0, 4, 8);
  const ninjaMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  disposables.push(ninjaGeo, ninjaMat);

  const ninjaNodes: Array<{ mesh: THREE.Mesh; baseAngle: number; radius: number }> = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(ninjaGeo, ninjaMat);
    const baseAngle = (i / 6) * Math.PI * 2;
    const radius = 55 + (i * 12);
    mesh.position.set(centerX + Math.cos(baseAngle) * radius, 17.5, centerZ + Math.sin(baseAngle) * radius);
    group.add(mesh);
    ninjaNodes.push({ mesh, baseAngle, radius });
  }

  return {
    group,
    getGroundHeightAt: (x: number, z: number) => {
      const dist = Math.hypot(x - centerX, z - centerZ);
      if (dist <= regionRadius) return 15;
      return -999;
    },
    update: (_dt: number, timeSec: number) => {
      for (const nn of ninjaNodes) {
        const angle = nn.baseAngle + timeSec * 0.8;
        nn.mesh.position.x = centerX + Math.cos(angle) * nn.radius;
        nn.mesh.position.z = centerZ + Math.sin(angle) * nn.radius;
        nn.mesh.position.y = 17.5 + Math.abs(Math.sin(timeSec * 12 + nn.baseAngle)) * 2; // jumping/running
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
