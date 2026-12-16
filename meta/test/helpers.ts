// Hand-built RunSummary fixtures and a Map-backed key-value store for the meta tests.
import type { KeyValueStore, RivalTable, RunSummary } from '../src/types';
import rivalsFixture from './fixtures/rivals.json';

export const RIVALS_FIXTURE = rivalsFixture as unknown as RivalTable;

/** A plain run with every counter at 0, overridden by `o`. */
export function summary(o: Partial<RunSummary> = {}): RunSummary {
  return {
    level: 'sunset-cove', mode: 'level', finished: false, cause: 'rock',
    ticks: 3600, seconds: 60, dist: 1500, score: 2500, par: 9000,
    coins: 0, coinsPlaced: 290, gems: 0, gemMask: 0, bestCombo: 0,
    airs: 0, tricks: 0, spins: 0, spins720: 0, flips: 0, grabs: 0, bestTrick: 0,
    loops: 0, bestTubeLoops: 0, tubes: 0, perfects: 0, nearMisses: 0, smashes: 0,
    dodges: 0, ducks: 0, stumbles: 0, shieldsUsed: 0, ramps: 0, lipLeft: 0, lipRight: 0,
    airSeconds: 0, wallSeconds: 0, topSpeed: 40, revives: 0, hitless: false, bestNearStreak: 0, overs: 0, coinRuns: 0, milestones: 0,
    ...o,
  };
}

export class MemoryKV implements KeyValueStore {
  readonly map = new Map<string, string>();
  get(k: string): string | null { return this.map.get(k) ?? null; }
  set(k: string, v: string): void { this.map.set(k, v); }
  remove(k: string): void { this.map.delete(k); }
  keys(): string[] { return [...this.map.keys()]; }
}

export const DAY1 = { local: '2027-03-01', utc: '2027-03-01' };
