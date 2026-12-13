import { Vector3 } from 'three';
import type { FishEntity, TankBehaviorContext } from '../FishEntity';

/** Pairwise body separation, with contact allowed during a hunt. */
export class FishContacts {
  private readonly diff = new Vector3();
  private readonly relative = new Vector3();

  public resolve(fish: readonly FishEntity[], ctx: TankBehaviorContext): void {
    const n = fish.length;
    if (n < 2) return;

    const diff = this.diff;

    for (let i = 0; i < n; i++) {
      const a = fish[i];
      if (!a.alive) continue;
      const rA = a.contactRadius;

      for (let j = i + 1; j < n; j++) {
        const b = fish[j];
        if (!b.alive) continue;
        // Allow active predator-prey catch contact!
        if (a.canHunt(b) || b.canHunt(a)) continue;

        const rB = b.contactRadius;
        const minDist = rA + rB;
        diff.subVectors(a.position, b.position);
        const distSq = diff.lengthSq();

        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            diff.divideScalar(dist);
          } else {
            diff.set(1, 0, 0);
          }
          const push = (minDist - dist) * 0.52;
          a.position.addScaledVector(diff, push);
          b.position.addScaledVector(diff, -push);

          // Deflect inward velocity gently so they glide cleanly past one another
          const relVel = this.relative.subVectors(a.velocity, b.velocity).dot(diff);
          if (relVel < 0) {
            a.velocity.addScaledVector(diff, -relVel * 0.45);
            b.velocity.addScaledVector(diff, relVel * 0.45);
          }

          // Pair separation must not override the animated tank constraints.
          a.bounds.constrain(ctx.waterLevel, ctx.obstacleBoxes);
          b.bounds.constrain(ctx.waterLevel, ctx.obstacleBoxes);
        }
      }
    }
  }
}
