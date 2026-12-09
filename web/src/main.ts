import {
  BOARDS, DEFAULT_TUNING, Recorder, TRICKS, applyBoard, buildEndless, comboMult, compileLevel, createState,
  playerLevel, quantize, score, step,
  type Course, type Input, type LevelData, type SimState, type Tuning,
} from '@sim-old';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../../levels/legacy/index';
import { GameAudio } from './audio';
import { vibrate } from './haptics';
import { InputSource } from './input';
import { ITEM_STYLE } from './items';
import { addSection, store } from './panel';
import { track } from './track';
import { bindSliders, btn, countUp, esc, icon, slider, type IconName } from './ui';
import { DEFAULT_VIEW, View, type ViewTuning } from './view/index';
import { artProgress } from './view/sprites';
import { themeOf } from './view/themes';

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
  settings: { volume: number; sens: number; unlockAll: boolean };
}
const save: Save = { coins: 0, xp: 0, best: {}, settings: { volume: 0.7, sens: 1, unlockAll: false } };
{
  const s = store.get<Partial<Save>>('surfrun.save', {});
  save.coins = s.coins ?? 0;
  save.xp = s.xp ?? 0;
  Object.assign(save.best, s.best);
  save.settings.volume = s.settings?.volume ?? 0.7;
  save.settings.sens = s.settings?.sens ?? 1;
  // not in the settings screen: set by hand in storage for testing
  save.settings.unlockAll = !!s.settings?.unlockAll;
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

const liveTuning: Tuning = { ...DEFAULT_TUNING };
const viewTuning: ViewTuning = { ...DEFAULT_VIEW };

const view = new View(document.body);
const input = new InputSource(view.renderer.domElement);
const audio = new GameAudio();
window.addEventListener('resize', () => view.resize());
const applySettings = (): void => {
  audio.setVolume(save.settings.volume);
  input.sensitivity = save.settings.sens;
};
applySettings();

const panel = $('panel');
addSection(panel, 'Sim (tuning.json)', 'surfrun.tuning', DEFAULT_TUNING, liveTuning);
addSection(panel, 'Camera', 'surfrun.view', DEFAULT_VIEW, viewTuning);

// --- run state ----------------------------------------------------------------
type Phase = 'menu' | 'run' | 'pause' | 'over';
let phase: Phase = 'menu';
let levelIndex = 0;
let seed = 0;
let tuning: Tuning = liveTuning;
let course: Course = compileLevel(LEVELS[0]!, tuning);
let state: SimState = createState(course, tuning);
let recorder = new Recorder();
let lastInput: Input = { carve: 0, stall: false, spin: 0, grab: 0 };
const taken = new Set<number>();
let toastUntil = 0;
let shownBiome = 0;
let runStart = 0;
view.setCourse(course);

function load(i: number, t: Tuning, endlessSeed: number): void {
  levelIndex = i;
  seed = endlessSeed;
  tuning = t;
  course = i === ENDLESS ? buildEndless(ALL_LEVELS, seed, tuning) : compileLevel(LEVELS[i]!, tuning);
  state = createState(course, tuning);
  taken.clear();
  view.setCourse(course);
  shownBiome = course.segs[0]!.biome;
  hud.toast.classList.remove('show');
  toastUntil = 0;
  $('prog').hidden = i === ENDLESS;
}

function start(i: number): void {
  const t = { ...applyBoard(liveTuning, BOARDS[0]!), trickLevel: playerLevel(save.xp) };
  load(i, t, i === ENDLESS ? Math.floor(Math.random() * 2 ** 31) : 0);
  recorder = new Recorder();
  phase = 'run';
  runStart = performance.now();
  track('run_start', { level: course.id, board: BOARDS[0]!.id, plevel: t.trickLevel, seed });
  hideScreen();
}

// --- screens ------------------------------------------------------------------
// Only the game and its levels: menu, level select, settings, pause, results.
const screen = $('screen');
let screenOpen = false;
const actions: Record<string, () => void> = {};
const backdrop = $('backdrop');
/** `home` puts the markup straight on the painted backdrop instead of in a sheet. */
function showScreen(html: string, acts: Record<string, () => void>, boxed = false, home = false): void {
  for (const k of Object.keys(actions)) delete actions[k];
  Object.assign(actions, acts);
  screen.innerHTML = home ? html : `<div class="sheet ${boxed ? 'boxed' : ''}">${html}</div>`;
  screen.classList.toggle('full', home);
  // The painted backdrop stands behind the menus; pause and results sit over the run.
  backdrop.className = phase !== 'menu' ? 'off' : home ? 'home' : 'soft';
  $('hud').classList.toggle('hide', phase === 'menu');
  audio.setScene(phase === 'over' ? 'results' : 'menu');
  bindSliders(screen);
  screen.classList.remove('off');
  screenOpen = true;
  screen.scrollTop = 0;
  $('hud').classList.add('dim');
}
function hideScreen(): void {
  screen.classList.add('off');
  screenOpen = false;
  backdrop.className = 'off';
  $('hud').classList.remove('hide');
  audio.setScene('run');
  $('hud').classList.remove('dim');
}
screen.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || el.hasAttribute('disabled') || !screenOpen) return;
  audio.unlock();
  audio.startMusic();
  audio.play(el.dataset.act === 'back' ? 'back' : 'click');
  vibrate('tap');
  actions[el.dataset.act!]?.();
});
const coinTag = (n: number | string): string => `<span class="coins"><i class="coin"></i><b class="num">${n}</b></span>`;

function showMenu(): void {
  phase = 'menu';
  const next = Math.max(0, CAMPAIGN.findIndex((l, i) => unlocked(i) && !save.best[l.id]?.done));
  // The level Play will start is loaded behind the backdrop, so the run begins at once.
  if (levelIndex !== next || state.tick !== 0) load(next, liveTuning, 0);
  const dock = (act: string, label: string, ic: IconName, off = false): string =>
    `<button data-act="${act}" ${off ? 'disabled' : ''}>${icon(ic)}<span>${label}</span></button>`;
  showScreen(
    `<div class="home">
       <div class="homebar"><span class="cur"><i class="coin"></i><b class="num">${save.coins.toLocaleString('en-US')}</b></span>
         <button class="roundbtn blue sm" data-act="settings" aria-label="Settings">${icon('settings')}</button></div>
       <img class="emblem" src="./art/logo-sm.webp" width="760" height="750" alt="Surf Run" />
       <div class="spacer"></div>
       <div class="homeplay">${btn('play', 'Play', { cls: 'primary big wide', icon: 'play' })}
         <span class="note out">${esc(CAMPAIGN[next]!.name)}</span></div>
       <nav class="dock">${dock('levels', 'Levels', 'levels')}${dock('endless', 'Endless', unlocked(ENDLESS) ? 'endless' : 'lock', !unlocked(ENDLESS))}</nav>
     </div>`,
    { play: () => start(next), levels: showLevels, endless: () => start(ENDLESS), settings: () => showSettings(showMenu) },
    false, true,
  );
}

function showLevels(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back: showMenu };
  const card = (i: number, title: string, name: string, id: string): string => {
    const b = save.best[id];
    const open = unlocked(i);
    const th = themeOf(name);
    const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
    acts[`lvl${i}`] = () => start(i);
    const info = !open ? 'Locked' : b ? `Best ${b.score}` : 'New';
    return `<button class="card level" data-act="lvl${i}" ${open ? '' : 'disabled'}
      style="--sky:${css(th.skyTop)};--sky2:${css(th.skyHorizon)};--water:${css(th.floor)};--water2:${css(th.wall)}">
      <span class="thumb">${!open ? icon('lock', 'lg') : b?.done ? icon('check', 'lg') : ''}</span>
      <span class="body"><b>${esc(title)}</b><span class="num">${info}</span></span></button>`;
  };
  const cards = LEVELS.map((l, i) => card(i, l.name, l.name, l.id)).join('') +
    (unlocked(ENDLESS) ? card(ENDLESS, 'Endless', CAMPAIGN[0]!.name, 'endless') : '');
  showScreen(`<h2>Levels</h2><div class="cards">${cards}</div><div class="col">${btn('back', 'Back', { icon: 'back' })}</div>`, acts);
}

/** How each trick is done, shown when it unlocks. */
const TRICK_LIST: Array<{ name: string; level: number; how: string }> = [
  { ...TRICKS.spin, how: 'A or D · drag sideways' },
  { ...TRICKS.grabs[0]!, how: 'J · second finger, left third' },
  { ...TRICKS.grabs[1]!, how: 'K · second finger, middle third' },
  { ...TRICKS.flip, how: 'S · drag down' },
  { ...TRICKS.grabs[2]!, how: 'L · second finger, right third' },
].sort((a, b) => a.level - b.level);

function showSettings(back: () => void): void {
  const s = save.settings;
  showScreen(
    `<h2>Settings</h2>
     <div class="panelbox">${slider('s-vol', 'Sound', 0, 1, 0.05, s.volume)}${slider('s-sens', 'Touch sensitivity', 0.5, 2, 0.1, s.sens)}</div>
     <div class="col">${btn('back', 'Done', { cls: 'primary' })}</div>`,
    { back }, true,
  );
  const on = (id: string, fn: (el: HTMLInputElement) => void): void =>
    $(id).addEventListener('input', (e) => { fn(e.target as HTMLInputElement); applySettings(); persist(); });
  on('s-vol', (el) => { s.volume = Number(el.value); });
  on('s-sens', (el) => { s.sens = Number(el.value); });
}

function pause(): void {
  if (phase !== 'run') return;
  phase = 'pause';
  showScreen(
    `<h2>Paused</h2><div class="col">${btn('resume', 'Resume', { cls: 'primary', icon: 'play' })}${btn('restart', 'Restart', { icon: 'replay' })}
     ${btn('settings', 'Settings', { icon: 'settings' })}${btn('menu', 'Quit', { icon: 'home' })}</div>`,
    {
      resume: () => { phase = 'run'; last = performance.now(); hideScreen(); },
      restart: () => start(levelIndex),
      settings: () => showSettings(() => { phase = 'run'; pause(); }),
      menu: () => {
        track('run_quit', { level: course.id, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id });
        showMenu();
      },
    }, true,
  );
}

const CAUSES: Record<string, string> = {
  foam: 'Caught by the foam',
  landing: 'Bad landing',
  rock: 'Hit a rock',
  coral: 'Hit a buoy',
  ice: 'Hit the ice',
  crash: 'Crashed',
};

function finish(): void {
  const done = state.mode === 'done';
  const pts = score(state);
  const endless = levelIndex === ENDLESS;
  let note = '';
  store.set('surfrun.replay', recorder.finish(course, tuning, state, endless ? seed : undefined));
  const before = playerLevel(save.xp);
  save.coins += state.coins;
  save.xp += pts;
  const after = playerLevel(save.xp);
  const first = !save.best[course.id];
  const b = save.best[course.id];
  if (!b || pts > b.score) {
    note = b ? '<p class="note">New best!</p>' : '';
    save.best[course.id] = { score: pts, dist: Math.floor(state.s), done: done || !!b?.done };
  } else if (done) b.done = true;
  if (after > before) {
    note += TRICK_LIST.filter((t) => t.level > before && t.level <= after)
      .map((t) => `<p class="note">New trick: ${t.name}<small>${t.how}</small></p>`).join('');
  }
  persist();
  track('run_end', {
    level: course.id, done, first, cause: state.cause, dist: Math.floor(state.s), chunk: course.segs[state.seg]!.id,
    score: pts, coins: state.coins, wallet: save.coins, combo: state.bestCombo, board: BOARDS[0]!.id,
    seconds: Math.round((performance.now() - runStart) / 1000),
  });
  phase = 'over';
  const next = !endless && levelIndex + 1 < LEVELS.length && unlocked(levelIndex + 1) ? levelIndex + 1 : -2;
  showScreen(
    `<h2>${done ? 'Level complete!' : 'Wipeout!'}</h2>
     ${done ? '' : `<p class="sub">${CAUSES[state.cause] ?? ''}</p>`}${note}
     <div class="score"><small>Score</small><span id="r-score" class="num">${pts}</span></div>
     <div class="row">${coinTag(`+${state.coins}`)}<span class="dist num">${Math.floor(state.s)} m</span></div>
     <div class="col">${done && next >= 0
    ? btn('next', 'Next level', { cls: 'primary big', icon: 'play' }) + btn('retry', 'Play again', { icon: 'replay' })
    : btn('retry', 'Retry', { cls: 'primary big', icon: 'replay' })}${btn('menu', 'Menu', { icon: 'home' })}</div>`,
    { next: () => start(next), retry: () => start(levelIndex), menu: showMenu }, true,
  );
  countUp($('r-score'), pts, false);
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
  launch: ['Launch! Hold W all the way up to the white crest.', 'Launch! Drag up and hold, all the way to the white crest.'],
  trick: ['In the air: A or D to spin, J to grab. Land straight!', 'In the air: drag sideways to spin, second finger to grab. Land straight!'],
  stall: ['Hold Space to stall. Riding close to the foam earns bonus points.', 'Touch and hold still to stall. Riding close to the foam earns bonus points.'],
  kelp: ['Crates slow you down. Steer around them.', 'Crates slow you down. Steer around them.'],
  power: ['Grab the magnet. It pulls in every coin.', 'Grab the magnet. It pulls in every coin.'],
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
$('pause').innerHTML = icon('pause', 'fill');
$('leadicon').innerHTML = icon('foam', 'fill');
const hud = {
  gap: $('gapfill'), gapMeter: $('gap'), prog: $('progfill'), stats: $('stats'), dist: $('dist'),
  coins: $('coinval'), combo: $('combo'), comboText: $('combotext'),
  comboFill: $('combofill'), powers: $('powers'), prompt: $('prompt'), toast: $('trick'), flash: $('flash'),
};
let acc = 0;
let last = performance.now();
let leadDanger: boolean | null = null;
let shownScore = -1;
let shownCoins = -1;
let shownDist = -1;
const toast = (html: string, now: number, biome = false): void => {
  hud.toast.innerHTML = html;
  hud.toast.classList.toggle('biome', biome);
  toastUntil = now + 1500;
};

function onTick(now: number): void {
  for (const i of state.hits) {
    const type = course.items[i]!.t;
    const kind = ITEM_STYLE[type]?.kind;
    if (kind === 'coin' || kind === 'power') taken.add(i);
    if (type === 'bolt') {
      audio.play('wipe');
      // a soft flash: bright enough to read as lightning, not a full white-out
      hud.flash.style.transition = 'none';
      hud.flash.style.opacity = '0.45';
      requestAnimationFrame(() => { hud.flash.style.transition = 'opacity .5s'; hud.flash.style.opacity = '0'; });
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
  if (state.event === 'wipe') { audio.play('wipe'); vibrate('hit'); }
  if (state.event === 'finish') { audio.play('finish'); vibrate('success'); }
  if (state.event === 'wipe' || state.event === 'finish') finish();
}

/** Loading screen: shortest time it shows, and when it gives up waiting (ms). */
const LOAD_MIN_MS = 900, LOAD_TIMEOUT_MS = 9000;
const WARM_FRAMES = 4;
let warm = 0;
view.renderer.setAnimationLoop((now) => {
  const frameDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const dt = 1 / tuning.tickHz;
  const playing = phase === 'run';
  if (playing) {
    acc += frameDt;
    while (acc >= dt && phase === 'run') {
      acc -= dt;
      lastInput = quantize(input.sample(state.mode));
      recorder.push(lastInput);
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
  }
  hud.prog.style.width = `${(100 * state.s) / course.length}%`;
  const pts = score(state);
  if (pts !== shownScore) hud.stats.textContent = (shownScore = pts).toLocaleString('en-US');
  if (state.coins !== shownCoins) hud.coins.textContent = `× ${shownCoins = state.coins}`;
  const dist = levelIndex === ENDLESS ? Math.floor(state.s) : -1;
  if (dist !== shownDist) { shownDist = dist; hud.dist.textContent = dist < 0 ? '' : `${dist} m`; }
  hud.combo.hidden = state.combo <= 0;
  if (state.combo > 0) {
    hud.comboText.textContent = `COMBO x${comboMult(state.combo + 1, tuning).toFixed(1)}`;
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

  // The menus cover the scene with the painted backdrop, so nothing is drawn
  // behind them once the first frames have compiled the shaders.
  if (phase === 'menu' && ++warm > WARM_FRAMES) return;
  view.render(state, tuning, course, viewTuning, lastInput.carve, frameDt, taken);
});

// Read-only hook for automated play-tests and bug reports.
Object.assign(window, { __surf: { get state() { return state; }, get course() { return course; }, get phase() { return phase; } } });

showMenu();

// --- loading screen: fonts, the painted art and the first drawn frames ---------
{
  const fill = $('loadfill'), tip = $('loadtip'), loading = $('loading');
  const began = performance.now();
  let fontsIn = false;
  const fontsDone = (): void => { fontsIn = true; document.body.classList.remove('fonts-wait'); };
  Promise.all([document.fonts.load('400 20px "Lilita One"'), document.fonts.load('800 16px Nunito')]).then(fontsDone, fontsDone);
  const tick = (): void => {
    const t = performance.now() - began;
    const late = t > LOAD_TIMEOUT_MS; // a missing file must not keep the game shut
    const p = late ? 1 : 0.15 * +fontsIn + 0.7 * artProgress() + 0.15 * Math.min(1, warm / WARM_FRAMES);
    fill.style.width = `${Math.round(100 * p)}%`;
    if (p >= 0.999 && (t > LOAD_MIN_MS || late)) {
      fontsDone();
      tip.textContent = 'Ready!';
      loading.classList.add('done');
      document.body.classList.remove('loading');
      setTimeout(() => loading.remove(), 600);
      return;
    }
    requestAnimationFrame(tick);
  };
  tick();
}
