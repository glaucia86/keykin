# Privacy in Keykin

The demo uses fictional data. No sign-in is required. Keykin processes Codex files and pasted reports in your browser, with no analytics or upload endpoint. A web host can still log page and asset requests, including your IP address.

## Folder access

**Choose `~/.codex/sessions/2026` or `%USERPROFILE%\.codex\sessions\2026`.** Avoid granting access to all of `.codex`. Logs can contain messages, code, file paths and secrets.

1. [The importer](../src/import.ts) gets read access to your selection. Some browsers call this an “upload.” The page can see filenames and relative paths before filtering for Codex rollout files ending in `.jsonl` or `.jsonl.zst`.
2. [A sandboxed frame](../src/isolate.html) loads a local [message bridge](../src/isolate.ts) with the page. Each import gets a new MessageChannel and temporary worker. The frame and its blob worker enforce `connect-src 'none'`. Finishing or cancelling closes the port and terminates the worker. [The worker](../src/reader.ts) streams the files, decodes candidate usage records and counts 2026 activity by UTC day.
3. The worker returns progress, errors and summaries. These include monthly totals, day and file counts, relative activity, coverage warnings and, when available, uncached input, cached input and output totals. Messages, paths and response IDs stay out of the summary.

The reader stops the entire import if a file exceeds 256 MiB or the selection exceeds 2 GiB. Those limits apply separately to input and decoded bytes. Each Zstandard frame must fit a 32 MiB window. Decoded output per compressed file is capped at the larger of 8 MiB or 128 times the input size, subject to the same byte limits. The reader also limits candidate usage records to 250,000 per scan. Try a smaller folder or daily totals if you reach a limit.

The year folder can miss sessions started earlier. Selecting `sessions` or `archived_sessions` can scan other years and combine multiple accounts. Missing files and activity elsewhere can affect estimates.

The page receives files before the sandbox does. A modified site or browser extension could read them. Use a trusted build and device. Wait for the page to finish loading before disconnecting. You can repeat imports while the tab stays open. Keykin installs no service worker and makes no promise of an offline reload.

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

- Review the film, portrait and caption separately. Hiding Codex numbers leaves GitHub credits visible. Use **Remove GitHub credits** to omit them. Yearbook gaps may reveal inactive months.
- A Kin Code encodes appearance and rhythm, which can reflect usage patterns. It contains no username or exact totals. Key Rush challenges also include your score.
- **Copy link** uses only the public Keykin address and a `#kin=` fragment. Browsers omit the fragment from HTTP requests. Older `?kin=` links send the code to the host on first load. The fragment takes precedence when both are present. Keykin removes a consumed code from the address bar where permitted. This cannot erase host logs, message previews or clipboard copies.
- A Holo Card shows your character and Kin Code. If totals are enabled and a peak month exists, the badge names that month. The card omits GitHub credits and exact totals.
- **Enable tilt** asks for motion permission on browsers that require it. The preview uses orientation events in memory and detaches the listener when you leave the card. Motion data is never included in a PNG or link.
- **Refresh** rereads the folder on request in supported browsers. Returning home keeps your recap in the tab. **Clear data** releases the folder handle and restores the demo.
- Keykin does not persist imports in browser storage. Close the tab when finished. Revoke folder permissions in browser settings if needed. Clearing cannot undo GitHub requests, downloads, clipboard copies or shares.

## Reporting issues

Public issues are visible to everyone. Include browser and OS versions, steps and sanitized error text. Reproduce with the demo or invented counts. Leave out real logs, reports, screenshots of private data, network captures and private links. Report security concerns privately to the maintainers.
