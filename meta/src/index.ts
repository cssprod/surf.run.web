// The meta-game (docs/economy.md): progression and economy as pure functions
// of (save, inputs, explicit time and day arguments, seeds). No DOM, clock,
// random calls or storage in meta/: the web shell passes them in.
export * from './types';
export { SAVE_KEY, BACKUP_V1_KEY, BACKUP_BAD_KEY, SAVE_VERSION, defaultSave, defaultBest, migrate, serialize } from './save';
export {
  CATALOG, DEFAULTS, CAMPAIGN_IDS, BONUS_IDS, LEVEL_IDS, GEMS_PER_LEVEL,
  entry, kindOf, upgradeMax, upgradePrice, earnedOnly, catalogTotals,
} from './catalog';
export {
  buy, equip, owns, equipped, nextPrice, itemState, shopItems, unlockMet, lockText, upgradeLevel,
  earnedItemsDue, setHeadStart, setGrab, runLoadout, type BuyFail, type BuyResult, type ShopItem, type Loadout,
} from './shop';
export { settleRun, walletCoins } from './settle';
export {
  STAR, popcount, starCount, totalStars, levelGemsFound, newStars, starRewards, campaignDone, isUnlocked, unlockedIds,
  levelCard, type LevelCard,
} from './stars';
export {
  playerLevel, xpForLevel, levelUps, titleFor, allTricks, tricksUnlocked, nextTrick, bestGrab, grabIndex, migrateXp,
  type LevelUp, type TrickInfo,
} from './xp';
export {
  MISSIONS, GROUPS, missionDef, tierFor, needMet, reachable, dealMissions, rollMissions, progressMissions, setDone,
  missionText, swapMission, type MissionDef, type MissionGroup,
} from './missions';
export {
  isClockBack, openDay, GIFT_CARD, giftState, claimGift, freeRevivesLeft, revivePrice, payRevive,
  dailySeed, weeklySeed, dailyKit, medalFor, challengeState, medalRewards,
  type Reward, type GiftState, type ReviveOffer, type DailyKit,
} from './daily';
export {
  dayString, dayNumber, localDay, utcDay, daysOf, addDays, daysBetween, weekday, isoWeek, msToNextUtcDay,
  monthOf, monthsBetween, addMonths,
} from './days';
export { MONTH_SETS, LAUNCH_MONTH, monthSet, medalPoints, addMonthPoints, monthShelf, type MonthSet, type MonthGain } from './monthly';
export {
  ACHIEVEMENTS, comboMultOf, runStats, addRunToStats, achievementValue, checkAchievements, achievementList,
  type AchievementDef, type AchievementGain,
} from './achievements';
export {
  RIVALS, ENDLESS_BOARD, LOCAL_PREFIX, levelBoard, weeklyBoard, dailyBoard, boardKind, boardMetric, compareEntries,
  boardKeysForRun, entryFromRun, isPracticeBoard, cpuLabel, cpuEntries, plausible, utf8Length, rowExpiry,
  sharedBoardKeys, LocalProvider, SharedProvider, FallbackProvider, pickProvider, parentGate, checkGate, setOnline,
  type BoardKind, type GateQuestion,
} from './leaderboard';
export { surfName, newPid, ensureProfile, rerollName, renewProfile } from './names';
export { nextGoal } from './goal';
export { NullPayments, PAYMENTS } from './payments';
