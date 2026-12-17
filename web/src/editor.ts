// Level editor (developer tool, not linked from the game): places items of a
// format-2 level (handoff/sim-spec.md 4.1) on a map of one chunk, distance
// along the course left to right, the channel across it from the left lip
// (top) over the floor to the right lip (bottom). Loads the shipped levels,
// the frozen originals in levels/legacy/ (format 1, converted on load with the
// sim's own map) and files of either format. "Save" checks the level with the
// sim's compileLevel (tube room, gem numbers) and refuses it if that throws;
// a saved level is stored in localStorage `surfrun.custom` and appears in the
// game's level list as "(editor)", where a run pays nothing.
import { DEFAULT_TUNING, compileLevel, halfWidth, type Chunk, type Item, type LegacyLevel, type LevelData } from '@sim';
import { fromLegacy } from '@sim/course';
import { ALL_LEVELS } from '../../levels/index';
import { ALL_LEVELS as LEGACY } from '../../levels/legacy/index';
import { ITEM_STYLE, hex, styleOf } from './scene/items';
import { store } from './panel';
import { ITEM_ICON, icon } from './ui';

const T = DEFAULT_TUNING;
const W = halfWidth(T);
/** floor edge as a file x (|x| <= SEAM is the flat floor) */
const SEAM = T.floorHalf / W;
/** the five floor slots of sim-spec 10.2, as file x */
const SLOTS = [-2, -1, 0, 1, 2].map((j) => (j * 2 * T.hitHalfWidth) / W);
/** tube lead in authored metres (tube room, sim-spec 4.2) */
const LEAD = T.tubeLead / T.lengthScale;
const KEY = 'surfrun.custom';
const PICKUPS = new Set(['dollar', 'pearl', 'wax', 'foil', 'magnet', 'nitro', 'double']);
const HAZARDS = new Set(['rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski', 'jelly']);

const $ = <T extends HTMLElement = HTMLInputElement>(id: string): T => document.getElementById(id) as T;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const round3 = (v: number): number => Math.floor(v * 1000 + 0.5) / 1000;
const PX = 4;        // pixels per authored metre
const HX = 320;      // pixels from lip to lip
const PAD = 22;
const H = HX + PAD * 2;

/** A format-2 copy of any level file (format 1 is converted with the sim's map, right side). */
function asFormat2(d: LevelData | LegacyLevel): LevelData {
  const legacy = d.chunks.some((c) => c.items.some((it) => 'th' in it && !('x' in it)));
  return legacy ? fromLegacy(d as LegacyLevel, T) : clone(d as LevelData);
}

const sources = new Map<string, () => LevelData>();
for (const l of ALL_LEVELS) sources.set(l.id, () => clone(l));
for (const l of LEGACY) sources.set(`legacy/${l.id}`, () => fromLegacy(l, T));
const saved = store.get<LevelData | LegacyLevel | null>(KEY, null);
if (saved?.chunks?.length) sources.set('custom', () => asFormat2(saved));

let level: LevelData = sources.get(saved?.chunks?.length ? 'custom' : ALL_LEVELS[0]!.id)!();
let ci = 0;
let tool = 'dollar';
const chunk = (): Chunk => level.chunks[ci]!;

const cv = $<HTMLCanvasElement>('cv');
const g = cv.getContext('2d')!;
const xOf = (s: number): number => s * PX;
const yOf = (x: number): number => PAD + ((x + 1) / 2) * HX;

/** Why the level cannot be played, or '' (the sim's own checks). */
function problem(l: LevelData): string {
  try {
    compileLevel(l, T);
    return '';
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

const span = (c: Chunk): [number, number] | null => (c.closeOut?.length === 2 ? [c.closeOut[0]!, c.closeOut[1]!] : null);
/** a hazard in the span, exit included: under the wave, harmless (sim-spec 4.2) */
const isSub = (c: Chunk, it: Item): boolean => {
  const sp = span(c);
  return !!sp && HAZARDS.has(it.t) && it.s >= sp[0] && it.s <= sp[1];
};

function draw(): void {
  const c = chunk();
  cv.width = Math.max(200, c.length * PX);
  cv.height = H;
  g.fillStyle = '#0b2a3a';
  g.fillRect(0, 0, cv.width, H);
  // walls and floor
  g.fillStyle = '#123d55';
  g.fillRect(0, yOf(-1), cv.width, yOf(-SEAM) - yOf(-1));
  g.fillRect(0, yOf(SEAM), cv.width, yOf(1) - yOf(SEAM));
  g.fillStyle = '#185070';
  g.fillRect(0, yOf(-SEAM), cv.width, yOf(SEAM) - yOf(-SEAM));
  const sp = span(c);
  if (sp) {
    const room = sp[0] >= LEAD && c.length - sp[1] >= LEAD && sp[1] > sp[0];
    g.fillStyle = room ? '#ffffff12' : '#ff4d4d22';
    g.fillRect(xOf(sp[0] - LEAD), 0, xOf(LEAD), H);
    g.fillRect(xOf(sp[1]), 0, xOf(LEAD), H);
    g.fillStyle = room ? '#7b5cff40' : '#ff4d4d55';
    g.fillRect(xOf(sp[0]), 0, xOf(sp[1] - sp[0]), H);
    g.fillStyle = '#fff';
    g.font = '12px ui-monospace, monospace';
    g.fillText(`tube${c.tubeLoops ? `, ${c.tubeLoops} loop${c.tubeLoops > 1 ? 's' : ''} required` : ', loops optional'}${room ? '' : ' - NO ROOM'}`, xOf(sp[0]) + 4, 12);
  }
  g.font = '11px ui-monospace, monospace';
  g.textBaseline = 'middle';
  for (let s = 0; s <= c.length; s += 10) {
    g.strokeStyle = s % 50 === 0 ? '#ffffff40' : '#ffffff14';
    g.beginPath(); g.moveTo(xOf(s), PAD); g.lineTo(xOf(s), H - PAD); g.stroke();
    if (s % 50 === 0) { g.fillStyle = '#fff9'; g.fillText(`${s} m`, xOf(s) + 3, H - 8); }
  }
  g.setLineDash([3, 4]);
  g.strokeStyle = '#ffffff30';
  for (const x of SLOTS) { g.beginPath(); g.moveTo(0, yOf(x)); g.lineTo(cv.width, yOf(x)); g.stroke(); }
  g.setLineDash([]);
  g.strokeStyle = '#ffb020';
  g.lineWidth = 2;
  for (const x of [-1, 1]) { g.beginPath(); g.moveTo(0, yOf(x)); g.lineTo(cv.width, yOf(x)); g.stroke(); }
  g.lineWidth = 1;
  g.fillStyle = '#fff9';
  g.fillText('left lip', 3, yOf(-1) - 8);
  g.fillText('floor', 3, yOf(-SEAM) + 8);
  g.fillText('right lip', 3, yOf(1) + 9);
  for (const it of c.items) {
    const st = styleOf(it.t, it.leap);
    if (!st) continue;
    const x = xOf(it.s);
    const y = yOf(it.x);
    const sub = isSub(c, it);
    g.globalAlpha = sub ? 0.35 : 1;
    if (it.t === 'gust' || it.t === 'berg') {
      g.fillStyle = hex(st.color);
      g.globalAlpha = 0.3;
      g.fillRect(x, yOf(-1), Math.max(6, (it.len ?? (it.t === 'gust' ? T.gustLen : T.bergLen)) * PX), HX);
      g.globalAlpha = 1;
      g.fillStyle = '#fff';
      g.fillText(`${it.t} ${(it.push ?? 1) > 0 ? 'v right' : '^ left'}`, x + 4, y);
    }
    g.fillStyle = hex(st.color);
    g.beginPath();
    if (st.kind === 'hazard' || st.kind === 'event') g.rect(x - 6, y - 6, 12, 12);
    else if (st.kind === 'launch') { g.moveTo(x - 8, y + 7); g.lineTo(x + 8, y + 7); g.lineTo(x + 8, y - 7); }
    else if (st.kind === 'prompt') { g.moveTo(x, y - 8); g.lineTo(x + 8, y + 6); g.lineTo(x - 8, y + 6); }
    else g.arc(x, y, st.kind === 'power' ? 7 : 5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#000';
    g.stroke();
    if (it.air) { g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.stroke(); }
    if (it.t === 'pearl' && it.gem !== undefined) { g.fillStyle = '#fff'; g.fillText(String(it.gem), x + 8, y - 8); }
    if (st.kind === 'prompt') { g.fillStyle = '#fff'; g.fillText(it.text ?? '', x + 10, y); }
    g.globalAlpha = 1;
  }
}

function status(text: string, bad = false): void {
  const el = $<HTMLSpanElement>('status');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function check(): void {
  const why = problem(level);
  const coins = level.chunks.reduce((n, c) => n + c.items.filter((i) => i.t === 'dollar').length, 0);
  const pearls = level.chunks.reduce((n, c) => n + c.items.filter((i) => i.t === 'pearl').length, 0);
  const len = level.chunks.reduce((n, c) => n + c.length, 0);
  $<HTMLSpanElement>('stats').textContent = `${level.chunks.length} chunks, ${len} m (${Math.round(len * T.lengthScale)} m in the game), ${coins} coins, ${pearls} gems`;
  status(why ? `Cannot play: ${why}` : '', !!why);
}

function refresh(): void {
  ci = Math.max(0, Math.min(ci, level.chunks.length - 1));
  $('l-name').value = level.name;
  $('l-sky').value = level.sky;
  $('l-water').value = level.water;
  $<HTMLSelectElement>('c-pick').innerHTML = level.chunks
    .map((c, i) => `<option value="${i}" ${i === ci ? 'selected' : ''}>${i + 1}. ${c.id} (${c.length} m)</option>`).join('');
  const c = chunk();
  $('c-id').value = c.id;
  $('c-len').value = String(c.length);
  $('c-speed').value = String(c.waveSpeed ?? T.waveSpeed);
  $('c-rad').value = String(c.radius ?? T.refRadius);
  $('c-co0').value = c.closeOut?.[0] !== undefined ? String(c.closeOut[0]) : '';
  $('c-co1').value = c.closeOut?.[1] !== undefined ? String(c.closeOut[1]) : '';
  $('c-loops').value = String(c.tubeLoops ?? 0);
  $('wrap').scrollLeft = 0;
  draw();
  check();
}

// --- toolbar --------------------------------------------------------------------
const tools = $<HTMLDivElement>('tools');
for (const [type, st] of Object.entries(ITEM_STYLE)) {
  if (type === 'leap') continue; // a jetski with "leaping" ticked
  const b = document.createElement('button');
  b.dataset.tool = type;
  b.innerHTML = `${ITEM_ICON[type] ? icon(ITEM_ICON[type]!) : ''}<i style="background:${hex(st.color)}"></i>${st.label}`;
  b.classList.toggle('on', type === tool);
  b.addEventListener('click', () => {
    tool = type;
    tools.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  });
  tools.appendChild(b);
}

/** next pearl bit not used in the level (0 to 29), or -1 */
function freeGem(): number {
  const used = new Set(level.chunks.flatMap((c) => c.items).filter((i) => i.t === 'pearl' && i.gem !== undefined).map((i) => i.gem!));
  for (let k = 0; k < 30; k++) if (!used.has(k)) return k;
  return -1;
}

cv.addEventListener('click', (e) => {
  const r = cv.getBoundingClientRect();
  const px = e.clientX - r.left;
  const py = e.clientY - r.top;
  const c = chunk();
  const hit = c.items.findIndex((it) => Math.hypot(xOf(it.s) - px, yOf(it.x) - py) < 9);
  if (hit >= 0) c.items.splice(hit, 1);
  else {
    const s = Math.max(0, Math.min(c.length, Math.round(px / PX)));
    let x = Math.max(-1, Math.min(1, ((py - PAD) / HX) * 2 - 1));
    if ($('o-snap').checked) {
      const near = SLOTS.find((q) => Math.abs(q - x) < 0.04);
      if (near !== undefined) x = near;
    }
    const it: Item = { t: tool, s, x: round3(x) };
    if ($('o-air').checked && PICKUPS.has(tool)) it.air = true;
    if ($('o-leap').checked && tool === 'jetski') it.leap = true;
    if (tool === 'pearl') {
      const gem = freeGem();
      if (gem >= 0) it.gem = gem;
    }
    // a push toward the wave on the side it is placed on
    if (tool === 'gust') { it.push = x < 0 ? -T.gustPush : T.gustPush; it.len = T.gustLen; }
    if (tool === 'berg') { it.push = x < 0 ? -T.bergPush : T.bergPush; it.len = T.bergLen; }
    if (tool === 'prompt') {
      // prompt() is blocked on some hosts, so fall back to a default id
      let text: string | null = 'carve';
      try { text = window.prompt('Prompt id (carve, pump, rock, launch, trick, kelp, power, tube, shark, finish) or your own text', 'carve'); } catch { /* keep default */ }
      if (!text) return;
      it.text = text;
    }
    c.items.push(it);
    c.items.sort((a, b) => a.s - b.s);
  }
  draw();
  check();
});

// --- level and chunk fields -------------------------------------------------------
const pick = $<HTMLSelectElement>('l-pick');
pick.innerHTML = [...sources.keys()].map((k) => `<option value="${k}">${k}</option>`).join('');
pick.value = saved?.chunks?.length ? 'custom' : ALL_LEVELS[0]!.id;
pick.addEventListener('change', () => { level = sources.get(pick.value)!(); ci = 0; refresh(); });
$('l-name').addEventListener('change', (e) => { level.name = (e.target as HTMLInputElement).value; });
$('l-sky').addEventListener('input', (e) => { level.sky = (e.target as HTMLInputElement).value; });
$('l-water').addEventListener('input', (e) => { level.water = (e.target as HTMLInputElement).value; });
$('l-file').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text()) as LevelData | LegacyLevel;
    if (!Array.isArray(d.chunks) || !d.chunks.length) throw new Error('no chunks');
    level = asFormat2(d); ci = 0; refresh();
    status(`Loaded ${f.name}${d.format === 2 ? '' : ' (format 1, converted)'}`);
  } catch (err) { status(`Could not load: ${String(err)}`, true); }
});
$<HTMLSelectElement>('c-pick').addEventListener('change', (e) => { ci = Number((e.target as HTMLSelectElement).value); refresh(); });
$<HTMLButtonElement>('c-add').addEventListener('click', () => {
  level.chunks.splice(ci + 1, 0, { id: `chunk-${level.chunks.length + 1}`, length: 150, waveSpeed: chunk().waveSpeed ?? T.waveSpeed, items: [] });
  ci += 1;
  refresh();
});
$<HTMLButtonElement>('c-del').addEventListener('click', () => {
  if (level.chunks.length > 1) { level.chunks.splice(ci, 1); refresh(); }
});
const num = (id: string): number | null => {
  const v = $(id).value.trim();
  return v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
};
function readChunk(): void {
  const c = chunk();
  c.id = $('c-id').value || c.id;
  c.length = Math.max(20, num('c-len') ?? c.length);
  c.waveSpeed = num('c-speed') ?? c.waveSpeed;
  const rad = num('c-rad');
  if (rad !== null && rad !== T.refRadius) c.radius = rad; else delete c.radius;
  const a = num('c-co0');
  const b = num('c-co1');
  if (a !== null && b !== null) c.closeOut = [a, b]; else delete c.closeOut;
  const loops = Math.max(0, Math.round(num('c-loops') ?? 0));
  if (loops > 0 && c.closeOut) c.tubeLoops = loops; else delete c.tubeLoops;
  c.items = c.items.filter((it) => it.s <= c.length);
  refresh();
}
for (const id of ['c-id', 'c-len', 'c-speed', 'c-rad', 'c-co0', 'c-co1', 'c-loops']) $(id).addEventListener('change', readChunk);

function toJson(l: LevelData): string {
  const chunks = l.chunks.map((c) => {
    const { items, ...head } = c;
    return '    ' + JSON.stringify(head).slice(0, -1) + ',"items":[\n' + items.map((i) => '      ' + JSON.stringify(i)).join(',\n') + '\n    ]}';
  }).join(',\n');
  const { chunks: _c, ...head } = l;
  return JSON.stringify(head).slice(0, -1) + ',"chunks":[\n' + chunks + '\n]}\n';
}
$<HTMLButtonElement>('save').addEventListener('click', () => {
  level.format = 2;
  const why = problem(level);
  if (why) {
    status(`Not saved: ${why}`, true);
    return;
  }
  const text = toJson(level);
  store.set(KEY, level);
  $<HTMLTextAreaElement>('json').value = text;
  navigator.clipboard?.writeText(text).catch(() => {});
  status('Saved. Open the game: it is in the level list as "(editor)" and pays nothing. JSON is below and on the clipboard.');
});

refresh();
