// Keyboard, pure: which keys are held, with the newest steering key winning.
// A/D or arrows steer; Space, W or Up jump; S, Down or Shift crouch (hold to
// charge the jump; a jump press releases it). In the air: Q and E spin (Q
// counter-clockwise, E clockwise), W or Up pressed in the air front flip,
// S or Down pressed in the air backflip, F grab.
// Esc or P pause, R retry, Enter the primary button (shell actions).

export type KeyAction = 'pause' | 'retry' | 'confirm';

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  crouch: ['KeyS', 'ArrowDown', 'ShiftLeft', 'ShiftRight'],
  /** in the air: the front flip (pressed while airborne) */
  flipUp: ['KeyW', 'ArrowUp'],
  /** in the air: the backflip (pressed while airborne) */
  flipDown: ['KeyS', 'ArrowDown'],
  /** spin counter-clockwise (sim spin 1, Backside) */
  spinL: ['KeyQ'],
  /** spin clockwise (sim spin -1, Frontside) */
  spinR: ['KeyE'],
  grab: ['KeyF'],
  pause: ['Escape', 'KeyP'],
  retry: ['KeyR'],
  confirm: ['Enter', 'NumpadEnter'],
} as const;

/** Keys whose browser default (scrolling) is suppressed during play. */
export const GAME_KEYS: ReadonlySet<string> = new Set([
  ...KEYS.left, ...KEYS.right, ...KEYS.jump, ...KEYS.crouch, ...KEYS.spinL, ...KEYS.spinR, ...KEYS.grab,
]);

const has = (list: readonly string[], code: string): boolean => list.indexOf(code) >= 0;

export class KeyState {
  private held = new Set<string>();
  /** the direction of the newest steering key still held */
  private dir = 0;
  private spinDir = 0;
  /** a jump key went down since the last jump() read: a tap shorter than a frame still jumps */
  private jumpTap = false;

  /** Key down. Returns the shell action of the key, if any (not on auto-repeat). */
  down(code: string, repeat = false): KeyAction | null {
    this.held.add(code);
    if (has(KEYS.left, code)) this.dir = -1;
    else if (has(KEYS.right, code)) this.dir = 1;
    if (has(KEYS.spinL, code)) this.spinDir = 1;
    else if (has(KEYS.spinR, code)) this.spinDir = -1;
    if (repeat) return null;
    if (has(KEYS.jump, code)) this.jumpTap = true;
    if (has(KEYS.pause, code)) return 'pause';
    if (has(KEYS.retry, code)) return 'retry';
    if (has(KEYS.confirm, code)) return 'confirm';
    return null;
  }

  up(code: string): void {
    this.held.delete(code);
    if (has(KEYS.left, code) || has(KEYS.right, code)) {
      const l = this.any(KEYS.left);
      const r = this.any(KEYS.right);
      this.dir = l && r ? this.dir : l ? -1 : r ? 1 : 0;
    }
    if (has(KEYS.spinL, code) || has(KEYS.spinR, code)) {
      const l = this.any(KEYS.spinL);
      const r = this.any(KEYS.spinR);
      this.spinDir = l && r ? this.spinDir : l ? 1 : r ? -1 : 0;
    }
  }

  clear(): void {
    this.held.clear();
    this.dir = 0;
    this.spinDir = 0;
    this.jumpTap = false;
  }

  private any(list: readonly string[]): boolean {
    for (const c of list) if (this.held.has(c)) return true;
    return false;
  }

  /** -1, 0 or 1 (on/off steering). */
  steer(): number {
    return this.dir;
  }

  /** A jump key held, or tapped since the last call (read once per sample). */
  jump(): boolean {
    const j = this.jumpTap || this.any(KEYS.jump);
    this.jumpTap = false;
    return j;
  }

  crouch(): boolean {
    return this.any(KEYS.crouch);
  }

  /** The sim's spin command of Q / E (newest wins): 1, -1 or 0. */
  spin(): number {
    return this.spinDir;
  }

  /** -1 while a front-flip key is held, 1 a backflip key, 0 none (the caller keeps only presses made in the air). */
  flip(): number {
    return this.any(KEYS.flipUp) ? -1 : this.any(KEYS.flipDown) ? 1 : 0;
  }

  grab(): boolean {
    return this.any(KEYS.grab);
  }
}
