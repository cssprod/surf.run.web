// Board Shop: tabs Boards, Designs, Wake, Shorts, Upgrades. Prices only in
// coins and gems earned in play (never money). A card shows what is missing
// to buy it, why it is locked, or Equip / Equipped; boards show their three
// stats, upgrades their level pips. A static card stands in for the 3D preview.
import { BOARDS } from '@sim';
import { buy, equip, shopItems, type CatalogKind, type ShopItem } from '@meta/index';
import { track } from '../../track';
import { btn, esc, icon, money, type IconName } from '../../ui';
import { register } from '../router';
import { sceneLoadout } from '../run';
import { app } from '../state';
import { titleBar } from './common';

const TABS: [CatalogKind, string, IconName][] = [
  ['board', 'Boards', 'board'], ['deck', 'Designs', 'edit'], ['wake', 'Wake', 'foam'], ['shorts', 'Shorts', 'star'], ['upgrade', 'Upgrades', 'up'],
];
let tab: CatalogKind = 'board';

/** UI-only: a board stat of 1.0 fills this much of its bar. */
const STAT_FULL = 1.4;

function statBars(id: string): string {
  const b = BOARDS.find((x) => x.id === id);
  if (!b) return '';
  const bar = (label: string, v: number): string =>
    `<span class="statbar"><small>${label}</small><span class="meter thin"><i style="width:${Math.min(100, (100 * v) / STAT_FULL)}%"></i></span></span>`;
  return `<span class="stats3">${bar('Turn', b.turn)}${bar('Landing', b.land)}${bar('Pop', b.pop)}</span>`;
}

function priceTag(it: ShopItem): string {
  const p = it.price;
  if (!p) return '';
  return `${p.coins ? money('coin', p.coins) : ''}${p.gems ? money('gem', p.gems) : ''}${!p.coins && !p.gems ? '<span class="small">Free</span>' : ''}`;
}

function card(it: ShopItem): string {
  const e = it.entry;
  let action: string;
  if (it.locked) action = `<span class="small lock">${icon('lock')} ${esc(it.locked)}</span>`;
  else if (e.kind !== 'upgrade' && it.equipped) action = `<span class="tag green">Equipped</span>`;
  else if (e.kind !== 'upgrade' && it.owned) action = btn(`equip:${e.id}`, 'Equip', { cls: 'sm' });
  else if (!it.price) action = `<span class="tag gold">Max</span>`;
  else if (it.canBuy) action = btn(`buy:${e.id}`, it.earnedOnly ? 'Claim' : 'Buy', { cls: 'sm go' });
  else action = `<span class="small">Need ${it.missingCoins ? `${it.missingCoins.toLocaleString('en-US')} more coins` : `${it.missingGems} more gems`}</span>`;
  const pips = e.kind === 'upgrade'
    ? `<span class="pips">${Array.from({ length: it.maxLevel }, (_, i) => `<i class="${i < it.level ? 'on' : ''}"></i>`).join('')}</span>` : '';
  return `<div class="tile shopcard ${it.equipped ? 'sel' : ''} ${it.locked ? 'locked' : ''}">
    <span class="body"><b>${esc(e.name)}</b><span class="small">${esc(e.desc)}</span>
      ${e.kind === 'board' ? statBars(e.id) : ''}${pips}
      <span class="buyrow">${it.locked || (it.owned && e.kind !== 'upgrade') ? '' : priceTag(it)}${action}</span></span></div>`;
}

register('shop', {
  layer: 'menu',
  music: 'menu',
  render() {
    app.phase = 'menu';
    const save = app.store.save;
    const items = shopItems(save, tab);
    return {
      html: `${titleBar('Shop')}
        <div class="tabs" role="tablist">${TABS.map(([k, l, ic]) =>
          `<button role="tab" data-act="tab:${k}" aria-selected="${k === tab}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
        <div class="shopgrid">${items.map(card).join('')}</div>
        <p class="small">Everything here is bought with coins and gems you earn by surfing.</p>`,
      acts: {
        back: () => app.router.show('home'),
        tab: (v) => { tab = v as CatalogKind; app.router.refresh(); },
        buy: (id) => {
          const r = buy(app.store.save, id!);
          if (!r.ok) { app.audio.play('denied'); return; }
          app.store.set(r.save);
          app.audio.play('purchase');
          track(id!.startsWith('up.') ? 'upgrade' : 'purchase', { item: id, price: r.spent, wallet: r.save.coins, level: r.level });
          // a new board or cosmetic is worn at once
          if (!id!.startsWith('up.')) { const q = equip(app.store.save, id!); if (q.ok) app.store.set(q.save); }
          app.scene.setLoadout(sceneLoadout());
          app.router.refresh();
        },
        equip: (id) => {
          const r = equip(app.store.save, id!);
          if (!r.ok) return;
          app.store.set(r.save);
          app.audio.play('equip');
          app.scene.setLoadout(sceneLoadout());
          app.router.refresh();
        },
      },
    };
  },
});
