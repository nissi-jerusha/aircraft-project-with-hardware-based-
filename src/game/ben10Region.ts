import * as THREE from 'three';

export interface Ben10Region {
  group: THREE.Group;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

export function createBen10Region(): Ben10Region {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const centerX = 800;
  const centerZ = 900;
  const regionRadius = 380;

  const groundGeo = new THREE.PlaneGeometry(800, 800, 32, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.75,
    flatShading: true,
  });
  disposables.push(groundGeo, groundMat);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(centerX, 16, centerZ);
  ground.receiveShadow = true;
  group.add(ground);

  // Tower & Ring
  const towerGeo = new THREE.CylinderGeometry(4, 12, 90, 8);
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.25,
    metalness: 0.8,
    emissive: 0x059669,
    emissiveIntensity: 0.4,
  });
  disposables.push(towerGeo, towerMat);
  const tower = new THREE.Mesh(towerGeo, towerMat);
  tower.position.set(centerX, 60, centerZ);
  group.add(tower);

  const ringGeo = new THREE.TorusGeometry(18, 2, 12, 32);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  disposables.push(ringGeo, ringMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(centerX, 90, centerZ);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  // Animated alien patrol bots / characters
  const botGeo = new THREE.BoxGeometry(3, 4, 3);
  const botMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3 });
  disposables.push(botGeo, botMat);

  const botNodes: Array<{ mesh: THREE.Mesh; baseAngle: number; radius: number }> = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(botGeo, botMat);
    const baseAngle = (i / 6) * Math.PI * 2;
    const radius = 50 + (i * 10);
    mesh.position.set(centerX + Math.cos(baseAngle) * radius, 19, centerZ + Math.sin(baseAngle) * radius);
    group.add(mesh);
    botNodes.push({ mesh, baseAngle, radius });
  }

  return {
    group,
    getGroundHeightAt: (x: number, z: number) => {
      const dist = Math.hypot(x - centerX, z - centerZ);
      if (dist <= regionRadius) return 16;
      return -999;
    },
    update: (_dt: number, timeSec: number) => {
      ring.rotation.z = timeSec * 1.5;
      for (const bn of botNodes) {
        const angle = bn.baseAngle + timeSec * 0.7;
        bn.mesh.position.x = centerX + Math.cos(angle) * bn.radius;
        bn.mesh.position.z = centerZ + Math.sin(angle) * bn.radius;
        bn.mesh.rotation.y = timeSec * 4;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
