import type { FishSexChoice, FishSpecies } from '../../types/aquarium';
import { DAY_SECONDS } from '../SimulationClock';
import type { FishPhysiology } from './FishPhysiology';

export function newLife(species: FishSpecies, juvenile: boolean, sex: FishSexChoice = 'random') {
  const [low, high] = species.lifespanYears;
  const lifetime = (low + Math.random() * (high - low)) * 365;
  return {
    age: juvenile ? 0 : lifetime * 0.16, lifetime,
    female: juvenile || sex === 'random' ? Math.random() < 0.5 : sex === 'female',
    illness: 0, brood: 0, cooldown: 0, nutrition: 0, readiness: 0,
  };
}

export type LifeState = ReturnType<typeof newLife>;

/** Compressed individual development and environmental illness. No random death roll. */
export class LifeCycle {
  public state: LifeState;

  constructor(readonly species: FishSpecies, initial: LifeState = newLife(species, false)) {
    this.state = initial;
  }

  public get mature(): boolean { return this.state.age >= this.state.lifetime * 0.09; }
  public get old(): boolean { return this.state.age > this.state.lifetime * 0.85; }
  public get stage(): string {
    return !this.mature ? 'Yavru' : this.old ? 'Yaşlı' : 'Yetişkin';
  }
  public get ill(): boolean { return this.state.illness >= 35; }
  public get canPair(): boolean {
    const s = this.state;
    return this.mature && !this.old && !this.ill && !s.brood && !s.cooldown && s.readiness >= 1 - 1e-9;
  }

  public pair(mate: LifeCycle): void {
    const s = this.state;
    const interval = this.species.id === 'guppy' ? 24 : this.species.id === 'reef-shark' ? 90 : 5;
    s.brood = interval;
    s.cooldown = mate.state.cooldown = interval + 9;
    s.readiness = mate.state.readiness = 0;
  }

  public step(dt: number, condition: FishPhysiology, hunger: number, size: number, ceiling: number) {
    const s = this.state;
    const days = dt / DAY_SECONDS;
    const wasIll = this.ill;
    s.age += days;
    const healthy = condition.stress < 30 && hunger < 70 && condition.health > 80;
    const strain = Math.max(0, (condition.stress - 42) / 58);
    s.illness = Math.min(100, Math.max(0, s.illness + dt *
      (strain * 0.72 - (condition.stress < 35 && hunger < 80 ? 0.28 : 0))));
    if (this.ill) condition.health = Math.max(0, condition.health - s.illness * 0.0016 * dt);
    const cause = s.age >= s.lifetime ? 'yaşlılık' : condition.health > 0 ? ''
      : condition.gasping ? 'oksijensizlik' : hunger >= 99 ? 'açlık'
      : this.ill ? 'hastalık ve uzun süreli stres' : condition.cause || 'sağlık kaybı';
    s.cooldown = Math.max(0, s.cooldown - days);
    s.readiness = healthy && !this.ill ? Math.min(1, s.readiness + days) : 0;
    const carrying = s.brood > 0;
    s.brood = s.brood <= days + 1e-9 ? 0 : s.brood - days;
    const hatch = carrying && !s.brood;
    // Growth spends the assimilated portion of meals and approaches a tank-dependent ceiling.
    const rate = this.mature ? 0.014 : 0.05;
    const growth = Math.min(s.nutrition, Math.max(0, ceiling - size) * days * rate
      * condition.health / 100 * (1 - condition.stress / 100));
    s.nutrition -= growth;
    return { growth, cause, hatch, illnessChanged: wasIll !== this.ill };
  }
}
