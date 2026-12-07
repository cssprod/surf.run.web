// Placeholder look for each item type, shared by the game view and the editor.
// Every hazard gets its own shape and colour so it reads before final art.
export interface ItemStyle {
  color: number;
  shape: 'disc' | 'sphere' | 'box' | 'cone' | 'rock' | 'gem' | 'ring';
  size: number;
  label: string;
  kind: 'coin' | 'hazard' | 'power' | 'prompt';
}
export const ITEM_STYLE: Record<string, ItemStyle> = {
  dollar: { color: 0xffd23f, shape: 'disc', size: 0.45, label: 'Sand dollar', kind: 'coin' },
  pearl: { color: 0xfff0fb, shape: 'sphere', size: 0.4, label: 'Pearl', kind: 'coin' },
  wax: { color: 0x39d5ff, shape: 'box', size: 0.4, label: 'Wax bar', kind: 'coin' },
  rock: { color: 0x6b2a2a, shape: 'rock', size: 1.0, label: 'Reef rock', kind: 'hazard' },
  coral: { color: 0xff5a36, shape: 'cone', size: 0.9, label: 'Coral head', kind: 'hazard' },
  kelp: { color: 0x1f8a3b, shape: 'cone', size: 0.6, label: 'Kelp', kind: 'hazard' },
  jelly: { color: 0xd94bff, shape: 'sphere', size: 0.7, label: 'Jellyfish (air)', kind: 'hazard' },
  foil: { color: 0x2f6bff, shape: 'gem', size: 0.55, label: 'Hydro-foil fin', kind: 'power' },
  magnet: { color: 0xff2f6b, shape: 'ring', size: 0.5, label: 'Pelican magnet', kind: 'power' },
  nitro: { color: 0xff9a1f, shape: 'gem', size: 0.55, label: 'Nitro spray', kind: 'power' },
  prompt: { color: 0xffffff, shape: 'box', size: 0.3, label: 'Tutorial prompt', kind: 'prompt' },
};
export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
