// Component gallery for the interface system (docs/ART_DIRECTION.md section 10).
// Every token, component state and icon on one page: the visual reference for
// the Unity UI Toolkit theme, and the page to check after any change to ui.css.
import { ICONS, bindSliders, btn, chip, countUp, icon, meter, slider, stat, tabs, toggle, type IconName } from './ui';

const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string): string => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return ((hi + 0.05) / (lo + 0.05)).toFixed(1);
};
const INK = '#0B1D2A';
const COLOURS: Array<[string, string, string]> = [
  ['ink/900', '#0B1D2A', 'Scrims, panels'], ['ink/700', '#14324A', 'Raised surfaces'],
  ['foam/000', '#FFFFFF', 'Primary text on dark'], ['foam/200', '#D8E4EA', 'Secondary text'],
  ['sun/500', '#FFD166', 'Primary action, coins, progress'], ['go/500', '#4BE0A0', 'Safe, success, healthy lead'],
  ['stop/500', '#FF4D4D', 'Danger, low lead'], ['chain/500', '#39D5FF', 'Combo and trick feedback'],
  ['foil', '#2F6BFF', 'Power-up: hydro-foil'], ['magnet', '#FF2F6B', 'Power-up: magnet'], ['boost', '#FF9A1F', 'Power-up: boost'],
];
const swatch = ([name, hex, use]: [string, string, string]): string =>
  `<div class="sw"><i style="background:${hex}"></i><div><b>${name}</b><span class="num">${hex}</span><br>${use}` +
  `${hex === INK ? '' : `<br><span class="num">${contrast(hex, INK)}:1 on ink/900</span>`}</div></div>`;

const GROUPS: Array<[string, IconName[]]> = [
  ['Collectibles (round)', ['coin', 'dollar', 'pearl', 'wax']],
  ['Hazards (angular or spiked)', ['rock', 'coral', 'kelp', 'jelly', 'ice', 'jetski', 'surfer']],
  ['Biome events', ['gust', 'berg', 'bolt', 'vent', 'closeout', 'stun', 'foam', 'warning']],
  ['Power-ups (one unique shape each)', ['foil', 'magnet', 'nitro']],
  ['Tricks', ['spin', 'flip', 'railgrab', 'tailgrab', 'stalefish']],
  ['Interface', ['play', 'pause', 'back', 'home', 'lock', 'check', 'settings', 'up', 'down', 'same', 'levels', 'endless', 'board', 'book', 'replay', 'export', 'edit', 'star']],
];
const listed = new Set(GROUPS.flatMap(([, names]) => names));
const unlisted = (Object.keys(ICONS) as IconName[]).filter((n) => !listed.has(n));
if (unlisted.length) GROUPS.push(['Other', unlisted]);
const iconGrid = (names: IconName[], cls = ''): string =>
  `<div class="icons">${names.map((n) => `<div class="ico">${icon(n, cls)}${n}</div>`).join('')}</div>`;

const state = (html: string, label: string): string => `<div>${html}<div class="lab">${label}</div></div>`;
const B = (label: string, cls: string, extra = ''): string => btn('', label, { cls: `${cls} ${extra}`, off: extra === 'disabled' });
const buttonRow = (name: string, cls: string): string =>
  `<div class="wrap">${state(B(name, cls), 'default')}${state(B(name, cls, 'pressed'), 'pressed')}` +
  `${state(B(name, cls, 'focused'), 'focused')}${state(B(name, cls, 'disabled'), 'disabled')}</div>`;

document.getElementById('root')!.innerHTML = `
<section><h1>Surf Run interface system</h1>
<p class="note">The web reference for pass 8 of the art direction (section 10): clean, flat and quiet, so the world can be rich.
Tokens and components live in <code>web/ui.css</code>, markup builders and icons in <code>web/src/ui.ts</code>.
No screen may use a colour, size or component that is not on this page.</p></section>

<section><h2>Colour</h2><div class="grid">${COLOURS.map(swatch).join('')}</div>
<p class="note">Text meets 4.5:1 on its surface. HUD text over the world sits on an ink/900 plate at 72% or carries a 1 px dark edge.
Power-up colours never carry text: they mark an icon and a chip edge, with the label in foam/000.</p></section>

<section><h2>Type</h2>${[56, 40, 28, 20, 16, 14, 12].map((s) =>
    `<div style="font-size:${s}px;font-weight:${s >= 28 ? 800 : s >= 20 ? 700 : 400};line-height:1.15">${s} · Surf Run 0123456789</div>`).join('')}
<p class="note">One humanist sans family (Inter, falling back to the system face) with tabular numerals everywhere a number changes.</p></section>

<section><h2>Spacing and radius</h2><div class="wrap">${[4, 8, 12, 16, 24].map((s) =>
    state(`<div class="box" style="width:${s}px"></div>`, `${s}`)).join('')}
${state('<div class="box" style="width:64px;border-radius:var(--r-chip)"></div>', 'chip 8')}
${state('<div class="box" style="width:64px;border-radius:var(--r-card)"></div>', 'button, card 12')}
${state('<div class="box" style="width:64px;border-radius:var(--r-pill)"></div>', 'pill')}
${state('<div class="box" style="width:48px;height:48px"></div>', 'touch 48 × 48')}</div></section>

<section><h2>Button</h2>${buttonRow('Primary', 'primary')}${buttonRow('Secondary', '')}${buttonRow('Quiet', 'quiet')}
<div class="wrap">${state(btn('', 'Play: Sunset Cove', { cls: 'primary', icon: 'play' }), 'with icon')}
${state(btn('', 'Small', { cls: 'sm' }), 'small')}${state(btn('', '', { cls: 'icon', icon: 'pause', label: 'Pause' }), 'icon only')}</div></section>

<section><h2>Card</h2><div class="wrap" style="align-items:stretch">
<button class="card level w240" style="--sky:#f6a26b;--water:#2a7f9e"><span class="thumb"></span><span class="body">
<h3>1. Sunset Cove${icon('check')}</h3><p class="num">Best 4820 pts · finished</p></span></button>
<button class="card level w240" disabled style="--sky:#050a1c;--water:#0c3f6b"><span class="thumb"></span><span class="body">
<h3>3. Bioluminescent Night${icon('lock')}</h3><p>Finish the level before</p></span></button>
<div class="card board selected w240"><h3>Shortboard${icon('board')}</h3><p>Carves faster. Landings must be straighter.</p>
<div class="stats ruled"><div class="stat"><span>Carve</span><span class="val num ok">${icon('up', 'sm')}+25%</span></div>
<div class="stat"><span>Landing</span><span class="val num bad">${icon('down', 'sm')}−15%</span></div>
<div class="stat"><span>Flat speed</span><span class="val num">${icon('same', 'sm')}standard</span></div></div>
${btn('', 'Selected', { icon: 'check', off: true })}</div></div>
<p class="note">Level card (default, locked) and board card (selected). A change in a stat is carried by the arrow and the sign, not the colour alone.</p></section>

<section><h2>Stat row</h2><div class="stats ruled w320">${stat('Coins', '+42 · total 1310', 'big')}${stat('Distance', '1180 of 1500 m', 'big')}
${stat('Best combo', '4 tricks', 'big')}</div></section>

<section><h2>Chip</h2><div class="wrap">${chip('foil', 'foil', 'FOIL 4.2')}${chip('magnet', 'magnet', 'MAGNET 6.0')}${chip('boost', 'nitro', 'BOOST 1.8')}
${chip('', 'closeout', 'CLOSE-OUT')}${chip('warn', 'gust', 'GUST ▲')}${chip('warn', 'berg', 'BRACE ▼')}${chip('warn', 'bolt', 'RIDE HIGH')}
${chip('danger', 'stun', 'STUNNED')}${chip('coin', 'coin', '128')}${chip('go', 'star', 'New best score')}</div>
<p class="note">Power-up chips are plates with a coloured edge and a unique icon. Warnings are solid sun/500, danger solid stop/500,
so the three classes differ in shape and value as well as hue.</p></section>

<section><h2>Meter</h2><div class="w320" style="display:flex;flex-direction:column;gap:var(--s-3)">
${state(meter(70, 'lead go', 'Lead over foam'), 'lead over foam: healthy')}${state(meter(14, 'lead stop'), 'lead over foam: low')}
${state(meter(55, 'thin chain'), 'combo timer')}${state(meter(40, 'thin'), 'level progress')}${state(meter(62), 'progress to next level')}</div></section>

<section><h2>HUD, toast and prompt plate</h2>
<div class="world">
  <span class="meter thin" style="top:0;left:0;right:0">${'<i style="width:38%"></i>'}</span>
  <span class="btn icon" style="top:12px;left:8px;background:var(--plate);border-color:transparent">${icon('pause')}</span>
  <div style="top:12px;left:50%;transform:translateX(-50%);width:min(46%,340px);display:flex;flex-direction:column;align-items:center;gap:4px;text-shadow:var(--edge)">
    <span class="meter lead go" style="width:100%"><i style="width:64%"></i></span>
    <span style="font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--foam-200)">Lead over foam</span>
    <span class="num" style="font-size:28px;font-weight:800;line-height:1.1">2460<small style="font-size:14px;font-weight:600;color:var(--foam-200)"> pts</small></span>
    <span style="width:170px;padding:4px 12px 8px;background:var(--plate);border-radius:8px;text-shadow:none;display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:700;color:var(--chain-500);text-align:center">x1.5 next trick
    <span class="meter thin chain"><i style="width:60%"></i></span></span></div>
  <div style="top:12px;right:12px;display:flex;flex-direction:column;align-items:flex-end;gap:8px">
    ${chip('coin', 'coin', '37')}<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
    ${chip('magnet', 'magnet', 'MAGNET 5.4')}${chip('warn', 'gust', 'GUST ▲')}</div></div>
  <div class="toast show" style="top:30%;left:0;right:0">Tail Grab + Spin<b class="num">+260</b></div>
  <div class="plate" style="bottom:16%;left:50%;transform:translateX(-50%);width:min(88%,560px);font-size:20px">Launch! Hold W all the way up to the lip.</div>
</div>
<p class="note">Lead meter top centre, score under it, coins top right with chips stacked below, pause top left, prompt in the lower
third, toasts at 30% height. The centre stays empty and nothing interactive sits in the bottom-centre drag zone.</p></section>

<section><h2>Modal sheet</h2><div class="sheet boxed" style="animation:none;margin:0"><h2 style="border:0;padding:0;margin:0">Paused</h2>
<div style="display:flex;flex-direction:column;gap:12px;width:100%">${btn('', 'Resume', { cls: 'primary', icon: 'play' })}
${btn('', 'Restart', { icon: 'replay' })}${btn('', 'Quit to menu', { cls: 'quiet' })}</div></div></section>

<section><h2>Slider and toggle</h2><div class="stats ruled w320" style="width:min(440px,100%)">
${slider('g-vol', 'Sound volume', 0, 1, 0.05, 0.7)}${toggle('g-on', 'Reduce motion', true)}${toggle('g-off', 'Show frame rate', false)}</div></section>

<section><h2>Tab bar</h2><div class="wrap">${tabs([
    { act: 'levels', label: 'Levels', icon: 'levels' }, { act: 'shop', label: 'Boards', icon: 'board' },
    { act: 'tricks', label: 'Tricks', icon: 'book' }, { act: 'settings', label: 'Settings', icon: 'settings' }], 'shop')}</div></section>

<section><h2>Icons</h2><p class="note">2 px stroke on a 24 px grid, rounded joins. Each is used identically in the HUD, shop, trick book and editor.</p>
${GROUPS.map(([title, names]) => `<p class="note"><b>${title}</b></p>${iconGrid(names)}`).join('')}
<p class="note"><b>Filled variant, for active states</b></p>${iconGrid(['play', 'star', 'lock', 'bolt', 'foil', 'magnet', 'rock', 'berg'], 'fill')}</section>

<section><h2>Motion</h2><table><tr><th>Kind</th><th>Duration</th><th>Easing</th><th>Try it</th></tr>
<tr><td>Press feedback</td><td class="num">80 ms</td><td>ease-out</td><td>${btn('', 'Press me', { cls: 'sm' })}</td></tr>
<tr><td>Chip or toast in</td><td class="num">160 ms</td><td>ease-out, 8 px rise</td><td>${btn('m-chip', 'Show chip', { cls: 'sm' })} <span id="m-chip-out"></span></td></tr>
<tr><td>Screen change</td><td class="num">240 ms</td><td>ease-in-out cross-fade</td><td>${btn('m-fade', 'Fade', { cls: 'sm' })} <span id="m-fade-out"></span></td></tr>
<tr><td>Score count-up</td><td class="num">600 ms</td><td>ease-out</td><td>${btn('m-count', 'Count', { cls: 'sm' })} <b id="m-count-out" class="num" style="color:var(--sun-500);font-size:20px">4820</b></td></tr></table>
<div class="w320">${toggle('m-reduce', 'Reduce motion (removes rises and count-ups, keeps fades)', false)}</div></section>`;

bindSliders(document);
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const reduce = (): boolean => ($('m-reduce') as HTMLInputElement).checked;
$('m-reduce').addEventListener('input', () => document.documentElement.classList.toggle('reduce-motion', reduce()));
document.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'm-chip') $('m-chip-out').innerHTML = chip('boost', 'nitro', 'BOOST 3.0');
  if (act === 'm-fade') $('m-fade-out').innerHTML = `<span style="display:inline-block;animation:fade-in var(--d-screen) var(--ease-in-out)">${chip('', 'levels', 'New screen')}</span>`;
  if (act === 'm-count') countUp($('m-count-out'), 4820, reduce());
});
