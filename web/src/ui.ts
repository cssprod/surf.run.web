// Interface markup builders and icons. The look is in ui.css.

/** 10.5: 2 px stroke on a 24 px grid. Hazards are angular, collectibles round. */
export const ICONS = {
  // interface
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  same: '<path d="M6 9h12M6 15h12"/>',
  levels: '<path d="M3 9c3 0 3-3 6-3s3 3 6 3 3-3 6-3M3 17c3 0 3-3 6-3s3 3 6 3 3-3 6-3"/>',
  endless: '<path d="M7.5 9a3 3 0 1 0 0 6c3 0 6-6 9-6a3 3 0 1 1 0 6c-3 0-6-6-9-6z"/>',
  board: '<g transform="rotate(35 12 12)"><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M12 3v18"/></g>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  replay: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/>',
  export: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  star: '<path d="M12 4l2.5 5.2 5.5.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.5-.8z"/>',
  warning: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.01"/>',
  foam: '<path d="M6 17a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 17 8a4.5 4.5 0 0 1 1 9z"/>',
  closeout: '<path d="M4 6h16M7 6v9M12 6v12M17 6v9"/>',
  stun: '<path d="M3 12l3-5 4 10 4-10 4 10 3-5"/>',
  // run controls and meta screens (WP8)
  jump: '<path d="M12 20V8M6 13l6-6 6 6"/><path d="M5 4h14"/>',
  crouch: '<path d="M6 6l6 6 6-6M6 12l6 6 6-6"/>',
  shop: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  today: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="M9.5 15l2 2 3.5-4"/>',
  ranks: '<path d="M4 20v-6h5v6M9 20V9h6v11M15 20v-8h5v8"/><path d="M3 20h18"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5h11l-2.5 3.5L17 12H6"/>',
  gem: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16M15 4l-3 16"/>',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  loop: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4l3-2z"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3 9h18M12 9v11"/><path d="M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6 1 6-1.5S14 5 12 9z"/>',
  tilt: '<g transform="rotate(-20 12 12)"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/></g><path d="M3 9a10 10 0 0 0 0 6M21 9a10 10 0 0 1 0 6"/>',
  touch: '<path d="M9 11V5a1.5 1.5 0 0 1 3 0v6M12 10V8.5a1.5 1.5 0 0 1 3 0V11M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-3-4a1.5 1.5 0 0 1 2.3-2L9 15"/>',
  sound: '<path d="M4 10h4l5-4v12l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  // collectibles: round
  coin: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  dollar: '<circle cx="12" cy="12" r="8"/><path d="M12 12V7.5M12 12l4.3-1.4M12 12l2.6 3.7M12 12l-2.6 3.7M12 12l-4.3-1.4"/>',
  pearl: '<circle cx="12" cy="12" r="7"/><path d="M9 10.5A3.5 3.5 0 0 1 12 8.5"/>',
  wax: '<rect x="4" y="7" width="16" height="10" rx="4"/><path d="M9 7v10"/>',
  // hazards: angular or spiked
  rock: '<path d="M3 19l3-8 5-4 5 2 5 10z"/><path d="M11 7l1 5 4 2"/>',
  coral: '<path d="M12 20V6M12 13L7 8M12 13l5-5M7 8V4M7 8H4M17 8V4M17 8h3"/>',
  kelp: '<path d="M12 21c-3-3 3-5 0-8s3-5 0-8"/><path d="M12.5 15.5l4-2M11.5 9.5l-4-2"/>',
  jelly: '<path d="M5 12a7 7 0 0 1 14 0z"/><path d="M8 12v6M12 12v8M16 12v6"/>',
  ice: '<path d="M4 17l3-9 6-3 7 6-2 7z"/><path d="M7 8l5 4 8-1M12 12l-1 6"/>',
  jetski: '<path d="M3 16h14l4-4h-6l-2-3H9l1 3H5z"/><path d="M3 20h12"/>',
  surfer: '<circle cx="12" cy="5" r="2"/><path d="M12 7l-2 6 3 3M10 13l-3 2M11 9l4 2"/><path d="M4 20c6 0 11-1 16-3"/>',
  // biome events
  gust: '<path d="M3 9h10a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7"/>',
  berg: '<path d="M3 17l5-10 3 4 3-7 7 13z"/><path d="M2 20h20"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  vent: '<path d="M4 20h6l2-2 2 2h6"/><path d="M8 14c-2-2 2-3 0-5M16 14c-2-2 2-3 0-5M12 11c-2-2 2-3 0-5"/>',
  // power-ups: one unique shape each
  foil: '<path d="M7 4c7 2 11 8 11 16h-6C12 13 10 8 7 4z"/>',
  magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/><path d="M6 8h4M14 8h4"/>',
  double: '<path d="M3 9l6 7M9 9l-6 7"/><path d="M13 10a2.5 2.5 0 0 1 5 0c0 2.2-5 3.6-5 6h5.5"/>',
  nitro: '<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>',
  // tricks
  spin: '<path d="M12 16c-4.4 0-8-1.5-8-4s3.6-4 8-4 8 1.5 8 4c0 1.3-1 2.4-3 3.2"/><path d="M9 13l3 3-3 3"/>',
  flip: '<path d="M20 12a8 8 0 1 1-8-8"/><path d="M12 1l3 3-3 3"/>',
  railgrab: '<ellipse cx="12" cy="15" rx="9" ry="3"/><path d="M12 4v6"/><circle cx="12" cy="12" r="1.5"/>',
  tailgrab: '<ellipse cx="12" cy="15" rx="9" ry="3"/><path d="M19 4c1 3 1 6 0 8"/><circle cx="19.5" cy="14" r="1.5"/>',
  stalefish: '<ellipse cx="12" cy="13" rx="9" ry="3"/><path d="M5 3c-2 5-1 11 3 15"/><circle cx="9" cy="18.5" r="1.5"/>',
} as const;
export type IconName = keyof typeof ICONS;

export const icon = (name: IconName, cls = ''): string =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export interface BtnOpts { cls?: string; off?: boolean; icon?: IconName; label?: string }
/** Button. `cls`: primary, quiet, sm, icon. Clicks are routed by `data-act`. */
export const btn = (act: string, label: string, o: BtnOpts = {}): string =>
  `<button data-act="${act}" class="btn ${o.cls ?? ''}" ${o.off ? 'disabled' : ''}${o.label ? ` aria-label="${o.label}"` : ''}>` +
  `${o.icon ? icon(o.icon) : ''}${label ? `<span>${label}</span>` : ''}</button>`;

export const stat = (label: string, value: string, cls = ''): string =>
  `<div class="stat ${cls}"><span>${label}</span><b class="num">${value}</b></div>`;

export const chip = (cls: string, ic: IconName | null, label: string): string =>
  `<span class="chip ${cls}">${ic ? icon(ic) : ''}<span>${label}</span></span>`;

/** `pct` 0 to 100. `cls`: go, stop, chain, lead, thin (default colour is sun). */
export const meter = (pct: number, cls = '', label = ''): string =>
  `<span class="meter ${cls}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"` +
  `${label ? ` aria-label="${label}"` : ''}><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;

export const slider = (id: string, label: string, min: number, max: number, step: number, value: number): string =>
  `<label class="stat">${label}<input id="${id}" class="slider" type="range" min="${min}" max="${max}" step="${step}" value="${value}"` +
  ` style="--fill:${(100 * (value - min)) / (max - min)}%"></label>`;
/** Keeps the filled part of a slider track in step with its value. */
export function bindSliders(root: ParentNode): void {
  root.querySelectorAll<HTMLInputElement>('input.slider').forEach((el) => el.addEventListener('input', () => {
    const min = Number(el.min), max = Number(el.max);
    el.style.setProperty('--fill', `${(100 * (Number(el.value) - min)) / (max - min)}%`);
  }));
}

/** The icon for a level item or trick, used identically in the HUD, shop and trick book. */
export const ITEM_ICON: Record<string, IconName> = {
  dollar: 'dollar', pearl: 'pearl', wax: 'wax', rock: 'rock', coral: 'coral', kelp: 'kelp', jelly: 'jelly', ice: 'ice',
  jetski: 'jetski', surfer: 'surfer', gust: 'gust', berg: 'berg', bolt: 'bolt', vent: 'vent', foil: 'foil',
  magnet: 'magnet', nitro: 'nitro', double: 'double',
};
export const TRICK_ICON: Record<string, IconName> = {
  Spin: 'spin', Backflip: 'flip', 'Front Flip': 'flip', 'Rail Grab': 'railgrab', 'Tail Grab': 'tailgrab', Stalefish: 'stalefish',
};

/** Segmented control: one button per option, the chosen one pressed. Clicks are routed by `data-act` = `${act}:${value}`. */
export const seg = (act: string, options: ReadonlyArray<readonly [value: string, label: string]>, value: string): string =>
  `<div class="seg" role="group">${options.map(([v, l]) =>
    `<button data-act="${act}:${v}" aria-pressed="${v === value}">${l}</button>`).join('')}</div>`;

/** Labelled on/off switch. */
export const toggle = (id: string, label: string, on: boolean): string =>
  `<label class="stat">${label}<input id="${id}" class="switch" type="checkbox" ${on ? 'checked' : ''}></label>`;

/** Star row: `bits` lit out of `n` (bit i = star i). */
export const stars = (bits: number, n = 3, cls = ''): string =>
  `<span class="stars ${cls}">${Array.from({ length: n }, (_, i) => `<i class="${bits & (1 << i) ? 'on' : ''}"></i>`).join('')}</span>`;

/** Coins or gems as a pill. */
export const money = (kind: 'coin' | 'gem', n: number | string): string =>
  `<span class="cur"><i class="${kind}"></i><b class="num">${typeof n === 'number' ? n.toLocaleString('en-US') : n}</b></span>`;

/** 10.3 score count-up: 600 ms ease-out. Under "reduce motion" the value is set at once. */
export function countUp(el: HTMLElement, to: number, reduce: boolean, ms = 600): void {
  if (reduce || to <= 0) { el.textContent = String(to); return; }
  const t0 = performance.now();
  const frame = (now: number): void => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = String(Math.round(to * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
