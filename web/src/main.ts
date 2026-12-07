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
import {
  TRICK_ICON, bindSliders, btn, chip, countUp, esc, icon, meter, slider, stat, tabs, toggle,
  type IconName, type Tab,
} from './ui';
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
  settings: { volume: number; sens: number; fps: boolean; flash: boolean; reduceMotion: boolean; unlockAll: boolean; tester: string };
}
const save: Save = {
  coins: 0, xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id,
  settings: { volume: 0.7, sens: 1, fps: false, flash: true,
    reduceMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, unlockAll: false, tester: '' },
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
  document.documentElement.classList.toggle('reduce-motion', save.settings.reduceMotion);
  document.documentElement.classList.toggle('motion-ok', !save.settings.reduceMotion);
};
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
/** metres the menu backdrop has drifted along the idle course */
let drift = 0;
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
  drift = 0;
  shownBiome = course.segs[0]!.biome;
  hud.toast.classList.remove('show');
  toastUntil = 0;
  $('prog').hidden = i === ENDLESS;
}

function start(i: number): void {
  const t = { ...applyBoard(liveTuning, board()), trickLevel: playerLevel(save.xp) };
  load(i, t, i === ENDLESS ? Math.floor(Math.random() * 2 ** 31) : 0);
  recorder = new Recorder();
  playback = null;
  phase = 'run';
  runStart = performance.now();
  track('run_start', { level: course.id, board: save.board, plevel: t.trickLevel, seed });
  hideScreen();
}

function startReplay(r: Replay): void {
  const i = r.level === 'endless' ? ENDLESS : LEVELS.findIndex((l) => l.id === r.level);
  if (i !== ENDLESS && i < 0) return showMessage('Replay level not found', `This replay is for "${r.level}".`);
  load(i, r.tuning, r.seed ?? 0);
  playback = { replay: r, inputs: decodeFrames(r.frames), i: 0 };
  phase = 'replay';
  hideScreen();
}

// --- screens ------------------------------------------------------------------
// Every screen is a modal sheet over the live scene, built from the components
// in ui.ts (art direction, section 10).
const screen = $('screen');
let screenOpen = false;
const actions: Record<string, () => void> = {};
function showScreen(html: string, acts: Record<string, () => void>, boxed = false): void {
  for (const k of Object.keys(actions)) delete actions[k];
  Object.assign(actions, acts);
  screen.innerHTML = `<div class="sheet ${boxed ? 'boxed' : ''}">${html}</div>`;
  bindSliders(screen);
  screen.classList.remove('off');
  screenOpen = true;
  screen.scrollTop = 0;
  $('hud').classList.add('dim');
}
function hideScreen(): void {
  screen.classList.add('off');
  screenOpen = false;
  $('hud').classList.remove('dim');
}
screen.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || el.hasAttribute('disabled') || !screenOpen) return;
  audio.unlock();
  actions[el.dataset.act!]?.();
});

const TABS: Tab[] = [
  { act: 'levels', label: 'Levels', icon: 'levels' },
  { act: 'shop', label: 'Boards', icon: 'board' },
  { act: 'tricks', label: 'Tricks', icon: 'book' },
  { act: 'settings', label: 'Settings', icon: 'settings' },
];
const nav = (current: string): string =>
  `<div class="row">${btn('home', '', { cls: 'icon quiet', icon: 'back', label: 'Back to menu' })}${tabs(TABS, current)}</div>`;
const navActs = (): Record<string, () => void> => ({
  home: showMenu, levels: showLevels, shop: showShop, tricks: showTricks, settings: () => showSettings(showMenu, true),
});
const wallet = (): string => chip('coin', 'coin', `<span class="num">${save.coins}</span>`);

function showMenu(): void {
  phase = 'menu';
  const lvl = playerLevel(save.xp);
  const next = Math.max(0, CAMPAIGN.findIndex((l, i) => unlocked(i) && !save.best[l.id]?.done));
  // The menu sits over a slow shot of the biome that Play will start.
  if (levelIndex !== next || state.tick !== 0) load(next, liveTuning, 0);
  showScreen(
    `<div class="title"><h1>SURF RUN</h1><small>closed beta · placeholder art</small></div>
     <div class="row">${wallet()}${chip('', 'star', `Level ${lvl}`)}${chip('', 'board', board().name)}</div>
     <div class="col">${btn('play', campaignDone() ? 'Play' : `Play: ${CAMPAIGN[next]!.name}`, { cls: 'primary', icon: 'play' })}</div>
     <div class="grid2">${btn('levels', 'Levels', { icon: 'levels' })}
     ${btn('endless', 'Endless', { icon: unlocked(ENDLESS) ? 'endless' : 'lock', off: !unlocked(ENDLESS) })}
     ${btn('shop', 'Boards', { icon: 'board' })}${btn('tricks', 'Tricks', { icon: 'book' })}
     ${btn('settings', 'Settings', { icon: 'settings' })}
     <a class="btn" href="./editor.html">${icon('edit')}<span>Editor</span></a></div>
     ${unlocked(ENDLESS) ? '' : '<p class="sub">Endless mode opens when the campaign is finished.</p>'}`,
    { ...navActs(), play: () => start(next), endless: () => start(ENDLESS) },
  );
}

function showLevels(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { ...navActs(), endless: () => start(ENDLESS) };
  const card = (i: number, title: string, sky: string, water: string, id: string, lockText: string): string => {
    const b = save.best[id];
    const open = unlocked(i);
    acts[`lvl${i}`] = () => start(i);
    const info = !open ? lockText : b ? `Best ${b.score} pts · ${b.done ? 'finished' : `${b.dist} m`}` : 'Not played yet';
    return `<button class="card level" data-act="lvl${i}" ${open ? '' : 'disabled'} style="--sky:${sky};--water:${water}">
      <span class="thumb"></span><span class="body"><h3>${esc(title)}${!open ? icon('lock') : b?.done ? icon('check') : ''}</h3>
      <p class="num">${info}</p></span></button>`;
  };
  const cards = LEVELS.map((l, i) => card(
    i, `${BONUS.includes(l) ? 'Bonus' : l.id === 'custom' ? 'Test' : i + 1}. ${l.name}`, l.sky, l.water, l.id,
    BONUS.includes(l) ? 'Finish the campaign' : 'Finish the level before',
  )).join('') + card(ENDLESS, 'Endless', 'var(--ink-700)', 'var(--sun-500)', 'endless', 'Finish the campaign');
  showScreen(`${nav('levels')}<h2>Levels</h2><div class="cards two">${cards}</div>`, acts);
}

function showShop(): void {
  phase = 'menu';
  const acts = navActs();
  /** `d` is the change from the standard board; the arrow and sign carry it, not the colour alone. */
  const delta = (label: string, d: number, text: string): string =>
    `<div class="stat"><span>${label}</span><span class="val num ${d > 0 ? 'ok' : d < 0 ? 'bad' : ''}">` +
    `${icon(d > 0 ? 'up' : d < 0 ? 'down' : 'same', 'sm')}${d === 0 ? 'standard' : text}</span></div>`;
  const pct = (v: number): string => `${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`;
  const cards = BOARDS.map((b) => {
    const owned = save.boards.includes(b.id);
    const current = save.board === b.id;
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
    const action = current ? btn(`b-${b.id}`, 'Selected', { icon: 'check', off: true })
      : owned ? btn(`b-${b.id}`, 'Select', { cls: 'primary' })
      : btn(`b-${b.id}`, `Buy · ${b.price}`, { cls: 'primary', icon: save.coins < b.price ? 'lock' : 'coin', off: save.coins < b.price });
    return `<div class="card board ${current ? 'selected' : ''}"><h3>${b.name}${icon('board')}</h3><p>${b.desc}</p>
      <div class="stats ruled">${delta('Carve', b.turn - 1, pct(b.turn))}${delta('Landing', b.land - 1, pct(b.land))}
      ${delta('Flat speed', b.flat, `+${b.flat} m/s`)}</div>${action}</div>`;
  }).join('');
  showScreen(`${nav('shop')}<h2>Board shop</h2><div class="row">${wallet()}</div><div class="cards">${cards}</div>`, acts);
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
  const from = xpForLevel(lvl);
  const to = xpForLevel(lvl + 1);
  const rows = TRICK_LIST.map((t) => {
    const locked = t.level > lvl;
    return `<div class="trickrow ${locked ? 'locked' : ''}">${icon(TRICK_ICON[t.name] ?? 'star')}
      <div><b>${t.name}</b><span>${locked ? `Unlocks at level ${t.level}` : t.how}</span></div>${locked ? icon('lock') : ''}</div>`;
  }).join('');
  showScreen(
    `${nav('tricks')}<h2>Trick book</h2>
     <div class="panelbox">${stat(`Level ${lvl}`, `${Math.max(0, to - save.xp)} pts to level ${lvl + 1}`)}
     ${meter((100 * (save.xp - from)) / Math.max(1, to - from), '', 'Progress to the next level')}
     <p class="sub" style="font-size:var(--t-14);padding:var(--s-2) 0">Every point you score counts toward your level. All tricks are done in the air.</p></div>
     <div class="panelbox">${rows}</div>`,
    navActs(),
  );
}

function showSettings(back: () => void, withNav = false): void {
  const s = save.settings;
  const again = (): void => showSettings(back, withNav);
  showScreen(
    `${withNav ? nav('settings') : ''}<h2>Settings</h2>
     <div class="panelbox stats ruled">
     ${slider('s-vol', 'Sound volume', 0, 1, 0.05, s.volume)}${slider('s-sens', 'Touch sensitivity', 0.5, 2, 0.1, s.sens)}
     ${toggle('s-motion', 'Reduce motion', s.reduceMotion)}${toggle('s-flash', 'Lightning flashes', s.flash)}
     ${toggle('s-fps', 'Show frame rate', s.fps)}</div>
     <div class="panelbox stats ruled">
     ${toggle('s-unlock', 'Unlock all levels (testing)', s.unlockAll)}
     <label class="stat">Tester name <input id="s-tester" class="field" type="text" size="12" value="${esc(s.tester)}" placeholder="for beta data"></label>
     <label class="stat">Load replay file <input id="s-import" type="file" accept="application/json,.json" style="max-width:55%"></label></div>
     <div class="row">${btn('data', 'Export beta data', { cls: 'sm', icon: 'export' })}${btn('tune', 'Tuning panel', { cls: 'sm' })}
     ${btn('reset', 'Reset progress', { cls: 'sm quiet' })}</div>
     ${withNav ? '' : `<div class="col">${btn('back', 'Done', { cls: 'primary' })}</div>`}`,
    {
      ...(withNav ? navActs() : {}),
      back,
      data: () => showData(again),
      tune: () => { panel.hidden = !panel.hidden; },
      reset: () => showScreen(
        `<h2>Reset progress?</h2><p class="sub">Coins, boards, level and best scores on this device are erased. This cannot be undone.</p>
         <div class="col">${btn('yes', 'Erase progress')}${btn('no', 'Keep playing', { cls: 'primary' })}</div>`,
        {
          no: again,
          yes: () => {
            Object.assign(save, { coins: 0, xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id });
            persist();
            back();
          },
        }, true),
    },
  );
  const on = (id: string, fn: (el: HTMLInputElement) => void): void =>
    $(id).addEventListener('input', (e) => { fn(e.target as HTMLInputElement); applySettings(); persist(); });
  on('s-vol', (el) => { s.volume = Number(el.value); });
  on('s-sens', (el) => { s.sens = Number(el.value); });
  on('s-motion', (el) => { s.reduceMotion = el.checked; });
  on('s-fps', (el) => { s.fps = el.checked; });
  on('s-flash', (el) => { s.flash = el.checked; });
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
     <textarea class="field" readonly rows="6" style="width:min(520px,100%)">${esc(text)}</textarea>
     <div class="row">${btn('copy', 'Copy and download', { cls: 'primary', icon: 'export' })}${btn('back', 'Back')}</div>`,
    { back, copy: () => download(`surfrun-beta-${save.settings.tester || 'tester'}.json`, text) },
  );
}

function showMessage(title: string, text: string): void {
  phase = 'menu';
  showScreen(`<h2>${title}</h2><p class="sub">${text}</p><div class="col">${btn('ok', 'OK', { cls: 'primary' })}</div>`, { ok: showMenu }, true);
}

function pause(): void {
  if (phase !== 'run' && phase !== 'replay') return;
  resumeTo = phase;
  phase = 'pause';
  showScreen(
    `<h2>Paused</h2><div class="col">${btn('resume', 'Resume', { cls: 'primary', icon: 'play' })}${btn('restart', 'Restart', { icon: 'replay' })}
     ${btn('settings', 'Settings', { icon: 'settings' })}${btn('menu', 'Quit to menu', { cls: 'quiet' })}</div>`,
    {
      resume: () => { phase = resumeTo; last = performance.now(); hideScreen(); },
      restart: () => start(levelIndex),
      settings: () => showSettings(() => { phase = resumeTo; pause(); }),
      menu: () => {
        if (resumeTo === 'run') track('run_quit', { level: course.id, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id });
        showMenu();
      },
    }, true,
  );
}

const CAUSES: Record<string, [string, IconName]> = {
  foam: ['Caught by the foam ball', 'foam'],
  landing: ['Bad landing', 'warning'],
  rock: ['Hit a reef rock', 'rock'],
  coral: ['Hit a coral head', 'coral'],
  ice: ['Hit drifting ice', 'ice'],
  crash: ['Crashed into another rider', 'jetski'],
};

function finish(): void {
  const wasRun = phase === 'run';
  const done = state.mode === 'done';
  const pts = score(state);
  const endless = levelIndex === ENDLESS;
  let note = '';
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
      note = b ? chip('go', 'star', 'New best score') : '';
      save.best[course.id] = { score: pts, dist: Math.floor(state.s), done: done || !!b?.done };
    } else if (done) b.done = true;
    if (after > before) {
      const got = TRICK_LIST.filter((t) => t.level > before && t.level <= after).map((t) => t.name);
      note += chip('go', 'up', `Level ${after}${got.length ? ` · new trick: ${got.join(', ')}` : ''}`);
    }
    persist();
    track('run_end', {
      level: course.id, done, first, cause: state.cause, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id,
      score: pts, coins: state.coins, wallet: save.coins, combo: state.bestCombo, board: save.board,
      seconds: Math.round((performance.now() - runStart) / 1000),
    });
  } else if (playback) {
    note = replayMatches(playback.replay, state)
      ? chip('go', 'check', 'Replay matched the recorded result')
      : chip('danger', 'warning', 'Replay DIVERGED from the recorded result');
  }
  phase = 'over';
  const next = !endless && levelIndex + 1 < LEVELS.length && unlocked(levelIndex + 1) ? levelIndex + 1 : -2;
  const cause = CAUSES[state.cause];
  showScreen(
    `<h2>${done ? `${esc(levelName)} complete` : state.mode === 'wiped' ? 'Wipeout' : 'Replay stopped'}</h2>
     ${state.mode === 'wiped' ? `<p class="sub">${cause ? icon(cause[1]) : ''} ${cause?.[0] ?? state.cause}</p>` : ''}
     ${note ? `<div class="row">${note}</div>` : ''}
     <div class="score"><span id="r-score" class="num">${pts}</span><small>points</small></div>
     <div class="panelbox stats ruled">
     ${stat('Coins', `+${state.coins}${wasRun ? ` · total ${save.coins}` : ''}`, 'big')}
     ${stat('Distance', endless ? `${Math.floor(state.s)} m` : `${Math.floor(state.s)} of ${course.length} m`, 'big')}
     ${stat('Best combo', state.bestCombo > 0 ? `${state.bestCombo} tricks` : 'none', 'big')}</div>
     <div class="row">${done && next >= 0
    ? btn('next', 'Next level', { cls: 'primary', icon: 'play' }) + btn('retry', 'Play again', { icon: 'replay' })
    : btn('retry', 'Retry', { cls: 'primary', icon: 'replay' })}${btn('menu', 'Menu')}</div>
     <div class="row">${lastReplay ? btn('replay', 'Watch replay', { cls: 'sm quiet', icon: 'play' }) + btn('export', 'Export replay', { cls: 'sm quiet', icon: 'export' }) : ''}</div>`,
    {
      next: () => start(next),
      retry: () => start(levelIndex),
      menu: showMenu,
      replay: () => lastReplay && startReplay(lastReplay),
      export: () => lastReplay && download(`surfrun-${lastReplay.level}-${Math.floor(lastReplay.expect.s)}m.json`, JSON.stringify(lastReplay)),
    },
  );
  countUp($('r-score'), pts, save.settings.reduceMotion);
}

input.onKey = (code) => {
  audio.unlock();
  if (code === 'Backquote') { panel.hidden = !panel.hidden; return; }
  if (code === 'Escape' || code === 'KeyP') {
    if (phase === 'pause') actions.resume?.();
    else pause();
    return;
  }
  if (code === 'Enter' && screenOpen) screen.querySelector<HTMLElement>('.primary')?.click();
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
// --- HUD chips: power-up timers, states and telegraphs of biome events ----------
interface ChipSpec { key: string; cls: string; icon: IconName; label: string }
/** Telegraph biome events that are about to happen. */
function warnings(out: ChipSpec[]): void {
  if (state.s < state.gustEnd) out.push({ key: 'pushed', cls: 'warn', icon: 'gust', label: `PUSHED ${state.gustPush > 0 ? '▲' : '▼'}` });
  let n = 0;
  for (let i = state.nextItem; i < course.items.length && n < 3; i++) {
    const it = course.items[i]!;
    if (it.s - state.s > 50) break;
    const up = (it.push ?? 1) > 0 ? '▲' : '▼';
    if (it.t === 'gust') out.push({ key: `w${i}`, cls: 'warn', icon: 'gust', label: `GUST ${up}` });
    else if (it.t === 'berg') out.push({ key: `w${i}`, cls: 'warn', icon: 'berg', label: `BRACE ${up}` });
    else if (it.t === 'bolt') out.push({ key: `w${i}`, cls: 'warn', icon: 'bolt', label: 'RIDE HIGH' });
    else continue;
    n++;
  }
}
// Chips are keyed so a running timer updates its text without replaying the
// 160 ms entrance of the chip.
const chipEls = new Map<string, HTMLElement>();
function syncChips(list: ChipSpec[]): void {
  for (const [k, el] of chipEls) {
    if (!list.some((c) => c.key === k)) { el.remove(); chipEls.delete(k); }
  }
  for (const c of list) {
    let el = chipEls.get(c.key);
    if (!el) {
      el = document.createElement('span');
      el.className = `chip ${c.cls}`;
      el.innerHTML = `${icon(c.icon)}<span class="num"></span>`;
      hud.powers.appendChild(el);
      chipEls.set(c.key, el);
    }
    const text = el.lastElementChild!;
    if (text.textContent !== c.label) text.textContent = c.label;
  }
}

// --- main loop: fixed-step sim, render every frame ----------------------------
$('pause').innerHTML = icon('pause');
$('coins').innerHTML = `${icon('coin')}<span class="num">0</span>`;
const hud = {
  gap: $('gapfill'), gapMeter: $('gap'), gapLabel: $('gaplabel'), prog: $('progfill'), stats: $('stats'),
  coins: $('coins').lastElementChild as HTMLElement, combo: $('combo'), comboText: $('combotext'),
  comboFill: $('combofill'), powers: $('powers'), prompt: $('prompt'), toast: $('trick'), fps: $('fps'), flash: $('flash'),
};
let acc = 0;
let last = performance.now();
let fps = 60;
let leadDanger: boolean | null = null;
let statsHtml = '';
const toast = (html: string, now: number, biome = false): void => {
  hud.toast.innerHTML = html;
  hud.toast.classList.toggle('biome', biome);
  toastUntil = now + 1500;
};
/** metres per second the menu backdrop moves along the wave */
const MENU_DRIFT = 4;

function onTick(now: number): void {
  for (const i of state.hits) {
    const type = course.items[i]!.t;
    const kind = ITEM_STYLE[type]?.kind;
    if (kind === 'coin' || kind === 'power') taken.add(i);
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
  if (state.event === 'launch') audio.play('launch');
  if (state.event === 'land') {
    audio.play(state.lastTrick > 0 ? 'trick' : 'land');
    if (state.lastTrick > 0) toast(`${state.lastLabel}<b class="num">+${Math.round(state.lastTrick)}</b>`, now);
  }
  const biome = course.segs[state.seg]!.biome;
  if (biome !== shownBiome) {
    shownBiome = biome;
    toast(`<b>${esc(course.biomes[biome]!.name)}</b>`, now, true);
  }
  if (state.event === 'wipe') audio.play('wipe');
  if (state.event === 'finish') audio.play('finish');
  if (state.event === 'wipe' || state.event === 'finish') finish();
}

view.renderer.setAnimationLoop((now) => {
  const frameDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(frameDt, 1e-4) - fps) * 0.05;
  const dt = 1 / tuning.tickHz;
  const playing = phase === 'run' || phase === 'replay';
  if (playing) {
    acc += frameDt;
    while (acc >= dt && (phase === 'run' || phase === 'replay')) {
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
  audio.update(playing, state.v, lastInput.carve, state.mode === 'ride');

  hud.toast.classList.toggle('show', now < toastUntil);
  hud.gap.style.width = `${(100 * state.gap) / tuning.maxGap}%`;
  const danger = state.gap < tuning.barrelBonusGap;
  if (danger !== leadDanger) {
    leadDanger = danger;
    hud.gapMeter.classList.toggle('stop', danger);
    hud.gapMeter.classList.toggle('go', !danger);
    hud.gapLabel.classList.toggle('danger', danger);
    // The label and icon change with the colour, so the state never rests on hue alone.
    hud.gapLabel.innerHTML = danger ? `${icon('warning')}Foam close · barrel bonus` : 'Lead over foam';
  }
  hud.prog.style.width = `${(100 * state.s) / course.length}%`;
  const stats = `${score(state)}<small> pts${levelIndex === ENDLESS ? ` · ${Math.floor(state.s)} m` : ''}` +
    `${phase === 'replay' ? ' · REPLAY' : ''}</small>`;
  if (stats !== statsHtml) hud.stats.innerHTML = statsHtml = stats;
  const coins = String(state.coins);
  if (hud.coins.textContent !== coins) hud.coins.textContent = coins;
  hud.combo.hidden = state.combo <= 0;
  if (state.combo > 0) {
    hud.comboText.textContent = `x${comboMult(state.combo + 1, tuning).toFixed(1)} next trick`;
    hud.comboFill.style.width = `${(100 * state.comboT) / tuning.comboTimeMax}%`;
  }
  const chips: ChipSpec[] = [];
  if (state.foilT > 0) chips.push({ key: 'foil', cls: 'foil', icon: 'foil', label: `FOIL ${state.foilT.toFixed(1)}` });
  if (state.magnetT > 0) chips.push({ key: 'magnet', cls: 'magnet', icon: 'magnet', label: `MAGNET ${state.magnetT.toFixed(1)}` });
  if (state.nitroT > 0) chips.push({ key: 'boost', cls: 'boost', icon: 'nitro', label: `BOOST ${state.nitroT.toFixed(1)}` });
  if (state.stunT > 0) chips.push({ key: 'stun', cls: 'danger', icon: 'stun', label: 'STUNNED' });
  const seg = course.segs[state.seg]!;
  if (state.s >= seg.close0 - 40 && state.s < seg.close1) chips.push({ key: 'close', cls: '', icon: 'closeout', label: 'CLOSE-OUT' });
  if (playing) warnings(chips);
  syncChips(chips);
  const prompt = playing ? currentPrompt() : '';
  if (hud.prompt.textContent !== prompt) hud.prompt.textContent = prompt;
  hud.prompt.hidden = !prompt;
  if (save.settings.fps) hud.fps.textContent = `${fps.toFixed(0)} fps`;

  // Menus sit over a live, slowly moving shot of the level (10.4). Only the
  // drawn distance moves; the sim state is untouched.
  let shown = state;
  if (phase === 'menu' && state.tick === 0 && course.length > 400) {
    if (!save.settings.reduceMotion) drift += MENU_DRIFT * frameDt;
    if (drift > course.length - 300) { drift = 0; view.setCourse(course); }
    shown = { ...state, s: state.s + drift };
  }
  view.render(shown, tuning, course, viewTuning, lastInput.carve, frameDt, taken);
});

// Read-only hook for automated play-tests and bug reports.
Object.assign(window, { __surf: { get state() { return state; }, get course() { return course; }, get phase() { return phase; } } });

showMenu();
