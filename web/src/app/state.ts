// Shared state of the game shell: the phase, the level list (with the editor's
// custom level), the services main.ts creates, and `window.__surf` for
// automated play-tests. Everything here is filled in once at boot.
import type { LegacyLevel, LevelData, RunSummary, Tuning } from '@sim';
import type { Days, LeaderboardProvider, SettleReport } from '@meta/index';
import { BONUS, CAMPAIGN } from '../../../levels/index';
import type { GameAudio } from '../audio';
import type { Controls } from '../input/index';
import type { Scene } from '../scene/index';
import type { Router } from './router';
import type { Device } from './prompts';
import type { LevelEntry } from './runplan';
import type { Store } from './store';
import type { Run } from './run';

export type Phase = 'boot' | 'menu' | 'run' | 'pause' | 'wiped' | 'over';

/** localStorage key of the level editor's level (format 1 or 2). */
export const CUSTOM_KEY = 'surfrun.custom';
/** localStorage key of the last run's replay. */
export const REPLAY_KEY = 'surfrun.replay';

export interface App {
  phase: Phase;
  store: Store;
  router: Router;
  scene: Scene;
  controls: Controls;
  audio: GameAudio;
  run: Run;
  provider: LeaderboardProvider;
  levels: LevelEntry[];
  /** the developer panel's tuning (DEFAULT_TUNING with any overrides) */
  liveTuning: Tuning;
  /** the last finished run */
  summary: RunSummary | null;
  report: SettleReport | null;
  /** rank of the last run on its first board (0 = none) */
  rank: number;
  now(): number;
  days(): Days;
  random(): number;
  /** push save.settings into audio, controls, scene and the page */
  applySettings(): void;
  /** a short message over any screen */
  notice(text: string): void;
}

/** Filled by main.ts before anything else runs. */
export const app = { phase: 'boot', summary: null, report: null, rank: 0 } as App;

/** A coarse pointer and no keyboard used yet: a phone or tablet. */
const coarse = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** The device the player is using, as the tutorial and the reminders name it. */
export function deviceNow(): Device {
  const st = app.controls?.state;
  if (!st) return 'sticks';
  if (st.steering === 'tilt') return 'tilt';
  if (st.device === 'keyboard') return 'keys';
  if (st.device === 'gamepad') return 'pad';
  const touch = st.steering === 'sticks' ? 'sticks' : 'touch';
  if (st.device === 'none') return coarse() ? touch : 'keys';
  return touch;
}

/** The campaign, the bonus biome, and the editor's level if there is one. */
export function levelList(custom: LevelData | LegacyLevel | null): LevelEntry[] {
  const out: LevelEntry[] = [
    ...CAMPAIGN.map((d) => ({ id: d.id, name: d.name, data: d, kind: 'level' as const, bonus: false })),
    ...BONUS.map((d) => ({ id: d.id, name: d.name, data: d, kind: 'level' as const, bonus: true })),
  ];
  if (custom && Array.isArray(custom.chunks) && custom.chunks.length) {
    out.push({ id: 'custom', name: `${custom.name ?? 'Custom'} (editor)`, data: { ...custom, id: 'custom' }, kind: 'custom', bonus: false });
  }
  return out;
}

/** Read-only hook for automated play-tests and bug reports. */
export function exposeDebug(): void {
  const surf = {
    get state() { return app.run?.state; },
    get course() { return app.run?.course; },
    get phase() { return app.phase; },
    get summary() { return app.summary; },
    get report() { return app.report; },
    get save() { return app.store?.save; },
    get screen() { return app.router?.current; },
    debug: {
      /** start level `i` of the level list (-1 Endless, -2 Daily, -3 weekly) */
      start: (i: number): void => {
        if (i === -1) app.run.start('endless');
        else if (i === -2) app.run.start('daily');
        else if (i === -3) app.run.start('weekly');
        else app.run.start(app.levels[i]!.kind === 'custom' ? 'custom' : 'level', app.levels[i]);
      },
      get scene() { return app.scene?.stats; },
      get controls() { return app.controls?.state; },
      /** the mixer's state: music scene, sequencer, ambience targets */
      get audio() { return app.audio?.debugState(); },
      /** recent peak of what reaches the speakers (tests: a volume of 0 must be silence) */
      get peak() { return app.audio?.debugPeak() ?? 0; },
      get plan() { return app.run?.plan; },
      /** fire a screen button by its data-act (tests) */
      act: (a: string): void => app.router.fire(a),
      /** put the run at distance s (tests): skips ahead by re-creating nothing, only moves s */
      warp: (s: number): void => { app.run.warp(s); },
    },
  };
  Object.assign(window, { __surf: surf });
}
