// Game sound, synthesised live with the Web Audio API (no files, no libraries).
//
// API (every method is a safe no-op before unlock() or without Web Audio):
//   unlock()                      call from a user gesture; repeat-safe, resumes the context
//   setVolume(v) / setSfxVolume(v) / setMusicVolume(v)   0..1
//   setMuted(b)
//   suspend() / resume()          page hidden or game paused (unlock() will not undo suspend())
//   update(playing, speed, carve, riding)   every frame of a run: water rush, carve hiss, air wind
//   quiet()                       every frame without a run (menus, pause, results): the ambience fades out
//   debugState()                  music scene, sequencer on, ambience targets (tests)
//   play(name, { step?, gain? })  one-shot; unknown names are ignored. `step` climbs a
//                                 pentatonic ladder (coin streaks, combos, stars, countdown)
//   startMusic() / stopMusic() / setScene('menu' | 'run' | 'tube' | 'boost' | 'results')
//   debugPeak()                   recent peak of the output (tests and meters)
//
// Effects: dollar pearl wax shieldbreak magnet rocket smash jump perfect ramp launch land
//   splash spray trick combo shark tubein loop speedup kelp jelly bolt wipe revive finish
//   star newbest levelup mission reward purchase equip denied click back countdown power
//   gust berg
//
// Music: "Coconut Current", an original surf-pop loop in D major at 118 BPM. Section A
// (D G Bm A | D F#m G A) and section B (G A F#m Bm | Em A D A7) alternate, 8 bars each;
// the lead switches between marimba and steel pan every 16 bars.

export type MusicScene = 'menu' | 'run' | 'tube' | 'boost' | 'results';
export interface PlayOpts { step?: number; gain?: number }

const MAX_VOICES = 24; // light effects (coins, clicks) are dropped above this
const HARD_VOICES = 48; // everything is dropped above this
const LIGHT = new Set(['dollar', 'pearl', 'click', 'spray', 'kelp', 'back']);
const LOOKAHEAD = 0.12; // seconds of music scheduled ahead
const TICK_MS = 25;
const BPM = 118;
const STEP = 60 / BPM / 4; // one 16th note

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
const PENTA = [0, 2, 4, 7, 9];
/** frequency ratio of the n-th step up the major pentatonic ladder */
const ladder = (n: number): number => {
  const k = Math.max(0, Math.min(14, Math.floor(n)));
  return 2 ** ((12 * Math.floor(k / 5) + (PENTA[k % 5] ?? 0)) / 12);
};
const D6 = hz(86);

// --- music data ----------------------------------------------------------------------
interface Chord { bass: number; pad: number[] }
const CH: Record<string, Chord> = {
  D: { bass: 38, pad: [62, 66, 69] },
  G: { bass: 43, pad: [59, 62, 67] },
  A: { bass: 45, pad: [61, 64, 69] },
  A7: { bass: 45, pad: [61, 64, 67] },
  Bm: { bass: 47, pad: [59, 62, 66] },
  Em: { bass: 40, pad: [59, 64, 67] },
  Fsm: { bass: 42, pad: [61, 66, 69] },
};
// melody: one char per 8th note; digits/letters index MEL_NOTES, '-' holds, '.' rests
const MEL_NOTES = [57, 59, 61, 62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81];
const MEL_KEYS = '0123456789abcde';
interface Section { chords: string[]; melody: string[] }
const SONG: Section[] = [
  {
    chords: ['D', 'G', 'Bm', 'A', 'D', 'Fsm', 'G', 'A'],
    melody: ['7.a.7.5-', '.6.8.a8-', 'a.8.5.8-', '4.7.9-7.', 'a.a.c.a-', '9.5.9.c-', 'b.a.8.6.', '7-..9-..'],
  },
  {
    chords: ['G', 'A', 'Fsm', 'Bm', 'Em', 'A', 'D', 'A7'],
    melody: ['..8a.b.a', '9-7-4-..', '..579.c.', 'a-8-5-..', '4.6.8.b-', 'a.9.7.4-', '3.5.7.a-', 'd-b-9-7.'],
  },
];
const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
const BASS: [step: number, semis: number, len: number][] = [
  [0, 0, 3], [3, 0, 2], [6, 7, 2], [8, 12, 2], [11, 0, 2], [12, 7, 2], [14, 12, 2],
];
interface SceneMix { kick: number; perc: number; fast: number; arp: number; cutoff: number; shelf: number; echo: number }
const SCENES: Record<MusicScene, SceneMix> = {
  menu: { kick: 0, perc: 0.45, fast: 0, arp: 0, cutoff: 1700, shelf: 0, echo: 0.18 },
  run: { kick: 1, perc: 1, fast: 0, arp: 0, cutoff: 14000, shelf: 0, echo: 0.1 },
  tube: { kick: 0.8, perc: 0.9, fast: 1, arp: 0, cutoff: 850, shelf: 0, echo: 0.5 },
  boost: { kick: 1, perc: 1, fast: 0.6, arp: 1, cutoff: 16000, shelf: 5, echo: 0.12 },
  results: { kick: 0, perc: 0.45, fast: 0, arp: 0, cutoff: 1700, shelf: 0, echo: 0.18 },
};

interface ToneOpts {
  type?: OscillatorType;
  to?: number; // end frequency (exponential glide over `glide` or the whole note)
  glide?: number;
  attack?: number;
  fm?: number; // FM modulator ratio (bell / steel-pan colour)
  index?: number; // FM depth, decays with the note
  vib?: number; // vibrato rate in Hz (depth 4 %)
  lp?: number; // low-pass cutoff
  echo?: number; // send to the effects echo
  out?: AudioNode;
}
interface NoiseOpts {
  type?: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
  attack?: number;
  echo?: number;
  out?: AudioNode;
}
interface Loop { gain: GainNode; filter: BiquadFilterNode }

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private echoIn!: GainNode;
  private amb!: GainNode;
  private analyser!: AnalyserNode;
  private peakBuf = new Float32Array(1024);
  private noiseBuf!: AudioBuffer;
  private water!: Loop;
  private hiss!: Loop;
  private wind!: Loop;
  private ambTargets = [-1, -1, -1, -1];
  // music
  private musicVol!: GainNode;
  private gate!: GainNode;
  private part!: Record<'lead' | 'pad' | 'bass' | 'kick' | 'perc' | 'fast' | 'arp', GainNode>;
  private mFilter!: BiquadFilterNode;
  private mShelf!: BiquadFilterNode;
  private mEcho!: GainNode;
  private seq: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private stepIdx = 0;
  private scene: MusicScene = 'menu';
  // state
  private voices = 0;
  private held = false;
  private muted = false;
  private shotGain = 1;
  volume = 0.7;
  sfxVolume = 1;
  musicVolume = 0.55;

  /** must be called from a user gesture */
  unlock(): void {
    if (this.ctx) {
      if (!this.held && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor({ latencyHint: 'interactive' });
      try {
        this.build(ctx);
      } catch (e) {
        void ctx.close().catch(() => undefined);
        throw e;
      }
      this.ctx = ctx;
      // iOS wants a sound started inside the gesture
      const blip = ctx.createBufferSource();
      blip.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      blip.connect(ctx.destination);
      blip.start();
      void ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v: number): void { this.volume = clamp01(v); this.applyMaster(); }
  setMuted(b: boolean): void { this.muted = b; this.applyMaster(); }
  setSfxVolume(v: number): void {
    this.sfxVolume = clamp01(v);
    if (this.ctx) this.sfx.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.03);
  }
  setMusicVolume(v: number): void {
    this.musicVolume = clamp01(v);
    if (this.ctx) this.musicVol.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.05);
  }

  suspend(): void {
    this.held = true;
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => undefined);
  }
  resume(): void {
    this.held = false;
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => undefined);
  }

  /** call every frame; playing = a run is active, speed in m/s, carve -1..1 */
  update(playing: boolean, speed: number, carve: number, riding: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const v = Math.max(0, Math.min(90, Number.isFinite(speed) ? speed : 0)) / 80;
    const c = Number.isFinite(carve) ? Math.min(1, Math.abs(carve)) : 0;
    this.ambTo(0, this.water.gain.gain, playing ? 0.1 + 0.16 * v : 0.035, 0.25);
    this.ambTo(1, this.water.filter.frequency, 280 + 2600 * v * v + 500 * v, 0.25);
    this.ambTo(2, this.hiss.gain.gain, playing && riding ? c * (0.05 + 0.09 * v) : 0, 0.04);
    this.ambTo(3, this.wind.gain.gain, playing && !riding ? 0.05 + 0.1 * v : 0, 0.15);
  }

  /** No run on screen (menus, pause, sheets): water, hiss and wind fade to silence; the music plays on. */
  quiet(): void {
    if (!this.ctx) return;
    this.ambTo(0, this.water.gain.gain, 0, 0.12);
    this.ambTo(2, this.hiss.gain.gain, 0, 0.04);
    this.ambTo(3, this.wind.gain.gain, 0, 0.08);
  }

  /** For tests and play-tests: what the mixer is asked to do (headless audio is inaudible). */
  debugState(): { scene: MusicScene; music: boolean; water: number; hiss: number; wind: number; ctx: string } {
    const a = this.ambTargets;
    return {
      scene: this.scene, music: this.seq !== null, water: Math.max(0, a[0] ?? 0), hiss: Math.max(0, a[2] ?? 0),
      wind: Math.max(0, a[3] ?? 0), ctx: this.ctx?.state ?? 'none',
    };
  }

  play(name: string, opts?: PlayOpts): void {
    const ctx = this.ctx;
    const fx = FX[name];
    if (!ctx || !fx || ctx.state !== 'running') return;
    if (this.voices >= HARD_VOICES || (this.voices >= MAX_VOICES && LIGHT.has(name))) return;
    this.shotGain = clamp01(opts?.gain ?? 1);
    fx(this, ctx.currentTime + 0.005, Math.max(0, opts?.step ?? 0));
  }

  startMusic(): void {
    const ctx = this.ctx;
    if (!ctx || this.seq !== null) return;
    this.nextTime = ctx.currentTime + 0.06;
    this.stepIdx = 0;
    this.gate.gain.cancelScheduledValues(ctx.currentTime);
    this.gate.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
    this.seq = setInterval(this.tick, TICK_MS);
  }

  stopMusic(): void {
    const ctx = this.ctx;
    if (!ctx || this.seq === null) return;
    clearInterval(this.seq);
    this.seq = null;
    this.gate.gain.cancelScheduledValues(ctx.currentTime);
    this.gate.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  }

  setScene(scene: MusicScene): void {
    const mix = SCENES[scene];
    if (!mix) return;
    this.scene = scene;
    if (this.ctx) this.applyScene(mix, 0.35, this.ctx.currentTime);
  }

  /** peak |sample| of the last ~20 ms of output */
  debugPeak(): number {
    if (!this.ctx) return 0;
    this.analyser.getFloatTimeDomainData(this.peakBuf);
    let p = 0;
    for (const s of this.peakBuf) p = Math.max(p, Math.abs(s));
    return p;
  }

  // --- graph -------------------------------------------------------------------------
  private build(ctx: AudioContext): void {
    const gain = (v: number, to?: AudioNode): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    };
    const filter = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => {
      const n = ctx.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      return n;
    };
    // master: gentle compressor acting as a limiter, analyser tap for debugPeak()
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 6;
    comp.ratio.value = 10;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = this.peakBuf.length;
    comp.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    this.master = gain(this.muted ? 0 : this.volume, comp);
    this.sfx = gain(this.sfxVolume, this.master);
    this.amb = gain(1, this.master);

    // effects echo: two short taps, darkened
    this.echoIn = gain(1);
    const dl = ctx.createDelay(1);
    dl.delayTime.value = 0.13;
    const dlf = filter('lowpass', 3200);
    const fb = gain(0.3);
    this.echoIn.connect(dl).connect(dlf).connect(fb).connect(dl);
    dlf.connect(gain(0.6, this.sfx));

    // white noise, shared by every noise voice and ambience loop
    const n = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, f: number, q: number, offset: number, to: AudioNode): Loop => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const fl = filter(type, f, q);
      const g = gain(0, to);
      src.connect(fl).connect(g);
      src.start(0, offset);
      return { gain: g, filter: fl };
    };
    // slow swells: the water breathes, the wind whistles up and down
    const lfo = (rate: number, depth: number, target: AudioParam): void => {
      const o = ctx.createOscillator();
      o.frequency.value = rate;
      o.connect(gain(depth)).connect(target);
      o.start();
    };
    const swell = gain(1, this.amb);
    this.water = loop('lowpass', 400, 0.5, 0, swell);
    this.hiss = loop('bandpass', 3200, 0.9, 0.6, this.amb);
    this.wind = loop('bandpass', 700, 2.5, 1.2, this.amb);
    lfo(0.13, 0.35, swell.gain);
    lfo(0.21, 260, this.wind.filter.frequency);

    // music: parts -> filter -> shelf -> (dry + echo) -> gate -> music volume
    this.musicVol = gain(this.musicVolume, this.master);
    this.gate = gain(0, this.musicVol);
    this.mFilter = filter('lowpass', 1700, 0.5);
    this.mShelf = ctx.createBiquadFilter();
    this.mShelf.type = 'highshelf';
    this.mShelf.frequency.value = 3000;
    this.mFilter.connect(this.mShelf).connect(this.gate);
    this.mEcho = gain(0.18);
    const md = ctx.createDelay(1);
    md.delayTime.value = STEP * 3; // dotted-8th echo
    const mdf = filter('lowpass', 2200);
    const mfb = gain(0.38);
    this.mShelf.connect(this.mEcho).connect(md).connect(mdf).connect(mfb).connect(md);
    mdf.connect(this.gate);
    this.part = {
      lead: gain(0.5, this.mFilter),
      pad: gain(0.16, this.mFilter),
      bass: gain(0.5, this.mFilter),
      kick: gain(0, this.mFilter),
      perc: gain(0.45, this.mFilter),
      fast: gain(0, this.mFilter),
      arp: gain(0, this.mFilter),
    };
    this.applyScene(SCENES[this.scene], 0.01, ctx.currentTime);
  }

  private applyMaster(): void {
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }

  private applyScene(m: SceneMix, tc: number, t: number): void {
    const p = this.part;
    p.kick.gain.setTargetAtTime(0.75 * m.kick, t, tc);
    p.perc.gain.setTargetAtTime(0.45 * m.perc, t, tc);
    p.fast.gain.setTargetAtTime(0.3 * m.fast, t, tc);
    p.arp.gain.setTargetAtTime(0.3 * m.arp, t, tc);
    this.mFilter.frequency.setTargetAtTime(m.cutoff, t, tc);
    this.mShelf.gain.setTargetAtTime(m.shelf, t, tc);
    this.mEcho.gain.setTargetAtTime(m.echo, t, tc);
  }

  private ambTo(i: number, param: AudioParam, v: number, tc: number): void {
    if (Math.abs((this.ambTargets[i] ?? -1) - v) < 0.002 * Math.max(1, v)) return;
    this.ambTargets[i] = v;
    param.setTargetAtTime(v, (this.ctx as AudioContext).currentTime, tc);
  }

  // --- voices (public only so the effect table below can use them) --------------------
  /** counts a voice and disconnects its nodes when its source ends */
  private track(src: AudioScheduledSourceNode, nodes: AudioNode[], counted: boolean): void {
    if (counted) this.voices++;
    src.onended = () => {
      if (counted) this.voices--;
      for (const n of nodes) n.disconnect();
    };
  }

  /** an enveloped oscillator; plain, swept, FM-bell or with vibrato */
  tone(t: number, f: number, dur: number, peak: number, o: ToneOpts = {}): void {
    const ctx = this.ctx as AudioContext;
    const out = o.out ?? this.sfx;
    const musical = out !== this.sfx;
    const level = musical ? peak : peak * this.shotGain;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? dur));
    const env = ctx.createGain();
    const atk = o.attack ?? 0.004;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + atk);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, atk + 0.01));
    const nodes: AudioNode[] = [osc, env];
    const stop = t + dur + 0.03;
    let head: AudioNode = osc;
    if (o.lp) {
      const lp = ctx.createBiquadFilter();
      lp.frequency.value = o.lp;
      head = head.connect(lp);
      nodes.push(lp);
    }
    head.connect(env).connect(out);
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      env.connect(send).connect(this.echoIn);
      nodes.push(send);
    }
    if (o.fm || o.vib) {
      const mod = ctx.createOscillator();
      const depth = ctx.createGain();
      if (o.fm) {
        mod.frequency.setValueAtTime(f * o.fm, t);
        if (o.to) mod.frequency.exponentialRampToValueAtTime(o.to * o.fm, t + (o.glide ?? dur));
        depth.gain.setValueAtTime(f * (o.index ?? 1), t);
        depth.gain.exponentialRampToValueAtTime(f * 0.01, t + dur);
      } else {
        mod.frequency.value = o.vib ?? 6;
        depth.gain.value = f * 0.04;
      }
      mod.connect(depth).connect(osc.frequency);
      mod.start(t);
      mod.stop(stop);
      nodes.push(mod, depth);
    }
    osc.start(t);
    osc.stop(stop);
    this.track(osc, nodes, !musical);
  }

  /** a filtered noise burst with an optional filter sweep */
  noise(t: number, dur: number, peak: number, o: NoiseOpts): void {
    const ctx = this.ctx as AudioContext;
    const out = o.out ?? this.sfx;
    const musical = out !== this.sfx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = o.type ?? 'bandpass';
    fl.Q.value = o.q ?? 1;
    fl.frequency.setValueAtTime(o.f, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const env = ctx.createGain();
    const atk = o.attack ?? 0.003;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(musical ? peak : peak * this.shotGain, t + atk);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, atk + 0.01));
    src.connect(fl).connect(env).connect(out);
    const nodes: AudioNode[] = [src, fl, env];
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      env.connect(send).connect(this.echoIn);
      nodes.push(send);
    }
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.03);
    this.track(src, nodes, !musical);
  }

  /** a soft low thump (landing, bumps) */
  thump(t: number, f: number, dur: number, peak: number): void {
    this.tone(t, f, dur, peak, { to: f * 0.4, glide: dur * 0.7 });
    this.tone(t, f * 2, dur * 0.4, peak * 0.35, { type: 'triangle', to: f * 0.8 });
  }

  /** a short glassy bell */
  bell(t: number, f: number, dur: number, peak: number, echo = 0.25): void {
    this.tone(t, f, dur, peak, { fm: 3.5, index: 0.6, echo });
    this.tone(t, f * 2, dur * 0.4, peak * 0.25);
  }

  /** a marimba-like pluck */
  pluck(t: number, f: number, dur: number, peak: number, out?: AudioNode, echo = 0): void {
    this.tone(t, f, dur, peak, { echo, out });
    this.tone(t, f * 3.93, dur * 0.18, peak * 0.3, { out });
  }

  splashAt(t: number, size: number): void {
    this.noise(t, 0.45 * size, 0.3, { type: 'lowpass', f: 3500, to: 500, q: 0.5, attack: 0.008 });
    this.noise(t + 0.02, 0.3 * size, 0.14, { f: 1400, to: 700, q: 2 });
    this.thump(t, 120, 0.22, 0.3 * size);
    for (let i = 0; i < 3; i++) {
      const f = 900 + Math.random() * 900;
      this.tone(t + 0.08 + i * 0.07 + Math.random() * 0.03, f, 0.06, 0.06, { to: f * 1.8 });
    }
  }

  // --- music -------------------------------------------------------------------------
  private tick = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.nextTime < now - 0.05) this.nextTime = now + 0.02; // timers were throttled: skip ahead
    while (this.nextTime < now + LOOKAHEAD) {
      this.scheduleStep(this.stepIdx, this.nextTime);
      this.stepIdx++;
      this.nextTime += STEP;
    }
  };

  private scheduleStep(i: number, t: number): void {
    const s = i % 16;
    const bar = Math.floor(i / 16);
    const sec = SONG[Math.floor(bar / 8) % SONG.length];
    const b = bar % 8;
    const chord = CH[sec?.chords[b] ?? 'D'];
    if (!sec || !chord) return;
    const p = this.part;
    const steel = Math.floor(bar / 16) % 2 === 1;

    if (s === 0) {
      for (const m of chord.pad) {
        this.tone(t, hz(m), STEP * 16, 0.12, { type: 'sawtooth', attack: 0.35, lp: 1100, out: p.pad });
        this.tone(t, hz(m) * 1.004, STEP * 16, 0.1, { type: 'triangle', attack: 0.4, out: p.pad });
      }
    }
    for (const [at, semis, len] of BASS) {
      if (at !== s) continue;
      const f = hz(chord.bass + semis);
      this.tone(t, f, STEP * len * 1.1, 0.5, { type: 'triangle', attack: 0.006, out: p.bass });
      this.tone(t, f * 2, STEP * len * 0.6, 0.12, { type: 'sawtooth', lp: 700, out: p.bass });
    }
    if (KICK[s] || (b === 7 && s === 14)) {
      this.tone(t, 140, 0.22, 0.6, { to: 45, glide: 0.12, out: p.kick });
      this.noise(t, 0.02, 0.25, { type: 'lowpass', f: 1800, out: p.kick });
    }
    if (s === 4 || s === 12) {
      this.noise(t, 0.016, 0.5, { f: 1300, q: 1.2, out: p.perc });
      this.noise(t + 0.012, 0.016, 0.45, { f: 1500, q: 1.2, out: p.perc });
      this.noise(t + 0.024, 0.14, 0.4, { f: 1400, q: 1, out: p.perc });
    }
    this.noise(t, 0.045, s % 4 === 2 ? 0.5 : 0.28, { type: 'highpass', f: 6500, out: s % 2 ? p.fast : p.perc });

    if (s % 2 === 0) {
      const mel = sec.melody[b] ?? '';
      const k = MEL_KEYS.indexOf(mel[s / 2] ?? '.');
      const midi = MEL_NOTES[k];
      if (midi !== undefined) {
        let len = 1;
        while (mel[s / 2 + len] === '-') len++;
        const f = hz(midi + 12);
        const dur = Math.min(0.9, len * 2 * STEP + 0.15);
        if (steel) this.tone(t, f, dur + 0.15, 0.28, { fm: 2, index: 1.4, out: p.lead });
        else this.pluck(t, f, dur, 0.34, p.lead);
      }
    }
    const tone = chord.pad[[0, 1, 2, 1][s % 4] ?? 0] ?? 62;
    this.tone(t, hz(tone + (s % 8 < 4 ? 12 : 24)), STEP * 1.6, 0.16, { type: 'triangle', out: p.arp });
  }
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

// --- one-shot effects: (audio, start time, step) -----------------------------------------
type Fx = (a: GameAudio, t: number, step: number) => void;
const arp = (a: GameAudio, t: number, base: number, steps: number[], gap: number, dur: number, peak: number): void =>
  steps.forEach((n, i) => a.bell(t + i * gap, base * ladder(n), dur, peak));

const FX: Record<string, Fx> = {
  dollar: (a, t, s) => {
    const f = D6 * ladder(s);
    a.tone(t, f, 0.12, 0.16, { fm: 3.5, index: 0.4 });
    a.tone(t + 0.055, f * 1.5, 0.24, 0.15, { fm: 3.5, index: 0.4, echo: 0.2 });
  },
  pearl: (a, t, s) => {
    const f = D6 * ladder(s);
    [1, 1.26, 1.5, 2].forEach((r, i) => a.tone(t + i * 0.04, f * r, 0.3, 0.12, { fm: 2.76, index: 0.8, echo: 0.3 }));
    a.noise(t, 0.35, 0.05, { type: 'highpass', f: 8000, attack: 0.05 });
  },
  wax: (a, t) => {
    a.tone(t, 280, 0.25, 0.18, { type: 'triangle', to: 840, glide: 0.18, lp: 2400 });
    a.bell(t + 0.12, D6, 0.5, 0.13);
    a.bell(t + 0.12, D6 * 1.5, 0.5, 0.1);
  },
  shieldbreak: (a, t) => {
    a.noise(t, 0.35, 0.26, { f: 4500, to: 1400, q: 0.8 });
    [2350, 3130, 3870, 4610].forEach((f, i) => a.tone(t + i * 0.025, f, 0.18, 0.07, { fm: 1.41, index: 0.5 }));
    a.thump(t, 200, 0.2, 0.3);
  },
  magnet: (a, t) => {
    a.tone(t, 420, 0.4, 0.14, { to: 1260, glide: 0.35, vib: 14 });
    a.tone(t + 0.03, 630, 0.4, 0.08, { type: 'triangle', to: 1890, glide: 0.33, vib: 14, echo: 0.2 });
  },
  rocket: (a, t) => {
    a.noise(t, 0.7, 0.3, { f: 300, to: 3500, q: 1.2, attack: 0.15 });
    a.tone(t, 220, 0.6, 0.12, { type: 'triangle', to: 880, glide: 0.5 });
    a.tone(t, 330, 0.6, 0.07, { to: 1320, glide: 0.5, echo: 0.25 });
  },
  smash: (a, t) => {
    a.noise(t, 0.05, 0.3, { type: 'highpass', f: 3000 });
    a.noise(t, 0.32, 0.32, { type: 'lowpass', f: 2800, to: 350, q: 0.8 });
    a.thump(t, 180, 0.25, 0.4);
    a.tone(t + 0.04, 700, 0.12, 0.07, { type: 'triangle', to: 350 });
  },
  jump: (a, t) => {
    a.tone(t, 320, 0.16, 0.18, { type: 'triangle', to: 680, glide: 0.1, lp: 2500 });
    a.noise(t, 0.12, 0.06, { type: 'highpass', f: 2500, to: 5000, attack: 0.02 });
  },
  perfect: (a, t) => {
    FX.jump?.(a, t, 0);
    arp(a, t + 0.06, D6, [0, 2, 3, 5], 0.045, 0.35, 0.12);
  },
  ramp: (a, t) => {
    a.noise(t, 0.28, 0.16, { f: 600, to: 2600, q: 1.5, attack: 0.04 });
    a.tone(t, 440, 0.14, 0.08, { type: 'triangle', to: 587 });
  },
  launch: (a, t) => {
    a.noise(t, 0.55, 0.24, { f: 400, to: 3600, q: 1.2, attack: 0.06 });
    a.tone(t, 220, 0.42, 0.13, { type: 'triangle', to: 880, glide: 0.35, echo: 0.2 });
  },
  land: (a, t) => {
    a.thump(t, 140, 0.2, 0.38);
    a.noise(t, 0.14, 0.12, { type: 'lowpass', f: 1200, to: 400 });
  },
  splash: (a, t) => a.splashAt(t, 1),
  spray: (a, t) => a.noise(t, 0.28, 0.22, { f: 5200, to: 2400, q: 0.7, attack: 0.02 }),
  clean: (a, t) => {
    // A light ascending glass-pluck marks a clean landing without competing
    // with the louder perfect-launch and combo stingers.
    a.pluck(t, hz(86), 0.22, 0.13);
    a.pluck(t + 0.075, hz(90), 0.3, 0.12, undefined, 0.2);
    a.tone(t + 0.14, hz(93), 0.35, 0.055, { type: 'triangle', attack: 0.015, echo: 0.18 });
  },
  trick: (a, t) => {
    a.pluck(t, hz(86), 0.2, 0.2, undefined, 0.25);
    a.pluck(t + 0.08, hz(93), 0.35, 0.2, undefined, 0.3);
  },
  combo: (a, t, s) => [0, 2, 4].forEach((n, i) => a.pluck(t + i * 0.05, hz(81) * ladder(s + n), 0.22, 0.15, undefined, 0.2)),
  shark: (a, t) => {
    for (const [dt, m] of [[0, 50], [0.22, 48]] as const) {
      a.tone(t + dt, hz(m), 0.18, 0.22, { type: 'sawtooth', lp: 900, attack: 0.01 });
      a.tone(t + dt, hz(m - 12), 0.2, 0.3, { type: 'triangle', attack: 0.01 });
      a.noise(t + dt, 0.08, 0.1, { type: 'lowpass', f: 600 });
    }
  },
  tubein: (a, t) => {
    a.noise(t, 0.8, 0.32, { type: 'lowpass', f: 180, to: 2200, q: 4, attack: 0.25 });
    a.tone(t, 90, 0.7, 0.25, { to: 55, attack: 0.15 });
  },
  loop: (a, t) => {
    arp(a, t, D6 * 0.5, [0, 1, 2, 3, 4, 5, 6, 7, 8, 10], 0.05, 0.4, 0.1);
    a.noise(t + 0.1, 0.7, 0.05, { type: 'highpass', f: 7000, attack: 0.2 });
  },
  speedup: (a, t) => {
    a.tone(t, 300, 0.4, 0.13, { type: 'triangle', to: 1200, glide: 0.35, vib: 18 });
    a.tone(t, 450, 0.4, 0.06, { to: 1800, glide: 0.35, echo: 0.2 });
  },
  kelp: (a, t) => {
    a.thump(t, 110, 0.2, 0.4);
    a.tone(t, 320, 0.07, 0.1, { type: 'triangle', to: 210 });
    a.noise(t, 0.1, 0.12, { type: 'lowpass', f: 600 });
  },
  jelly: (a, t) => {
    a.tone(t, 900, 0.3, 0.12, { to: 220, fm: 1.41, index: 5 });
    a.noise(t, 0.12, 0.08, { f: 3000, q: 3 });
    a.tone(t + 0.08, 1300, 0.15, 0.05, { to: 400, fm: 1.41, index: 4 });
  },
  bolt: (a, t) => {
    a.noise(t, 0.09, 0.4, { type: 'highpass', f: 2200 });
    a.noise(t + 0.02, 1.3, 0.38, { type: 'lowpass', f: 1500, to: 120, q: 0.6, attack: 0.01 });
    a.noise(t + 0.12, 0.06, 0.2, { type: 'highpass', f: 1500 });
    a.thump(t, 80, 0.6, 0.35);
  },
  wipe: (a, t) => {
    a.tone(t, 520, 0.6, 0.14, { type: 'triangle', to: 120, vib: 9 });
    a.noise(t, 0.3, 0.12, { f: 800, to: 2500, q: 1.5, attack: 0.05 });
    a.splashAt(t + 0.32, 1.2);
  },
  revive: (a, t) => {
    arp(a, t, hz(74), [0, 2, 3, 5, 7, 8], 0.06, 0.5, 0.12);
    a.noise(t, 0.6, 0.08, { type: 'highpass', f: 3000, to: 9000, attack: 0.3 });
  },
  finish: (a, t) => {
    [74, 78, 81].forEach((m, i) => a.pluck(t + i * 0.11, hz(m), 0.25, 0.2));
    for (const m of [81, 86, 90]) a.tone(t + 0.36, hz(m), 0.9, 0.1, { type: 'triangle', attack: 0.02, vib: 5, echo: 0.2 });
    a.bell(t + 0.36, hz(98), 0.8, 0.08);
    a.thump(t + 0.36, 120, 0.3, 0.3);
    a.noise(t + 0.4, 0.8, 0.05, { type: 'highpass', f: 7000, attack: 0.1 });
  },
  star: (a, t, s) => {
    const f = D6 * 2 ** (([0, 4, 7][Math.min(2, s)] ?? 0) / 12);
    a.bell(t, f, 0.6, 0.18, 0.3);
    a.tone(t, f * 0.5, 0.4, 0.1, { type: 'triangle' });
    a.thump(t, 150, 0.18, 0.22);
    a.noise(t, 0.4, 0.05, { type: 'highpass', f: 7500, attack: 0.04 });
  },
  newbest: (a, t) => {
    arp(a, t, hz(81), [0, 3, 5, 8], 0.08, 0.4, 0.13);
    for (const m of [86, 90, 93]) a.tone(t + 0.34, hz(m), 0.7, 0.07, { type: 'triangle', attack: 0.02, echo: 0.25 });
  },
  levelup: (a, t) => {
    arp(a, t, hz(74), [0, 1, 2, 3, 4, 5], 0.055, 0.3, 0.11);
    for (const m of [74, 78, 81, 86]) a.tone(t + 0.36, hz(m), 0.8, 0.07, { type: 'triangle', attack: 0.03, vib: 5 });
  },
  mission: (a, t) => {
    a.bell(t, hz(90), 0.3, 0.15);
    a.bell(t + 0.12, hz(93), 0.5, 0.15);
    a.noise(t + 0.12, 0.4, 0.04, { type: 'highpass', f: 8000, attack: 0.05 });
  },
  reward: (a, t) => {
    for (let i = 0; i < 6; i++) FX.dollar?.(a, t + i * 0.07, Math.floor(Math.random() * 6));
    for (const m of [74, 78, 81]) a.tone(t + 0.45, hz(m), 0.6, 0.07, { type: 'triangle', attack: 0.02 });
  },
  purchase: (a, t) => {
    a.noise(t, 0.05, 0.18, { type: 'highpass', f: 3500 });
    a.bell(t + 0.04, D6, 0.5, 0.14);
    a.bell(t + 0.04, D6 * 1.5, 0.5, 0.12, 0.35);
  },
  equip: (a, t) => {
    a.noise(t, 0.03, 0.12, { f: 2500, q: 2 });
    a.pluck(t + 0.02, hz(81), 0.15, 0.16);
    a.pluck(t + 0.08, hz(86), 0.25, 0.16, undefined, 0.2);
  },
  denied: (a, t) => {
    a.thump(t, 190, 0.12, 0.3);
    a.thump(t + 0.15, 150, 0.16, 0.3);
  },
  click: (a, t) => {
    a.tone(t, 1800, 0.035, 0.12, { to: 1200 });
    a.noise(t, 0.015, 0.06, { f: 4000, q: 2 });
  },
  back: (a, t) => a.tone(t, 1200, 0.07, 0.12, { to: 650 }),
  countdown: (a, t, s) => {
    if (s >= 3) {
      a.bell(t, D6, 0.6, 0.18, 0.3);
      a.bell(t, D6 * 1.5, 0.6, 0.12);
      a.tone(t, D6 / 2, 0.4, 0.12, { type: 'triangle' });
    } else a.pluck(t, hz(81), 0.15, 0.2);
  },
  power: (a, t) => arp(a, t, D6, [0, 2, 3, 5], 0.06, 0.3, 0.12),
  gust: (a, t) => {
    a.noise(t, 0.75, 0.28, { f: 400, to: 1300, q: 2, attack: 0.25 });
    a.noise(t + 0.15, 0.6, 0.1, { f: 900, to: 500, q: 4, attack: 0.2 });
  },
  berg: (a, t) => {
    a.thump(t, 90, 0.3, 0.4);
    a.noise(t, 0.16, 0.16, { f: 1800, q: 1.5 });
    a.tone(t + 0.02, 2600, 0.25, 0.06, { fm: 2.76, index: 0.6, echo: 0.2 });
  },
};
