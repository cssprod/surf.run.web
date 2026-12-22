// Home: the owner's painted picture with the logo, wallet and settings on top,
// the big Play pill naming the next level, and the dock (ART_DIRECTION
// "Loading screen and main menu"). Dock entries appear only for screens that
// exist in the registry. A save from a newer build asks first.
import { giftState, isUnlocked } from '@meta/index';
import { CAMPAIGN } from '../../../../levels/index';
import { btn, esc, icon, type IconName } from '../../ui';
import { hasScreen, register } from '../router';
import { promptText } from '../prompts';
import { app, deviceNow } from '../state';
import { track } from '../../track';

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
    track('home_shown');
    app.phase = 'menu';
    const s = app.store.save;
    const next = app.levels[nextCampaignIndex()]!;
    const campaignComplete = CAMPAIGN.every((level) => s.best[level.id]?.done);
    const playLabel = campaignComplete ? 'Play again' : CAMPAIGN.some(l => s.best[l.id]?.done) ? 'Continue' : 'Play';
    const endlessOpen = isUnlocked(s, 'endless');
    const local = app.days().local;
    const missionDone = s.daily.missions.filter((mission) => mission.done).length;
    const missionTotal = s.daily.missions.length;
    const dock = (act: string, label: string, ic: IconName, off = false, dot = false): string =>
      `<button data-act="${act}" ${act === 'today' ? `aria-label="Daily missions, ${missionDone} of ${missionTotal} complete"` : ''} ${off ? 'disabled' : ''}>${icon(ic)}<span>${label}</span>${dot ? '<i class="dot"></i>' : ''}</button>`;
    const entries = [
      dock('levels', 'Levels', 'levels'),
      dock('endless', 'Endless', endlessOpen ? 'endless' : 'lock', !endlessOpen),
      hasScreen('today') ? dock('today', `Daily ${missionDone}/${missionTotal}`, 'today', false, giftState(s, local).claimable) : '',
      hasScreen('shop') ? dock('shop', 'Shop', 'shop') : '',
      hasScreen('ranks') ? dock('ranks', 'Ranks', 'ranks') : '',
    ].join('');
    const ask = app.store.newer && !newerAsked;
    return {
      frame: 'full',
      html: `<div class="home">
        <div class="homebar"><span class="group"><span class="cur"><i class="coin"></i><b class="num">${s.coins.toLocaleString('en-US')}</b></span>
          <span class="cur"><i class="gem"></i><b class="num">${s.gems.toLocaleString('en-US')}</b></span></span>
          <button class="roundbtn blue sm" data-act="settings" aria-label="Settings">${icon('settings')}</button></div>
        <img class="emblem" src="./art/logo-sm.webp" width="760" height="750" alt="Surf Run" />
        <div class="spacer"></div>
        <div class="homeplay">${btn('play', playLabel, { cls: 'primary big wide', icon: 'play' })}
          <span class="note out">${esc(next.name)}</span>
          <span class="homehint">${esc(promptText('carve', deviceNow()))}</span></div>
        <nav class="dock">${entries}</nav>
        ${ask ? `<div class="scrim"></div><div class="modal panel"><h2 class="out">Newer save found</h2>
          <p class="sub">This save is from a newer version of the game. Keep it (play without saving), or start fresh?</p>
          <div class="col">${btn('keepnewer', 'Keep it', { cls: 'primary' })}${btn('fresh', 'Start fresh', { cls: 'danger' })}</div></div>` : ''}
      </div>`,
      acts: {
        play: () => { track('first_home_action', { action: 'play' }); app.run.start('level', next) },
        levels: () => { track('first_home_action', { action: 'levels' }); app.router.show('levels') },
        endless: () => { track('first_home_action', { action: 'endless' }); app.run.start('endless') },
        today: () => { track('first_home_action', { action: 'today' }); app.router.show('today') },
        shop: () => { track('first_home_action', { action: 'shop' }); app.router.show('shop') },
        ranks: () => { track('first_home_action', { action: 'ranks' }); app.router.show('ranks') },
        settings: () => { track('first_home_action', { action: 'settings' }); app.router.show('settings', { back: 'home' }) },
        keepnewer: () => { newerAsked = true; app.router.refresh(); },
        fresh: () => { newerAsked = true; app.store.startFresh(); app.router.refresh(); },
      },
    };
  },
});
