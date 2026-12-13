import { WaterChemistry } from './WaterChemistry';
import type { LightingPreset, WaterType } from '../../types/aquarium';
import { TANK_DIMENSIONS } from '../constants';
import { GlassBiofilm } from './GlassBiofilm';

const LIGHT = { day: 1, sunset: 0.38, night: 0 } as const;

export interface WaterConditions {
  level: number;
  lighting: LightingPreset;
  tempC: number;
  filtering: boolean;
  fishLoad: number;
}

/**
 * Accelerated, well-mixed water column. Solids and nitrogen use relative
 * food units. Clarity measures suspended matter independently of toxicity.
 */
export class AquariumEcology {
  public readonly film = new GlassBiofilm();
  private suspended = 0;
  public readonly chemistry = new WaterChemistry();
  private aerators = 0;
  private plantMass = 0;
  public get liters(): number { return this.volume; }
  public setAerators(count: number): void { this.aerators = count; }
  private plants = 0;
  private volume = 1;
  private trend = 0;
  private lastDensity = 0;

  public get clarity(): number { return 100 / (1 + 13 * this.suspended / this.volume); }

  /** Saturating response to dissolved nutrient, dimensionless, not a lab reading. */
  public get nutrientAvailability(): number {
    return this.chemistry.available / (this.chemistry.available + 0.008 * this.volume);
  }

  public get growthPerMinute(): number { return this.trend; }

  public setPlantArea(area: number): void {
    if (this.plants) this.plantMass *= Math.min(1, area / this.plants);
    this.plants = area;
  }

  public get leafGrowth(): number {
    return this.plants ? Math.min(1, this.plantMass / (this.plants * 6)) : 0;
  }

  public snapshot() {
    return {
      pools: { ...this.chemistry.pools }, suspended: this.suspended, plantMass: this.plantMass,
      film: Array.from(this.film.density), trend: this.trend,
    };
  }

  public restore(state: ReturnType<AquariumEcology['snapshot']>): void {
    this.chemistry.pools = { ...state.pools };
    this.suspended = state.suspended;
    this.plantMass = state.plantMass;
    this.film.density.set(state.film);
    this.film.resize();
    this.lastDensity = this.film.percent;
    this.trend = state.trend;
  }

  public reset(type: WaterType = 'freshwater', temp = 25.5): void {
    this.chemistry.reset(type, temp);
    this.plants = this.suspended = this.plantMass = this.trend = this.lastDensity = 0;
    this.film.reset();
  }

  public resize(): void {
    this.film.resize();
    this.lastDensity = this.film.percent;
    this.trend = 0;
    this.setLevel(TANK_DIMENSIONS.waterLevel);
  }

  public recordScraping(): void {
    this.lastDensity = this.film.percent;
    this.trend = 0;
  }

  public setLevel(level: number): void {
    const { width, depth } = TANK_DIMENSIONS;
    this.volume = width * depth * Math.max(0.1, level - 0.4);
  }

  /** Export only the fraction actually withdrawn. Attached film stays put. */
  public drainTo(level: number): void {
    const before = this.volume;
    this.setLevel(level);
    this.retain(Math.min(1, this.volume / before));
  }

  public retain(retained: number): void {
    this.chemistry.drain(retained);
    this.suspended *= retained;
  }

  public step(dt: number, debris: number, conditions: WaterConditions): void {
    const { level, lighting, tempC, filtering, fishLoad } = conditions;
    const light = LIGHT[lighting];
    const thermal = 2 ** ((tempC - 25.5) / 10);
    this.suspended += debris;
    const flow = filtering ? this.chemistry.flow : 0;
    const decayRate = 0.012 * thermal;
    const removalRate = decayRate + flow * 0.022;
    const removed = this.suspended * -Math.expm1(-dt * removalRate);
    this.suspended -= removed;
    const decay = removed * decayRate / removalRate;
    const volume = this.volume;
    const foliage = this.plants + this.plantMass * 0.18;
    this.chemistry.step(dt, {
      temp: tempC, thermal, volume, flow, aerators: this.aerators,
      fish: fishLoad, foliage: foliage + this.film.percent * 0.05, decay, captured: removed - decay,
    });
    const energy = light * this.clarity / 100;
    const capacity = this.plants * 6;
    const space = capacity ? Math.max(0, 1 - this.plantMass / capacity) : 0;
    const shed = this.plantMass * -Math.expm1(-dt * (0.0006 + 0.0004 * (1 - energy)));
    this.plantMass += this.chemistry.absorb(
      foliage * energy * this.nutrientAvailability * 0.012 * dt * space, volume) - shed;
    const change = this.film.grow(dt, level, energy, thermal,
      flow, this.chemistry.budget(volume), this.nutrientAvailability);
    this.chemistry.absorb(change.uptake, volume);
    this.suspended += change.shed + shed;
    // Include grazing between steps. Mechanical removal is accounted for separately.
    const rate = (this.film.percent - this.lastDensity) * 60 / dt;
    this.lastDensity = this.film.percent;
    this.trend += (rate - this.trend) * -Math.expm1(-dt / 5);
  }
}
