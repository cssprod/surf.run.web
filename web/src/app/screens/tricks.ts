// Trick Book (ART_DIRECTION "Trick Book"): the player's level and XP to the
// next, every trick with how to do it on the device in use and its unlock
// level, and the grab to equip. Auto (the default) always rides the best grab
// unlocked; equipping one keeps it (setGrab refuses a locked grab).
import { allTricks, grabIndex, playerLevel, setGrab, titleFor, xpForLevel } from '@meta/index';
import { TRICKS } from '@sim';
import { btn, esc, icon, type IconName } from '../../ui';
import { register } from '../router';
import { app, deviceNow } from '../state';
import { controlNames, fmt, titleBar } from './common';

const GRAB_ICONS: readonly IconName[] = ['railgrab', 'tailgrab', 'stalefish'];

/** Where the book goes back to (home, or the results it was opened from). */
let backTo = 'home';
export function openTrickBook(from: string): void {
  backTo = from;
  app.router.show('tricks');
}

register('tricks', {
  layer: 'menu',
  music: 'menu',
  render() {
    app.phase = 'menu';
    const save = app.store.save;
    const lvl = playerLevel(save.xp);
    const a = xpForLevel(lvl), b = xpForLevel(lvl + 1);
    const pct = Math.max(0, Math.min(100, (100 * (save.xp - a)) / Math.max(1, b - a)));
    const n = controlNames(deviceNow());
    const using = grabIndex(save);

    const moves = allTricks().filter((t) => t.kind !== 'grab').map((t) => {
      const open = t.level <= lvl;
      const score = t.kind === 'spin' ? TRICKS.spin.score : t.name === TRICKS.front.name ? TRICKS.front.score : TRICKS.flip.score;
      const how = t.kind === 'spin' ? `${n.spin}. Two turns make a 720.`
        : t.name === TRICKS.front.name ? `${n.front}. Finish the turn before you land.`
          : `${n.back}. Finish the turn before you land.`;
      return `<div class="li trick ${open ? '' : 'locked'}">${icon(open ? (t.kind === 'spin' ? 'spin' : 'flip') : 'lock')}
        <span class="grow"><b>${esc(t.name)}</b><span class="small">${open ? esc(how) : `Unlocks at level ${t.level}`}</span></span>
        <span class="small num">${fmt(score)} pts</span></div>`;
    }).join('');

    const auto = save.grab === 0;
    const grabs = TRICKS.grabs.map((g, i) => {
      const k = i + 1;
      const open = g.level <= lvl;
      const on = using === k;
      const action = !open ? `<span class="small">Level ${g.level}</span>`
        : on && !auto ? '<span class="small"><b>Equipped</b></span>'
          : on ? '<span class="small"><b>In use</b></span>'
            : btn(`grab:${k}`, 'Equip', { cls: 'sm' });
      return `<div class="li trick ${open ? '' : 'locked'} ${on ? 'me' : ''}">${icon(open ? GRAB_ICONS[i] ?? 'railgrab' : 'lock')}
        <span class="grow"><b>${esc(g.name)}</b><span class="small">score x${g.mult}</span></span>${action}</div>`;
    }).join('');

    return {
      html: `${titleBar('Trick Book', false)}
        <div class="panel tricks">
          <div class="xprow"><span class="lvl out">Lv ${lvl}</span><span class="meter xp"><i style="width:${pct}%"></i></span>
            <span class="small">${fmt(b - save.xp)} XP to level ${lvl + 1}</span></div>
          ${titleFor(lvl) ? `<p class="small">${esc(titleFor(lvl))}</p>` : ''}
          <h3 class="out">Spins and flips</h3>${moves}
          <h3 class="out">Grabs</h3>
          <p class="small">In the air: ${esc(n.grab)}. A grab multiplies the trick it is part of.</p>
          <div class="li trick ${auto ? 'me' : ''}">${icon('star')}<span class="grow"><b>Auto</b><span class="small">Always your best grab unlocked</span></span>
            ${auto ? '<span class="small"><b>Equipped</b></span>' : btn('grab:0', 'Equip', { cls: 'sm' })}</div>
          ${grabs}
        </div>`,
      acts: {
        back: () => app.router.show(backTo),
        grab: (v) => {
          const r = setGrab(app.store.save, Number(v));
          if (r.ok) app.store.set(r.save);
          app.router.refresh();
        },
      },
    };
  },
});
