// Loading screen (markup in index.html, look in style.css): the logo, a
// chunky bar and a tip, over the painted backdrop. Waits for the fonts, the
// painted art and the first warm-up frames of the scene, for at least
// LOAD_UI.minMs, and never longer than LOAD_UI.timeoutMs (a missing file must
// not keep the game shut).
import { artProgress } from '../../scene/sprites';

export const LOAD_UI = { minMs: 900, timeoutMs: 9000 };

export function runLoading(warmed: () => number, done: () => void, progress: (p: number) => void = () => {}): void {
  const $ = (id: string): HTMLElement => document.getElementById(id)!;
  const fill = $('loadfill'), tip = $('loadtip'), loading = $('loading');
  const began = performance.now();
  let fontsIn = false;
  const fontsDone = (): void => { fontsIn = true; document.body.classList.remove('fonts-wait'); };
  Promise.all([document.fonts.load('400 20px "Titan One"'), document.fonts.load('800 16px Nunito')]).then(fontsDone, fontsDone);
  const tick = (): void => {
    const t = performance.now() - began;
    const late = t > LOAD_UI.timeoutMs;
    const w = warmed();
    // no painted art requested by the time the scene is warm: nothing to wait for
    const art = artProgress() || (w >= 1 ? 1 : 0);
    const p = late ? 1 : 0.15 * +fontsIn + 0.7 * art + 0.15 * w;
    fill.style.width = `${Math.round(100 * p)}%`;
    progress(Math.min(1, p));
    if (p >= 0.999 && (t > LOAD_UI.minMs || late)) {
      fontsDone();
      tip.textContent = 'Ready!';
      loading.classList.add('done');
      document.body.classList.remove('loading');
      setTimeout(() => loading.remove(), 600);
      done();
      return;
    }
    requestAnimationFrame(tick);
  };
  tick();
}
