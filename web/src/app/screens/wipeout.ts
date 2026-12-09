// Wipeout (over the frozen run): the cause with its icon and one tip, Retry
// as the main button, and beside it "Keep riding" (Free or the gem price)
// only when a revive is offered: once per run, never in the Daily Challenge,
// never when it cannot be paid, and never with a timer.
import type { Cause } from '@sim';
import { btn, esc, icon, type IconName } from '../../ui';
import { register } from '../router';
import { app, deviceNow } from '../state';
import { controlNames } from './common';

const CAUSES: Record<string, { title: string; icon: IconName; tip: (jump: string, crouch: string) => string }> = {
  rock: { title: 'Hit a rock', icon: 'rock', tip: (j) => `Jump rocks (${j.toLowerCase()}), or steer round them.` },
  coral: { title: 'Hit a buoy', icon: 'coral', tip: () => 'Buoys are too tall to hop: steer round them, or clear them from a ramp.' },
  ice: { title: 'Hit the ice', icon: 'ice', tip: (j) => `Ice drifts down the wall. Jump it (${j.toLowerCase()}).` },
  crash: { title: 'Crashed into a surfer', icon: 'surfer', tip: () => 'Surfers cross the wave: pass behind, or charge a full jump over them.' },
  shark: { title: 'Shark!', icon: 'jetski', tip: (_j, c) => `When DUCK! shows: ${c.replace(/ \(.*\)$/, '').toLowerCase()} to duck, or move away.` },
  closeout: { title: 'Closed out', icon: 'closeout', tip: () => 'LOOP IT! means ride all the way round before the exit.' },
  foam: { title: 'Caught by the foam', icon: 'foam', tip: () => 'After a stumble, stay clean until the foam bar runs out.' },
};

register('wipeout', {
  layer: 'run',
  music: 'results',
  render() {
    const run = app.run;
    const cause = (run.state.cause || 'crash') as Exclude<Cause, ''>;
    const info = CAUSES[cause] ?? CAUSES.crash!;
    const n = controlNames(deviceNow());
    const offer = run.reviveOffer();
    const keep = offer.offer
      ? btn('revive', offer.free ? 'Keep riding <small>Free</small>' : `Keep riding <small>${offer.gems} gems</small>`, { cls: 'go', icon: 'play' })
      : '';
    return {
      frame: 'boxed',
      html: `<h2 class="ribbon">Wipeout!</h2>
        <div class="cause">${icon(info.icon, 'lg')}<b class="out">${esc(info.title)}</b></div>
        <p class="sub">${esc(info.tip(n.jump, n.crouch))}</p>
        <div class="col">${btn('retry', 'Retry', { cls: 'primary big', icon: 'replay' })}${keep}
          <div class="row2">${btn('results', 'Results', { cls: 'sm' })}${btn('menu', 'Menu', { cls: 'sm quiet', icon: 'home' })}</div></div>`,
      acts: {
        retry: () => void run.finish('retry'),
        revive: () => { if (!run.revive()) app.router.refresh(); },
        results: () => void run.finish('results'),
        menu: () => void run.finish('menu'),
      },
    };
  },
});
