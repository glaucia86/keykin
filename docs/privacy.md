# Privacy in Keykin

The demo uses fictional data. No sign-in is required. Keykin processes Codex files and pasted reports in your browser, with no analytics or upload endpoint. A web host can still log page and asset requests, including your IP address.

## Folder access

**Choose `~/.codex/sessions/2026` or `%USERPROFILE%\.codex\sessions\2026`.** Avoid granting access to all of `.codex`. Logs can contain messages, code, file paths and secrets.

1. [The importer](../src/import.ts) gets read access to your selection. Some browsers call this an “upload.” The page can see filenames and relative paths before filtering for Codex rollout files ending in `.jsonl` or `.jsonl.zst`.
2. [A sandboxed frame](../src/isolate.html) loads a local [message bridge](../src/isolate.ts) with the page. Because a sandbox with an opaque origin can bypass the service worker on a cold offline navigation, the build also embeds a fixed copy of that document via `srcdoc`. Both the parent and embedded document authorize the exact hash of the bundled bridge. The embedded document accepts only that script. No runtime data or user input is interpolated into the document. The fallback URL stays on the same origin. Each import gets a new MessageChannel and temporary worker. The frame and its blob worker enforce `connect-src 'none'`. Finishing or cancelling closes the port and terminates the worker. [The worker](../src/reader.ts) streams the files, decodes candidate usage records and counts activity by UTC day for the chosen year. The year menu starts with 2026 and includes later years as they arrive.
3. The worker returns progress, errors and summaries. These include monthly totals, day and file counts, relative activity, coverage warnings and, when available, uncached input, cached input and output totals. It also returns coarse [activity signals](identity.md) for the character. Messages, paths, event timestamps and response IDs stay out of the summary.

The reader stops the entire import if a file exceeds 256 MiB or the selection exceeds 2 GiB. Those limits apply separately to input and decoded bytes. Each Zstandard frame must fit a 32 MiB window. Decoded output per compressed file is capped at the larger of 8 MiB or 128 times the input size, subject to the same byte limits. The reader also limits candidate usage records to 250,000 per scan. Try a smaller folder or daily totals if you reach a limit.

The year folder can miss sessions started earlier. Selecting `sessions` or `archived_sessions` can scan other years and combine multiple accounts. Missing files and activity elsewhere can affect estimates.

The page receives files before the sandbox does. A modified site or browser extension could read them. Use a trusted build and device. Wait for the first service worker installation to complete before disconnecting. On HTTPS or localhost, [the service worker](../src/sw.js) caches a versioned allowlist of same-origin static resources including the sandbox assets. It omits query strings and fragments from cache keys. Files, reports, memories, downloads, and GitHub responses are outside this cache. The parent permits workers from `'self'` and `blob:` to support the service worker and local synthesis. The isolated reader retains `worker-src blob:` and `connect-src 'none'`. If offline storage is unavailable, keep the page open for offline imports.

**OFFLINE MODE • VERIFIED** means the browser reported offline and the app blocked GitHub requests. It does not test the physical network. Disconnecting cancels pending public requests. Reconnecting preserves the manual Air-Gap setting and never retries a lookup automatically.

## Daily reports

Paste only dates and counts, as in this fictional example.

```json
{"dailyUsageBuckets":[{"startDate":"2026-01-12","tokens":1200}]}
```

The worker validates the format but cannot verify accuracy or completeness. Requesting a report elsewhere is a separate action. Never paste chat transcripts, account exports or credentials.

## Optional GitHub lookups

[Public searches](../src/public.ts) send usernames, filters and dates directly to `api.github.com`. GitHub sees your IP address. Keykin omits credentials and the referrer, uses counts and discards matching item details. Opting into a photo in [film settings](../src/app.ts) also requests the public account ID from GitHub and an image from `avatars.githubusercontent.com`. These requests contain no Codex files or token counts.

## Sharing and clearing

- Review the film, portrait and caption separately. New personal imports default to hiding totals in the recap. Collectibles and films can show your serial, date of birth, traits and edition. An Evolution Replay also shows former editions. Hiding Codex numbers leaves GitHub credits visible. Use **Remove GitHub credits** to omit them. Yearbook gaps may reveal inactive months.
- A Kin Code encodes appearance and rhythm, which can reflect usage patterns. It contains no username or exact totals. The visible color, texture, antenna and rhythm can suggest broad work habits. Key Rush challenges also include your score.
- **Copy link** uses only the public Keykin address and a `#kin=` fragment. Browsers omit the fragment from HTTP requests. Older `?kin=` links send the code to the host on first load. The fragment takes precedence when both are present. Keykin removes a consumed code from the address bar where permitted. This cannot erase host logs, message previews or clipboard copies.
- A Holo Card shows your character and Kin Code. If totals are enabled and a peak month exists, the badge names that month. The card omits GitHub credits and exact totals.
- **Enable tilt** asks for motion permission on browsers that require it. The preview uses orientation events in memory and detaches the listener when you leave the card. Motion data is never included in a PNG or link.
- **Refresh** rereads the folder on request in supported browsers. Returning home keeps your recap in the tab. **Clear recap** releases the folder handle, discards current summary data and restores the demo. Collection erasure is a separate action.
- **My collection** stores derived traits, editions and play memories in this tab’s `sessionStorage`. A browser can retain tab state when restoring a session. **Remember on this device** additionally saves the same collection in IndexedDB and sets an enable flag in local storage. Like other browser storage this is accessible to scripts from the same origin. Only enable it on a trusted device and origin. Turning the option off removes the IndexedDB record while retaining this tab’s copy.
- **Transfer or erase memories** lets you download or restore a private, unencrypted JSON backup. It includes creation and visit dates, interaction counts, musical signatures, editions, accessories and the stable serial. The public Kin file contains a format marker, version and Kin Code only. Neither contains prompts, original logs, filenames, paths, raw daily totals or GitHub details. Restore validates the entire document and asks before replacing the collection.
- **Erase memories** removes this tab’s collection and the saved copy and closes the current recap. Close any other tabs and use the browser’s site-data controls to remove additional tab copies and offline resources. Revoke folder permissions in browser settings if needed. Clearing cannot undo GitHub requests, downloads, clipboard copies or shares.

## Reporting issues

Public issues are visible to everyone. Include browser and OS versions, steps and sanitized error text. Reproduce with the demo or invented counts. Leave out real logs, reports, screenshots of private data, network captures and private links. Report security concerns privately to the maintainers.
