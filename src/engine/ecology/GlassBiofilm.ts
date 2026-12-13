import { getSandHeight, TANK_DIMENSIONS } from '../constants';

export type GlassWall = 'left' | 'front' | 'right';
export const WALLS: readonly GlassWall[] = ['left', 'front', 'right'];
export const ROWS = 52;
export const COLUMNS = 208;
export const PANEL = {
  left: { start: 0, count: 52 },
  front: { start: 52, count: 104 },
  right: { start: 156, count: 52 },
} as const;

export function span(wall: GlassWall): number {
  return wall === 'front' ? TANK_DIMENSIONS.width : TANK_DIMENSIONS.depth;
}

// The continuous horizontal coordinate runs from back left around to back right.
export function glassPoint(wall: GlassWall, u: number) {
  const { width, depth } = TANK_DIMENSIONS;
  if (wall === 'front') return { x: (u - 0.5) * width, z: depth / 2 };
  const side = wall === 'left' ? -1 : 1;
  return { x: side * width / 2, z: side * (0.5 - u) * depth };
}

export interface GlassSite {
  wall: GlassWall;
  x: number;
  y: number;
  z: number;
}

const CELLS = COLUMNS * ROWS;
const CAPACITY = 0.24; // food-equivalent nutrient units per square decimetre of mature film

/** Attached biomass on three panes. Fractional density, not an image opacity. */
export class GlassBiofilm {
  public readonly density = new Float32Array(CELLS);
  private readonly change = new Float32Array(CELLS);
  private readonly irradiance = new Float32Array(CELLS);
  private readonly shear = new Float32Array(CELLS);
  private readonly substrate = new Float32Array(CELLS);
  private readonly area = new Float32Array(CELLS);
  private totalArea = 0;
  private biomass = 0;
  public revision = 0;

  constructor() { this.resize(); }

  public get percent(): number {
    return Math.max(0, Math.min(100, this.biomass / this.totalArea * 100));
  }

  /** Recompute illumination and flow for the tank. Keep colonies on their pane. */
  public resize(): void {
    const { width, depth, waterLevel } = TANK_DIMENSIONS;
    this.biomass = 0;
    this.totalArea = 0;
    for (const wall of WALLS) {
      const { start, count } = PANEL[wall];
      const patch = span(wall) * waterLevel / (count * ROWS);
      for (let col = 0; col < count; col++) {
        const { x, z } = glassPoint(wall, (col + 0.5) / count);
        const floor = getSandHeight(x, z);
        const edge = Math.max(0, Math.abs(x) - width * 0.43);
        for (let row = 0; row < ROWS; row++) {
          const i = row * COLUMNS + start + col;
          const y = (row + 0.5) * waterLevel / ROWS;
          this.area[i] = y > floor ? patch : 0;
          if (!this.area[i]) this.density[i] = 0;
          this.totalArea += this.area[i];
          this.biomass += this.area[i] * this.density[i];
          // Overhead strip, attenuation down the water column, back-right pump.
          const path = Math.hypot(edge, z, waterLevel + 1 - y);
          this.irradiance[i] = Math.exp(-0.18 * (waterLevel - y)) / (1 + 0.032 * path * path);
          const jet = Math.hypot(width / 2 - 1 - x, depth / 2 + z - 0.3, waterLevel * 0.83 - y);
          this.shear[i] = 0.08 + 0.45 * Math.exp(-0.45 * jet);
          // Stable microscopic adhesion differences. No time-varying random stain.
          const a = start + col;
          const grain = Math.sin(1.71 * a + 0.65 * row) * Math.sin(1.25 * row - 0.38 * a);
          const patchiness = Math.cos(a * 0.37 + Math.sin(row * 0.31)) * Math.sin(row * 0.45 - a * 0.17);
          this.substrate[i] = Math.max(0.04, 0.56 + 0.38 * patchiness + 0.32 * grain);
        }
      }
    }
    this.revision++;
  }

  public reset(): void {
    this.density.fill(0);
    this.biomass = 0;
    this.revision++;
  }

  /** One common nutrient budget, shared fairly across all lit, wet cells. */
  public grow(dt: number, level: number, light: number, temperature: number,
    filterFlow: number, available: number, saturation: number) {
    if (this.biomass <= 0 && (!available || !light)) return { uptake: 0, shed: 0 };
    const wetRows = Math.round(ROWS * level / TANK_DIMENSIONS.waterLevel);
    const wetEnd = wetRows * COLUMNS;
    const g = this.density;
    let demand = 0, loss = 0;
    for (let i = 0; i < CELLS; i++) {
      if (!this.area[i]) continue;
      const b = g[i];
      const column = i % COLUMNS;
      const around = ((column ? g[i - 1] : b) + (column < COLUMNS - 1 ? g[i + 1] : b)
        + (i >= COLUMNS ? g[i - COLUMNS] : b) + (i + COLUMNS < wetEnd ? g[i + COLUMNS] : b)) / 4;
      const flow = filterFlow * this.shear[i];
      const energy = i < wetEnd ? light * this.irradiance[i] * (1 - flow) : 0;
      const colonization = 0.00055 * this.substrate[i] ** 3;
      const expansion = 0.031 * b + 0.009 * around;
      const growth = dt * temperature * saturation * energy * (colonization + expansion) * (1 - b);
      const decay = dt * b * (i < wetEnd ? 0.00048 + flow * 0.0014 : 0.002);
      const delta = Math.max(-b, Math.min(1 - b, growth - decay));
      this.change[i] = delta;
      if (delta > 0) demand += delta * this.area[i];
      else loss -= delta * this.area[i];
    }
    if (demand || loss) {
      const ratio = demand ? Math.min(1, available / (demand * CAPACITY)) : 1;
      this.biomass = 0;
      for (let i = 0; i < CELLS; i++) {
        if (!this.area[i]) continue;
        const delta = this.change[i];
        g[i] += delta > 0 ? delta * ratio : delta;
        this.biomass += g[i] * this.area[i];
      }
      this.revision++;
      demand *= ratio;
    }
    return { uptake: demand * CAPACITY, shed: loss * CAPACITY };
  }

  /** Choose reachable food, discounting distant panes. No target on bare glass. */
  public feedingSite(origin: { x: number; y: number; z: number }, level: number): GlassSite | undefined {
    let best = 0.001;
    let site: GlassSite | undefined;
    if (this.biomass <= 0) return;
    for (const wall of WALLS) {
      const { start, count } = PANEL[wall];
      for (let col = 0; col < count; col += 2) {
        const u = (col + 0.5) / count;
        if (Math.min(u, 1 - u) * span(wall) < 0.72) continue;
        const { x, z } = glassPoint(wall, u);
        for (let row = 0; row < ROWS; row += 2) {
          const y = (row + 0.5) / ROWS * TANK_DIMENSIONS.waterLevel;
          if (y < 0.85 || y > level - 0.65) continue;
          const distance = Math.hypot(origin.x - x, origin.y - y, origin.z - z);
          const score = this.density[row * COLUMNS + start + col] / (1 + distance * 0.32);
          if (score > best) {
            site = { wall, x, y, z };
            best = score;
          }
        }
      }
    }
    return site;
  }

  /** Scraper and grazers remove only material under their footprint. */
  public remove(wall: GlassWall, u0: number, u1: number, low: number, high: number, fraction: number): number {
    const { start, count } = PANEL[wall];
    const x0 = Math.max(0, Math.floor(u0 * count)), x1 = Math.min(count, Math.ceil(u1 * count));
    const scale = ROWS / TANK_DIMENSIONS.waterLevel;
    const y0 = Math.max(0, Math.floor(low * scale)), y1 = Math.min(ROWS, Math.ceil(high * scale));
    let removed = 0;
    for (let row = y0; row < y1; row++) {
      for (let col = x0; col < x1; col++) {
        const i = row * COLUMNS + start + col;
        const before = this.density[i];
        this.density[i] *= 1 - fraction;
        removed += (before - this.density[i]) * this.area[i];
      }
    }
    if (removed > 0) {
      this.biomass = Math.max(0, this.biomass - removed);
      this.revision++;
    }
    return removed * CAPACITY;
  }
}
