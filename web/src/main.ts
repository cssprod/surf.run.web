// Boot: create the store, scene, controls, audio and router, wire them
// together, and start the loop. Everything else lives in app/ (module map in
// docs/ART_DIRECTION.md "Code shape").
import { DEFAULT_TUNING, type LegacyLevel, type LevelData, type Tuning } from '@sim';
import { daysOf, openDay, pickProvider } from '@meta/index';
import { GameAudio } from './audio';
import { setHaptics, vibrate } from './haptics';
import { Controls } from './input/index';
import { addSection, store as panelStore } from './panel';
import { Scene } from './scene/index';
import { setTrackSink, track } from './track';
import { lifecycle, platform } from './platform/index';
import { installErrorReporting } from './platform/errors';
import { Fx } from './app/fx';
import { Hud } from './app/hud';
import { Prompts, setStickSide } from './app/prompts';
import { Router } from './app/router';
import { Run } from './app/run';
import { sharedStore } from './app/shared-store';
import { app, CUSTOM_KEY, deviceNow, exposeDebug, levelList } from './app/state';
import { Store, localKV } from './app/store';
import { Toasts } from './app/toasts';
import { runLoading } from './app/screens/loading';
import { tiltSens } from './app/screens/settings';
// the screens register themselves with the router
import './app/screens/home';
import './app/screens/levels';
import './app/screens/pause';
import './app/screens/wipeout';
import './app/screens/results';
import './app/screens/settings';
import './app/screens/shop';
import './app/screens/today';
import './app/screens/tricks';
import './app/screens/ranks';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- platform (docs/ROADMAP.md, Phase 5): the portal SDK, error reports, analytics ----
installErrorReporting(platform, __BUILD__, (r) => track('error', { ...r }));
setTrackSink((e, data) => platform.analytics(e, data));
void platform.init();

/** UI-only: how long a notice stays (ms). */
const NOTICE_MS = 2600;

// --- services --------------------------------------------------------------------
const kv = localKV();
const randomSeed = (): number => {
  const a = new Uint32Array(1);
  try { crypto.getRandomValues(a); } catch { a[0] = Math.floor(Math.random() * 2 ** 32); }
  return a[0]!;
};
app.store = new Store(kv, randomSeed);
app.now = () => Date.now();
app.days = () => daysOf(Date.now(), -new Date().getTimezoneOffset());
app.random = () => Math.random();
// the developer panel's tuning (key `): a new storage key, so overrides of the old sim never leak in
const TUNING_KEY = 'surfrun.tuning2';
const liveTuning: Tuning = { ...DEFAULT_TUNING };
app.liveTuning = liveTuning;
app.levels = levelList(panelStore.get<LevelData | LegacyLevel | null>(CUSTOM_KEY, null));
app.provider = pickProvider(app.store.save, sharedStore(), app.store.board, () => app.days().utc);
{
  const d = openDay(app.store.save, app.days().local);
  if (d.newDay) app.store.set(d.save);
}

const game = $('game');
app.scene = new Scene(game, DEFAULT_TUNING);
app.controls = new Controls();
app.audio = new GameAudio();
const hud = new Hud();
const toasts = new Toasts($('trick'));
const prompts = new Prompts($('prompt'), (id) => app.store.save.seen.includes(id));
const fx = new Fx(app.audio, toasts, prompts, $('flash'));

// notices: one short line over anything
let noticeTimer = 0;
app.notice = (text: string): void => {
  const el = $('notice');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { el.hidden = true; }, NOTICE_MS);
};

// --- router ------------------------------------------------------------------------
app.router = new Router($('screen'), $('backdrop'), {
  click(_act, back) {
    app.audio.unlock();
    app.audio.startMusic();
    app.audio.play(back ? 'back' : 'click');
    vibrate('tap');
  },
  layer(layer, music) {
    const h = $('hud');
    // the HUD shows in a run; under a sheet over the run it fades; on menus it is gone
    const inRun = app.phase === 'run' || app.phase === 'pause' || app.phase === 'wiped' || app.phase === 'over';
    h.classList.toggle('hide', !inRun || layer === 'menu' || layer === 'home');
    h.classList.toggle('dim', layer === 'run');
    document.body.classList.toggle('inrun', layer === null);
    if (music) { app.audio.setScene(music); fx.forgetMusic(); }
  },
});

// --- settings ----------------------------------------------------------------------
let tiltWarned = false;
app.applySettings = (): void => {
  const s = app.store.save.settings;
  app.audio.setMusicVolume(s.music);
  app.audio.setSfxVolume(s.sfx);
  setHaptics(s.haptics);
  app.controls.setOptions({
    steering: s.control, analogTouch: s.touchAnalog, sensitivity: s.sens, holdAssist: s.holdAssist,
    tiltSensitivity: tiltSens(s), tiltDeadDeg: s.tiltDead, invertTilt: s.tiltInvert,
  });
  app.scene.setQuality(s.quality);
  hud.setPadSide(s.buttons);
  hud.setSticks(s.control === 'sticks');
  app.controls.setSide(s.buttons);
  setStickSide(s.buttons);
  syncPadView();
  fx.opts.flashes = s.flashes;
  document.body.classList.toggle('reduce-motion', s.reduceMotion);
  document.body.classList.toggle('high-contrast', s.highContrast);
};

// --- controls ----------------------------------------------------------------------
app.controls.attach(game);
app.controls.bindButtons({ pad: [hud.padEl], grab: [hud.grabEl] });
app.controls.setPadEl(hud.padEl);
app.controls.onButton = (_action, down) => {
  // pressed looks come from controls.state in hud.update; here sound unlock and a tap (also on the pad's swipe)
  if (down) { app.audio.unlock(); vibrate('tap'); }
};
app.controls.onAction = (a) => {
  app.audio.unlock();
  if (a === 'pause') {
    if (app.phase === 'run') app.run.pause();
    else if (app.phase === 'pause' && app.router.current === 'pause') app.run.resume();
    else app.router.back();
  } else if (a === 'retry') {
    if (app.phase === 'run' || app.phase === 'pause') app.run.restart();
    else if (app.router.current === 'wipeout') void app.run.finish('retry');
  } else if (a === 'confirm') app.router.confirm();
};
app.controls.onTilt = (status) => {
  if (status === 'fallback' && !tiltWarned) {
    tiltWarned = true;
    app.notice("Tilt isn't available here. Using touch.");
  }
  if (status === 'lost' && app.phase === 'run') {
    app.run.pause();
    app.notice('Tilt stopped. Using touch.');
  }
  if (app.router.current === 'settings') app.router.refresh();
};
game.addEventListener('pointerdown', () => app.audio.unlock());
$('pause').addEventListener('click', () => app.run.pause());
// the picture slides away from the on-screen cluster (none for keyboard and gamepad players)
function syncPadView(): void {
  const d = app.controls.state.device;
  const shown = d !== 'keyboard' && d !== 'gamepad' && app.store.save.settings.control !== 'sticks';
  app.scene.setPadSide(!shown ? 0 : app.store.save.settings.buttons === 'right' ? 1 : -1);
}
// the device in use: on-screen buttons only for touch players
let shownDevice = '';
const syncDevice = (): void => {
  const d = app.controls.state.device;
  if (d === shownDevice) return;
  shownDevice = d;
  hud.setPads(d !== 'keyboard' && d !== 'gamepad');
  syncPadView();
  if (d !== 'none') track('control', { mode: d, scheme: app.store.save.settings.control });
};

// --- page lifecycle ----------------------------------------------------------------
window.addEventListener('resize', () => app.scene.resize());
window.addEventListener('pagehide', () => app.run?.trackLeft());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (app.phase === 'run') app.run.pause();
    app.controls.releaseAll();
    app.audio.suspend();
  } else app.audio.resume();
});

// --- developer tuning panel (key `) ------------------------------------------------
const panel = $('panel');
addSection(panel, 'Sim tuning: sim/data/tuning.json', TUNING_KEY, DEFAULT_TUNING as unknown as Record<string, number>, liveTuning as unknown as Record<string, number>,
  'Every key of sim/data/tuning.json. Changes apply from the next run. Copy JSON gives the whole file: paste it into sim/data/tuning.json, then run npm run handoff.');
window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') panel.hidden = !panel.hidden; });

// --- the loop ----------------------------------------------------------------------
app.run = new Run(hud, fx, toasts, prompts, deviceNow);
app.applySettings();
let last = performance.now();
app.scene.renderer.setAnimationLoop((now: number) => {
  const frameDt = Math.min(1, (now - last) / 1000);
  last = now;
  syncDevice();
  if (app.phase === 'pause' || (app.phase === 'menu' && app.router.isOpen)) app.controls.pollPad();
  app.run.frame(frameDt, now);
  // the portal hears gameplay start and stop in pairs: play is on only while a run is moving
  lifecycle.setPlaying(app.phase === 'run' && !document.hidden);
});

exposeDebug();
runLoading(() => app.run.warmed, () => {
  app.router.show('home');
  platform.loadingDone();
  if (app.store.newer) track('save_newer', {});
}, (p) => platform.loadingProgress(p));
