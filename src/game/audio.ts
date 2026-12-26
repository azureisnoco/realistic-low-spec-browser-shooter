import type { WeaponId } from "./types";

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      const length = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
  }

  private noise(duration: number, frequency: number, gainValue: number, type: BiquadFilterType = "lowpass"): void {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.22), now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + duration);
  }

  private tone(frequency: number, duration: number, gainValue: number, type: OscillatorType = "sine", slideTo?: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration);
  }

  shot(weapon: WeaponId): void {
    if (weapon === "rifle") {
      this.noise(0.16, 2400, 0.72, "lowpass");
      this.tone(115, 0.11, 0.34, "triangle", 48);
    } else {
      this.noise(0.13, 3000, 0.58, "lowpass");
      this.tone(150, 0.09, 0.26, "triangle", 62);
    }
  }

  enemyShot(distance: number): void {
    const volume = Math.max(0.08, 0.34 - distance * 0.012);
    this.noise(0.12, 1250, volume, "lowpass");
    this.tone(82, 0.08, volume * 0.5, "triangle", 42);
  }

  dry(): void {
    this.tone(720, 0.035, 0.12, "square", 420);
  }

  reloadStage(): void {
    this.noise(0.055, 1700, 0.18, "bandpass");
    this.tone(240, 0.05, 0.08, "square", 170);
  }

  hit(headshot: boolean): void {
    this.tone(headshot ? 1180 : 820, 0.055, 0.16, "square", headshot ? 760 : 520);
    this.noise(0.05, 2600, 0.12, "bandpass");
  }

  kill(): void {
    this.tone(180, 0.16, 0.18, "sawtooth", 70);
  }

  hurt(): void {
    this.noise(0.18, 620, 0.3, "lowpass");
    this.tone(95, 0.16, 0.18, "sine", 55);
  }

  objective(): void {
    this.tone(520, 0.12, 0.16, "triangle");
    window.setTimeout(() => this.tone(780, 0.18, 0.16, "triangle"), 120);
  }

  uiClick(): void {
    this.tone(540, 0.045, 0.09, "square", 390);
  }

  destroy(): void {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
    this.master = null;
  }
}
