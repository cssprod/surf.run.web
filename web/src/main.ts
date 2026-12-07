import {
  DEFAULT_TUNING, Recorder, createState, decodeFrames, quantize, replayMatches, score, step,
  type Input, type Level, type Replay, type SimState, type Tuning,
} from '@sim';
import greybox from '../../levels/greybox.json';
import { InputSource } from './input';
import { addSection, store } from './panel';
import { DEFAULT_VIEW, View, type ViewTuning } from './view';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const level: Level = greybox;
const liveTuning: Tuning = { ...DEFAULT_TUNING };
const viewTuning: ViewTuning = { ...DEFAULT_VIEW };

const view = new View(document.body);
const input = new InputSource(view.renderer.domElement);
window.addEventListener('resize', () => view.resize());

// --- tuning panel -----------------------------------------------------------
const panel = $('panel');
addSection(panel, 'Sim (tuning.json)', 'surfrun.tuning', DEFAULT_TUNING, liveTuning);
addSection(panel, 'Camera', 'surfrun.view', DEFAULT_VIEW, viewTuning);
const togglePanel = (): void => { panel.hidden = !panel.hidden; };
$('gear').addEventListener('click', togglePanel);

// --- run state --------------------------------------------------------------
type Phase = 'ready' | 'run' | 'replay' | 'over';
let phase: Phase = 'ready';
let tuning: Tuning = liveTuning;
let state: SimState = createState(tuning);
let recorder = new Recorder();
let lastInput: Input = quantize({ carve: 0, stall: false, spin: 0, grab: false });
let lastReplay: Replay | null = store.get<Replay[]>('surfrun.replays', [])[0] ?? null;
let playback: { replay: Replay; inputs: Input[]; i: number } | null = null;
let overAt = 0;
let trickFlash = 0;

const CAUSES: Record<string, string> = {
  foam: 'Caught by the foam ball',
  landing: 'Bad landing',
  rock: 'Hit a rock',
};
const overlay = $('overlay');
const msg = $('msg');
const buttons = $('buttons');
function show(html: string, withButtons: boolean): void {
  msg.innerHTML = html;
  buttons.hidden = !withButtons;
  overlay.hidden = false;
}
show(
  '<h1>SURF RUN</h1><p>grey-box prototype</p>' +
  '<p><b>Keys</b> W/S carve · Space stall · in the air A/D spin, J/K grab<br>' +
  '<b>Touch</b> drag up/down to carve · hold still to stall · in the air drag sideways to spin, second finger to grab</p>' +
  '<p>Carve up the wall and drop back down to pump speed. Stay ahead of the foam.</p>' +
  '<p class="go">Tap or press Enter to start</p>',
  false,
);

function start(): void {
  tuning = liveTuning;
  state = createState(tuning);
  recorder = new Recorder();
  playback = null;
  phase = 'run';
  overlay.hidden = true;
}

function startReplay(r: Replay): void {
  tuning = r.tuning;
  state = createState(tuning);
  playback = { replay: r, inputs: decodeFrames(r.frames), i: 0 };
  phase = 'replay';
  overlay.hidden = true;
}

function finish(): void {
  overAt = performance.now();
  let note = '';
  if (phase === 'run') {
    lastReplay = recorder.finish(level, tuning, state);
    store.set('surfrun.replays', [lastReplay, ...store.get<Replay[]>('surfrun.replays', [])].slice(0, 10));
  } else if (playback) {
    note = replayMatches(playback.replay, state)
      ? '<p class="ok">Replay matched the recorded result</p>'
      : '<p class="bad">Replay DIVERGED from the recorded result</p>';
  }
  phase = 'over';
  show(
    `<h1>${CAUSES[state.cause] ?? 'Run over'}</h1>` +
    `<p>${Math.floor(state.s)} m · score ${score(state)} · ${(state.tick / tuning.tickHz).toFixed(1)} s</p>` +
    note + '<p class="go">Tap or press Enter to retry</p>',
    true,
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

$('b-replay').addEventListener('click', () => lastReplay && startReplay(lastReplay));
$('b-export').addEventListener('click', exportReplay);
($('import') as HTMLInputElement).addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    const r = JSON.parse(await file.text()) as Replay;
    if (r.version !== 1 || !Array.isArray(r.frames)) throw new Error('not a replay');
    lastReplay = r;
    startReplay(r);
  } catch (err) {
    show(`<h1>Could not load replay</h1><p>${String(err)}</p>`, false);
    phase = 'over';
  }
});

input.onPress = (code) => {
  if (code === 'Backquote') return togglePanel();
  if (phase === 'run') return;
  if (phase === 'replay') {
    if (code === 'Escape') finish();
    return;
  }
  if (code === 'KeyR' && lastReplay) return startReplay(lastReplay);
  if (code === 'KeyE') return exportReplay();
  const go = code === 'Enter' || code === 'Space' || code === 'Pointer';
  if (go && (phase === 'ready' || performance.now() - overAt > 600)) start();
};

// --- main loop: fixed-step sim, render every frame --------------------------
const hud = { gap: $('gapfill'), stats: $('stats'), trick: $('trick'), fps: $('fps') };
let acc = 0;
let last = performance.now();
let fps = 60;

view.renderer.setAnimationLoop((now) => {
  const frameDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(frameDt, 1e-4) - fps) * 0.05;
  const dt = 1 / tuning.tickHz;
  if (phase === 'run' || phase === 'replay') {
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
      state = step(state, lastInput, tuning, level);
      if (state.event === 'land' && state.lastTrick > 0) {
        hud.trick.textContent = `+${Math.round(state.lastTrick)}`;
        trickFlash = now + 1200;
      }
      if (state.event === 'wipe') finish();
    }
  }
  hud.trick.style.opacity = now < trickFlash ? '1' : '0';
  hud.gap.style.width = `${(100 * state.gap) / tuning.maxGap}%`;
  hud.gap.classList.toggle('danger', state.gap < tuning.barrelBonusGap);
  hud.stats.textContent =
    `${Math.floor(state.s)} m   ${score(state)} pts   ${state.v.toFixed(1)} m/s` +
    (phase === 'replay' ? '   REPLAY (Esc to stop)' : '');
  hud.fps.textContent = `${fps.toFixed(0)} fps`;
  view.render(state, tuning, level, viewTuning, lastInput.carve, frameDt);
});
