# Keykin 2.0 architecture decisions

All six decisions are accepted for the local-first dashboard. The [data model](../DATA_MODEL.md) documents the resulting contracts.

## ADR 001 · Keep usage queries local

**Decision.** Use the existing sandboxed reader for files and reports. Calculate metrics from the validated daily summaries in the browser. Keep dashboard filters separate from Studio actions that adopt an edition, change the film period or clear GitHub credits.

**Trade-off.** An account-backed service could fetch updates across devices. It would require identity, retention and deletion policies for personal activity. Local processing keeps the current static site usable offline and requires a new read or transfer to update the figures.

## ADR 002 · Make history a separate opt-in

**Decision.** Hold usage summaries in memory by default. Store them in IndexedDB only after explicit permission, independently from collection storage. Replace each year atomically, checking the revision in the same transaction. Erasure invalidates stale writers.

**Trade-off.** Automatically storing exact counts with the companion would change the meaning of the existing consent. Separate storage needs its own controls. Browser eviction can remove it. Other scripts on the same origin can access it, including those served from a different project path. Evaluate a dedicated origin before publication.

## ADR 003 · Preserve source calendar days

**Decision.** Group logs by the importing device's calendar for the dashboard. Keep the source zone with transferred dates and use UTC for date-only legacy reports. Preserve the UTC recap. Compare adjacent windows of equal calendar length.

**Trade-off.** UTC everywhere makes reports easier to reconcile but puts some late-evening activity on the next day. Source dates cannot be reassigned correctly on a different device without retaining event times. A midnight boundary may place the same activity in different recap and dashboard months.

## ADR 004 · Resolve overlapping usage deterministically

**Decision.** Apply source precedence within each file and resolve repeated response IDs before projecting days. Prefer the earliest instant, use stable tie-breakers and flag conflicts. Replacing a year never adds overlapping summaries together. Ask for confirmation when a replacement could lose information.

**Trade-off.** Taking the first file encountered makes the monthly result depend on the file picker's ordering. Adding annual totals together would double count shared sessions. Resolving conflicts requires bounded temporary memory. Events without stable identifiers remain estimates.

## ADR 005 · Transfer a small, explicit file

**Decision.** Export a versioned, unencrypted JSON file with one year's dates, counts, calendar, generation time and coverage. Validate it through the reader. Keep the public Kin Code and QR format unchanged.

**Trade-off.** A public link could leak a private history through sharing, and a cloud service would introduce another data custodian. The file works without an account. The user is responsible for its transfer and deletion, and must repeat the transfer for new activity.

## ADR 006 · Keep earned moves in the collection

**Decision.** For each calendar month, retain the highest level earned at 1, 3, 7, 14 or 21 distinct active days. The days need not be consecutive. Revised counts affect displayed progress while earned moves remain available. Collection backup version 2 carries month and level pairs and can read version 1. Personal AR receives the selected move ID in memory.

**Trade-off.** Deriving unlocks from the latest report alone would remove moves after importing a shorter report. Rewarding token volume could encourage unnecessary consumption. Preserving the month and level reveals a lower bound on activity in the private collection. Its storage consent and erase control are separate from usage history.
