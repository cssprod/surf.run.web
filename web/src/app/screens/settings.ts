// Settings: steering (Touch / Tilt, asking for motion permission from the tap
// that picks Tilt), tilt calibrate and sensitivity, touch sensitivity, the
// side of the control cluster (power pad and GRAB), music and sound volume, vibration (only where
// the device has it), graphics quality, reduce motion, flashes; export of the
// beta log. Every change is written to the save at once.
import type { Settings } from '@meta/index';
import { exportEvents } from '../../track';
import { btn, seg, slider, toggle } from '../../ui';
import { register } from '../router';
import { app } from '../state';
import { titleBar } from './common';

/** UI-only: tilt sensitivity slider range, and the full-steer angle at sensitivity 1 (input/defaults.ts). */
export const TILT_UI = { min: 0.67, max: 2, fullDeg: 16, minDeg: 8, maxDeg: 24 };

/** save.settings.tiltRange is the full-steer angle in degrees; the slider shows sensitivity = 16 / angle. */
export const tiltSens = (s: Settings): number => {
  const deg = s.tiltRange >= TILT_UI.minDeg && s.tiltRange <= TILT_UI.maxDeg ? s.tiltRange : TILT_UI.fullDeg;
  return TILT_UI.fullDeg / deg;
};

const canVibrate = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

function set(patch: Partial<Settings>): void {
  const s = app.store.save;
  app.store.set({ ...s, settings: { ...s.settings, ...patch } });
  app.applySettings();
}

function download(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

register<{ back?: string }>('settings', {
  layer: 'menu',
  music: 'menu',
  render(p) {
    const back = p?.back ?? 'home';
    const s = app.store.save.settings;
    const tilt = s.control === 'tilt';
    const tiltLive = app.controls.state.steering === 'tilt';
    const tiltNote = tilt && !tiltLive && (app.controls.state.tilt === 'fallback' || app.controls.state.tilt === 'lost')
      ? '<p class="small warnline">Tilt isn\'t available here. Using touch.</p>' : '';
    return {
      html: `${titleBar('Settings', false)}
        <div class="panel settings">
          <h3 class="out">Controls</h3>
          <label class="stat">Mobile steering ${seg('control', [['touch', 'Touch'], ['tilt', 'Tilt']], s.control)}</label>
          ${tiltNote}
          ${tilt ? `${slider('s-tilt', 'Tilt sensitivity', TILT_UI.min, TILT_UI.max, 0.01, tiltSens(s))}
            <div class="row">${btn('calibrate', 'Calibrate tilt', { cls: 'sm', icon: 'tilt' })}</div>` : ''}
          ${slider('s-sens', 'Touch sensitivity', 0.5, 2, 0.05, s.sens)}
          <p class="small">Higher sensitivity takes less thumb movement to turn.</p>
          <label class="stat">Controls side ${seg('buttons', [['left', 'Left'], ['right', 'Right']], s.buttons)}</label>
          <p class="small">The POWER pad and GRAB sit on this side. Use your other thumb anywhere on the wave: drag left or right from where you touch to carve in that direction. Lift and touch again to recenter.</p>
          <h3 class="out">Sound</h3>
          ${slider('s-music', 'Music', 0, 1, 0.05, s.music)}
          ${slider('s-sfx', 'Sound effects', 0, 1, 0.05, s.sfx)}
          ${toggle('s-mute', 'Mute all audio', s.muted)}
          ${canVibrate() ? toggle('s-hap', 'Vibration', s.haptics) : ''}
          <h3 class="out">Screen</h3>
          <label class="stat">Graphics ${seg('quality', [['auto', 'Auto'], ['high', 'High'], ['medium', 'Med'], ['low', 'Low']], s.quality)}</label>
          ${toggle('s-motion', 'Reduce motion', s.reduceMotion)}
          ${toggle('s-flash', 'Lightning flashes', s.flashes)}
          <div class="row">${btn('beta', 'Export beta data', { cls: 'sm quiet', icon: 'export' })}</div>
        </div>
        <div class="col">${btn('back', 'Done', { cls: 'primary' })}</div>`,
      acts: {
        back: () => app.router.show(back),
        control: (v) => {
          if (v === 'tilt') {
            set({ control: 'tilt' });
            // iOS asks for motion permission only from this tap
            void app.controls.requestTilt().then(() => app.router.current === 'settings' && app.router.refresh());
          } else set({ control: 'touch' });
          app.router.refresh();
        },
        calibrate: () => { app.controls.calibrate(); app.notice('Tilt calibrated: this is straight ahead'); },
        buttons: (v) => { set({ buttons: v as Settings['buttons'] }); app.router.refresh(); },
        quality: (v) => { set({ quality: v as Settings['quality'] }); app.router.refresh(); },
        beta: () => download(`surfrun-beta-${Date.now()}.json`, exportEvents(app.store.save.settings.tester || app.store.save.profile.name)),
      },
      mount: (root) => {
        const num = (id: string, fn: (v: number) => void): void => {
          root.querySelector<HTMLInputElement>(`#${id}`)?.addEventListener('input', (e) => fn(Number((e.target as HTMLInputElement).value)));
        };
        const chk = (id: string, fn: (v: boolean) => void): void => {
          root.querySelector<HTMLInputElement>(`#${id}`)?.addEventListener('change', (e) => fn((e.target as HTMLInputElement).checked));
        };
        num('s-tilt', (v) => set({ tiltRange: Math.round(TILT_UI.fullDeg / v) }));
        num('s-sens', (v) => set({ sens: v }));
        num('s-music', (v) => set({ music: v }));
        num('s-sfx', (v) => { set({ sfx: v }); app.audio.play('click'); });
        chk('s-mute', (v) => set({ muted: v }));
        chk('s-hap', (v) => set({ haptics: v }));
        chk('s-motion', (v) => set({ reduceMotion: v }));
        chk('s-flash', (v) => set({ flashes: v }));
      },
    };
  },
});
