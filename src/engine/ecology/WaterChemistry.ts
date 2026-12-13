import type { WaterType } from '../../types/aquarium';

// Nutrient pools share the film's food-equivalent unit. Gas pools are mg/L.
// Rate constants below are for the accelerated virtual tank.
const N_PER_UNIT = 8;
const saturation = (temp: number, salt: number) =>
  8.27 * Math.exp(-0.019 * (temp - 25) - 0.0058 * salt);

export function freshChemistry(type: WaterType, temp: number) {
  const salt = type === 'saltwater' ? 35 : 0;
  return {
    ammonia: 0, nitrite: 0, nitrate: 0, trapped: 0,
    firstStage: 0.23, secondStage: 0.14, acidity: 0,
    oxygen: saturation(temp, salt), co2: 2, salt,
  };
}

export interface ChemistryStep {
  temp: number;
  thermal: number;
  volume: number;
  flow: number;
  aerators: number;
  fish: number;
  foliage: number;
  decay: number;
  captured: number;
}

/** Well-mixed water with two attached bacterial populations and a mechanical pad. */
export class WaterChemistry {
  public pools = freshChemistry('freshwater', 25.5);
  private sourceSalt = 0;

  public reset(type: WaterType, temp: number): void {
    this.pools = freshChemistry(type, temp);
    this.sourceSalt = this.pools.salt;
  }

  public get available(): number { return this.pools.ammonia + this.pools.nitrate; }
  public get flow(): number { return 1 / (1 + this.pools.trapped / 12); }

  public rinse(): void { this.pools.trapped = 0; }

  public drain(fractionLeft: number): void {
    this.pools.ammonia *= fractionLeft;
    this.pools.nitrate *= fractionLeft;
    this.pools.nitrite *= fractionLeft;
  }

  /** Only the new volume introduces oxygen and buffer. Drain leaves concentrations unchanged. */
  public mix(fractionNew: number, temp: number, salt = this.sourceSalt): void {
    const p = this.pools;
    p.oxygen += (saturation(temp, salt) - p.oxygen) * fractionNew;
    p.co2 += (2 - p.co2) * fractionNew;
    p.acidity *= 1 - fractionNew;
    p.salt += (salt - p.salt) * fractionNew;
  }

  public read(volume: number, temp: number) {
    const p = this.pools;
    const marine = p.salt / 35;
    const ph = Math.max(4, 7.15 + 1.05 * marine
      - (0.52 * Math.log10(p.co2 / 2) + p.acidity) / (1 + 1.8 * marine));
    const tan = p.ammonia * N_PER_UNIT / volume;
    const freeAmmonia = tan / (1 + 10 ** (0.09018 + 2729.92 / (temp + 273.15) - ph));
    return {
      oxygen: p.oxygen, co2: p.co2, salinity: p.salt, ph, tan, freeAmmonia,
      nitrite: p.nitrite * N_PER_UNIT / volume, nitrate: p.nitrate * N_PER_UNIT / volume,
      bacteriaPct: Math.round(100 * Math.min(p.firstStage, p.secondStage)),
      flowPct: Math.round(100 * this.flow), liters: volume, temp,
    };
  }

  public step(dt: number, c: ChemistryStep): void {
    const p = this.pools;
    const { temp, thermal, volume, flow, aerators, fish, foliage, decay, captured } = c;
    p.trapped += captured;
    const rot = p.trapped * -Math.expm1(-dt * thermal * 0.00065);
    p.trapped -= rot;
    const respiration = (dt * thermal * (fish * 0.083 + foliage * 0.064)
      + (decay + rot) * 32) / volume;
    const exchange = 0.003 * (180 / volume) ** 0.33 + flow * 0.018 + 0.012 * aerators;
    p.oxygen += (saturation(temp, p.salt) - p.oxygen) * -Math.expm1(-exchange * dt);
    p.co2 += (2 - p.co2) * -Math.expm1(-exchange * dt * 0.7);
    p.co2 += Math.min(p.oxygen, respiration) * 1.25;
    p.oxygen = Math.max(0, p.oxygen - respiration);

    p.ammonia += decay + rot + fish * thermal * dt * 0.00092;
    // Residual activity on the substrate continues when the pump stops.
    const activity = thermal * (0.1 + 0.9 * flow) * p.oxygen / (1.2 + p.oxygen);
    const capacity = activity * dt * volume * 0.00032;
    const convert = (pool: number, colony: number, demand: number) => {
      const food = pool / (pool + 0.0009 * volume);
      const mass = Math.min(pool, capacity * colony * food, p.oxygen * volume / demand);
      p.oxygen = Math.max(0, p.oxygen - mass * demand / volume);
      const growth = mass / volume * 14 * (1 - colony);
      const dieOff = dt * (0.00018 + (p.oxygen < 1 ? 0.002 : 0)) * colony;
      return { mass, colony: Math.max(0.025, Math.min(1, colony + growth - dieOff)) };
    };
    const first = convert(p.ammonia, p.firstStage, 3.43 * N_PER_UNIT);
    p.firstStage = first.colony;
    p.ammonia -= first.mass;
    p.nitrite += first.mass;
    p.acidity = Math.min(2, p.acidity + first.mass * 0.23 / volume);
    const second = convert(p.nitrite, p.secondStage, 1.14 * N_PER_UNIT);
    p.secondStage = second.colony;
    p.nitrite -= second.mass;
    p.nitrate += second.mass;
  }

  /** Both plants and attached algae draw from this same limited resource. */
  public budget(volume: number): number {
    return Math.min(this.available, Math.max(0, this.pools.co2 - 0.1) * volume / 30);
  }

  public absorb(demand: number, volume: number): number {
    const p = this.pools;
    const used = Math.min(this.budget(volume), demand);
    if (!used) return 0;
    const retained = Math.max(0, 1 - used / this.available);
    p.ammonia *= retained;
    p.nitrate *= retained;
    p.co2 -= used * 30 / volume;
    p.oxygen += used * 22 / volume;
    return used;
  }
}
