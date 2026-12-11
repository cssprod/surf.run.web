// The control layer: merges touch, the on-screen power pad and grab button,
// air gestures, tilt, keyboard and gamepad into the sim's input {steer, jump,
// crouch, revive, spin, flip, grab} once per tick (handoff/sim-spec.md
// section 2). The shell quantizes the result before step(); nothing here
// reaches the sim any other way.
//
// Use:
//   const controls = new Controls();
//   controls.attach(playArea);                       // touch steering area
//   controls.bindButtons({ pad: [powerPad], grab: [grabButton] });
//   each tick: controls.setRider(st.mode, st.x, st.tubeK); controls.setAir(st.launch, st.spin, st.flip);
//              step(state, quantize(controls.sample()), ...)
//
// How the fingers share the work (touch):
// - the power pad: hold = crouch (the sim charges the jump), swipe up = jump
//   (crouch is let go on the same tick, so the sim uses the charge), lift =
//   stand up. The GRAB button: hold in the air.
// - every other touch on the play area steers (newest finger wins). In a big
//   air the steering finger also draws tricks (gesture.ts): circles spin, a
//   held push up or down flips; it keeps steering until a trick is
//   recognised, then the steer is held where it was when the air began until
//   the trick is done. A second finger that lands on the play area during a
//   big air grabs (and never steers or draws while it stays down).
// - keys and pad: a jump press while crouch is held lets crouch go until it
//   is released (hold crouch to charge, jump releases the charge). Flip keys
//   and stick pushes count only when pressed in the air, so a crouch held
//   into a launch never flips.
//
// Listeners are thin: every rule is in the pure helpers (touch.ts, buttons.ts,
// gesture.ts, tilt.ts, keys.ts, gamepad.ts, assist.ts), each unit-tested.
// The play area wants `touch-action: none` in CSS (the shell's job).
import { DEFAULT_TUNING } from '@sim/types';
import type { Input, Launch, Mode, Tuning } from '@sim/types';
import { HoldAssist } from './assist';
import { ButtonState, listenButtons } from './buttons';
import type { ButtonAction, ButtonEls, ButtonTarget } from './buttons';
import { INPUT_DEFAULTS, clamp, defaultOptions } from './defaults';
import type { InputOptions, Steering } from './defaults';
import { AirGesture } from './gesture';
import { Sticks } from './sticks';
import { newPadState, readPads } from './gamepad';
import type { GamepadLike } from './gamepad';
import { GAME_KEYS, KeyState } from './keys';
import type { KeyAction } from './keys';
import { TiltModel } from './tilt';
import type { TiltReason, TiltStatus } from './tilt';
import { smoothSteer, touchSteer } from './touch';

export { INPUT_DEFAULTS, defaultOptions } from './defaults';
export type { InputOptions, Steering } from './defaults';
export type { TiltStatus, TiltReason } from './tilt';
export type { ButtonAction, ButtonEls } from './buttons';
export type { KeyAction } from './keys';

export type ShellAction = KeyAction;
export type Device = 'none' | 'touch' | 'mouse' | 'keyboard' | 'gamepad' | 'tilt';
export type TiltRequest = 'granted' | 'denied' | 'unsupported';

/** What the input layer needs from the page; `window` and `performance.now` in the game, stubs in tests. */
export interface InputEnv {
  win: EventTarget & {
    DeviceOrientationEvent?: unknown;
    screen?: { orientation?: { angle?: number } };
    orientation?: number;
    navigator?: { getGamepads?: () => ArrayLike<GamepadLike | null> };
  };
  now(): number;
}

/** The area touches steer on (an HTMLElement in the game). */
export interface AreaTarget extends ButtonTarget {
  getBoundingClientRect(): { left: number; width: number };
}

interface TouchRec {
  id: number;
  x: number;
  y: number;
  role: 'steer' | 'half';
  /** tilt halves: the half the touch began on */
  half: 'jump' | 'crouch' | null;
  /** went down in a big air while another finger was on the play area: grabs, never steers or draws */
  grabber: boolean;
  /** where the finger was a moment ago (two anchors, flipLeadMs / 2 apart): a flip push that began just before the launch still counts */
  ya: number; yb: number; tb: number;
}

/** Read-only state for the HUD and tutorial (updated by sample()). */
export interface ControlsState {
  steer: number;
  jump: boolean;
  crouch: boolean;
  spin: number;
  flip: number;
  grab: boolean;
  /** the power pad is held (crouching) / has been swiped (jump held) */
  padHeld: boolean;
  padJump: boolean;
  /** the grab button is held */
  grabButton: boolean;
  /** an air trick drawn with the steering finger is being commanded */
  gesture: boolean;
  /** steering in effect: 'tilt' only while tilt readings arrive */
  steering: Steering;
  tilt: TiltStatus;
  tiltReason: TiltReason | null;
  /** the device the player used last */
  device: Device;
  /** true while the hold-line assist is keeping a line */
  holding: boolean;
}

const defaultEnv = (): InputEnv => ({
  win: window as unknown as InputEnv['win'],
  now: () => performance.now(),
});

export class Controls {
  readonly opts: InputOptions = defaultOptions();
  /** live view for the HUD; do not write */
  readonly state: ControlsState = {
    steer: 0, jump: false, crouch: false, spin: 0, flip: 0, grab: false,
    padHeld: false, padJump: false, grabButton: false, gesture: false,
    steering: 'touch', tilt: 'off', tiltReason: null, device: 'none', holding: false,
  };

  /** Esc/P pause, R retry, Enter confirm, gamepad Start pause. */
  onAction: (a: ShellAction) => void = () => {};
  /** Tilt status changes; on 'fallback' the game says once "Tilt isn't available here. Using touch."; on 'lost' it pauses and offers Touch. */
  onTilt: (status: TiltStatus, reason: TiltReason | null) => void = () => {};
  /** An on-screen button went down or up (`el` is the element pressed, for highlighting). */
  onButton: (action: ButtonAction, down: boolean, el: HTMLElement | null) => void = () => {};

  private env: InputEnv;
  private tuning: Tuning = DEFAULT_TUNING;
  private out: Input = { steer: 0, jump: false, crouch: false, revive: false, spin: 0, flip: 0, grab: false };
  private keys = new KeyState();
  private pad = newPadState();
  private padStart = false;
  private buttons = new ButtonState();
  private touches: TouchRec[] = [];
  private spare: TouchRec[] = [];
  private tilt = new TiltModel();
  private assist = new HoldAssist();
  private gesture = new AirGesture();
  private sticks = new Sticks();
  /** a jump press while crouch was held: crouch is let go until every crouch source is released */
  private cut = false;
  private prevJump = false;
  /** the key / pad flip pressed in the air (sign), kept while held */
  private keyFlip = 0;
  private prevKeyFlip = 0;
  private padFlip = 0;
  private prevPadFlip = 0;
  private launch: Launch = '';
  private airSpin = 0;
  private airFlip = 0;
  private mode: Mode = 'ride';
  private x = 0;
  private k = 0;
  private touchSm = 0;
  private lastAt = -1;
  private revive = false;
  private area: AreaTarget | null = null;
  private padEl: { getBoundingClientRect(): { left: number; width: number } } | null = null;
  private areaLeft = 0;
  private areaWidth = 0;
  private offArea: (() => void) | null = null;
  private offButtons: (() => void) | null = null;
  private offWin: () => void;
  private claimed = new WeakSet<Event>();
  private tiltListening = false;
  private tiltTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(env?: InputEnv) {
    this.env = env ?? defaultEnv();
    const w = this.env.win;
    const onKeyDown = (e: Event): void => {
      const k = e as KeyboardEvent;
      const tag = (k.target as { tagName?: string } | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (GAME_KEYS.has(k.code) && k.cancelable) k.preventDefault();
      this.state.device = 'keyboard';
      const a = this.keys.down(k.code, k.repeat);
      if (a) this.onAction(a);
    };
    const onKeyUp = (e: Event): void => this.keys.up((e as KeyboardEvent).code);
    const onMove = (e: Event): void => this.pointerMove(e as PointerEvent);
    const onUp = (e: Event): void => this.pointerUp((e as PointerEvent).pointerId);
    const onCancel = (e: Event): void => this.pointerUp((e as PointerEvent).pointerId, true);
    const onBlur = (): void => this.releaseAll();
    const onOrient = (e: Event): void => {
      const o = e as DeviceOrientationEvent;
      if (this.tilt.reading(o.beta, o.gamma, this.screenAngle(), this.env.now())) this.tiltChanged();
    };
    const pairs: [string, (e: Event) => void][] = [
      ['keydown', onKeyDown], ['keyup', onKeyUp], ['pointermove', onMove], ['pointerup', onUp],
      ['pointercancel', onCancel], ['blur', onBlur], ['deviceorientation', onOrient],
    ];
    for (const [t, f] of pairs) if (t !== 'deviceorientation') w.addEventListener(t, f);
    this.startOrientation = (): void => {
      if (!this.tiltListening) { w.addEventListener('deviceorientation', onOrient); this.tiltListening = true; }
    };
    this.stopOrientation = (): void => {
      if (this.tiltListening) { w.removeEventListener('deviceorientation', onOrient); this.tiltListening = false; }
    };
    this.offWin = () => { for (const [t, f] of pairs) w.removeEventListener(t, f); this.tiltListening = false; };
  }

  private startOrientation: () => void;
  private stopOrientation: () => void;

  // ------------------------------------------------------------ setup

  /** Touches that begin on `el` (and are not on a button) steer, or act as the tilt halves. */
  attach(el: AreaTarget | HTMLElement): void {
    this.offArea?.();
    const a = el as AreaTarget;
    this.area = a;
    const down = (e: Event): void => {
      const pe = e as PointerEvent;
      if (this.claimed.has(e)) return;
      if (pe.pointerType === 'mouse' && pe.button !== 0) return;
      this.measure();
      this.pointerDown(pe.pointerId, pe.clientX, pe.clientY, pe.pointerType);
    };
    const menu = (e: Event): void => { if (e.cancelable) e.preventDefault(); };
    a.addEventListener('pointerdown', down);
    a.addEventListener('contextmenu', menu);
    this.offArea = () => {
      a.removeEventListener('pointerdown', down);
      a.removeEventListener('contextmenu', menu);
    };
    this.measure();
  }

  /** The power pad on screen (or null): steering is centred on the play area beside it. Measured at each touch. */
  setPadEl(el: { getBoundingClientRect(): { left: number; width: number } } | null): void {
    this.padEl = el;
    this.measure();
  }

  /** The shell's power pad and grab button (one cluster, on the side chosen in Settings). Replaces any earlier set. */
  bindButtons(els: ButtonEls | { pad: ButtonTarget[]; grab: ButtonTarget[] }): void {
    this.offButtons?.();
    this.offButtons = listenButtons(els, (id, action, el, e) => {
      this.claimed.add(e);
      const pe = e as PointerEvent;
      this.state.device = pe.pointerType === 'mouse' ? 'mouse' : 'touch';
      if (this.buttons.press(id, action, el, pe.clientY ?? 0)) this.onButton(action, true, el as HTMLElement);
    });
  }

  setOptions(o: Partial<InputOptions>): void {
    Object.assign(this.opts, o);
    this.opts.sensitivity = clamp(this.opts.sensitivity, 0.25, 4);
    this.opts.tiltSensitivity = clamp(this.opts.tiltSensitivity, 0.25, 4);
    if (o.steering === 'touch' || o.steering === 'sticks') this.stopTilt();
    if (o.steering === 'tilt' && (this.tilt.status === 'off' || this.tilt.status === 'lost')) {
      // without a permission API (Android, desktop) listening can start at once;
      // iOS needs requestTilt() from a tap
      if (this.permissionApi()) this.setTiltStatus('needs-permission');
      else this.beginTilt();
    }
    this.state.steering = this.effective();
  }

  /** The Controls side (Settings): the trick stick of the Sticks scheme sits there, like the power pad. */
  setSide(side: 'left' | 'right'): void {
    this.sticks.trickSide = side;
  }

  /** The Sticks scheme's thumbs, for the HUD's rings (role, centre x0/y0 and position x/y). */
  stickThumbs(): ReturnType<Sticks['view']> {
    return this.sticks.view();
  }

  /** Boards change `steerSpeed`; the assist must use the run's tuning. */
  setTuning(t: Tuning): void {
    this.tuning = t;
  }

  /** Fed by the shell each tick before sample(): the rider's mode, x (reference metres) and tube blend k. */
  setRider(mode: Mode, x: number, tubeK: number): void {
    this.mode = mode;
    this.x = x;
    this.k = tubeK;
  }

  /** Fed by the shell each tick before sample(): the air (launch kind, spin and flip angles in degrees). */
  setAir(launch: Launch, spinDeg: number, flipDeg: number): void {
    this.launch = launch;
    this.airSpin = spinDeg;
    this.airFlip = flipDeg;
  }

  /** The next sample() carries revive = true (for one tick), after the player has paid. */
  requestRevive(): void {
    this.revive = true;
  }

  // ------------------------------------------------------------ tilt

  /**
   * Call from the tap that selects Tilt (iOS asks permission only from a user
   * gesture). Resolves 'granted' once listening; the 1.5 s reading watchdog
   * then runs and reports 'fallback' / 'no-reading' through onTilt if nothing
   * arrives. 'denied' and 'unsupported' fall back at once.
   */
  async requestTilt(): Promise<TiltRequest> {
    const DOE = this.env.win.DeviceOrientationEvent as { requestPermission?: () => Promise<string> } | undefined;
    if (!DOE) {
      this.failTilt('unsupported');
      return 'unsupported';
    }
    if (typeof DOE.requestPermission === 'function') {
      let r = 'denied';
      try {
        r = await DOE.requestPermission();
      } catch {
        r = 'denied';
      }
      if (r !== 'granted') {
        this.failTilt('denied');
        return 'denied';
      }
    }
    this.beginTilt();
    return 'granted';
  }

  /** The current pose becomes neutral (at the start of each run and from Settings / Pause). */
  calibrate(): void {
    this.tilt.calibrate();
  }

  // ------------------------------------------------------------ sample

  /** The input for this tick, unquantized. Returns the same object every call (copy it to keep it). */
  sample(): Input {
    const t = this.env.now();
    const dt = this.lastAt < 0 ? 1000 / this.tuning.tickHz : clamp(t - this.lastAt, 0, 100);
    this.lastAt = t;
    const o = this.opts;
    const d = INPUT_DEFAULTS;

    if (this.tilt.check(t)) this.tiltChanged();
    this.pollPad();
    const pad = this.pad;
    const steering = this.effective();
    const inTube = this.k >= 1;

    const air = this.mode === 'air';
    const big = air && (this.launch === 'lip' || this.launch === 'ramp' || this.launch === 'vent');
    const so = this.sticks.update(t, air, big, this.airSpin, this.airFlip, o.sensitivity, inTube);

    // touches: newest steering finger wins; tilt halves act; in the air a second finger grabs
    let touchHeld = false;
    let touchTarget = 0;
    let newest: TouchRec | null = null;
    let followed: TouchRec | null = null;
    let grabbers = 0;
    let jump = this.buttons.jump > 0 || this.buttons.swiped > 0;
    this.buttons.swiped = 0;
    let crouch = this.buttons.crouch > 0 || so.crouch;
    jump = jump || so.jump;
    for (let i = 0; i < this.touches.length; i++) {
      const r = this.touches[i]!;
      if (r.grabber) {
        if (big) { grabbers++; continue; }
        r.grabber = false;   // landed with the grab finger still down: it steers from here
        r.ya = r.yb = r.y;
      }
      newest = r;
      if (r.id === this.gesture.id) followed = r;
      if (!big && t - r.tb >= d.flipLeadMs / 2) { r.ya = r.yb; r.yb = r.y; r.tb = t; }
      if (r.half === 'jump') jump = true;
      else if (r.half === 'crouch') crouch = true;
      if (r.role === 'steer') {
        touchHeld = true;
        touchTarget = touchSteer(r.x, this.areaLeft, this.areaWidth, o.analogTouch, o.sensitivity, inTube, d);
      }
    }
    const analogTouch = o.analogTouch && !inTube;
    this.touchSm = touchHeld ? smoothSteer(this.touchSm, touchTarget, dt, d.touchSmoothMs, d.touchSnap) : 0;
    if (!analogTouch) this.touchSm = touchTarget;

    // the air gesture follows the newest finger on the play area through a big air
    const g = this.gesture;
    if (!big) {
      if (g.id >= 0 || g.holding) g.reset();
    } else if (newest && !followed) {
      g.take(newest.id, newest.x, newest.y, touchHeld ? this.touchSm : 0, newest.grabber ? newest.y : newest.ya);
    } else if (!newest && g.id >= 0) g.drop();
    g.update(t, big, this.airSpin, this.airFlip);

    // on/off sources (assisted): keys, d-pad, touch with analog off
    let dir = this.keys.steer();
    if (dir === 0) dir = pad.dpad;
    if (dir === 0 && touchHeld && !o.analogTouch) dir = touchTarget;

    let steer: number;
    let assisted = false;
    if (g.holding && dir === 0 && steering !== 'tilt') {
      // a drawn trick is under way: the finger's steer from the start of the air is kept
      this.assist.reset();
      steer = g.steer;
    } else if (dir !== 0) {
      steer = this.assist.update(dir, this.mode, this.x, this.k, this.tuning, o.holdAssist, d.holdBand, d.holdCoast);
    } else if (steering === 'tilt') {
      this.assist.reset();
      steer = this.tilt.value(t, o.tiltSensitivity, o.tiltDeadDeg, o.invertTilt);
    } else if (so.steer !== null && so.steer !== 0) {
      this.assist.reset();
      steer = so.steer;
    } else if (touchHeld && o.analogTouch) {
      this.assist.reset();
      steer = this.touchSm;
    } else if (pad.stick !== 0) {
      this.assist.reset();
      steer = pad.stick;
    } else {
      steer = this.assist.update(0, this.mode, this.x, this.k, this.tuning, o.holdAssist, d.holdBand, d.holdCoast);
      assisted = steer !== 0;
    }

    const keyJump = this.keys.jump(); // read every tick: it clears a tap
    jump = jump || keyJump || pad.jump;
    const rawCrouch = crouch || this.keys.crouch() || pad.crouch;
    // hold crouch to charge, a jump press lets it go (the sim hops on the release tick with the charge)
    if (jump && !this.prevJump && rawCrouch) this.cut = true;
    if (!rawCrouch) this.cut = false;
    this.prevJump = jump;

    // flips from keys and the stick count only when pressed in the air
    const kf = this.keys.flip();
    if (!air) this.keyFlip = 0;
    else if (kf !== this.prevKeyFlip) this.keyFlip = kf;
    this.prevKeyFlip = kf;
    const pf = pad.flip;
    if (!air) this.padFlip = 0;
    else if (pf !== this.prevPadFlip) this.padFlip = pf;
    this.prevPadFlip = pf;

    const out = this.out;
    out.steer = clamp(steer, -1, 1);
    out.jump = jump;
    out.crouch = rawCrouch && !this.cut;
    out.revive = this.revive;
    this.revive = false;
    out.spin = air ? (g.spin || so.spin || this.keys.spin() || pad.spin) : 0;
    out.flip = air ? (this.keyFlip || this.padFlip || g.flip || so.flip) : 0;
    // in a big air the power pad grabs too (crouch does nothing in the air): one control for the thumb
    const padGrab = big && (this.buttons.crouch > 0 || this.buttons.jump > 0);
    out.grab = air && (this.buttons.grab > 0 || this.keys.grab() || pad.grab || padGrab || so.grab || (big && grabbers > 0));

    const s = this.state;
    s.steer = out.steer;
    s.jump = out.jump;
    s.crouch = out.crouch;
    s.spin = out.spin;
    s.flip = out.flip;
    s.grab = out.grab;
    s.padHeld = this.buttons.crouch > 0;
    s.padJump = this.buttons.jump > 0;
    s.grabButton = this.buttons.grab > 0;
    s.gesture = g.holding || so.spin !== 0 || so.flip !== 0;
    s.steering = steering;
    s.holding = assisted;
    return out;
  }

  /** Poll the gamepad (sample() does this; call it while paused to catch Start). */
  pollPad(): void {
    const nav = this.env.win.navigator;
    const pads = nav?.getGamepads ? nav.getGamepads() : null;
    readPads(pads, this.pad);
    const p = this.pad;
    if (p.connected && (p.stick !== 0 || p.dpad !== 0 || p.jump || p.crouch || p.grab || p.spin !== 0 || p.flip !== 0 || p.start)) this.state.device = 'gamepad';
    if (p.start && !this.padStart) this.onAction('pause');
    this.padStart = p.start;
  }

  /** Let go of everything (pause, blur, screen change). */
  releaseAll(): void {
    this.keys.clear();
    for (const r of this.touches) this.spare.push(r);
    this.touches.length = 0;
    this.buttons.clear();
    this.assist.reset();
    this.gesture.reset();
    this.sticks.reset();
    this.cut = false;
    this.keyFlip = 0;
    this.padFlip = 0;
    this.touchSm = 0;
    this.state.padHeld = false;
    this.state.padJump = false;
    this.state.grabButton = false;
    this.state.gesture = false;
  }

  dispose(): void {
    this.offWin();
    this.offArea?.();
    this.offButtons?.();
    this.offArea = null;
    this.offButtons = null;
    if (this.tiltTimer !== null) clearTimeout(this.tiltTimer);
    this.tiltTimer = null;
    this.releaseAll();
  }

  // ------------------------------------------------------------ internals

  /** Steering in effect: Tilt only while readings arrive; Touch otherwise (nothing waits on a sensor). */
  private effective(): Steering {
    if (this.opts.steering === 'tilt') return this.tilt.status === 'active' ? 'tilt' : 'touch';
    return this.opts.steering;
  }

  private measure(): void {
    if (!this.area) return;
    const r = this.area.getBoundingClientRect();
    let left = r.left;
    let width = r.width;
    // The power pad takes one side of the screen, and the steering thumb is the other hand's: the
    // steering zone is the part of the play area beside the pad, and its middle is neutral. (With the
    // zone centred on the whole screen a hard turn toward the pad's side lay under the pad.)
    const p = this.padEl ? this.padEl.getBoundingClientRect() : null;
    if (p && p.width > 0 && width > 0) {
      const d = INPUT_DEFAULTS;
      let zl = left, zr = left + width;
      if (p.left + p.width / 2 < left + width / 2) zl = Math.min(zr, Math.max(zl, p.left + p.width + d.steerZoneGapPx));
      else zr = Math.max(zl, Math.min(zr, p.left - d.steerZoneGapPx));
      const w = Math.min(width, (zr - zl) * d.steerZoneSpan);
      if (w > 0) { left = (zl + zr) / 2 - w / 2; width = w; }
    }
    this.areaLeft = left;
    this.areaWidth = width;
  }

  private pointerDown(id: number, x: number, y: number, type: string): void {
    if (this.buttons.has(id)) return;
    this.pointerUp(id);
    this.state.device = type === 'mouse' ? 'mouse' : 'touch';
    if (this.effective() === 'sticks') {
      const big = this.mode === 'air' && (this.launch === 'lip' || this.launch === 'ramp' || this.launch === 'vent');
      this.sticks.down(id, x, y, this.areaLeft + this.areaWidth / 2, this.env.now(), big);
      return;
    }
    const r = this.spare.pop() ?? { id, x, y, role: 'steer', half: null, grabber: false, ya: y, yb: y, tb: 0 } as TouchRec;
    r.id = id;
    r.x = x;
    r.y = y;
    r.ya = r.yb = y;
    r.tb = this.env.now();
    const big = this.mode === 'air' && (this.launch === 'lip' || this.launch === 'ramp' || this.launch === 'vent');
    r.grabber = big && this.touches.length > 0;
    if (this.effective() === 'tilt' && this.opts.tiltHalves) {
      r.role = 'half';
      r.half = x < this.areaLeft + this.areaWidth / 2 ? 'crouch' : 'jump';
    } else {
      r.role = 'steer';
      r.half = null;
    }
    this.touches.push(r);
  }

  private pointerMove(e: PointerEvent): void {
    if (this.buttons.has(e.pointerId)) {
      if (this.buttons.move(e.pointerId, e.clientY)) this.onButton('pad', true, null);
      return;
    }
    this.sticks.move(e.pointerId, e.clientX, e.clientY);
    for (let i = 0; i < this.touches.length; i++) {
      const r = this.touches[i]!;
      if (r.id !== e.pointerId) continue;
      r.x = e.clientX;
      r.y = e.clientY;
      if (this.gesture.id === r.id) {
        // browsers deliver one pointermove per frame; the drawn path needs every sample of it
        const co = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
        if (co && co.length > 1) for (let k = 0; k < co.length; k++) this.gesture.move(co[k]!.clientX, co[k]!.clientY);
        else this.gesture.move(e.clientX, e.clientY);
      }
      return;
    }
  }

  private pointerUp(id: number, cancel = false): void {
    const b = this.buttons.release(id);
    if (b) this.onButton(b.action, false, b.el as HTMLElement);
    this.sticks.up(id, this.env.now(), !cancel);
    for (let i = 0; i < this.touches.length; i++) {
      if (this.touches[i]!.id !== id) continue;
      this.spare.push(this.touches[i]!);
      this.touches.splice(i, 1);
      return;
    }
  }

  private screenAngle(): number {
    const w = this.env.win;
    const a = w.screen?.orientation?.angle;
    if (typeof a === 'number') return a;
    return typeof w.orientation === 'number' ? w.orientation : 0;
  }

  private permissionApi(): boolean {
    const DOE = this.env.win.DeviceOrientationEvent as { requestPermission?: unknown } | undefined;
    return !!DOE && typeof DOE.requestPermission === 'function';
  }

  private beginTilt(): void {
    if (!this.env.win.DeviceOrientationEvent) {
      this.failTilt('unsupported');
      return;
    }
    this.tilt.start(this.env.now());
    this.startOrientation();
    this.tiltChanged();
    if (this.tiltTimer !== null) clearTimeout(this.tiltTimer);
    this.tiltTimer = setTimeout(() => {
      this.tiltTimer = null;
      if (this.tilt.check(this.env.now())) this.tiltChanged();
    }, INPUT_DEFAULTS.tiltTimeoutMs);
  }

  private stopTilt(): void {
    if (this.tiltTimer !== null) clearTimeout(this.tiltTimer);
    this.tiltTimer = null;
    this.stopOrientation();
    if (this.tilt.status !== 'off') {
      this.tilt.stop();
      this.tiltChanged();
    }
  }

  private failTilt(reason: TiltReason): void {
    this.tilt.fail(reason);
    this.stopOrientation();
    if (this.tiltTimer !== null) clearTimeout(this.tiltTimer);
    this.tiltTimer = null;
    this.tiltChanged();
  }

  private setTiltStatus(s: TiltStatus): void {
    this.tilt.status = s;
    this.tilt.reason = null;
    this.tiltChanged();
  }

  private tiltChanged(): void {
    const st = this.tilt.status;
    if (st === 'fallback') this.stopOrientation();
    this.state.tilt = st;
    this.state.tiltReason = this.tilt.reason;
    this.state.steering = this.effective();
    if (st === 'active') this.state.device = 'tilt';
    this.onTilt(st, this.tilt.reason);
  }
}
