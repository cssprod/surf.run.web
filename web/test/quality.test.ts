import { describe, expect, it } from 'vitest';
import { Quality, QUALITY_TUNING } from '../src/scene/quality';

/** Feeds `seconds` of frames of `ms` each; returns how many changes were made. */
function feed(q: Quality, ms: number, seconds: number, frozen = false): number {
  let n = 0;
  for (let t = 0; t < seconds; t += ms / 1000) if (q.update(ms / 1000, frozen)) n++;
  return n;
}

describe('quality governor', () => {
  it('Auto starts at most at autoStart (a 3x phone does not draw 9 pixels per CSS pixel)', () => {
    expect(new Quality(3).ratio).toBe(QUALITY_TUNING.autoStart);
    expect(new Quality(1).ratio).toBe(1);
  });

  it('steps down fast on a slow phone and never climbs back into what was too slow', () => {
    const q = new Quality(3);
    feed(q, 33, 6);
    expect(q.ratio).toBeLessThan(2);
    const after = { ratio: q.ratio, tier: q.tier };
    // fast again for a long time: it stays (no resize hitch every few seconds)
    expect(feed(q, 8, 30)).toBe(0);
    expect({ ratio: q.ratio, tier: q.tier }).toEqual(after);
  });

  it('a steady 60 Hz frame changes nothing', () => {
    const q = new Quality(2.75);
    expect(feed(q, 16.7, 60)).toBe(0);
  });

  it('never changes inside a tube', () => {
    const q = new Quality(3);
    expect(feed(q, 40, 10, true)).toBe(0);
  });
});
