import { Box3, MathUtils, Quaternion, Vector3 } from 'three';
import { cmToFishScale } from '../../data/fishSpecies';
import { TANK_DIMENSIONS, WATER_WAVES } from '../constants';
import type { BuiltFishRig } from '../FishMeshFactory';
import { sandFloor } from './SandFloor';

const SURFACE_GAP = WATER_WAVES.x + WATER_WAVES.z + WATER_WAVES.diagonal + 0.008;
const FLOOR_GAP = 0.012;
const AXES = ['x', 'y', 'z'] as const;

/**
 * Offsets from the fish pivot, in tank axes. Only the visible body hierarchy
 * participates. The sibling picking sphere is deliberately larger than the fish.
 */
export class FishBounds {
  private readonly offsets = new Box3();
  private readonly world = new Box3();
  private readonly size = new Vector3();
  private readonly before = new Vector3();
  private readonly candidate = new Vector3();
  private readonly best = new Vector3();
  private readonly rotation = new Quaternion();
  private scale = 1;

  constructor(
    private readonly rig: BuiltFishRig,
    private readonly position: Vector3,
    private readonly velocity: Vector3,
  ) {}

  public fit(sizeCm: number, waterLevel: number): void {
    this.scale = cmToFishScale(sizeCm);
    this.measure();
    this.constrain(waterLevel);
  }

  /** Measure once after animation. Reuse the offsets for subsequent translations. */
  public measure(): void {
    const { root, bodyGroup } = this.rig;
    // Reserve turning room once for long spines, so yaw does not pump their size.
    const { depth, glassThickness } = TANK_DIMENSIONS;
    const turnScale = (depth - 2 * glassThickness) / this.rig.turnDiameter;
    root.scale.setScalar(Math.min(this.scale, turnScale));
    root.updateWorldMatrix(true, false);
    this.offsets.setFromObject(bodyGroup);
    this.offsets.min.sub(root.position);
    this.offsets.max.sub(root.position);
    this.offsets.getSize(this.size);
  }

  public atSurface(level: number): boolean {
    return this.position.y + this.offsets.max.y >= level - SURFACE_GAP - 0.08;
  }

  public steer(direction: Vector3): void {
    const { width, depth } = TANK_DIMENSIONS;
    const { min, max } = this.offsets;
    const { x, z } = this.position;
    const softX = width / 2 - 0.66;
    const softZ = depth / 2 - 0.56;
    direction.x -= (Math.max(0, x + max.x - softX) + Math.min(0, x + min.x + softX)) * 2.6;
    direction.z -= (Math.max(0, z + max.z - softZ) + Math.min(0, z + min.z + softZ)) * 2.8;
  }

  private shrink(factor: number): void {
    this.offsets.min.multiplyScalar(factor);
    this.offsets.max.multiplyScalar(factor);
    this.size.multiplyScalar(factor);
    this.rig.root.scale.multiplyScalar(factor);
  }

  /** A fish may physically exceed the available span in a narrow or draining tank. */
  private contain(level: number): void {
    const { width, depth, glassThickness } = TANK_DIMENSIONS;
    const x = width / 2 - glassThickness;
    const z = depth / 2 - glassThickness;
    const { min, max } = this.offsets;
    const p = this.position;
    const fit = Math.min(2 * x / this.size.x, 2 * z / this.size.z);
    if (fit < 1) this.shrink(fit);
    p.x = MathUtils.clamp(p.x, -x - min.x, x - max.x);
    p.z = MathUtils.clamp(p.z, -z - min.z, z - max.z);

    const floor = sandFloor.highestPoint(this.offsets, p) + FLOOR_GAP;
    const top = level - SURFACE_GAP;
    if (this.size.y > top - floor) this.shrink((top - floor) / this.size.y);
    p.y = MathUtils.clamp(p.y, floor - min.y, top - max.y);
  }

  /** Search faces of all solids so a neighbouring box cannot block the only exit. */
  private avoidSolids(level: number, solids: readonly Box3[]): boolean {
    const p = this.position;
    this.world.copy(this.offsets).translate(p);
    if (!solids.some(solid => solid.intersectsBox(this.world))) return true;

    const { width, depth, glassThickness } = TANK_DIMENSIONS;
    const halfX = width / 2 - glassThickness;
    const halfZ = depth / 2 - glassThickness;
    const { min, max } = this.offsets;
    const ceiling = level - SURFACE_GAP - max.y;
    let distanceSq = Infinity;
    for (const solid of solids) {
      for (const axis of AXES) {
        for (const sign of [-1, 1]) {
          const target = sign > 0
            ? solid.max[axis] - min[axis] + 0.005
            : solid.min[axis] - max[axis] - 0.005;
          const point = this.candidate.copy(p);
          point[axis] = target;
          if (point.x < -halfX - min.x || point.x > halfX - max.x ||
              point.z < -halfZ - min.z || point.z > halfZ - max.z) continue;
          const floor = sandFloor.highestPoint(this.offsets, point) + FLOOR_GAP - min.y;
          if (floor > ceiling) continue;
          point.y = MathUtils.clamp(point.y, floor, ceiling);
          const deltaSq = point.distanceToSquared(p);
          if (deltaSq >= distanceSq) continue;
          this.world.copy(this.offsets).translate(point);
          if (solids.some(other => this.world.intersectsBox(other))) continue;
          this.best.copy(point);
          distanceSq = deltaSq;
        }
      }
    }
    if (!Number.isFinite(distanceSq)) return false;
    p.copy(this.best);
    return true;
  }

  // In a narrow passage the current pose may not fit on either side of a rock.
  // Try successively wider turns, retaining the original pose if none is legal.
  private turnInGap(level: number, solids: readonly Box3[]): void {
    const { root } = this.rig;
    this.rotation.copy(root.quaternion);
    const heading = root.rotation.y;
    for (let step = 1; step <= 6; step++) {
      for (const side of [-1, 1]) {
        const yaw = heading + side * step * Math.PI / 12;
        root.rotation.set(0, yaw, 0, 'YXZ');
        this.position.copy(this.before);
        this.measure();
        this.contain(level);
        if (this.avoidSolids(level, solids)) {
          const speed = this.velocity.length();
          this.velocity.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
          return;
        }
      }
    }
    root.quaternion.copy(this.rotation);
    this.position.copy(this.before);
    this.measure();
    this.contain(level);
  }

  public constrain(level: number, solids: readonly Box3[] = []): void {
    this.before.copy(this.position);
    this.contain(level);
    if (solids.length && !this.avoidSolids(level, solids)) this.turnInGap(level, solids);
    for (const axis of AXES) {
      const correction = this.position[axis] - this.before[axis];
      if (correction * this.velocity[axis] < 0) this.velocity[axis] *= -0.35;
    }
    this.rig.root.position.copy(this.position);
  }
}
