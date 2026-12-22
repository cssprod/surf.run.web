// Placeholder look for each item type, shared by the game view and the editor.
// Every hazard gets its own shape and colour so it reads before final art.
// Colours pass the colour-script rule (web/test/colours.test.ts, the same rule as
// the Unity repo's ColourScript): no coin, hazard, power or event shares a hue with,
// or sits too close to, any biome's sky or water. Items that share a level also stay
// apart from each other (a hazard or event versus any other kind, and a coin versus
// a hazard or event also for deuteranopia and protanopia), and the Unity repo's
// colour-blind pairs (Palettes.cs, FlowTests) stay apart. Final art decides the
// real colours.
export interface ItemStyle {
  color: number;
  shape: 'disc' | 'sphere' | 'box' | 'cone' | 'rock' | 'gem' | 'ring';
  size: number;
  label: string;
  /** event = biome rule marker (gust, iceberg, lightning, steam vent) */
  kind: 'coin' | 'hazard' | 'power' | 'event' | 'prompt';
}
export const ITEM_STYLE: Record<string, ItemStyle> = {
  dollar: { color: 0xffd23f, shape: 'disc', size: 0.45, label: 'Sand dollar', kind: 'coin' },
  pearl: { color: 0xfeb6ee, shape: 'sphere', size: 0.4, label: 'Pearl', kind: 'coin' },
  wax: { color: 0xcbf138, shape: 'box', size: 0.4, label: 'Wax bar', kind: 'coin' },
  rock: { color: 0x6d2736, shape: 'rock', size: 1.0, label: 'Reef rock', kind: 'hazard' },
  coral: { color: 0xde6ba2, shape: 'cone', size: 0.9, label: 'Coral head', kind: 'hazard' },
  kelp: { color: 0x1f8a3b, shape: 'cone', size: 0.6, label: 'Kelp', kind: 'hazard' },
  jelly: { color: 0xd94bff, shape: 'sphere', size: 0.7, label: 'Jellyfish (air)', kind: 'hazard' },
  ice: { color: 0xc69bfa, shape: 'box', size: 0.8, label: 'Ice chunk (drifts down)', kind: 'hazard' },
  jetski: { color: 0xd40064, shape: 'box', size: 0.9, label: 'Jet ski (crosses)', kind: 'hazard' },
  surfer: { color: 0x9b5de5, shape: 'cone', size: 0.7, label: 'Surfer (crosses)', kind: 'hazard' },
  gust: { color: 0xa6eaa4, shape: 'ring', size: 0.9, label: 'Wind gust zone', kind: 'event' },
  berg: { color: 0xc6ffb5, shape: 'rock', size: 3.2, label: 'Iceberg shockwave', kind: 'event' },
  bolt: { color: 0xf7ffb0, shape: 'gem', size: 0.8, label: 'Lightning', kind: 'event' },
  vent: { color: 0xffffc4, shape: 'ring', size: 0.9, label: 'Steam vent', kind: 'event' },
  foil: { color: 0x5164fc, shape: 'gem', size: 0.55, label: 'Hydro-foil fin', kind: 'power' },
  magnet: { color: 0xff2f6b, shape: 'ring', size: 0.5, label: 'Pelican magnet', kind: 'power' },
  nitro: { color: 0xc3b116, shape: 'gem', size: 0.55, label: 'Nitro spray', kind: 'power' },
  prompt: { color: 0xffffff, shape: 'box', size: 0.3, label: 'Tutorial prompt', kind: 'prompt' },
};
/**
 * Power-up colours on the HUD chips and the board tint: the art direction 10.1
 * power-up tokens. The pickups on the water use ITEM_STYLE instead, which must
 * pass the biome colour script (boost #ff9a1f shares Sunset Cove's hue, foil
 * #2f6bff Bioluminescent Night's). The board and the chip always match each other.
 */
export const POWER_TOKEN = { foil: 0x2f6bff, magnet: 0xff2f6b, nitro: 0xff9a1f } as const;
export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
