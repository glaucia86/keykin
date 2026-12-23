# How Keykin counts usage

**My usage** answers questions about recorded activity. It cannot tell you the remaining quota on a plan, the price of a session or a verified account total. Logs may omit deleted sessions, other devices and cloud work. A shared folder can cover more than one account.

## Two calendars, one import

The [isolated reader](../src/reader.ts) can produce two views of the same accepted events.

- **My usage** assigns each timestamp to a calendar day in the importing computer's time zone. Transferring a summary preserves that zone. A legacy report with only dates and totals uses UTC.
- **My recap** keeps the Studio's UTC calendar. It also receives coarse activity signals used to create a companion. A transferred summary contains no session timing and cannot recreate the original Studio edition.

For example, an event at 10 p.m. on January 31 in São Paulo falls on February 1 in UTC. The dashboard and the recap can therefore disagree about the month or even the year. Select the full `sessions` folder if sessions may have started in an adjacent year.

## From logs to days

Each file contributes one source of counts. Per-response records take priority, followed by increments in the running counter, then per-turn counts. A counter moving from 100 to 100 to 145 contributes 145 tokens when it starts at zero. A reset makes the result uncertain.

A response ID identifies a single contribution across files. Conflicting dates resolve to the earliest instant. Equal timestamps favor the lower total, then a complete breakdown. The reader flags conflicting timestamps and totals. Without an ID, matching repeated events across files is approximate. Response IDs, event timestamps, paths and raw lines stay out of the summary.

The [shared contracts](../src/types.d.ts) distinguish an annual `UsageSummary` for the dashboard from the existing `UsageData` for the recap.

| Summary field | Meaning |
| --- | --- |
| `version`, `year` | Schema version 1. A single calendar year in the range 2026–2099. |
| `timeZone` | Source calendar, such as `America/Sao_Paulo` or `UTC`. |
| `source` | Local sessions (`device`), pasted daily totals (`report`) or a private summary (`transfer`). |
| `generatedAt` | ISO instant of the original read, preserved on transfer. The last recorded date is the last row of `days`. |
| `coverage` | `partial`, `unknown` or `complete`. Complete means every day through the cutoff has a row. It cannot establish account-wide coverage. Local logs always carry a partial label. |
| `days` | Up to 366 distinct rows in ascending date order, each with `date`, `tokens` and an optional `mix`. Counts and annual sums must be nonnegative safe integers. |
| `uncertain`, `skipped` | Optional warnings for ambiguous records and unreadable files. |

A missing date means **no record**. A reported zero means **zero tokens**. An active day has a positive count. A date after the source cutoff is outside the report.

## Reading the figures

[Calendar calculations](../src/usageDomain.ts) use inclusive dates. A week spans the selected day and the preceding six calendar days, even across daylight saving changes. Month and year start at their first day and end on the selected date. Custom ranges use both supplied endpoints.

- Average usage divides the total by active days. Tied peaks use the earliest date.
- The prior period ends the day before the selected range and has the same number of days. The first seven days of January compare with the final seven days of December if both years are available.
- Comparisons need every date in both ranges, matching source time zones and no warnings about skipped files or uncertain counts. A zero baseline has no percentage change. A day still in progress may gain more tokens after a refresh.
- A token mix contains uncached input, cached input and output, in that order. For 80 input tokens including 30 cache hits and 20 output tokens, the mix is `[50, 30, 20]` and the total is 100. A missing breakdown on any contributing day hides the split for the selection.

The demo uses a deterministic distribution of fictional data. The 12 monthly totals and active-day counts match the original sample year. Keykin never fills gaps in an import using the demo.

## Take a summary to another device

Choose **Export usage summary** on the computer. Transfer the unencrypted file privately and open it in **My usage** on the phone. Only the compact annual summary travels. Keep the sessions folder on the computer. Repeat the transfer after updating the data.

This fictional file illustrates all seven top-level fields of version 1.

```json
{
  "kind": "keykin.usage",
  "version": 1,
  "year": 2026,
  "timeZone": "America/Sao_Paulo",
  "generatedAt": "2026-02-02T10:00:00.000Z",
  "coverage": "partial",
  "dailyUsageBuckets": [
    { "startDate": "2026-01-31", "tokens": 100 },
    { "startDate": "2026-02-01", "tokens": 0 }
  ]
}
```

The file omits token breakdowns, file counts, identity, memories and unlocks. The reader also accepts the original [daily report format](examples/first-2026.json) with only `dailyUsageBuckets`. Duplicate rows with identical totals count once. Conflicting totals for the same date, impossible dates, future dates and unknown fields are rejected.

## Replacement, storage and erasure

A new summary replaces a year as a unit. Keykin cannot tell whether two overlapping summaries count the same sessions. It asks before replacing a stronger record with a shorter, older or otherwise incompatible one. Repeating the same import does not accumulate tokens.

**Save usage on this device** opts into [IndexedDB storage](../src/usageStore.ts) for annual summaries. An opaque revision in local storage signals changes across tabs. A write checks the previous revision inside the database transaction. An obsolete writer must reload before saving again.

Turning saving off deletes the saved years and retains the current tab's copy. **Erase all usage** also clears the active usage summaries. The Studio recap, private downloads and collection have independent lifetimes. Collection backups can include earned month and move levels. Neither those backups nor public Kin Codes contain the daily totals. See [privacy and erasure](privacy.md) and the [decision records](adr/README.md).

Run `npm test` to exercise the [reader](../parser-test/checks.mts) and [usage domain](../test/usage.mts), including year boundaries, explicit zeros, summary validation and preservation of the fictional year.
