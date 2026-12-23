# Privacy in Keykin

The demo uses fictional data. No sign-in is required. Keykin processes Codex files and pasted reports in your browser, with no analytics or upload endpoint. A web host can still log page and asset requests, including your IP address.

## Folder access

**Choose `~/.codex/sessions/2026` or `%USERPROFILE%\.codex\sessions\2026`.** Avoid granting access to all of `.codex`. Logs can contain messages, code, file paths and secrets.

1. [The importer](../src/import.ts) gets read access to your selection. Some browsers call this an “upload.” The page can see filenames and relative paths before filtering for Codex rollout files ending in `.jsonl` or `.jsonl.zst`.
2. [A sandboxed frame](../src/isolate.html) loads a local [message bridge](../src/isolate.ts) with the page. Because a sandbox with an opaque origin can bypass the service worker on a cold offline navigation, the build also embeds a fixed copy of that document via `srcdoc`. Both the parent and embedded document authorize the exact hash of the bundled bridge. The embedded document accepts only that script. No runtime data or user input is interpolated into the document. The fallback URL stays on the same origin. Each import gets a new MessageChannel and temporary worker. The frame and its blob worker enforce `connect-src 'none'`. Finishing or cancelling closes the port and terminates the worker. [The worker](../src/reader.ts) streams the files, decodes candidate usage records and counts activity for the chosen year. **My usage** groups events in the importing computer’s time zone. The Studio groups the same events by UTC day for the recap. A late evening session can therefore fall on different dates in the two views. The year menu starts with 2026 and includes later years as they arrive.
3. The worker returns progress, errors and summaries. These include daily and monthly totals, day and file counts, relative activity, coverage warnings and, when available, uncached input, cached input and output totals. Cache hits count only once. It also returns coarse [activity signals](identity.md) for the character. Messages, paths, event timestamps and response IDs stay out of the summary.

The reader stops the entire import if a file exceeds 256 MiB or the selection exceeds 2 GiB. Those limits apply separately to input and decoded bytes. Each Zstandard frame must fit a 32 MiB window. Decoded output per compressed file is capped at the larger of 8 MiB or 128 times the input size, subject to the same byte limits. The reader also limits candidate usage records to 250,000 per scan. Try a smaller folder or daily totals if you reach a limit.

The year folder can miss sessions started earlier. Selecting `sessions` or `archived_sessions` can scan other years and combine multiple accounts. Missing files and activity elsewhere can affect estimates. The result cannot tell you your subscription balance, remaining limits or charges. If two records disagree about the same response, the reader flags uncertainty and counts the response once. It prefers the earliest timestamp, then the smaller total, then a complete breakdown. The worker discards the IDs after the scan.

The page receives files before the sandbox does. A modified site or browser extension could read them. Use a trusted build and device. Wait for the first service worker installation to complete before disconnecting. On HTTPS or localhost, [the service worker](../src/sw.js) caches a versioned allowlist of same-origin static resources including the sandbox assets. It omits query strings and fragments from cache keys. The cache excludes logs, private reports, daily summaries, memories, downloads, GitHub responses and on-demand AR gesture assets. The parent permits workers from `'self'` and `blob:` to support the service worker and local synthesis. The isolated reader retains `worker-src blob:` and `connect-src 'none'`. If offline storage is unavailable, keep the page open for offline imports.

**OFFLINE MODE • VERIFIED** means the browser reported offline and the app blocked GitHub requests. It does not test the physical network. Disconnecting cancels pending public requests. Reconnecting preserves the manual Air-Gap setting and never retries a lookup automatically.

## Daily reports

Paste only dates and counts, as in this fictional example.

```json
{"dailyUsageBuckets":[{"startDate":"2026-01-12","tokens":1200}]}
```

The reader treats this format as UTC. It validates the format but cannot verify accuracy or completeness. Provide one year per report. An explicit zero confirms a reported day with no use. A missing date means that Keykin has no count for that day. A report containing only zeros can populate **My usage** without creating an edition. Requesting a report elsewhere is a separate action. Never paste chat transcripts, account exports or credentials.

## My usage on this device

Your daily totals stay in page memory by default. **My usage** shows personal numbers even when you hide them in the Studio. Check what is on screen before sharing your display. Period filters leave the Studio’s sharing choices alone.

- **My usage → Data & privacy → Save usage on this device** lets the browser reopen your last summaries. The [usage repository](../src/usageStore.ts) saves a summary per year in a separate IndexedDB database. It includes dated totals, available token breakdowns, the source type, time zone, summary creation time and coverage warnings. Local storage holds a revision marker. The app does not persist the folder handle, original files or pasted JSON.
- **Refresh** rereads your selected folder on request when the current tab has a reusable handle and the browser grants permission. In other cases, choose the folder again or provide a newer report. Reopening a saved summary does not scan the folder or contact Codex. Check the last recorded date as well as the summary date.
- Reimporting replaces the selected year instead of adding overlapping counts. Review the confirmation when changing sources or replacing a more complete summary. The browser commits saved changes in a single transaction and checks the revision to prevent stale writes from another tab.
- Turning off **Save usage on this device** deletes saved summaries for all years and keeps the open copy in this tab. **Erase all usage** also clears the current usage view and releases its folder access. The Studio recap, earned moves and collection have separate controls. Downloads remain on the devices where you saved them.

**Use a trusted browser profile and site.** Anyone with access to that profile may see saved summaries. Other pages on the same origin can access its browser storage. On GitHub Pages, projects under `https://glaucia86.github.io/` share an origin even when their paths differ. Prefer a dedicated origin when deploying a build for sensitive usage histories. The browser can evict local data, and private browsing can discard it at the end of a session.

## Move totals to your phone

1. On the computer, open **My usage → Data & privacy → Export usage summary**. Keep your sessions folder on the computer.
2. Transfer the small, **unencrypted** JSON through a channel you trust. Anyone who gets this file can read exact daily totals and infer work patterns. The transfer service or a cloud backup may keep its own copy.
3. On the phone, choose **My usage → Import data → Open usage summary**. The dates retain the original calendar even if the phone uses another time zone. Transfer a fresh file to update the numbers. Delete unwanted copies on both devices.

A version 1 `keykin.usage` file contains the format marker, version, year, time zone, summary creation time, coverage and daily date/count pairs. It excludes the token breakdown, companion, moves, paths, session IDs, event timestamps and GitHub data. This snapshot cannot reconstruct the UTC film or the original event times. Use **Pair up** to share only the companion.

## Optional GitHub lookups

[Public searches](../src/public.ts) send usernames, filters and dates directly to `api.github.com`. GitHub sees your IP address. Keykin omits credentials and the referrer, uses counts and discards matching item details. Opting into a photo in [film settings](../src/app.ts) also requests the public account ID from GitHub and an image from `avatars.githubusercontent.com`. These requests contain no Codex files or token counts.

## Sharing and clearing

- Review the film, portrait and caption separately. New personal imports default to hiding totals in the recap. Collectibles and films can show your serial, date of birth, traits and edition. An Evolution Replay also shows former editions. Hiding Codex numbers leaves GitHub credits visible. Use **Remove GitHub credits** to omit them. Yearbook gaps may reveal inactive months.
- A Kin Code encodes appearance and rhythm, which can reflect usage patterns. It contains no username or exact totals. The visible color, texture, antenna and rhythm can suggest broad work habits. Key Rush challenges also include your score.
- **Copy link** uses only the public Keykin address and a `#kin=` fragment. Browsers omit the fragment from HTTP requests. Older `?kin=` links send the code to the host on first load. The fragment takes precedence when both are present. Keykin removes a consumed code from the address bar where permitted. This cannot erase host logs, message previews or clipboard copies.
- A classic Holo Card shows your character and Kin Code. If totals are enabled and a peak month exists, the badge names that month. The card omits GitHub credits and exact totals.
- The [AR edition](holo-ar.md) prints only transferable Kin traits and a QR link to the separate viewer. The viewer keeps the Kin Code in the URL fragment so it can reopen the same Kin. It does not read your collection. **Place in my space** lets the browser's XR runtime handle the camera. The page uses poses and temporary anchors for this session only. When you play an earned move in AR, Keykin sends one move identifier in memory to the embedded viewer on the same origin. This can indicate the month and level of the chosen move. The public URL and QR contain neither the move nor any usage totals.
- **Start camera**, **Play on camera** and **Hand gestures** request video without audio. The QR reader and the optional hand model run in separate modes on the device. The hand worker loads the packaged model and runtime from this site and sends recognized actions or pinch positions back to the page. Keykin never uploads or saves camera frames or hand landmarks. Closing, hiding or exiting the viewer ends capture. **View in 3D** works without camera permission.
- **Enable tilt** asks for motion permission on browsers that require it. The preview uses orientation events in memory and detaches the listener when you leave the card. Motion data is never included in a PNG or link.
- **Refresh** rereads the folder on request in supported browsers. Returning home keeps your recap in the tab. **Clear recap** releases the Studio folder handle, discards the recap and any temporary usage derived from it, and restores the demo. To remove saved usage or a separate usage import, choose **Erase all usage**.
- **My collection** stores derived traits, editions, play memories and earned moves in this tab’s `sessionStorage`. A move records the month and highest level unlocked. This can reveal a minimum number of active days even after you correct or erase a usage summary. A browser can retain tab state when restoring a session. **Remember on this device** additionally saves the same collection in IndexedDB and sets an enable flag in local storage. Like other browser storage this is accessible to scripts from the same origin. Only enable it on a trusted device and origin. Turning the option off removes the IndexedDB record while retaining this tab’s copy.
- **Transfer or erase memories** lets you download or restore a private, unencrypted JSON backup. It includes creation and visit dates, interaction counts, musical signatures, editions, accessories, unlocked months and levels, and the stable serial. Version 1 backups from before monthly moves remain readable. The public Kin file contains a format marker, version and Kin Code only. Neither contains prompts, original logs, filenames, paths, raw daily totals or GitHub details. Restore validates the entire document and asks before replacing the collection.
- **Erase memories** removes this tab’s collection and the saved copy and closes the current recap. To remove both your usage history and earned moves, erase usage first, then erase memories. Close any other tabs and use the browser’s site-data controls to remove additional tab copies and offline resources. Revoke folder permissions in browser settings if needed. Clearing cannot undo GitHub requests, downloads, clipboard copies or shares.

## Reporting issues

Public issues are visible to everyone. Include browser and OS versions, steps and sanitized error text. Reproduce with the demo or invented counts. Leave out real logs, usage summaries, private backups, reports, screenshots of private data, network captures and private links. Report security concerns privately to the maintainers.
