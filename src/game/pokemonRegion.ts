import * as THREE from 'three';

export interface PokemonRegion {
  group: THREE.Group;
  getGroundHeightAt: (x: number, z: number) => number;
  update: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

export function createPokemonRegion(): PokemonRegion {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const centerX = 900;
  const centerZ = -800;
  const regionRadius = 380;

  const groundGeo = new THREE.PlaneGeometry(800, 800, 32, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.82,
    flatShading: true,
  });
  disposables.push(groundGeo, groundMat);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(centerX, 15, centerZ);
  ground.receiveShadow = true;
  group.add(ground);

  // Pokémon Centre & Arena
  const centerGeo = new THREE.BoxGeometry(32, 20, 32);
  const roofGeo = new THREE.ConeGeometry(24, 12, 4);
  roofGeo.rotateY(Math.PI / 4);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
  disposables.push(centerGeo, roofGeo, wallMat, roofMat);

  const pc = new THREE.Mesh(centerGeo, wallMat);
  pc.position.set(centerX, 25, centerZ);
  group.add(pc);

  const pcRoof = new THREE.Mesh(roofGeo, roofMat);
  pcRoof.position.set(centerX, 41, centerZ);
  group.add(pcRoof);

  // Animated Pokémon / trainers
  const creatureGeo = new THREE.SphereGeometry(2.5, 10, 10);
  const creatureMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, emissive: 0xca8a04, emissiveIntensity: 0.2 });
  disposables.push(creatureGeo, creatureMat);

  const creatureNodes: Array<{ mesh: THREE.Mesh; baseAngle: number; radius: number }> = [];
  for (let i = 0; i < 10; i++) {
    const mesh = new THREE.Mesh(creatureGeo, creatureMat);
    const baseAngle = (i / 10) * Math.PI * 2;
    const radius = 60 + (i * 14);
    mesh.position.set(centerX + Math.cos(baseAngle) * radius, 18, centerZ + Math.sin(baseAngle) * radius);
    group.add(mesh);
    creatureNodes.push({ mesh, baseAngle, radius });
  }

  return {
    group,
    getGroundHeightAt: (x: number, z: number) => {
      const dist = Math.hypot(x - centerX, z - centerZ);
      if (dist <= regionRadius) return 15;
      return -999;
    },
    update: (_dt: number, timeSec: number) => {
      for (const cn of creatureNodes) {
        const angle = cn.baseAngle + timeSec * 0.5;
        cn.mesh.position.x = centerX + Math.cos(angle) * cn.radius;
        cn.mesh.position.z = centerZ + Math.sin(angle) * cn.radius;
        cn.mesh.position.y = 18 + Math.abs(Math.sin(timeSec * 7 + cn.baseAngle)) * 4;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
