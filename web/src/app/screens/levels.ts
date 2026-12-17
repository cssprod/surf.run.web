// Challenges (the level select; Endless is Play on Home): the biome cards in their theme colours with lock or the three
// stars (Flag, Trophy, Gems), best score (or "Old best"), the gem slots and
// what opens a locked one; then Endless, the weekly wave and the Daily
// Challenge, open after the first run of any result (isUnlocked).
import {
  CAMPAIGN_IDS, challengeState, dailyKit, isUnlocked, levelCard, upgradeLevel, setHeadStart,
} from '@meta/index';
import { UPGRADES } from '@sim';
import { esc, icon, stars } from '../../ui';
import { register } from '../router';
import { parOf } from '../runplan';
import { app } from '../state';
import { fmt, themeVars, titleBar } from './common';

/** What opens a locked level. */
function lockReason(id: string): string {
  const i = CAMPAIGN_IDS.indexOf(id);
  if (i > 0) return `Finish ${app.levels[i - 1]?.name ?? 'the level before'}`;
  return 'Finish the campaign';
}

register('levels', {
  layer: 'menu',
  music: 'menu',
  render() {
    app.phase = 'menu';
    const s = app.store.save;
    const acts: Record<string, (v?: string) => void> = { back: () => app.router.show('home') };
    const cards = app.levels.map((l, i) => {
      if (l.kind === 'custom') {
        acts[`lvl${i}`] = () => app.run.start('custom', l);
        return `<button class="card level" data-act="lvl${i}" style="${themeVars(app.levels[0]!.name)}">
          <span class="thumb">${icon('edit', 'lg')}</span>
          <span class="body"><b>${esc(l.name)}</b><span class="small">Practice, pays nothing</span></span></button>`;
      }
      const c = levelCard(s, l.id, parOf(l.id));
      acts[`lvl${i}`] = () => app.run.start('level', l);
      const best = c.bestScore > 0 ? `Best ${fmt(c.bestScore)}` : c.oldBest !== undefined ? `Old best ${fmt(c.oldBest)}` : 'New';
      const gems = c.gemSlots.map((on) => `<i class="${on ? 'on' : ''}"></i>`).join('');
      return `<button class="card level" data-act="lvl${i}" ${c.unlocked ? '' : 'disabled'} style="${themeVars(l.name)}">
        <span class="thumb">${c.unlocked ? stars(c.starBits, 3, 'card') : icon('lock', 'lg')}</span>
        <span class="body"><b>${esc(l.name)}</b>
          ${c.unlocked ? `<span class="num">${best}</span><span class="gemslots" aria-label="${c.gemsFound} of ${c.gemsOf} gems">${gems}</span>`
            : `<span class="small">${esc(lockReason(l.id))}</span>`}
        </span></button>`;
    }).join('');

    const open = isUnlocked(s, 'endless');
    const dailyOpen = isUnlocked(s, 'daily');
    const days = app.days();
    const ch = challengeState(s, days.utc);
    const hs = upgradeLevel(s, 'up.headstart');
    const endlessBest = s.best.endless;
    const lockNote = '<span class="small">Play any run to open</span>';
    acts.endless = () => app.run.start('endless');
    acts.weekly = () => app.run.start('weekly');
    acts.daily = () => app.run.start('daily');
    acts.headstart = () => { app.store.set(setHeadStart(app.store.save, !app.store.save.headStartOn)); app.router.refresh(); };
    const medals = ['none', 'bronze', 'silver', 'gold'];
    const kit = dailyKit();
    const more = `
      <button class="card level wide" data-act="endless" ${open ? '' : 'disabled'} style="${themeVars(app.levels[0]!.name)}">
        <span class="thumb">${icon(open ? 'endless' : 'lock', 'lg')}</span>
        <span class="body"><b>Endless</b>${open ? `<span class="num">${endlessBest ? `Best ${fmt(endlessBest.score)} · ${fmt(endlessBest.dist)} m` : 'New'}</span>` : lockNote}</span></button>
      <button class="card level wide" data-act="weekly" ${open ? '' : 'disabled'} style="${themeVars('Hurricane Alley')}">
        <span class="thumb">${icon(open ? 'ranks' : 'lock', 'lg')}</span>
        <span class="body"><b>Weekly Wave</b>${open ? '<span class="small">One course for everyone this week</span>' : lockNote}</span></button>
      <button class="card level wide" data-act="daily" ${dailyOpen ? '' : 'disabled'} style="${themeVars('Bioluminescent Night')}">
        <span class="thumb">${icon(dailyOpen ? 'today' : 'lock', 'lg')}</span>
        <span class="body"><b>Daily Challenge</b>${dailyOpen
          ? `<span class="num">Today ${fmt(ch.best)} m · ${medals[ch.medal]} medal</span>
             <span class="small">${ch.next !== null ? `Next medal at ${fmt(ch.next)} m` : 'Gold!'} · ${esc(kit.board.name)}, ${esc(kit.tricks.join(', '))}, no revive</span>`
          : lockNote}</span></button>`;
    const hsDist = UPGRADES.find((u) => u.id === 'up.headstart')?.keys.startDist?.[hs - 1] ?? 0;
    const headStart = hs > 0 && open
      ? `<label class="stat panelrow">Head Start in Endless: ${hsDist / 1000} km <input id="hs" class="switch" type="checkbox" ${s.headStartOn ? 'checked' : ''}></label>`
      : '';
    return {
      html: `${titleBar('Challenges')}<div class="cards">${cards}</div>
        <h3 class="out section">Endless runs</h3><div class="cards">${more}</div>${headStart}`,
      acts,
      mount: (root) => {
        root.querySelector<HTMLInputElement>('#hs')?.addEventListener('change', () => acts.headstart!());
      },
    };
  },
});
