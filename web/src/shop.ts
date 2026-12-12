// Economy preview screens (docs/economy.md v2): shop with boards, looks and
// Shells, the Surf Pass and the daily gift. Ads and purchases are simulated by
// fakeads.ts. Rules live in econ/src/economy.ts; this file only draws them.
import { BOARDS } from '@sim';
import {
  COSMETICS, ECON, SKUS, applyPurchase, autoGrant, buyCosmetic, canBuy, canClaimTier, canOfferAd, claimDaily, claimTier,
  cosmetic, dailyGift, equip, passTier, recordAd, starterOfferActive, type Cosmetic, type CosmeticKind, type EconSave,
  type Reward, type Sku,
} from '@econ';
import { fakeAd, fakePurchase } from './fakeads';
import { btn, esc, showScreen } from './ui';
import type { Look } from './view';

export interface EconCtx {
  save: { coins: number; boards: string[]; board: string; econ: EconSave; settings: { econ: boolean } };
  persist(): void;
  track(e: string, data?: Record<string, unknown>): void;
  sound(name: string): void;
  back(): void;
  applyLook(): void;
  /** clock in ms, including the "simulate a new day" offset */
  now(): number;
  day(): number;
}

export type ShopTab = 'boards' | 'looks' | 'shells';
const R = ECON.rules;
const KINDS: Array<[CosmeticKind, string]> = [['skin', 'Board skins'], ['suit', 'Wetsuits'], ['trail', 'Wake trails'], ['celebration', 'Celebrations']];
const SOURCE: Record<string, string> = { starter: 'Starter Pack', club: 'Surf Club', pass: 'Surf Pass premium', 'pass-free': 'Surf Pass' };

export const shellsText = (n: number): string => `<span class="shells">◆ ${n} Shells</span>`;
export function rewardText(r: Reward): string {
  const parts: string[] = [];
  if (r.coins) parts.push(`● ${r.coins} coins`);
  if (r.shells) parts.push(`◆ ${r.shells} Shells`);
  if (r.cosmetic) parts.push(esc(cosmetic(r.cosmetic)?.name ?? r.cosmetic));
  return parts.join(' + ') || 'nothing';
}

export function lookOf(s: EconSave): Look {
  const c = (k: CosmeticKind): Cosmetic | undefined => (s.equipped[k] ? cosmetic(s.equipped[k]!) : undefined);
  return {
    board: c('skin')?.colors?.board, nose: c('skin')?.colors?.nose, suit: c('suit')?.colors?.suit,
    trail: c('trail')?.colors?.trail, celebration: s.equipped.celebration ?? '',
  };
}

/** Grant a reward's coins to the wallet (Shells and cosmetics were added by the econ rules). */
function grantCoins(ctx: EconCtx, r: Reward | null): void {
  if (r?.coins) ctx.save.coins += r.coins;
}

/** Run a rewarded ad for a placement, or grant directly for Surf Club. Resolves true if the reward is earned. */
export async function watchFor(ctx: EconCtx, p: 'double' | 'continue' | 'daily' | 'shells', reward: string): Promise<boolean> {
  const e = ctx.save.econ;
  if (autoGrant(e, p)) return true;
  if (!canOfferAd(e, p, ctx.day())) return false;
  ctx.track('ad_offer', { placement: p });
  const ok = await fakeAd(reward, R.adPreviewSec);
  if (!ok) { ctx.track('ad_fail', { placement: p, reason: 'closed' }); return false; }
  const shells = recordAd(e, p, ctx.day());
  ctx.track('ad_reward', { placement: p });
  if (shells) ctx.track('shells_earn', { source: 'ad', amount: shells });
  ctx.persist();
  return true;
}

async function buy(ctx: EconCtx, k: Sku, again: () => void): Promise<void> {
  ctx.track('iap_view', { product: k.id });
  if (!(await fakePurchase(k.name, k.price, k.desc ?? ''))) { ctx.track('iap_fail', { product: k.id, reason: 'cancelled' }); return again(); }
  const r = applyPurchase(ctx.save.econ, k.id);
  grantCoins(ctx, r);
  ctx.track('iap_success', { product: k.id, price: k.price });
  if (r?.shells) ctx.track('shells_earn', { source: 'iap', amount: r.shells });
  ctx.sound('power');
  ctx.persist();
  ctx.applyLook();
  again();
}

export function showShop(ctx: EconCtx, tab: ShopTab = 'boards'): void {
  const e = ctx.save.econ;
  const preview = ctx.save.settings.econ;
  if (!preview) tab = 'boards';
  const acts: Record<string, () => void> = { back: ctx.back };
  const again = (): void => showShop(ctx, tab);
  const tabs = preview
    ? `<div class="tabs">${(['boards', 'looks', 'shells'] as const).map((t) => {
      acts[`tab-${t}`] = () => showShop(ctx, t);
      return btn(`tab-${t}`, t === 'boards' ? 'Boards' : t === 'looks' ? 'Looks' : 'Shells & Club', tab === t ? 'on' : '');
    }).join('')}</div>`
    : '';
  let body = '';
  if (tab === 'boards') body = boardCards(ctx, acts, again);
  else if (tab === 'looks') body = lookCards(ctx, acts, again);
  else body = storeCards(ctx, acts, again);
  showScreen(
    `<h2>Shop</h2>${preview ? '<p class="tag">Economy preview</p>' : ''}
     <p class="wallet">● ${ctx.save.coins} coins${preview ? ` · ${shellsText(e.shells)}` : ''}</p>${tabs}
     ${tab === 'boards' && preview ? '<p class="sub">Boards change how you surf, so they are only ever sold for coins you earn.</p>' : ''}
     ${tab === 'looks' ? '<p class="sub">Looks never change a run. Earn Shells by playing, or buy them.</p>' : ''}
     <div class="cards">${body}</div><div class="row">${btn('back', 'Back')}</div>`, acts,
  );
}

function boardCards(ctx: EconCtx, acts: Record<string, () => void>, again: () => void): string {
  const s = ctx.save;
  const stat = (label: string, v: number): string => `<span>${label} ${v > 1 ? '▲' : v < 1 ? '▼' : '='}</span>`;
  return BOARDS.map((b) => {
    const owned = s.boards.includes(b.id);
    acts[`b-${b.id}`] = () => {
      if (!owned) {
        if (s.coins < b.price) return;
        s.coins -= b.price;
        s.boards.push(b.id);
        ctx.track('purchase', { item: b.id, price: b.price, wallet: s.coins });
        ctx.sound('power');
      }
      s.board = b.id;
      ctx.persist();
      again();
    };
    const label = s.board === b.id ? 'Selected' : owned ? 'Select' : `Buy · ${b.price} coins`;
    return `<div class="card board"><b>${b.name}</b><span>${b.desc}</span>
      <span class="stats">${stat('Carve', b.turn)}${stat('Landing', b.land)}${stat('Flat speed', 1 + b.flat)}</span>
      ${btn(`b-${b.id}`, label, s.board === b.id ? 'primary' : '', s.board === b.id || (!owned && s.coins < b.price))}</div>`;
  }).join('');
}

function swatch(c: Cosmetic): string {
  if (c.kind === 'celebration') return '<div class="swatch" style="background:#ffffff1a"><em>🤙</em></div>';
  const cols = [c.colors?.board, c.colors?.nose, c.colors?.suit, c.colors?.trail].filter(Boolean);
  return `<div class="swatch">${cols.map((x) => `<i style="background:${x}"></i>`).join('')}</div>`;
}

function lookCards(ctx: EconCtx, acts: Record<string, () => void>, again: () => void): string {
  const e = ctx.save.econ;
  return KINDS.map(([kind, title]) => {
    const items = COSMETICS.filter((c) => c.kind === kind);
    const cards = items.map((c) => {
      const owned = e.owned.includes(c.id);
      const on = e.equipped[kind] === c.id;
      const act = `c-${c.id}`;
      let label: string;
      let off = false;
      if (on) { label = 'Take off'; acts[act] = () => { equip(e, kind, null); ctx.persist(); ctx.applyLook(); again(); }; }
      else if (owned) {
        label = 'Equip';
        acts[act] = () => {
          equip(e, kind, c.id);
          ctx.track('cosmetic_equip', { item: c.id });
          ctx.persist(); ctx.applyLook(); again();
        };
      } else if (c.source === 'shop') {
        label = `◆ ${c.price}`;
        off = e.shells < c.price;
        acts[act] = () => {
          if (!buyCosmetic(e, c.id)) return;
          ctx.track('shells_spend', { item: c.id, amount: c.price });
          equip(e, kind, c.id);
          ctx.sound('power');
          ctx.persist(); ctx.applyLook(); again();
        };
      } else { label = SOURCE[c.source] ?? c.source; off = true; }
      return `<div class="card item ${on ? 'equipped' : ''}">${swatch(c)}<b>${esc(c.name)}</b>${btn(act, label, on ? '' : owned ? 'primary' : '', off)}</div>`;
    }).join('');
    return `<h3 style="width:100%;margin:8px 0 0">${title}</h3>${cards}`;
  }).join('');
}

function storeCards(ctx: EconCtx, acts: Record<string, () => void>, again: () => void): string {
  const e = ctx.save.econ;
  const out: string[] = [];
  const freeOk = canOfferAd(e, 'shells', ctx.day());
  acts.freeShells = async () => { await watchFor(ctx, 'shells', `${R.adsShellsPerAd} Shells`); again(); };
  out.push(`<div class="card item"><b>Free Shells</b><span>Watch a short ad for ${R.adsShellsPerAd} Shells.
    ${R.adsShellsAdDailyCap - (e.ads.day === ctx.day() ? e.ads.counts.shells ?? 0 : 0)} left today.</span>
    ${btn('freeShells', '▶ Watch', 'primary', !freeOk)}</div>`);
  const starter = starterOfferActive(e, ctx.now());
  for (const k of SKUS) {
    if (k.pass !== undefined) continue;
    if (k.id === 'surfrun.starter' && !starter && canBuy(e, k.id)) continue;
    const owned = !canBuy(e, k.id);
    acts[`k-${k.id}`] = () => { void buy(ctx, k, again); };
    const offer = k.id === 'surfrun.starter' || k.id === 'surfrun.club';
    let note = k.desc ?? '';
    if (k.id === 'surfrun.starter' && starter) {
      const h = Math.max(0, Math.ceil((e.starterAt! + R.starterOfferHours * 3600e3 - ctx.now()) / 3600e3));
      note += ` Offer ends in ${h} h.`;
    }
    out.push(`<div class="card item ${offer ? 'offer' : ''}"><b>${esc(k.name)}</b>
      ${k.shells && !offer ? `<span>${shellsText(k.shells)}</span>` : ''}${note ? `<span>${esc(note)}</span>` : ''}
      ${btn(`k-${k.id}`, owned ? 'Owned' : k.price, owned ? '' : 'primary', owned)}</div>`);
  }
  return out.join('');
}

export function showPass(ctx: EconCtx): void {
  const e = ctx.save.econ;
  const P = ECON.pass;
  const tier = passTier(e.pass.xp);
  const into = tier >= P.tiers.length ? R.passTierXp : e.pass.xp - tier * R.passTierXp;
  const acts: Record<string, () => void> = { back: ctx.back };
  const again = (): void => showPass(ctx);
  const claim = (t: number, premium: boolean): void => {
    const r = claimTier(e, t, premium);
    if (!r) return;
    grantCoins(ctx, r);
    if (r.shells) ctx.track('shells_earn', { source: 'pass', amount: r.shells });
    ctx.track('pass_tier', { season: P.season, tier: t, premium });
    ctx.sound('power');
    ctx.persist();
  };
  acts.all = () => {
    for (let t = 1; t <= tier; t++) for (const p of [false, true]) if (canClaimTier(e, t, p)) claim(t, p);
    again();
  };
  const passSku = SKUS.find((k) => k.id === P.sku)!;
  acts.premium = () => { void buy(ctx, passSku, again); };
  const cell = (t: number, premium: boolean): string => {
    const r = premium ? P.tiers[t - 1]!.premium : P.tiers[t - 1]!.free;
    const done = e.pass.claimed.includes(`${premium ? 'p' : 'f'}${t}`);
    const act = `t${premium ? 'p' : 'f'}${t}`;
    acts[act] = () => { claim(t, premium); again(); };
    const b = done ? '✓' : canClaimTier(e, t, premium) ? btn(act, 'Claim', 'primary') : premium && !e.pass.premium ? '🔒' : '';
    return `${rewardText(r as Reward)} ${b}`;
  };
  const rows = P.tiers.map((_, i) => {
    const t = i + 1;
    return `<tr class="${t <= tier ? 'reached' : ''}"><td>${t}</td><td>${cell(t, false)}</td><td>${cell(t, true)}</td></tr>`;
  }).join('');
  const any = P.tiers.some((_, i) => canClaimTier(e, i + 1, false) || canClaimTier(e, i + 1, true));
  showScreen(
    `<h2>Surf Pass: ${esc(P.name)}</h2><p class="tag">Economy preview</p>
     <p>Tier ${tier} of ${P.tiers.length} · ${into} / ${R.passTierXp} Swell XP to the next tier</p>
     <div class="passbar"><div style="width:${(100 * into) / R.passTierXp}%"></div></div>
     <p class="sub">Every run earns Swell XP: distance, trick points and clears.</p>
     <div class="row">${any ? btn('all', 'Claim all', 'primary') : ''}
     ${e.pass.premium ? '<span class="ok">Premium unlocked</span>' : btn('premium', `Unlock premium · ${passSku.price}`)}</div>
     <table class="pass"><tr><td>Tier</td><td>Free</td><td>Premium</td></tr>${rows}</table>
     <div class="row">${btn('back', 'Back')}</div>`, acts,
  );
}

export function showDailyGift(ctx: EconCtx): void {
  const e = ctx.save.econ;
  const g = dailyGift(e, ctx.day());
  if (!g) return ctx.back();
  const club = autoGrant(e, 'daily');
  const canAd = canOfferAd(e, 'daily', ctx.day());
  const take = (doubled: boolean): void => {
    const r = claimDaily(e, ctx.day(), doubled);
    grantCoins(ctx, r);
    ctx.track('daily_gift', { day: g.index, doubled, ...r });
    if (r?.shells) ctx.track('shells_earn', { source: 'daily', amount: r.shells });
    ctx.sound('finish');
    ctx.persist();
    ctx.back();
  };
  const days = ECON.dailyGift.map((r, i) => `<td class="${i + 1 === g.index ? 'ok' : ''}">Day ${i + 1}<br>${rewardText(r)}</td>`).join('');
  showScreen(
    `<h2>Daily gift</h2><p class="tag">Economy preview</p><p>Day ${g.index}: <b>${rewardText(g.reward)}</b></p>
     <table><tr>${days}</tr></table>
     <p class="sub">Miss a day and you only step back one day, never to the start.</p>
     <div class="row">${club ? btn('club', 'Collect x2 (Surf Club)', 'primary') : btn('take', 'Collect', canAd ? '' : 'primary')}
     ${!club && canAd ? btn('ad', '▶ Watch ad to double', 'primary') : ''}</div>`,
    {
      take: () => take(false),
      club: () => take(true),
      ad: async () => { take(await watchFor(ctx, 'daily', `Double: ${rewardText(g.reward)}`)); },
    },
  );
}
