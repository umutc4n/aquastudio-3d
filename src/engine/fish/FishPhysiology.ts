import type { FishSpecies, LightingPreset, WaterReadings } from '../../types/aquarium';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const deviation = (v: number, lo: number, hi: number) => Math.max(0, lo - v, v - hi);

/** Individual, reversible responses. Exposure duration matters more than a single reading. */
export class FishPhysiology {
  public health = 100;
  public stress = 0;
  public cause = '';
  public gasping = false;
  public resting = false;
  public metabolicRate = 1;

  constructor(private readonly species: FishSpecies) {}

  public get activity(): number {
    return (0.44 + 0.0056 * this.health) * (this.resting && !this.gasping ? 0.52 : 1);
  }

  public step(dt: number, water: WaterReadings, lighting: LightingPreset,
    hunger: number, peers: number, pressure: number, threatened: boolean): void {
    const sp = this.species;
    const nocturnal = sp.bodyShape === 'eel' || sp.behavior === 'glass-cleaner';
    this.resting = nocturnal ? lighting === 'day' : lighting === 'night';
    this.gasping = water.oxygen < (this.gasping ? 4.9 : 4.1);
    const marine = sp.waterType === 'saltwater';
    const risks: [string, number][] = [
      ['Oksijen düşük', (5 - water.oxygen) / 3],
      ['Serbest amonyak', water.freeAmmonia / 0.045],
      ['Nitrit', water.nitrite / (marine ? 1.2 : 0.34)],
      ['Nitrat', (water.nitrate - 5) / 15],
      ['Tuzluluk', Math.abs(water.salinity - (marine ? 35 : 0)) / 5],
      ['Sıcaklık', deviation(water.temp, sp.minTempC, sp.maxTempC) / 4],
      ['pH', deviation(water.ph, ...sp.phRange) / 0.9],
      ['Alan dar', (1 - water.liters / sp.minTankLiters) * 0.72],
      ['Aşırı yoğunluk', (pressure - 1) * 0.6],
      ['Sürü küçük', sp.schooling ? (5 - peers) * 0.072 : 0],
      ['Bölge kavgası', sp.id === 'betta' && peers > 1 ? 0.66 : 0],
      ['Avcı yakında', threatened ? 0.76 : 0],
      ['Açlık', (hunger - 75) / 25],
    ];
    let strongest = 0, combined = 0;
    this.cause = '';
    for (const [label, risk] of risks) {
      combined += clamp(risk) ** 2;
      if (risk > strongest) {
        strongest = risk;
        if (risk > 0.18) this.cause = label;
      }
    }
    const target = 100 * clamp(Math.sqrt(combined));
    this.stress += (target - this.stress) * -Math.expm1(-dt / (target > this.stress ? 14 : 38));
    const harm = Math.max(0, this.stress - 48) * 0.006 + Math.max(0, 2 - water.oxygen) * 0.55;
    const recovery = this.stress < 35 && hunger < 70 ? 0.12 : 0;
    this.health = Math.max(0, Math.min(100, this.health + dt * (recovery - harm)));
    this.metabolicRate = (this.resting ? 0.73 : 1) * (1 + this.stress * 0.0035);
  }
}
