// The look of each biome: colours, light and which backdrop stands on the
// horizon. Keyed by the level name the sim carries in `course.biomes`.
export interface Theme {
  skyTop: number; skyHorizon: number;
  /** distance haze; normally the horizon colour */
  fog: number;
  /** water: flat channel, wave face, just under the crest, and the dark streaks */
  floor: number; wall: number; lip: number; deep: number;
  foam: number;
  sun: number; sunPower: number;
  /** ambient light from the sky and bounced off the water */
  ambientSky: number; ambientWater: number; ambientPower: number;
  /** 0 to 1: the water gives off light (night plankton, lava) */
  glow: number; glowColor: number;
  /** direction to the sun or moon as seen from the surfer: x right, y up, z behind */
  sunDir: [number, number, number];
  /** 0 hides the sun disc, 1 full */
  sunDisc: number;
  clouds: number; cloudColor: number;
  /** tint for the painted cut-outs, which are unlit; white when omitted */
  artTint?: number;
  backdrop: 'cove' | 'reef' | 'night' | 'storm' | 'arctic' | 'lava';
}

// Sunset Cove's colours are measured from the owner's background plate; its sun
// and clouds are painted on the horizon plate, so the code-built ones are off.
const COVE: Theme = {
  skyTop: 0x359cfa, skyHorizon: 0xdfecfe, fog: 0xa1d0f3,
  floor: 0x25b0cb, wall: 0x1fb4cc, lip: 0x5fe0e0, deep: 0x1c8fb8, foam: 0xffffff,
  sun: 0xfff3c4, sunPower: 2.1, ambientSky: 0xcfeaff, ambientWater: 0x2ec4c0, ambientPower: 1.5,
  glow: 0, glowColor: 0x000000, sunDir: [-0.24, 0.37, -0.9], sunDisc: 0, clouds: 0, cloudColor: 0xffffff, backdrop: 'cove',
};

export const THEMES: Record<string, Theme> = {
  'Sunset Cove': COVE,
  'Coral Shallows': {
    ...COVE, skyTop: 0x19a7e8, skyHorizon: 0xc9f6f0, fog: 0xc9f6f0,
    floor: 0x19c9c4, wall: 0x2fdca6, lip: 0xb6f7d0, deep: 0x0f9fb4, sunDir: [0.3, 0.8, -0.5], sunDisc: 1, clouds: 5, backdrop: 'reef',
  },
  'Bioluminescent Night': {
    skyTop: 0x060a2c, skyHorizon: 0x1b2f6e, fog: 0x101d4a,
    floor: 0x0d2f78, wall: 0x123f96, lip: 0x2f7fe0, deep: 0x071a4c, foam: 0x9ff8ff,
    sun: 0xdfe8ff, sunPower: 1.7, ambientSky: 0x9fb4f0, ambientWater: 0x3fe0e8, ambientPower: 2.3,
    glow: 1, glowColor: 0x35f0e0, sunDir: [0.4, 0.5, -0.76], sunDisc: 0.9, clouds: 0, cloudColor: 0x2a3c7a, artTint: 0x9fb2ee, backdrop: 'night',
  },
  'Hurricane Alley': {
    skyTop: 0x3f4d66, skyHorizon: 0x9fb0bf, fog: 0x8fa2b2,
    floor: 0x2f8f9c, wall: 0x3fa89e, lip: 0x9fd8cc, deep: 0x1f6274, foam: 0xf2f7f8,
    sun: 0xdfe8f0, sunPower: 1.2, ambientSky: 0xa9b8c6, ambientWater: 0x3f9aa0, ambientPower: 1.5,
    glow: 0, glowColor: 0x000000, sunDir: [-0.2, 0.8, -0.56], sunDisc: 0, clouds: 9, cloudColor: 0x6d7b8c, artTint: 0xc9d2da, backdrop: 'storm',
  },
  'Arctic Fjord': {
    skyTop: 0x4aa6f0, skyHorizon: 0xe6f6ff, fog: 0xe0f2fc,
    floor: 0x3fb2e6, wall: 0x6fd2f0, lip: 0xc9f2fb, deep: 0x1f7fcb, foam: 0xffffff,
    sun: 0xfff6e0, sunPower: 1.9, ambientSky: 0xdff0ff, ambientWater: 0x7fd0f0, ambientPower: 1.6,
    glow: 0, glowColor: 0x000000, sunDir: [-0.55, 0.32, -0.77], sunDisc: 1, clouds: 3, cloudColor: 0xffffff, backdrop: 'arctic',
  },
  'Lava Tubes': {
    skyTop: 0x2a1030, skyHorizon: 0xff8a3c, fog: 0xb4532c,
    floor: 0x7a2f4a, wall: 0xc4472c, lip: 0xffb347, deep: 0x40183a, foam: 0xffe6b8,
    sun: 0xffb070, sunPower: 1.5, ambientSky: 0xff9a6a, ambientWater: 0xff5a2a, ambientPower: 1.4,
    glow: 0.6, glowColor: 0xff7a1a, sunDir: [0.1, 0.25, -0.96], sunDisc: 0.7, clouds: 4, cloudColor: 0x4a2030, artTint: 0xffc9a8, backdrop: 'lava',
  },
};
/** Levels made in the editor, or anything unknown, get the cove look. */
export const themeOf = (name: string): Theme => THEMES[name] ?? THEMES[name.replace(/ \(editor\)$/, '')] ?? COVE;
