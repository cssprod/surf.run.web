// Beta event tracking. Events are kept in this browser only (the hosted page
// cannot send data anywhere); testers export them from Settings and send the
// file back. tools/beta-report.mjs turns the exports into gate numbers.
import { store } from './panel';

export interface TrackEvent {
  /** ms since epoch */
  t: number;
  e: string;
  [key: string]: unknown;
}

const KEY = 'surfrun.events';
const MAX = 4000;
// Parseable JSON can still have the wrong shape. A damaged event log
// must never prevent the game from starting.
const history = store.get<unknown>(KEY, []);
const events: TrackEvent[] = Array.isArray(history)
  ? history.filter((item): item is TrackEvent =>
      item != null && typeof item.e === 'string' && Number.isFinite(item.t)).slice(-MAX)
  : [];
const sessionStart = Date.now();
let sessionRuns = 0;
let activeSeconds = 0;

// Count only advanced simulation ticks. No event writes on the frame loop.
export function countPlayTick(dt: number): void {
  activeSeconds += dt;
}
let homeShown = false;
let firstHomeAction = false;

export function track(e: string, data: Record<string, unknown> = {}): void {
  if (e === 'home_shown') {
    if (homeShown) return;
    homeShown = true;
  }
  if (e === 'first_home_action') {
    if (firstHomeAction) return;
    firstHomeAction = true;
  }
  if (e === 'run_start') sessionRuns += 1;
  events.push({ t: Date.now(), e, ...data });
  if (events.length > MAX) events.splice(0, events.length - MAX);
  // Persist landing bursts with the next lifecycle event, outside the physics tick.
  if (e !== 'trick_land') store.set(KEY, events);
}

export function exportEvents(tester: string): string {
  return JSON.stringify({ tester, exported: new Date().toISOString(), build: __BUILD__, events });
}

track('session_start', { ua: navigator.userAgent, w: window.innerWidth, h: window.innerHeight });
window.addEventListener('pagehide', () => {
  track('session_end', { seconds: Math.round((Date.now() - sessionStart) / 1000), activeSeconds: Math.round(activeSeconds), runs: sessionRuns, zeroRun: sessionRuns === 0 });
});

/** Local, privacy-conscious return signals. These are per-browser install events,
 * not a cross-player retention cohort; aggregate exports before drawing conclusions. */
const FIRST_SESSION_DAY = 'surfrun.first-session-day';
const D1_RECORDED = 'surfrun.d1-return-recorded';
const D7_RECORDED = 'surfrun.d7-return-recorded';
const utcDay = new Date().toISOString().slice(0, 10);
const firstDay = store.get<string>(FIRST_SESSION_DAY, '');
if (!firstDay) {
  store.set(FIRST_SESSION_DAY, utcDay);
} else {
  const elapsedDays = Math.floor((Date.parse(`${utcDay}T00:00:00Z`) - Date.parse(`${firstDay}T00:00:00Z`)) / 86400000);
  if (elapsedDays === 1 && !store.get<boolean>(D1_RECORDED, false)) {
    store.set(D1_RECORDED, true);
    track('d1_return', { daysSinceFirstSession: elapsedDays });
  }
  if (elapsedDays === 7 && !store.get<boolean>(D7_RECORDED, false)) {
    store.set(D7_RECORDED, true);
    track('d7_return', { daysSinceFirstSession: elapsedDays });
  }
}
