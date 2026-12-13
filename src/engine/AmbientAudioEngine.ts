/**
 * Pure Web Audio API procedural underwater ambiance engine.
 * Synthesizes gentle filter water circulation, soft bubble murmur, and siphon rush
 * without external audio assets. Starts muted until user enables audio.
 */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterFlowGain: GainNode | null = null;
  private bubbleGain: GainNode | null = null;
  private siphonGain: GainNode | null = null;
  private enabled = false;
  private filterRunning = true;
  private waterChanging = false;
  private aerators = 0;
  private flow = 1;
  private paused = false;

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncGains();
  }

  public setEquipment(count: number, flow: number): void {
    if (count === this.aerators && Math.abs(flow - this.flow) < 0.01) return;
    this.aerators = count;
    this.flow = flow;
    this.syncGains();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (!this.enabled) {
      this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  private initGraph(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    // Create 3-second looping soft pink noise buffer
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    // 1. Filter motor gentle underwater flow hum (lowpass ~260 Hz)
    const flowSrc = this.ctx.createBufferSource();
    flowSrc.buffer = buffer;
    flowSrc.loop = true;
    const flowFilter = this.ctx.createBiquadFilter();
    flowFilter.type = 'lowpass';
    flowFilter.frequency.value = 260;
    this.filterFlowGain = this.ctx.createGain();
    this.filterFlowGain.gain.value = 0.28;
    flowSrc.connect(flowFilter).connect(this.filterFlowGain).connect(this.masterGain);
    flowSrc.start();

    // 2. Soft air-stone bubble shimmer (bandpass ~720 Hz with slow LFO modulation)
    const bubSrc = this.ctx.createBufferSource();
    bubSrc.buffer = buffer;
    bubSrc.loop = true;
    const bubFilter = this.ctx.createBiquadFilter();
    bubFilter.type = 'bandpass';
    bubFilter.frequency.value = 720;
    bubFilter.Q.value = 2.4;
    this.bubbleGain = this.ctx.createGain();
    this.bubbleGain.gain.value = 0.14;
    bubSrc.connect(bubFilter).connect(this.bubbleGain).connect(this.masterGain);
    bubSrc.start();

    // 3. Siphon water-change flow (bandpass ~460 Hz, active only during water change)
    const siphSrc = this.ctx.createBufferSource();
    siphSrc.buffer = buffer;
    siphSrc.loop = true;
    const siphFilter = this.ctx.createBiquadFilter();
    siphFilter.type = 'bandpass';
    siphFilter.frequency.value = 460;
    siphFilter.Q.value = 1.1;
    this.siphonGain = this.ctx.createGain();
    this.siphonGain.gain.value = 0.0001;
    siphSrc.connect(siphFilter).connect(this.siphonGain).connect(this.masterGain);
    siphSrc.start();
  }

  public enable(): void {
    this.initGraph();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.enabled = true;
    this.masterGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.25);
    this.syncGains();
  }

  public disable(): void {
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    }
  }

  public setState(filterRunning: boolean, waterChanging: boolean): void {
    this.filterRunning = filterRunning;
    this.waterChanging = waterChanging;
    this.syncGains();
  }

  private syncGains(): void {
    if (!this.ctx || !this.filterFlowGain || !this.siphonGain) return;
    const t = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(this.paused || !this.enabled ? 0 : 0.32, t, 0.15);
    this.bubbleGain?.gain.setTargetAtTime(Math.min(0.22, this.aerators * 0.14), t, 0.25);
    this.filterFlowGain.gain.setTargetAtTime(this.filterRunning ? 0.28 * this.flow : 0, t, 0.25);
    this.siphonGain.gain.setTargetAtTime(this.waterChanging ? 0.36 : 0.0001, t, 0.2);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
