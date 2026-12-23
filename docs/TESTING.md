# Testing Keykin

Use a disposable browser profile and fictional activity. The [example reports](examples/) contain dates and invented totals. Keep real logs, personal transfers and screenshots of private activity out of issues, traces and CI artifacts.

[Architecture](ARCHITECTURE.md) · [Decisions](adr/README.md) · [Data model](DATA_MODEL.md) · [Privacy](privacy.md) · [Performance](PERFORMANCE.md)

## Run the checks

Run these commands at the repository root with Node.js 24, npm, Python 3 and Bash. Use a clean checkout to reproduce CI. Compiling regenerates `src/dom.d.ts` from the app templates.

```sh
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build:pages
python3 test/check_pages.py
git diff --exit-code -- src/dom.d.ts
```

The last command detects a stale generated declaration in a clean checkout. Review intentional template and declaration changes together during development.

For browser coverage, install the three Playwright engines once. The Linux CI job adds `--with-deps` to install system libraries.

```sh
npx playwright install --no-shell chromium firefox webkit
npm run test:e2e -- --trace off
```

The [Playwright configuration](../test/playwright.config.mts) starts a temporary server at `http://127.0.0.1:4173/keykin/`. Leave port 4173 free. To inspect the built app manually after the suite stops, run `python3 test/serve_pages.py` and open `http://127.0.0.1:4173/keykin/#usage`.

Use `npm run test:e2e -- usage.spec.mts --trace off` to check the dashboard. For a focused run after a movement or AR change, use `npm run test:e2e -- --project=android-chromium moves.spec.mts arPlay.spec.mts --trace off`. Open `playwright-report/index.html` via `npx playwright show-report` to inspect the most recent run.

## What CI checks

The [workflow](../.github/workflows/ci.yml) runs on pushes and pull requests to `main` and by manual dispatch. It has separate build and browser jobs. The browser job uses software rendering and retains the HTML report for seven days. It disables Playwright traces to keep raw network evidence local.

| Check | Evidence |
| --- | --- |
| [Reader](../parser-test/checks.mts) | Mixed logs, compressed streams, limits, overlapping IDs in different orders, daylight saving, New Year, explicit zero and malformed transfers |
| [Usage](../test/usage.mts) | Equal calendar windows, missing dates, token mix, demo reconciliation, transfer round trips and annual replacement rules |
| [Dashboard journeys](../test/usage.spec.mts) | Calendar and filter controls, transfer between time zones, offline recovery, guest links, cross-tab erasure and operation without WebGL |
| [Moves](../test/moves.mts) and [personal AR](../test/moves.spec.mts) | Monthly routines, preserved unlocks and isolation of the selected move from public links |
| [Packaged site](../test/check_pages.py) | Project paths, local assets, sandbox policies, manifest and offline cache boundaries |
| [Browser journeys](../test/journeys.spec.mts), [identity](../test/identity.spec.mts) and [offline app](../test/living.spec.mts) | Imports, navigation, keyboard focus, sharing, persistence, erasure, companion behavior and regression coverage |
| [Card tracking](../test/ar.spec.mts) and [placement](../test/arPlay.spec.mts) | Synthetic camera frames, QR export, permission handling, a simulated WebXR device and the real 3D renderer |

The desktop projects use Chromium, Firefox and WebKit. The touch projects emulate a Pixel 9 and an iPhone 16. Some checks run on a subset of projects. Report skipped checks separately. A simulated camera or XR pose cannot establish physical tracking stability.

## Reproducible dashboard walkthrough

1. Open **My usage → Import data → Open usage summary** and select [second-2026.json](examples/second-2026.json). Choose **Custom range** from January 1 through March 1, 2026. Expect **800 tokens**, six active days and a January 5 peak of 240 tokens. **View daily totals** should show missing dates as **No record**.
2. Select February 2026. Expect **390 tokens**, three active days and **Side step** unlocked. Import the same file again. Counts and unlocks must remain unchanged. Try [first-2026.json](examples/first-2026.json), which has fewer dates. Cancel replacement and check that the original year remains. Repeat and accept replacement. Expect January's 350 tokens and the previously earned February move in **My collection**.
3. In a fresh profile paste `{"dailyUsageBuckets":[{"startDate":"2026-01-05","tokens":0}]}`. Select January 5. Expect zero tokens, zero active days and no new move. Submit a report with an invalid date or conflicting totals for one date. The last valid summary must remain usable.
4. Open **Data & privacy**. Save usage, reload Home and check the original summary date. Open a second tab, erase all usage in the first and return to the second. An old tab must not restore deleted totals. Repeat with storage blocked. Verify that a failed save reports the error and the current summary still works in memory.
5. Check the network after the application finishes loading. Import offline, select periods and export JSON. No usage data should leave the browser. Confirm that the collection backup, public Kin Code and AR link do not include daily totals. Verify that changing filters alone leaves the Studio edition, film settings and GitHub credits intact.

## Real device checklist

Use a private HTTPS address trusted by both devices. The [preview instructions](holo-ar.md#prepare-a-private-https-preview) create an isolated copy for phone testing, including a test QR. A phone's loopback address points to the phone itself.

- [ ] On desktop Chrome and Edge, compare folder selection and **Refresh** with the fallback picker. Cancel once, deny permission once and confirm the last successful import remains available. Verify that the selected folder is never required on the phone.
- [ ] Export a fictional year with **Data & privacy → Export usage summary**. Transfer the small JSON privately to Android Chrome and iPhone Safari. Open it from **Import data**. Check dates, totals, source zone and the original generation date. Repeat on a phone set to a different time zone.
- [ ] After offline setup completes, disconnect, reopen the dashboard and inspect the saved year. Reconnect and verify that usage only changes after another import or refresh. Test portrait, landscape and a narrow viewport with text enlarged.
- [ ] With keyboard navigation and VoiceOver or TalkBack, inspect chart values, choose a calendar date and compare the table. Check visible focus and operation without relying on color. With reduced motion enabled, replay a move and verify the still pose. With WebGL unavailable, check the table and JSON download.
- [ ] On an ARCore-capable Android phone, play an earned move on a table and floor, walk around the Kin and exit. Reopen the public link independently and verify that the private move is absent. On a device without surface tracking, check the screen-following notice. Verify camera shutdown after exit and after hiding the page. Use the [full AR checklist](holo-ar.md#check-on-real-phones) for gestures, paper and screen tracking.
- [ ] Revisit the Studio. Play the 18-second film, save a classic Holo Card, open the yearbook, replay earned moves and try Key Rush. Inspect the exported media and privacy settings separately.

Record the build revision, device, OS, browser version, tested feature, expected and observed behavior, and any unavailable capability. Keep emulated results separate from device measurements. Follow the [performance guide](PERFORMANCE.md) for timing methodology and targets.
