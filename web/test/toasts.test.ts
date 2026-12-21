import { describe, expect, it } from 'vitest';
import { PRIO, Toasts } from '../src/app/toasts';

function toastElement(): HTMLElement {
  const classes = new Set<string>();
  return {
    className: '',
    innerHTML: '',
    classList: { toggle(name: string, on?: boolean) { if (on) classes.add(name); else classes.delete(name); } },
  } as unknown as HTMLElement;
}

describe('run toast priority', () => {
  it('keeps a trick landing visible over a biome transition', () => {
    const el = toastElement();
    const toasts = new Toasts(el);
    toasts.show(100, 'Coral Shallows', '', PRIO.biome, 'biome');
    toasts.show(120, '+1,250', 'Clean Backflip', PRIO.trick);
    expect(el.innerHTML).toContain('Clean Backflip');
    expect(el.innerHTML).toContain('+1,250');
  });

  it('does not let a later biome label replace an active trick reward', () => {
    const el = toastElement();
    const toasts = new Toasts(el);
    toasts.show(100, '+900', 'Clean Backside 360', PRIO.trick);
    toasts.show(120, 'Arctic Fjord', '', PRIO.biome, 'biome');
    expect(el.innerHTML).toContain('Clean Backside 360');
    expect(el.innerHTML).toContain('+900');
  });
});
