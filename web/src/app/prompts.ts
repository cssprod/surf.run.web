// Tutorial plates (lower middle of the run): the level's `prompt` items, plus
// one-time hints the first time a ramp, a tube that needs a loop and a
// leaping shark come up (remembered in save.seen). The text follows the
// device the player is using: touch, keyboard, gamepad or tilt.
import type { Course, SimState } from '@sim';
import { icon, type IconName } from '../ui';

export type Device = 'sticks' | 'touch' | 'keys' | 'pad' | 'tilt';

/** UI-only numbers of the plates. */
export const PROMPT_UI = {
  /** a level prompt shows for this many seconds after its item (at the rider's speed) */
  showSec: 3.5,
  /** a one-time hint shows for this long (ms) */
  hintMs: 3200,
  /** a ramp hint fires this many seconds before the ramp */
  rampLead: 1.6,
};

type Texts = Partial<Record<Device, string>> & { touch: string };
interface PromptDef { icon: IconName; text: Texts }

/**
 * Level prompt ids (levels/sunset-cove.json and coral-shallows.json) and the
 * one-time hints. `touch` is the default text for every device not listed.
 */
export const PROMPTS: Record<string, PromptDef> = {
  carve: { icon: 'touch', text: { touch: 'Hold left or right to steer', sticks: 'Steer with your {steer} thumb: drag left or right', keys: 'A / D or arrows to steer', pad: 'Stick or d-pad to steer', tilt: 'Tilt the phone to steer' } },
  pump: { icon: 'jump', text: { touch: 'Hold the POWER pad, swipe up to jump. Hold longer, jump higher!', sticks: 'Hold your {trick} thumb down to crouch, lift it to jump. Hold longer, jump higher!', keys: 'Hold S to charge, Space to jump', pad: 'Hold B to charge, A to jump', tilt: 'Hold the POWER pad, swipe up to jump' } },
  rock: { icon: 'rock', text: { touch: 'Rocks! Jump them or steer round' } },
  launch: { icon: 'up', text: { touch: 'Ride up a wall to the crest to launch' } },
  trick: { icon: 'spin', text: { touch: 'In the air: flick sideways to spin, hold the POWER pad to grab', sticks: 'In the air, drag your {trick} thumb: sideways spins, up or down flips, held still grabs', keys: 'In the air: Q / E to spin, F to grab', pad: 'In the air: LB / RB to spin, X to grab', tilt: 'In the air: flick a finger sideways to spin, hold the POWER pad to grab' } },
  stall: { icon: 'crouch', text: { touch: 'Hold the POWER pad to carve hard', sticks: 'Hold your {trick} thumb down to carve hard', keys: 'Hold S to carve hard', pad: 'Hold B to carve hard' } },
  kelp: { icon: 'kelp', text: { touch: 'Crates trip you. Steer around!' } },
  power: { icon: 'magnet', text: { touch: 'Grab the magnet!' } },
  shark: { icon: 'crouch', text: { touch: 'Shark! Press the POWER pad to duck, then just let go', sticks: 'Shark! Hold your {trick} thumb down to duck', keys: 'Shark! Press S to duck', pad: 'Shark! Press B to duck' } },
  tube: { icon: 'loop', text: { touch: 'Tube! Ride round the walls' } },
  finish: { icon: 'flag', text: { touch: 'Almost there!' } },
  // one-time hints
  'hint.ramp': { icon: 'jump', text: { touch: 'Ramp! Swipe up at the top', sticks: 'Ramp! Lift your {trick} thumb at the top', keys: 'Ramp! Space at the top', pad: 'Ramp! A at the top' } },
  'hint.loop': { icon: 'loop', text: { touch: 'Steer up the wall and keep going round: LOOP IT!' } },
  'hint.shark': { icon: 'crouch', text: { touch: 'Shark leaping! Press the POWER pad to duck', sticks: 'Shark leaping! Hold your {trick} thumb down to duck', keys: 'Shark leaping! S to duck', pad: 'Shark leaping! B to duck' } },
  'hint.spin': { icon: 'spin', text: { touch: 'In the air: flick your steering thumb sideways to spin!', sticks: 'In the air: drag your {trick} thumb sideways to spin!', keys: 'In the air: hold Q or E to spin', pad: 'In the air: hold LB or RB to spin', tilt: 'In the air: flick a finger sideways to spin' } },
  'hint.snap': { icon: 'up', text: { touch: 'One air per climb: ride down the wave, then back up to launch again' } },
  'hint.late': { icon: 'spin', text: { touch: 'Too late to spin! Flick as you leave the lip', sticks: 'Too late to spin! Drag your {trick} thumb as you leave the lip', keys: 'Too late to spin! Press Q or E as you leave the lip', pad: 'Too late to spin! LB or RB as you leave the lip', tilt: 'Too late to spin! Flick as you leave the lip' } },
  'hint.flip': { icon: 'flip', text: { touch: 'Flips! Flick your steering thumb up (front) or down (back) as you leave the lip', sticks: 'Flips! Drag your {trick} thumb up (front) or down (back) as you leave the lip', keys: 'Flips! Hold W (front) or S (back) as you leave the lip', pad: 'Flips! Push the stick up (front) or down (back) as you leave the lip', tilt: 'Flips! Flick a finger up (front) or down (back) as you leave the lip' } },
};

/** The sim refused a first spin this tick (9.1: the turn would not fit in the air left). */
export const spinRefused = (st: SimState, next: SimState, spin: number): boolean =>
  spin !== 0 && st.mode === 'air' && next.mode === 'air' && st.launch !== 'hop' && st.spin === 0 && next.spin === 0;

/** Which thumb is which in the Sticks scheme (Settings > Controls side is the trick stick's side). */
const SIDES = { trick: 'left', steer: 'right' };
export function setStickSide(trick: 'left' | 'right'): void {
  SIDES.trick = trick;
  SIDES.steer = trick === 'left' ? 'right' : 'left';
}
/** `{trick}` and `{steer}` in a text become the side of that thumb ("left", "right"). */
export const sided = (text: string): string => text.replace(/\{trick\}/g, SIDES.trick).replace(/\{steer\}/g, SIDES.steer);

export const promptText = (id: string, d: Device): string => {
  const p = PROMPTS[id];
  return p ? sided(p.text[d] ?? p.text.touch) : id;
};

export class Prompts {
  private shownId = '';
  private shownDev: Device | '' = '';
  private hint = '';
  private hintUntil = 0;
  /** hints shown this run (the shell adds them to save.seen when the run ends) */
  readonly seen = new Set<string>();

  constructor(private readonly el: HTMLElement, private readonly isSeen: (id: string) => boolean) {}

  reset(): void {
    this.hint = '';
    this.hintUntil = 0;
    this.seen.clear();
    this.set('', 'touch');
  }

  /** The hint was shown, this run or before. */
  known(id: string): boolean {
    return this.seen.has(id) || this.isSeen(id);
  }

  /** Called by fx when an event may deserve a first-time hint. */
  maybeHint(id: string, now: number): void {
    if (this.seen.has(id) || this.isSeen(id)) return;
    this.seen.add(id);
    this.hint = id;
    this.hintUntil = now + PROMPT_UI.hintMs;
  }

  /** Like maybeHint, but once per run however often it was shown before (a reminder, not a lesson). */
  nudge(id: string, now: number): void {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    this.hint = id;
    this.hintUntil = now + PROMPT_UI.hintMs;
  }

  update(st: SimState, c: Course, d: Device, now: number, playing: boolean): void {
    let id = '';
    if (playing) {
      if (now < this.hintUntil) id = this.hint;
      else {
        for (let i = st.nextItem - 1; i >= 0; i--) {
          const it = c.items[i]!;
          if (st.s - it.s > st.v * PROMPT_UI.showSec) break;
          if (it.t === 'prompt') { id = it.text; break; }
        }
        // the first ramp in line: teach the perfect launch once
        if (!id && st.mode === 'ride') {
          for (let i = st.nextItem; i < c.items.length; i++) {
            const it = c.items[i]!;
            if (it.s - st.s > st.v * PROMPT_UI.rampLead) break;
            if (it.t === 'ramp' && !it.sub) { this.maybeHint('hint.ramp', now); break; }
          }
          if (now < this.hintUntil) id = this.hint;
        }
      }
    }
    this.set(id, d);
  }

  private set(id: string, d: Device): void {
    // a switch of device re-words the plate
    if (id === this.shownId && (!id || d === this.shownDev)) return;
    this.shownId = id;
    this.shownDev = d;
    if (!id) { this.el.hidden = true; return; }
    const p = PROMPTS[id];
    this.el.innerHTML = `${p ? icon(p.icon) : ''}<span>${promptText(id, d)}</span>`;
    this.el.hidden = false;
  }
}
