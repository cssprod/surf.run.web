// Keyboard, pure: which keys are held, with the newest steering key winning.
// A/D or arrows steer; Space, W or Up jump; S, Down or Shift crouch;
// Esc or P pause, R retry, Enter the primary button (shell actions).

export type KeyAction = 'pause' | 'retry' | 'confirm';

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  crouch: ['KeyS', 'ArrowDown', 'ShiftLeft', 'ShiftRight'],
  pause: ['Escape', 'KeyP'],
  retry: ['KeyR'],
  confirm: ['Enter', 'NumpadEnter'],
} as const;

/** Keys whose browser default (scrolling) is suppressed during play. */
export const GAME_KEYS: ReadonlySet<string> = new Set([...KEYS.left, ...KEYS.right, ...KEYS.jump, ...KEYS.crouch]);

const has = (list: readonly string[], code: string): boolean => list.indexOf(code) >= 0;

export class KeyState {
  private held = new Set<string>();
  /** the direction of the newest steering key still held */
  private dir = 0;

  /** Key down. Returns the shell action of the key, if any (not on auto-repeat). */
  down(code: string, repeat = false): KeyAction | null {
    this.held.add(code);
    if (has(KEYS.left, code)) this.dir = -1;
    else if (has(KEYS.right, code)) this.dir = 1;
    if (repeat) return null;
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
  }

  clear(): void {
    this.held.clear();
    this.dir = 0;
  }

  private any(list: readonly string[]): boolean {
    for (const c of list) if (this.held.has(c)) return true;
    return false;
  }

  /** -1, 0 or 1 (on/off steering). */
  steer(): number {
    return this.dir;
  }

  jump(): boolean {
    return this.any(KEYS.jump);
  }

  crouch(): boolean {
    return this.any(KEYS.crouch);
  }
}
