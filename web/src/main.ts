import {
  DEFAULT_TUNING, Recorder, comboMult, compileLevel, createState, decodeFrames, quantize,
  replayMatches, score, step,
  type Course, type Input, type LevelData, type Replay, type SimState, type Tuning,
} from '@sim';
import cove from '../../levels/sunset-cove.json';
import coral from '../../levels/coral-shallows.json';
import { GameAudio } from './audio';
import { InputSource } from './input';
import { ITEM_STYLE } from './items';
import { addSection, store } from './panel';
import { DEFAULT_VIEW, View, type ViewTuning } from './view';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- data ---------------------------------------------------------------------
const custom = store.get<LevelData | null>('surfrun.custom', null);
const LEVELS: LevelData[] = [cove, coral, ...(custom?.chunks?.length ? [{ ...custom, id: 'custom', name: `${custom.name} (editor)` }] : [])];

interface Save {
  coins: number;
  best: Record<string, { score: number; dist: number; done: boolean }>;
  settings: { volume: number; sens: number; fps: boolean };
}
const save: Save = { coins: 0, best: {}, settings: { volume: 0.7, sens: 1, fps: false } };
{
  const s = store.get<Partial<Save>>('surfrun.save', {});
  save.coins = s.coins ?? 0;
  Object.assign(save.best, s.best);
  Object.assign(save.settings, s.settings);
}
const persist = (): void => store.set('surfrun.save', save);
const unlocked = (i: number): boolean =>
  i === 0 || LEVELS[i]!.id === 'custom' || !!save.best[LEVELS[i - 1]!.id]?.done;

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

const panel = $('panel');
addSection(panel, 'Sim (tuning.json)', 'surfrun.tuning', DEFAULT_TUNING, liveTuning);
addSection(panel, 'Camera', 'surfrun.view', DEFAULT_VIEW, viewTuning);

// --- run state ----------------------------------------------------------------
type Phase = 'menu' | 'run' | 'replay' | 'pause' | 'over';
let phase: Phase = 'menu';
let resumeTo: Phase = 'run';
let levelIndex = 0;
let levelData: LevelData = LEVELS[0]!;
let tuning: Tuning = liveTuning;
let course: Course = compileLevel(levelData, tuning);
let state: SimState = createState(course, tuning);
let recorder = new Recorder();
let lastInput: Input = { carve: 0, stall: false, spin: 0, grab: 0 };
let lastReplay: Replay | null = store.get<Replay | null>('surfrun.replay', null);
let playback: { replay: Replay; inputs: Input[]; i: number } | null = null;
const taken = new Set<number>();
let trickFlash = 0;
view.setLevel(levelData, course);

function load(i: number, t: Tuning): void {
  levelIndex = i;
  levelData = LEVELS[i]!;
  tuning = t;
  course = compileLevel(levelData, tuning);
  state = createState(course, tuning);
  taken.clear();
  view.setLevel(levelData, course);
  hud.trick.style.opacity = '0';
  trickFlash = 0;
}

function start(i: number): void {
  load(i, liveTuning);
  recorder = new Recorder();
  playback = null;
  phase = 'run';
  hideScreen();
}

function startReplay(r: Replay): void {
  const i = LEVELS.findIndex((l) => l.id === r.level);
  if (i < 0) return showMessage('Replay level not found', `This replay is for "${r.level}".`);
  load(i, r.tuning);
  playback = { replay: r, inputs: decodeFrames(r.frames), i: 0 };
  phase = 'replay';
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
const btn = (act: string, label: string, cls = ''): string =>
  `<button data-act="${act}" class="${cls}">${label}</button>`;

function showMenu(): void {
  phase = 'menu';
  showScreen(
    `<h1>SURF RUN</h1><p class="sub">vertical slice · placeholder art</p>
     <div class="col">${btn('play', 'Play', 'primary')}${btn('levels', 'Level select')}${btn('settings', 'Settings')}
     <a class="btn" href="./editor.html">Level editor</a></div>
     <p class="wallet">● ${save.coins} coins</p>`,
    {
      play: () => start(Math.max(0, LEVELS.findIndex((l, i) => unlocked(i) && !save.best[l.id]?.done))),
      levels: showLevels,
      settings: () => showSettings(showMenu),
    },
  );
}

function showLevels(): void {
  phase = 'menu';
  const acts: Record<string, () => void> = { back: showMenu };
  const cards = LEVELS.map((l, i) => {
    const b = save.best[l.id];
    const open = unlocked(i);
    acts[`lvl${i}`] = () => start(i);
    return `<button class="card" data-act="lvl${i}" ${open ? '' : 'disabled'} style="--sky:${l.sky};--water:${l.water}">
      <b>${i + 1}. ${l.name}</b>
      <span>${!open ? 'Locked: finish the level before' : b ? `Best ${b.score} pts · ${b.done ? 'finished' : `${b.dist} m`}` : 'Not played yet'}</span>
    </button>`;
  }).join('');
  showScreen(`<h2>Levels</h2><div class="cards">${cards}</div><div class="row">${btn('back', 'Back')}</div>`, acts);
}

function showSettings(back: () => void): void {
  const s = save.settings;
  showScreen(
    `<h2>Settings</h2>
     <label class="set">Sound volume <input id="s-vol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></label>
     <label class="set">Touch sensitivity <input id="s-sens" type="range" min="0.5" max="2" step="0.1" value="${s.sens}"></label>
     <label class="set">Show frame rate <input id="s-fps" type="checkbox" ${s.fps ? 'checked' : ''}></label>
     <label class="set">Load replay file <input id="s-import" type="file" accept="application/json,.json"></label>
     <div class="row">${btn('tune', 'Tuning panel')}${btn('reset', 'Reset progress')}${btn('back', 'Back', 'primary')}</div>`,
    {
      back,
      tune: () => { panel.hidden = !panel.hidden; },
      reset: () => { save.coins = 0; save.best = {}; persist(); back(); },
    },
  );
  const on = (id: string, fn: (el: HTMLInputElement) => void): void =>
    $(id).addEventListener('input', (e) => { fn(e.target as HTMLInputElement); applySettings(); persist(); });
  on('s-vol', (el) => { s.volume = Number(el.value); });
  on('s-sens', (el) => { s.sens = Number(el.value); });
  on('s-fps', (el) => { s.fps = el.checked; });
  $('s-import').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const r = JSON.parse(await file.text()) as Replay;
      if (r.version !== 2 || !Array.isArray(r.frames)) throw new Error('not a version 2 replay file');
      lastReplay = r;
      startReplay(r);
    } catch (err) { showMessage('Could not load replay', String(err)); }
  });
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
    `<h2>Paused</h2><div class="col">${btn('resume', 'Resume', 'primary')}${btn('restart', 'Restart level')}
     ${btn('settings', 'Settings')}${btn('menu', 'Quit to menu')}</div>`,
    {
      resume: () => { phase = resumeTo; last = performance.now(); hideScreen(); },
      restart: () => start(levelIndex),
      settings: () => showSettings(() => { phase = resumeTo; pause(); }),
      menu: showMenu,
    },
  );
}

const CAUSES: Record<string, string> = {
  foam: 'Caught by the foam ball',
  landing: 'Bad landing',
  rock: 'Hit a reef rock',
  coral: 'Hit a coral head',
};

function finish(): void {
  const wasRun = phase === 'run';
  const done = state.mode === 'done';
  const pts = score(state);
  let note = '';
  if (wasRun) {
    lastReplay = recorder.finish(course, tuning, state);
    store.set('surfrun.replay', lastReplay);
    save.coins += state.coins;
    const b = save.best[levelData.id];
    if (!b || pts > b.score) {
      note = b ? '<p class="ok">New best score!</p>' : '';
      save.best[levelData.id] = { score: pts, dist: Math.floor(state.s), done: done || !!b?.done };
    } else if (done) b.done = true;
    persist();
  } else if (playback) {
    note = replayMatches(playback.replay, state)
      ? '<p class="ok">Replay matched the recorded result</p>'
      : '<p class="bad">Replay DIVERGED from the recorded result</p>';
  }
  phase = 'over';
  const next = levelIndex + 1 < LEVELS.length && unlocked(levelIndex + 1) ? levelIndex + 1 : -1;
  const row = (k: string, v: string): string => `<tr><td>${k}</td><td>${v}</td></tr>`;
  showScreen(
    `<h2>${done ? `${levelData.name} complete!` : state.mode === 'wiped' ? 'Wipeout' : 'Replay stopped'}</h2>${note}
     <table>${row('Score', String(pts))}${row('Coins', `+${state.coins}${wasRun ? ` (total ${save.coins})` : ''}`)}
     ${row('Distance', `${Math.floor(state.s)} m of ${course.length} m`)}${row('Best combo', state.bestCombo > 0 ? `${state.bestCombo} tricks` : 'none')}
     ${state.mode === 'wiped' ? row('Wipeout', CAUSES[state.cause] ?? state.cause) : ''}</table>
     <div class="row">${done && next >= 0 ? btn('next', 'Next level', 'primary') + btn('retry', 'Play again') : btn('retry', 'Retry', 'primary')}
     ${btn('levels', 'Levels')}</div>
     <div class="row small">${lastReplay ? btn('replay', 'Watch replay') + btn('export', 'Export replay') : ''}</div>`,
    {
      next: () => start(next),
      retry: () => start(levelIndex),
      levels: showLevels,
      replay: () => lastReplay && startReplay(lastReplay),
      export: exportReplay,
    },
  );
}

function exportReplay(): void {
  if (!lastReplay) return;
  // Some hosts block downloads, so the JSON also goes to the clipboard.
  navigator.clipboard?.writeText(JSON.stringify(lastReplay)).catch(() => {});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(lastReplay)], { type: 'application/json' }));
  a.download = `surfrun-${lastReplay.level}-${Math.floor(lastReplay.expect.s)}m.json`;
  a.click();
  URL.revokeObjectURL(a.href);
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

// --- tutorial prompts ---------------------------------------------------------
const PROMPTS: Record<string, [string, string]> = {
  carve: ['Hold W to carve up the wave. Let go and the wave pulls you back down.', 'Drag up to carve up the wave. Let go and the wave pulls you back down.'],
  pump: ['Pump for speed: carve up with W, then drop back down with S. Follow the coins.', 'Pump for speed: drag up to climb, then drag down to drop. Follow the coins.'],
  rock: ['Rocks sit in the trough. Carve up the wall to go around them.', 'Rocks sit in the trough. Carve up the wall to go around them.'],
  launch: ['Launch! Hold W all the way up to the orange lip.', 'Launch! Drag up and hold, all the way to the orange lip.'],
  trick: ['In the air: A or D to spin, S to backflip, J K L to grab. Land straight!', 'In the air: drag sideways to spin, second finger to grab. Land straight!'],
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

// --- main loop: fixed-step sim, render every frame ----------------------------
const hud = {
  gap: $('gapfill'), prog: $('progfill'), stats: $('stats'), coins: $('coins'), combo: $('combo'),
  comboFill: $('combofill'), powers: $('powers'), prompt: $('prompt'), trick: $('trick'), fps: $('fps'),
};
let acc = 0;
let last = performance.now();
let fps = 60;

function onTick(now: number): void {
  for (const i of state.hits) {
    const type = course.items[i]!.t;
    const kind = ITEM_STYLE[type]?.kind;
    if (kind !== 'hazard') taken.add(i);
    audio.play(kind === 'power' ? 'power' : type);
  }
  if (state.event === 'launch') audio.play('launch');
  if (state.event === 'land') {
    audio.play(state.lastTrick > 0 ? 'trick' : 'land');
    if (state.lastTrick > 0) {
      hud.trick.innerHTML = `${state.lastLabel}<br><b>+${Math.round(state.lastTrick)}</b>`;
      trickFlash = now + 1400;
    }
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

  hud.trick.style.opacity = now < trickFlash ? '1' : '0';
  hud.gap.style.width = `${(100 * state.gap) / tuning.maxGap}%`;
  hud.gap.classList.toggle('danger', state.gap < tuning.barrelBonusGap);
  hud.prog.style.width = `${(100 * state.s) / course.length}%`;
  hud.stats.textContent = `${score(state)} pts` + (phase === 'replay' ? '  ·  REPLAY' : '');
  hud.coins.textContent = `● ${state.coins}`;
  hud.combo.hidden = state.combo <= 0;
  if (state.combo > 0) {
    hud.combo.firstChild!.textContent = `x${comboMult(state.combo + 1, tuning).toFixed(1)} next trick`;
    hud.comboFill.style.width = `${(100 * state.comboT) / tuning.comboTimeMax}%`;
  }
  const chips: string[] = [];
  if (state.foilT > 0) chips.push(`<i style="background:#2f6bff">FOIL ${state.foilT.toFixed(1)}</i>`);
  if (state.magnetT > 0) chips.push(`<i style="background:#ff2f6b">MAGNET ${state.magnetT.toFixed(1)}</i>`);
  if (state.nitroT > 0) chips.push(`<i style="background:#ff9a1f">NITRO ${state.nitroT.toFixed(1)}</i>`);
  if (state.stunT > 0) chips.push('<i style="background:#d94bff">STUNNED</i>');
  const seg = course.segs[state.seg]!;
  if (state.s >= seg.close0 - 40 && state.s < seg.close1) chips.push('<i style="background:#14324a">CLOSE-OUT</i>');
  const chipHtml = chips.join('');
  if (hud.powers.innerHTML !== chipHtml) hud.powers.innerHTML = chipHtml;
  const prompt = playing ? currentPrompt() : '';
  if (hud.prompt.textContent !== prompt) hud.prompt.textContent = prompt;
  hud.prompt.hidden = !prompt;
  if (save.settings.fps) hud.fps.textContent = `${fps.toFixed(0)} fps`;
  view.render(state, tuning, course, viewTuning, lastInput.carve, frameDt, taken);
});

showMenu();

// Read-only hook for automated play-tests and bug reports.
Object.assign(window, { __surf: { get state() { return state; }, get course() { return course; }, get phase() { return phase; } } });
