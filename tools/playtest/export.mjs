// The beta export on a phone-sized page: the panel opens from Settings, the
// tester name is kept and goes into the file, Download saves a file the
// report tool can read, Copy puts the same text on the clipboard.
//   npm run dev                                   (in another shell)
//   node tools/playtest/export.mjs [baseUrl] [outDir]
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'playtest-out';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let failed = 0;
const check = (ok, what, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? '  (' + note + ')' : ''}`); };
const tapAct = async (act) => {
  const r = await page.evaluate((a) => { const e = document.querySelector(`#screen [data-act="${a}"]`); if (!e) return null; e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, act);
  if (!r) return false;
  await page.touchscreen.tap(r[0], r[1]);
  return true;
};

await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
await page.waitForTimeout(1200);
// a short run, so there is something to export
await page.evaluate(() => window.__surf.debug.start(0));
await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state.tick > 120, null, { timeout: 60000 });
await page.evaluate(() => window.__surf.debug.act('quit'));
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await page.evaluate(() => { if (window.__surf.phase !== 'menu') window.__surf.debug.act('quit'); });
await page.waitForTimeout(600);
await tapAct('settings');
await page.waitForSelector('#s-sfx');
check(await tapAct('beta'), 'Settings has Export beta data');
await page.waitForSelector('#betaexport', { timeout: 5000 }).catch(() => {});
check(await page.$('#betaexport') !== null, 'the export panel opens');
await page.fill('#s-tester', 'Beta Tester 1');
await page.locator('#s-tester').blur();
await page.waitForTimeout(200);
const saved = await page.evaluate(() => window.__surf.save.settings.tester);
check(saved === 'Beta Tester 1', 'the tester name is saved', saved);
await page.screenshot({ path: `${out}/export-panel.png`, fullPage: false });
// download
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), tapAct('beta-file')]);
let file = null;
if (dl) { const p = `${out}/${dl.suggestedFilename()}`; await dl.saveAs(p); file = JSON.parse(fs.readFileSync(p, 'utf8')); }
check(!!file, 'Download saves a file', dl ? dl.suggestedFilename() : 'no download');
if (file) {
  check(file.tester === 'Beta Tester 1', 'the file carries the tester name');
  check(Array.isArray(file.events) && file.events.some((e) => e.e === 'run_start'), 'the file holds the run', `${file.events?.length} events`);
}
// copy
await tapAct('beta-copy');
await page.waitForTimeout(300);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check(clip.startsWith('{') && JSON.parse(clip).tester === 'Beta Tester 1', 'Copy puts the data on the clipboard');
const msg = await page.textContent('#betamsg');
check(/Copied/.test(msg ?? ''), 'and says so', msg);
// the text box holds the same data, selectable
const box = await page.evaluate(() => document.getElementById('betatext').value);
check(box.length > 50 && JSON.parse(box).events.length > 0, 'the text box holds the data');
check(errors.length === 0, 'no console errors', errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
