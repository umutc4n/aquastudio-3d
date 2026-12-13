import * as THREE from 'three';
import { cmToFishScale } from '../data/fishSpecies';
import { FishSpecies } from '../types/aquarium';
import { getSandHeight, TANK_DIMENSIONS } from './constants';
import { BuiltFishRig } from './FishMeshFactory';
import { FoodPellet, WasteParticle } from './ParticleSystem';

export interface TankBehaviorContext {
  obstacleBoxes: THREE.Box3[];
  anemones: THREE.Vector3[];
  rocks: THREE.Vector3[];
  foodPellets: FoodPellet[];
  settledWaste: WasteParticle[];
  waterLevel: number;
  filterRunning: boolean;
  onEatFood: (pellet: FoodPellet) => void;
  onProduceWaste: (pos: THREE.Vector3) => void;
  onCleanWaste: (waste: WasteParticle) => void;
  onGrazeAlgae: (amount: number) => void;
  onPredation: (predator: FishEntity, prey: FishEntity) => void;
}

type GlassWall = 'front' | 'left' | 'right';

export class FishEntity {
  public readonly uid: string;
  public readonly species: FishSpecies;
  public readonly rig: BuiltFishRig;
  public readonly position: THREE.Vector3;
  public readonly velocity: THREE.Vector3;
  public sizeCm: number;
  public alive = true;
  public hunger = 30 + Math.random() * 18; // 0 (full) .. 100 (starving)

  private huntCooldown = 2.5 + Math.random() * 2.5;
  private targetDirection = new THREE.Vector3(1, 0, 0);
  private wanderTimer = 0;
  private digestionTimer = 8 + Math.random() * 18;
  private swimPhase = Math.random() * Math.PI * 2;
  private glideCycle = Math.random() * Math.PI * 2;
  private currentSpeed: number;
  private smoothedYaw = 0;
  private smoothedPitch = 0;
  private smoothedRoll = 0;

  // Species-specific state machine timers
  private surfaceBreathTimer = 14 + Math.random() * 16;
  private surfacing = false;
  private rockTargetIdx = Math.floor(Math.random() * 10);
  private rockSwitchTimer = 5 + Math.random() * 6;

  // Glass-clinging state machine (for Vatoz / Pleco & Lawnmower Blenny)
  private glassState: 'swimming' | 'approaching' | 'clinging' = 'swimming';
  private glassWall: GlassWall = 'front';
  private glassStateTimer = 1.2 + Math.random() * 2.5;
  private glassTarget = new THREE.Vector3();
  private glassCrawlAngle = Math.PI * 0.45;
  private glassTurnTimer = 2.0;

  private readonly tmpVec = new THREE.Vector3();
  private readonly desiredDir = new THREE.Vector3();
  private readonly basisMat = new THREE.Matrix4();
  private readonly targetQuat = new THREE.Quaternion();
  private readonly basisRight = new THREE.Vector3();
  private readonly basisUp = new THREE.Vector3();
  private readonly basisFwd = new THREE.Vector3();

  constructor(
    uid: string,
    species: FishSpecies,
    rig: BuiltFishRig,
    startPos: THREE.Vector3,
    sizeCm: number
  ) {
    this.uid = uid;
    this.species = species;
    this.rig = rig;
    this.sizeCm = sizeCm;
    this.position = startPos.clone();
    this.currentSpeed = species.speed * 0.65;
    this.rig.root.scale.setScalar(cmToFishScale(sizeCm));

    const angle = Math.random() * Math.PI * 2;
    this.velocity = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
      .normalize()
      .multiplyScalar(this.currentSpeed);
    this.targetDirection.copy(this.velocity).normalize();
    this.smoothedYaw = Math.atan2(this.velocity.x, this.velocity.z);
    this.rig.root.position.copy(this.position);

    // Let glass-cleaners promptly seek a glass wall so users observe authentic glass clinging quickly
    if (species.behavior === 'glass-cleaner') {
      this.glassStateTimer = 0.8 + Math.random() * 2.2;
    }
  }

  public setSizeCm(cm: number): void {
    this.sizeCm = cm;
    this.rig.root.scale.setScalar(cmToFishScale(cm));
  }

  public canHunt(other: FishEntity): boolean {
    if (!this.alive || !other.alive || other === this) return false;
    if (!this.species.preyMaxRatio || this.species.huntHungerThreshold === undefined) return false;
    // Only actively hunts once biological hunger crosses the species' threshold!
    if (this.hunger < this.species.huntHungerThreshold) return false;
    if (other.species.id === this.species.id) return false;
    // Armored plecos resist small/medium predators except large reef sharks
    if (other.species.bodyShape === 'pleco' && this.species.bodyShape !== 'shark') return false;
    return other.sizeCm <= this.sizeCm * this.species.preyMaxRatio;
  }

  private getPreferredYRange(waterLevel: number): { minY: number; maxY: number } {
    const floor = getSandHeight(this.position.x, this.position.z) + 0.22;
    const top = waterLevel - 0.42;
    switch (this.species.swimZone) {
      case 'top':
        return { minY: Math.max(floor + 0.8, waterLevel * 0.56), maxY: top };
      case 'bottom':
        return { minY: floor, maxY: Math.min(floor + 0.55, waterLevel * 0.36) };
      case 'mid':
      default:
        return { minY: Math.max(floor + 0.45, waterLevel * 0.3), maxY: top - 0.45 };
    }
  }

  private pickGlassWallTarget(waterLevel: number): void {
    const walls: GlassWall[] = ['front', 'front', 'left', 'right'];
    this.glassWall = walls[Math.floor(Math.random() * walls.length)];
    const halfW = TANK_DIMENSIONS.width * 0.5;
    const halfD = TANK_DIMENSIONS.depth * 0.5;
    const minY = 0.85;
    const maxY = Math.max(minY + 0.6, waterLevel - 0.65);
    const y = minY + Math.random() * (maxY - minY);

    if (this.glassWall === 'front') {
      const x = (Math.random() - 0.5) * Math.max(1, TANK_DIMENSIONS.width - 1.8);
      this.glassTarget.set(x, y, halfD - 0.085);
    } else if (this.glassWall === 'left') {
      const z = (Math.random() - 0.5) * Math.max(0.8, TANK_DIMENSIONS.depth - 1.4);
      this.glassTarget.set(-halfW + 0.085, y, z);
    } else {
      const z = (Math.random() - 0.5) * Math.max(0.8, TANK_DIMENSIONS.depth - 1.4);
      this.glassTarget.set(halfW - 0.085, y, z);
    }
    this.glassCrawlAngle = (Math.random() * 0.8 + 0.1) * Math.PI;
  }

  private updateGlassCleaner(dt: number, ctx: TankBehaviorContext): boolean {
    const halfW = TANK_DIMENSIONS.width * 0.5;
    const halfD = TANK_DIMENSIONS.depth * 0.5;
    const minY = 0.72;
    const maxY = Math.max(minY + 0.5, ctx.waterLevel - 0.55);

    this.glassStateTimer -= dt;

    if (this.glassState === 'swimming') {
      if (this.glassStateTimer <= 0) {
        this.pickGlassWallTarget(ctx.waterLevel);
        this.glassState = 'approaching';
        this.glassStateTimer = 7.0;
      }
      return false; // Run normal swimming until approaching/clinging
    }

    if (this.glassState === 'approaching') {
      const toTarget = this.tmpVec.subVectors(this.glassTarget, this.position);
      const dist = toTarget.length();
      if (dist < 0.24 || this.glassStateTimer <= 0) {
        this.position.copy(this.glassTarget);
        this.glassState = 'clinging';
        this.glassStateTimer = 9 + Math.random() * 9;
        this.glassTurnTimer = 2.0 + Math.random() * 2.5;
        return true;
      }
      toTarget.divideScalar(dist);
      this.velocity.lerp(toTarget.multiplyScalar(this.species.speed * 1.15), Math.min(1, dt * 3.5));
      this.position.addScaledVector(this.velocity, dt);
      this.rig.root.position.copy(this.position);

      const yaw = Math.atan2(this.velocity.x, this.velocity.z);
      const pitch = -Math.atan2(this.velocity.y, Math.max(0.1, Math.hypot(this.velocity.x, this.velocity.z))) * 0.65;
      this.rig.root.rotation.set(pitch, yaw, 0, 'YXZ');
      this.animateFins(dt, 1.0);
      return true;
    }

    // CLINGING TO GLASS WALL & ACTIVELY SCRAPING GREEN ALGAE!
    if (this.glassStateTimer <= 0) {
      this.glassState = 'swimming';
      this.glassStateTimer = 5 + Math.random() * 6;
      // Detach gently back into the tank
      if (this.glassWall === 'front') this.velocity.set(0, -0.1, -0.6);
      else if (this.glassWall === 'left') this.velocity.set(0.6, -0.1, 0);
      else this.velocity.set(-0.6, -0.1, 0);
      return false;
    }

    // Periodically adjust slow grazing crawl angle along the glass plane
    this.glassTurnTimer -= dt;
    if (this.glassTurnTimer <= 0) {
      this.glassTurnTimer = 1.8 + Math.random() * 2.8;
      this.glassCrawlAngle += (Math.random() - 0.5) * 1.4;
    }

    const crawlSpeed = 0.22;
    const du = Math.cos(this.glassCrawlAngle) * crawlSpeed;
    const dv = Math.sin(this.glassCrawlAngle) * crawlSpeed;

    // Wall inward normal (dorsal back faces INTO the tank; flat belly & sucker mouth press ONTO glass!)
    if (this.glassWall === 'front') {
      this.position.z = halfD - 0.075;
      this.position.x += du * dt;
      this.position.y += dv * dt;
      const limitX = Math.max(0.6, halfW - 0.75);
      if (this.position.x > limitX || this.position.x < -limitX) {
        this.position.x = THREE.MathUtils.clamp(this.position.x, -limitX, limitX);
        this.glassCrawlAngle = Math.PI - this.glassCrawlAngle;
      }
      if (this.position.y > maxY || this.position.y < minY) {
        this.position.y = THREE.MathUtils.clamp(this.position.y, minY, maxY);
        this.glassCrawlAngle = -this.glassCrawlAngle;
      }
      this.basisUp.set(0, 0, -1);
      this.basisFwd.set(Math.cos(this.glassCrawlAngle), Math.sin(this.glassCrawlAngle), 0).normalize();
    } else if (this.glassWall === 'left') {
      this.position.x = -halfW + 0.075;
      this.position.z += du * dt;
      this.position.y += dv * dt;
      const limitZ = Math.max(0.5, halfD - 0.65);
      if (this.position.z > limitZ || this.position.z < -limitZ) {
        this.position.z = THREE.MathUtils.clamp(this.position.z, -limitZ, limitZ);
        this.glassCrawlAngle = Math.PI - this.glassCrawlAngle;
      }
      if (this.position.y > maxY || this.position.y < minY) {
        this.position.y = THREE.MathUtils.clamp(this.position.y, minY, maxY);
        this.glassCrawlAngle = -this.glassCrawlAngle;
      }
      this.basisUp.set(1, 0, 0);
      this.basisFwd.set(0, Math.sin(this.glassCrawlAngle), Math.cos(this.glassCrawlAngle)).normalize();
    } else {
      this.position.x = halfW - 0.075;
      this.position.z += du * dt;
      this.position.y += dv * dt;
      const limitZ = Math.max(0.5, halfD - 0.65);
      if (this.position.z > limitZ || this.position.z < -limitZ) {
        this.position.z = THREE.MathUtils.clamp(this.position.z, -limitZ, limitZ);
        this.glassCrawlAngle = Math.PI - this.glassCrawlAngle;
      }
      if (this.position.y > maxY || this.position.y < minY) {
        this.position.y = THREE.MathUtils.clamp(this.position.y, minY, maxY);
        this.glassCrawlAngle = -this.glassCrawlAngle;
      }
      this.basisUp.set(-1, 0, 0);
      this.basisFwd.set(0, Math.sin(this.glassCrawlAngle), Math.cos(this.glassCrawlAngle)).normalize();
    }

    // Orthonormal right-handed basis: local -Y (sucker mouth & flat belly) pressed flush onto glass!
    this.basisRight.crossVectors(this.basisUp, this.basisFwd).normalize();
    this.basisMat.makeBasis(this.basisRight, this.basisUp, this.basisFwd);
    this.targetQuat.setFromRotationMatrix(this.basisMat);

    this.rig.root.position.copy(this.position);
    this.rig.root.quaternion.slerp(this.targetQuat, Math.min(1, dt * 7.5));

    // Gentle tail & pectoral rasp movement while clinging and grazing algae off the glass
    this.animateFins(dt, 0.28);
    ctx.onGrazeAlgae(dt * 0.42);
    return true;
  }

  private animateFins(dt: number, thrust: number): void {
    const wiggleBoost = this.species.behavior === 'anemone-host' ? 1.38 : 1.0;
    this.swimPhase += dt * (4.0 + thrust * 5.0) * wiggleBoost;

    // Live vertex-based serpentine S-wave spine deformation for Fire Eel & Reef Shark!
    if (this.rig.baseBodyPositions) {
      const pos = this.rig.bodyMesh.geometry.attributes.position as THREE.BufferAttribute;
      const base = this.rig.baseBodyPositions;
      const len = this.rig.spineLength;
      const isEel = this.species.bodyShape === 'eel';
      const waveFreq = isEel ? 7.6 : 4.2;
      const maxAmp = isEel ? 0.24 : 0.1;

      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        // t = 0 at nose (+len/2), t = 1 at tail base (-len/2)
        const t = Math.max(0, Math.min(1, 0.5 - bz / len));
        // Keep the head & eyes (t <= 0.16) 100% rigid so eyes NEVER shear or clip inside the body!
        const flexT = Math.max(0, (t - 0.16) / 0.84);
        const ampEnvelope = isEel
          ? Math.pow(flexT, 1.25) * maxAmp
          : Math.pow(flexT, 1.7) * maxAmp;
        const offsetX = Math.sin(this.swimPhase - flexT * waveFreq) * ampEnvelope;
        pos.setXYZ(i, bx + offsetX, by, bz);
      }
      pos.needsUpdate = true;

      // Keep rearPivot & tail seamlessly attached to the undulating tail end (flexT = 1)
      const tailOffsetX = Math.sin(this.swimPhase - waveFreq) * maxAmp;
      this.rig.rearPivot.position.x = tailOffsetX;
      this.rig.tailPivot.rotation.y = Math.cos(this.swimPhase - waveFreq) * (isEel ? 0.48 : 0.34);
      this.rig.bodyGroup.rotation.y = 0;
    } else {
      const amp = (0.42 + thrust * 0.62) * wiggleBoost;
      this.rig.bodyGroup.rotation.y = Math.sin(this.swimPhase) * 0.055 * amp;
      this.rig.rearPivot.rotation.y = Math.sin(this.swimPhase - 0.65) * 0.14 * amp;
      this.rig.tailPivot.rotation.y = Math.sin(this.swimPhase - 1.35) * 0.28 * amp;
    }

    const pecAmp = 0.16 + (1.2 - Math.min(1, thrust)) * 0.14;
    this.rig.leftFin.rotation.y = 0.42 + Math.sin(this.swimPhase * 1.15) * pecAmp;
    this.rig.rightFin.rotation.y = -0.42 - Math.sin(this.swimPhase * 1.15) * pecAmp;
  }

  public update(dt: number, allFish: FishEntity[], ctx: TankBehaviorContext): void {
    if (!this.alive) return;
    if (this.huntCooldown > 0) this.huntCooldown -= dt;

    // Natural biological hunger rises steadily over time (faster for active predators & carnivores)
    const hungerRate =
      this.species.trophicRole === 'predator'
        ? 1.9
        : this.species.trophicRole === 'carnivore'
          ? 1.35
          : 0.85;
    this.hunger = Math.min(100, this.hunger + hungerRate * dt);

    // 0. Natural biological digestion & defecation
    this.digestionTimer -= dt;
    if (this.digestionTimer <= 0) {
      this.digestionTimer = 22 + Math.random() * 26;
      const backDir = this.velocity.clone().normalize().multiplyScalar(-0.22 * this.species.scale);
      const wastePos = this.position.clone().add(backDir);
      wastePos.y -= 0.08 * this.species.scale;
      ctx.onProduceWaste(wastePos);
    }

    // 1. Dedicated Glass-Clinging Algae-Cleaner Behavior (Cüce Vatoz & Yosun Blenny)
    if (this.species.behavior === 'glass-cleaner') {
      if (this.updateGlassCleaner(dt, ctx)) {
        return;
      }
    }

    // 2. Calm organic wandering
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer =
        this.species.behavior === 'majestic-hover' || this.species.behavior === 'calm-cruiser'
          ? 3.6 + Math.random() * 4.2
          : 2.2 + Math.random() * 3.2;
      const curAngle = Math.atan2(this.velocity.z, this.velocity.x);
      const turn = (Math.random() - 0.5) * (this.species.behavior === 'reef-patrol' ? 0.85 : 1.15);
      const yBias =
        this.species.swimZone === 'bottom'
          ? (Math.random() - 0.55) * 0.12
          : (Math.random() - 0.5) * 0.2;
      this.targetDirection.set(Math.cos(curAngle + turn), yBias, Math.sin(curAngle + turn)).normalize();
    }

    this.desiredDir.copy(this.targetDirection);

    // 3. Seek food when fed
    let seekingFood = false;
    if (ctx.foodPellets.length > 0) {
      let closest: FoodPellet | null = null;
      let closestDistSq = 18;
      for (const pellet of ctx.foodPellets) {
        if (pellet.eaten) continue;
        const dSq = this.position.distanceToSquared(pellet.position);
        if (dSq < closestDistSq) {
          closestDistSq = dSq;
          closest = pellet;
        }
      }
      if (closest) {
        if (closestDistSq < 0.15) {
          ctx.onEatFood(closest);
          // Eating food satisfies biological hunger and prevents opportunistic hunting!
          this.hunger = Math.max(0, this.hunger - 48);
          this.digestionTimer = Math.min(this.digestionTimer, 4.0 + Math.random() * 5.0);
          if (this.species.preyMaxRatio) {
            this.huntCooldown = Math.max(this.huntCooldown, 9.0);
          }
        } else {
          this.tmpVec.subVectors(closest.position, this.position).normalize();
          this.desiredDir.lerp(this.tmpVec, 0.8);
          seekingFood = true;
        }
      }
    }

    // 3b. Unified Ecological Predation (Predators & hungry opportunistic carnivores like Angelfish!)
    let chasingPrey = false;
    let fleeingPredator = false;

    const canPotentiallyHunt =
      this.species.preyMaxRatio !== undefined &&
      this.species.huntHungerThreshold !== undefined &&
      this.hunger >= this.species.huntHungerThreshold;

    if (canPotentiallyHunt && this.huntCooldown <= 0 && !seekingFood) {
      let targetPrey: FishEntity | null = null;
      let nearestDistSq = this.species.trophicRole === 'predator' ? 28 : 14;
      for (const other of allFish) {
        if (!this.canHunt(other)) continue;
        const dSq = this.position.distanceToSquared(other.position);
        if (dSq < nearestDistSq) {
          nearestDistSq = dSq;
          targetPrey = other;
        }
      }
      if (targetPrey) {
        const catchRadius = (this.rig.root.scale.x + targetPrey.rig.root.scale.x) * 0.34;
        if (nearestDistSq < catchRadius * catchRadius) {
          this.hunger = Math.max(0, this.hunger - 65);
          this.huntCooldown = this.species.trophicRole === 'predator' ? 11 + Math.random() * 8 : 18 + Math.random() * 10;
          this.digestionTimer = Math.min(this.digestionTimer, 5.0);
          ctx.onPredation(this, targetPrey);
        } else {
          this.tmpVec.subVectors(targetPrey.position, this.position).normalize();
          this.desiredDir.lerp(this.tmpVec, 0.85);
          chasingPrey = true;
        }
      }
    }

    // Any fish targeted by a hungry hunter actively detects and flees from it!
    for (const other of allFish) {
      if (!other.canHunt(this)) continue;
      const dSq = this.position.distanceToSquared(other.position);
      if (dSq < 5.2 && dSq > 0.001) {
        const dist = Math.sqrt(dSq);
        this.tmpVec.subVectors(this.position, other.position).divideScalar(dist);
        this.desiredDir.addScaledVector(this.tmpVec, 2.2);
        fleeingPredator = true;
      }
    }

    // 4. Species-Specific Real-World Biological Behaviors!
    let foragingSand = false;

    if (!seekingFood) {
      switch (this.species.behavior) {
        case 'bottom-sifter': {
          // Corydoras: actively seek & clean settled waste on the sand bed + periodic quick surface air gulp
          this.surfaceBreathTimer -= dt;
          if (this.surfaceBreathTimer <= 0) {
            this.surfacing = true;
            this.surfaceBreathTimer = 22 + Math.random() * 18;
          }
          if (this.surfacing) {
            if (this.position.y >= ctx.waterLevel - 0.34) {
              this.surfacing = false;
            } else {
              this.desiredDir.set(this.desiredDir.x * 0.3, 0.92, this.desiredDir.z * 0.3).normalize();
            }
          } else if (ctx.settledWaste.length > 0) {
            let nearestWaste: WasteParticle | null = null;
            let nearestDistSq = 14;
            for (const w of ctx.settledWaste) {
              if (w.cleaned) continue;
              const dSq = this.position.distanceToSquared(w.position);
              if (dSq < nearestDistSq) {
                nearestDistSq = dSq;
                nearestWaste = w;
              }
            }
            if (nearestWaste) {
              if (nearestDistSq < 0.18) {
                ctx.onCleanWaste(nearestWaste);
              } else {
                this.tmpVec.subVectors(nearestWaste.position, this.position).normalize();
                this.desiredDir.lerp(this.tmpVec, 0.78);
                foragingSand = true;
              }
            }
          } else {
            foragingSand = true;
          }
          break;
        }

        case 'surface-labyrinth': {
          // Betta: periodic calm glide to water surface to breathe atmospheric air
          this.surfaceBreathTimer -= dt;
          if (this.surfaceBreathTimer <= 0) {
            this.surfacing = true;
            this.surfaceBreathTimer = 18 + Math.random() * 16;
          }
          if (this.surfacing) {
            if (this.position.y >= ctx.waterLevel - 0.28) {
              this.surfacing = false;
            } else {
              this.desiredDir.set(this.desiredDir.x * 0.4, 0.65, this.desiredDir.z * 0.4).normalize();
            }
          }
          break;
        }

        case 'anemone-host': {
          // Clownfish: affectionately stays near & weaves around its host Sea Anemone
          if (ctx.anemones.length > 0) {
            const home = ctx.anemones[0];
            const dist = this.position.distanceTo(home);
            if (dist > 1.45) {
              this.tmpVec.subVectors(home, this.position).normalize();
              this.desiredDir.lerp(this.tmpVec, 0.55);
            }
          }
          break;
        }

        case 'rock-grazer': {
          // Yellow Tang: patrols between rocks and dips to graze algae off rock surfaces
          if (ctx.rocks.length > 0) {
            this.rockSwitchTimer -= dt;
            if (this.rockSwitchTimer <= 0) {
              this.rockSwitchTimer = 6 + Math.random() * 6;
              this.rockTargetIdx = (this.rockTargetIdx + 1) % ctx.rocks.length;
            }
            const targetRock = ctx.rocks[this.rockTargetIdx % ctx.rocks.length];
            const dist = this.position.distanceTo(targetRock);
            if (dist > 1.2) {
              this.tmpVec.subVectors(targetRock, this.position).normalize();
              this.desiredDir.lerp(this.tmpVec, 0.42);
            } else {
              ctx.onGrazeAlgae(dt * 0.08);
            }
          }
          break;
        }

        case 'cave-dweller': {
          // Royal Gramma: hovers cautiously near rock shelters & arches
          if (ctx.rocks.length > 0) {
            const shelter = ctx.rocks[this.rockTargetIdx % ctx.rocks.length];
            const dist = this.position.distanceTo(shelter);
            if (dist > 1.8) {
              this.tmpVec.subVectors(shelter, this.position).normalize();
              this.desiredDir.lerp(this.tmpVec, 0.48);
            }
          }
          break;
        }

        case 'current-hover': {
          // Firefish Goby: faces gently into the right-side filter outflow current
          if (ctx.filterRunning) {
            this.desiredDir.x += 0.35;
          }
          break;
        }
      }
    }

    // 5. Universal fish-to-fish personal space separation + tight schooling for schooling species
    const schoolPos = new THREE.Vector3();
    const schoolVel = new THREE.Vector3();
    let schoolCount = 0;

    for (const other of allFish) {
      if (other === this) continue;
      const dist = this.position.distanceTo(other.position);
      const minSpace = (this.species.scale + other.species.scale) * 0.44;
      if (dist < minSpace && dist > 0.001) {
        const push = (minSpace - dist) / minSpace;
        this.tmpVec.subVectors(this.position, other.position).divideScalar(dist);
        this.desiredDir.addScaledVector(this.tmpVec, push * 2.4);
      }

      if (this.species.schooling && !seekingFood && other.species.id === this.species.id && dist < 2.6) {
        schoolPos.add(other.position);
        schoolVel.add(other.velocity);
        schoolCount++;
      }
    }

    if (schoolCount > 0) {
      schoolPos.divideScalar(schoolCount);
      schoolVel.divideScalar(schoolCount).normalize();
      const cohesionWeight = this.species.behavior === 'tight-school' ? 0.55 : 0.36;
      const alignWeight = this.species.behavior === 'tight-school' ? 0.65 : 0.45;
      this.tmpVec.subVectors(schoolPos, this.position).normalize();
      this.desiredDir.addScaledVector(this.tmpVec, cohesionWeight);
      this.desiredDir.addScaledVector(schoolVel, alignWeight);
    }

    // 6. Early graceful glass wall & swim-zone containment
    const softW = Math.max(0.5, TANK_DIMENSIONS.width * 0.5 - 1.05);
    const softD = Math.max(0.45, TANK_DIMENSIONS.depth * 0.5 - 0.8);
    const { minY, maxY } = this.getPreferredYRange(ctx.waterLevel);

    if (this.position.x > softW) this.desiredDir.x -= (this.position.x - softW) * 2.6;
    if (this.position.x < -softW) this.desiredDir.x += (-softW - this.position.x) * 2.6;
    if (this.position.z > softD) this.desiredDir.z -= (this.position.z - softD) * 2.8;
    if (this.position.z < -softD) this.desiredDir.z += (-softD - this.position.z) * 2.8;

    if (!seekingFood && !this.surfacing) {
      if (this.position.y > maxY) this.desiredDir.y -= (this.position.y - maxY) * 2.4;
      if (this.position.y < minY) this.desiredDir.y += (minY - this.position.y) * 2.6;
    } else {
      const absFloor = getSandHeight(this.position.x, this.position.z) + 0.22;
      const absTop = ctx.waterLevel - 0.22;
      if (this.position.y > absTop) this.desiredDir.y -= 2.2;
      if (this.position.y < absFloor) this.desiredDir.y += 2.2;
    }

    // 7. True 3D Box3 obstacle avoidance (rocks, driftwood, chest, shipwreck, filter motor & heater)
    const fishRadius = Math.max(0.24, this.species.scale * 0.32);
    const closestPt = new THREE.Vector3();
    for (const box of ctx.obstacleBoxes) {
      box.clampPoint(this.position, closestPt);
      const distSq = this.position.distanceToSquared(closestPt);
      const avoidDist = fishRadius + 0.34;
      if (distSq < avoidDist * avoidDist) {
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const strength = (avoidDist - dist) / avoidDist;
          this.tmpVec.subVectors(this.position, closestPt).divideScalar(dist);
          this.desiredDir.addScaledVector(this.tmpVec, strength * 2.8);
          // Hard push-out if inside collision shell so fish never clip through solid rocks or motor
          if (dist < fishRadius) {
            this.position.addScaledVector(this.tmpVec, fishRadius - dist);
          }
        } else {
          // Inside box center fallback: push upward smoothly
          this.desiredDir.y += 1.5;
          this.position.y += 0.08;
        }
      }
    }

    const maxPitchDir = this.surfacing ? 0.72 : 0.36;
    this.desiredDir.y = THREE.MathUtils.clamp(this.desiredDir.y, -maxPitchDir, maxPitchDir);
    this.desiredDir.normalize();

    // 8. Species-tuned Burst-and-Glide speed curve
    this.glideCycle += dt * (0.7 + this.species.speed * 0.45);
    let glideFactor = 0.42 + 0.58 * Math.pow((Math.sin(this.glideCycle) + 1) * 0.5, 1.3);
    if (this.species.behavior === 'majestic-hover' || this.species.behavior === 'calm-cruiser') {
      // Regal slow hovering pauses
      glideFactor = 0.22 + 0.78 * Math.pow((Math.sin(this.glideCycle * 0.65) + 1) * 0.5, 2.0);
    } else if (this.surfacing) {
      glideFactor = this.species.behavior === 'bottom-sifter' ? 1.65 : 1.05;
    } else if (seekingFood || chasingPrey || fleeingPredator) {
      glideFactor = chasingPrey ? 1.52 : fleeingPredator ? 1.48 : 1.38;
    }

    const targetSpeed = this.species.speed * glideFactor;
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, Math.min(1, dt * 2.4));

    const steerRate = Math.min(
      1,
      dt * (seekingFood || this.surfacing || chasingPrey || fleeingPredator ? 4.2 : 1.9)
    );
    const currentDir = this.velocity.clone().normalize();
    currentDir.lerp(this.desiredDir, steerRate).normalize();
    this.velocity.copy(currentDir).multiplyScalar(this.currentSpeed);

    this.position.addScaledVector(this.velocity, dt);

    const hardW = Math.max(0.35, TANK_DIMENSIONS.width * 0.5 - 0.5);
    const hardD = Math.max(0.35, TANK_DIMENSIONS.depth * 0.5 - 0.44);
    const hardMinY = getSandHeight(this.position.x, this.position.z) + 0.2;
    const hardMaxY = ctx.waterLevel - 0.22;

    this.position.x = Math.max(-hardW, Math.min(hardW, this.position.x));
    this.position.z = Math.max(-hardD, Math.min(hardD, this.position.z));
    this.position.y = Math.max(hardMinY, Math.min(hardMaxY, this.position.y));

    this.rig.root.position.copy(this.position);

    // Smooth yaw, authentic species pitch (Corydoras nose-down sifting!), and gentle turn banking
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
    let yawDiff = targetYaw - this.smoothedYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.smoothedYaw += yawDiff * Math.min(1, dt * 6.5);

    let targetPitch = THREE.MathUtils.clamp(
      -Math.atan2(this.velocity.y, Math.max(0.12, horizSpeed)) * 0.55,
      -0.38,
      0.38
    );
    if (foragingSand && !this.surfacing) {
      targetPitch = 0.18; // Classic nose-down Corydoras sand-sifting posture
    }
    this.smoothedPitch = THREE.MathUtils.lerp(this.smoothedPitch, targetPitch, Math.min(1, dt * 5.0));

    const bankLimit =
      this.species.behavior === 'majestic-hover' || this.species.behavior === 'calm-cruiser' ? 0.08 : 0.22;
    const targetRoll = THREE.MathUtils.clamp(-yawDiff * 0.45, -bankLimit, bankLimit);
    this.smoothedRoll = THREE.MathUtils.lerp(this.smoothedRoll, targetRoll, Math.min(1, dt * 4.5));

    this.rig.root.rotation.set(this.smoothedPitch, this.smoothedYaw, this.smoothedRoll, 'YXZ');

    const thrust = Math.min(1.6, this.currentSpeed / Math.max(0.3, this.species.speed));
    this.animateFins(dt, thrust);
  }
}
