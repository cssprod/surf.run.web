// Finger bots: scripted players that only touch the screen. A `Hand` turns
// what a sim bot wants ({steer, jump, crouch, spin, flip, grab}) into pointer
// events on the real `Controls` (a steering finger on the play area, a thumb
// on the power pad, a thumb on GRAB), and the run goes through the same path
// as the game: Controls.sample() -> quantize -> step. They hunt for what the
// sim bots cannot see: a crouch or jump that sticks, a swipe that is lost, a
// drawn trick that steers, a control touch that steers, and release-order bugs.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { cleanBot, showOffBot, type Bot } from '../../tools/bots';
import {
  BOARDS, DEFAULT_TUNING, EV, applyLoadout, compileLevel, createState, quantize, rng, step, summarize, tubeK,
  type Course, type Input, type SimState, type Tuning,
} from '../../sim/src/index';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import { inRange, pdown, pmove, pup, rig, type Rig } from './input-env';

const T = DEFAULT_TUNING;
const AREA = 400;            // the rig's play area is 400 px wide, from 0
const STEER = 1, PAD = 2, GRAB = 3;

/** The screen x that gives analog steer `s` (0 = lift the finger). */
function steerX(s: number): number {
  const a = Math.abs(s);
  const frac = D.touchDead + 0.002 + Math.max(0, (a - D.touchMin) / (1 - D.touchMin)) * (D.touchFull - D.touchDead);
  return AREA / 2 + (s < 0 ? -1 : 1) * frac * AREA;
}

/** One player's hands on the screen. `want()` is called once a tick, before the sample. */
class Hand {
  private steerDown = false;
  private padDown = false;
  private padSwiped = false;
  private grabDown = false;
  private fx = 0; private fy = 600;
  /** the drawn circle: centre and angle */
  private cx = 0; private cy = 0; private ang = 0; private drawing = 0;
  private pushed = 0;
  private airX = 0; private airY = 0;
  events = 0;
  constructor(private r: Rig) {}

  want(i: Input, st: SimState): void {
    const r = this.r;
    const big = st.mode === 'air' && st.launch !== 'hop' && st.launch !== '';
    // ---- the thumb on the power pad: hold = crouch, slide up = jump, lift after
    if (i.jump) {
      if (!this.padDown) { pdown(r.pad, PAD, 40, 700); this.padDown = true; this.padSwiped = false; this.events++; }
      if (!this.padSwiped) { pmove(r.win, PAD, 40, 700 - D.padSwipePx - 6); this.padSwiped = true; this.events++; }
    } else if (i.crouch) {
      if (this.padDown && this.padSwiped) { pup(r.win, PAD); this.padDown = false; this.events++; }
      if (!this.padDown) { pdown(r.pad, PAD, 40, 700); this.padDown = true; this.padSwiped = false; this.events++; }
    } else if (this.padDown) { pup(r.win, PAD); this.padDown = false; this.events++; }

    // ---- the thumb on GRAB
    if (i.grab && !this.grabDown) { pdown(r.grab, GRAB, 40, 500); this.grabDown = true; this.events++; }
    else if (!i.grab && this.grabDown) { pup(r.win, GRAB); this.grabDown = false; this.events++; }

    // ---- the steering finger: steer; in a big air it draws circles and pushes for flips
    if (!big) { this.drawing = 0; this.pushed = 0; }
    if (big && (i.spin !== 0 || i.flip !== 0 || this.drawing !== 0 || this.pushed !== 0)) {
      if (!this.steerDown) { this.fx = AREA / 2; this.fy = 600; pdown(r.area, STEER, this.fx, this.fy); this.steerDown = true; this.events++; this.airX = this.fx; this.airY = this.fy; return; }
      if (i.spin !== 0) {
        // sim spin 1 = counter-clockwise on screen
        if (this.drawing !== i.spin) { this.drawing = i.spin; this.cx = this.fx; this.cy = this.fy + 40; this.ang = -Math.PI / 2; this.pushed = 0; }
        this.ang -= i.spin * (Math.PI * 2) / 14;
        this.fx = this.cx + 40 * Math.cos(this.ang);
        this.fy = this.cy + 40 * Math.sin(this.ang);
        pmove(r.win, STEER, this.fx, this.fy); this.events++;
      } else if (i.flip !== 0) {
        this.drawing = 0;
        if (this.pushed !== i.flip) {
          // a flip is a push from where the finger was when the air began: up = front (-1), down = back (1)
          this.pushed = i.flip;
          this.fy = this.airY + i.flip * (D.flipPx + 14);
          this.fx = this.airX;
          pmove(r.win, STEER, this.fx, this.fy); this.events++;
        }
      }
      return;
    }
    if (st.mode !== 'air') { this.airX = this.fx; this.airY = this.fy; }
    const s = Math.abs(i.steer) < 0.2 ? 0 : i.steer;
    if (s === 0) {
      if (this.steerDown) { pup(r.win, STEER); this.steerDown = false; this.events++; }
      return;
    }
    const x = steerX(s);
    if (!this.steerDown) { this.fx = x; this.fy = 600; pdown(r.area, STEER, x, this.fy); this.steerDown = true; this.events++; if (st.mode === 'air') { this.airX = x; this.airY = this.fy; } }
    else if (Math.abs(x - this.fx) > 0.5) { this.fx = x; pmove(r.win, STEER, x, this.fy); this.events++; }
  }

  liftAll(): void {
    for (const id of [STEER, PAD, GRAB]) pup(this.r.win, id);
    this.steerDown = this.padDown = this.grabDown = false;
  }
}

interface FingerRun { end: SimState; used: { jump: number; crouch: number; spin: number; flip: number; grab: number; steerL: number; steerR: number }; revives: number; events: number }

/** A whole run through the game's input path. `revives` free revives keep a run going (the player pays in the game). */
function fingerRun(c: Course, t: Tuning, bot: Bot, revives = 0, check?: (i: Input, st: SimState) => void): FingerRun {
  const r = rig();
  r.c.setTuning(t);
  const hand = new Hand(r);
  let st = createState(c, t);
  const used = { jump: 0, crouch: 0, spin: 0, flip: 0, grab: 0, steerL: 0, steerR: 0 };
  let left = revives, used_ = 0;
  while (st.mode !== 'done' && st.tick < 60000) {
    if (st.mode === 'wiped') {
      if (left-- <= 0) break;
      hand.liftAll();
      r.c.releaseAll();
      r.c.requestRevive();
      used_++;
    } else hand.want(bot(st), st);
    r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
    r.c.setAir(st.launch, st.spin, st.flip);
    const raw = r.tick();
    if (!inRange(raw)) throw new Error(`input out of range at tick ${st.tick}: ${JSON.stringify(raw)}`);
    const i = quantize(raw);
    check?.(i, st);
    if (i.jump) used.jump++;
    if (i.crouch) used.crouch++;
    if (i.spin) used.spin++;
    if (i.flip) used.flip++;
    if (i.grab) used.grab++;
    if (i.steer < 0) used.steerL++; else if (i.steer > 0) used.steerR++;
    st = step(st, i, t, c);
  }
  hand.liftAll();
  // a trick recognised before the fingers lifted is finished in the air (by design); on the water nothing may remain
  r.c.setRider('ride', st.x, 0);
  r.c.setAir('', 0, 0);
  const rest = r.tick();
  expect([rest.jump, rest.crouch, rest.grab, rest.spin, rest.flip], 'everything released at the end').toEqual([false, false, false, 0, 0]);
  expect([r.c.state.padHeld, r.c.state.padJump, r.c.state.grabButton]).toEqual([false, false, false]);
  return { end: st, used, revives: used_, events: hand.events };
}

describe('finger bots: the clean line by touch', () => {
  it.each(ALL_LEVELS.map((L) => [L.id, L] as const))('%s: a careful player finishes with touch steering, the pad and nothing else', (_id, L) => {
    const c = compileLevel(L, T);
    const r = fingerRun(c, T, cleanBot(c, T), 2);
    expect(r.end.mode, `stopped at ${r.end.s.toFixed(0)} of ${c.length.toFixed(0)} (${r.end.cause})`).toBe('done');
    expect(r.used.steerL).toBeGreaterThan(0);
    expect(r.used.steerR).toBeGreaterThan(0);
    // touch steering must not cost the careful line more than a slip or two
    expect(r.revives).toBeLessThanOrEqual(2);
  });
});

describe('finger bots: every trick by touch', () => {
  const report: string[] = [];
  const total = { spins: 0, flips: 0, grabs: 0, perfects: 0, hops: 0, tricks: 0, airs: 0 };
  it.each(ALL_LEVELS.map((L) => [L.id, L] as const))('%s: drawn spins, pushed flips, GRAB and pad jumps land tricks', (_id, L) => {
    const t = applyLoadout(T, BOARDS.find((b) => b.id === 'fish')!, {}, 99, 2);
    const c = compileLevel(L, t);
    let hops = 0, lost = 0, phantom = 0;
    let prev = createState(c, t);
    const bot = showOffBot(c, t, 2);
    const wrapped: Bot = (st) => {
      if (st.ev & EV.LAUNCH && st.launch === 'hop') hops++;
      prev = st;
      return bot(st);
    };
    const r = fingerRun(c, t, wrapped, 6, (i, st) => {
      // a trick input never reaches the sim on the water
      if (st.mode !== 'air' && (i.spin !== 0 || i.flip !== 0 || i.grab)) phantom++;
      // the pad never sends jump and crouch together
      if (i.jump && i.crouch) lost++;
    });
    void prev;
    const sum = summarize(r.end, c, t);
    total.spins += sum.spins; total.flips += sum.flips; total.grabs += sum.grabs; total.perfects += sum.perfects;
    total.hops += hops; total.tricks += sum.tricks; total.airs += sum.airs;
    expect(phantom, 'trick inputs on the water').toBe(0);
    expect(lost, 'jump and crouch together').toBe(0);
    expect(r.end.s, 'most of the level ridden').toBeGreaterThan(c.length * 0.6);
    expect(sum.tricks, 'tricks landed by touch').toBeGreaterThan(0);
    report.push(`${L.id}: s ${r.end.s.toFixed(0)}/${c.length.toFixed(0)} rev ${r.revives} airs ${sum.airs} tricks ${sum.tricks} spins ${sum.spins} (720 ${sum.spins720}) flips ${sum.flips} grabs ${sum.grabs} perfect ${sum.perfects} hops ${hops} ev ${r.events}`);
  });
  it('over the campaign the fingers land spins, flips, grabs, perfect launches and hops', () => {
    if (process.env.FINGER_REPORT) throw new Error(report.join('\n'));
    expect(total.spins).toBeGreaterThan(3);
    expect(total.flips).toBeGreaterThan(3);
    expect(total.grabs).toBeGreaterThan(3);
    expect(total.perfects).toBeGreaterThan(0);
    expect(total.hops).toBeGreaterThan(3);
  });
});

describe('finger bots: a flip by touch fits a plain lip air', () => {
  // The finger bots found that a pushed flip could not land on the first board: the push had to come
  // after the launch (never as the rider reached the lip), be held 110 ms, and then holding it on
  // started a second flip that could not finish. Now: a push from 3 frames before the launch to
  // 6 after lands a clean flip, and holding it is safe.
  it.each(['longboard', 'fish'])('%s: push up or down, early or a little late, held to the landing', (board) => {
    const t = applyLoadout(T, BOARDS.find((b) => b.id === board) ?? BOARDS[0]!, {}, 99, 2);
    const c = compileLevel(ALL_LEVELS[0]!, t);
    // a dry run finds the launch tick (the run is the same up to the push)
    let launchTick = -1;
    {
      const r = rig();
      r.c.setTuning(t);
      let st = createState(c, t);
      pdown(r.area, STEER, 330, 600);
      while (launchTick < 0 && st.tick < 1500) {
        r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
        r.c.setAir(st.launch, st.spin, st.flip);
        st = step(st, quantize(r.tick()), t, c);
        if (st.mode === 'air' && st.launch === 'lip') launchTick = st.tick;
      }
    }
    expect(launchTick).toBeGreaterThan(0);
    for (const dir of [-1, 1]) for (const delay of [-3, 0, 3, 6]) {
      const r = rig();
      r.c.setTuning(t);
      let st = createState(c, t);
      let airT = -1, pushed = false, landed: SimState | null = null;
      pdown(r.area, STEER, 330, 600);
      const push = (): void => { pmove(r.win, STEER, 330, 600 + dir * (D.flipPx + 14)); pushed = true; };
      for (let n = 0; n < 1500 && !landed && st.mode !== 'wiped'; n++) {
        if (!pushed && st.tick >= launchTick + delay) push();
        if (st.mode === 'air' && st.launch === 'lip' && airT < 0) airT = st.tick;
        r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
        r.c.setAir(st.launch, st.spin, st.flip);
        const was = st;
        st = step(st, quantize(r.tick()), t, c);
        if (was.mode === 'air' && was.launch === 'lip' && st.mode === 'ride') landed = st;
      }
      expect(landed, `${board} dir ${dir} delay ${delay}: landed`).not.toBeNull();
      expect([landed!.nFlips, landed!.nStumble], `${board} dir ${dir} delay ${delay}: one flip, no stumble`).toEqual([1, 0]);
    }
  });
});

describe('finger bots: a flick spin and a pad grab fit a plain lip air', () => {
  // the easy way (owner's phone test asked for tricks without more buttons): one sideways flick of the
  // steering thumb, the other thumb held on the pad
  it.each(['longboard', 'fish'])('%s: flick right or left, early or a little late, pad held: a clean spin and grab', (board) => {
    const t = applyLoadout(T, BOARDS.find((b) => b.id === board) ?? BOARDS[0]!, {}, 99, 2);
    const c = compileLevel(ALL_LEVELS[0]!, t);
    const ride = (r: Rig, st: SimState): SimState => {
      r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
      r.c.setAir(st.launch, st.spin, st.flip);
      return step(st, quantize(r.tick()), t, c);
    };
    for (const dir of [-1, 1]) for (const delay of [1, 6, 12]) {
      const r = rig();
      r.c.setTuning(t);
      let st = createState(c, t);
      pdown(r.area, STEER, 330, 600);
      let airT = -1, landed: SimState | null = null, prevTricks = 0;
      for (let n = 0; n < 1500 && !landed && st.mode !== 'wiped'; n++) {
        if (st.mode === 'air' && st.launch === 'lip') {
          if (airT < 0) { airT = st.tick; prevTricks = st.nSpins; pdown(r.pad, PAD, 40, 700); }
          const k = st.tick - airT - delay;
          if (k >= 0 && k < 3) pmove(r.win, STEER, 330 + dir * 22 * (k + 1), 600);
        }
        const was = st;
        st = ride(r, st);
        if (was.mode === 'air' && was.launch === 'lip' && st.mode === 'ride') landed = st;
      }
      const tag = `${board} dir ${dir} delay ${delay}`;
      expect(landed, `${tag}: landed`).not.toBeNull();
      expect(landed!.nSpins - prevTricks, `${tag}: one spin`).toBe(1);
      expect(landed!.nGrabs, `${tag}: a grab`).toBeGreaterThanOrEqual(1);
      expect(landed!.nStumble, `${tag}: no stumble`).toBe(0);
    }
  });
});

describe('finger bots: mashing the screen', () => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: random touches on the area, the pad and GRAB never leave an input stuck', (seed) => {
    const L = ALL_LEVELS[seed % ALL_LEVELS.length]!;
    const c = compileLevel(L, T);
    const r = rig();
    const rnd = rng(seed * 7919);
    let st = createState(c, T);
    const down = new Map<number, 'area' | 'pad' | 'grab'>();
    let prevSpin = 0, prevFlip = 0;
    for (let n = 0; n < 9000 && st.mode !== 'done'; n++) {
      if (st.mode === 'wiped') { r.c.requestRevive(); }
      // a few events between two frames
      const k = rnd() < 0.5 ? 0 : 1 + Math.floor(rnd() * 3);
      // a flick on the pad that starts and ends between two frames still jumps once (by design)
      let padTouched = [...down.values()].includes('pad');
      for (let j = 0; j < k; j++) {
        const id = 1 + Math.floor(rnd() * 5);
        const what = rnd();
        if (!down.has(id) && what < 0.5) {
          const on = rnd() < 0.5 ? 'area' : rnd() < 0.6 ? 'pad' : 'grab';
          pdown(on === 'area' ? r.area : on === 'pad' ? r.pad : r.grab, id, rnd() * AREA, 300 + rnd() * 400);
          down.set(id, on);
          if (on === 'pad') padTouched = true;
        } else if (down.has(id) && what < 0.75) pmove(r.win, id, rnd() * AREA, 300 + rnd() * 400);
        else if (down.has(id)) { pup(r.win, id); down.delete(id); }
      }
      if (rnd() < 0.002) { r.c.releaseAll(); down.clear(); }
      r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, T));
      r.c.setAir(st.launch, st.spin, st.flip);
      const raw = r.tick();
      expect(inRange(raw)).toBe(true);
      const pads = [...down.values()].filter((v) => v === 'pad').length;
      const grabs = [...down.values()].filter((v) => v === 'grab').length;
      const areas = [...down.values()].filter((v) => v === 'area').length;
      // nothing acts without a finger on it
      if (pads === 0 && !padTouched) expect([raw.jump, raw.crouch], `tick ${n}: pad inputs with no finger on the pad`).toEqual([false, false]);
      if (grabs === 0 && areas === 0 && pads === 0) expect(raw.grab, `tick ${n}: grab with no finger`).toBe(false);
      // a trick never starts without a finger on the play area (one already recognised finishes in the air, by design)
      if (areas === 0 && prevSpin === 0) expect(raw.spin, `tick ${n}: a spin started with no finger`).toBe(0);
      if (areas === 0 && prevFlip === 0) expect(raw.flip, `tick ${n}: a flip started with no finger`).toBe(0);
      prevSpin = raw.spin; prevFlip = raw.flip;
      if (st.mode !== 'air') expect([raw.spin, raw.flip, raw.grab]).toEqual([0, 0, false]);
      // one thumb on the pad is crouch or jump, never both
      if (pads <= 1) expect(raw.jump && raw.crouch, `tick ${n}: jump and crouch from one thumb`).toBe(false);
      st = step(st, quantize(raw), T, c);
    }
    for (const id of down.keys()) pup(r.win, id);
    r.c.setRider('ride', 0, 0);
    r.c.setAir('', 0, 0);
    r.tick();
    const rest = r.tick();
    expect([rest.jump, rest.crouch, rest.grab, rest.spin, rest.flip]).toEqual([false, false, false, 0, 0]);
  });
});
