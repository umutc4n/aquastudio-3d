import * as THREE from 'three';
import type { FishSpecies } from '../../types/aquarium';
import { TANK_DIMENSIONS } from '../constants';
import type { TankBehaviorContext } from '../FishEntity';
import type { BuiltFishRig } from '../FishMeshFactory';
import type { FishAnimator } from './FishAnimator';
import type { GlassWall } from '../ecology/GlassBiofilm';

export class GlassCleaner {
  // Glass-clinging state machine (for Vatoz / Pleco & Lawnmower Blenny)
  private glassState: 'swimming' | 'approaching' | 'clinging' = 'swimming';
  private glassWall: GlassWall = 'front';
  private glassStateTimer = 0.8 + Math.random() * 2.2;
  private glassTarget = new THREE.Vector3();
  private glassCrawlAngle = Math.PI * 0.45;
  private glassTurnTimer = 2.0;

  private readonly tmpVec = new THREE.Vector3();
  private readonly basisMat = new THREE.Matrix4();
  // Pitch the snout into contact while the tall caudal fin clears the pane.
  private readonly feedingPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.18);
  private readonly targetQuat = new THREE.Quaternion();
  private readonly basisRight = new THREE.Vector3();
  private readonly basisUp = new THREE.Vector3();
  private readonly basisFwd = new THREE.Vector3();

  constructor(
    private readonly species: FishSpecies,
    private readonly rig: BuiltFishRig,
    private readonly position: THREE.Vector3,
    private readonly velocity: THREE.Vector3,
    private readonly animator: FishAnimator,
  ) {}

  private pickGlassWallTarget(ctx: TankBehaviorContext): void {
    const { waterLevel } = ctx;
    const patch = ctx.findAlgae(this.position);
    if (patch) {
      this.glassWall = patch.wall;
      this.glassTarget.set(patch.x, patch.y, patch.z);
      const front = patch.wall === 'front';
      const du = front ? patch.x - this.position.x : patch.z - this.position.z;
      this.glassCrawlAngle = Math.atan2(patch.y - this.position.y, du);
      return;
    }
    // With no food on the panes keep the original exploratory wall visits.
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

  public detach(): void {
    this.glassState = 'swimming';
    this.glassStateTimer = 3;
    this.rig.leftFin.scale.y = this.rig.rightFin.scale.y = 1.35;
  }

  public update(dt: number, ctx: TankBehaviorContext): boolean {
    const halfW = TANK_DIMENSIONS.width * 0.5;
    const halfD = TANK_DIMENSIONS.depth * 0.5;
    const minY = 0.72;
    const maxY = Math.max(minY + 0.5, ctx.waterLevel - 0.55);

    this.glassStateTimer -= dt;
    // Fold paired fins against the flanks when attached.
    const target = this.glassState === 'clinging' ? 0.59 : 1.35;
    const { leftFin, rightFin } = this.rig;
    leftFin.scale.y += (target - leftFin.scale.y) * -Math.expm1(-dt * 8);
    rightFin.scale.y = leftFin.scale.y;

    if (this.glassState === 'swimming') {
      if (this.glassStateTimer <= 0) {
        this.pickGlassWallTarget(ctx);
        this.glassState = 'approaching';
        this.glassStateTimer = 7.0;
      }
      return false; // Run normal swimming until approaching/clinging
    }

    if (this.glassState === 'approaching') {
      const toTarget = this.tmpVec.subVectors(this.glassTarget, this.position);
      const dist = toTarget.length();
      if (this.glassStateTimer <= 0) {
        this.glassState = 'swimming';
        this.glassStateTimer = 2;
        return false;
      }
      if (dist < this.rig.spineLength * this.rig.root.scale.x * 0.5 + 0.12) {
        this.velocity.setScalar(0);
        this.glassState = 'clinging';
        this.glassStateTimer = 9 + Math.random() * 9;
        this.glassTurnTimer = 2.0 + Math.random() * 2.5;
        return true;
      }
      toTarget.divideScalar(dist);
      this.velocity.lerp(toTarget.multiplyScalar(this.species.speed * 1.15), Math.min(1, dt * 3.5));
      this.position.addScaledVector(this.velocity, dt);

      const yaw = Math.atan2(this.velocity.x, this.velocity.z);
      const pitch = -Math.atan2(this.velocity.y, Math.max(0.1, Math.hypot(this.velocity.x, this.velocity.z))) * 0.65;
      this.rig.root.rotation.set(pitch, yaw, 0, 'YXZ');
      this.animator.update(dt, 1.0);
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

    // Slide along the wall tangent. The normal always points into the tank.
    const front = this.glassWall === 'front';
    const tangent = front ? 'x' : 'z';
    const limit = front ? halfW - 0.75 : halfD - 0.65;
    if (front) {
      this.position.z = halfD;
      this.basisUp.set(0, 0, -1);
    } else {
      const side = this.glassWall === 'left' ? -1 : 1;
      this.position.x = side * halfW;
      this.basisUp.set(-side, 0, 0);
    }
    this.position[tangent] += du * dt;
    this.position.y += dv * dt;
    if (Math.abs(this.position[tangent]) > limit) {
      this.position[tangent] = THREE.MathUtils.clamp(this.position[tangent], -limit, limit);
      this.glassCrawlAngle = Math.PI - this.glassCrawlAngle;
    }
    if (this.position.y > maxY || this.position.y < minY) {
      this.position.y = THREE.MathUtils.clamp(this.position.y, minY, maxY);
      this.glassCrawlAngle = -this.glassCrawlAngle;
    }
    const horizontal = Math.cos(this.glassCrawlAngle);
    this.basisFwd.set(front ? horizontal : 0, Math.sin(this.glassCrawlAngle), front ? 0 : horizontal);

    // Orthonormal right-handed basis: local -Y (sucker mouth & flat belly) pressed flush onto glass!
    this.basisRight.crossVectors(this.basisUp, this.basisFwd).normalize();
    this.basisMat.makeBasis(this.basisRight, this.basisUp, this.basisFwd);
    this.targetQuat.setFromRotationMatrix(this.basisMat).multiply(this.feedingPitch);

    this.rig.root.quaternion.slerp(this.targetQuat, Math.min(1, dt * 7.5));

    // Gentle tail & pectoral rasp movement while clinging and grazing algae off the glass
    this.animator.update(dt, 0.28);
    return true;
  }

  /** Sample the mouth after the wall, substrate and decor constraints were applied. */
  public graze(dt: number, ctx: TankBehaviorContext): number {
    if (this.glassState !== 'clinging') return 0;
    const scale = this.rig.root.scale.x;
    const mouth = this.rig.bodyGroup.localToWorld(this.tmpVec.set(0, -0.047, this.rig.spineLength * 0.34));
    const wall = this.glassWall;
    const { width, depth, glassThickness } = TANK_DIMENSIONS;
    const gap = wall === 'front' ? depth / 2 - mouth.z : width / 2 + (wall === 'left' ? mouth.x : -mouth.x);
    if (gap > glassThickness + scale * 0.05 || mouth.y > ctx.waterLevel) return 0;
    return ctx.onGrazeAlgae({ wall, x: mouth.x, y: mouth.y, z: mouth.z }, 0.105 * scale, dt);
  }
}
