// Ranks: the local boards (this device's best runs) with computer rivals that
// are always labelled as such (real bot runs from meta/data/rivals.json; the
// table may be an empty placeholder, then only the player's runs show).
// Online ranks stay off (no shared database in this build).
import {
  ENDLESS_BOARD, cpuLabel, dailyBoard, isoWeek, levelBoard, weeklyBoard, type Entry,
} from '@meta/index';
import { esc, icon } from '../../ui';
import { register } from '../router';
import { app } from '../state';
import { fmt, titleBar } from './common';

/** UI-only: rows shown per board. */
const ROWS = 10;
let board = '';

function boards(): [string, string][] {
  const days = app.days();
  return [
    ...app.levels.filter((l) => l.kind === 'level').map((l): [string, string] => [levelBoard(l.id), l.name]),
    [ENDLESS_BOARD, 'Endless'],
    [weeklyBoard(isoWeek(days.utc)), 'Weekly Wave'],
    [dailyBoard(days.utc), 'Daily Challenge'],
  ];
}

function row(key: string, e: Entry, i: number, me: string): string {
  const daily = key.startsWith('daily:');
  return `<div class="li ${e.pid === me && !e.cpu ? 'me' : ''}"><span class="rank">${i + 1}</span>
    <span class="grow"><b>${esc(e.name)}${e.pid === me && !e.cpu ? ' · You' : ''}</b>${e.cpu ? `<span class="tag cpu">${esc(cpuLabel(key))}</span>` : ''}
      <span class="small">${esc(e.surfboard)}${e.revived ? ' · revived' : ''}</span></span>
    <b class="num">${daily ? `${fmt(e.dist)} m` : fmt(e.score)}</b></div>`;
}

register('ranks', {
  layer: 'menu',
  music: 'menu',
  render() {
    app.phase = 'menu';
    const list = boards();
    if (!list.some(([k]) => k === board)) board = list[0]![0];
    return {
      html: `${titleBar('Ranks', false)}
        <div class="panel rank-intro">
          <div class="row"><b>Local leaderboards</b><span class="tag cpu">THIS DEVICE</span></div>
          <p class="small">${board.startsWith('daily:') ? 'Longest distance wins.' : 'Highest score wins.'} Compare your best run with CPU rivals on this device.</p>
        </div>
        <div class="seg boards" role="group" aria-label="Choose leaderboard">${list.map(([k, n]) => `<button data-act="board:${k}" aria-pressed="${k === board}">${esc(n)}</button>`).join('')}</div>
        <div class="panel ranks"><div id="rows"><p class="small">Loading…</p></div></div>
        <p class="small">${icon('ranks')} Score boards rank by score; Daily Challenge ranks by distance. CPU entries are fixed bot runs, not live players.</p>`,
      acts: {
        back: () => app.router.show('home'),
        board: (v) => { board = v!; app.router.refresh(); },
      },
      mount: (root) => {
        const key = board;
        const me = app.store.save.profile.pid;
        app.provider.top(key, ROWS).then((rows) => {
          const el = root.querySelector('#rows');
          if (!el || board !== key) return;
          el.innerHTML = rows.length ? rows.map((e, i) => row(key, e, i, me)).join('')
            : '<p class="sub">No runs on this board yet. Ride it to put your name here.</p>';
        }, () => {
          const el = root.querySelector('#rows');
          if (el) el.innerHTML = '<p class="sub">This board cannot be read right now.</p>';
        });
      },
    };
  },
});
