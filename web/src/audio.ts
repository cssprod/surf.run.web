// Placeholder audio, all synthesised with Web Audio (no asset files yet):
// a surf loop that follows speed, a carve swish, and one-shot effects.
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private surf!: GainNode;
  private surfFilter!: BiquadFilterNode;
  private carve!: GainNode;
  volume = 0.7;

  /** must be called from a user gesture */
  unlock(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const loop = (freq: number, type: BiquadFilterType): [GainNode, BiquadFilterNode] => {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(f).connect(g).connect(this.master);
        src.start();
        return [g, f];
      };
      [this.surf, this.surfFilter] = loop(500, 'lowpass');
      [this.carve] = loop(2400, 'bandpass');
    } catch { this.ctx = null; }
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  /** call every frame; playing = a run is active */
  update(playing: boolean, speed: number, carve: number, riding: boolean, danger = 0): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // danger 0..1: the foam ball roars as it closes in
    this.surf.gain.setTargetAtTime(playing ? 0.22 + 0.3 * danger : 0.05, now, 0.2);
    this.surfFilter.frequency.setTargetAtTime(300 + speed * 45, now, 0.2);
    this.carve.gain.setTargetAtTime(playing && riding ? Math.abs(carve) * 0.12 : 0, now, 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain = 0.25, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }

  /** streak: coins picked up in a row; each one rings a semitone higher */
  play(name: string, streak = 0): void {
    const up = 2 ** (Math.min(streak, 12) / 12);
    switch (name) {
      case 'dollar': this.tone('square', 990 * up, 1320 * up, 0.09, 0.12); break;
      case 'go': this.tone('triangle', 880, 880, 0.25, 0.2); break;
      case 'ready': this.tone('triangle', 440, 440, 0.12, 0.16); break;
      case 'pearl': this.tone('square', 1320, 1980, 0.1, 0.14); this.tone('square', 1980, 2640, 0.14, 0.12, 0.08); break;
      case 'wax': this.tone('triangle', 660, 880, 0.15, 0.2); break;
      case 'launch': this.tone('sawtooth', 220, 880, 0.3, 0.14); break;
      case 'land': this.tone('sine', 160, 50, 0.22, 0.5); break;
      case 'trick': this.tone('triangle', 660, 660, 0.1, 0.2); this.tone('triangle', 990, 990, 0.18, 0.2, 0.1); break;
      case 'power': [440, 554, 659, 880].forEach((f, i) => this.tone('square', f, f, 0.1, 0.12, i * 0.07)); break;
      case 'kelp': this.tone('sawtooth', 140, 70, 0.25, 0.3); break;
      case 'jelly': this.tone('sawtooth', 900, 120, 0.35, 0.2); break;
      case 'wipe': this.tone('sawtooth', 330, 40, 0.7, 0.35); this.tone('square', 90, 30, 0.5, 0.3, 0.05); break;
      case 'finish': [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.22, i * 0.13)); break;
    }
  }
}
