import {
  BOARDS, DEFAULT_TUNING, Recorder, TRICKS, applyBoard, buildEndless, comboMult, compileLevel, createState,
  decodeFrames, playerLevel, quantize, replayMatches, replayRevive, revive, score, step, xpForLevel,
  type Course, type Input, type LevelData, type Replay, type SimState, type Tuning,
} from '@sim';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../../levels/index';
import { GameAudio } from './audio';
import { InputSource } from './input';
import {
  ECON, autoGrant, canOfferAd, dailyGift, migrateEcon, newEconSave, noteRun, passTier, starterOfferActive, type EconSave,
} from '@econ';
import { modalOpen } from './fakeads';
import { ITEM_STYLE } from './items';
import { addSection, store } from './panel';
import { lookOf, shellsText, showDailyGift, showPass, showShop, watchFor, type EconCtx } from './shop';
import { exportEvents, track } from './track';
import { $, actions, btn, esc, hideScreen, onScreenClick, screen, showScreen } from './ui';
import { DEFAULT_VIEW, View, type ViewTuning } from './view';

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
  /** economy v2 preview: Shells, looks, pass, ad caps, simulated purchases */
  econ: EconSave;
  settings: {
    volume: number; sens: number; fps: boolean; flash: boolean; unlockAll: boolean; tester: string;
    /** show the economy preview (fake ads and purchases) */
    econ: boolean;
    /** whole days added to the clock by "Simulate a new day" */
    dayOffset: number;
  };
}
const save: Save = {
  coins: 0, xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id, econ: newEconSave(),
  settings: { volume: 0.7, sens: 1, fps: false, flash: true, unlockAll: false, tester: '', econ: true, dayOffset: 0 },
};
{
  const s = store.get<Partial<Save>>('surfrun.save', {});
  save.coins = s.coins ?? 0;
  save.xp = s.xp ?? 0;
  Object.assign(save.best, s.best);
  if (s.boards?.length) save.boards = s.boards;
  if (s.board && save.boards.includes(s.board)) save.board = s.board;
  Object.assign(save.settings, s.settings);
  save.econ = migrateEcon(s.econ);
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
};
applySettings();

// --- economy preview ------------------------------------------------------------
const econNow = (): number => Date.now() + save.settings.dayOffset * 864e5;
const econ: EconCtx = {
  save,
  persist: () => persist(),
  track: (e, d = {}) => track(e, { ...d, preview: true }),
  sound: (n) => audio.play(n),
  back: () => showMenu(),
  applyLook: () => view.setLook(save.settings.econ ? lookOf(save.econ) : {}),
  now: econNow,
  day: () => Math.floor(econNow() / 864e5),
};
econ.applyLook();

const panel = $('panel');
addSection(panel, 'Sim (tuning.json)', 'surfrun.tuning', DEFAULT_TUNING, liveTuning);
addSection(panel, 'Camera', 'surfrun.view', DEFAULT_VIEW, viewTuning);

// --- run state ----------------------------------------------------------------
type Phase = 'menu' | 'run' | 'replay' | 'pause' | 'offer' | 'over';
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

function start(i: number): void {
  const t = { ...applyBoard(liveTuning, board()), trickLevel: playerLevel(save.xp) };
  load(i, t, i === ENDLESS ? Math.floor(Math.random() * 2 ** 31) : 0);
  recorder = new Recorder();
  playback = null;
  phase = 'run';
  runStart = performance.now();
  econ.applyLook();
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
onScreenClick(() => audio.unlock());

function showMenu(): void {
  phase = 'menu';
  const lvl = playerLevel(save.xp);
  const next = Math.max(0, CAMPAIGN.findIndex((l, i) => unlocked(i) && !save.best[l.id]?.done));
  const ec = save.settings.econ;
  showScreen(
    `<h1>SURF RUN</h1><p class="sub">closed beta · placeholder art</p>
     <div class="col">${btn('play', campaignDone() ? 'Play' : `Play: ${CAMPAIGN[next]!.name}`, 'primary')}
     ${btn('levels', 'Level select')}
     ${btn('endless', unlocked(ENDLESS) ? 'Endless mode' : 'Endless (finish the campaign)', '', !unlocked(ENDLESS))}
     ${ec ? btn('pass', `Surf Pass · tier ${passTier(save.econ.pass.xp)}`) : ''}
     ${btn('shop', ec ? 'Shop' : 'Board shop')}${btn('tricks', 'Trick book')}${btn('settings', 'Settings')}
     <a class="btn" href="./editor.html">Level editor</a></div>
     ${ec && dailyGift(save.econ, econ.day()) ? btn('gift', '🎁 Daily gift ready', 'gift') : ''}
     ${ec && starterOfferActive(save.econ, econ.now()) ? btn('starter', '★ Starter Pack offer', 'gift') : ''}
     <p class="wallet">● ${save.coins} coins${ec ? ` · ${shellsText(save.econ.shells)}` : ''} · level ${lvl} · ${board().name}</p>
     ${ec ? '<p class="tag">Economy preview · ads and purchases are simulated</p>' : ''}`,
    {
      pass: () => showPass(econ),
      gift: () => showDailyGift(econ),
      starter: () => showShop(econ, 'shells'),
      play: () => start(next),
      levels: showLevels,
      endless: () => start(ENDLESS),
      shop: () => showShop(econ),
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
     ${check('s-flash', 'Lightning flashes', s.flash)}${check('s-fps', 'Show frame rate', s.fps)}
     ${check('s-unlock', 'Unlock all levels (testing)', s.unlockAll)}
     ${check('s-econ', 'Economy preview (simulated ads and purchases)', s.econ)}
     <label class="set">Tester name <input id="s-tester" type="text" value="${esc(s.tester)}" placeholder="for beta data"></label>
     <label class="set">Load replay file <input id="s-import" type="file" accept="application/json,.json"></label>
     <div class="row">${btn('data', 'Export beta data')}${btn('tune', 'Tuning panel')}${btn('reset', 'Reset progress')}${btn('back', 'Back', 'primary')}</div>
     ${s.econ ? `<div class="row small">${btn('day', `Simulate a new day (+${s.dayOffset})`)}${btn('shells', 'Give 1000 Shells (test)')}${btn('reecon', 'Reset economy')}</div>` : ''}`,
    {
      back,
      data: () => showData(() => showSettings(back)),
      tune: () => { panel.hidden = !panel.hidden; },
      day: () => { s.dayOffset += 1; persist(); showSettings(back); },
      shells: () => { save.econ.shells += 1000; persist(); showSettings(back); },
      reecon: () => { save.econ = newEconSave(); s.dayOffset = 0; persist(); econ.applyLook(); showSettings(back); },
      reset: () => {
        Object.assign(save, { coins: 0, xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id, econ: newEconSave() });
        econ.applyLook();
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
  on('s-unlock', (el) => { s.unlockAll = el.checked; });
  on('s-econ', (el) => { s.econ = el.checked; econ.applyLook(); showSettings(back); });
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
  if (phase !== 'run' && phase !== 'replay') return;
  resumeTo = phase;
  phase = 'pause';
  showScreen(
    `<h2>Paused</h2><div class="col">${btn('resume', 'Resume', 'primary')}${btn('restart', 'Restart')}
     ${btn('settings', 'Settings')}${btn('menu', 'Quit to menu')}</div>`,
    {
      resume: () => { phase = resumeTo; last = performance.now(); hideScreen(); },
      restart: () => start(levelIndex),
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

/** Wipeout in a run: offer the rewarded continue (sim rule revive) before the results. */
function offerContinue(): boolean {
  const e = save.econ;
  if (!save.settings.econ || state.revives >= tuning.revivesPerRun) return false;
  const club = autoGrant(e, 'continue');
  if (!club && !canOfferAd(e, 'continue', econ.day())) return false;
  phase = 'offer';
  const secs = ECON.rules.continueOfferSec;
  const until = performance.now() + secs * 1000;
  let timer = 0;
  const stop = (): void => { clearInterval(timer); };
  const decline = (): void => { stop(); if (phase === 'offer') finish(); };
  const accept = async (): Promise<void> => {
    stop();
    if (!(await watchFor(econ, 'continue', 'Continue this run'))) return finish();
    recorder.revive(state.tick);
    state = revive(state, tuning, course);
    econ.track('run_continue', { level: course.id, tick: state.tick, club });
    phase = 'run';
    last = performance.now();
    acc = 0;
    hideScreen();
  };
  showScreen(
    `<h2>Wipeout!</h2><p>${CAUSES[state.cause] ?? ''}</p><p class="tag">Economy preview</p>
     <p>Keep your ${score(state)} points and ${state.coins} coins and carry on from here.</p>
     <div class="countdown"><div id="cd" style="width:100%"></div></div>
     <div class="row">${btn('yes', club ? 'Continue (Surf Club)' : '▶ Watch ad to continue', 'primary')}${btn('no', 'No thanks')}</div>
     <p class="sub">A continued run still pays coins and XP, but does not count for best scores.</p>`,
    { yes: () => { void accept(); }, no: decline },
  );
  timer = window.setInterval(() => {
    const left = until - performance.now();
    const bar = document.getElementById('cd');
    if (bar) bar.style.width = `${Math.max(0, (100 * left) / (secs * 1000))}%`;
    if (left <= 0 && !modalOpen()) decline();
  }, 100);
  return true;
}

interface Result { done: boolean; pts: number; coins: number; note: string; doubled: boolean; canDouble: boolean; extra: string }
let result: Result | null = null;

function finish(): void {
  const wasRun = phase === 'run' || phase === 'offer';
  const done = state.mode === 'done';
  const pts = score(state);
  const endless = levelIndex === ENDLESS;
  const revived = state.revives > 0;
  let note = '';
  let extra = '';
  let doubled = false;
  let canDouble = false;
  if (wasRun) {
    lastReplay = recorder.finish(course, tuning, state, endless ? seed : undefined);
    store.set('surfrun.replay', lastReplay);
    const before = playerLevel(save.xp);
    save.coins += state.coins;
    save.xp += pts;
    const after = playerLevel(save.xp);
    const first = !save.best[course.id] && !revived;
    const b = save.best[course.id];
    const firstClear = done && !b?.done;
    if (revived) {
      note = '<p class="sub">Continued run: coins and XP count, best score does not.</p>';
      if (done && b) b.done = true;
      else if (done) save.best[course.id] = { score: 0, dist: Math.floor(state.s), done: true };
    } else if (!b || pts > b.score) {
      note = b ? '<p class="ok">New best score!</p>' : '';
      save.best[course.id] = { score: pts, dist: Math.floor(state.s), done: done || !!b?.done };
    } else if (done) b.done = true;
    if (after > before) {
      const got = TRICK_LIST.filter((t) => t.level > before && t.level <= after).map((t) => t.name);
      note += `<p class="ok">Level ${after}!${got.length ? ` New trick: ${got.join(', ')}` : ''}</p>`;
    }
    if (save.settings.econ) {
      const e = save.econ;
      const tierBefore = passTier(e.pass.xp);
      const r = noteRun(e, { dist: Math.floor(state.s), points: Math.floor(state.points), done, firstClear }, econ.now());
      extra += `<tr><td>Swell XP</td><td>+${r.xp} · tier ${tierBefore + r.tiersGained}${r.tiersGained ? ' ▲' : ''}</td></tr>`;
      if (r.shells) {
        extra += `<tr><td>First clear</td><td>${shellsText(r.shells)}</td></tr>`;
        econ.track('shells_earn', { source: 'first_clear', amount: r.shells });
      }
      if (state.coins > 0 && autoGrant(e, 'double')) {
        save.coins += state.coins;
        doubled = true;
      } else canDouble = state.coins > 0 && canOfferAd(e, 'double', econ.day());
    }
    persist();
    track('run_end', {
      level: course.id, done, first, cause: state.cause, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id,
      score: pts, coins: state.coins, wallet: save.coins, combo: state.bestCombo, board: save.board,
      seconds: Math.round((performance.now() - runStart) / 1000), revives: state.revives,
    });
    if (done) view.celebrate();
  } else if (playback) {
    note = replayMatches(playback.replay, state)
      ? '<p class="ok">Replay matched the recorded result</p>'
      : '<p class="bad">Replay DIVERGED from the recorded result</p>';
  }
  phase = 'over';
  result = { done, pts, coins: state.coins, note, doubled, canDouble, extra };
  showResults(wasRun);
}

function showResults(wasRun: boolean): void {
  const r = result!;
  const endless = levelIndex === ENDLESS;
  const next = !endless && levelIndex + 1 < LEVELS.length && unlocked(levelIndex + 1) ? levelIndex + 1 : -2;
  const row = (k: string, v: string): string => `<tr><td>${k}</td><td>${v}</td></tr>`;
  const coinText = `+${r.coins}${r.doubled ? ` x2 = +${2 * r.coins}` : ''}${wasRun ? ` (total ${save.coins})` : ''}`;
  showScreen(
    `<h2>${r.done ? `${esc(levelName)} complete!` : state.mode === 'wiped' ? 'Wipeout' : 'Replay stopped'}</h2>${r.note}
     <table>${row('Score', String(r.pts))}${row('Coins', coinText)}
     ${r.doubled && autoGrant(save.econ, 'double') ? row('Surf Club bonus', 'coins doubled') : ''}
     ${row('Distance', endless ? `${Math.floor(state.s)} m` : `${Math.floor(state.s)} m of ${course.length} m`)}
     ${row('Best combo', state.bestCombo > 0 ? `${state.bestCombo} tricks` : 'none')}
     ${state.mode === 'wiped' ? row('Wipeout', CAUSES[state.cause] ?? state.cause) : ''}${wasRun ? r.extra : ''}</table>
     ${r.canDouble && !r.doubled ? `<div class="row">${btn('double', `▶ Watch ad: double to ${2 * r.coins} coins`, 'primary')}</div>` : ''}
     <div class="row">${r.done && next >= 0 ? btn('next', 'Next level', r.canDouble && !r.doubled ? '' : 'primary') + btn('retry', 'Play again') : btn('retry', 'Retry', r.canDouble && !r.doubled ? '' : 'primary')}
     ${btn('menu', 'Menu')}</div>
     <div class="row small">${lastReplay ? btn('replay', 'Watch replay') + btn('export', 'Export replay') : ''}</div>`,
    {
      double: async () => {
        if (!(await watchFor(econ, 'double', `Double this run's coins (+${r.coins})`))) return showResults(wasRun);
        save.coins += r.coins;
        r.doubled = true;
        r.canDouble = false;
        persist();
        audio.play('power');
        showResults(wasRun);
      },
      next: () => start(next),
      retry: () => start(levelIndex),
      menu: showMenu,
      replay: () => lastReplay && startReplay(lastReplay),
      export: () => lastReplay && download(`surfrun-${lastReplay.level}-${Math.floor(lastReplay.expect.s)}m.json`, JSON.stringify(lastReplay)),
    },
  );
}

input.onKey = (code) => {
  audio.unlock();
  if (modalOpen()) return;
  if (code === 'Backquote') { panel.hidden = !panel.hidden; return; }
  if ((code === 'Escape' || code === 'KeyP') && phase !== 'offer') {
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
const toast = (html: string, now: number): void => {
  hud.toast.innerHTML = html;
  toastUntil = now + 1500;
};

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
    if (state.lastTrick > 0) toast(`${state.lastLabel}<br><b>+${Math.round(state.lastTrick)}</b>`, now);
  }
  const biome = course.segs[state.seg]!.biome;
  if (biome !== shownBiome) {
    shownBiome = biome;
    toast(`<b>${esc(course.biomes[biome]!.name)}</b>`, now);
  }
  if (state.event === 'wipe') audio.play('wipe');
  if (state.event === 'finish') audio.play('finish');
  if (state.event === 'wipe' && phase === 'replay' && playback?.replay.revives?.includes(state.tick)) return;
  if (state.event === 'wipe' && phase === 'run' && offerContinue()) return;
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
        state = replayRevive(playback.replay, state, course);
      } else {
        lastInput = quantize(input.sample(state.mode));
        recorder.push(lastInput);
      }
      state = step(state, lastInput, tuning, course);
      onTick(now);
    }
  }
  audio.update(playing, state.v, lastInput.carve, state.mode === 'ride');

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
  if (state.s >= seg.close0 - 40 && state.s < seg.close1) chips.push('<i style="background:#14324a">CLOSE-OUT</i>');
  if (playing) chips.push(...warnings());
  const chipHtml = chips.join('');
  if (hud.powers.innerHTML !== chipHtml) hud.powers.innerHTML = chipHtml;
  const prompt = playing ? currentPrompt() : '';
  if (hud.prompt.textContent !== prompt) hud.prompt.textContent = prompt;
  hud.prompt.hidden = !prompt;
  if (save.settings.fps) hud.fps.textContent = `${fps.toFixed(0)} fps`;
  view.render(state, tuning, course, viewTuning, lastInput.carve, frameDt, taken);
});

// Read-only hook for automated play-tests and bug reports.
Object.assign(window, { __surf: { get state() { return state; }, get course() { return course; }, get phase() { return phase; } } });

showMenu();
