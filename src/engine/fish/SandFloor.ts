import type { Box3, Vector3 } from 'three';
import { getSandHeight, SAND_GRID, TANK_DIMENSIONS } from '../constants';

/** Upper bound of every substrate triangle touched by a translated footprint. */
class SandFloor {
  private width = 0;
  private depth = 0;
  private readonly stride = SAND_GRID.columns + 1;
  private readonly heights = new Float32Array(this.stride * (SAND_GRID.rows + 1));

  private rebuild(width: number, depth: number): void {
    this.width = width;
    this.depth = depth;
    for (let row = 0; row <= SAND_GRID.rows; row++) {
      const z = (row / SAND_GRID.rows - 0.5) * depth;
      for (let col = 0; col <= SAND_GRID.columns; col++) {
        const x = (col / SAND_GRID.columns - 0.5) * width;
        this.heights[row * this.stride + col] = getSandHeight(x, z);
      }
    }
  }

  public highestPoint(offsets: Box3, position: Vector3): number {
    const width = TANK_DIMENSIONS.width - 2 * SAND_GRID.inset;
    const depth = TANK_DIMENSIONS.depth - 2 * SAND_GRID.inset;
    if (width !== this.width || depth !== this.depth) this.rebuild(width, depth);

    const { min, max } = offsets;
    const x = position.x + width / 2;
    const z = position.z + depth / 2;
    const left = Math.max(0, Math.floor((x + min.x) * SAND_GRID.columns / width));
    const right = Math.min(SAND_GRID.columns, Math.ceil((x + max.x) * SAND_GRID.columns / width));
    const back = Math.max(0, Math.floor((z + min.z) * SAND_GRID.rows / depth));
    const front = Math.min(SAND_GRID.rows, Math.ceil((z + max.z) * SAND_GRID.rows / depth));
    let peak = 0;
    for (let row = back; row <= front; row++) {
      for (let col = left; col <= right; col++) {
        peak = Math.max(peak, this.heights[row * this.stride + col]);
      }
    }
    return peak;
  }
}

export const sandFloor = new SandFloor();
