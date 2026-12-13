import { AquariumEcology } from './ecology/AquariumEcology';
import { GlassScraper } from './ecology/GlassScraper';
import type { GlassSite } from './ecology/GlassBiofilm';
import type { LightingPreset, WaterType } from '../types/aquarium';
import type { AmbientAudioEngine } from './AmbientAudioEngine';
import { TANK_DIMENSIONS } from './constants';
import type { ParticleSystem } from './ParticleSystem';
import type { TankEnvironment } from './TankEnvironment';

/** Owns the maintenance cycle and synchronises rendered water, particles and sound. */
export class WaterSystem {
  // Biological filtration, thermostat, glass algae & water renewal state
  private filterRunning = true;
  private waterTempC = 25.5;
  private targetTempC = 25.5;
  private heaterOn = true;
  private readonly ecology = new AquariumEcology();
  private readonly scraper = new GlassScraper();
  private ecologyTime = 0;
  private paintTime = 0;
  private bottomFoodEaten = 0;
  private waterChangePhase: 'idle' | 'draining' | 'refilling' = 'idle';
  private waterChangeTimer = 0;
  private currentWaterLevel: number = TANK_DIMENSIONS.waterLevel;

  constructor(
    private readonly environment: TankEnvironment,
    private readonly particles: ParticleSystem,
    private readonly audioEngine: AmbientAudioEngine,
    private readonly onChange: () => void,
  ) {}

  public get level(): number { return this.currentWaterLevel; }
  public get leafGrowth(): number { return this.ecology.leafGrowth; }
  public get flow(): number { return this.filterRunning ? this.ecology.chemistry.flow : 0; }
  public get filtering(): boolean { return this.filterRunning; }
  public get changing(): boolean { return this.waterChangePhase !== 'idle'; }
  public get temperature(): number { return this.waterTempC; }
  public get quality(): number { return this.ecology.clarity; }
  public get algae(): number { return this.ecology.film.percent; }
  public get thermostat() {
    return { targetTempC: this.targetTempC, heaterOn: this.heaterOn };
  }

  public get readings() {
    return this.ecology.chemistry.read(this.ecology.liters, this.temperature);
  }

  public get stats() {
    return {
      ...this.thermostat,
      readings: this.readings,
      aerators: this.aerators,
      missingLiters: Math.max(0, TANK_DIMENSIONS.width * TANK_DIMENSIONS.depth
        * (TANK_DIMENSIONS.waterLevel - this.level)),
      waterTempC: Number(this.waterTempC.toFixed(1)),
      waterQualityPct: Math.round(this.ecology.clarity),
      algaePct: Number(this.algae.toFixed(1)),
      nutrientPct: Math.round(100 * this.ecology.nutrientAvailability),
      growthPerMinute: Number(this.ecology.growthPerMinute.toFixed(2)),
      uneatenFood: this.particles.getFoodCount(),
      glassCleaning: this.scraper.active,
      filterRunning: this.filterRunning,
      waterChanging: this.changing,
      bottomFoodEaten: this.bottomFoodEaten,
    };
  }

  public snapshot() {
    return {
      ecology: this.ecology.snapshot(), scraper: this.scraper.snapshot(),
      temperature: this.temperature, filter: this.filtering, eaten: this.bottomFoodEaten,
      level: this.level, phase: this.waterChangePhase, timer: this.waterChangeTimer,
      pending: Math.max(0, this.ecologyTime),
    };
  }

  public restore(state: ReturnType<WaterSystem['snapshot']>): void {
    this.setLevel(state.level);
    this.ecology.setLevel(state.level);
    this.ecology.restore(state.ecology);
    this.scraper.restore(state.scraper);
    this.waterTempC = state.temperature;
    this.filterRunning = state.filter;
    this.bottomFoodEaten = state.eaten;
    this.waterChangePhase = state.phase;
    this.waterChangeTimer = state.timer;
    this.ecologyTime = state.pending;
    this.environment.setSiphonVisible(state.phase === 'draining', state.timer);
    this.environment.setFilterRunning(state.filter);
    this.environment.setWaterQuality(this.quality);
    this.environment.drawFilm(this.ecology.film);
    this.environment.setHeaterActive(this.heaterOn && this.temperature <= this.targetTempC);
    this.particles.setFlow(this.ecology.chemistry.flow);
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), state.filter);
    this.audioEngine.setState(state.filter, this.changing);
  }

  public configure(target: number, heaterOn: boolean): void {
    this.setTargetTemp(target);
    this.waterTempC = this.targetTempC;
    this.heaterOn = heaterOn;
  }

  public resetLevel(): void {
    this.currentWaterLevel = TANK_DIMENSIONS.waterLevel;
    this.scraper.stop();
    this.environment.setScraperPose();
    const previous = this.ecology.liters;
    this.ecology.resize();
    const ratio = this.ecology.liters / previous;
    if (ratio < 1) {
      this.ecology.retain(ratio);
    } else {
      this.ecology.chemistry.mix(1 - 1 / ratio, this.temperature);
    }
    this.environment.setFilterRunning(this.filterRunning);
    this.environment.drawFilm(this.ecology.film);
    this.environment.setWaterQuality(this.quality);
    this.waterChangePhase = 'idle';
    this.waterChangeTimer = 0;
    this.environment.setWaterLevel(this.currentWaterLevel);
    this.environment.setSiphonVisible(false);
    this.particles.setWaterLevel(this.currentWaterLevel);
    this.particles.fitDebrisToTank();
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.audioEngine.setState(this.filterRunning, false);
  }

  public resetEcosystem(type: WaterType = 'freshwater'): void {
    this.ecology.reset(type, this.temperature);
    this.filterRunning = true;
    this.particles.removeDebris(true);
    this.bottomFoodEaten = 0;
    this.ecologyTime = this.paintTime = this.waterChangeTimer = 0;
  }

  private aerators = 0;

  public setAerators(count: number): void {
    if (count === this.aerators) return;
    this.aerators = count;
    this.ecology.setAerators(count);
    this.audioEngine.setEquipment(count, this.ecology.chemistry.flow);
  }
  public rinseFilter(): void { this.ecology.chemistry.rinse(); }

  private setLevel(level: number): void {
    this.currentWaterLevel = level;
    this.environment.setWaterLevel(level);
    this.particles.setWaterLevel(level);
  }

  public topUp(): void {
    if (this.changing) return;
    const before = this.ecology.liters;
    this.setLevel(TANK_DIMENSIONS.waterLevel);
    this.ecology.setLevel(this.level);
    this.ecology.chemistry.mix(1 - before / this.ecology.liters, this.temperature, 0);
  }

  private evaporate(dt: number, lighting: LightingPreset): void {
    const deficit = TANK_DIMENSIONS.waterLevel - this.level;
    // Reduced exposed area as water recedes under the hood.
    const loss = dt * 0.000064 * Math.exp((this.temperature - 25) * 0.06)
      * (lighting === 'day' ? 1.15 : 1) * (this.filtering ? 1.2 : 1)
      * Math.max(0, 1 - deficit / 0.75);
    const before = this.ecology.liters;
    this.setLevel(this.level - loss);
    this.ecology.setLevel(this.level);
    const pools = this.ecology.chemistry.pools;
    const ratio = before / this.ecology.liters;
    pools.salt *= ratio;
    pools.acidity *= ratio;
  }

  public setPlantArea(area: number): void { this.ecology.setPlantArea(area); }
  public recordCleanedFood(): void { this.bottomFoodEaten++; }

  public feedingSite(origin: { x: number; y: number; z: number }): GlassSite | undefined {
    return this.ecology.film.feedingSite(origin, this.level);
  }

  public graze(site: GlassSite, radius: number, dt: number): number {
    const { width, depth } = TANK_DIMENSIONS;
    const front = site.wall === 'front';
    const length = front ? width : depth;
    const along = front ? site.x : site.wall === 'left' ? site.z : -site.z;
    const u = along / length + 0.5;
    return this.ecology.film.remove(site.wall, u - radius / length, u + radius / length,
      site.y - radius, Math.min(this.level, site.y + radius), -Math.expm1(-dt * 2.4));
  }

  public toggleFilter(): void {
    this.filterRunning = !this.filterRunning;
    this.environment.setFilterRunning(this.filterRunning);
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.audioEngine.setState(this.filterRunning, this.waterChangePhase !== 'idle');
  }

  public setTargetTemp(tempC: number): void {
    this.targetTempC = Math.max(20, Math.min(30, Number(tempC.toFixed(1))));
  }

  public toggleHeater(): void {
    this.heaterOn = !this.heaterOn;
    this.environment.setHeaterActive(this.heaterOn && this.waterTempC < this.targetTempC);
  }

  public startGlassClean(): void {
    this.scraper.start();
  }

  public startWaterChange(): void {
    if (this.waterChangePhase !== 'idle') return;
    this.topUp();
    this.waterChangePhase = 'draining';
    this.waterChangeTimer = 0;
    this.environment.setSiphonVisible(true, 0);
    this.audioEngine.setState(this.filterRunning, true);
  }

  public update(dt: number, lighting: LightingPreset, fishLoad: number): void {
    this.updateTemperature(dt);
    this.updateWaterChange(dt);
    this.ecologyTime += dt;
    this.paintTime += dt;
    // Integrate slow processes at 4 Hz independently of rendering frame rate.
    const step = 0.25;
    while (this.ecologyTime + 1e-9 >= step) {
      this.ecologyTime -= step;
      if (!this.changing) this.evaporate(step, lighting);
      this.audioEngine.setEquipment(this.aerators, this.ecology.chemistry.flow);
      this.particles.setFlow(this.ecology.chemistry.flow);
      this.ecology.step(step, this.particles.releaseDetritus(step), {
        level: this.level, lighting, fishLoad, tempC: this.waterTempC, filtering: this.filterRunning,
      });
      this.environment.setWaterQuality(this.quality);
    }

    const wiping = this.scraper.active;
    if (wiping) {
      this.environment.setScraperPose(this.scraper.advance(dt, this.ecology.film));
      this.ecology.recordScraping();
      if (!this.scraper.active) this.onChange();
    }
    if (this.paintTime >= (wiping ? 0.08 : 0.5) || (wiping && !this.scraper.active)) {
      this.environment.drawFilm(this.ecology.film);
      this.paintTime = 0;
    }
  }

  private updateWaterChange(dt: number): void {
    if (!this.changing) return;
    const draining = this.waterChangePhase === 'draining';
    this.waterChangeTimer += dt;
    const progress = Math.min(1, this.waterChangeTimer / (draining ? 2.6 : 2.4));
    this.setLevel(TANK_DIMENSIONS.waterLevel - 0.95 * (draining ? progress : 1 - progress));
    if (draining) {
      this.ecology.drainTo(this.level);
      this.environment.setSiphonVisible(true, this.waterChangeTimer);
    } else {
      const previous = this.ecology.liters;
      this.ecology.setLevel(this.level);
      this.ecology.chemistry.mix(1 - previous / this.ecology.liters, this.temperature);
    }
    if (progress < 1) return;
    this.waterChangeTimer = 0;
    if (draining) {
      this.particles.removeDebris();
      this.waterChangePhase = 'refilling';
      this.environment.setSiphonVisible(false);
    } else {
      this.waterChangePhase = 'idle';
      this.audioEngine.setState(this.filterRunning, false);
      this.environment.setWaterQuality(this.quality);
      this.onChange();
    }
  }

  private updateTemperature(dt: number): void {
    // A heater cannot actively cool a tank. Heat loss varies with tank depth.
    const ambient = 20.5;
    const cooling = (ambient - this.waterTempC) * 0.002 / Math.max(0.5, this.level / 4);
    const power = 0.078 * (180 / this.ecology.liters) ** 0.45;
    const afterLoss = this.waterTempC + cooling * dt;
    const heat = this.heaterOn ? Math.min(power * dt, Math.max(0, this.targetTempC - afterLoss)) : 0;
    this.waterTempC = afterLoss + heat;
    this.environment.setHeaterActive(heat > 0);
  }
}
