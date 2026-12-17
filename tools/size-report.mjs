// Size report for the production build (docs/ROADMAP.md, Phase 5 exit gate),
// run by `npm run check` after `vite build`. Counts what a player downloads:
// text files (html, js, css, json, txt, svg) at their gzip size, as a portal
// serves them; pictures, fonts and sounds as they are. The developer pages
// (editor, lab2, lab3) and their own chunks are left out.
//   first playable: index.html, the scripts and styles it names, the fonts and
//                   the painted art the loading screen waits for (all of art/)
//   total:          every file the game can ask for
// Fails (exit 1) above the budgets.
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

export const BUDGET = { firstPlayable: 3 * 1024 * 1024, total: 5 * 1024 * 1024 };
const TEXT = new Set(['.html', '.js', '.css', '.json', '.txt', '.svg', '.webmanifest']);
const DEV = /^(editor|lab2|lab3)(\.html|-[\w-]+\.(js|css))$/;

const dist = process.argv[2] ?? 'dist';
const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p); else files.push(relative(dist, p).split('\\').join('/'));
  }
};
walk(dist);
const sent = (f) => {
  const buf = readFileSync(join(dist, f));
  return TEXT.has(extname(f)) ? gzipSync(buf, { level: 9 }).length : buf.length;
};
const game = files.filter((f) => !DEV.test(f.split('/').pop()));
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const named = new Set([...html.matchAll(/(?:src|href)="\.?\/?([^"]+)"/g)].map((m) => m[1]));
const first = game.filter((f) => f === 'index.html' || named.has(f) || f.startsWith('art/') || f.startsWith('fonts/'));
const sum = (list) => list.reduce((a, f) => a + sent(f), 0);
const firstB = sum(first), totalB = sum(game);
const mb = (b) => `${(b / 1024 / 1024).toFixed(2)} MB`;
const biggest = game.map((f) => [f, sent(f)]).sort((a, b) => b[1] - a[1]).slice(0, 5);
console.log(`size: first playable ${mb(firstB)} (budget ${mb(BUDGET.firstPlayable)}), total ${mb(totalB)} (budget ${mb(BUDGET.total)}), ${game.length} files`);
console.log(`size: biggest ${biggest.map(([f, b]) => `${f} ${Math.round(b / 1024)} kB`).join(', ')}`);
let bad = false;
if (firstB > BUDGET.firstPlayable) { console.error('size: FAIL first playable over budget'); bad = true; }
if (totalB > BUDGET.total) { console.error('size: FAIL total over budget'); bad = true; }
process.exit(bad ? 1 : 0);
