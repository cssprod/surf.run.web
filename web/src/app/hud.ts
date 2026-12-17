// The run's HUD (ART_DIRECTION "HUD"): SCORE top left with the combo pill and,
// in Endless, the distance; coins, this run's gems, the shield pip, power-up
// chips and the round orange pause top right; level progress with tube and
// finish marks; the loop ring in a tube; warning chips; the foam chase after
// a stumble; the control cluster (POWER pad with the sim's jump charge as
// a bar, GRAB beside it) in one bottom corner. The markup is in index.html. Text and classes change only when a value changes, bars move
// with precomputed transform strings: nothing is measured or allocated per frame.
import { airName, comboMult, halfWidth, score, type Course, type SimState, type Tuning } from '@sim';
import { icon } from '../ui';
import { warnChips, CHIP_UI, type Chip } from './chips';

/** UI-only numbers of the HUD. */
export const HUD_UI = {
  /** bar resolution (steps of a scaleX transform) */
  steps: 200,
  /** loop ring circumference in SVG units (r = 26) */
  ring: 2 * Math.PI * 26,
};

const SCALE: string[] = [];
const SCALEY: string[] = [];
const DASH: string[] = [];
for (let i = 0; i <= HUD_UI.steps; i++) {
  SCALE.push(`scaleX(${(i / HUD_UI.steps).toFixed(3)})`);
  SCALEY.push(`scaleY(${(i / HUD_UI.steps).toFixed(3)})`);
  DASH.push((HUD_UI.ring * (1 - i / HUD_UI.steps)).toFixed(2));
}
const step = (v: number): number => Math.max(0, Math.min(HUD_UI.steps, Math.round(v * HUD_UI.steps)));

const $ = (id: string): HTMLElement => document.getElementById(id)!;

interface Power { el: HTMLElement; text: HTMLElement; shown: boolean; secs: number; label: string }

export class Hud {
  readonly root = $('hud');
  readonly ctl = $('ctl');
  readonly padEl = $('powerpad');
  readonly grabEl = $('grabbtn');
  private powerFill = $('powerfill');
  private el = {
    stats: $('stats'), dist: $('dist'), coins: $('coinval'), gems: $('gemval'), gemNum: $('gemval').querySelector('b')!,
    shield: $('shield'), combo: $('combo'), comboText: $('combotext'), comboFill: $('combofill'),
    prog: $('prog'), progFill: $('progfill'), marks: $('progmarks'),
    air: $('airname'), ring: $('tubering'), ringFill: $('ringfill'), warn: $('warn'), foam: $('foam'), foamFill: $('foamfill'),
  };
  private powers: Power[];
  private rings = [...document.querySelectorAll<HTMLElement>('#sticks .stick')].map((el) => {
    el.hidden = true;
    return { el, knob: el.firstElementChild as HTMLElement, on: false, role: '' };
  });
  private chips: Chip[] = [];
  private chipEls: HTMLElement[];
  private chipKeys: string[] = ['', ''];
  private last = {
    score: -1, coins: -1, gems: -1, dist: -2, combo: -1, comboStep: -1, prog: -1, shield: -1,
    ring: -1, ringOn: false, ringOpen: false, foam: -1, foamOn: false, air: false, pulse: false,
    charge: -1, full: false, padDown: false, padJump: false, grabDown: false, airName: '',
  };

  constructor() {
    $('pause').innerHTML = icon('pause', 'fill');
    this.el.shield.innerHTML = icon('shield');
    const powers = $('powers');
    const mk = (cls: string, ic: 'foil' | 'magnet' | 'nitro' | 'double', label: string): Power => {
      const el = document.createElement('span');
      el.className = `chip ${cls}`;
      el.hidden = true;
      el.innerHTML = `${icon(ic)}<span class="num"></span>`;
      powers.appendChild(el);
      return { el, text: el.lastElementChild as HTMLElement, shown: false, secs: -1, label };
    };
    this.powers = [mk('foil', 'foil', 'HOVER'), mk('magnet', 'magnet', 'MAGNET'), mk('boost', 'nitro', 'ROCKET'), mk('double', 'double', '2X')];
    this.chipEls = [];
    for (let i = 0; i < CHIP_UI.max; i++) {
      const el = document.createElement('span');
      el.className = 'chip warn';
      el.hidden = true;
      this.el.warn.appendChild(el);
      this.chipEls.push(el);
    }
    for (const el of [this.padEl, this.grabEl]) el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Once per run: progress marks for tubes and the finish, Endless distance on or off. */
  setCourse(c: Course): void {
    this.el.prog.hidden = c.endless;
    this.el.dist.hidden = !c.endless;
    let marks = '';
    if (!c.endless) {
      for (const g of c.segs) {
        if (g.close0 < 0) continue;
        marks += `<i class="tube" style="left:${(100 * g.close0) / c.length}%;width:${(100 * (g.close1 - g.close0)) / c.length}%"></i>`;
      }
      marks += '<i class="finish"></i>';
    }
    this.el.marks.innerHTML = marks;
    const L = this.last;
    L.score = L.coins = L.gems = L.dist = L.combo = L.comboStep = L.prog = L.shield = L.ring = L.foam = -1;
    L.ringOn = L.foamOn = L.air = L.pulse = false;
    L.charge = -1;
    this.el.ring.hidden = true;
    this.el.foam.hidden = true;
    this.root.classList.remove('air', 'pulse');
    for (const p of this.powers) { p.el.hidden = true; p.shown = false; p.secs = -1; }
    for (let i = 0; i < this.chipEls.length; i++) { this.chipEls[i]!.hidden = true; this.chipKeys[i] = ''; }
  }

  /**
   * `ctl`: the controls' live state (pad held or swiped, grab held), for the
   * pressed looks; the bar itself is the sim's charge.
   */
  update(st: SimState, c: Course, t: Tuning, ctl?: { padHeld: boolean; padJump: boolean; grabButton: boolean }): void {
    const L = this.last, E = this.el;
    const pts = score(st, t);
    if (pts !== L.score) E.stats.textContent = (L.score = pts).toLocaleString('en-US');
    if (st.coins !== L.coins) E.coins.textContent = String(L.coins = st.coins);
    if (st.gems !== L.gems) {
      L.gems = st.gems;
      E.gems.hidden = st.gems === 0;
      E.gemNum.textContent = String(st.gems);
    }
    if (c.endless) {
      const d = Math.floor(st.s);
      if (d !== L.dist) E.dist.textContent = `${(L.dist = d).toLocaleString('en-US')} m`;
    } else {
      const p = step(st.s / c.length);
      if (p !== L.prog) E.progFill.style.transform = SCALE[L.prog = p]!;
    }
    // the trick being done in the air, named as the landing will name it
    const an = airName(st, t);
    if (an !== L.airName) { L.airName = an; E.air.hidden = !an; if (an) E.air.textContent = an; }
    if (st.shield !== L.shield) { L.shield = st.shield; E.shield.hidden = st.shield <= 0; }

    // combo pill: the multiplier and its draining timer
    if (st.combo !== L.combo) {
      L.combo = st.combo;
      E.combo.hidden = st.combo <= 0;
      if (st.combo > 0) E.comboText.textContent = `COMBO x${comboMult(st.combo, t).toFixed(1)}`;
    }
    if (st.combo > 0) {
      const p = step(st.comboT / t.comboTime);
      if (p !== L.comboStep) E.comboFill.style.transform = SCALE[L.comboStep = p]!;
    }

    // power-up chips with whole-second timers
    this.power(this.powers[0]!, st.mode === 'ride' || st.mode === 'air' ? st.foilT : 0);
    this.power(this.powers[1]!, st.magnetT);
    this.power(this.powers[2]!, st.nitroT);
    this.power(this.powers[3]!, st.doubleT);

    // warning chips
    const n = warnChips(st, c, t, this.chips);
    for (let i = 0; i < this.chipEls.length; i++) {
      const key = i < n ? this.chips[i]!.key : '';
      if (key === this.chipKeys[i]) continue;
      this.chipKeys[i] = key;
      const el = this.chipEls[i]!;
      if (!key) { el.hidden = true; continue; }
      const ch = this.chips[i]!;
      el.className = `chip big ${ch.cls}`;
      el.innerHTML = `${icon(ch.icon)}<span>${ch.text}</span>`;
      el.hidden = false;
    }

    // the loop ring: from the tube mouth to its exit
    const ringOn = st.inTube && st.mode !== 'wiped';
    if (ringOn !== L.ringOn) { L.ringOn = ringOn; E.ring.hidden = !ringOn; }
    if (ringOn) {
      const W2 = 2 * halfWidth(t);
      const p = step((Math.abs(st.tubeTravel) % W2) / W2);
      if (p !== L.ring) E.ringFill.setAttribute('stroke-dashoffset', DASH[L.ring = p]!);
      if (st.tubeOpen !== L.ringOpen) { L.ringOpen = st.tubeOpen; E.ring.classList.toggle('open', st.tubeOpen); }
    }

    // the foam chase after a stumble
    const foamOn = st.foamT > 0 && st.mode !== 'wiped';
    if (foamOn !== L.foamOn) { L.foamOn = foamOn; E.foam.hidden = !foamOn; }
    if (foamOn) {
      const p = step(st.foamT / t.foamChase);
      if (p !== L.foam) E.foamFill.style.transform = SCALE[L.foam = p]!;
    }

    // the power bar: the charge the sim has counted (0 while not crouching)
    const ch = step(st.mode === 'ride' ? st.charge / t.chargeTicksFull : 0);
    if (ch !== L.charge) {
      this.powerFill.style.transform = SCALEY[L.charge = ch]!;
      const full = ch >= HUD_UI.steps;
      if (full !== L.full) { L.full = full; this.padEl.classList.toggle('full', full); }
    }
    if (ctl) {
      if (ctl.padHeld !== L.padDown) { L.padDown = ctl.padHeld; this.padEl.classList.toggle('down', ctl.padHeld); }
      if (ctl.padJump !== L.padJump) { L.padJump = ctl.padJump; this.padEl.classList.toggle('jump', ctl.padJump); }
      if (ctl.grabButton !== L.grabDown) { L.grabDown = ctl.grabButton; this.grabEl.classList.toggle('down', ctl.grabButton); }
    }

    // GRAB lights up in the air; the pad pulses before a leaping shark (duck)
    const air = st.mode === 'air';
    if (air !== L.air) { L.air = air; this.root.classList.toggle('air', air); }
    const pulse = st.leapItem >= 0 && st.leapAimed && st.mode === 'ride';
    if (pulse !== L.pulse) { L.pulse = pulse; this.root.classList.toggle('pulse', pulse); }
  }

  private power(p: Power, time: number): void {
    const on = time > 0;
    if (on !== p.shown) { p.shown = on; p.el.hidden = !on; }
    if (!on) return;
    const secs = Math.ceil(time);
    if (secs !== p.secs) { p.secs = secs; p.text.textContent = `${p.label} ${secs}`; }
  }

  /** On-screen buttons are hidden for keyboard and gamepad players, shown again on touch. */
  setPads(show: boolean): void {
    this.root.classList.toggle('nopads', !show);
  }

  /** The Sticks scheme: no power pad or GRAB on screen; rings show where the thumbs are. */
  setSticks(on: boolean): void {
    this.root.classList.toggle('sticks', on);
    if (!on) for (const r of this.rings) if (r.on) { r.on = false; r.el.hidden = true; }
  }

  /** Each frame: a ring at the centre of each stick thumb, its knob at the thumb. Orange is the trick stick (lit when the jump is fully charged). */
  sticks(thumbs: readonly { role: 'steer' | 'trick'; x0: number; y0: number; x: number; y: number }[]): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i]!;
      const t = thumbs[i];
      if (!t) { if (r.on) { r.on = false; r.el.hidden = true; } continue; }
      if (!r.on) { r.on = true; r.el.hidden = false; }
      if (t.role !== r.role) { r.role = t.role; r.el.classList.toggle('trick', t.role === 'trick'); }
      r.el.classList.toggle('full', t.role === 'trick' && this.last.full);
      r.el.style.transform = `translate(${t.x0}px, ${t.y0}px)`;
      // the knob stays inside the ring
      const dx = t.x - t.x0, dy = t.y - t.y0;
      const m = Math.hypot(dx, dy), lim = 46;
      const k = m > lim ? lim / m : 1;
      r.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    }
  }

  /** Which bottom corner carries the cluster (Settings). */
  setPadSide(side: 'left' | 'right'): void {
    this.ctl.classList.toggle('left', side === 'left');
    this.ctl.classList.toggle('right', side === 'right');
  }

  /** Let go of every pressed look (pause). */
  release(): void {
    const L = this.last;
    L.padDown = L.padJump = L.grabDown = false;
    this.padEl.classList.remove('down', 'jump');
    this.grabEl.classList.remove('down');
  }
}
