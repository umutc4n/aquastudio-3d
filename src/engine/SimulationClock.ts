import type { LightingPreset } from '../types/aquarium';

export const DAY_SECONDS = 240;
export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = typeof SPEEDS[number];

export class SimulationClock {
  public days = 8 / 24;
  public speed: Speed = 1;
  public paused = false;
  public automatic = true;

  public get light(): LightingPreset {
    const hour = ((this.days + 1e-10) % 1) * 24;
    return hour >= 7 && hour < 18 ? 'day' :
      hour >= 6 && hour < 20 ? 'sunset' : 'night';
  }

  public get label(): string {
    const minutes = Math.floor((this.days + 1e-10) * 1440);
    const pad = (n: number) => String(n).padStart(2, '0');
    return (1 + Math.floor(minutes / 1440)) + '. gün · ' +
      pad(Math.floor(minutes / 60) % 24) + ':' + pad(minutes % 60);
  }

  public snapshot() {
    return { days: this.days, speed: this.speed, paused: this.paused, automatic: this.automatic };
  }

  public restore(saved?: ReturnType<SimulationClock['snapshot']>): void {
    const state = saved ?? new SimulationClock().snapshot();
    this.days = state.days;
    this.speed = state.speed;
    this.paused = state.paused;
    this.automatic = state.automatic;
  }

  /** Only rendered elapsed time advances the tank. Substeps keep motion and contacts stable. */
  public advance(elapsed: number, step: (dt: number) => void): void {
    if (this.paused || elapsed <= 0) return;
    const duration = Math.min(elapsed, 0.2) * this.speed;
    const count = Math.ceil(duration / 0.05);
    const dt = duration / count;
    for (let i = 0; i < count; i++) {
      this.days += dt / DAY_SECONDS;
      step(dt);
    }
  }
}
