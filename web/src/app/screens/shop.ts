// Board Shop: tabs Boards, Designs, Wake, Shorts, Upgrades. Prices only in
// coins and gems earned in play (never money). A card shows what is missing
// to buy it, why it is locked, or Equip / Equipped; boards show their three
// stats, upgrades their level pips. Previews share the rider artwork and palettes.
import { preview, mountDecks } from '../shop-preview';
import { BOARDS } from '@sim';
import { buy, equip, shopItems, type CatalogKind, type ShopItem } from '@meta/index';
import { track } from '../../track';
import { btn, esc, icon, money, type IconName } from '../../ui';
import { register, type ScreenView } from '../router';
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
  const current = BOARDS.find(x => x.id === app.store.save.board) ?? BOARDS[0]!;
  const bar = (label: string, v: number, base: number): string => {
    const delta = Math.round(100 * (v / base - 1));
    const change = delta > 0 ? `+${delta}%` : delta ? `${delta}%` : 'Same';
    return `<span class="statbar"><small>${label}</small><span class="meter thin"><i style="width:${Math.min(100, (100 * v) / STAT_FULL)}%"></i></span><small>${id === current.id ? 'Base' : change}</small></span>`;
  };
  return `<span class="stats3">${bar('Turn', b.turn, current.turn)}${bar('Landing', b.land, current.land)}${bar('Pop', b.pop, current.pop)}</span>`;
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
    ${preview(e, app.store.save)}
    <span class="body"><b>${esc(e.name)}</b><span class="small">${esc(e.desc)}</span>
      ${e.kind === 'board' ? statBars(e.id) : ''}${pips}
      <span class="buyrow">${it.locked || (it.owned && e.kind !== 'upgrade') ? '' : priceTag(it)}${action}</span></span></div>`;
}

interface Quote { id: string; top: number }

register<Quote | undefined>('shop', {
  layer: 'menu',
  music: 'menu',
  render(quote): ScreenView {
    app.phase = 'menu';
    const save = app.store.save;
    const items = shopItems(save, tab);
    const current = BOARDS.find(b => b.id === save.board);
    const selected = items.find(it => it.entry.id === quote?.id);
    if (quote && selected?.canBuy && selected.price) {
      const { entry, price, level } = selected;
      const upgrade = entry.kind === 'upgrade';
      const close = () => {
        app.router.show('shop');
        app.router.root.scrollTop = quote.top;
      };
      return {
        frame: 'boxed',
        html: `<h2 class="ribbon">${esc(entry.name)}</h2>
          <p class="sub">${esc(entry.desc)}</p>
          <p class="note">${upgrade ? `Upgrade to level ${level + 1}?` : 'Equip this item now?'}</p>
          <div class="row">${priceTag(selected)}</div>
          <p class="small">After purchase · ${save.coins - price.coins} coins · ${save.gems - price.gems} gems</p>
          <div class="col">${btn('confirm', selected.earnedOnly ? 'Claim and equip' : upgrade ? 'Buy upgrade' : 'Buy and equip', { cls: 'primary' })}
          ${btn('back', 'Cancel', { cls: 'quiet' })}</div>`,
        acts: {
          back: close,
          confirm: () => {
            // Never accept a stale quote after a save update or another purchase.
            if (app.store.save !== save) { close(); return; }
            const r = buy(save, entry.id);
            if (!r.ok) { app.audio.play('denied'); close(); return; }
            const worn = upgrade ? null : equip(r.save, entry.id);
            app.store.set(worn?.ok ? worn.save : r.save);
            app.audio.play('purchase');
            track(upgrade ? 'upgrade' : 'purchase', { item: entry.id, price: r.spent, wallet: r.save.coins, level: r.level });
            app.scene.setLoadout(sceneLoadout());
            close();
          },
        },
      };
    }
    const owned = items.filter((it) => it.owned || it.equipped).length;
    const available = items.filter((it) => !it.locked && it.canBuy).length;
    return {
      mount: mountDecks,
      html: `${titleBar('Shop')}
        <div class="panel shop-wallet">
          <div class="row"><b>Your wallet</b><span class="small">${owned}/${items.length} owned</span></div>
          <div class="row"><span class="cur"><i class="coin"></i><b class="num">${save.coins.toLocaleString('en-US')}</b></span><span class="cur"><i class="gem"></i><b class="num">${save.gems.toLocaleString('en-US')}</b></span></div>
          <p class="small">${available ? `${available} ${available === 1 ? 'item is' : 'items are'} ready to buy.` : 'Keep surfing to earn coins and gems for your next unlock.'}</p>
        </div>
        <div class="tabs" role="tablist">${TABS.map(([k, l, ic]) =>
          `<button role="tab" data-act="tab:${k}" aria-selected="${k === tab}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
        ${tab === 'board' && current ? `<p class="small">Compared with ${esc(current.name)} · Turn changes steering speed, Landing changes how far off upright you can land, and Pop changes launch speed.</p>` : ''}
        <div class="shopgrid" aria-label="${TABS.find(([k]) => k === tab)?.[1] ?? 'Shop'} items">${items.map(card).join('')}</div>
        <p class="small">Prices use earned coins and gems only. Locked items show their unlock requirement; upgrades can be bought more than once until max level.</p>`,
      acts: {
        back: () => app.router.show('home'),
        tab: (v) => { tab = v as CatalogKind; app.router.refresh(); },
        buy: (id) => {
          if (id) app.router.show('shop', { id, top: app.router.root.scrollTop });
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
