// Surf names and player ids (docs/economy.md section 9). The shell passes a
// random seed (from crypto in the browser); the same seed gives the same name.
import { hex8, rng } from '../../sim/src/hash';
import namesJson from '../data/names.json';
import type { Save } from './types';

const pick = <T>(list: readonly T[], r: number): T => list[Math.floor(r * list.length)]!;

/** "Sunny Otter 27": adjective + sea animal + two digits, from fixed word lists. */
export function surfName(seed: number): string {
  const next = rng(seed);
  const a = pick(namesJson.adjectives, next());
  const b = pick(namesJson.animals, next());
  const span = namesJson.digitsMax - namesJson.digitsMin + 1;
  const d = namesJson.digitsMin + Math.floor(next() * span);
  return `${a} ${b} ${d}`;
}

/** A random-looking 16-hex-digit id from a seed. */
export function newPid(seed: number): string {
  const next = rng(seed ^ 0x5bd1e995);
  return hex8(Math.floor(next() * 4294967296)) + hex8(Math.floor(next() * 4294967296));
}

/** Gives the save an id and a name if it has none. */
export function ensureProfile(save: Save, seed: number): Save {
  if (save.profile.pid && save.profile.name) return save;
  return { ...save, profile: { pid: save.profile.pid || newPid(seed), name: save.profile.name || surfName(seed) } };
}

/** Re-rolls the surf name (the id stays). */
export function rerollName(save: Save, seed: number): Save {
  return { ...save, profile: { ...save.profile, name: surfName(seed) } };
}

/** After "Delete my scores": a new id (and name), so old rows cannot be linked. Call provider.forget(old pid) first. */
export function renewProfile(save: Save, seed: number): Save {
  return { ...save, profile: { pid: newPid(seed), name: surfName(seed) } };
}
