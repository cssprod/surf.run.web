import { expect, it, vi } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { compileLevel, createState, EV, STOCK } from '@sim';
import { Fx } from '../src/app/fx';

vi.mock('../src/track', () => ({ track: vi.fn() }));
vi.mock('../src/haptics', () => ({ vibrate: vi.fn() }));
vi.mock('../src/app/toasts', () => ({ PRIO: { trick: 4 } }));

it.each([
  [1, 'Clean 360', 'clean', 'Clean 360'],
  [2, '360', 'trick', '360'],
  [3, 'Clean 360', 'combo', '×2 · Clean 360'],
  [9, '360', 'combo', '×5 · 360'],
  [10, 'Clean 360', 'clean', 'Clean 360'],
] as const)('plays one cue for combo %i', (combo, label, cue, caption) => {
  const play = vi.fn(), show = vi.fn();
  const fx = new Fx({ play } as never, { show } as never, {} as never, {} as HTMLElement);
  const c = compileLevel(ALL_LEVELS[0]!, STOCK);
  const st = createState(c, STOCK);
  Object.assign(st, { ev: EV.LAND, lastLabel: label, lastTrick: 300, combo });
  fx.tick(st, c, STOCK, 0, { board: 'stock', trickLevel: 1, grabIndex: 0, kit: [], seed: 1 });
  expect(play).toHaveBeenCalledTimes(1);
  expect(play.mock.calls[0]![0]).toBe(cue);
  expect(show).toHaveBeenCalledWith(0, '+300', caption, 4);
});
