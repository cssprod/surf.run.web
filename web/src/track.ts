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
/** where events also go (the platform adapter's analytics; set at boot) */
let sink: ((e: string, data: Record<string, unknown>) => void) | null = null;
export function setTrackSink(fn: (e: string, data: Record<string, unknown>) => void): void { sink = fn; }

export function track(e: string, data: Record<string, unknown> = {}): void {
  if (e === 'run_start') sessionRuns += 1;
  events.push({ t: Date.now(), e, ...data });
  if (events.length > MAX) events.splice(0, events.length - MAX);
  store.set(KEY, events);
  try { sink?.(e, data); } catch { /* an analytics SDK never breaks the game */ }
}

/** What the log holds, for the export panel. */
export function eventSummary(): { events: number; runs: number; days: number; since: number } {
  const days = new Set<string>();
  let runs = 0;
  for (const e of events) {
    if (e.e === 'run_start') runs += 1;
    days.add(new Date(e.t).toISOString().slice(0, 10));
  }
  return { events: events.length, runs, days: days.size, since: events.length ? events[0]!.t : Date.now() };
}

export function exportEvents(tester: string): string {
  return JSON.stringify({ tester, exported: new Date().toISOString(), build: __BUILD__, events });
}

track('session_start', { ua: navigator.userAgent, w: window.innerWidth, h: window.innerHeight });
window.addEventListener('pagehide', () => {
  track('session_end', { seconds: Math.round((Date.now() - sessionStart) / 1000), runs: sessionRuns });
});
