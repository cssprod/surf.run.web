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
const loaded = store.get<unknown>(KEY, []);
const events: TrackEvent[] = Array.isArray(loaded) ? loaded.filter((x): x is TrackEvent =>
  typeof x === 'object' && x !== null && !Array.isArray(x) &&
  typeof (x as TrackEvent).t === 'number' && Number.isFinite((x as TrackEvent).t) &&
  typeof (x as TrackEvent).e === 'string'
).slice(-MAX) : [];
const sessionStart = Date.now();
let sessionRuns = 0;

export function track(e: string, data: Record<string, unknown> = {}): void {
  if (e === 'run_start') sessionRuns += 1;
  events.push({ t: Date.now(), e, ...data });
  if (events.length > MAX) events.splice(0, events.length - MAX);
  store.set(KEY, events);
}

export function exportEvents(tester: string): string {
  return JSON.stringify({ tester, exported: new Date().toISOString(), build: __BUILD__, events });
}

track('session_start', { ua: navigator.userAgent, w: window.innerWidth, h: window.innerHeight });
let sessionEnded = false;
window.addEventListener('pagehide', () => {
  if (sessionEnded) return;
  sessionEnded = true;
  track('session_end', { seconds: Math.round((Date.now() - sessionStart) / 1000), runs: sessionRuns });
});
