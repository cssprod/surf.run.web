# Hosted beta build checklist

How to put a beta build in front of testers and get their data back. The
procedure, rounds and gate targets are in [beta-plan.md](beta-plan.md); this
file is the mechanics. Nothing here changes gameplay: a round is played on the
tuning that is committed when the build is made.

## 1. Build
1. Start from a clean, committed tree: `git status` shows nothing, and note
   the commit (`git rev-parse --short HEAD`) in the round log below.
2. `npm run check` (typecheck, tests including golden replays, production build).
3. The site is `dist/` (`index.html`, `editor.html`, `assets/`). It is fully
   static: no server code, no API, no environment variables.
4. Base path: `vite.config.ts` sets `base: './'`, so every asset URL is
   relative and the same `dist/` works at a domain root or under any sub-path
   (`https://host/surf-run/beta2/`). No rebuild is needed to move it.
5. Build stamp: the build minute (UTC) is baked in as `__BUILD__`. It shows at
   the bottom of Settings and on Settings > Export beta data, and is written
   into every export as `"build"`. Write it in the round log.
6. Check locally before uploading: `npm run preview` and go through section 3.

## 2. Host
Any static host works. The facts that matter:
- **HTTPS is required.** The export copies to the clipboard
  (`navigator.clipboard`), which browsers only allow on secure origins; on
  plain HTTP only the download remains.
- **The origin is where tester data lives.** Events are kept in the
  browser's `localStorage` for that exact origin (key `surfrun.events`,
  last 4000 events). Changing domain, sub-domain or port between rounds
  starts testers with empty data and no save (`surfrun.save`). Keep one URL
  for a round; a new path on the same origin keeps both.
- **Private link, not a secret.** Static hosts serve to anyone who has the
  URL. Use an unguessable path or the host's password/access feature if you
  need more than that, and make sure the page is not indexed (most hosts
  have a no-index setting; otherwise do not link the URL publicly).
- **No upload endpoint is needed.** The page cannot send data anywhere; testers
  send their export back by hand.

Options, neutrally (pick whatever the owner already uses):

| Kind | Examples | HTTPS | Notes |
| --- | --- | --- | --- |
| Git-connected static hosting | GitHub Pages, Netlify, Vercel, Cloudflare Pages, Render static sites | Yes, automatic | Deploys `dist/` from a branch or a CI step; some offer password protection on paid plans |
| Object storage + CDN | S3 + CloudFront, Google Cloud Storage, Azure Static Web Apps | Yes, with setup | More configuration; fine-grained access rules |
| Game portals (private/unlisted upload) | itch.io (restricted page), others | Yes | Uploads a zip of `dist/`; served in an iframe, so test the export button there (clipboard and downloads can be blocked inside iframes) |
| Your own server | any web server | Your certificate | Serve `dist/` as plain files |

## 3. Before sending the link (on the hosted URL, not localhost)
On one desktop browser and one real phone:
- [ ] The page loads over `https://` with no console errors.
- [ ] Settings shows `Build <stamp>` matching the round log.
- [ ] Tracking is on: play one run, open Settings > Export beta data; the
      event count went up and the text holds `run_start` and `run_end`.
- [ ] Export works: "Copy and download" gives a file named
      `surfrun-beta-<tester>.json` and the clipboard holds the same text.
- [ ] The export passes the tools: save it to `exports/smoke/` and run
      `node tools/beta-findings.mjs exports/smoke` (no "skipped" line).
- [ ] "Unlock all levels (testing)" is off and the tuning panel is closed
      (key `` ` ``; panel changes are saved in `surfrun.tuning` and would
      change that tester's gameplay). Clear site data after this check.
- [ ] Touch controls work on the phone; audio plays after the first tap.

## 4. What to send testers
Message template (edit names and dates):

> Thanks for testing Surf Run. Link: `<URL>` (please do not share it).
> 1. Open it on the device you will play on and enter a tester name in
>    Settings (any nickname; it is how we tell exports apart).
> 2. Play the campaign in order. Please do not use "Unlock all levels" or
>    the tuning panel.
> 3. When you are done, and again if you come back the next day: Settings >
>    Export beta data > Copy and download. Send the file (or paste the text)
>    to `<contact>`. Use the same browser each time: your data lives in it.
> 4. Fill in the short survey: `<survey link>`.
>
> **What is recorded and where it goes.** The game records, in your browser
> only: your tester name, timestamps of sessions, each run's level, result,
> distance, score, coins and wipeout cause, board purchases, and your
> browser's user-agent string and window size. Nothing is sent
> automatically; we only get what you export and send us. We use it to tune
> difficulty and will not share it outside the team. Clearing your browser's
> site data deletes it. Tell us if you want your export deleted.

## 5. Naming and filing exports
- Folder per round: `exports/round1/`, `exports/round2/` (keep `exports/`
  out of git; it holds tester data).
- File name: `<tester>-<YYYY-MM-DD>.json`, e.g. `kai-2027-01-12.json`.
  The game downloads `surfrun-beta-<tester>.json`; rename on receipt. A
  later export from the same tester replaces the earlier one (exports are
  cumulative), so keep only the newest per tester and round.
- Pasted text: save it as a `.json` file with the same name.
- One tester name per person; if two people sent the same name, rename one
  file and note it in the round log.

## 6. Turning exports into findings
```
node tools/beta-report.mjs exports/round2/*.json        # console numbers with PASS / FAIL
node tools/beta-findings.mjs exports/round1 exports/round2          # print the findings block
node tools/beta-findings.mjs exports/round1 exports/round2 --write  # write it into handoff/beta-findings.md
npm run handoff                                         # the manifest hashes beta-findings.md
```
`--write` only replaces the text between the
`<!-- beta-findings:generated:start ... -->` and `<!-- beta-findings:generated:end -->`
markers (appending them the first time) and adds a hand-written "Tuning changes
from the beta" table once. Everything else in the file stays as written;
running it again on the same exports changes nothing. Malformed files are
skipped and listed. `--chunk-ceiling <pct>` sets the agreed wipe-share ceiling
(default 35). Survey answers, top complaints and cuts are written by hand.

## 7. Round checklists

### Round 1 (2 weeks, 15 to 30 testers)
- [ ] Phase 1 and 2 play-test gates signed off (beta-plan.md).
- [ ] Build made and checked (sections 1 to 3); round log filled in.
- [ ] Link and message sent; survey open.
- [ ] At least 5 people watched playing Sunset Cove without help; notes kept.
- [ ] Mid-round reminder to export.
- [ ] Exports filed in `exports/round1/`; `beta-findings.mjs exports/round1` runs clean.
- [ ] Top 10 issues listed in `handoff/beta-findings.md` (Top complaints).
- [ ] Fixes made in the web repo only (sim, data, levels with tests), `npm run check`, `npm run handoff`.
- [ ] New build, new stamp; re-share the same URL (same origin keeps tester data).

### Round 2 (2 to 3 weeks, 50 to 150 testers)
- [ ] Chunk wipe-share ceiling agreed and written in beta-plan.md.
- [ ] Build made and checked; round log filled in.
- [ ] Link sent; survey open; reminder at the midpoint and 2 days before the end.
- [ ] Exports in `exports/round2/`; thin levels (under 50 runs) noted.
- [ ] `beta-findings.mjs exports/round1 exports/round2 --write`; tuning changes
      entered in the table, each citing a gate number.
- [ ] Changes go only into `tuning.json`, `boards.json`, `tricks.json`, `levels/*.json`.

### Tuning freeze
- [ ] Every gate row in `handoff/beta-findings.md` is PASS or explained;
      launch scope and the survey rows are filled in by hand.
- [ ] "No beta has been run yet" and every "(to fill in)" are gone from
      `handoff/beta-findings.md` (a frozen build refuses otherwise).
- [ ] `npm run handoff:dry-run` prints no FAIL and "a real frozen build is allowed".
- [ ] `npm run handoff -- --frozen`, `npm run check`, commit.
- [ ] Unity repo: `tools/sync-handoff.sh ../surf.run.web`, then
      `tools/sync-handoff.sh --verify --frozen`.

## Round log
| Round | Dates | Commit | Build stamp | URL (origin + path) | Testers invited | Exports received |
| --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |
