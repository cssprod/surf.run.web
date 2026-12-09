// Lightweight level editor: places items on a flattened barrel (distance x
// angle) and saves level JSON in the format sim/compileLevel() reads.
import { DEFAULT_TUNING, type Chunk, type Item, type LevelData } from '@sim-old';
import { ALL_LEVELS } from '../../levels/legacy/index';
import { ITEM_STYLE, hex } from './items';
import { store } from './panel';
import { ITEM_ICON, icon } from './ui';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string): T => document.getElementById(id) as T;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const LIP = DEFAULT_TUNING.lipAngleDeg;
const PX = 5;        // pixels per metre
const PY = 2;        // pixels per degree
const AIR = 44;      // height of the air band
const PAD = 14;
const H = AIR + LIP * PY + PAD * 2;

const sources: Record<string, LevelData> = Object.fromEntries(ALL_LEVELS.map((l) => [l.id, l]));
const saved = store.get<LevelData | null>('surfrun.custom', null);
if (saved?.chunks?.length) sources['custom'] = saved;

let level: LevelData = clone(saved?.chunks?.length ? saved : ALL_LEVELS[0]!);
let ci = 0;
let tool = 'dollar';
const chunk = (): Chunk => level.chunks[ci]!;

const cv = $<HTMLCanvasElement>('cv');
const g = cv.getContext('2d')!;
const xOf = (s: number): number => s * PX;
const yOf = (it: Item): number => (it.air ? PAD + AIR / 2 : PAD + AIR + (LIP - it.th) * PY);

function draw(): void {
  const c = chunk();
  cv.width = c.length * PX;
  cv.height = H;
  g.fillStyle = '#0b2a3a';
  g.fillRect(0, 0, cv.width, H);
  g.fillStyle = '#16384d';
  g.fillRect(0, PAD, cv.width, AIR);
  if (c.closeOut?.length === 2) {
    g.fillStyle = '#ff4d4d33';
    g.fillRect(xOf(c.closeOut[0]!), 0, xOf(c.closeOut[1]! - c.closeOut[0]!), H);
  }
  g.font = '11px ui-monospace, monospace';
  g.textBaseline = 'middle';
  for (let s = 0; s <= c.length; s += 10) {
    g.strokeStyle = s % 50 === 0 ? '#ffffff40' : '#ffffff14';
    g.beginPath(); g.moveTo(xOf(s), 0); g.lineTo(xOf(s), H); g.stroke();
    if (s % 50 === 0) { g.fillStyle = '#fff9'; g.fillText(`${s} m`, xOf(s) + 3, H - 7); }
  }
  for (let th = 0; th <= LIP; th += 30) {
    const y = PAD + AIR + (LIP - th) * PY;
    g.strokeStyle = th === LIP ? '#ffb020' : '#ffffff22';
    g.lineWidth = th === LIP ? 2 : 1;
    g.beginPath(); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke();
    g.fillStyle = '#fff9';
    g.fillText(`${th}°`, 3, y - 7);
  }
  g.lineWidth = 1;
  g.fillStyle = '#fff9';
  g.fillText('air', 3, PAD + 8);
  for (const it of c.items) {
    const st = ITEM_STYLE[it.t];
    if (!st) continue;
    const x = xOf(it.s);
    const y = yOf(it);
    g.fillStyle = hex(st.color);
    g.beginPath();
    if (it.t === 'gust' || it.t === 'berg') {
      // pushed zone: bar along its length with an arrow for the direction
      g.globalAlpha = 0.35;
      g.fillRect(x, PAD + AIR, Math.max(6, (it.len ?? 4) * PX), LIP * PY);
      g.globalAlpha = 1;
      g.fillStyle = '#fff';
      g.fillText(`${it.t} ${(it.push ?? 0) > 0 ? '▲' : '▼'}`, x + 4, y);
      g.fillStyle = hex(st.color);
    }
    if (st.kind === 'hazard' || st.kind === 'event') g.rect(x - 6, y - 6, 12, 12);
    else if (st.kind === 'prompt') { g.moveTo(x, y - 8); g.lineTo(x + 8, y + 6); g.lineTo(x - 8, y + 6); }
    else g.arc(x, y, st.kind === 'power' ? 8 : 5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#000';
    g.stroke();
    if (st.kind === 'prompt') { g.fillStyle = '#fff'; g.fillText(it.text ?? '', x + 10, y); }
  }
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
  $('c-speed').value = String(c.waveSpeed ?? DEFAULT_TUNING.waveSpeed);
  $('c-rad').value = String(c.radius ?? DEFAULT_TUNING.barrelRadius);
  $('c-co0').value = c.closeOut?.[0] !== undefined ? String(c.closeOut[0]) : '';
  $('c-co1').value = c.closeOut?.[1] !== undefined ? String(c.closeOut[1]) : '';
  $('wrap').scrollLeft = 0;
  draw();
}

// --- toolbar --------------------------------------------------------------------
const tools = $<HTMLDivElement>('tools');
for (const [type, st] of Object.entries(ITEM_STYLE)) {
  const b = document.createElement('button');
  b.innerHTML = `${ITEM_ICON[type] ? icon(ITEM_ICON[type]!) : ''}<i style="background:${hex(st.color)}"></i>${st.label}`;
  b.classList.toggle('on', type === tool);
  b.addEventListener('click', () => {
    tool = type;
    tools.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  });
  tools.appendChild(b);
}

cv.addEventListener('click', (e) => {
  const r = cv.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  const c = chunk();
  const hit = c.items.findIndex((it) => Math.hypot(xOf(it.s) - x, yOf(it) - y) < 9);
  if (hit >= 0) c.items.splice(hit, 1);
  else {
    const s = Math.max(0, Math.min(c.length, Math.round(x / PX)));
    const air = y < PAD + AIR;
    const th = air ? LIP : Math.max(0, Math.min(LIP, Math.round((LIP - (y - PAD - AIR) / PY) / 5) * 5));
    const it: Item = { t: tool, s, th };
    if (air || tool === 'jelly') { it.air = true; it.th = LIP; }
    // gust / iceberg: placed in the upper half pushes up the wall, lower half pushes down
    if (tool === 'gust') { it.push = th >= LIP / 2 ? DEFAULT_TUNING.gustPushDeg : -DEFAULT_TUNING.gustPushDeg; it.len = DEFAULT_TUNING.gustLen; }
    if (tool === 'berg') { it.push = th >= LIP / 2 ? DEFAULT_TUNING.bergPushDeg : -DEFAULT_TUNING.bergPushDeg; it.len = DEFAULT_TUNING.bergLen; }
    if (tool === 'prompt') {
      it.th = 0;
      delete it.air;
      // prompt() is blocked on some hosts, so fall back to a default id
      let text: string | null = 'carve';
      try { text = window.prompt('Prompt id (carve, pump, rock, launch, trick, stall, kelp, power, finish) or your own text', 'carve'); } catch { /* keep default */ }
      if (!text) return;
      it.text = text;
    }
    c.items.push(it);
    c.items.sort((a, b) => a.s - b.s);
  }
  draw();
});

// --- level and chunk fields -------------------------------------------------------
const pick = $<HTMLSelectElement>('l-pick');
pick.innerHTML = Object.keys(sources).map((k) => `<option value="${k}">${k}</option>`).join('');
pick.value = saved?.chunks?.length ? 'custom' : ALL_LEVELS[0]!.id;
pick.addEventListener('change', () => { level = clone(sources[pick.value]!); ci = 0; refresh(); });
$('l-name').addEventListener('change', (e) => { level.name = (e.target as HTMLInputElement).value; });
$('l-sky').addEventListener('input', (e) => { level.sky = (e.target as HTMLInputElement).value; });
$('l-water').addEventListener('input', (e) => { level.water = (e.target as HTMLInputElement).value; });
$('l-file').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text()) as LevelData;
    if (!Array.isArray(d.chunks) || !d.chunks.length) throw new Error('no chunks');
    level = d; ci = 0; refresh();
    $<HTMLSpanElement>('status').textContent = `Loaded ${f.name}`;
  } catch (err) { $<HTMLSpanElement>('status').textContent = `Could not load: ${String(err)}`; }
});
$<HTMLSelectElement>('c-pick').addEventListener('change', (e) => { ci = Number((e.target as HTMLSelectElement).value); refresh(); });
$<HTMLButtonElement>('c-add').addEventListener('click', () => {
  level.chunks.splice(ci + 1, 0, { id: `chunk-${level.chunks.length + 1}`, length: 150, waveSpeed: chunk().waveSpeed ?? DEFAULT_TUNING.waveSpeed, items: [] });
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
  c.length = Math.max(50, num('c-len') ?? c.length);
  c.waveSpeed = num('c-speed') ?? c.waveSpeed;
  const rad = num('c-rad');
  if (rad !== null && rad !== DEFAULT_TUNING.barrelRadius) c.radius = rad; else delete c.radius;
  const a = num('c-co0');
  const b = num('c-co1');
  if (a !== null && b !== null && b > a) c.closeOut = [a, b]; else delete c.closeOut;
  c.items = c.items.filter((it) => it.s <= c.length);
  refresh();
}
for (const id of ['c-id', 'c-len', 'c-speed', 'c-rad', 'c-co0', 'c-co1']) $(id).addEventListener('change', readChunk);

function toJson(l: LevelData): string {
  const chunks = l.chunks.map((c) => {
    const { items, ...head } = c;
    return '    ' + JSON.stringify(head).slice(0, -1) + ',"items":[\n' + items.map((i) => '      ' + JSON.stringify(i)).join(',\n') + '\n    ]}';
  }).join(',\n');
  const { chunks: _c, ...head } = l;
  return JSON.stringify(head).slice(0, -1) + ',"chunks":[\n' + chunks + '\n]}\n';
}
$<HTMLButtonElement>('save').addEventListener('click', () => {
  const text = toJson(level);
  store.set('surfrun.custom', level);
  $<HTMLTextAreaElement>('json').value = text;
  navigator.clipboard?.writeText(text).catch(() => {});
  $<HTMLSpanElement>('status').textContent = 'Saved. It appears in the game\'s level select as the editor level; JSON is below and on the clipboard.';
});

refresh();
