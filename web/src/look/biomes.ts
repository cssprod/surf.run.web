// Per-biome look for the cartoon direction (docs/ART_DIRECTION.md section 6).
// View-only: the sim never reads this. Keyed by the level name the sim puts in
// Course.biomes; anything unknown falls back to the level's own sky/water.
export type SetPiece = 'cove' | 'coral' | 'night' | 'storm' | 'arctic' | 'lava';
export type Weather = 'none' | 'rain' | 'snow' | 'ash' | 'glow';

export interface BiomeLook {
  skyTop: number;
  skyHorizon: number;
  /** colour of the far sea where it meets the horizon */
  seaFar: number;
  /** sun or moon direction (from the scene toward the light), not normalised */
  sun: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  /** draw a disc and glow for the sun or moon in the sky */
  disc: number | null;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** wave: base of the wall, middle, and the glowing water under the lip */
  deep: number;
  mid: number;
  lip: number;
  /** ripple lines and streaks on the water */
  line: number;
  foam: number;
  /** open, flat water beside the trough */
  flat: number;
  cloud: number;
  clouds: number;
  stars: boolean;
  set: SetPiece;
  weather: Weather;
  /** coin colour, kept away from the biome palette (art direction 6) */
  coin: number;
  /** emissive lift on coins so they stay bright in dim biomes */
  coinGlow: number;
  dark: boolean;
}

const BASE: BiomeLook = {
  skyTop: 0x2f8fe8, skyHorizon: 0xbfe9ff, seaFar: 0x38c7e0,
  sun: [-0.4, 0.75, -0.5], sunColor: 0xfff3dc, sunIntensity: 2.6, disc: null,
  hemiSky: 0xd8f3ff, hemiGround: 0x2a7fa8, hemiIntensity: 1.5,
  deep: 0x0a8fc2, mid: 0x18c3dd, lip: 0x8ff3ea, line: 0xc8fbff, foam: 0xffffff, flat: 0x14b5d6,
  cloud: 0xffffff, clouds: 9, stars: false, set: 'coral', weather: 'none', coin: 0xffc21a, coinGlow: 0.15, dark: false,
};

export const LOOKS: Record<string, BiomeLook> = {
  // The reference frame: bright turquoise water, blue sky warming toward a
  // golden horizon, lighthouse island.
  'Sunset Cove': {
    ...BASE,
    skyTop: 0x2c8be6, skyHorizon: 0xffd9a0, seaFar: 0x3cc6d8,
    sun: [-0.55, 0.42, -0.7], sunColor: 0xffe2b0, sunIntensity: 2.7, disc: 0xfff1c4,
    hemiSky: 0xe6f6ff, hemiGround: 0x2f86b0,
    deep: 0x0b8cc4, mid: 0x1cc4de, lip: 0xa8f7e6, flat: 0x17b4d4,
    set: 'cove',
  },
  'Coral Shallows': {
    ...BASE,
    skyTop: 0x1f86e8, skyHorizon: 0xc9f1ff, seaFar: 0x3fd7d6,
    sun: [0.3, 0.9, -0.4], sunIntensity: 2.8,
    deep: 0x00a3b8, mid: 0x22d6d0, lip: 0xb6fff0, line: 0xe4fff9, flat: 0x22c9cf,
    set: 'coral',
  },
  'Bioluminescent Night': {
    ...BASE,
    skyTop: 0x0a1240, skyHorizon: 0x3a3f8f, seaFar: 0x16245e,
    sun: [0.5, 0.55, -0.7], sunColor: 0xb8c8ff, sunIntensity: 0.9, disc: 0xfff6d8,
    hemiSky: 0x5a6ad0, hemiGround: 0x0a1a40, hemiIntensity: 1.1,
    deep: 0x0c2a66, mid: 0x14408c, lip: 0x32d9ff, line: 0x5ffcff, foam: 0xbffcff, flat: 0x0f2a6a,
    cloud: 0x4a4f9a, clouds: 5, stars: true, set: 'night', weather: 'glow', coin: 0xffd23a, coinGlow: 0.75, dark: true,
  },
  'Hurricane Alley': {
    ...BASE,
    skyTop: 0x4a5f86, skyHorizon: 0xaab8cc, seaFar: 0x5f8f9c,
    sun: [0.2, 0.8, -0.3], sunColor: 0xe6eeff, sunIntensity: 1.7,
    hemiSky: 0xc8d6ee, hemiGround: 0x2e5566, hemiIntensity: 1.5,
    deep: 0x1d6f80, mid: 0x3a96a3, lip: 0x9fe0dc, line: 0xe8ffff, flat: 0x2f8796,
    cloud: 0xd8e0ee, clouds: 14, set: 'storm', weather: 'rain', coin: 0xffcc1a, coinGlow: 0.3,
  },
  'Arctic Fjord': {
    ...BASE,
    skyTop: 0x5aa8f0, skyHorizon: 0xe8f6ff, seaFar: 0x7fd8dc,
    sun: [-0.3, 0.45, -0.8], sunColor: 0xfff8ee, sunIntensity: 2.4, disc: 0xffffff,
    hemiSky: 0xeef8ff, hemiGround: 0x6fa8d0,
    deep: 0x2a9db8, mid: 0x5cc9d0, lip: 0xc8fff4, line: 0xf0ffff, flat: 0x4fbccc,
    clouds: 6, set: 'arctic', weather: 'snow', coin: 0xffb81a,
  },
  'Lava Tubes': {
    ...BASE,
    skyTop: 0x2c1a4a, skyHorizon: 0xe8825a, seaFar: 0x4a3a6a,
    sun: [-0.6, 0.35, -0.7], sunColor: 0xffb27a, sunIntensity: 2.0,
    hemiSky: 0xffb08a, hemiGround: 0x2a1840, hemiIntensity: 1.3,
    deep: 0x2a2258, mid: 0x3f3a82, lip: 0x8fa6ff, line: 0xffc89a, foam: 0xfff0e6, flat: 0x342c6a,
    cloud: 0x6a5a7a, clouds: 8, set: 'lava', weather: 'ash', coin: 0xf2f6ff, coinGlow: 0.5,
  },
};

export function lookFor(name: string, sky: string, water: string, dark: boolean): BiomeLook {
  const l = LOOKS[name];
  if (l) return l;
  const s = parseInt((sky || '#8fc7e8').slice(1), 16);
  const w = parseInt((water || '#2a8fb0').slice(1), 16);
  return { ...BASE, skyTop: s, skyHorizon: s, seaFar: w, deep: w, mid: w, flat: w, dark };
}
