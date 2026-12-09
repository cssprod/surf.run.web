// Pieces several screens share: the title bar with Back, the wallet pills,
// the level theme colours of a card, and what a device calls each control.
import { icon, money } from '../../ui';
import { themeOf } from '../../scene/themes';
import { app } from '../state';
import type { Device } from '../prompts';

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

/** The control names of the device in use, for the pause reminder and the trick book. */
export function controlNames(d: Device): { steer: string; jump: string; crouch: string; pause: string; flick: string } {
  if (d === 'keys') return { steer: 'A / D or arrows', jump: 'Space, W or Up', crouch: 'S, Down or Shift', pause: 'Esc or P', flick: '' };
  if (d === 'pad') return { steer: 'Stick or d-pad', jump: 'A', crouch: 'B', pause: 'Start', flick: '' };
  if (d === 'tilt') return { steer: 'Tilt the phone', jump: 'Tap the right half', crouch: 'Hold the left half', pause: 'Pause button', flick: '' };
  return { steer: 'Hold left or right', jump: 'JUMP button', crouch: 'CROUCH button (hold)', pause: 'Pause button', flick: 'Or flick up to jump, down to crouch' };
}

export const fmt = (n: number): string => Math.floor(n).toLocaleString('en-US');

/** Ordinal-free rank text: "#3". */
export const rankText = (n: number): string => (n > 0 ? `#${n}` : '');
