// Item rules and positions, hits and the foam (sim-spec sections 7 and 8).
// Called by step every tick. ARITHMETIC ONLY: + - * /, comparisons,
// Math.floor, Math.abs, Math.min, Math.max and % (a test greps this file).
import { halfWidth, wallFrac } from './lateral';
import { comboMult, comboUp, launch, refreshCombo } from './tricks';
import { EV, type Cause, type CItem, type SimState, type Tuning } from './types';

/** The only item position function (sim-spec 7.2); touch, the bots and the view use it. */
export function itemX(it: CItem, tick: number, t: Tuning): number {
  const time = tick / t.tickHz;
  if (it.t === 'ice') {
    const W = halfWidth(t);
    const side = it.x < 0 ? -1 : 1;
    const d = ((Math.abs(it.x) - t.iceDrift * time) % W + W) % W;
    return side * d;
  }
  if (it.t === 'jetski') {
    const lim = t.floorHalf + t.sharkReach;
    const ph = time / t.sharkPeriod + it.s * t.moverPhasePerM;
    return Math.max(-lim, Math.min(lim, it.x + t.sharkAmp * tri(ph)));
  }
  if (it.t === 'surfer') {
    const lim = halfWidth(t) - 1;
    const ph = time / t.surferPeriod + it.s * t.moverPhasePerM;
    return Math.max(-lim, Math.min(lim, it.x + t.surferAmp * tri(ph)));
  }
  return it.x;
}

/** Triangle wave in [-1, 1]: `4 * |ph - floor(ph + 0.5)| - 1`. */
function tri(ph: number): number {
  return 4 * Math.abs(ph - Math.floor(ph + 0.5)) - 1;
}

const immune = (st: SimState): boolean => st.invulnT > 0 || st.nitroT > 0;

/** Hard hit (sim-spec 8.1). Returns true when the rider is wiped (the tick ends). */
export function hardHit(st: SimState, cause: Cause, t: Tuning): boolean {
  if (immune(st)) return false;
  if (st.shield > 0) {
    popShield(st, t);
    return false;
  }
  st.mode = 'wiped';
  st.cause = cause;
  st.ev |= EV.WIPE;
  return true;
}

function popShield(st: SimState, t: Tuning): void {
  st.shield -= 1;
  st.invulnT = t.hitGrace;
  st.combo = 0;
  st.comboT = 0;
  st.nShield += 1;
  st.ev |= EV.SHIELD;
}

/** Close-out at a tube exit (sim-spec 8.1): only a shield helps (invulnT does not). Returns true when wiped. */
export function closeOut(st: SimState, t: Tuning): boolean {
  if (st.shield > 0) {
    popShield(st, t);
    return false;
  }
  st.mode = 'wiped';
  st.cause = 'closeout';
  st.ev |= EV.WIPE;
  return true;
}

/** Soft hit (sim-spec 8.2): a stumble, or a wipeout by the foam during the chase. Returns true when wiped. */
export function softHit(st: SimState, t: Tuning): boolean {
  if (immune(st)) return false;
  if (st.foamT > 0) return hardHit(st, 'foam', t);
  st.combo = 0;
  st.comboT = 0;
  st.v *= t.stumbleSpeedMul;
  st.foamT = t.foamChase;
  st.invulnT = t.stumbleGrace;
  st.nStumble += 1;
  st.ev |= EV.STUMBLE;
  return false;
}

/** Values of the tick that touch needs (computed once in step 6.1). */
export interface TouchCtx { W: number; scale: number; inTube: boolean; noLaunch: boolean }

const HAZARD_H: Record<string, keyof Tuning> = {
  rock: 'rockHeight', coral: 'coralHeight', kelp: 'kelpHeight', ice: 'iceHeight', surfer: 'surferHeight', jetski: 'finHeight',
};
const HARD_CAUSE: Record<string, Cause> = { rock: 'rock', coral: 'coral', ice: 'ice', surfer: 'crash', jetski: 'shark' };
const SMASH = new Set(['rock', 'coral', 'kelp', 'ice']);

/**
 * A close call (sim-spec 7.3): a hazard passed within nearMissWidth on the
 * water, or hopped right over. Calls in a row, each within nearStreakTime of
 * the last, pay more: nearMissScore x the streak (at most nearStreakMax).
 */
function closeCall(st: SimState, t: Tuning): void {
  st.nearStreak = st.nearT > 0 ? st.nearStreak + 1 : 1;
  st.nearT = t.nearStreakTime;
  st.bestNear = Math.max(st.bestNear, st.nearStreak);
  st.points += t.nearMissScore * Math.min(st.nearStreak, t.nearStreakMax) * comboMult(st.combo, t);
  refreshCombo(st, t);
  st.nNear += 1;
}

/**
 * `touch(item)` of sim-spec 7: the rule of item `idx`, tested on the tick the
 * rider passes it. Returns whether it had an effect (for `hits`). The caller
 * checks `st.mode === 'wiped'` afterwards and ends the tick.
 */
export function touch(st: SimState, it: CItem, idx: number, ctx: TouchCtx, t: Tuning): boolean {
  if (it.sub) return false;
  const W = ctx.W;
  const ix = itemX(it, st.tick, t);
  let d = Math.abs(st.x - ix);
  if (ctx.inTube && d > W) d = 2 * W - d;
  const sc = ctx.scale;
  const riding = st.mode === 'ride';
  const ducking = riding && st.crouch && st.duckT > 0;
  const top = st.h + (ducking ? t.crouchHeight : t.standHeight);

  switch (it.t) {
    case 'dollar': case 'pearl': case 'wax': case 'foil': case 'magnet': case 'double': case 'nitro': {
      const picked = (st.magnetT > 0 && d <= t.magnetRadius) ||
        (it.air ? d <= t.airPickHalfWidth / sc && st.h >= t.airPickMinH : d <= t.pickHalfWidth / sc && st.h <= t.pickMaxH);
      if (!picked) return false;
      st.ev |= EV.PICKUP;
      if (it.t === 'dollar') {
        st.coins += 1;
        // a coin run (7.3): coins one after another, each within coinRunGap of the last
        st.coinRun = st.coinT > 0 ? st.coinRun + 1 : 1;
        st.coinT = t.coinRunGap;
        if (st.coinRun % t.coinRunEvery === 0) {
          st.points += t.coinRunScore * comboMult(st.combo, t);
          st.nCoinRuns += 1;
          st.ev |= EV.COIN_RUN;
        }
      }
      else if (it.t === 'pearl') {
        st.gems += 1;
        if (it.gem >= 0) st.gemMask = st.gemMask | (1 << it.gem);
        st.points += t.gemScore;
      } else if (it.t === 'wax') {
        if (st.shield < t.shieldMax) st.shield += 1;
        else st.points += t.waxFullScore;
      } else if (it.t === 'foil') st.foilT = t.foilTime;
      else if (it.t === 'magnet') st.magnetT = t.magnetTime;
      else if (it.t === 'double') st.doubleT = t.doubleTime;
      else {
        st.nitroT = t.nitroTime;
        st.ev |= EV.BOOST;
      }
      return true;
    }
    case 'rock': case 'coral': case 'kelp': case 'ice': case 'surfer': case 'jetski': {
      if (it.t === 'jetski' && it.leap) return leapingShark(st, idx, top, ducking, ctx, t);
      const onWater = st.foilT === 0 && st.h < t[HAZARD_H[it.t]!];
      if (!onWater) {
        // hopped right over it (7.3): a close call too
        if (st.mode === 'air' && st.launch === 'hop' && it.t !== 'kelp' && d <= t.hitHalfWidth / sc && !immune(st)) {
          closeCall(st, t);
          st.nOver += 1;
          st.ev |= EV.OVER;
          return true;
        }
        return false;
      }
      if (d <= t.hitHalfWidth / sc) {
        if (st.nitroT > 0) {
          if (!SMASH.has(it.t)) return false;
          st.points += t.smashScore * comboMult(st.combo, t);
          refreshCombo(st, t);
          st.nSmash += 1;
          st.ev |= EV.SMASH;
          return true;
        }
        if (immune(st)) return false;
        if (it.t === 'kelp') softHit(st, t);
        else hardHit(st, HARD_CAUSE[it.t]!, t);
        return true;
      }
      if (it.t !== 'kelp' && d <= t.nearMissWidth / sc && !immune(st)) {
        closeCall(st, t);
        st.ev |= EV.NEAR;
        return true;
      }
      return false;
    }
    case 'jelly': {
      if (d <= t.hitHalfWidth / sc && top > t.jellyLow && st.h < t.jellyHigh && !immune(st)) {
        softHit(st, t);
        return true;
      }
      return false;
    }
    case 'gust': case 'berg':
      st.pushV = it.push;
      st.pushEnd = it.s + it.len;
      st.ev |= EV.PUSH;
      return true;
    case 'bolt':
      if (riding && wallFrac(st.x, t) >= t.boltMinWall) {
        st.nitroT = Math.max(st.nitroT, t.boltTime);
        st.points += t.boltScore * comboMult(st.combo, t);
        refreshCombo(st, t);
        st.ev |= EV.BOOST;
      }
      return true;
    case 'ramp': case 'vent': {
      const half = it.t === 'ramp' ? t.rampHalfWidth : t.ventHalfWidth;
      const vy = it.t === 'ramp' ? t.rampVy : t.ventVy;
      if (ctx.noLaunch || d > half / sc) return false;
      if (riding) launch(st, it.t, vy, t);
      else if (st.mode === 'air' && st.launch === 'hop' && st.tick - st.launchTick <= t.perfectEarlyTicks) launch(st, it.t, vy, t, true);
      else return false;
      if (it.t === 'ramp') st.nRamp += 1;
      return true;
    }
    default:
      return false; // prompt and unknown ids: no rule
  }
}

/** Sim-spec 7.1: a leaping shark lands on leapX1 if it was armed for this item. */
function leapingShark(st: SimState, idx: number, top: number, ducking: boolean, ctx: TouchCtx, t: Tuning): boolean {
  if (st.leapItem !== idx) return false;
  st.leapItem = -1;
  const inWidth = Math.abs(st.x - st.leapX1) <= t.sharkHalfWidth / ctx.scale;
  const inZone = inWidth && top > t.sharkBelly && st.h < t.sharkTop;
  if (inZone && !immune(st)) {
    hardHit(st, 'shark', t);
    return true;
  }
  if (st.leapAimed && !immune(st)) {
    st.points += t.sharkDodgeScore * comboMult(st.combo + 1, t);
    comboUp(st, t);
    st.nDodge += 1;
    st.ev |= EV.DODGE;
    if (inWidth && ducking) st.nDuck += 1;
    return true;
  }
  return false;
}
