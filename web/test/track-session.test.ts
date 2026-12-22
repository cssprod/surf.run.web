import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

async function start(history: unknown, days: number, ticks = 0) {
  const kv = new Map([['surfrun.events', JSON.stringify(history)],
    ['surfrun.first-session-day', JSON.stringify('2026-01-01')]]);
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 0, 1 + days));
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('navigator', { userAgent: 'test' });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kv.get(key) ?? null,
    setItem: (key: string, value: string) => kv.set(key, value),
  });
  const { track, countPlayTick } = await import('../src/track');
  track('run_start');
  for (let i = 0; i < ticks; i++) countPlayTick(1 / 60);
  window.dispatchEvent(new Event('pagehide'));
  return JSON.parse(kv.get('surfrun.events')!) as { e: string; runs?: number }[];
}

it.each([null, {}, 'broken', 42])('boots with invalid stored events %j', async history => {
  const events = await start(history, 0);
  expect(events.map(x => x.e)).toEqual(['session_start', 'run_start', 'session_end']);
  expect(events.at(-1)?.runs).toBe(1);
});

it.each([[1, ['d1_return']], [2, []], [7, ['d7_return']], [8, []]] as const)(
  'counts only the actual UTC return day %i', async (days, expected) => {
    const events = await start([{ e: 'previous', t: 1 }], days);
    expect(events[0]?.e).toBe('previous');
    expect(events.map(x => x.e).filter(e => e.endsWith('_return'))).toEqual(expected);
  });

it('keeps valid entries in mixed history', async () => {
  const events = await start([null, { e: 'previous', t: 1 }, {}], 0);
  expect(events.map(x => x.e)).toEqual(['previous', 'session_start', 'run_start', 'session_end']);
});

it('counts only advanced ticks without emitting events per frame', async () => {
  const events = await start([], 0, 120);
  expect(events).toHaveLength(3);
  expect(events.at(-1)).toMatchObject({ e: 'session_end', activeSeconds: 2 });
});
