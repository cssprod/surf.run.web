// Pieces several screens share: the title bar with Back, the wallet pills,
// the level theme colours of a card, and what a device calls each control.
import { icon, money } from '../../ui';
import { themeOf } from '../../scene/themes';
import { app } from '../state';
import { sided, type Device } from '../prompts';

/** Screen title with a Back button on the left and the wallet on the right. */
export function titleBar(title: string, wallet = true): string {
  const s = app.store.save;
  return `<div class="titlebar">
    <button class="roundbtn blue sm" data-act="back" aria-label="Back">${icon('back')}</button>
    <h2>${title}</h2>
    <div class="wallet">${wallet ? money('coin', s.coins) + money('gem', s.gems) : ''}</div>
  </div>`;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
/** CSS variables of a level card thumbnail from the biome theme. */
export function themeVars(levelName: string): string {
  const th = themeOf(levelName);
  return `--sky:${css(th.skyTop)};--sky2:${css(th.skyHorizon)};--water:${css(th.floor)};--water2:${css(th.wall)}`;
}

export interface ControlNames {
  steer: string; jump: string; crouch: string; pause: string;
  /** in the air */
  spin: string; front: string; back: string; grab: string;
}

/** The control names of the device in use, for the pause reminder, the tips and the trick book. */
export function controlNames(d: Device): ControlNames {
  if (d === 'keys') {
    return { steer: 'A / D or arrows', jump: 'Space, W or Up', crouch: 'S, Down or Shift (hold to charge)', pause: 'Esc or P',
      spin: 'Q / E (hold)', front: 'W or Up', back: 'S or Down', grab: 'F' };
  }
  if (d === 'pad') {
    return { steer: 'Stick or d-pad', jump: 'A', crouch: 'B or LT (hold to charge)', pause: 'Start',
      spin: 'LB / RB (hold)', front: 'Stick up', back: 'Stick down', grab: 'X or RT' };
  }
  if (d === 'tilt') {
    return { steer: 'Tilt the phone', jump: 'Swipe up on the power pad', crouch: 'Hold the power pad', pause: 'Pause button',
      spin: 'Draw a circle on the screen', front: 'Push a finger up and hold', back: 'Push a finger down and hold', grab: 'GRAB button' };
  }
  if (d === 'sticks') {
    return { steer: sided('Drag your {steer} thumb left or right'), jump: sided('Lift your {trick} thumb (or flick it up)'), crouch: sided('Hold your {trick} thumb down (charges)'), pause: 'Pause button',
      spin: sided('Drag your {trick} thumb left or right'), front: sided('Drag your {trick} thumb up'), back: sided('Drag your {trick} thumb down'),
      grab: sided('Hold your {trick} thumb still, or touch with a second finger') };
  }
  return { steer: 'Hold left or right', jump: 'Swipe up on the power pad', crouch: 'Hold the power pad (charges)', pause: 'Pause button',
    spin: 'Draw a circle or flick sideways with your steering thumb', front: 'Push your steering thumb up and hold', back: 'Push your steering thumb down and hold',
    grab: 'GRAB button, a second finger, or hold the power pad in a big air' };
}

export const fmt = (n: number): string => Math.floor(n).toLocaleString('en-US');

/** Ordinal-free rank text: "#3". */
export const rankText = (n: number): string => (n > 0 ? `#${n}` : '');
