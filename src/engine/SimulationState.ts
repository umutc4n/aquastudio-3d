import { SPEEDS, type SimulationClock } from './SimulationClock';
import type { LifeState } from './fish/LifeCycle';
import { validFishName } from './fish/FishName';
import { FISH_SPECIES, getSpeciesById } from '../data/fishSpecies';
import type { EcosystemEvent, WaterType } from '../types/aquarium';
import { COLUMNS, ROWS } from './ecology/GlassBiofilm';
import { freshChemistry } from './ecology/WaterChemistry';
import type { FishManager } from './FishManager';
import type { ParticleSystem } from './ParticleSystem';
import type { WaterSystem } from './WaterSystem';

export interface SimulationState {
  clock: ReturnType<SimulationClock['snapshot']>;
  water: ReturnType<WaterSystem['snapshot']>;
  population: ReturnType<FishManager['snapshot']>;
  particles: ReturnType<ParticleSystem['snapshot']>;
  events: EcosystemEvent[];
}

function between(value: unknown, min = 0, max = 1e8): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function vector(v: unknown, min = -20): boolean {
  return Array.isArray(v) && v.length === 3 && v.every(n => between(n, min, 20));
}

function validWater(w: SimulationState['water'], height: number, type: WaterType): boolean {
  if (!w || !between(w.temperature, 19, 31) || typeof w.filter !== 'boolean'
    || !between(w.level, height - 0.95001, height + 0.00001) || !between(w.pending, 0, 0.25)
    || !between(w.eaten) || !['idle', 'draining', 'refilling'].includes(w.phase)
    || !between(w.timer, 0, 2.6)) return false;
  const pad = w.scraper;
  if (pad !== null && (!pad || !Number.isInteger(pad.wall) || !between(pad.wall, 0, 2)
    || !Number.isInteger(pad.lane) || !between(pad.lane, 0, 4) || !between(pad.distance, 0, 18))) return false;
  const e = w.ecology;
  if (!e || !between(e.plantMass) || !between(e.suspended) || !between(e.trend, -1e5, 1e5)
    || !Array.isArray(e.film) || e.film.length !== COLUMNS * ROWS
    || !e.film.every(n => between(n, 0, 1))) return false;
  const p = e.pools;
  if (!p) return false;
  const keys = Object.keys(freshChemistry(type, 25)) as (keyof typeof p)[];
  return keys.every(k => between(p[k])) && between(p.firstStage, 0, 1)
    && between(p.secondStage, 0, 1) && p.co2 > 0
    && (type === 'saltwater' ? between(p.salt, 30, 55) : p.salt === 0);
}

function validLife(s: LifeState): boolean {
  return !!s && between(s.lifetime, 1, 10000) && between(s.age, 0, s.lifetime)
    && typeof s.female === 'boolean' && between(s.illness, 0, 100)
    && between(s.nutrition) && between(s.brood) && between(s.cooldown)
    && between(s.readiness, 0, 1);
}

function validPopulation(pop: SimulationState['population'], type: WaterType): boolean {
  if (!pop || !pop.sizes || !Array.isArray(pop.fish) || !Number.isSafeInteger(pop.nextUid)
    || pop.nextUid < 1) return false;
  if (!FISH_SPECIES.every(sp => between(pop.sizes[sp.id], sp.minSizeCm, sp.maxSizeCm))) return false;
  if (pop.exposure !== undefined && !between(pop.exposure, 0, 0.5)) return false;
  const seen = new Set<string>();
  for (const f of pop.fish) {
    const sp = f && getSpeciesById(f.species);
    if (!sp || sp.waterType !== type || !between(f.size, sp.minSizeCm * 0.3, sp.maxSizeCm) || !validLife(f.life)
      || typeof f.uid !== 'string' || !/^fish-[1-9][0-9]*$/.test(f.uid)
      || (f.name !== undefined && !validFishName(f.name))
      || seen.has(f.uid) || !(Number(f.uid.slice(5)) < pop.nextUid)
      || !vector(f.position) || !vector(f.velocity) || !between(f.hunger, 0, 100)
      || !between(f.health, 0, 100) || !between(f.stress, 0, 100)
      || !between(f.gut) || !between(f.digestion) || !between(f.cooldown)) return false;
    const c = f.condition;
    if (c !== undefined && (!c || typeof c.cause !== 'string' || c.cause.length > 80
      || typeof c.gasping !== 'boolean' || typeof c.resting !== 'boolean'
      || !between(c.rate, 0.5, 2))) return false;
    seen.add(f.uid);
  }
  return true;
}

/** Validate everything before disposing the previous scene, including partial maintenance. */
export function isSimulation(input: unknown, type: WaterType, height: number): input is SimulationState {
  if (!input || typeof input !== 'object') return false;
  const { water, population, particles, events, clock } = input as SimulationState;
  if (!clock || !between(clock.days) || !SPEEDS.includes(clock.speed)
    || typeof clock.paused !== 'boolean' || typeof clock.automatic !== 'boolean') return false;
  if (!validWater(water, height, type) || !validPopulation(population, type)
    || !particles || !between(particles.overflow)
    || !Array.isArray(particles.food) || particles.food.length > 40
    || !Array.isArray(particles.waste) || particles.waste.length > 45) return false;
  for (const item of [...particles.food, ...particles.waste]) {
    if (!item || !vector(item.position) || !vector(item.scale, 0) || !between(item.speed, 0, 1)
      || !between(item.mass) || typeof item.settled !== 'boolean') return false;
  }
  return Array.isArray(events) && events.length <= 8 && events.every(event =>
    event && Number.isSafeInteger(event.id) && typeof event.timestamp === 'string'
    && typeof event.message === 'string' && event.message.length < 512 && event.timestamp.length < 80);
}
