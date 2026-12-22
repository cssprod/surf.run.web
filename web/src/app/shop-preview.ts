import type { CatalogEntry, Save } from '@meta/index';
import { BOARD_SHAPES, DECKS, paintDeck, SHORTS, WAKES } from '../scene/surfer';
import { esc } from '../ui';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

function shorts(id: string): string {
  const s = SHORTS[id]!;
  const flowers = [[56, 39], [70, 65], [98, 56], [110, 33]].map(([x,y]) =>
    `<g transform="translate(${x},${y})" fill="${hex(s.print)}">
      ${Array.from({length: 5}, (_,i) => `<ellipse rx="3.5" ry="5" cy="-5" transform="rotate(${72*i})"/>`).join('')}
      <circle r="2.6" fill="${hex(s.dot)}"/></g>`).join('');
  return `<path d="M47 14Q80 19 113 14L124 73Q105 82 86 79L80 55L74 79Q55 82 36 73Z" fill="${hex(s.main)}" stroke="#103055" stroke-width="3"/>
    <path d="M47 19Q80 24 113 19M38 70Q55 78 74 75M86 75Q105 78 122 70" fill="none" stroke="${hex(s.hem)}" stroke-width="6"/>
    ${flowers}<path d="M76 34L80 22L86 34" fill="none" stroke="white" stroke-width="3"/>`;
}

function wake(id: string): string {
  const w = WAKES[id]!;
  const colors = w.rainbow ? ['#ff679a','#ffb94b','#ffef62','#61efa6','#64cbff','#bd8eff'] : [hex(w.color)];
  return `<path d="M-5 68Q25 40 67 48T168 22" fill="none" stroke="#0ac2e9" stroke-width="32" opacity=".55"/>
    ${colors.map((c,i) => `<path d="M-5 65Q25 37 67 45T168 19" transform="translate(0 ${(i-(colors.length-1)/2)*4})" fill="none" stroke="${c}" stroke-width="${w.rainbow ? 4 : 13}"/>`).join('')}
    ${[14,33,57,89,118,145].map((x,i) => `<g transform="translate(${x} ${i%2 ? 20 : 72})" fill="${colors[i%colors.length]}">
      ${w.sparkle ? '<path d="M0-10L3-3L9 0L3 3L0 10L-3 3L-9 0L-3-3Z"/>' : '<circle r="3"/>'}</g>`).join('')}`;
}

const art: Record<string,string> = { 'up.magnet':'magnet', 'up.rocket':'rocket', 'up.coin':'coin' };
const badges: Record<string,string> = {
  'up.hover': '<ellipse cx="80" cy="70" rx="44" ry="7" fill="#48dfff"/><path d="M32 46Q80 18 128 46Q80 68 32 46Z" fill="#ffc535"/><path d="M45 43L115 43" stroke="white" stroke-width="6"/>',
  'up.wax': '<path d="M80 10L112 22Q112 70 80 82Q48 70 48 22Z" fill="#53ecdf" stroke="white" stroke-width="5"/><path d="M66 43L78 55L96 32" fill="none" stroke="#0867ab" stroke-width="7"/>',
  'up.headstart': '<path d="M39 21L65 46L39 71M68 21L94 46L68 71M97 21L123 46L97 71" stroke="#ffcb3b" stroke-width="14" fill="none"/>',
  'up.lifeguard': '<circle cx="80" cy="46" r="28" stroke="white" stroke-width="17" fill="none"/><circle cx="80" cy="46" r="28" stroke="#ff6046" stroke-width="18" stroke-dasharray="22 22" fill="none"/>',
};

export function preview(e: CatalogEntry, save: Save): string {
  const id = e.id;
  let content: string;
  if (e.kind === 'board' || e.kind === 'deck') {
    const shape = BOARD_SHAPES[e.kind === 'board' ? id : save.board] ?? BOARD_SHAPES.longboard!;
    const deck = e.kind === 'deck' ? id : save.cosmetics.deck;
    content = `<canvas width="96" height="320" data-deck="${esc(DECKS[deck] ? deck : 'deck.palm')}" data-tail="${shape.swallow}" style="width:${shape.w*60}px;height:${shape.len*60}px"></canvas>`;
    if (e.kind === 'board') content += `<small>${shape.fins} fin${shape.fins === 1 ? '' : 's'}</small>`;
  } else if (art[id]) {
    content = `<img alt="" src="./art/${art[id]}.webp">`;
  } else {
    content = `<svg viewBox="0 0 160 92">${e.kind === 'shorts' ? shorts(id) : e.kind === 'wake' ? wake(id) : badges[id]}</svg>`;
  }
  return `<div class="item-preview" role="img" aria-label="${esc(e.name)} preview">${content}</div>`;
}

export function mountDecks(root: HTMLElement): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-deck]').forEach(cv =>
    paintDeck(cv, cv.dataset.deck!, cv.dataset.tail === 'true'));
}
