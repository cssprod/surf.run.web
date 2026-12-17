// Feedback of a run (ART_DIRECTION "Feedback"): maps the sim's event bits and
// hit items of each tick to sound (audio.ts), vibration (haptics.ts), toasts,
// the lightning flash, one-time hints and the set of collected items the
// scene hides. Vibration is an extra: every event also has a picture and a sound.
import { EV, TRICKS, comboMult, type Course, type SimState, type Tuning } from '@sim';
import type { GameAudio, MusicScene } from '../audio';
import { vibrate } from '../haptics';
import type { Prompts } from './prompts';
import { PRIO, type Toasts } from './toasts';

/** UI-only numbers of the feedback. */
export const FX_UI = {
  /** a coin streak climbs the pitch ladder while coins come this close together (ticks) */
  streakTicks: 30,
  /** lightning flash opacity and fade (ms) */
  flash: 0.45,
  flashMs: 500,
};

const PICKUP_SOUND: Record<string, string> = {
  dollar: 'dollar', pearl: 'pearl', wax: 'wax', foil: 'power', magnet: 'magnet', nitro: 'rocket', double: 'power',
};
const PICKUP_KIND = new Set(['dollar', 'pearl', 'wax', 'foil', 'magnet', 'nitro', 'double']);
/** stumble sound by the item that tripped the rider */
const SOFT_SOUND: Record<string, string> = { kelp: 'kelp', jelly: 'jelly' };

export interface FxOptions { flashes: boolean }

export class Fx {
  /** collected items, hidden by the scene; the run clears it */
  readonly taken = new Set<number>();
  private streak = 0;
  private lastCoinTick = -1000;
  private biome = -1;
  private music: MusicScene = 'run';
  opts: FxOptions = { flashes: true };

  constructor(
    private readonly audio: GameAudio,
    private readonly toasts: Toasts,
    private readonly prompts: Prompts,
    private readonly flash: HTMLElement,
  ) {}

  reset(c: Course): void {
    this.taken.clear();
    this.streak = 0;
    this.lastCoinTick = -1000;
    this.biome = c.segs[0]?.biome ?? 0;
    this.music = 'run';
  }

  /** One sim tick that advanced. */
  tick(st: SimState, c: Course, t: Tuning, now: number): void {
    const ev = st.ev;
    const a = this.audio;
    const hits = st.hits;
    for (let i = 0; i < hits.length; i++) {
      const idx = hits[i]!;
      const it = c.items[idx]!;
      if (PICKUP_KIND.has(it.t)) {
        this.taken.add(idx);
        if (it.t === 'dollar') {
          this.streak = st.tick - this.lastCoinTick <= FX_UI.streakTicks ? this.streak + 1 : 0;
          this.lastCoinTick = st.tick;
          a.play('dollar', { step: this.streak });
          vibrate('coin');
        } else {
          a.play(PICKUP_SOUND[it.t] ?? 'power');
          vibrate(it.t === 'pearl' ? 'success' : 'tap');
          if (it.t === 'pearl') this.toasts.show(now, 'GEM!', '', PRIO.bonus);
        }
      } else if (it.t === 'gust' || it.t === 'berg') {
        a.play(it.t);
      } else if (it.t === 'bolt') {
        a.play('bolt');
        if (this.opts.flashes) this.lightning();
      } else if ((ev & EV.STUMBLE) && SOFT_SOUND[it.t]) {
        a.play(SOFT_SOUND[it.t]!);
      }
    }
    if (ev === 0) return;

    if (ev & EV.LAUNCH) {
      a.play(st.launch === 'hop' ? 'jump' : st.launch === 'ramp' ? 'ramp' : 'launch');
      if (st.launch !== 'hop') {
        vibrate('tap');
        // the first big airs: how to spin, then (once unlocked) how to flip
        if (!this.prompts.known('hint.spin')) this.prompts.maybeHint('hint.spin', now);
        else if (TRICKS.flip.level <= t.trickLevel) this.prompts.maybeHint('hint.flip', now);
      }
    }
    if (ev & EV.SNAP) {
      // the lip did not throw him: he has not been down the face since the last lip air
      a.play('spray');
      vibrate('tap');
      this.toasts.show(now, 'RIDE DOWN FIRST', '', PRIO.info);
      this.prompts.maybeHint('hint.snap', now);
    }
    if (ev & EV.PERFECT) {
      a.play('perfect');
      vibrate('land');
      this.toasts.show(now, 'PERFECT!', '', PRIO.bonus);
    }
    if (ev & EV.LAND) {
      if (st.lastTrick > 0) {
        a.play('trick');
        if (st.combo > 1) a.play('combo', { step: st.combo });
        vibrate(st.lastTrick >= 500 ? 'big' : 'land');
        this.toasts.show(now, `+${Math.round(st.lastTrick).toLocaleString('en-US')}`, st.lastLabel, PRIO.trick);
      } else {
        a.play('land');
        vibrate('land');
      }
    }
    if (ev & EV.STUMBLE) {
      if (!hits.length) a.play('splash');
      vibrate('hit');
      this.toasts.show(now, 'STUMBLE!', 'The foam is coming', PRIO.bonus, 'bad');
    }
    if (ev & EV.SHIELD) {
      a.play('shieldbreak');
      vibrate('hit');
      this.toasts.show(now, 'SHIELD!', '', PRIO.bonus);
    }
    if (ev & EV.SMASH) { a.play('smash'); vibrate('big'); }
    if (ev & (EV.NEAR | EV.OVER)) {
      // a close call (or a hop right over a hazard): the streak shows how many in a row
      const n = Math.min(st.nearStreak, t.nearStreakMax);
      a.play('spray', { step: st.nearStreak });
      vibrate('tap');
      this.toasts.show(now, `+${Math.round(t.nearMissScore * n * comboMult(st.combo, t))}`, `${ev & EV.OVER ? 'OVER!' : 'CLOSE CALL!'}${st.nearStreak > 1 ? ` x${st.nearStreak}` : ''}`, st.nearStreak > 1 ? PRIO.bonus : PRIO.info);
    }
    if (ev & EV.COIN_RUN) {
      a.play('star');
      this.toasts.show(now, `+${Math.round(t.coinRunScore * comboMult(st.combo, t))}`, `COIN RUN x${st.coinRun}`, PRIO.bonus);
    }
    if (ev & EV.MILESTONE) {
      a.play('speedup');
      vibrate('success');
      this.toasts.show(now, `${(st.nMilestone * t.distMilestone).toLocaleString('en-US')} m`, `+${t.distMilestoneScore}`, PRIO.bonus);
    }
    if (ev & EV.SPEEDUP) { a.play('speedup'); vibrate('tap'); this.toasts.show(now, 'SPEED UP!', '', PRIO.info); }
    if (ev & EV.LEAP) {
      a.play('shark');
      vibrate('tap');
      if (st.leapAimed) this.prompts.maybeHint('hint.shark', now);
    }
    if (ev & EV.DODGE) {
      vibrate('tap');
      this.toasts.show(now, `+${t.sharkDodgeScore}`, 'DODGED', PRIO.bonus);
    }
    if (ev & EV.TUBE_WARN) {
      const g = this.nextTube(st, c);
      if (g >= 0 && c.segs[g]!.tubeLoops > 0) this.prompts.maybeHint('hint.loop', now);
    }
    if (ev & EV.TUBE_IN) { a.play('tubein'); vibrate('tap'); }
    if (ev & EV.LOOP) {
      a.play('loop', { step: st.tubeLoops });
      vibrate('success');
      this.toasts.show(now, `+${t.tubeLoopScore}`, 'LOOP!', PRIO.trick);
    }
    if (ev & EV.TUBE_OPEN && !(ev & EV.TUBE_IN)) a.play('star');
    if (ev & EV.BOOST) vibrate('big');
    if (ev & EV.REVIVE) { a.play('revive'); vibrate('success'); }
    if (ev & EV.WIPE) { a.play('wipe'); vibrate('big'); }
    if (ev & EV.FINISH) { a.play('finish'); vibrate('success'); }
  }

  /** Every frame: biome name on a new biome, the music scene (tube, rocket, run). */
  frame(st: SimState, c: Course, now: number): void {
    const sg = c.segs[st.seg];
    if (sg && sg.biome !== this.biome) {
      this.biome = sg.biome;
      this.toasts.show(now, c.biomes[sg.biome]!.name, '', PRIO.biome, 'biome');
    }
    const want: MusicScene = st.inTube ? 'tube' : st.nitroT > 0 ? 'boost' : 'run';
    if (want !== this.music) { this.music = want; this.audio.setScene(want); }
  }

  /** After a screen changed the music, the run's scene is set again on the next frame. */
  forgetMusic(): void { this.music = 'results'; }

  private nextTube(st: SimState, c: Course): number {
    for (let j = st.seg; j < c.segs.length; j++) if (c.segs[j]!.close0 > st.s) return j;
    return -1;
  }

  private lightning(): void {
    const f = this.flash;
    f.style.transition = 'none';
    f.style.opacity = String(FX_UI.flash);
    requestAnimationFrame(() => { f.style.transition = `opacity ${FX_UI.flashMs}ms`; f.style.opacity = '0'; });
  }
}
