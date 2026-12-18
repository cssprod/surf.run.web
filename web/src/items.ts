// Look of each item type, shared by the game view, the editor and the handoff
// asset list. The 3D models themselves are in look/models.ts; `color` is the
// item's signature colour (editor dots, pickup bursts) and `width` its
// on-screen width across the wall in metres, built to the sim's hit width.
export interface ItemStyle {
  color: number;
  /** short description of the cartoon model in the web build */
  look: string;
  width: number;
  label: string;
  /** event = biome rule marker (gust, iceberg, lightning, steam vent) */
  kind: 'coin' | 'hazard' | 'power' | 'event' | 'prompt';
}
export const ITEM_STYLE: Record<string, ItemStyle> = {
  dollar: { color: 0xffc21a, look: 'spinning gold coin with a $ (silver in Lava Tubes)', width: 0.8, label: 'Sand dollar', kind: 'coin' },
  pearl: { color: 0xfff0fa, look: 'glossy pearl on an open lilac shell', width: 0.85, label: 'Pearl', kind: 'coin' },
  wax: { color: 0xc8f03c, look: 'spinning lime wax puck with a star', width: 0.7, label: 'Wax bar', kind: 'coin' },
  rock: { color: 0x7a6f86, look: 'lumpy rock, red-and-white buoy or wooden crate, foam ring', width: 1.7, label: 'Reef rock', kind: 'hazard' },
  coral: { color: 0x9a5cff, look: 'bulbous violet coral with pink-tipped branches, foam ring', width: 1.7, label: 'Coral head', kind: 'hazard' },
  kelp: { color: 0x37c25a, look: 'swaying kelp ribbons with floats on a slick', width: 1.7, label: 'Kelp', kind: 'hazard' },
  jelly: { color: 0xff8fd8, look: 'sleepy pink jellyfish bouncing in the air', width: 1.0, label: 'Jellyfish (air)', kind: 'hazard' },
  ice: { color: 0xbff0ff, look: 'faceted ice block with a dark-blue outline, foam ring', width: 1.8, label: 'Ice chunk (drifts down)', kind: 'hazard' },
  jetski: { color: 0x18b6c8, look: 'jet ski with a goofy rider and a foam wake', width: 1.7, label: 'Jet ski (crosses)', kind: 'hazard' },
  surfer: { color: 0x9b5de5, look: 'surfer in a purple vest on a fish board', width: 1.7, label: 'Surfer (crosses)', kind: 'hazard' },
  gust: { color: 0xc8d6e5, look: 'white wind swirls', width: 1.4, label: 'Wind gust zone', kind: 'event' },
  berg: { color: 0xffffff, look: 'faceted iceberg on the open water', width: 6, label: 'Iceberg shockwave', kind: 'event' },
  bolt: { color: 0xffe23a, look: 'zig-zag lightning bolt under a storm cloud', width: 1.2, label: 'Lightning', kind: 'event' },
  vent: { color: 0xff7a1a, look: 'glowing crack with a pulsing steam column', width: 2.2, label: 'Steam vent', kind: 'event' },
  foil: { color: 0x3b7bff, look: 'blue hydrofoil in a spinning bubble', width: 1.25, label: 'Hydro-foil fin', kind: 'power' },
  magnet: { color: 0xff4fa3, look: 'pink horseshoe magnet in a spinning bubble', width: 1.25, label: 'Pelican magnet', kind: 'power' },
  nitro: { color: 0xff9f1c, look: 'orange rocket spray can in a spinning bubble', width: 1.25, label: 'Nitro spray', kind: 'power' },
  prompt: { color: 0xffffff, look: 'tutorial text (HUD only)', width: 0.3, label: 'Tutorial prompt', kind: 'prompt' },
};
export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
