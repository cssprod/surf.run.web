// Home: the owner's painted picture with the logo, wallet and settings on top,
// the big Play pill and the dock (ART_DIRECTION
// "Loading screen and main menu"). Dock entries appear only for screens that
// exist in the registry. A save from a newer build asks first. Play is
// Endless, the main run; the very first run (Endless still locked) is the
// first level, which teaches the controls. The levels are "Challenges".
import { giftState, isUnlocked } from '@meta/index';
import { CAMPAIGN } from '../../../../levels/index';
import { btn, esc, icon, type IconName } from '../../ui';
import { hasScreen, register } from '../router';
import { app } from '../state';
import { openTrickBook } from './tricks';

let newerAsked = false;

/** The campaign level Play starts: the first open one not finished yet (else the first). */
export function nextCampaignIndex(): number {
  const s = app.store.save;
  const i = CAMPAIGN.findIndex((l) => isUnlocked(s, l.id) && !s.best[l.id]?.done);
  return Math.max(0, i);
}

register('home', {
  layer: 'home',
  music: 'menu',
  render() {
    app.phase = 'menu';
    const s = app.store.save;
    const next = app.levels[nextCampaignIndex()]!;
    const endlessOpen = isUnlocked(s, 'endless');
    const best = s.best.endless;
    const note = !endlessOpen ? `${next.name} · learn to ride`
      : best ? `Endless · best ${best.dist.toLocaleString('en-US')} m` : 'Endless';
    const local = app.days().local;
    const dock = (act: string, label: string, ic: IconName, off = false, dot = false): string =>
      `<button data-act="${act}" ${off ? 'disabled' : ''}>${icon(ic)}<span>${label}</span>${dot ? '<i class="dot"></i>' : ''}</button>`;
    const entries = [
      dock('levels', 'Challenges', 'levels'),
      hasScreen('today') ? dock('today', 'Today', 'today', false, giftState(s, local).claimable) : '',
      hasScreen('shop') ? dock('shop', 'Shop', 'shop') : '',
      hasScreen('ranks') ? dock('ranks', 'Ranks', 'ranks') : '',
    ].join('');
    const ask = app.store.newer && !newerAsked;
    return {
      frame: 'full',
      html: `<div class="home">
        <div class="homebar"><span class="group"><span class="cur"><i class="coin"></i><b class="num">${s.coins.toLocaleString('en-US')}</b></span>
          <span class="cur"><i class="gem"></i><b class="num">${s.gems.toLocaleString('en-US')}</b></span></span>
          <span class="group">${hasScreen('tricks') ? `<button class="roundbtn blue sm" data-act="tricks" aria-label="Trick Book">${icon('book')}</button>` : ''}
          <button class="roundbtn blue sm" data-act="settings" aria-label="Settings">${icon('settings')}</button></span></div>
        <img class="emblem" src="./art/logo-sm.webp" width="760" height="750" alt="Surf Run" />
        <div class="spacer"></div>
        <div class="homeplay">${btn('play', 'Play', { cls: 'primary big wide', icon: 'play' })}
          <span class="note out">${esc(note)}</span></div>
        <nav class="dock">${entries}</nav>
        ${ask ? `<div class="scrim"></div><div class="modal panel"><h2 class="out">Newer save found</h2>
          <p class="sub">This save is from a newer version of the game. Keep it (play without saving), or start fresh?</p>
          <div class="col">${btn('keepnewer', 'Keep it', { cls: 'primary' })}${btn('fresh', 'Start fresh', { cls: 'danger' })}</div></div>` : ''}
      </div>`,
      acts: {
        play: () => (endlessOpen ? app.run.start('endless') : app.run.start('level', next)),
        levels: () => app.router.show('levels'),
        today: () => app.router.show('today'),
        shop: () => app.router.show('shop'),
        ranks: () => app.router.show('ranks'),
        settings: () => app.router.show('settings', { back: 'home' }),
        tricks: () => openTrickBook('home'),
        keepnewer: () => { newerAsked = true; app.router.refresh(); },
        fresh: () => { newerAsked = true; app.store.startFresh(); app.router.refresh(); },
      },
    };
  },
});
