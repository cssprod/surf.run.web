// Look of each item type for the new view and tools (editor, lab, legends):
// the same shape as web/src/items.ts, extended with the remodel's items and
// the current names (sim-spec section 7: the painted art is coin, gem, buoy,
// crate and shark fin).
export interface ItemStyle {
  color: number;
  shape: 'disc' | 'sphere' | 'box' | 'cone' | 'rock' | 'gem' | 'ring' | 'ramp';
  size: number;
  label: string;
  /** event = biome rule marker (gust, iceberg, lightning, steam vent); launch = ramp or vent */
  kind: 'coin' | 'hazard' | 'power' | 'event' | 'prompt' | 'launch';
}
export const ITEM_STYLE: Record<string, ItemStyle> = {
  dollar: { color: 0xffd23f, shape: 'disc', size: 0.45, label: 'Coin', kind: 'coin' },
  pearl: { color: 0x2f9bff, shape: 'gem', size: 0.4, label: 'Blue gem', kind: 'coin' },
  wax: { color: 0x39d5ff, shape: 'sphere', size: 0.45, label: 'Wax shield', kind: 'power' },
  foil: { color: 0x2f6bff, shape: 'gem', size: 0.55, label: 'Hover', kind: 'power' },
  magnet: { color: 0xff2f6b, shape: 'ring', size: 0.5, label: 'Magnet', kind: 'power' },
  nitro: { color: 0xff9a1f, shape: 'gem', size: 0.55, label: 'Rocket', kind: 'power' },
  rock: { color: 0x6b2a2a, shape: 'rock', size: 1.0, label: 'Rock', kind: 'hazard' },
  coral: { color: 0xff5a36, shape: 'cone', size: 0.9, label: 'Buoy', kind: 'hazard' },
  kelp: { color: 0xb8742a, shape: 'box', size: 0.7, label: 'Crate (stumble)', kind: 'hazard' },
  ice: { color: 0xdff6ff, shape: 'box', size: 0.8, label: 'Ice (drifts down)', kind: 'hazard' },
  surfer: { color: 0x9b5de5, shape: 'cone', size: 0.7, label: 'Rival surfer (crosses)', kind: 'hazard' },
  jetski: { color: 0x7d97b8, shape: 'cone', size: 0.9, label: 'Shark fin (crosses)', kind: 'hazard' },
  leap: { color: 0x5d7596, shape: 'cone', size: 1.1, label: 'Leaping shark (duck!)', kind: 'hazard' },
  jelly: { color: 0xd94bff, shape: 'sphere', size: 0.7, label: 'Jellyfish (stumble)', kind: 'hazard' },
  gust: { color: 0xc8d6e5, shape: 'ring', size: 0.9, label: 'Wind gust', kind: 'event' },
  berg: { color: 0xffffff, shape: 'rock', size: 3.2, label: 'Iceberg shockwave', kind: 'event' },
  bolt: { color: 0xfff06a, shape: 'gem', size: 0.8, label: 'Lightning (ride high)', kind: 'event' },
  ramp: { color: 0xd99a56, shape: 'ramp', size: 1.8, label: 'Jump ramp', kind: 'launch' },
  vent: { color: 0xff7a1a, shape: 'ring', size: 0.9, label: 'Steam vent', kind: 'launch' },
  prompt: { color: 0xffffff, shape: 'box', size: 0.3, label: 'Tutorial prompt', kind: 'prompt' },
};
/** Style for a level item: a leaping `jetski` is shown as 'leap'. */
export const styleOf = (t: string, isLeap = false): ItemStyle | undefined => ITEM_STYLE[isLeap && t === 'jetski' ? 'leap' : t];
export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
