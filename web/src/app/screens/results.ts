// Results: stars popping in with their criteria, the score counting up, new
// best and board rank, coins and gems paid, the XP bar with any level-up and
// trick unlock, missions finished, newly opened modes, and one next-goal line;
// Next level or Retry, Shop, Menu. Reads app.summary and app.report (settleRun).
import { STAR, allTricks, levelCard, missionDef, missionText, playerLevel, titleFor, xpForLevel } from '@meta/index';
import { TRICKS } from '@sim';
import { btn, countUp, esc, icon, money, stars } from '../../ui';
import { hasScreen, register } from '../router';
import { parOf } from '../runplan';
import { app, deviceNow } from '../state';
import { controlNames, fmt } from './common';

const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];

/** How to do a trick on the device in use. */
function trickHow(name: string): string {
  const n = controlNames(deviceNow());
  const t = allTricks().find((x) => x.name === name);
  if (!t) return '';
  if (t.kind === 'spin') return `In the air: ${n.spin}`;
  if (t.kind === 'flip') return `In the air: ${name === 'Front Flip' ? n.front : n.back}. Land it!`;
  return `In the air: ${n.grab} (equip it in the Trick Book)`;
}

register('results', {
  layer: 'menu',
  music: 'results',
  render() {
    app.phase = 'over';
    const s = app.summary!;
    const r = app.report!;
    const run = app.run;
    const save = app.store.save;
    const plan = run.plan;
    const reduce = save.settings.reduceMotion;
    const title = s.finished ? (s.mode === 'level' || s.mode === 'custom' ? 'Level complete!' : 'Finished!')
      : s.mode === 'level' || s.mode === 'custom' ? 'Wiped out' : 'Run over';

    // stars (levels): every star the level has, the new ones popping
    let starHtml = '';
    if (s.mode === 'level') {
      const card = levelCard(save, s.level, parOf(s.level));
      const par = card.par;
      const crit = [
        `${icon('flag')}<span>Finish</span>`,
        `${icon('trophy')}<span>${par > 0 ? `Score ${fmt(par)}` : 'Score par'}</span>`,
        `${icon('gem')}<span>Gems ${card.gemsFound}/${card.gemsOf}</span>`,
      ];
      const bits = [STAR.flag, STAR.trophy, STAR.gems];
      starHtml = `<div class="starrow">${bits.map((b, i) =>
        `<div class="crit ${card.starBits & b ? 'on' : ''} ${r.stars & b ? 'new' : ''}">${stars(card.starBits & b ? 1 : 0, 1, 'lg')}${crit[i]}</div>`).join('')}</div>`;
    }

    const best = s.mode === 'level' ? save.best[s.level] : s.mode === 'endless' ? save.best.endless : undefined;
    const lines: string[] = [];
    if (best) lines.push(`<p class="sub">Personal best · ${fmt(best.score)}</p>`);
    if (!r.paid) lines.push('<p class="sub">Practice level: no coins, stars or XP.</p>');
    if (r.newBestScore && r.paid) lines.push(`<p class="note">New best!${app.rank ? ` <small>${app.rank > 0 ? `#${app.rank} on the board` : ''}</small>` : ''}</p>`);
    else if (app.rank > 0) lines.push(`<p class="sub">#${app.rank} on the board</p>`);
    if (r.medal) lines.push(`<p class="note">${MEDALS[r.medal.medal]} medal!</p>`);
    if (r.unlocked.includes('endless')) lines.push('<p class="note">Endless and the Daily Challenge are open!</p>');
    for (const id of r.unlocked) {
      const l = app.levels.find((x) => x.id === id);
      if (l) lines.push(`<p class="note">New level: ${esc(l.name)}</p>`);
    }

    // XP bar and level-ups
    let xpHtml = '';
    if (r.paid) {
      const lvl = playerLevel(save.xp);
      const a = xpForLevel(lvl), b = xpForLevel(lvl + 1);
      const pct = Math.max(0, Math.min(100, (100 * (save.xp - a)) / Math.max(1, b - a)));
      xpHtml = `<div class="xprow"><span class="lvl out">Lv ${lvl}</span><span class="meter xp"><i style="width:${pct}%"></i></span><span class="small">+${fmt(r.xp)} XP</span></div>`;
      for (const u of r.levelUps) {
        xpHtml += `<div class="card levelup"><b class="out">Level ${u.level}!${u.title ? ` ${esc(u.title)}` : ''}</b>
          <span>${u.coins ? money('coin', `+${fmt(u.coins)}`) : ''}${u.gems ? money('gem', `+${u.gems}`) : ''}</span></div>`;
      }
      for (const name of r.tricksUnlocked) {
        xpHtml += `<div class="card levelup trick"><b class="out">New trick: ${esc(name)}</b><small>${esc(trickHow(name))}</small></div>`;
      }
    }

    // missions: the ones finished by this run, then today's progress
    let missions = '';
    if (r.paid) {
      const done = new Set(r.missions.map((m) => m.id));
      missions = save.daily.missions.map((m) => {
        const def = missionDef(m.id);
        const pct = Math.min(100, (100 * m.have) / Math.max(1, m.goal));
        return `<div class="li mission ${m.done ? 'done' : ''} ${done.has(m.id) ? 'new' : ''}">${icon(m.done ? 'check' : 'star')}
          <span class="grow"><span>${esc(def ? missionText(m) : m.id)}</span><span class="meter thin"><i style="width:${pct}%"></i></span></span>
          ${done.has(m.id) ? money('coin', '+' + r.missions.find((x) => x.id === m.id)!.coins) : `<span class="small num">${fmt(m.have)}/${fmt(m.goal)}</span>`}</div>`;
      }).join('');
      if (r.missionBonus) missions += '<p class="note">All three missions done!</p>';
    }

    const next = s.finished ? run.nextLevel() : null;
    const acts: Record<string, () => void> = {
      retry: () => app.run.start(plan.kind, plan.level),
      menu: () => app.router.show('home'),
      shop: () => app.router.show('shop'),
      back: () => app.router.show('home'),
    };
    if (next) acts.next = () => app.run.start('level', next);
    const nextPreview = next ? `<div class="panel next-level"><span class="small">CAMPAIGN CONTINUES</span><b class="out">Up next: ${esc(next.name)}</b><p class="small">Your progress is saved. Continue straight into the next wave, or replay this level.</p></div>` : '';
    const buttons = (next ? btn('next', `Continue · ${next.name}`, { cls: 'primary big', icon: 'play' }) + btn('retry', 'Replay level', { icon: 'replay' })
      : btn('retry', 'Retry', { cls: 'primary big', icon: 'replay' })) +
      `<div class="row2">${hasScreen('shop') && r.paid ? btn('shop', 'Shop', { cls: 'sm', icon: 'shop' }) : ''}${btn('menu', 'Menu', { cls: 'sm quiet', icon: 'home' })}</div>`;

    const grabName = TRICKS.grabs[(plan.tuning.grabIndex | 0) - 1]?.name;
    return {
      frame: 'boxed',
      html: `<h2 class="ribbon">${title}</h2>
        ${starHtml}
        <div class="score"><small>Score</small><span id="r-score" class="num">0</span></div>
        <div class="row">${money('coin', `+${fmt(r.paid ? r.coins : s.coins)}`)}${r.gems > 0 ? money('gem', `+${r.gems}`) : ''}<span class="dist out num">${fmt(s.dist)} m</span></div>
        ${lines.join('')}
        <div class="col">${buttons}</div>
        <div class="run-stats panel">
          <span>Best combo <b>${s.bestCombo}</b></span>
          <span>Tricks <b>${s.tricks}</b></span>
          <span>Close calls <b>${s.nearMisses}</b></span>
          <span>Best trick <b>${fmt(Math.round(s.bestTrick))}</b></span>
        </div>
        ${s.tricks ? `<p class="sub">Clean trick landings · ${run.cleanTricks}/${s.tricks} (${Math.round(100 * run.cleanTricks / s.tricks)}%)</p>` : ''}
        ${xpHtml}
        ${missions ? `<div class="missions">${missions}</div>` : ''}
        ${r.nextGoal ? `<p class="goal">${icon('flag')}<span>${esc(r.nextGoal.text)}</span></p>` : ''}
        ${nextPreview}
        ${grabName && s.grabs > 0 ? `<p class="small">Grab: ${esc(grabName)} · ${esc(titleFor(playerLevel(save.xp)))}</p>` : ''}`,
      acts,
      mount: (root) => countUp(root.querySelector<HTMLElement>('#r-score')!, s.score, reduce, 900),
    };
  },
});
