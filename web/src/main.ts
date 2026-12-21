import {
  BOARDS, DEFAULT_TUNING, Recorder, TRICKS, applyBoard, revive, buildEndless, comboMult, compileLevel, createState,
  decodeFrames, playerLevel, quantize, replayMatches, score, step, validateReplay, MAX_REPLAY_FILE_BYTES, xpForLevel,
  type Course, type Input, type LevelData, type Replay, type SimState, type Tuning,
} from '@sim';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../../levels/index';
import CATALOG from '../../sim/data/catalog.json';
import { GameAudio } from './audio';
import { gameplayStart, gameplayStop, initPlatform, loadingStop, platformMuted, platformReady, requestMidgameAd, requestRewardedAd } from './platform';
import { InputSource } from './input';
import { applyRun, claimDaily, dailyDue, newMeta, type MetaSave } from './missions';
import { ITEM_STYLE } from './items';
import { addSection, store } from './panel';
import { exportEvents, track } from './track';
import { DEFAULT_VIEW, View, type ViewTuning } from './view';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- data ---------------------------------------------------------------------
const custom = __PORTAL_BUILD__ ? null : store.get<LevelData | null>('surfrun.custom', null);
const LEVELS: LevelData[] = [
  ...ALL_LEVELS,
  ...(custom?.chunks?.length ? [{ ...custom, id: 'custom', name: `${custom.name} (editor)` }] : []),
];
const ENDLESS = -1;

interface Save {
  coins: number;
  /** premium currency: earned through endless distance and daily rewards */
  gems: number;
  /** biome ids the player has unlocked (endless + challenges) */
  biomes: string[];
  /** biome id of the last endless run; '' = World Tour */
  biome: string;
  starter: boolean;
  meta: MetaSave;
  /** lifetime score; sets the player level that unlocks tricks */
  xp: number;
  best: Record<string, { score: number; dist: number; done: boolean }>;
  boards: string[];
  board: string;
  settings: { volume: number; sens: number; fps: boolean; flash: boolean; unlockAll: boolean; tester: string };
}
const save: Save = {
  coins: 0, gems: 0, biomes: [CAMPAIGN[0]!.id], biome: CAMPAIGN[0]!.id, starter: false, meta: newMeta(), xp: 0, best: {}, boards: [BOARDS[0]!.id], board: BOARDS[0]!.id,
  settings: { volume: 0.7, sens: 1, fps: false, flash: true, unlockAll: false, tester: '' },
};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const bounded = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

function restoreMeta(value: unknown): MetaSave {
  const meta = newMeta();
  if (!isRecord(value)) return meta;
  meta.mult = Math.floor(bounded(value.mult, 1, 1, CATALOG.multiplierMax));
  if (Array.isArray(value.missions) && value.missions.length === 3) {
    const stats = ['dist', 'tricks', 'coins', 'combo', 'runs', 'score'];
    const missions = value.missions.map((item) => {
      if (!isRecord(item) || !stats.includes(String(item.stat)) ||
          typeof item.text !== 'string' || item.text.length > 200 ||
          typeof item.goal !== 'number' || !Number.isFinite(item.goal) || item.goal < 1 ||
          typeof item.have !== 'number' || !Number.isFinite(item.have) || item.have < 0) return null;
      const goal = bounded(item.goal, 1, 1, 1_000_000_000);
      const have = bounded(item.have, 0, 0, goal);
      return { stat: item.stat as MetaSave['missions'][number]['stat'], text: item.text, goal, have };
    });
    if (missions.every((item) => item !== null)) meta.missions = missions as MetaSave['missions'];
  }
  meta.dailyDay = Math.floor(bounded(value.dailyDay, 0, 0, CATALOG.daily.length));
  meta.dailyDate = typeof value.dailyDate === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(value.dailyDate)
    ? value.dailyDate : '';
  return meta;
}

{
  const raw = store.get<unknown>('surfrun.save', {});
  if (isRecord(raw)) {
    save.coins = Math.floor(bounded(raw.coins, 0, 0, 1_000_000_000_000));
    save.xp = Math.floor(bounded(raw.xp, 0, 0, 1_000_000_000_000));
    save.gems = Math.floor(bounded(raw.gems, 0, 0, 1_000_000_000));
    const levelIds = new Set(ALL_LEVELS.map((l) => l.id));
    if (Array.isArray(raw.biomes)) {
      const ids = raw.biomes.filter((id): id is string => typeof id === 'string' && levelIds.has(id));
      if (ids.length) save.biomes = [...new Set(ids)];
    }
    if (isRecord(raw.best)) {
      for (const [id, item] of Object.entries(raw.best)) {
        const endless = id.startsWith('endless:') && id.slice(8).split('+').every((part) => levelIds.has(part));
        if ((!levelIds.has(id) && id !== 'endless' && !endless) || !isRecord(item)) continue;
        if (typeof item.done !== 'boolean' || typeof item.score !== 'number' || !Number.isFinite(item.score) ||
            typeof item.dist !== 'number' || !Number.isFinite(item.dist) || item.score < 0 || item.dist < 0) continue;
        save.best[id] = { score: item.score, dist: item.dist, done: item.done };
      }
    }
    // Old saves: every finished campaign level counts as an unlocked biome.
    for (const l of ALL_LEVELS) if (save.best[l.id]?.done && !save.biomes.includes(l.id)) save.biomes.push(l.id);
    if (typeof raw.biome === 'string' && (raw.biome === '' || save.biomes.includes(raw.biome))) save.biome = raw.biome;
    save.starter = raw.starter === true;
    save.meta = restoreMeta(raw.meta);
    if (Array.isArray(raw.boards)) {
      const owned = raw.boards.filter((id): id is string => typeof id === 'string' && BOARDS.some((b) => b.id === id));
      if (owned.length) save.boards = [...new Set(owned)];
    }
    if (typeof raw.board === 'string' && save.boards.includes(raw.board)) save.board = raw.board;
    if (isRecord(raw.settings)) {
      save.settings.volume = bounded(raw.settings.volume, save.settings.volume, 0, 1);
      save.settings.sens = bounded(raw.settings.sens, save.settings.sens, 0.5, 2);
      save.settings.fps = raw.settings.fps === true;
      save.settings.flash = raw.settings.flash !== false;
      save.settings.unlockAll = raw.settings.unlockAll === true;
      save.settings.tester = typeof raw.settings.tester === 'string' ? raw.settings.tester.slice(0, 64) : '';
    }
  }
}
if (__PORTAL_BUILD__) save.settings.unlockAll = false;
const persist = (): void => store.set('surfrun.save', save);
type Price = { coins: number; gems: number };
const PRICES = CATALOG.biomes as Record<string, Price>;
const biomeOpen = (id: string): boolean => save.settings.unlockAll || save.biomes.includes(id) || !PRICES[id]?.coins;
const openBiomes = (): LevelData[] => ALL_LEVELS.filter((l) => biomeOpen(l.id));
/** Challenges (the authored levels) open with their biome. */
function unlocked(i: number): boolean {
  if (i === ENDLESS) return true;
  const l = LEVELS[i]!;
  return l.id === 'custom' || biomeOpen(l.id);
}
/** Spend coins or gems; false (and nothing spent) if the wallet is short. */
function spend(cur: 'coins' | 'gems', n: number, item: string): boolean {
  if (save[cur] < n) return false;
  save[cur] -= n;
  track('purchase', { item, price: n, currency: cur, wallet: save[cur] });
  audio.play('power');
  persist();
  return true;
}
const board = (): (typeof BOARDS)[number] => BOARDS.find((b) => b.id === save.board) ?? BOARDS[0]!;

const liveTuning: Tuning = { ...DEFAULT_TUNING };
const viewTuning: ViewTuning = { ...DEFAULT_VIEW };

const view = new View(document.body);
const input = new InputSource(view.renderer.domElement);
const audio = new GameAudio();
window.addEventListener('resize', () => view.resize());
const applySettings = (): void => {
  audio.setVolume(platformMuted() ? 0 : save.settings.volume);
  input.sensitivity = save.settings.sens;
  $('fps').hidden = !save.settings.fps;
};
applySettings();

const panel = $('panel');
if (!__PORTAL_BUILD__) {
  addSection(panel, 'Sim (tuning.json)', 'surfrun.tuning', DEFAULT_TUNING, liveTuning);
  addSection(panel, 'Camera', 'surfrun.view', DEFAULT_VIEW, viewTuning);
}

// --- run state ----------------------------------------------------------------
type Phase = 'menu' | 'run' | 'replay' | 'pause' | 'over' | 'offer';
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
const lockedShown = new Set<string>();
let runStart = 0;
let runTricks = 0;
const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
view.setCourse(course);

/** Endless course id: 'endless' (every biome, older replays) or 'endless:<id>+<id>'. */
const endlessId = (pool: LevelData[]): string => `endless:${pool.map((l) => l.id).join('+')}`;
function endlessPool(id: string): LevelData[] {
  if (id === 'endless') return ALL_LEVELS;
  const ids = id.slice('endless:'.length).split('+');
  return ALL_LEVELS.filter((l) => ids.includes(l.id));
}
const poolName = (pool: LevelData[]): string => (pool.length === 1 ? pool[0]!.name : 'World Tour');
let endlessCourseId = 'endless';

function load(i: number, t: Tuning, endlessSeed: number, endlessOf = endlessCourseId): void {
  levelIndex = i;
  seed = endlessSeed;
  tuning = t;
  if (i === ENDLESS) {
    endlessCourseId = endlessOf;
    const pool = endlessPool(endlessOf);
    course = { ...buildEndless(pool, seed, tuning), id: endlessOf };
    levelName = poolName(pool);
  } else {
    course = compileLevel(LEVELS[i]!, tuning);
    levelName = LEVELS[i]!.name;
  }
  state = createState(course, tuning);
  taken.clear();
  view.setCourse(course);
  shownBiome = course.segs[0]!.biome;
  lockedShown.clear();
  hud.toast.style.opacity = '0';
  toastUntil = 0;
  $('prog').hidden = i === ENDLESS;
}

function surf(biome: string): void {
  save.biome = biome;
  persist();
  endlessCourseId = endlessId(biome ? ALL_LEVELS.filter((l) => l.id === biome) : openBiomes());
  start(ENDLESS);
}

function start(i: number): void {
  const t = { ...applyBoard(liveTuning, board()), trickLevel: playerLevel(save.xp) };
  load(i, t, i === ENDLESS ? Math.floor(Math.random() * 2 ** 31) : 0);
  recorder = new Recorder();
  adContinues = 0;
  midgameAttempted = false;
  midgameAdPending = false;
  rewardedAdPending = false;
  runTricks = 0;
  playback = null;
  phase = 'run';
  runStart = performance.now();
  track('run_start', { level: course.id, board: save.board, plevel: t.trickLevel, seed });
  gameplayStart();
  hideScreen();
}

function startReplay(inputReplay: Replay): void {
  let r: Replay;
  try { r = validateReplay(inputReplay); }
  catch (err) { showMessage('Could not load replay', esc(String(err))); return; }
  const endless = r.level === 'endless' || r.level.startsWith('endless:');
  if (endless && r.level !== 'endless') {
    const ids = r.level.slice('endless:'.length).split('+');
    if (!ids.length || ids.some((id) => !ALL_LEVELS.some((level) => level.id === id))) {
      return showMessage('Replay level not found', 'This replay refers to an unknown endless-mode biome.');
    }
  }
  const i = endless ? ENDLESS : LEVELS.findIndex((l) => l.id === r.level);
  if (i !== ENDLESS && i < 0) return showMessage('Replay level not found', `This replay is for "${r.level}".`);
  load(i, r.tuning, r.seed ?? 0, endless ? r.level : undefined);
  playback = { replay: r, inputs: decodeFrames(r.frames), i: 0 };
  phase = 'replay';
  gameplayStart();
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

const wallet = (): string => `<p class="wallet">● ${save.coins} coins · ◆ ${save.gems} gems</p>`;

function showMenu(): void {
  phase = 'menu';
  const due = dailyDue(save.meta, today());
  if (due) return showDaily(due);
  const lvl = playerLevel(save.xp);
  const cur = save.biome && biomeOpen(save.biome) ? ALL_LEVELS.find((l) => l.id === save.biome)! : null;
  const tour = openBiomes().length > 1;
  const best = save.best[endlessId(cur ? [cur] : openBiomes())];
  showScreen(
    `<h1>SURF RUN</h1><p class="sub">${cur ? esc(cur.name) : 'World Tour'}${best ? ` · best ${best.dist} m` : ''}</p>
     <div class="col">${btn('play', 'Surf!', 'primary')}
     ${btn('biomes', 'Choose a wave')}${tour ? btn('tour', 'World Tour (all your waves)') : ''}
     ${btn('levels', 'Challenges')}
     ${btn('store', 'Coin exchange')}${btn('shop', 'Board shop')}${btn('tricks', 'Trick book')}
     ${btn('settings', 'Settings')}
     ${__PORTAL_BUILD__ ? '' : '<a class="btn" href="./editor.html">Level editor</a>'}</div>
     <div class="missions"><b>Missions · score x${save.meta.mult}</b>${save.meta.missions.map((x) =>
       `<div class="${x.have >= x.goal ? 'ok' : ''}">${x.have >= x.goal ? '✔' : '○'} ${esc(x.text)} <span>${x.have}/${x.goal}</span></div>`).join('')}</div>
     ${wallet()}<p class="wallet">level ${lvl} · ${board().name}</p>`,
    {
      play: () => surf(cur ? cur.id : ''),
      biomes: showBiomes,
      tour: () => surf(''),
      levels: showLevels,
      store: () => showStore(showMenu),
      shop: showShop,
      tricks: showTricks,
      settings: () => showSettings(showMenu),
    },
  );
}

function showDaily(d: { day: number; coins: number; gems: number }): void {
  const days = CATALOG.daily.map((r, i) => {
    const x = r as { coins?: number; gems?: number };
    return `<div class="card ${i === d.day ? 'offer' : ''}"><b>Day ${i + 1}</b><span>${x.gems ? `◆ ${x.gems}` : `● ${x.coins}`}</span></div>`;
  }).join('');
  showScreen(`<h2>Daily reward</h2><p class="sub">Come back every day: miss one and it starts over.</p>
    <div class="cards days">${days}</div><div class="row">${btn('claim', 'Claim', 'primary')}</div>`, {
    claim: () => {
      save.coins += d.coins;
      save.gems += d.gems;
      claimDaily(save.meta, today(), d.day);
      track('daily', { day: d.day + 1 });
      audio.play('finish');
      persist();
      showMenu();
    },
  });
}

function showBiomes(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back: showMenu, store: () => showStore(showBiomes) };
  const cards = ALL_LEVELS.map((l) => {
    const open = biomeOpen(l.id);
    const p = PRICES[l.id] ?? { coins: 0, gems: 0 };
    const b = save.best[endlessId([l])];
    const unlock = (cur: 'coins' | 'gems'): void => {
      if (!spend(cur, p[cur], `biome:${l.id}`)) return showStore(showBiomes);
      save.biomes.push(l.id);
      persist();
      showBiomes();
    };
    acts[`go-${l.id}`] = () => surf(l.id);
    acts[`c-${l.id}`] = () => unlock('coins');
    acts[`g-${l.id}`] = () => unlock('gems');
    return `<div class="card" style="--sky:${l.sky};--water:${l.water}"><b>${esc(l.name)}</b>
      <span>${open ? (b ? `Best ${b.dist} m · ${b.score} pts` : 'Not surfed yet') : 'Locked'}</span>
      <div class="row">${open ? btn(`go-${l.id}`, 'Surf', 'primary')
        : btn(`c-${l.id}`, `● ${p.coins}`, '', save.coins < p.coins) + btn(`g-${l.id}`, `◆ ${p.gems}`, 'hot')}</div></div>`;
  }).join('');
  showScreen(`<h2>Choose a wave</h2>${wallet()}<div class="cards">${cards}</div>
    <div class="row">${btn('store', 'Coin exchange')}${btn('back', 'Back')}</div>`, acts);
}

function showStore(back: () => void): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back };
  const html = CATALOG.coinPacks.map((c) => {
    acts[c.id] = () => { if (spend('gems', c.gems, c.id)) { save.coins += c.coins; persist(); } showStore(back); };
    return `<div class="card"><b>● ${c.coins} coins</b><span>for ◆ ${c.gems}</span>${btn(c.id, `◆ ${c.gems}`, '', save.gems < c.gems)}</div>`;
  }).join('');
  showScreen(`<h2>Coin exchange</h2>${wallet()}<p class="sub">Earn gems by surfing endless waves, then exchange them for coins.</p>
    <div class="cards">${html}</div><div class="row">${btn('back', 'Back')}</div>`, acts);
}

function showLevels(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back: showMenu };
  const card = (i: number, title: string, sky: string, water: string, id: string): string => {
    const b = save.best[id];
    const open = unlocked(i);
    acts[`lvl${i}`] = () => start(i);
    const info = !open ? 'Locked: unlock this wave first' : b ? `Best ${b.score} pts · ${b.done ? 'finished' : `${b.dist} m`}` : 'Not played yet';
    return `<button class="card" data-act="lvl${i}" ${open ? '' : 'disabled'} style="--sky:${sky};--water:${water}">
      <b>${esc(title)}</b><span>${info}</span></button>`;
  };
  const cards = LEVELS.map((l, i) => card(
    i, `${BONUS.includes(l) ? 'Bonus' : l.id === 'custom' ? 'Test' : i + 1}. ${l.name}`, l.sky, l.water, l.id,
  )).join('');
  showScreen(`<h2>Challenges</h2><p class="sub">Authored waves with a finish line.</p>
    <div class="cards">${cards}</div><div class="row">${btn('back', 'Back')}</div>`, acts);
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
    const gemPrice = (CATALOG.boardGems as Record<string, number>)[b.id] ?? 0;
    acts[`g-${b.id}`] = () => {
      if (!spend('gems', gemPrice, `board:${b.id}`)) return showStore(showShop);
      save.boards.push(b.id);
      save.board = b.id;
      persist();
      showShop();
    };
    const label = save.board === b.id ? 'Selected' : owned ? 'Select' : `Buy · ${b.price} coins`;
    return `<div class="card board"><b>${b.name}</b><span>${b.desc}</span>
      <span class="stats">${stat('Carve', b.turn)}${stat('Landing', b.land)}${stat('Flat speed', 1 + b.flat)}</span>
      ${btn(`b-${b.id}`, label, save.board === b.id ? 'primary' : '', save.board === b.id || (!owned && save.coins < b.price))}
      ${owned ? '' : btn(`g-${b.id}`, `◆ ${gemPrice}`, 'hot')}</div>`;
  }).join('');
  showScreen(
    `<h2>Board shop</h2>${wallet()}<div class="cards">${cards}</div>
     <div class="row">${btn('back', 'Back')}</div>`, acts,
  );
}

const TRICK_LIST: Array<{ name: string; level: number; how: string }> = [
  { ...TRICKS.spin, how: 'A or D · drag sideways' },
  { ...TRICKS.grabs[0]!, how: 'J · hold still or second finger, left third' },
  { ...TRICKS.grabs[1]!, how: 'K · hold still or second finger, middle' },
  { ...TRICKS.flip, how: 'S · drag down' },
  { ...TRICKS.grabs[2]!, how: 'L · hold still or second finger, right third' },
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
     ${__PORTAL_BUILD__ ? '' : `${check('s-unlock', 'Unlock all levels (testing)', s.unlockAll)}
     <label class="set">Tester name <input id="s-tester" type="text" value="${esc(s.tester)}" placeholder="for beta data"></label>
     <label class="set">Load replay file <input id="s-import" type="file" accept="application/json,.json"></label>`}
     <div class="row">${__PORTAL_BUILD__ ? '' : `${btn('data', 'Export beta data')}${btn('tune', 'Tuning panel')}`}${btn('reset', 'Reset progress')}${btn('back', 'Back', 'primary')}</div>`,
    {
      back,
      ...( __PORTAL_BUILD__ ? {} : {
        data: () => showData(() => showSettings(back)),
        tune: () => { panel.hidden = !panel.hidden; },
      }),
      reset: () => {
        Object.assign(save, {
          coins: 0, gems: 0, biomes: [CAMPAIGN[0]!.id], biome: CAMPAIGN[0]!.id,
          starter: false, meta: newMeta(), xp: 0, best: {},
          boards: [BOARDS[0]!.id], board: BOARDS[0]!.id,
        });
        save.settings.unlockAll = false;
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
  if (!__PORTAL_BUILD__) {
    on('s-unlock', (el) => { s.unlockAll = el.checked; });
    on('s-tester', (el) => { s.tester = el.value.trim(); });
    $('s-import').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_REPLAY_FILE_BYTES) throw new Error('Replay file is larger than 5 MB.');
      const r = validateReplay(JSON.parse(await file.text()));
      lastReplay = r;
      startReplay(r);
    } catch (err) { showMessage('Could not load replay', esc(String(err))); }
    });
  }
}

function download(name: string, text: string): void {
  // Some hosts block downloads, so the text also goes to the clipboard.
  navigator.clipboard?.writeText(text).catch(() => {});
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

function pause(notifyPlatform = true): void {
  if (midgameAdPending || (phase !== 'run' && phase !== 'replay')) return;
  resumeTo = phase;
  phase = 'pause';
  if (notifyPlatform) gameplayStop();
  showScreen(
    `<h2>Paused</h2><div class="col">${btn('resume', 'Resume', 'primary')}${btn('restart', 'Restart')}
     ${btn('settings', 'Settings')}${btn('menu', 'Quit to menu')}</div>`,
    {
      resume: () => { phase = resumeTo; last = performance.now(); gameplayStart(); hideScreen(); },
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

function finish(afterMidgameAd = false): void {
  if (!afterMidgameAd && phase === 'run' && !midgameAttempted && platformReady()) {
    midgameAttempted = true;
    gameplayStop();
    let settled = false;
    const continueToResults = (): void => {
      if (settled) return;
      settled = true;
      midgameAdPending = false;
      applySettings();
      finish(true);
    };
    midgameAdPending = true;
    if (requestMidgameAd({
      adStarted: () => audio.setVolume(0),
      adFinished: continueToResults,
      adError: continueToResults,
    })) return;
    midgameAdPending = false;
  }
  gameplayStop();
  const wasRun = phase === 'run';
  const done = state.mode === 'done';
  const endless = levelIndex === ENDLESS;
  const mult = wasRun ? save.meta.mult : 1;
  const pts = score(state) * mult;
  let note = '';
  if (wasRun) {
    const m = applyRun(save.meta, {
      dist: Math.floor(state.s), tricks: runTricks, coins: state.coins, combo: state.bestCombo, runs: 1, score: pts,
    });
    for (const x of m.done) note += `<p class="ok">Mission done: ${esc(x.text)}</p>`;
    if (m.levelUp) note += `<p class="ok">All missions done! Score multiplier now x${save.meta.mult}</p>`;
    lastReplay = recorder.finish(course, tuning, state, endless ? seed : undefined);
    store.set('surfrun.replay', lastReplay);
    const before = playerLevel(save.xp);
    save.coins += state.coins;
    save.xp += pts;
    const gems = endless ? Math.floor(state.s / 1000) * CATALOG.gemsPerKm : 0;
    save.gems += gems;
    if (gems > 0) note += `<p class="ok">+${gems} ◆ for ${Math.floor(state.s / 1000)} km</p>`;
    const after = playerLevel(save.xp);
    const first = !save.best[course.id];
    const b = save.best[course.id];
    if (!b) {
      save.best[course.id] = { score: pts, dist: Math.floor(state.s), done };
    } else {
      if (pts > b.score) {
        note += '<p class="ok">New best score!</p>';
        b.score = pts;
      }
      b.dist = Math.max(b.dist, Math.floor(state.s));
      if (done) b.done = true;
    }
    if (after > before) {
      const got = TRICK_LIST.filter((t) => t.level > before && t.level <= after).map((t) => t.name);
      note += `<p class="ok">Level ${after}!${got.length ? ` New trick: ${got.join(', ')}` : ''}</p>`;
    }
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
     <table>${row('Score', mult > 1 ? `${pts} (x${mult})` : String(pts))}${row('Coins', `+${state.coins}${wasRun ? ` (total ${save.coins})` : ''}`)}
     ${endless && save.best[course.id] ? row('Best', `${save.best[course.id]!.dist} m · ${save.best[course.id]!.score} pts`) : ''}
     ${row('Distance', endless ? `${Math.floor(state.s)} m` : `${Math.floor(state.s)} m of ${course.length} m`)}
     ${row('Best combo', state.bestCombo > 0 ? `${state.bestCombo} tricks` : 'none')}
     ${state.mode === 'wiped' ? row('Wipeout', CAUSES[state.cause] ?? state.cause) : ''}</table>
     <div class="row">${done && next >= 0 ? btn('next', 'Next level', 'primary') + btn('retry', 'Play again') : btn('retry', 'Retry', 'primary')}
     ${btn('menu', 'Menu')}</div>
     <div class="row small">${lastReplay ? btn('replay', 'Watch replay') + btn('export', 'Export replay') : ''}</div>`,
    {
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
  if (code === 'Backquote' && !__PORTAL_BUILD__) { panel.hidden = !panel.hidden; return; }
  if (code === 'Escape' || code === 'KeyP') {
    if (phase === 'pause') actions.resume?.();
    else pause();
    return;
  }
  if (code === 'Enter' && !screen.hidden) screen.querySelector<HTMLElement>('.primary')?.click();
};
$('pause').addEventListener('click', pause);
view.renderer.domElement.addEventListener('pointerdown', () => audio.unlock());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(false); });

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
    if (state.lastTrick > 0 && phase === 'run') runTricks += 1;
    if (state.lastTrick > 0) toast(`${state.lastLabel}<br><b>+${Math.round(state.lastTrick)}</b>`, now);
    else if (state.lastLabel) toast(state.lastLabel, now);
  }
  if (state.locked && !lockedShown.has(state.locked)) {
    lockedShown.add(state.locked);
    const lv = [TRICKS.flip, ...TRICKS.grabs].find((k) => k.name === state.locked)?.level;
    toast(`${esc(state.locked)} unlocks at level ${lv}`, now);
  }
  const biome = course.segs[state.seg]!.biome;
  if (biome !== shownBiome) {
    shownBiome = biome;
    toast(`<b>${esc(course.biomes[biome]!.name)}</b>`, now);
  }
  if (state.event === 'wipe') audio.play('wipe');
  if (state.event === 'finish') audio.play('finish');
  if (state.event === 'wipe' && phase === 'run') offerContinue();
  else if (state.event === 'wipe' && playback?.replay.revives?.includes(state.tick)) { /* revived next tick */ }
  else if (state.event === 'wipe' || state.event === 'finish') finish();
}

let adContinues = 0;
let midgameAttempted = false;
let midgameAdPending = false;
let rewardedAdPending = false;
/** Wipeout in a live run: pay gems (doubling each time) or watch an ad to keep going. */
function offerContinue(): void {
  gameplayStop();
  phase = 'offer';
  const cost = CATALOG.continueGems * 2 ** state.revives;
  const ad = adContinues < CATALOG.adContinuesPerRun && platformReady();
  const go = (): void => {
    recorder.revive(state.tick);
    state = revive(state, course, tuning);
    track('continue', { level: course.id, n: state.revives, dist: Math.floor(state.s) });
    phase = 'run';
    last = performance.now();
    gameplayStart();
    hideScreen();
    toast('Keep surfing!', last);
  };
  showScreen(
    `<h2>Wipeout!</h2><p class="sub">${CAUSES[state.cause] ?? state.cause} · ${Math.floor(state.s)} m · ${score(state)} pts</p>
     <div class="col">${btn('gems', `Continue · ◆ ${cost}`, 'primary', save.gems < cost)}
     ${ad ? btn('ad', 'Continue · watch a rewarded ad', 'primary') : ''}
     ${btn('end', 'End run')}</div>${wallet()}`,
    {
      gems: () => { if (spend('gems', cost, 'continue')) go(); },
      ad: () => {
        if (rewardedAdPending) return;
        rewardedAdPending = true;
        screen.querySelectorAll('button').forEach((button) => { button.disabled = true; });
        let settled = false;
        const accepted = requestRewardedAd({
          adStarted: () => audio.setVolume(0),
          adFinished: () => {
            if (settled) return;
            settled = true;
            rewardedAdPending = false;
            applySettings();
            adContinues += 1;
            track('ad_reward', { placement: 'continue' });
            go();
          },
          adError: () => {
            if (settled) return;
            settled = true;
            rewardedAdPending = false;
            applySettings();
            offerContinue();
            toast('No ad available. No reward was used.', performance.now());
          },
        });
        if (!accepted && !settled) {
          settled = true;
          rewardedAdPending = false;
          applySettings();
          offerContinue();
          toast('Rewarded ads are unavailable here.', performance.now());
        }
      },
      store: () => showStore(offerContinue),
      end: () => { phase = 'run'; finish(); },
    },
  );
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
        if (state.mode === 'wiped' && playback.replay.revives?.includes(state.tick)) state = revive(state, course, tuning);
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

  hud.toast.style.opacity = now < toastUntil ? '1' : '0';
  hud.gap.style.width = `${(100 * state.gap) / tuning.maxGap}%`;
  hud.gap.classList.toggle('danger', state.gap < tuning.barrelBonusGap);
  hud.prog.style.width = `${(100 * state.s) / course.length}%`;
  hud.stats.textContent = `${score(state)} pts${save.meta.mult > 1 && phase === 'run' ? ` x${save.meta.mult}` : ''}` + (levelIndex === ENDLESS ? `  ·  ${Math.floor(state.s)} m` : '') +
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
void initPlatform(() => applySettings()).finally(() => { loadingStop(); showMenu(); });

if (!__PORTAL_BUILD__) Object.assign(window, { __surf: { get state() { return state; }, get course() { return course; }, get phase() { return phase; } } });

