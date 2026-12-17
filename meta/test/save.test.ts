import { describe, expect, it } from 'vitest';
import { BACKUP_BAD_KEY, BACKUP_V1_KEY, defaultSave, migrate, serialize } from '../src/save';
import { playerLevel } from '../src/xp';
import { isUnlocked } from '../src/stars';

const oldLevel = (xp: number): number => 1 + Math.floor(Math.sqrt(xp / 1500));

describe('migrate', () => {
  it('empty or missing: a fresh save, no backup', () => {
    for (const raw of [null, '', '   ']) {
      const r = migrate(raw);
      expect(r.save).toEqual(defaultSave());
      expect(r.backup).toBeUndefined();
      expect(r.ask).toBeUndefined();
    }
  });

  it("today's version-1 save: coins, xp, bests and settings carried over, backup written", () => {
    const old = {
      coins: 742, xp: 20000,
      best: {
        'sunset-cove': { score: 1240, dist: 610, done: true },
        'coral-shallows': { score: 300, dist: 120, done: false },
        endless: { score: 5000, dist: 2200, done: false },
        custom: { score: 99999, dist: 99, done: true },
      },
      settings: { volume: 0.4, sens: 1.3, unlockAll: true },
    };
    const raw = JSON.stringify(old);
    const r = migrate(raw);
    expect(r.backup).toEqual({ key: BACKUP_V1_KEY, raw });
    expect(r.ask).toBeUndefined();
    const s = r.save;
    expect(s.v).toBe(2);
    expect(s.coins).toBe(742);
    // nobody drops a level or loses a trick
    expect(playerLevel(s.xp)).toBeGreaterThanOrEqual(oldLevel(20000));
    expect(s.xp).toBeGreaterThanOrEqual(20000);
    expect(s.best['sunset-cove']).toEqual({ score: 0, dist: 610, done: true, stars: 1, gemMask: 0 });
    expect(s.best['coral-shallows']).toMatchObject({ score: 0, dist: 120, done: false, stars: 0 });
    expect(s.best.endless).toMatchObject({ score: 0, dist: 2200, stars: 0 });
    expect(s.best.custom).toBeUndefined();
    expect(s.legacy?.best['sunset-cove']).toEqual({ score: 1240, dist: 610 });
    expect(s.legacy?.best.custom).toBeUndefined();
    expect(s.settings.music).toBe(0.4);
    expect(s.settings.sfx).toBe(0.4);
    expect(s.settings.sens).toBe(1.3);
    expect(s.settings.unlockAll).toBe(true);
    expect(s.boards).toEqual(['longboard']);
    expect(s.board).toBe('longboard');
    expect(isUnlocked({ ...s, settings: { ...s.settings, unlockAll: false } }, 'endless')).toBe(true);
  });

  it('xp of an old level is raised to the new curve', () => {
    // old level 4 at 13,500 xp -> new needs 4000 * 9 = 36,000
    const s = migrate(JSON.stringify({ coins: 0, xp: 13500, best: {} })).save;
    expect(s.xp).toBe(36000);
    expect(playerLevel(s.xp)).toBe(4);
  });

  it('the older shape with boards keeps known board ids only', () => {
    const s = migrate(JSON.stringify({ coins: 5, xp: 0, best: {}, boards: ['longboard', 'shortboard', 'jetboard'], board: 'shortboard' })).save;
    expect(s.boards).toEqual(['longboard', 'shortboard']);
    expect(s.board).toBe('shortboard');
    const t = migrate(JSON.stringify({ coins: 5, xp: 0, best: {}, boards: ['jetboard'], board: 'jetboard' })).save;
    expect(t.boards).toEqual(['longboard']);
    expect(t.board).toBe('longboard');
  });

  it('a save with only a custom best keeps no best and no legacy', () => {
    const s = migrate(JSON.stringify({ coins: 10, xp: 0, best: { custom: { score: 100, dist: 50, done: true } } })).save;
    expect(s.best).toEqual({});
    expect(s.legacy).toBeUndefined();
    expect(s.runs).toBe(0);
  });

  it('garbage and non-object JSON: defaults and a bad backup', () => {
    for (const raw of ['{not json', '42', '[1,2]', 'null', '"text"', '{"v":"two"}', '{"v":0}']) {
      const r = migrate(raw);
      expect(r.save).toEqual(defaultSave());
      expect(r.backup).toEqual({ key: BACKUP_BAD_KEY, raw });
      expect(r.ask).toBeUndefined();
    }
  });

  it('a newer version is never overwritten: defaults, backup and ask', () => {
    const raw = JSON.stringify({ v: 3, coins: 99999, something: 'new' });
    const r = migrate(raw);
    expect(r.ask).toBe('newer');
    expect(r.backup).toEqual({ key: BACKUP_BAD_KEY, raw });
    expect(r.save).toEqual(defaultSave());
  });

  it('version 2: round trip of a full save is unchanged', () => {
    const s = defaultSave();
    s.coins = 1234; s.gems = 7; s.xp = 50000; s.runs = 12;
    s.best['sunset-cove'] = { score: 7000, dist: 2400, done: true, stars: 3, gemMask: 0b101 };
    s.boards = ['longboard', 'fish']; s.board = 'fish';
    s.cosmetics.owned.push('deck.lime'); s.cosmetics.deck = 'deck.lime';
    s.upgrades = { 'up.magnet': 2, 'up.coin': 1 };
    s.daily.missions = [{ id: 'tricks', goal: 5, have: 2, done: false, carried: false }];
    s.daily.day = '2027-03-01'; s.daily.maxDay = '2027-03-01';
    s.achievements = { dist: 1 }; s.stats = { dist: 60000 };
    s.profile = { pid: 'abc', name: 'Sunny Otter 27' };
    s.seen = ['hint.jump', 'ctl.sticks', 'ctl.touch', 'look.sheet'];
    s.legacy = { best: { 'coral-shallows': { score: 100, dist: 50 } } };
    s.settings.control = 'tilt';
    const r = migrate(serialize(s));
    expect(r.backup).toBeUndefined();
    expect(r.save).toEqual(s);
  });

  it('version 2: missing fields take defaults, wrong types are repaired, unknown fields are kept', () => {
    const raw = JSON.stringify({
      v: 2, coins: 50, gems: 'lots', extraField: { keep: true },
      settings: { music: 0.2, control: 'mind', futureSetting: 3 },
      daily: { giftStep: 4 },
      cosmetics: { owned: [], deck: 'deck.rainbow' },
      best: { 'sunset-cove': { score: 10 } },
    });
    const s = migrate(raw).save as unknown as Record<string, unknown> & ReturnType<typeof defaultSave>;
    expect(s.coins).toBe(50);
    expect(s.gems).toBe(0);
    expect(s.extraField).toEqual({ keep: true });
    expect(s.settings.music).toBe(0.2);
    expect(s.settings.control).toBe('touch');
    expect((s.settings as unknown as Record<string, unknown>).futureSetting).toBe(3);
    expect(s.settings.online).toBe('off');
    expect(s.daily.giftStep).toBe(4);
    expect(s.daily.challenge).toEqual({ utcDay: '', best: 0, medal: 0 });
    expect(s.cosmetics.owned).toContain('deck.palm');
    expect(s.cosmetics.deck).toBe('deck.palm'); // rainbow is not owned
    expect(s.best['sunset-cove']).toEqual({ score: 10, dist: 0, done: false, stars: 0, gemMask: 0 });
  });
  it('the character sheet look: an older save wears the palm deck, hibiscus shorts and white wake again once; owned items and the board stay', () => {
    const old = defaultSave();
    old.seen = ['ctl.sticks', 'ctl.touch'];
    old.boards = ['longboard', 'fish']; old.board = 'fish';
    old.cosmetics.owned.push('deck.hibiscus', 'shorts.purplestar', 'wake.pink');
    old.cosmetics.deck = 'deck.hibiscus'; old.cosmetics.shorts = 'shorts.purplestar'; old.cosmetics.wake = 'wake.pink';
    const moved = migrate(serialize(old)).save;
    expect(moved.cosmetics).toMatchObject({ deck: 'deck.palm', shorts: 'shorts.hibiscus', wake: 'wake.white' });
    expect(moved.cosmetics.owned).toEqual(expect.arrayContaining(['deck.hibiscus', 'shorts.purplestar', 'wake.pink']));
    expect(moved.board).toBe('fish');
    expect(moved.seen).toContain('look.sheet');
    // worn again afterwards: kept
    moved.cosmetics.shorts = 'shorts.purplestar';
    expect(migrate(serialize(moved)).save.cosmetics.shorts).toBe('shorts.purplestar');
  });
  it('Touch is the default again: a save on Sticks moves back to Touch once; Tilt stays; Sticks picked afterwards is kept', () => {
    // a save from before Sticks (seen nothing), and one moved to Sticks: both end on Touch
    for (const seen of [[], ['ctl.sticks']]) {
      const old = defaultSave();
      old.seen = [...seen];
      old.settings.control = seen.length ? 'sticks' : 'touch';
      const moved = migrate(serialize(old)).save;
      expect(moved.settings.control).toBe('touch');
      expect(moved.seen).toContain('ctl.touch');
      moved.settings.control = 'sticks';
      expect(migrate(serialize(moved)).save.settings.control).toBe('sticks');
    }
    const tilt = defaultSave();
    tilt.seen = [];
    tilt.settings.control = 'tilt';
    expect(migrate(serialize(tilt)).save.settings.control).toBe('tilt');
    // a new player who picks Touch keeps it
    const fresh = defaultSave();
    expect(fresh.settings.control).toBe('touch');
    fresh.settings.control = 'sticks';
    expect(migrate(serialize(fresh)).save.settings.control).toBe('sticks');
  });
  it('controls of the power pad: buttons both -> left (the default), an explicit right is kept; tiltRange inside 8..24; crouchToggle dropped', () => {
    const old = (settings: Record<string, unknown>) => migrate(JSON.stringify({ v: 2, settings })).save.settings;
    const a = old({ buttons: 'both', tiltRange: 25, crouchToggle: true });
    expect(a.buttons).toBe('left');
    expect(a.tiltRange).toBe(16);
    expect('crouchToggle' in a).toBe(false);
    expect(old({ buttons: 'right', tiltRange: 20 })).toMatchObject({ buttons: 'right', tiltRange: 20 });
    expect(old({}).buttons).toBe('left');
    expect(defaultSave().settings.tiltRange).toBe(16);
  });
});
