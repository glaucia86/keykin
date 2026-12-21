# Privacy in Keykin

The demo uses fictional data. No sign-in is required. Keykin processes Codex files and pasted reports in your browser, with no analytics or upload endpoint. A web host can still log page and asset requests, including your IP address.

## Folder access

**Choose `~/.codex/sessions/2026` or `%USERPROFILE%\.codex\sessions\2026`.** Avoid granting access to all of `.codex`. Logs can contain messages, code, file paths and secrets.

1. [The importer](../src/import.ts) gets read access to your selection. Some browsers call this an “upload.” The page can see filenames and relative paths before filtering for Codex rollout files ending in `.jsonl` or `.jsonl.zst`.
2. [A sandboxed frame](../src/isolate.html) runs a [typed message bridge](../src/isolate.ts) and a temporary worker with network connections blocked. [The worker](../src/reader.ts) streams the files, decodes candidate usage records and counts 2026 activity by UTC day.
3. The worker returns progress, errors and summaries. These include monthly totals, day and file counts, relative activity, coverage warnings and, when available, uncached input, cached input and output totals. Messages, paths and response IDs stay out of the summary.

The year folder can miss sessions started earlier. Selecting `sessions` or `archived_sessions` can scan other years and combine multiple accounts. Missing files and activity elsewhere can affect estimates.

The page receives files before the sandbox does. A modified site or browser extension could read them. Use a trusted build and device. You can disconnect before importing.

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
- **Copy link** uses the public Keykin address and only the code in a `?kin=` parameter. Opening it lets GitHub Pages see that value. The app removes a valid code from the address bar where the browser permits. This cannot erase host logs, a message preview or a clipboard copy. To avoid sending a code to the host, enter it manually in **Private import**.
- A Holo Card shows your character and Kin Code. If totals are enabled and a peak month exists, the badge names that month. The card omits GitHub credits and exact totals.
- **Enable tilt** asks for motion permission on browsers that require it. The preview uses orientation events in memory and detaches the listener when you leave the card. Motion data is never included in a PNG or link.
- **Refresh** rereads the folder on request in supported browsers. Returning home keeps your recap in the tab. **Clear data** releases the folder handle and restores the demo.
- Keykin does not persist imports in browser storage. Close the tab when finished. Revoke folder permissions in browser settings if needed. Clearing cannot undo GitHub requests, downloads, clipboard copies or shares.

## Reporting issues

Public issues are visible to everyone. Include browser and OS versions, steps and sanitized error text. Reproduce with the demo or invented counts. Leave out real logs, reports, screenshots of private data, network captures and private links. Report security concerns privately to the maintainers.
