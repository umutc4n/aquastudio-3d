import { TANK_DIMENSIONS } from '../constants';
import { glassPoint, span, WALLS, type GlassBiofilm, type GlassWall } from './GlassBiofilm';

const LANES = 5;
const PAD_WIDTH = 0.52;
const SPEED = 7; // decimetres per simulation second

export interface ScraperPose {
  wall: GlassWall;
  x: number;
  y: number;
  z: number;
  height: number;
  width: number;
}

/** The visible magnetic pad and the swept area share the same path. */
export class GlassScraper {
  private lane = 0;
  private wallIndex = 0;
  private distance = 0;
  public active = false;

  public snapshot() {
    return this.active ? { lane: this.lane, wall: this.wallIndex, distance: this.distance } : null;
  }

  public restore(state: ReturnType<GlassScraper['snapshot']>): void {
    this.active = !!state;
    if (!state) return;
    this.lane = state.lane;
    this.wallIndex = state.wall;
    this.distance = Math.min(span(WALLS[state.wall]), state.distance);
  }

  public start(): void {
    if (this.active) return;
    this.lane = this.wallIndex = this.distance = 0;
    this.active = true;
  }

  public stop(): void { this.active = false; }

  public advance(dt: number, film: GlassBiofilm): ScraperPose | undefined {
    let remaining = dt * SPEED;
    const height = TANK_DIMENSIONS.waterLevel / LANES;
    while (this.active) {
      const wall = WALLS[this.wallIndex];
      const length = span(wall);
      const reverse = this.lane % 2 === 1;
      const travel = Math.min(remaining, length - this.distance);
      const from = reverse ? length - this.distance : this.distance;
      const to = reverse ? from - travel : from + travel;
      const low = this.lane * height;
      film.remove(wall, (Math.min(from, to) - PAD_WIDTH / 2) / length,
        (Math.max(from, to) + PAD_WIDTH / 2) / length, low, low + height, 1);
      remaining -= travel;
      this.distance += travel;
      if (this.distance < length - 1e-8) {
        const center = Math.max(PAD_WIDTH / 2, Math.min(length - PAD_WIDTH / 2, to));
        return { wall, ...glassPoint(wall, center / length), y: low + height / 2,
          width: PAD_WIDTH, height };
      }
      this.distance = 0;
      this.wallIndex += reverse ? -1 : 1;
      if (!WALLS[this.wallIndex]) {
        this.wallIndex = reverse ? 0 : WALLS.length - 1;
        if (++this.lane >= LANES) this.active = false;
      }
    }
  }
}
