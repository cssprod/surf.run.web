// Today: the gift card (one step per day the game is opened, never reset),
// the three missions of the local day (with the one free swap), and the Daily
// Challenge card with its fixed kit, medal targets and today's best.
import {
  achievementList, allTricks, grabIndex, playerLevel, setGrab, challengeState, claimGift, dailyKit, giftState, isUnlocked, missionText, openDay, swapMission,
} from '@meta/index';
import economy from '../../../../meta/data/economy.json';
import { track } from '../../track';
import { btn, esc, icon } from '../../ui';
import { register } from '../router';
import { app, deviceNow } from '../state';
import { controlNames, fmt, titleBar } from './common';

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
          ${canSwap ? `<small class="num">${fmt(m.have)}/${fmt(m.goal)}</small>` : ''}
          <span class="meter thin"><i style="width:${pct}%"></i></span></span>
        ${m.done ? '<span class="tag green">Done</span>' : canSwap ? btn(`swap:${i}`, 'Swap', { cls: 'sm quiet' }) : `<span class="small num">${fmt(m.have)}/${fmt(m.goal)}</span>`}</div>`;
    }).join('') || '<p class="sub">Play a run to get today\'s missions.</p>';
    const milestones = achievementList(save)
      .filter(({ def }) => ['tricks', 'stars', 'loops'].includes(def.id))
      .map(({ def, tier, value, next }) => `<div class="li"><span class="grow"><b>${esc(def.name)}</b>
        <span class="small">${esc(def.desc)} · Tier ${tier}/${def.tiers.length}</span></span>
        <b class="num">${fmt(value)}${next === null ? ' ✓' : ' / ' + fmt(next)}</b></div>`).join('');
    const ch = challengeState(save, days.utc);
    const kit = dailyKit();
    const open = isUnlocked(save, 'daily');
    return {
      html: `${titleBar('Today')}
        <div class="panel"><h3 class="out">Daily gift</h3><div class="giftcard">${gift}</div>
          ${g.claimable ? btn('claim', 'Claim', { cls: 'go', icon: 'gift' }) : '<p class="small">Come back tomorrow for the next gift.</p>'}</div>
        <div class="panel"><h3 class="out">Missions · ${save.daily.missions.filter(m => m.done).length}/${save.daily.missions.length}</h3>
          ${save.daily.swapped ? '' : '<p class="small">One free mission swap each day.</p>'}<div class="missions">${missions}</div></div>
        <div class="panel"><h3 class="out">Daily Challenge</h3>
          <p class="sub">Everyone rides the same course today with the same kit: ${esc(kit.board.name)}, ${esc(kit.tricks.join(', '))}, no revive.</p>
          <p class="num">Today's best ${fmt(ch.best)} m · ${MEDALS[ch.medal]}</p>
          <p class="small">${ch.next === null ? 'Gold earned!' : fmt(ch.next - ch.best) + ' m beyond your best for the next medal.'}</p>
          <p class="small">Medals at ${MEDAL_AT.map((d) => `${fmt(d)} m`).join(' / ')}</p>
          ${open ? btn('daily', 'Ride the Daily', { cls: 'primary', icon: 'play' }) : '<p class="small">Play any run to open it.</p>'}</div>
        <div class="panel"><h3 class="out">Mastery</h3>${milestones}
          ${btn('book', 'Trick Book')}
          ${btn('campaign', 'Replay levels for stars', { cls: 'quiet' })}</div>`,
      acts: {
        back: () => app.router.show('home'),
        book: () => app.router.show('book'),
        campaign: () => app.router.show('levels'),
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

register('book', {
  layer: 'menu',
  music: 'menu',
  render() {
    const s = app.store.save;
    const level = playerLevel(s.xp);
    const n = controlNames(deviceNow());
    const tricks = allTricks();
    const selected = grabIndex(s);
    const rows = tricks.map(t => {
      const locked = t.level > level;
      const input = t.kind === 'spin' ? n.spin : t.kind === 'grab' ? n.grab : t.name === 'Front Flip' ? n.front : n.back;
      const action = locked ? `Level ${t.level}` : !t.grab ? '' : selected === t.grab && s.grab
        ? 'Equipped' : btn(`grab:${t.grab}`, 'Equip', { cls: 'sm' });
      return `<div class="li"><span class="grow"><b>${esc(t.name)}</b>
        <span class="small">${esc(input)}</span></span>${action}</div>`;
    }).join('');
    const grab = tricks.find(t => t.grab === selected);
    return {
      html: `${titleBar('Trick Book', false)}
        <div class="panel"><h3 class="out">${tricks.filter(t => t.level <= level).length}/${tricks.length} unlocked</h3>
          <p class="sub">Best trick · ${fmt(Math.round(s.stats.bestTrick ?? 0))} points</p>
          <p class="small">Use these controls in the air. Release flips before landing. The Daily Challenge uses a fixed kit.</p>
          <p class="note">Grab · ${esc(grab?.name ?? 'None')}${s.grab ? '' : ' (auto)'}</p>
          ${s.grab ? btn('grab:0', 'Use highest unlocked grab', { cls: 'sm' }) : ''}</div>
        <div class="panel">${rows}</div>`,
      acts: {
        back: () => app.router.show('today'),
        grab: v => {
          const result = setGrab(app.store.save, Number(v));
          if (result.ok) { app.store.set(result.save); app.router.refresh(); }
        },
      },
    };
  },
});
