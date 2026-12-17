// Error reporting (docs/ROADMAP.md, Phase 5): uncaught errors and unhandled
// promise rejections go through the platform adapter and the local event log,
// with the build id and a device class. Never personal data: no user agent, no
// page query or hash, no save; e-mail addresses and long numbers are blanked.
// At most `max` reports a session, and each distinct message once.
import type { ErrorReport, Platform } from './types';

export const ERROR_LIMITS = { max: 5, message: 300, stack: 1500 };

/** Removes what could identify a person or a page visit from an error text. */
export function scrub(text: string, origin = ''): string {
  // each URL loses its query string and hash; a trailing :line:column stays
  let t = text.replace(/https?:\/\/[^\s)]+/g, (u) => {
    const at = /(:\d+){1,2}$/.exec(u);
    const pos = at ? at[0] : '';
    const base = (at ? u.slice(0, -pos.length) : u).split(/[?#]/)[0]!;
    return base + pos;
  });
  if (origin) t = t.split(origin).join('');
  return t
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\d{6,}/g, '[n]');
}

/** phone, tablet or desktop, by the pointer and the short side of the screen. */
export function deviceClass(coarse: boolean, shortSide: number): string {
  return !coarse ? 'desktop' : shortSide < 600 ? 'phone' : 'tablet';
}

export class ErrorReporter {
  private sent = 0;
  private seen = new Set<string>();
  constructor(
    private send: (r: ErrorReport) => void,
    private info: { build: string; device: () => string; now: () => number; origin?: string },
  ) {}
  /** Reports one error; returns false when it was dropped (limit or a repeat). */
  report(kind: ErrorReport['kind'], err: unknown): boolean {
    const e = err instanceof Error ? err : null;
    const message = scrub(String(e ? `${e.name}: ${e.message}` : err), this.info.origin).slice(0, ERROR_LIMITS.message);
    if (this.sent >= ERROR_LIMITS.max || this.seen.has(message)) return false;
    this.seen.add(message);
    this.sent += 1;
    this.send({
      kind, message,
      stack: scrub(e?.stack ?? '', this.info.origin).slice(0, ERROR_LIMITS.stack),
      build: this.info.build,
      device: this.info.device(),
      at: Math.round(this.info.now()),
    });
    return true;
  }
}

/** Listens for uncaught errors and rejections on the page. `log` also gets each report (the local event log). */
export function installErrorReporting(p: Platform, build: string, log: (r: ErrorReport) => void): ErrorReporter {
  const t0 = performance.now();
  const r = new ErrorReporter((rep) => { log(rep); try { p.reportError(rep); } catch { /* never throw from here */ } }, {
    build,
    device: () => {
      const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      return `${deviceClass(coarse, Math.min(screen.width, screen.height))} dpr${Math.round(devicePixelRatio * 10) / 10}`;
    },
    now: () => (performance.now() - t0) / 1000,
    origin: location.origin,
  });
  window.addEventListener('error', (ev) => { r.report('error', ev.error ?? ev.message); });
  window.addEventListener('unhandledrejection', (ev) => { r.report('rejection', ev.reason); });
  return r;
}
