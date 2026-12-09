// Today: the gift card (one step per day the game is opened, never reset),
// the three missions of the local day (with the one free swap), and the Daily
// Challenge card with its fixed kit, medal targets and today's best.
import {
  challengeState, claimGift, dailyKit, giftState, isUnlocked, missionText, openDay, swapMission,
} from '@meta/index';
import economy from '../../../../meta/data/economy.json';
import { track } from '../../track';
import { btn, esc, icon } from '../../ui';
import { register } from '../router';
import { app } from '../state';
import { fmt, titleBar } from './common';

const MEDALS = ['No medal yet', 'Bronze', 'Silver', 'Gold'];
/** Medal distances of the Daily Challenge (meta/data/economy.json). */
const MEDAL_AT: readonly number[] = economy.challenge.medalDist;

register('today', {
  layer: 'menu',
  music: 'menu',
  render() {
    app.phase = 'menu';
    const days = app.days();
    // a new local day deals missions before they are shown
    const opened = openDay(app.store.save, days.local);
    if (opened.newDay) app.store.set(opened.save);
    const save = app.store.save;
    const g = giftState(save, days.local);
    const gift = g.card.map((r, i) => {
      const cls = i < g.step ? 'got' : i === g.step ? (g.claimable ? 'now' : 'next') : '';
      return `<div class="giftday ${cls}"><small>Day ${i + 1}</small>${r.gems ? `<i class="gem"></i><b>${r.gems}</b>` : `<i class="coin"></i><b>${fmt(r.coins)}</b>`}</div>`;
    }).join('');
    const missions = save.daily.missions.map((m, i) => {
      const pct = Math.min(100, (100 * m.have) / Math.max(1, m.goal));
      const canSwap = !save.daily.swapped && !m.done && !m.carried;
      return `<div class="li mission ${m.done ? 'done' : ''}">${icon(m.done ? 'check' : 'star')}
        <span class="grow"><span>${esc(missionText(m))}${m.carried ? ' <small>(from yesterday)</small>' : ''}</span>
          <span class="meter thin"><i style="width:${pct}%"></i></span></span>
        ${m.done ? '<span class="tag green">Done</span>' : canSwap ? btn(`swap:${i}`, 'Swap', { cls: 'sm quiet' }) : `<span class="small num">${fmt(m.have)}/${fmt(m.goal)}</span>`}</div>`;
    }).join('') || '<p class="sub">Play a run to get today\'s missions.</p>';
    const ch = challengeState(save, days.utc);
    const kit = dailyKit();
    const open = isUnlocked(save, 'daily');
    return {
      html: `${titleBar('Today')}
        <div class="panel"><h3 class="out">Daily gift</h3><div class="giftcard">${gift}</div>
          ${g.claimable ? btn('claim', 'Claim', { cls: 'go', icon: 'gift' }) : '<p class="small">Come back tomorrow for the next gift.</p>'}</div>
        <div class="panel"><h3 class="out">Missions</h3><div class="missions">${missions}</div></div>
        <div class="panel"><h3 class="out">Daily Challenge</h3>
          <p class="sub">Everyone rides the same course today with the same kit: ${esc(kit.board.name)}, ${esc(kit.tricks.join(', '))}, no revive.</p>
          <p class="num">Today's best ${fmt(ch.best)} m · ${MEDALS[ch.medal]}</p>
          <p class="small">Medals at ${MEDAL_AT.map((d) => `${fmt(d)} m`).join(' / ')}</p>
          ${open ? btn('daily', 'Ride the Daily', { cls: 'primary', icon: 'play' }) : '<p class="small">Play any run to open it.</p>'}</div>`,
      acts: {
        back: () => app.router.show('home'),
        claim: () => {
          const r = claimGift(app.store.save, app.days().local);
          if (!r.ok) return;
          app.store.set(r.save);
          app.audio.play('reward');
          track('daily_claim', { coins: r.reward.coins, gems: r.reward.gems });
          app.notice(`Gift: ${r.reward.gems ? `${r.reward.gems} gems` : `${r.reward.coins} coins`}`);
          app.router.refresh();
        },
        swap: (v) => {
          const r = swapMission(app.store.save, Number(v), app.days().local);
          if (r.ok) { app.store.set(r.save); app.router.refresh(); }
        },
        daily: () => app.run.start('daily'),
      },
    };
  },
});
