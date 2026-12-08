import {
  BOARDS, DEFAULT_TUNING, Recorder, TRICKS, applyBoard, buildEndless, comboMult, compileLevel, createState,
  decodeFrames, playerLevel, quantize, replayMatches, score, step, xpForLevel,
  type Course, type Input, type LevelData, type Replay, type SimState, type Tuning,
} from '@sim';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../../levels/index';
import { GameAudio } from './audio';
import { InputSource } from './input';
import { ITEM_STYLE } from './items';
import { addSection, store } from './panel';
import { exportEvents, track } from './track';
import { DEFAULT_VIEW, View, type ViewTuning } from './view';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- data ---------------------------------------------------------------------
const custom = store.get<LevelData | null>('surfrun.custom', null);
const LEVELS: LevelData[] = [
  ...ALL_LEVELS,
  ...(custom?.chunks?.length ? [{ ...custom, id: 'custom', name: `${custom.name} (editor)` }] : []),
];
const ENDLESS = -1;

interface Save {
  coins: number;
  /** lifetime score; sets the player level that unlocks tricks */
  xp: number;
  best: Record<string, { score: number; dist: number; done: boolean }>;
  boards: string[];
  board: string;
  settings: { volume: number; sens: number; fps: boolean; flash: boolean; shake: boolean; unlockAll: boolean; tester: string };
}
const save: Save = {
  coins: 0, xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id,
  settings: { volume: 0.7, sens: 1, fps: false, flash: true, shake: true, unlockAll: false, tester: '' },
};
{
  const s = store.get<Partial<Save>>('surfrun.save', {});
  save.coins = s.coins ?? 0;
  save.xp = s.xp ?? 0;
  Object.assign(save.best, s.best);
  if (s.boards?.length) save.boards = s.boards;
  if (s.board && save.boards.includes(s.board)) save.board = s.board;
  Object.assign(save.settings, s.settings);
}
const persist = (): void => store.set('surfrun.save', save);
const campaignDone = (): boolean => CAMPAIGN.every((l) => save.best[l.id]?.done);
function unlocked(i: number): boolean {
  if (save.settings.unlockAll || i === 0) return true;
  if (i === ENDLESS) return campaignDone();
  const l = LEVELS[i]!;
  if (l.id === 'custom') return true;
  if (BONUS.includes(l)) return campaignDone();
  return !!save.best[LEVELS[i - 1]!.id]?.done;
}
const board = (): (typeof BOARDS)[number] => BOARDS.find((b) => b.id === save.board) ?? BOARDS[0]!;

const liveTuning: Tuning = { ...DEFAULT_TUNING };
const viewTuning: ViewTuning = { ...DEFAULT_VIEW };

const view = new View(document.body);
const input = new InputSource(view.renderer.domElement);
const audio = new GameAudio();
window.addEventListener('resize', () => view.resize());
const applySettings = (): void => {
  audio.setVolume(save.settings.volume);
  input.sensitivity = save.settings.sens;
  $('fps').hidden = !save.settings.fps;
  view.shakeScale = save.settings.shake ? 1 : 0;
};
const buzz = (ms: number): void => { if (save.settings.shake && input.usedTouch) navigator.vibrate?.(ms); };
applySettings();

const panel = $('panel');
addSection(panel, 'Sim (tuning.json)', 'surfrun.tuning', DEFAULT_TUNING, liveTuning);
addSection(panel, 'Camera', 'surfrun.view', DEFAULT_VIEW, viewTuning);

// --- run state ----------------------------------------------------------------
type Phase = 'menu' | 'run' | 'replay' | 'pause' | 'over';
let phase: Phase = 'menu';
let resumeTo: Phase = 'run';
let levelIndex = 0;
let seed = 0;
let levelName = LEVELS[0]!.name;
let tuning: Tuning = liveTuning;
let course: Course = compileLevel(LEVELS[0]!, tuning);
let state: SimState = createState(course, tuning);
let recorder = new Recorder();
let lastInput: Input = { carve: 0, stall: false, spin: 0, grab: 0 };
let lastReplay: Replay | null = store.get<Replay | null>('surfrun.replay', null);
let playback: { replay: Replay; inputs: Input[]; i: number } | null = null;
const taken = new Set<number>();
let toastUntil = 0;
let shownBiome = 0;
let runStart = 0;
/** run holds on "Ready" until this time; 0 = go */
let goAt = 0;
/** a wipeout or finish plays out until this time before the results show; 0 = none */
let endAt = 0;
let coinStreak = 0;
let lastCoinAt = 0;
// Menu backdrop: the camera drifts down the current level with nobody playing.
let demo: SimState = state;
let demoS = 0;
function demoState(dt: number, now: number): SimState {
  demoS += 16 * dt;
  if (demoS > Math.max(60, course.length - 170)) { demoS = 0; view.reset(); }
  const seg = Math.max(0, course.segs.findIndex((g) => demoS < g.s1));
  return { ...demo, s: demoS, seg, theta: 30 + 24 * Math.sin(now / 1100), gap: tuning.maxGap };
}
view.setCourse(course);

function load(i: number, t: Tuning, endlessSeed: number): void {
  levelIndex = i;
  seed = endlessSeed;
  tuning = t;
  if (i === ENDLESS) {
    course = buildEndless(ALL_LEVELS, seed, tuning);
    levelName = 'Endless';
  } else {
    course = compileLevel(LEVELS[i]!, tuning);
    levelName = LEVELS[i]!.name;
  }
  state = createState(course, tuning);
  taken.clear();
  view.setCourse(course);
  shownBiome = course.segs[0]!.biome;
  hud.toast.style.opacity = '0';
  toastUntil = 0;
  $('prog').hidden = i === ENDLESS;
}

/** quick = a retry: skip the Ready hold */
function start(i: number, quick = false): void {
  const t = { ...applyBoard(liveTuning, board()), trickLevel: playerLevel(save.xp) };
  load(i, t, i === ENDLESS ? Math.floor(Math.random() * 2 ** 31) : 0);
  recorder = new Recorder();
  playback = null;
  phase = 'run';
  runStart = performance.now();
  goAt = quick ? 0 : runStart + 850;
  endAt = 0;
  coinStreak = 0;
  if (!quick) {
    toast('Ready', runStart, true);
    audio.play('ready');
  }
  track('run_start', { level: course.id, board: save.board, plevel: t.trickLevel, seed });
  hideScreen();
}

function startReplay(r: Replay): void {
  const i = r.level === 'endless' ? ENDLESS : LEVELS.findIndex((l) => l.id === r.level);
  if (i !== ENDLESS && i < 0) return showMessage('Replay level not found', `This replay is for "${r.level}".`);
  load(i, r.tuning, r.seed ?? 0);
  playback = { replay: r, inputs: decodeFrames(r.frames), i: 0 };
  phase = 'replay';
  goAt = endAt = 0;
  hideScreen();
}

// --- screens ------------------------------------------------------------------
const screen = $('screen');
const actions: Record<string, () => void> = {};
function showScreen(html: string, acts: Record<string, () => void>): void {
  for (const k of Object.keys(actions)) delete actions[k];
  Object.assign(actions, acts);
  screen.innerHTML = html;
  screen.hidden = false;
  screen.scrollTop = 0;
  $('hud').classList.add('dim');
}
function hideScreen(): void {
  screen.hidden = true;
  $('hud').classList.remove('dim');
}
screen.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || el.hasAttribute('disabled')) return;
  audio.unlock();
  actions[el.dataset.act!]?.();
});
const btn = (act: string, label: string, cls = '', off = false): string =>
  `<button data-act="${act}" class="${cls}" ${off ? 'disabled' : ''}>${label}</button>`;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function showMenu(): void {
  if (phase !== 'menu') {
    demo = createState(course, tuning);
    demoS = 0;
    taken.clear();
    view.reset();
  }
  phase = 'menu';
  const lvl = playerLevel(save.xp);
  const next = Math.max(0, CAMPAIGN.findIndex((l, i) => unlocked(i) && !save.best[l.id]?.done));
  showScreen(
    `<h1>SURF RUN</h1><p class="sub">closed beta · placeholder art</p>
     <div class="col">${btn('play', campaignDone() ? 'Play' : `Play: ${CAMPAIGN[next]!.name}`, 'primary')}
     ${btn('levels', 'Level select')}
     ${btn('endless', unlocked(ENDLESS) ? 'Endless mode' : 'Endless (finish the campaign)', '', !unlocked(ENDLESS))}
     ${btn('shop', 'Board shop')}${btn('tricks', 'Trick book')}${btn('settings', 'Settings')}
     <a class="btn" href="./editor.html">Level editor</a></div>
     <p class="wallet">● ${save.coins} coins · level ${lvl} · ${board().name}</p>
     <p class="keys">${input.usedTouch || matchMedia('(pointer: coarse)').matches ? 'Drag up and down to carve · hold still to stall · drag sideways in the air to spin'
    : '<kbd>W</kbd> <kbd>S</kbd> carve · <kbd>Space</kbd> stall · in the air <kbd>A</kbd> <kbd>D</kbd> spin, <kbd>J</kbd> grab · <kbd>Esc</kbd> pause'}</p>`,
    {
      play: () => start(next),
      levels: showLevels,
      endless: () => start(ENDLESS),
      shop: showShop,
      tricks: showTricks,
      settings: () => showSettings(showMenu),
    },
  );
}

function showLevels(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back: showMenu, endless: () => start(ENDLESS) };
  const card = (i: number, title: string, sky: string, water: string, id: string, lockText: string): string => {
    const b = save.best[id];
    const open = unlocked(i);
    acts[`lvl${i}`] = () => start(i);
    const info = !open ? lockText : b ? `Best ${b.score} pts · ${b.done ? 'finished' : `${b.dist} m`}` : 'Not played yet';
    return `<button class="card" data-act="lvl${i}" ${open ? '' : 'disabled'} style="--sky:${sky};--water:${water}">
      <b>${esc(title)}</b><span>${info}</span></button>`;
  };
  const cards = LEVELS.map((l, i) => card(
    i, `${BONUS.includes(l) ? 'Bonus' : l.id === 'custom' ? 'Test' : i + 1}. ${l.name}`, l.sky, l.water, l.id,
    BONUS.includes(l) ? 'Locked: finish the campaign' : 'Locked: finish the level before',
  )).join('') + card(ENDLESS, 'Endless', '#1b2a35', '#ffd166', 'endless', 'Locked: finish the campaign');
  showScreen(`<h2>Levels</h2><div class="cards">${cards}</div><div class="row">${btn('back', 'Back')}</div>`, acts);
}

function showShop(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back: showMenu };
  const stat = (label: string, v: number): string => `<span>${label} ${v > 1 ? '▲' : v < 1 ? '▼' : '='}</span>`;
  const cards = BOARDS.map((b) => {
    const owned = save.boards.includes(b.id);
    acts[`b-${b.id}`] = () => {
      if (!owned) {
        if (save.coins < b.price) return;
        save.coins -= b.price;
        save.boards.push(b.id);
        track('purchase', { item: b.id, price: b.price, wallet: save.coins });
        audio.play('power');
      }
      save.board = b.id;
      persist();
      showShop();
    };
    const label = save.board === b.id ? 'Selected' : owned ? 'Select' : `Buy · ${b.price} coins`;
    return `<div class="card board"><b>${b.name}</b><span>${b.desc}</span>
      <span class="stats">${stat('Carve', b.turn)}${stat('Landing', b.land)}${stat('Flat speed', 1 + b.flat)}</span>
      ${btn(`b-${b.id}`, label, save.board === b.id ? 'primary' : '', save.board === b.id || (!owned && save.coins < b.price))}</div>`;
  }).join('');
  showScreen(
    `<h2>Board shop</h2><p class="wallet">● ${save.coins} coins</p><div class="cards">${cards}</div>
     <div class="row">${btn('back', 'Back')}</div>`, acts,
  );
}

const TRICK_LIST: Array<{ name: string; level: number; how: string }> = [
  { ...TRICKS.spin, how: 'A or D · drag sideways' },
  { ...TRICKS.grabs[0]!, how: 'J · second finger, left third' },
  { ...TRICKS.grabs[1]!, how: 'K · second finger, middle third' },
  { ...TRICKS.flip, how: 'S · drag down' },
  { ...TRICKS.grabs[2]!, how: 'L · second finger, right third' },
].sort((a, b) => a.level - b.level);

function showTricks(): void {
  phase = 'menu';
  const lvl = playerLevel(save.xp);
  const rows = TRICK_LIST.map((t) =>
    `<tr class="${t.level > lvl ? 'locked' : ''}"><td>${t.name}</td><td>${t.level > lvl ? `Unlocks at level ${t.level}` : t.how}</td></tr>`).join('');
  showScreen(
    `<h2>Trick book</h2><p>Level ${lvl} · ${Math.max(0, xpForLevel(lvl + 1) - save.xp)} points to level ${lvl + 1}</p>
     <p class="sub">Every point you score counts toward your level. All tricks are done in the air.</p>
     <table class="book">${rows}</table><div class="row">${btn('back', 'Back')}</div>`,
    { back: showMenu },
  );
}

function showSettings(back: () => void): void {
  const s = save.settings;
  const check = (id: string, label: string, on: boolean): string =>
    `<label class="set">${label} <input id="${id}" type="checkbox" ${on ? 'checked' : ''}></label>`;
  showScreen(
    `<h2>Settings</h2>
     <label class="set">Sound volume <input id="s-vol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></label>
     <label class="set">Touch sensitivity <input id="s-sens" type="range" min="0.5" max="2" step="0.1" value="${s.sens}"></label>
     ${check('s-flash', 'Lightning flashes', s.flash)}${check('s-shake', 'Screen shake and vibration', s.shake)}${check('s-fps', 'Show frame rate', s.fps)}
     ${check('s-unlock', 'Unlock all levels (testing)', s.unlockAll)}
     <label class="set">Tester name <input id="s-tester" type="text" value="${esc(s.tester)}" placeholder="for beta data"></label>
     <label class="set">Load replay file <input id="s-import" type="file" accept="application/json,.json"></label>
     <div class="row">${btn('data', 'Export beta data')}${btn('tune', 'Tuning panel')}${btn('reset', 'Reset progress')}${btn('back', 'Back', 'primary')}</div>`,
    {
      back,
      data: () => showData(() => showSettings(back)),
      tune: () => { panel.hidden = !panel.hidden; },
      reset: () => {
        Object.assign(save, { coins: 0, xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id });
        persist();
        back();
      },
    },
  );
  const on = (id: string, fn: (el: HTMLInputElement) => void): void =>
    $(id).addEventListener('input', (e) => { fn(e.target as HTMLInputElement); applySettings(); persist(); });
  on('s-vol', (el) => { s.volume = Number(el.value); });
  on('s-sens', (el) => { s.sens = Number(el.value); });
  on('s-fps', (el) => { s.fps = el.checked; });
  on('s-flash', (el) => { s.flash = el.checked; });
  on('s-shake', (el) => { s.shake = el.checked; });
  on('s-unlock', (el) => { s.unlockAll = el.checked; });
  on('s-tester', (el) => { s.tester = el.value.trim(); });
  $('s-import').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const r = JSON.parse(await file.text()) as Replay;
      if (r.version !== 2 || !Array.isArray(r.frames)) throw new Error('not a version 2 replay file');
      lastReplay = r;
      startReplay(r);
    } catch (err) { showMessage('Could not load replay', esc(String(err))); }
  });
}

function download(name: string, text: string): void {
  // Some hosts block downloads, so the text also goes to the clipboard.
  navigator.clipboard?.writeText(text).catch(() => {});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function showData(back: () => void): void {
  const text = exportEvents(save.settings.tester);
  showScreen(
    `<h2>Beta data</h2><p>This is everything the game recorded on this device: runs, wipeouts, coins and
     purchases. Nothing is sent automatically. Send this text or file to the developer.</p>
     <textarea readonly rows="6">${esc(text)}</textarea>
     <div class="row">${btn('copy', 'Copy and download', 'primary')}${btn('back', 'Back')}</div>`,
    { back, copy: () => download(`surfrun-beta-${save.settings.tester || 'tester'}.json`, text) },
  );
}

function showMessage(title: string, text: string): void {
  phase = 'menu';
  showScreen(`<h2>${title}</h2><p>${text}</p><div class="row">${btn('ok', 'OK', 'primary')}</div>`, { ok: showMenu });
}

function pause(): void {
  if ((phase !== 'run' && phase !== 'replay') || endAt) return;
  resumeTo = phase;
  phase = 'pause';
  showScreen(
    `<h2>Paused</h2><div class="col">${btn('resume', 'Resume', 'primary')}${btn('restart', 'Restart')}
     ${btn('settings', 'Settings')}${btn('menu', 'Quit to menu')}</div>`,
    {
      resume: () => {
        phase = resumeTo;
        last = performance.now();
        if (goAt) goAt = last + 500;
        hideScreen();
      },
      restart: () => start(levelIndex, true),
      settings: () => showSettings(() => { phase = resumeTo; pause(); }),
      menu: () => {
        if (resumeTo === 'run') track('run_quit', { level: course.id, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id });
        showMenu();
      },
    },
  );
}

const CAUSES: Record<string, string> = {
  foam: 'Caught by the foam ball',
  landing: 'Bad landing',
  rock: 'Hit a reef rock',
  coral: 'Hit a coral head',
  ice: 'Hit drifting ice',
  crash: 'Crashed into another rider',
};

function finish(): void {
  const wasRun = phase === 'run';
  const done = state.mode === 'done';
  const pts = score(state);
  const endless = levelIndex === ENDLESS;
  let note = '';
  let xpBar = '';
  let xpTo = 0;
  if (wasRun) {
    lastReplay = recorder.finish(course, tuning, state, endless ? seed : undefined);
    store.set('surfrun.replay', lastReplay);
    const before = playerLevel(save.xp);
    save.coins += state.coins;
    save.xp += pts;
    const after = playerLevel(save.xp);
    const first = !save.best[course.id];
    const b = save.best[course.id];
    if (!b || pts > b.score) {
      note = b ? '<p class="ok">New best score!</p>' : '';
      save.best[course.id] = { score: pts, dist: Math.floor(state.s), done: done || !!b?.done };
    } else if (done) b.done = true;
    if (after > before) {
      const got = TRICK_LIST.filter((t) => t.level > before && t.level <= after).map((t) => t.name);
      note += `<p class="ok">Level ${after}!${got.length ? ` New trick: ${got.join(', ')}` : ''}</p>`;
    }
    const span = xpForLevel(after + 1) - xpForLevel(after);
    const from = after > before ? 0 : (save.xp - pts - xpForLevel(after)) / span;
    xpTo = (save.xp - xpForLevel(after)) / span;
    xpBar = `<div class="xp">Level ${after} · ${xpForLevel(after + 1) - save.xp} points to level ${after + 1}
      <div class="xpbar"><div id="r-xp" style="width:${(100 * from).toFixed(1)}%"></div></div></div>`;
    persist();
    track('run_end', {
      level: course.id, done, first, cause: state.cause, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id,
      score: pts, coins: state.coins, wallet: save.coins, combo: state.bestCombo, board: save.board,
      seconds: Math.round((performance.now() - runStart) / 1000),
    });
  } else if (playback) {
    note = replayMatches(playback.replay, state)
      ? '<p class="ok">Replay matched the recorded result</p>'
      : '<p class="bad">Replay DIVERGED from the recorded result</p>';
  }
  phase = 'over';
  const next = !endless && levelIndex + 1 < LEVELS.length && unlocked(levelIndex + 1) ? levelIndex + 1 : -2;
  const row = (k: string, v: string): string => `<tr><td>${k}</td><td>${v}</td></tr>`;
  showScreen(
    `<h2>${done ? `${esc(levelName)} complete!` : state.mode === 'wiped' ? 'Wipeout' : 'Replay stopped'}</h2>${note}
     <table>${row('Score', '<span id="r-score">0</span>')}${row('Coins', `+${state.coins}${wasRun ? ` (total ${save.coins})` : ''}`)}
     ${row('Distance', endless ? `${Math.floor(state.s)} m` : `${Math.floor(state.s)} m of ${course.length} m`)}
     ${row('Best combo', state.bestCombo > 0 ? `${state.bestCombo} tricks` : 'none')}
     ${state.mode === 'wiped' ? row('Wipeout', CAUSES[state.cause] ?? state.cause) : ''}</table>${xpBar}
     <div class="row">${done && next >= 0 ? btn('next', 'Next level', 'primary') + btn('retry', 'Play again') : btn('retry', 'Retry', 'primary')}
     ${btn('menu', 'Menu')}</div>
     <div class="row small">${lastReplay ? btn('replay', 'Watch replay') + btn('export', 'Export replay') : ''}</div>`,
    {
      next: () => start(next),
      retry: () => start(levelIndex, true),
      menu: showMenu,
      replay: () => lastReplay && startReplay(lastReplay),
      export: () => lastReplay && download(`surfrun-${lastReplay.level}-${Math.floor(lastReplay.expect.s)}m.json`, JSON.stringify(lastReplay)),
    },
  );
  // Count the score up and fill the level bar.
  const scoreEl = $('r-score');
  const t0 = performance.now();
  const count = (now: number): void => {
    if (!scoreEl.isConnected) return;
    const k = Math.min(1, (now - t0) / 700);
    scoreEl.textContent = String(Math.round(pts * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  const xpEl = document.getElementById('r-xp');
  if (xpEl) requestAnimationFrame(() => { xpEl.style.width = `${(100 * xpTo).toFixed(1)}%`; });
}

input.onKey = (code) => {
  audio.unlock();
  if (code === 'Backquote') { panel.hidden = !panel.hidden; return; }
  if (code === 'Escape' || code === 'KeyP') {
    if (phase === 'pause') actions.resume?.();
    else pause();
    return;
  }
  if (code === 'Enter' && !screen.hidden) screen.querySelector<HTMLElement>('.primary')?.click();
};
$('pause').addEventListener('click', pause);
view.renderer.domElement.addEventListener('pointerdown', () => audio.unlock());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// --- tutorial prompts and hazard warnings ---------------------------------------
const PROMPTS: Record<string, [string, string]> = {
  carve: ['Hold W to carve up the wave. Let go and the wave pulls you back down.', 'Drag up to carve up the wave. Let go and the wave pulls you back down.'],
  pump: ['Pump for speed: carve up with W, then drop back down with S. Follow the coins.', 'Pump for speed: drag up to climb, then drag down to drop. Follow the coins.'],
  rock: ['Rocks sit in the trough. Carve up the wall to go around them.', 'Rocks sit in the trough. Carve up the wall to go around them.'],
  launch: ['Launch! Hold W all the way up to the orange lip.', 'Launch! Drag up and hold, all the way to the orange lip.'],
  trick: ['In the air: A or D to spin, J to grab. Land straight!', 'In the air: drag sideways to spin, second finger to grab. Land straight!'],
  stall: ['Hold Space to stall. Riding close to the foam earns bonus points.', 'Touch and hold still to stall. Riding close to the foam earns bonus points.'],
  kelp: ['Kelp slows you down. Steer around it.', 'Kelp slows you down. Steer around it.'],
  power: ['Grab the pelican magnet. It pulls in every coin.', 'Grab the pelican magnet. It pulls in every coin.'],
  finish: ['Almost there!', 'Almost there!'],
};
function currentPrompt(): string {
  for (let i = state.nextItem - 1; i >= 0 && i > state.nextItem - 60; i--) {
    const it = course.items[i]!;
    if (state.s - it.s > 75) break;
    if (it.t === 'prompt') return PROMPTS[it.text ?? '']?.[input.usedTouch ? 1 : 0] ?? it.text ?? '';
  }
  return '';
}
/** Telegraph biome events that are about to happen. */
function warnings(): string[] {
  const out: string[] = [];
  if (state.s < state.gustEnd) out.push(`<i class="warn">PUSHED ${state.gustPush > 0 ? '▲' : '▼'}</i>`);
  for (let i = state.nextItem; i < course.items.length && out.length < 3; i++) {
    const it = course.items[i]!;
    if (it.s - state.s > 50) break;
    const up = (it.push ?? 1) > 0 ? '▲' : '▼';
    if (it.t === 'gust') out.push(`<i class="warn">GUST ${up} ahead</i>`);
    else if (it.t === 'berg') out.push(`<i class="warn">ICEBERG ${up} brace</i>`);
    else if (it.t === 'bolt') out.push('<i class="warn">LIGHTNING: ride high</i>');
  }
  return out;
}

// --- main loop: fixed-step sim, render every frame ----------------------------
const hud = {
  gap: $('gapfill'), prog: $('progfill'), stats: $('stats'), coins: $('coins'), combo: $('combo'),
  comboFill: $('combofill'), powers: $('powers'), prompt: $('prompt'), toast: $('trick'), fps: $('fps'), flash: $('flash'),
};
let acc = 0;
let last = performance.now();
let fps = 60;
function toast(html: string, now: number, big = false): void {
  hud.toast.innerHTML = html;
  hud.toast.classList.toggle('big', big);
  bump(hud.toast, 'pop');
  toastUntil = now + (big ? 800 : 1500);
}
/** restart a one-shot CSS animation */
function bump(el: HTMLElement, cls = 'bump'): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function onTick(now: number): void {
  for (const i of state.hits) {
    const type = course.items[i]!.t;
    const kind = ITEM_STYLE[type]?.kind;
    const color = ITEM_STYLE[type]?.color;
    if (kind === 'coin' || kind === 'power') {
      taken.add(i);
      view.fx(kind, color);
    } else if (kind === 'hazard') {
      view.fx('hit', color);
      buzz(30);
    }
    if (kind === 'coin') {
      coinStreak = now - lastCoinAt < 900 ? coinStreak + 1 : 0;
      lastCoinAt = now;
      bump(hud.coins);
      audio.play(type, coinStreak);
      continue;
    }
    if (type === 'bolt') {
      audio.play('wipe');
      if (save.settings.flash) {
        hud.flash.style.transition = 'none';
        hud.flash.style.opacity = '0.75';
        requestAnimationFrame(() => { hud.flash.style.transition = 'opacity .5s'; hud.flash.style.opacity = '0'; });
      }
      if (state.nitroT > 0) toast('Lightning boost!', now);
    } else audio.play(kind === 'power' ? 'power' : type === 'gust' || type === 'berg' ? 'kelp' : type);
  }
  if (state.event === 'launch') { audio.play('launch'); view.fx('launch'); }
  if (state.event === 'land') {
    audio.play(state.lastTrick > 0 ? 'trick' : 'land');
    view.fx(state.lastTrick > 0 ? 'trick' : 'land');
    buzz(state.lastTrick > 0 ? 25 : 12);
    if (state.lastTrick > 0) bump(hud.stats);
    if (state.lastTrick > 0) toast(`${state.lastLabel}<br><b>+${Math.round(state.lastTrick)}</b>`, now);
  }
  const biome = course.segs[state.seg]!.biome;
  if (biome !== shownBiome) {
    shownBiome = biome;
    toast(`<b>${esc(course.biomes[biome]!.name)}</b>`, now);
  }
  // Let the wipeout or the finish play out for a beat before the results.
  if (state.event === 'wipe') {
    audio.play('wipe');
    view.fx('wipe');
    buzz(120);
    endAt = now + 900;
  }
  if (state.event === 'finish') {
    audio.play('finish');
    view.fx('finish');
    toast('<b>Finish!</b>', now, true);
    endAt = now + 1000;
  }
}

view.renderer.setAnimationLoop((now) => {
  const frameDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(frameDt, 1e-4) - fps) * 0.05;
  const dt = 1 / tuning.tickHz;
  if (endAt && now >= endAt && phase !== 'pause') {
    endAt = 0;
    finish();
  }
  const playing = phase === 'run' || phase === 'replay';
  if (playing && goAt && now >= goAt) {
    goAt = 0;
    toast('<b>GO!</b>', now, true);
    audio.play('go');
  }
  if (playing && !goAt && !endAt) {
    acc += frameDt;
    while (acc >= dt && (phase === 'run' || phase === 'replay') && !endAt) {
      acc -= dt;
      if (playback) {
        const next = playback.inputs[playback.i++];
        if (!next) { finish(); break; }
        lastInput = next;
      } else {
        lastInput = quantize(input.sample(state.mode));
        recorder.push(lastInput);
      }
      state = step(state, lastInput, tuning, course);
      onTick(now);
    }
  }
  const danger = playing && state.mode !== 'wiped'
    ? Math.max(0, Math.min(1, 2 - state.gap / tuning.barrelBonusGap)) : 0;
  audio.update(playing, state.v, lastInput.carve, state.mode === 'ride', danger);
  $('vig').style.opacity = danger.toFixed(2);
  $('gap').classList.toggle('danger', danger >= 1);

  hud.toast.style.opacity = now < toastUntil ? '1' : '0';
  hud.gap.style.width = `${(100 * state.gap) / tuning.maxGap}%`;
  hud.gap.classList.toggle('danger', state.gap < tuning.barrelBonusGap);
  hud.prog.style.width = `${(100 * state.s) / course.length}%`;
  hud.stats.textContent = `${score(state)} pts` + (levelIndex === ENDLESS ? `  ·  ${Math.floor(state.s)} m` : '') +
    (phase === 'replay' ? '  ·  REPLAY' : '');
  hud.coins.textContent = `● ${state.coins}`;
  hud.combo.hidden = state.combo <= 0;
  if (state.combo > 0) {
    hud.combo.firstChild!.textContent = `x${comboMult(state.combo + 1, tuning).toFixed(1)} next trick`;
    hud.comboFill.style.width = `${(100 * state.comboT) / tuning.comboTimeMax}%`;
  }
  const chips: string[] = [];
  if (state.foilT > 0) chips.push(`<i style="background:#2f6bff">FOIL ${state.foilT.toFixed(1)}</i>`);
  if (state.magnetT > 0) chips.push(`<i style="background:#ff2f6b">MAGNET ${state.magnetT.toFixed(1)}</i>`);
  if (state.nitroT > 0) chips.push(`<i style="background:#ff9a1f">BOOST ${state.nitroT.toFixed(1)}</i>`);
  if (state.stunT > 0) chips.push('<i style="background:#d94bff">STUNNED</i>');
  const seg = course.segs[state.seg]!;
  if (danger >= 1) chips.push(`<i style="background:#4be0a0;color:#1b2a35">DEEP BARREL +${tuning.barrelBonusPerSec}/s</i>`);
  if (state.s >= seg.close0 - 40 && state.s < seg.close1) chips.push('<i style="background:#14324a">CLOSE-OUT</i>');
  if (playing) chips.push(...warnings());
  const chipHtml = chips.join('');
  if (hud.powers.innerHTML !== chipHtml) hud.powers.innerHTML = chipHtml;
  const prompt = playing ? currentPrompt() : '';
  if (hud.prompt.textContent !== prompt) hud.prompt.textContent = prompt;
  hud.prompt.hidden = !prompt;
  if (save.settings.fps) hud.fps.textContent = `${fps.toFixed(0)} fps`;
  if (phase === 'menu') view.render(demoState(frameDt, now), tuning, course, viewTuning, 0.3, frameDt, taken);
  else view.render(state, tuning, course, viewTuning, lastInput.carve, phase === 'pause' ? 0 : frameDt, taken);
});

// Read-only hook for automated play-tests and bug reports.
Object.assign(window, { __surf: { get state() { return state; }, get course() { return course; }, get phase() { return phase; } } });

showMenu();
