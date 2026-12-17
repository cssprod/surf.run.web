// A run: start (plan, course, first state), the fixed 60 Hz loop
// (controls.setRider -> sample -> quantize -> recorder.push -> step), events
// gathered per frame for the scene, sound, HUD and the collected set; pause,
// restart, quit, the revive (paid first, then sent as the sim's recorded
// input), and the end: settleRun, the local boards, the replay.
import { platform } from '../platform/index';
import { Recorder, halfWidth, quantize, step, summarize, type Course, type SimState, type Tuning } from '@sim';
import {
  RIVALS, boardKeysForRun, entryFromRun, isUnlocked, payRevive, revivePrice, settleRun,
  type ReviveOffer,
} from '@meta/index';
import type { SceneExtra } from '../scene/index';
import { track } from '../track';
import { app, REPLAY_KEY } from './state';
import { courseOf, firstState, planRun, type LevelEntry, type RunKind, type RunPlan } from './runplan';
import type { Fx } from './fx';
import type { Hud } from './hud';
import { spinRefused, type Prompts, type Device } from './prompts';
import { PRIO, type Toasts } from './toasts';
import { lerpState } from './interp';

/** UI-only timing of a run's end (seconds of scene shown before the sheet). */
export const RUN_UI = {
  wipeDelay: 1.1,
  finishDelay: 1.4,
  /** frames drawn behind the loading screen to compile shaders */
  warmFrames: 4,
  /** longest frame fed to the fixed-step loop (s); longer gaps (tab switch) are dropped */
  maxFrame: 0.1,
  /** a spin held this many ticks while the sim refuses it (it would not fit) shows the too-late hint */
  lateTicks: 4,
};

export class Run {
  plan: RunPlan;
  course: Course;
  state: SimState;
  /** the tick before `state`: frames draw between the two (interp.ts) */
  private prev: SimState;
  /** the drawn state, reused every frame */
  private view: SimState;
  tuning: Tuning;
  recorder = new Recorder();
  /** the debug hook moved the rider: no replay is kept */
  debugged = false;
  /** seconds since the wipe or finish */
  private endT = 0;
  private acc = 0;
  /** ticks a spin has been asked for and refused in this air */
  private refused = 0;
  private startedAt = 0;
  private hitsAcc: number[] = [];
  private extra: SceneExtra & { taken: Set<number>; hits: number[]; ev: number; carve: number; reduceMotion: boolean; hazardMarks: boolean; tickF: number };
  private warm = 0;
  private settled = false;

  constructor(private hud: Hud, private fx: Fx, private toasts: Toasts, private prompts: Prompts, private device: () => Device) {
    // the first level, loaded behind the menus so shaders compile during loading
    this.plan = planRun(app.store.save, 'level', app.days(), app.random, app.liveTuning, app.levels[0]);
    this.tuning = this.plan.tuning;
    this.course = courseOf(this.plan);
    this.state = firstState(this.plan, this.course);
    this.prev = this.state;
    this.view = { ...this.state };
    this.extra = { taken: fx.taken, hits: this.hitsAcc, ev: 0, carve: 0, reduceMotion: false, hazardMarks: false, tickF: 0 };
    app.scene.setCourse(this.course, this.tuning);
  }

  get warmed(): number { return Math.min(1, this.warm / RUN_UI.warmFrames); }

  // ------------------------------------------------------------ start

  start(kind: RunKind, level?: LevelEntry): void {
    const save = app.store.save;
    this.plan = planRun(save, kind, app.days(), app.random, app.liveTuning, level);
    this.tuning = this.plan.tuning;
    this.course = courseOf(this.plan);
    this.state = firstState(this.plan, this.course);
    this.prev = this.state;
    this.recorder = new Recorder();
    this.debugged = false;
    this.settled = false;
    this.acc = 0;
    this.endT = 0;
    this.startedAt = performance.now();
    app.summary = null;
    app.report = null;
    app.rank = 0;

    const c = app.controls;
    c.releaseAll();
    c.setTuning(this.tuning);
    c.calibrate();
    app.scene.setLoadout(sceneLoadout());
    app.scene.setCourse(this.course, this.tuning);
    app.scene.reset();
    this.fx.reset(this.course);
    this.hud.setCourse(this.course);
    this.prompts.reset();
    this.refused = 0;
    this.toasts.clear();
    const name = kind === 'level' || kind === 'custom' ? level?.name ?? '' : kind === 'daily' ? 'Daily Challenge' : kind === 'weekly' ? 'Weekly Wave' : 'Endless';
    this.toasts.show(performance.now(), name, this.state.s > 0 ? `Head Start ${Math.round(this.state.s / 1000)} km` : '', PRIO.biome, 'biome');

    app.phase = 'run';
    app.router.hide();
    app.audio.setScene('run');
    this.fx.forgetMusic();
    track('run_start', {
      level: this.course.id, mode: this.plan.mode, board: this.plan.board, plevel: this.tuning.trickLevel,
      seed: this.plan.seed, kit: this.plan.kit,
    });
  }

  restart(): void {
    if (app.phase === 'run' || app.phase === 'pause') this.trackQuit();
    this.start(this.plan.kind, this.plan.level);
  }

  // ------------------------------------------------------------ loop

  /** One animation frame. Returns false when nothing was drawn (menus). */
  frame(frameDt: number, now: number): boolean {
    const phase = app.phase;
    const live = phase === 'run' || ((phase === 'wiped' || phase === 'over') && !app.router.isOpen);
    if (!live) {
      // no run on screen: the surf ambience must not keep playing under the menu music
      // (it was last set by the run's own frames, and nothing else updates it)
      app.audio.quiet();
      // menus show the painted backdrop: the scene is drawn only to warm up
      if (this.warm >= RUN_UI.warmFrames) return false;
      this.warm++;
      app.scene.render(this.state, this.course, this.tuning, frameDt, this.extra);
      return true;
    }
    const ex = this.extra;
    ex.ev = 0;
    this.hitsAcc.length = 0;
    if (phase === 'run') {
      const dt = 1 / this.tuning.tickHz;
      this.acc += Math.min(RUN_UI.maxFrame, frameDt);
      const c = app.controls;
      while (this.acc >= dt && app.phase === 'run') {
        this.acc -= dt;
        const st = this.state;
        c.setRider(st.mode, st.x, st.tubeK);
        c.setAir(st.launch, st.spin, st.flip);
        const input = quantize(c.sample());
        this.recorder.push(input);
        const next = step(st, input, this.tuning, this.course);
        this.prev = st;
        this.state = next;
        ex.carve = input.steer;
        // a first spin asked for when it no longer fits is refused by the sim (9.1): say so, once a run
        if (spinRefused(st, next, input.spin)) {
          if (++this.refused === RUN_UI.lateTicks) this.prompts.nudge('hint.late', now);
        } else if (next.mode !== 'air') this.refused = 0;
        if (next.tick === st.tick) continue;
        ex.ev |= next.ev;
        for (let i = 0; i < next.hits.length; i++) this.hitsAcc.push(next.hits[i]!);
        this.fx.tick(next, this.course, this.tuning, now);
        if (next.mode === 'wiped') this.ended('wiped');
        else if (next.mode === 'done') this.ended('over');
      }
      this.fx.frame(this.state, this.course, now);
    } else {
      this.endT += frameDt;
      if (phase === 'wiped' && this.endT >= RUN_UI.wipeDelay) this.showWipeout();
      else if (phase === 'over' && this.endT >= RUN_UI.finishDelay && !this.settled) void this.finish('results');
    }
    const playing = app.phase === 'run';
    app.audio.update(playing, this.state.v, ex.carve, this.state.mode === 'ride');
    this.hud.update(this.state, this.course, this.tuning, app.controls.state);
    this.hud.sticks(playing ? app.controls.stickThumbs() : []);
    this.toasts.update(now);
    this.prompts.update(this.state, this.course, this.device(), now, playing);
    // view settings, read every frame (they change from the pause sheet)
    const vs = app.store.save.settings;
    ex.reduceMotion = vs.reduceMotion; ex.hazardMarks = vs.hazardMarks;
    app.scene.render(this.drawn(), this.course, this.tuning, frameDt, ex);
    return true;
  }

  /** The state to draw: between the last two ticks while the run is live, else the newest. */
  private drawn(): SimState {
    const st = this.state;
    if (app.phase !== 'run') { this.extra.tickF = st.tick; return st; }
    const a = Math.min(1, this.acc * this.tuning.tickHz);
    this.extra.tickF = this.prev.tick === st.tick - 1 ? st.tick - 1 + a : st.tick;
    return lerpState(this.prev, st, a, halfWidth(this.tuning), this.view);
  }

  private ended(phase: 'wiped' | 'over'): void {
    app.phase = phase;
    this.endT = 0;
    this.acc = 0;
    this.prev = this.state;
    app.controls.releaseAll();
  }

  // ------------------------------------------------------------ pause

  pause(): void {
    if (app.phase !== 'run') return;
    app.phase = 'pause';
    app.controls.releaseAll();
    this.hud.release();
    app.router.show('pause');
  }

  resume(): void {
    if (app.phase !== 'pause') return;
    app.phase = 'run';
    this.acc = 0;
    // acc restarts at 0: draw from the newest tick, not one behind it (a step back on resume)
    this.prev = this.state;
    app.controls.releaseAll();
    app.router.hide();
    app.audio.setScene('run');
    this.fx.forgetMusic();
  }

  /** Quit from pause: the run is dropped, nothing is paid (as before the remodel). */
  quit(): void {
    this.trackQuit();
    app.router.show('home');
  }

  /** The page is going away (app closed, tab shut) in the middle of a run: the beta log keeps where. */
  trackLeft(): void {
    if (app.phase !== 'run' && app.phase !== 'pause' && app.phase !== 'wiped') return;
    track('run_left', { level: this.course.id, mode: this.plan.mode, dist: Math.floor(this.state.s), chunk: this.chunk(), phase: app.phase });
  }

  private trackQuit(): void {
    track('run_quit', { level: this.course.id, mode: this.plan.mode, dist: Math.floor(this.state.s), chunk: this.chunk() });
  }

  private chunk(): string {
    return this.course.segs[this.state.seg]?.id ?? '';
  }

  // ------------------------------------------------------------ wipeout and revive

  private showWipeout(): void {
    app.router.show('wipeout');
  }

  /** What the wipeout sheet may offer (never in the Daily or an editor level, never with a timer). */
  reviveOffer(): ReviveOffer {
    return revivePrice(app.store.save, this.plan.mode, app.days().local, this.state.revives, this.tuning.reviveMax);
  }

  /** Pays, then sends the sim's revive input on the next tick. */
  revive(): boolean {
    if (app.phase !== 'wiped') return false;
    const r = payRevive(app.store.save, this.plan.mode, app.days().local, this.state.revives, this.tuning.reviveMax);
    if (!r.ok) return false;
    app.store.set(r.save);
    track('revive', { free: r.free, level: this.course.id, dist: Math.floor(this.state.s) });
    app.phase = 'run';
    this.acc = 0;
    app.controls.releaseAll();
    app.controls.requestRevive();
    app.router.hide();
    app.audio.setScene('run');
    this.fx.forgetMusic();
    return true;
  }

  // ------------------------------------------------------------ the end

  /**
   * Settles the run once (custom levels pay nothing; settleRun knows), enters
   * it on its boards, keeps the replay, then shows `next`.
   */
  async finish(next: 'results' | 'retry' | 'menu'): Promise<void> {
    if (!this.settled) {
      this.settled = true;
      if (app.phase === 'over' || app.phase === 'wiped') app.router.hide();
      await this.settle();
    }
    if (next === 'retry') this.start(this.plan.kind, this.plan.level);
    else if (next === 'menu') app.router.show('home');
    else app.router.show('results');
  }

  private async settle(): Promise<void> {
    const st = this.state, c = this.course, t = this.tuning, plan = this.plan;
    const summary = summarize(st, c, t, plan.mode, plan.seed);
    app.summary = summary;
    const days = app.days();
    const before = app.store.save;
    const r = settleRun(before, summary, app.now(), days, { rivals: RIVALS });
    const seen = new Set(r.save.seen);
    for (const id of this.prompts.seen) seen.add(id);
    app.store.set({ ...r.save, seen: [...seen] });
    app.report = r.report;
    track('run_end', {
      level: c.id, mode: plan.mode, done: summary.finished, first: !before.best[plan.mode === 'level' ? c.id : 'endless'],
      cause: st.cause, dist: summary.dist, chunk: this.chunk(), score: summary.score, coins: summary.coins,
      wallet: app.store.save.coins, combo: st.bestCombo, board: plan.board, seed: plan.seed,
      seconds: Math.round((performance.now() - this.startedAt) / 1000),
    });
    if (r.report.newBestScore) platform.happyMoment();
    for (const u of r.report.levelUps) track('levelup', { level: u.level });
    for (const m of r.report.missions) track('mission_done', { id: m.id });
    if (r.report.stars) track('star', { level: c.id, bits: r.report.stars });
    if (r.report.medal) track('medal', { medal: r.report.medal.medal });
    if (r.report.paid) {
      const keys = boardKeysForRun(summary, days);
      const entry = entryFromRun(app.store.save, summary, { board: plan.board, kit: plan.kit }, days.utc, __BUILD__);
      for (let i = 0; i < keys.length; i++) {
        try {
          const res = await app.provider.submit(keys[i]!, entry);
          if (i === 0) app.rank = res.rank;
        } catch { /* a board that cannot be reached never blocks the results */ }
      }
    }
    if (!this.debugged) {
      const rec = this.recorder;
      setTimeout(() => app.store.setJSON(REPLAY_KEY, rec.finish(c, t, st, plan.mode, plan.seed)), 0);
    }
  }

  /** The level after this one, if it is open (Next on the results screen). */
  nextLevel(): LevelEntry | null {
    if (this.plan.kind !== 'level' || !this.plan.level) return null;
    const i = app.levels.indexOf(this.plan.level);
    const n = app.levels[i + 1];
    return n && n.kind === 'level' && isUnlocked(app.store.save, n.id) ? n : null;
  }

  // ------------------------------------------------------------ developer

  /** Debug hook: moves the rider to distance `s` (items before it are skipped). Marks the run so no replay is kept. */
  warp(s: number): void {
    const c = this.course;
    const st: SimState = { ...this.state, s: Math.min(s, c.length - 1) };
    while (st.nextItem < c.items.length && c.items[st.nextItem]!.s < st.s) st.nextItem++;
    while (st.seg + 1 < c.segs.length && c.segs[st.seg]!.s1 <= st.s) st.seg++;
    this.state = st;
    this.prev = st;
    this.debugged = true;
  }
}

/** The save's equipped board and cosmetics, for the scene. */
export function sceneLoadout(): { board: string; wake: string; shorts: string; deck: string } {
  const s = app.store.save;
  return { board: s.board, deck: s.cosmetics.deck, wake: s.cosmetics.wake, shorts: s.cosmetics.shorts };
}
