import * as THREE from 'three';

export interface DoraemonRegion {
  group: THREE.Group;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

export function createDoraemonRegion(): DoraemonRegion {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const centerX = -900;
  const centerZ = 800;
  const regionRadius = 380;

  const groundGeo = new THREE.PlaneGeometry(800, 800, 32, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    roughness: 0.8,
    flatShading: true,
  });
  disposables.push(groundGeo, groundMat);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(centerX, 14, centerZ);
  ground.receiveShadow = true;
  group.add(ground);

  // Futuristic Lab & School
  const labGeo = new THREE.BoxGeometry(36, 26, 36);
  const labMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3, metalness: 0.4 });
  disposables.push(labGeo, labMat);
  const lab = new THREE.Mesh(labGeo, labMat);
  lab.position.set(centerX, 27, centerZ);
  group.add(lab);

  // Animated characters/gadgets
  const charGeo = new THREE.SphereGeometry(2.0, 10, 10);
  const charMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
  disposables.push(charGeo, charMat);

  const characterNodes: Array<{ mesh: THREE.Mesh; baseAngle: number; radius: number }> = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(charGeo, charMat);
    const baseAngle = (i / 6) * Math.PI * 2;
    const radius = 45 + (i * 12);
    mesh.position.set(centerX + Math.cos(baseAngle) * radius, 17, centerZ + Math.sin(baseAngle) * radius);
    group.add(mesh);
    characterNodes.push({ mesh, baseAngle, radius });
  }

  return {
    group,
    getGroundHeightAt: (x: number, z: number) => {
      const dist = Math.hypot(x - centerX, z - centerZ);
      if (dist <= regionRadius) return 14;
      return -999;
    },
    update: (_dt: number, timeSec: number) => {
      for (const cn of characterNodes) {
        const angle = cn.baseAngle + timeSec * 0.6;
        cn.mesh.position.x = centerX + Math.cos(angle) * cn.radius;
        cn.mesh.position.z = centerZ + Math.sin(angle) * cn.radius;
        cn.mesh.rotation.y = timeSec * 3;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
