// Warning chips: at most two, and each one says what to do (ART_DIRECTION
// "HUD"). Pure: chosen from the state, the course and the tuning only, into a
// caller-owned array (nothing allocated per frame). Tested in web/test/chips.test.ts.
import { wallFrac, type Course, type SimState, type Tuning } from '@sim';
import type { IconName } from '../ui';

/** UI-only numbers of the warning chips. */
export const CHIP_UI = {
  /** chips shown at once */
  max: 2,
  /** gusts, bergs and bolts are announced this many metres ahead */
  eventAhead: 50,
  /** a ramp in line is announced this many seconds ahead */
  rampLead: 1.1,
  /** "in line" with a ramp: within this many ramp half-widths */
  rampLine: 2,
};

export type ChipKey = 'duck' | 'loop' | 'tube' | 'jump' | 'holdl' | 'holdr' | 'high';
export interface Chip { key: ChipKey; text: string; icon: IconName; cls: string }

export const CHIPS: Readonly<Record<ChipKey, Chip>> = {
  duck: { key: 'duck', text: 'DUCK!', icon: 'crouch', cls: 'danger' },
  loop: { key: 'loop', text: 'LOOP IT!', icon: 'loop', cls: 'warn' },
  tube: { key: 'tube', text: 'TUBE!', icon: 'loop', cls: 'warn' },
  jump: { key: 'jump', text: 'JUMP!', icon: 'jump', cls: 'warn' },
  holdl: { key: 'holdl', text: 'HOLD ON ◀', icon: 'gust', cls: 'warn' },
  holdr: { key: 'holdr', text: 'HOLD ON ▶', icon: 'gust', cls: 'warn' },
  high: { key: 'high', text: 'RIDE HIGH', icon: 'bolt', cls: 'warn' },
};

function put(out: Chip[], n: number, k: ChipKey): number {
  if (n >= CHIP_UI.max) return n;
  out[n] = CHIPS[k];
  return n + 1;
}

/**
 * Fills `out` with the chips for this moment, most urgent first, and returns
 * how many. A leaping shark aimed at the rider: DUCK. A tube ahead or being
 * ridden that still needs a loop: LOOP IT (TUBE if none is needed). A ramp in
 * line: JUMP (the perfect launch). A gust or berg ahead or pushing: HOLD ON
 * against the push. Lightning ahead while low: RIDE HIGH (a
 * bolt pays only high on a wall).
 */
export function warnChips(st: SimState, c: Course, t: Tuning, out: Chip[]): number {
  let n = 0;
  if (st.mode === 'wiped' || st.mode === 'done') return 0;

  if (st.leapItem >= 0 && st.leapAimed) n = put(out, n, 'duck');

  // tubes: the one being ridden, else the next within the warning horizon
  const sg = c.segs[st.seg];
  if (sg && st.inTube) {
    if (!st.tubeOpen) n = put(out, n, 'loop');
  } else {
    const horizon = st.v * t.tubeWarn;
    for (let j = st.seg; j < c.segs.length; j++) {
      const g = c.segs[j]!;
      if (g.s0 > st.s + horizon) break;
      if (g.close0 >= 0 && g.close0 > st.s) {
        if (g.close0 - st.s <= horizon) n = put(out, n, g.tubeLoops > 0 ? 'loop' : 'tube');
        break;
      }
    }
  }

  let ramp = false, push = 0, bolt = false;
  const rampAhead = st.v * CHIP_UI.rampLead;
  for (let i = st.nextItem; i < c.items.length; i++) {
    const it = c.items[i]!;
    const d = it.s - st.s;
    if (d > Math.max(CHIP_UI.eventAhead, rampAhead)) break;
    if (it.sub) continue;
    if (it.t === 'ramp' && d <= rampAhead && st.mode === 'ride' && Math.abs(st.x - it.x) <= t.rampHalfWidth * CHIP_UI.rampLine) ramp = true;
    else if ((it.t === 'gust' || it.t === 'berg') && d <= CHIP_UI.eventAhead && push === 0) push = it.push;
    else if (it.t === 'bolt' && d <= CHIP_UI.eventAhead) bolt = true;
  }
  if (st.s < st.pushEnd && st.pushV !== 0) push = st.pushV;
  if (ramp) n = put(out, n, 'jump');
  // a push to the right is held by steering left
  if (push > 0) n = put(out, n, 'holdl');
  else if (push < 0) n = put(out, n, 'holdr');
  if (bolt && wallFrac(st.x, t) < t.boltMinWall) n = put(out, n, 'high');
  return n;
}
