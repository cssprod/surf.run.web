// Screens: a registry (screens register themselves by name; the router knows
// none of them), delegated clicks on `data-act`, key shortcuts (Enter = the
// primary button, Escape = the screen's `back` action) and the painted
// backdrop behind every screen that is not drawn over a run.
import { bindSliders } from '../ui';

/** Where a screen sits: on the home picture, over the blurred picture, or over the frozen run. */
export type Layer = 'home' | 'menu' | 'run';

export interface ScreenView {
  html: string;
  /** click handlers by `data-act`; `name:value` acts fall back to the handler named `name` with the value */
  acts: Record<string, (value?: string) => void>;
  /** 'sheet' = a centred column, 'boxed' = a card, 'full' = markup laid straight on the screen (home) */
  frame?: 'sheet' | 'boxed' | 'full';
  /** after the markup is in the page: bind inputs, start count-ups */
  mount?: (root: HTMLElement) => void;
}

export interface ScreenDef<P = unknown> {
  layer: Layer;
  /** music scene while open */
  music?: 'menu' | 'results';
  render(params: P): ScreenView;
}

export interface RouterHooks {
  /** a button was pressed (sound, vibration) */
  click(act: string, back: boolean): void;
  /** the layer changed (backdrop, HUD, scene rendering) */
  layer(layer: Layer | null, music: 'menu' | 'results' | null): void;
}

const registry = new Map<string, ScreenDef<never>>();

/** Add a screen. Screens call this at import time; the router never lists them. */
export function register<P>(name: string, def: ScreenDef<P>): void {
  registry.set(name, def as ScreenDef<never>);
}
export const hasScreen = (name: string): boolean => registry.has(name);

export class Router {
  current: string | null = null;
  private params: unknown = undefined;
  private acts: ScreenView['acts'] = {};
  private open = false;

  constructor(readonly root: HTMLElement, private readonly backdrop: HTMLElement, private readonly hooks: RouterHooks) {
    root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el || !this.open || el.hasAttribute('disabled') || !root.contains(el)) return;
      this.fire(el.dataset.act!);
    });
  }

  get isOpen(): boolean { return this.open; }

  /** Run a `data-act` (also used by key shortcuts and tests). */
  fire(act: string): void {
    const i = act.indexOf(':');
    const name = i < 0 ? act : act.slice(0, i);
    const fn = this.acts[act] ?? this.acts[name];
    this.hooks.click(act, name === 'back');
    if (fn) fn(i < 0 ? undefined : act.slice(i + 1));
  }

  show<P>(name: string, params?: P): void {
    const def = registry.get(name) as ScreenDef<P> | undefined;
    if (!def) throw new Error(`no screen '${name}'`);
    this.current = name;
    this.params = params;
    const v = def.render(params as P);
    this.acts = v.acts;
    const frame = v.frame ?? 'sheet';
    this.root.innerHTML = frame === 'full' ? v.html : `<div class="sheet ${frame === 'boxed' ? 'boxed' : ''}">${v.html}</div>`;
    this.root.classList.toggle('full', frame === 'full');
    this.root.classList.toggle('boxed', frame === 'boxed');
    this.root.dataset.screen = name;
    this.backdrop.className = def.layer === 'home' ? 'home' : def.layer === 'menu' ? 'soft' : 'off';
    this.root.classList.toggle('overrun', def.layer === 'run');
    this.root.classList.remove('off');
    this.open = true;
    this.root.scrollTop = 0;
    bindSliders(this.root);
    v.mount?.(this.root);
    this.hooks.layer(def.layer, def.music ?? null);
  }

  /** Draw the open screen again with the same parameters (after a purchase, a setting). */
  refresh(): void {
    if (this.current && this.open) {
      const top = this.root.scrollTop;
      this.show(this.current, this.params);
      this.root.scrollTop = top;
    }
  }

  hide(): void {
    this.root.classList.add('off');
    this.backdrop.className = 'off';
    this.open = false;
    this.current = null;
    this.acts = {};
    this.hooks.layer(null, null);
  }

  /** Enter: the screen's primary button. */
  confirm(): void {
    if (!this.open) return;
    this.root.querySelector<HTMLElement>('.btn.primary:not([disabled])')?.click();
  }

  /** Escape: the screen's back action, if it has one. Returns whether one ran. */
  back(): boolean {
    if (!this.open || !this.acts.back) return false;
    this.fire('back');
    return true;
  }
}
