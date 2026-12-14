import { LifeCycle, type LifeState } from './fish/LifeCycle';
import { defaultFishName, validFishName } from './fish/FishName';
import { FishPhysiology } from './fish/FishPhysiology';
import { FishAnimator } from './fish/FishAnimator';
import { GlassCleaner } from './fish/GlassCleaner';
import { FishBounds } from './fish/FishBounds';
import * as THREE from 'three';
import { FishSpecies, WaterReadings, LightingPreset } from '../types/aquarium';
import { getSandHeight, TANK_DIMENSIONS } from './constants';
import { BuiltFishRig } from './FishMeshFactory';
import type { GlassSite } from './ecology/GlassBiofilm';
import type { FoodPellet } from './ParticleSystem';

export interface TankBehaviorContext {
  water: WaterReadings;
  lighting: LightingPreset;
  obstacleBoxes: THREE.Box3[];
  anemones: THREE.Vector3[];
  rocks: THREE.Vector3[];
  foodPellets: FoodPellet[];
  waterLevel: number;
  filterRunning: boolean;
  onEatFood: (pellet: FoodPellet, bottomSifter: boolean) => void;
  onProduceWaste: (pos: THREE.Vector3, mass: number) => void;
  findAlgae: (origin: THREE.Vector3) => GlassSite | undefined;
  onGrazeAlgae: (site: GlassSite, radius: number, dt: number) => number;
  onLifeEvent: (message: string) => void;
  onPredation: (predator: FishEntity, prey: FishEntity) => void;
}

export class FishEntity {
  public readonly uid: string;
  private individualName: string;

  public get name(): string { return this.individualName; }

  public rename(input: string): boolean {
    const name = input.trim();
    if (!validFishName(name)) return false;
    this.individualName = name;
    return true;
  }
  public readonly species: FishSpecies;
  public readonly rig: BuiltFishRig;
  public readonly position: THREE.Vector3;
  public readonly velocity: THREE.Vector3;
  public sizeCm: number;
  public alive = true;
  public readonly life: LifeCycle;
  public readonly physiology: FishPhysiology;
  public hunger = 30 + Math.random() * 18; // 0 (full) .. 100 (starving)

  private readonly animator: FishAnimator;
  private readonly cleaner?: GlassCleaner;
  public readonly bounds: FishBounds;

  private huntCooldown = 2.5 + Math.random() * 2.5;
  private targetDirection = new THREE.Vector3(1, 0, 0);
  private wanderTimer = 0;
  private digestionTimer = 0;
  private gutMass = 0;
  private glideCycle = Math.random() * Math.PI * 2;
  private currentSpeed: number;
  private smoothedPitch = 0;
  private smoothedRoll = 0;

  // Species-specific state machine timers
  private surfaceBreathTimer = 14 + Math.random() * 16;
  private surfacing = false;
  private rockTargetIdx = Math.floor(Math.random() * 10);
  private rockSwitchTimer = 5 + Math.random() * 6;

  private readonly schoolPos = new THREE.Vector3();
  private readonly schoolVel = new THREE.Vector3();
  private readonly closestPt = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly desiredDir = new THREE.Vector3();

  constructor(
    uid: string,
    species: FishSpecies,
    rig: BuiltFishRig,
    startPos: THREE.Vector3,
    sizeCm: number,
    waterLevel = TANK_DIMENSIONS.waterLevel,
    life?: LifeState
  ) {
    this.uid = uid;
    this.individualName = defaultFishName(uid);
    this.species = species;
    this.physiology = new FishPhysiology(species);
    this.life = new LifeCycle(species, life);
    this.rig = rig;
    this.sizeCm = sizeCm;
    this.position = startPos.clone();
    this.currentSpeed = species.speed * 0.65;

    const angle = Math.random() * Math.PI * 2;
    this.velocity = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
      .normalize()
      .multiplyScalar(this.currentSpeed);
    this.targetDirection.copy(this.velocity).normalize();
    const yaw = Math.atan2(this.velocity.x, this.velocity.z);
    this.rig.root.rotation.set(0, yaw, 0, 'YXZ');
    this.animator = new FishAnimator(species, rig);
    if (species.behavior === 'glass-cleaner') {
      this.cleaner = new GlassCleaner(species, rig, this.position, this.velocity, this.animator);
    }
    this.bounds = new FishBounds(rig, this.position, this.velocity);
    this.bounds.fit(sizeCm, waterLevel);
  }

  public snapshot() {
    return {
      life: { ...this.life.state },
      condition: {
        cause: this.physiology.cause, gasping: this.physiology.gasping,
        resting: this.physiology.resting, rate: this.physiology.metabolicRate,
      },
      uid: this.uid, name: this.name, species: this.species.id, size: this.sizeCm,
      position: this.position.toArray(), velocity: this.velocity.toArray(),
      hunger: this.hunger, health: this.physiology.health, stress: this.physiology.stress,
      gut: this.gutMass, digestion: Math.max(0, this.digestionTimer),
      cooldown: Math.max(0, this.huntCooldown),
    };
  }

  public restore(state: ReturnType<FishEntity['snapshot']>, level: number): void {
    this.individualName = state.name ?? defaultFishName(this.uid);
    this.position.fromArray(state.position);
    this.velocity.fromArray(state.velocity);
    this.currentSpeed = this.velocity.length();
    this.targetDirection.copy(this.velocity).normalize();
    this.rig.root.rotation.set(0, Math.atan2(this.velocity.x, this.velocity.z), 0, 'YXZ');
    this.life.state = { ...state.life };
    if (state.condition) {
      this.physiology.cause = state.condition.cause;
      this.physiology.gasping = state.condition.gasping;
      this.physiology.resting = state.condition.resting;
      this.physiology.metabolicRate = state.condition.rate;
    }
    this.hunger = state.hunger;
    this.physiology.health = state.health;
    this.physiology.stress = state.stress;
    this.gutMass = state.gut;
    this.digestionTimer = state.digestion;
    this.huntCooldown = state.cooldown;
    this.setSizeCm(state.size, level);
  }

  public setSizeCm(cm: number, waterLevel: number): void {
    this.sizeCm = cm;
    this.bounds.fit(cm, waterLevel);
  }

  public get contactRadius(): number {
    return Math.max(0.14, this.rig.root.scale.x * (0.34 + (this.rig.puffer?.inflation ?? 0) * 0.21));
  }

  public canHunt(other: FishEntity): boolean {
    if (this.physiology.gasping || !this.alive || !other.alive || other === this) return false;
    if (!this.species.preyMaxRatio || this.species.huntHungerThreshold === undefined) return false;
    // Only actively hunts once biological hunger crosses the species' threshold!
    if (this.hunger < this.species.huntHungerThreshold) return false;
    if (other.species.id === this.species.id) return false;
    // Armored plecos resist small/medium predators except large reef sharks
    if (other.species.bodyShape === 'pleco' && this.species.bodyShape !== 'shark') return false;
    if ((other.rig.puffer?.inflation ?? 0) >= 0.55) return false;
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

  private ingest(mass: number): void {
    if (mass <= 0) return;
    if (!this.gutMass) this.digestionTimer = 12 + Math.min(16, this.sizeCm * 0.5);
    this.gutMass += mass;
    this.hunger = Math.max(0, this.hunger - mass * 48);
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
    this.hunger = Math.min(100, this.hunger + hungerRate * dt * 0.075
      * this.physiology.metabolicRate * 2 ** ((ctx.water.temp - 25.5) / 10));

    // Only ingested food produces faecal solids. Basal dissolved load is separate.
    if (this.gutMass > 0) this.digestionTimer -= dt;
    if (this.gutMass > 0 && this.digestionTimer <= 0) {
      const wastePos = this.position.clone().addScaledVector(this.velocity, -0.15);
      wastePos.y -= 0.08 * this.rig.root.scale.x;
      ctx.onProduceWaste(wastePos, this.gutMass * 0.38);
      this.life.state.nutrition = Math.min(this.species.maxSizeCm * 0.05,
        this.life.state.nutrition + this.gutMass * this.species.maxSizeCm * 0.012);
      this.gutMass = 0;
    }

    if (this.physiology.gasping) this.cleaner?.detach();
    if (this.physiology.gasping || !this.cleaner?.update(dt, ctx)) {
      this.swim(dt, allFish, ctx);
    }
    // Every path, including glass approach and attachment, ends in the same pose pass.
    this.bounds.measure();
    this.bounds.constrain(ctx.waterLevel, ctx.obstacleBoxes);
    if (this.cleaner && !this.physiology.gasping && this.hunger >= 8) this.ingest(this.cleaner.graze(dt, ctx));
  }

  private swim(dt: number, allFish: FishEntity[], ctx: TankBehaviorContext): void {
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
    const bottomSifter = this.species.behavior === 'bottom-sifter';
    if (!this.physiology.gasping && this.hunger >= 20 + this.physiology.stress * 0.13
      && ctx.foodPellets.length > 0 && !this.surfacing) {
      let closest: FoodPellet | null = null;
      let closestDistSq = 18;
      for (const pellet of ctx.foodPellets) {
        if (pellet.eaten || (bottomSifter && !pellet.settled)) continue;
        const dSq = this.position.distanceToSquared(pellet.position);
        if (dSq < closestDistSq) {
          closestDistSq = dSq;
          closest = pellet;
        }
      }
      if (closest) {
        if (closestDistSq < 0.15) {
          ctx.onEatFood(closest, bottomSifter);
          this.ingest(closest.mass);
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
          this.ingest(65 / 48);
          this.huntCooldown = this.species.trophicRole === 'predator' ? 11 + Math.random() * 8 : 18 + Math.random() * 10;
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
        this.rig.puffer?.inflate();
        fleeingPredator = true;
      }
    }

    // 4. Species-Specific Real-World Biological Behaviors!
    let foragingSand = false;

    if (!seekingFood) {
      switch (this.species.behavior) {
        case 'bottom-sifter': {
          // Corydoras: seek settled feed on the sand bed + periodic quick surface air gulp
          this.surfaceBreathTimer -= dt;
          if (this.surfaceBreathTimer <= 0) {
            this.surfacing = true;
            this.surfaceBreathTimer = 22 + Math.random() * 18;
          }
          if (this.surfacing) {
            if (this.bounds.atSurface(ctx.waterLevel)) {
              this.surfacing = false;
            } else {
              this.desiredDir.set(this.desiredDir.x * 0.3, 0.92, this.desiredDir.z * 0.3).normalize();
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
            if (this.bounds.atSurface(ctx.waterLevel)) {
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
            this.desiredDir.x += 0.35 * ctx.water.flowPct / 100;
          }
          break;
        }
      }
    }

    // 5. Universal fish-to-fish personal space separation + tight schooling for schooling species
    const schoolPos = this.schoolPos.setScalar(0);
    const schoolVel = this.schoolVel.setScalar(0);
    let schoolCount = 0;

    for (const other of allFish) {
      if (!other.alive || other === this) continue;
      const dist = this.position.distanceTo(other.position);
      const minSpace = (this.rig.root.scale.x + other.rig.root.scale.x) * 0.44;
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

    this.bounds.steer(this.desiredDir);
    const { minY, maxY } = this.getPreferredYRange(ctx.waterLevel);

    if (this.physiology.gasping) {
      this.desiredDir.y = this.bounds.atSurface(ctx.waterLevel) ? 0 : 1;
    } else if (!seekingFood && !this.surfacing) {
      if (this.position.y > maxY) this.desiredDir.y -= (this.position.y - maxY) * 2.4;
      if (this.position.y < minY) this.desiredDir.y += (minY - this.position.y) * 2.6;
    } else {
      const absFloor = getSandHeight(this.position.x, this.position.z) + 0.22;
      const absTop = ctx.waterLevel - 0.22;
      if (this.position.y > absTop) this.desiredDir.y -= 2.2;
      if (this.position.y < absFloor) this.desiredDir.y += 2.2;
    }

    // 7. True 3D Box3 obstacle avoidance (rocks, driftwood, chest, shipwreck, filter motor & heater)
    const fishRadius = Math.max(0.24, this.rig.root.scale.x * 0.32);
    const closestPt = this.closestPt;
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
        } else {
          // Inside box center fallback: push upward smoothly
          this.desiredDir.y += 1.5;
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

    const targetSpeed = this.species.speed * this.physiology.activity * (this.life.ill ? 0.68 : this.life.old ? 0.8 : 1) * glideFactor * (1 - 0.74 * (this.rig.puffer?.inflation ?? 0));
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, Math.min(1, dt * 2.4));

    const steerRate = Math.min(
      1,
      dt * (seekingFood || this.surfacing || chasingPrey || fleeingPredator ? 4.2 : 1.9)
    );
    const currentDir = this.velocity.normalize();
    currentDir.lerp(this.desiredDir, steerRate).normalize();
    this.velocity.multiplyScalar(this.currentSpeed);

    this.position.addScaledVector(this.velocity, dt);

    // Smooth yaw, authentic species pitch (Corydoras nose-down sifting!), and gentle turn banking
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    let yaw = this.rig.root.rotation.y;
    const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
    let yawDiff = targetYaw - yaw;
    yawDiff = Math.atan2(Math.sin(yawDiff), Math.cos(yawDiff));
    yaw += yawDiff * Math.min(1, dt * 6.5);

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

    this.rig.root.rotation.set(this.smoothedPitch, yaw, this.smoothedRoll, 'YXZ');

    const thrust = Math.min(1.6, this.currentSpeed / Math.max(0.3, this.species.speed));
    this.animator.update(dt, thrust);
  }
}
