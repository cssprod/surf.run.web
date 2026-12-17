// Settings: steering (Touch / Tilt, asking for motion permission from the tap
// that picks Tilt), tilt calibrate and sensitivity, touch sensitivity, the
// side of the control cluster (power pad and GRAB), music and sound volume, vibration (only where
// the device has it), graphics quality, reduce motion, flashes; export of the
// beta log. Every change is written to the save at once.
import type { Settings } from '@meta/index';
import { eventSummary, exportEvents } from '../../track';
import { btn, esc, seg, slider, toggle } from '../../ui';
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

// ---- beta export. A phone browser, an in-app browser and an embedded page each block some way
// out (downloads in a sandboxed frame, the clipboard without permission, sharing files), so the
// panel offers every way, and the text itself as the last resort: select it and copy.
let exportOpen = false;
const betaName = (): string => `surfrun-beta-${(app.store.save.settings.tester || 'tester').replace(/[^a-z0-9_-]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.json`;
const betaText = (): string => exportEvents(app.store.save.settings.tester || app.store.save.profile.name);

function download(name: string, text: string): boolean {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);   // some browsers ignore a click on a link that is not in the page
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return true;
  } catch {
    return false;
  }
}

async function copyText(text: string, box: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* falls through: no clipboard permission here */ }
  if (!box) return false;
  box.focus();
  box.select();
  box.setSelectionRange(0, text.length);
  try { return document.execCommand('copy'); } catch { return false; }
}

async function shareText(name: string, text: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (typeof nav.share !== 'function') return 'unsupported';
  try {
    const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
    if (file && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], title: 'Surf Run beta data' });
    else await nav.share({ title: 'Surf Run beta data', text });
    return 'shared';
  } catch (e) {
    return (e as { name?: string })?.name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
}

function say(text: string): void {
  const el = document.getElementById('betamsg');
  if (el) el.textContent = text;
}

function exportPanel(): string {
  const s = app.store.save.settings;
  const sum = eventSummary();
  const text = betaText();
  const kb = Math.max(1, Math.round(text.length / 1024));
  return `<div class="panel betaexport" id="betaexport">
    <h3 class="out">Beta data</h3>
    <label class="stat">Tester name <input id="s-tester" class="textin" type="text" maxlength="40" autocomplete="nickname"
      placeholder="Your name or nickname" value="${esc(s.tester ?? '')}"></label>
    <p class="small">${sum.runs} runs on ${sum.days} day${sum.days === 1 ? '' : 's'}, ${sum.events} events (${kb} KB). Nothing leaves this phone until you send it.</p>
    <div class="row wrap">
      ${btn('beta-share', 'Share', { cls: 'sm primary', icon: 'export' })}
      ${btn('beta-copy', 'Copy', { cls: 'sm' })}
      ${btn('beta-file', 'Download', { cls: 'sm quiet' })}
    </div>
    <p class="small" id="betamsg" aria-live="polite"></p>
    <textarea id="betatext" class="betatext" readonly rows="4" aria-label="Beta data (select all and copy)">${esc(text)}</textarea>
    <p class="small">If no button works here: press and hold the box, Select all, Copy, and paste it into a message.</p>
  </div>`;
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
          <label class="stat">Scheme ${seg('control', [['touch', 'Touch'], ['sticks', 'Sticks'], ['tilt', 'Tilt']], s.control)}</label>
          <p class="small">${s.control === 'sticks' ? 'Two thumb sticks, no buttons: one thumb steers, the other is the trick stick: hold to crouch, lift to jump, drag in the air for tricks.'
            : s.control === 'touch' ? 'Hold a side to steer; the power pad and GRAB do the rest.' : 'Tilt the phone to steer.'}</p>
          ${tiltNote}
          ${tilt ? `${slider('s-tilt', 'Tilt sensitivity', TILT_UI.min, TILT_UI.max, 0.01, tiltSens(s))}
            <div class="row">${btn('calibrate', 'Calibrate tilt', { cls: 'sm', icon: 'tilt' })}</div>` : ''}
          ${slider('s-sens', 'Touch sensitivity', 0.5, 2, 0.05, s.sens)}
          <label class="stat">Controls side ${seg('buttons', [['left', 'Left'], ['right', 'Right']], s.buttons)}</label>
          <p class="small">${s.control === 'sticks' ? 'The trick stick is on this side' : 'The power pad and GRAB sit on this side'}; the other thumb steers.</p>
          <h3 class="out">Sound</h3>
          ${slider('s-music', 'Music', 0, 1, 0.05, s.music)}
          ${slider('s-sfx', 'Sound effects', 0, 1, 0.05, s.sfx)}
          ${canVibrate() ? toggle('s-hap', 'Vibration', s.haptics) : ''}
          <h3 class="out">Screen</h3>
          <label class="stat">Graphics ${seg('quality', [['auto', 'Auto'], ['high', 'High'], ['medium', 'Med'], ['low', 'Low']], s.quality)}</label>
          ${toggle('s-motion', 'Reduce motion', s.reduceMotion)}
          ${toggle('s-flash', 'Lightning flashes', s.flashes)}
          ${toggle('s-marks', 'Hazard signs (colour-blind aid)', s.hazardMarks)}
          ${toggle('s-contrast', 'High-contrast HUD', s.highContrast)}
          <div class="row">${btn('beta', exportOpen ? 'Hide beta data' : 'Export beta data', { cls: 'sm quiet', icon: 'export' })}</div>
        </div>
        ${exportOpen ? exportPanel() : ''}
        <div class="col">${btn('back', 'Done', { cls: 'primary' })}</div>`,
      acts: {
        back: () => app.router.show(back),
        control: (v) => {
          if (v === 'tilt') {
            set({ control: 'tilt' });
            // iOS asks for motion permission only from this tap
            void app.controls.requestTilt().then(() => app.router.current === 'settings' && app.router.refresh());
          } else set({ control: v === 'touch' ? 'touch' : 'sticks' });
          app.router.refresh();
        },
        calibrate: () => { app.controls.calibrate(); app.notice('Tilt calibrated: this is straight ahead'); },
        buttons: (v) => { set({ buttons: v as Settings['buttons'] }); app.router.refresh(); },
        quality: (v) => { set({ quality: v as Settings['quality'] }); app.router.refresh(); },
        beta: () => {
          exportOpen = !exportOpen;
          app.router.refresh();
          if (exportOpen) requestAnimationFrame(() => document.getElementById('betaexport')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        },
        'beta-share': async () => {
          const r = await shareText(betaName(), betaText());
          say(r === 'shared' ? 'Sent. Thank you!' : r === 'cancelled' ? '' : 'Sharing isn\'t available here: try Copy or Download.');
        },
        'beta-copy': async () => {
          const ok = await copyText(betaText(), document.getElementById('betatext') as HTMLTextAreaElement | null);
          say(ok ? 'Copied. Paste it into a message or an email.' : 'Couldn\'t copy here: hold the box below, Select all, Copy.');
        },
        'beta-file': () => {
          say(download(betaName(), betaText()) ? 'Downloading… If nothing appears, use Share or Copy.' : 'Downloads are blocked here: use Share or Copy.');
        },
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
        chk('s-hap', (v) => set({ haptics: v }));
        root.querySelector<HTMLInputElement>('#s-tester')?.addEventListener('change', (e) => {
          const s = app.store.save;
          app.store.set({ ...s, settings: { ...s.settings, tester: (e.target as HTMLInputElement).value.trim().slice(0, 40) } });
          const box = root.querySelector<HTMLTextAreaElement>('#betatext');
          if (box) box.value = betaText();
        });
        chk('s-motion', (v) => set({ reduceMotion: v }));
        chk('s-flash', (v) => set({ flashes: v }));
        chk('s-marks', (v) => set({ hazardMarks: v }));
        chk('s-contrast', (v) => set({ highContrast: v }));
      },
    };
  },
});
