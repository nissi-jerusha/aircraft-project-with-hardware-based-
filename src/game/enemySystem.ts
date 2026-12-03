import * as THREE from 'three';
import { createAlienCraft } from './alienModels';
import { segmentIntersectsSphere } from './combatMath';
import {
  buildWaveArchetypes,
  computeProgressionState,
  getDifficultyTuning,
  getEnemySpawnOffset,
  stepEnemyCombatState,
} from './progressionMath';
import { soundEngine } from './soundEffects';
import type {
  DifficultyLevel,
  EnemyArchetype,
  EnemyCombatState,
  MissionMode,
  TargetHudMarker,
  ThreatDirectionIndicator,
} from './types';
import type { CombatVfxPool } from './vfxPool';

export interface EnemyActor {
  id: string;
  callsign: string;
  archetype: EnemyArchetype;
  combatState: EnemyCombatState;
  stateTimer: number;
  role: 'front' | 'flank_left' | 'flank_right' | 'rear';
  pairOffset: number;
  evadeSide: number;
  underFireTimer: number;
  mesh: THREE.Group;
  mixer: THREE.AnimationMixer;
  flashMaterials: THREE.MeshStandardMaterial[];
  exhaustColor: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  speed: number;
  hp: number;
  maxHp: number;
  hitRadius: number;
  fireCooldown: number;
  missileCooldown: number;
  orbitPhase: number;
  entryProgress: number;
  smokeTimer: number;
  bankAngle: number;
  koTimer: number;
  isDying: boolean;
  hitFlashTimer: number;
  hitRecoilTimer: number;
}

const CALLSIGNS: Record<EnemyArchetype, string[]> = {
  scout: ['XENO-S1', 'DART-S2', 'WISP-S4', 'GLINT-S7'],
  interceptor: ['RAZOR-I1', 'TALON-I3', 'SCYTHE-I5', 'NOVA-I8'],
  heavy: ['GOLIATH-H1', 'TITAN-H4', 'BASTION-H9'],
  drone: ['SWARM-D1', 'MITE-D2', 'SPARK-D3', 'VECTOR-D6'],
};

export function getDifficultyConfig(difficulty: DifficultyLevel) {
  return getDifficultyTuning(difficulty);
}

export class EnemySquadronManager {
  public readonly enemies: EnemyActor[] = [];
  private readonly root = new THREE.Group();
  private wave = 1;
  private spawnIndex = 0;

  private readonly _toPlayer = new THREE.Vector3();
  private readonly _toPlayerNorm = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _prevForward = new THREE.Vector3();
  private readonly _playerRight = new THREE.Vector3();
  private readonly _targetPos = new THREE.Vector3();
  private readonly _targetDir = new THREE.Vector3();
  private readonly _lookMat = new THREE.Matrix4();
  private readonly _targetQuat = new THREE.Quaternion();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _proj = new THREE.Vector3();
  private readonly _bulletVel = new THREE.Vector3();
  private readonly _hitEmissive = new THREE.Color(0xff7b29);
  private readonly _zeroEmissive = new THREE.Color(0x000000);

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
  }

  public getWave(): number {
    return this.wave;
  }

  public getActiveCount(): number {
    return this.enemies.filter((e) => !e.isDying).length;
  }

  public reset(
    playerPos: THREE.Vector3,
    difficulty: DifficultyLevel = 'beginner',
    missionMode: MissionMode = 'combat',
    playerForward?: THREE.Vector3,
  ): void {
    this.clear();
    this.wave = 1;
    this.spawnIndex = 0;
    if (missionMode === 'combat') {
      this.spawnWave(this.wave, playerPos, difficulty, playerForward);
    }
  }

  public clear(): void {
    for (const e of this.enemies) {
      e.mixer.stopAllAction();
      this.root.remove(e.mesh);
    }
    this.enemies.length = 0;
  }

  public spawnWave(
    waveNum: number,
    playerPos: THREE.Vector3,
    difficulty: DifficultyLevel = 'beginner',
    playerForward?: THREE.Vector3,
  ): void {
    this.wave = waveNum;
    const cfg = getDifficultyTuning(difficulty);
    const archetypes = buildWaveArchetypes(difficulty, waveNum);
    const total = archetypes.length;

    const fwd = playerForward
      ? this._forward.copy(playerForward).normalize()
      : this._forward.set(0, 0, -1);
    const right = this._playerRight.crossVectors(fwd, this._up).normalize();

    for (let i = 0; i < total; i++) {
      const archetype = archetypes[i];
      const offset = getEnemySpawnOffset(i, total, cfg.frontStandoffDistance);

      const spawnPos = new THREE.Vector3()
        .copy(playerPos)
        .addScaledVector(fwd, offset.forwardDist)
        .addScaledVector(right, offset.lateralDist);
      spawnPos.y = Math.max(98, playerPos.y + offset.verticalDist);

      const pairOffset = (i % 2 === 0 ? -1 : 1) * (18 + (i % 3) * 10);
      this.spawnEnemy(archetype, spawnPos, playerPos, cfg, offset.role, pairOffset);
    }
  }

  private spawnEnemy(
    archetype: EnemyArchetype,
    pos: THREE.Vector3,
    playerPos: THREE.Vector3,
    cfg: ReturnType<typeof getDifficultyTuning>,
    role: 'front' | 'flank_left' | 'flank_right' | 'rear',
    pairOffset: number,
  ): void {
    this.spawnIndex += 1;
    const rig = createAlienCraft(archetype);
    rig.group.position.copy(pos);
    rig.group.scale.setScalar(0.15);
    this.root.add(rig.group);

    const maxHp = cfg.hpByArchetype[archetype];
    const speed = cfg.speedByArchetype[archetype];
    const hitRadius = cfg.hitRadiusByArchetype[archetype];

    const quat = new THREE.Quaternion();
    this._lookMat.lookAt(pos, playerPos, this._up);
    quat.setFromRotationMatrix(this._lookMat);

    const pool = CALLSIGNS[archetype];
    const callsign = pool[this.spawnIndex % pool.length];

    this.enemies.push({
      id: `enemy-${this.spawnIndex}`,
      callsign,
      archetype,
      combatState: role === 'front' ? 'detect' : 'patrol',
      stateTimer: role === 'front' ? 0.45 : 0.9,
      role,
      pairOffset,
      evadeSide: this.spawnIndex % 2 === 0 ? 1 : -1,
      underFireTimer: 0,
      mesh: rig.group,
      mixer: rig.mixer,
      flashMaterials: rig.flashMaterials,
      exhaustColor: rig.exhaustColor,
      pos,
      quat,
      speed,
      hp: maxHp,
      maxHp,
      hitRadius,
      fireCooldown: 1.1 + Math.random() * cfg.fireCooldownByArchetype[archetype],
      missileCooldown: cfg.missileCooldownSec * (0.65 + Math.random() * 0.45),
      orbitPhase: this.spawnIndex * 1.18,
      entryProgress: 0.12,
      smokeTimer: 0,
      bankAngle: 0,
      koTimer: 0,
      isDying: false,
      hitFlashTimer: 0,
      hitRecoilTimer: 0,
    });
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerForward: THREE.Vector3,
    vfx: CombatVfxPool,
    onEnemyKilled: (enemy: EnemyActor) => void,
    onPlayerHitByGun: (dmg: number) => void,
    confirmedKills: number,
    missionMode: MissionMode = 'combat',
    holdFire = false,
  ): void {
    if (missionMode === 'freeflight') {
      if (this.enemies.length > 0) this.clear();
      return;
    }

    const progression = computeProgressionState(confirmedKills);
    const cfg = getDifficultyTuning(progression.tier);

    if (this.enemies.length === 0 && !holdFire) {
      this.spawnWave(this.wave + 1, playerPos, progression.tier, playerForward);
    }

    this._playerRight.crossVectors(playerForward, this._up).normalize();
    let activeAttackers = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      e.mixer.update(dt);

      if (e.isDying) {
        e.koTimer -= dt;
        e.pos.y -= 28 * dt;
        e.mesh.position.copy(e.pos);
        e.mesh.rotation.z += dt * 7.2;
        e.mesh.rotation.x += dt * 3.1;
        if (Math.random() < 0.45) {
          vfx.spawnDamageSmoke(e.pos);
        }
        if (e.koTimer <= 0) {
          vfx.spawnExplosion(e.pos, true, e.exhaustColor);
          soundEngine.playExplosion(true);
          e.mixer.stopAllAction();
          this.root.remove(e.mesh);
          this.enemies.splice(i, 1);
          onEnemyKilled(e);
        }
        continue;
      }

      if (e.entryProgress < 1) {
        e.entryProgress = Math.min(1, e.entryProgress + dt * 2.1);
        const ease = 1 - Math.pow(1 - e.entryProgress, 3);
        e.mesh.scale.setScalar(0.15 + 0.85 * ease);
      }

      if (e.hp < e.maxHp * 0.58) {
        e.smokeTimer += dt;
        if (e.smokeTimer >= 0.09) {
          e.smokeTimer = 0;
          vfx.spawnDamageSmoke(e.pos);
        }
      }

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        const intensity = (e.hitFlashTimer / 0.14) * 0.72;
        for (const mat of e.flashMaterials) {
          mat.emissive.copy(
            e.hitFlashTimer > 0 ? this._hitEmissive : this._zeroEmissive,
          );
          mat.emissiveIntensity = intensity;
        }
      }
      if (e.hitRecoilTimer > 0) {
        e.hitRecoilTimer = Math.max(0, e.hitRecoilTimer - dt);
      }
      if (e.underFireTimer > 0) {
        e.underFireTimer = Math.max(0, e.underFireTimer - dt);
      }

      // Check if player bullets are passing close to this enemy to trigger evasive break
      if (!holdFire) {
        for (const b of vfx.bullets) {
          if (!b.active || !b.isPlayer) continue;
          if (b.pos.distanceToSquared(e.pos) < 34 * 34) {
            e.underFireTimer = 0.35;
            break;
          }
        }
      }

      const driftRate =
        e.archetype === 'drone' ? 1.4 : e.archetype === 'interceptor' ? 0.9 : 0.55;
      e.orbitPhase += dt * driftRate * (0.72 + cfg.turnRateScale * 0.42);
      this._toPlayer.subVectors(playerPos, e.pos);
      const dist = Math.max(0.01, this._toPlayer.length());
      this._toPlayerNorm.copy(this._toPlayer).divideScalar(dist);

      this._prevForward.set(0, 0, -1).applyQuaternion(e.quat).normalize();
      const aimDot = this._prevForward.dot(this._toPlayerNorm);

      // Update 7-state combat AI machine
      if (!holdFire) {
        const aiNext = stepEnemyCombatState({
          state: e.combatState,
          stateTimer: e.stateTimer,
          distance: dist,
          aimDot,
          underPlayerFire: e.underFireTimer > 0,
          dt,
        });
        if (aiNext.state === 'evade' && e.combatState !== 'evade') {
          e.evadeSide = -e.evadeSide;
        }
        e.combatState = aiNext.state;
        e.stateTimer = aiNext.stateTimer;
      }

      // Speed profile by combat state
      const baseSpeed = cfg.speedByArchetype[e.archetype];
      const stateSpeedMult =
        e.combatState === 'pursue'
          ? 1.18
          : e.combatState === 'evade'
            ? 1.28
            : e.combatState === 'attack'
              ? 0.96
              : e.combatState === 'patrol'
                ? 0.85
                : 1.04;
      const targetSpeed = baseSpeed * stateSpeedMult;
      e.speed += (targetSpeed - e.speed) * Math.min(1, dt * 2.6);

      // Compute steering destination from current combat state & formation role
      if (holdFire) {
        this._targetPos.set(
          playerPos.x + Math.cos(e.orbitPhase) * 260,
          Math.max(185, playerPos.y + 135),
          playerPos.z + Math.sin(e.orbitPhase) * 260,
        );
      } else if (e.combatState === 'patrol') {
        this._targetPos.set(
          playerPos.x + Math.cos(e.orbitPhase * 0.7) * 420,
          Math.max(115, playerPos.y + 35),
          playerPos.z + Math.sin(e.orbitPhase * 0.7) * 420,
        );
      } else if (e.combatState === 'detect' || e.combatState === 'pursue') {
        // Active intercept lead ahead of player + pair formation offset
        const leadDist = e.role === 'rear' ? -28 : 42;
        this._targetPos
          .copy(playerPos)
          .addScaledVector(playerForward, leadDist)
          .addScaledVector(this._playerRight, e.pairOffset);
        this._targetPos.y = Math.max(92, playerPos.y + Math.sin(e.orbitPhase) * 18);
      } else if (e.combatState === 'position') {
        // Move into coordinated flanking / rear-quarter / head-on attack corridor
        const corDist =
          e.role === 'rear'
            ? -115
            : e.role === 'flank_left' || e.role === 'flank_right'
              ? 45
              : Math.min(185, cfg.frontStandoffDistance);
        const corLat =
          e.role === 'flank_left'
            ? -95 + e.pairOffset * 0.6
            : e.role === 'flank_right'
              ? 95 + e.pairOffset * 0.6
              : e.pairOffset + Math.sin(e.orbitPhase) * 32;
        this._targetPos
          .copy(playerPos)
          .addScaledVector(playerForward, corDist)
          .addScaledVector(this._playerRight, corLat);
        this._targetPos.y = Math.max(92, playerPos.y + Math.cos(e.orbitPhase) * 22);
      } else if (e.combatState === 'attack') {
        // Point straight onto lead firing solution against player
        this._targetPos.copy(playerPos).addScaledVector(playerForward, 18);
      } else if (e.combatState === 'evade') {
        // High-G break turn + climb/dive away from player gun line
        this._targetPos
          .copy(e.pos)
          .addScaledVector(this._playerRight, e.evadeSide * 140)
          .addScaledVector(playerForward, -65);
        this._targetPos.y = Math.max(98, e.pos.y + e.evadeSide * 42);
      } else {
        // return_pursuit: arc smoothly out and prepare next pursuit pass
        this._targetPos
          .copy(playerPos)
          .addScaledVector(playerForward, 145)
          .addScaledVector(this._playerRight, e.evadeSide * 115);
        this._targetPos.y = Math.max(104, playerPos.y + 34);
      }

      this._targetDir.subVectors(this._targetPos, e.pos).normalize();
      if (e.pos.y < 84 && this._targetDir.y < 0.25) {
        this._targetDir.y = 0.35;
        this._targetDir.normalize();
      }

      this._lookMat.lookAt(
        e.pos,
        this._proj.copy(e.pos).add(this._targetDir),
        this._up,
      );
      this._targetQuat.setFromRotationMatrix(this._lookMat);
      const baseTurnRate =
        e.combatState === 'evade'
          ? 2.8
          : e.archetype === 'drone'
            ? 2.35
            : e.archetype === 'interceptor'
              ? 1.95
              : e.archetype === 'heavy'
                ? 1.25
                : 1.5;
      e.quat.slerp(
        this._targetQuat,
        Math.min(1, dt * baseTurnRate * cfg.turnRateScale),
      );

      this._forward.set(0, 0, -1).applyQuaternion(e.quat).normalize();
      const turnCrossY =
        this._prevForward.z * this._forward.x -
        this._prevForward.x * this._forward.z;
      const evadeRoll = e.combatState === 'evade' ? e.evadeSide * 0.72 : 0;
      const desiredBank = THREE.MathUtils.clamp(
        turnCrossY * 26 + evadeRoll,
        -0.78,
        0.78,
      );
      e.bankAngle += (desiredBank - e.bankAngle) * Math.min(1, dt * 6.5);

      e.pos.addScaledVector(this._forward, e.speed * dt);
      e.mesh.position.copy(e.pos);
      e.mesh.quaternion.copy(e.quat);

      // Smooth damped roll kick on hit instead of high-frequency flickering
      const hitRollOffset =
        e.hitRecoilTimer > 0 ? (e.hitRecoilTimer / 0.18) * 0.26 : 0;
      e.mesh.rotateZ(e.bankAngle + hitRollOffset);

      if (holdFire) continue;

      const updatedAimDot = this._forward.dot(this._toPlayerNorm);
      e.fireCooldown -= dt;
      e.missileCooldown -= dt;

      const canAttack =
        (e.combatState === 'attack' || e.combatState === 'position') &&
        activeAttackers < cfg.maxSimultaneousAttackers &&
        dist < 460 &&
        updatedAimDot > 0.68;

      if (canAttack) {
        activeAttackers += 1;

        if (cfg.allowMissiles && e.missileCooldown <= 0 && dist > 125) {
          e.missileCooldown = cfg.missileCooldownSec;
          const missileVel = this._forward.clone().multiplyScalar(112);
          const launchOrigin = e.pos.clone().addScaledVector(this._forward, 5.5);
          vfx.spawnMissile(launchOrigin, missileVel);
          vfx.spawnMuzzleFlash(launchOrigin, this._forward);
          soundEngine.playMissileAlert();
        } else if (e.fireCooldown <= 0 && dist < 370) {
          e.fireCooldown = cfg.fireCooldownByArchetype[e.archetype];
          const bulletSpeed =
            progression.tier === 'beginner'
              ? 185
              : progression.tier === 'medium'
                ? 220
                : 245;
          const spread =
            progression.tier === 'beginner'
              ? 0.14
              : progression.tier === 'medium'
                ? 0.09
                : 0.065;
          this._bulletVel
            .copy(this._toPlayerNorm)
            .addScaledVector(
              this._proj.set(
                (Math.random() - 0.5) * spread,
                (Math.random() - 0.5) * spread,
                (Math.random() - 0.5) * spread,
              ),
              1,
            )
            .normalize()
            .multiplyScalar(bulletSpeed);
          const muzzlePos = e.pos.clone().addScaledVector(this._forward, 4.6);
          vfx.spawnBullet(muzzlePos, this._bulletVel, false, e.exhaustColor);
          vfx.spawnMuzzleFlash(muzzlePos, this._forward);
        }
      }
    }

    if (holdFire) return;

    for (const b of vfx.bullets) {
      if (!b.active || b.isPlayer) continue;
      if (
        segmentIntersectsSphere(
          b.prevPos.x,
          b.prevPos.y,
          b.prevPos.z,
          b.pos.x,
          b.pos.y,
          b.pos.z,
          playerPos.x,
          playerPos.y,
          playerPos.z,
          4.0,
        )
      ) {
        b.active = false;
        vfx.spawnExplosion(b.pos, false);
        onPlayerHitByGun(cfg.gunDamage);
      }
    }
  }

  public checkPlayerBullets(
    vfx: CombatVfxPool,
    onHit: (enemy: EnemyActor, killed: boolean) => void,
  ): void {
    for (const b of vfx.bullets) {
      if (!b.active || !b.isPlayer) continue;
      for (const e of this.enemies) {
        if (e.isDying) continue;
        if (
          segmentIntersectsSphere(
            b.prevPos.x,
            b.prevPos.y,
            b.prevPos.z,
            b.pos.x,
            b.pos.y,
            b.pos.z,
            e.pos.x,
            e.pos.y,
            e.pos.z,
            e.hitRadius,
          )
        ) {
          b.active = false;
          e.hp -= 26;
          e.hitFlashTimer = 0.14;
          e.hitRecoilTimer = 0.18;
          e.underFireTimer = 0.6;
          this._proj.copy(b.vel).normalize().multiplyScalar(2.4);
          e.pos.add(this._proj);
          vfx.spawnExplosion(b.pos, false);

          if (e.hp <= 0) {
            e.hp = 0;
            e.isDying = true;
            e.koTimer = 0.44;
            onHit(e, true);
          } else {
            onHit(e, false);
          }
          break;
        }
      }
    }
  }

  public computeHudMarkers(
    camera: THREE.Camera,
    playerPos: THREE.Vector3,
    playerForward: THREE.Vector3,
    missiles: CombatVfxPool['missiles'],
  ): {
    markers: TargetHudMarker[];
    lockedId: string | null;
    enemyLockWarning: boolean;
    lockingEnemyCallsign: string | null;
    threatIndicators: ThreatDirectionIndicator[];
  } {
    const markers: TargetHudMarker[] = [];
    const threatIndicators: ThreatDirectionIndicator[] = [];
    let bestLockScore = -Infinity;
    let lockedId: string | null = null;
    let enemyLockWarning = false;
    let lockingEnemyCallsign: string | null = null;

    this._playerRight.crossVectors(playerForward, this._up).normalize();

    for (const e of this.enemies) {
      if (e.isDying) continue;
      this._toPlayer.subVectors(e.pos, playerPos);
      const distance = Math.max(0.01, this._toPlayer.length());
      this._toPlayerNorm.copy(this._toPlayer).divideScalar(distance);
      const align = this._toPlayerNorm.dot(playerForward);

      // Check if this enemy's nose is aiming at the player in attack/position state
      this._forward.set(0, 0, -1).applyQuaternion(e.quat).normalize();
      const enemyAimAtPlayer = this._forward.dot(
        this._proj.copy(this._toPlayerNorm).negate(),
      );
      const isLockingPlayer =
        (e.combatState === 'attack' || e.combatState === 'position') &&
        enemyAimAtPlayer > 0.78 &&
        distance < 450;

      if (isLockingPlayer) {
        enemyLockWarning = true;
        if (!lockingEnemyCallsign) lockingEnemyCallsign = e.callsign;
      }

      if (isLockingPlayer || align < 0.25) {
        const rightComp = this._toPlayerNorm.dot(this._playerRight);
        const fwdComp = align;
        const angleRad = Math.atan2(rightComp, fwdComp);
        threatIndicators.push({
          id: `threat-${e.id}`,
          kind: isLockingPlayer ? 'enemy_lock' : 'rear_attacker',
          label: `${e.callsign} ${Math.round(distance)}m`,
          angleRad,
          distance: Math.round(distance),
        });
      }

      this._proj.copy(e.pos).project(camera);
      const inFront = this._proj.z >= -1 && this._proj.z <= 1;
      const screenX = (this._proj.x + 1) * 0.5;
      const screenY = (1 - this._proj.y) * 0.5;

      const lockScore = align * 2.2 - distance / 1400;
      if (inFront && align > 0.78 && lockScore > bestLockScore) {
        bestLockScore = lockScore;
        lockedId = e.id;
      }

      markers.push({
        id: e.id,
        callsign: e.callsign,
        archetype: e.archetype,
        combatState: e.combatState,
        screenX: Math.max(0.04, Math.min(0.96, screenX)),
        screenY: Math.max(0.06, Math.min(0.92, screenY)),
        inFront,
        distance,
        hp: e.hp,
        maxHp: e.maxHp,
        isLocked: false,
      });
    }

    for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i];
      if (!m.active) continue;
      this._toPlayer.subVectors(m.pos, playerPos);
      const dist = Math.max(0.01, this._toPlayer.length());
      this._toPlayerNorm.copy(this._toPlayer).divideScalar(dist);
      const angleRad = Math.atan2(
        this._toPlayerNorm.dot(this._playerRight),
        this._toPlayerNorm.dot(playerForward),
      );
      threatIndicators.push({
        id: `missile-${i}`,
        kind: 'missile',
        label: `MSL ${Math.round(dist)}m`,
        angleRad,
        distance: Math.round(dist),
      });
    }

    if (lockedId) {
      for (const m of markers) {
        if (m.id === lockedId) m.isLocked = true;
      }
    }

    return {
      markers,
      lockedId,
      enemyLockWarning,
      lockingEnemyCallsign,
      threatIndicators: threatIndicators.slice(0, 6),
    };
  }
}
