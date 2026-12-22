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
const events: TrackEvent[] = store.get<TrackEvent[]>(KEY, []);
const sessionStart = Date.now();
let sessionRuns = 0;

export function track(e: string, data: Record<string, unknown> = {}): void {
  if (e === 'run_start') sessionRuns += 1;
  events.push({ t: Date.now(), e, ...data });
  if (events.length > MAX) events.splice(0, events.length - MAX);
  store.set(KEY, events);
}

/** Events held on this device (shown on the Beta data screen so a tester can see tracking works). */
export function eventCount(): number {
  return events.length;
}

export function exportEvents(tester: string): string {
  return JSON.stringify({ tester, exported: new Date().toISOString(), build: __BUILD__, events });
}

track('session_start', { ua: navigator.userAgent, w: window.innerWidth, h: window.innerHeight });
window.addEventListener('pagehide', () => {
  track('session_end', { seconds: Math.round((Date.now() - sessionStart) / 1000), runs: sessionRuns });
});
