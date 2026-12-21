/*
 * This code runs in a short-lived worker in an opaque sandbox. It has no
 * network access. Only totals, normalized bands and status messages leave.
 */
'use strict';

// The worker bootstrap injects the bundled decompressor before this script.
declare const fzstd: typeof import('fzstd');

type UsageEvent = [day: string, tokens: number, key: string, mix: TokenMix | null];
type ParsedFile = { events: UsageEvent[]; uncertain: boolean };

const endDay = new Date(Math.min(Date.now(), Date.UTC(2026, 11, 31, 23, 59, 59, 999)))
  .toISOString()
  .slice(0, 10);
const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function validDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const time = Date.parse(day);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(day);
}

function utcDay(t: unknown): string | null {
  if (
    typeof t !== 'string' ||
    !validDay(t.slice(0, 10)) ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(t)
  )
    return null;
  const time = Date.parse(t);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
}

const within = (day: string): boolean => day >= '2026-01-01' && day <= endDay;

function amount(u: unknown): number | null {
  if (!isRecord(u)) return null;
  if (natural(u.total_tokens)) return u.total_tokens;
  if (!natural(u.input_tokens) || !natural(u.output_tokens)) return null;
  const total = u.input_tokens + u.output_tokens;
  return natural(total) ? total : null;
}

// Cache hits are part of input. Never infer a missing cache count as zero.
function usageMix(u: unknown, n: number): TokenMix | null {
  if (!isRecord(u) || !natural(n)) return null;
  const input = u.input_tokens,
    output = u.output_tokens;
  const detail = isRecord(u.input_tokens_details) ? u.input_tokens_details.cached_tokens : undefined;
  const cached = u.cached_input_tokens === undefined ? detail : u.cached_input_tokens;
  if (
    !natural(input) ||
    !natural(output) ||
    !natural(cached) ||
    cached > input ||
    input + output !== n ||
    (u.total_tokens !== undefined && u.total_tokens !== n) ||
    (detail !== undefined && detail !== cached)
  )
    return null;
  return [input - cached, cached, output];
}

function incrementMix(
  current: TokenMix | null,
  previous: TokenMix | null,
  delta: number,
  last: TokenMix | null,
): TokenMix | null {
  if (!current || !previous) return last;
  const diff: TokenMix = [current[0] - previous[0], current[1] - previous[1], current[2] - previous[2]];
  if (!diff.every(natural) || diff[0] + diff[1] + diff[2] !== delta) return last;
  // A conflicting turn and snapshot make the breakdown ambiguous.
  return last && last.some((n, i) => n !== diff[i]) ? null : diff;
}

function safeSum(a: number, b: number): number {
  if (!natural(a + b)) throw new Error('range');
  return a + b;
}

function aggregate(
  days: Map<string, number>,
  kind: 'device' | 'report',
  files: number,
  skipped: number,
  uncertain: boolean,
  mixes: (TokenMix | null)[] = [],
): UsageData {
  let total = 0;
  const months = new Array<Month | null>(12).fill(null);
  for (const [key, tokens] of days) {
    const m = Number(key.slice(5, 7)) - 1,
      day = Number(key.slice(8));
    const maxDay = new Date(Date.UTC(2026, m + 1, 0)).getUTCDate();
    const entry = (months[m] ||= {
      days: 0,
      active: 0,
      total: 0,
      bands: new Array<number>(12).fill(0),
      mix: mixes[m] ?? null,
    });
    entry.days++;
    entry.active += Number(tokens > 0);
    entry.total = safeSum(entry.total, tokens);
    total = safeSum(total, tokens);
    const group = Math.floor((12 * (day - 1)) / maxDay);
    entry.bands[group] = safeSum(entry.bands[group] ?? 0, tokens);
  }
  if (total === 0) throw new Error('empty');
  for (const m of months)
    if (m) {
      const high = Math.max(1, ...m.bands);
      m.bands = m.bands.map((n) => (n ? Math.max(1, Math.round(100 * (n / high))) : 0));
    }
  return { kind, months, end: endDay, files, skipped, uncertain };
}

function fromReport(text: string): UsageData {
  if (typeof text !== 'string' || text.length > 100000) throw new Error('report');
  const rows: unknown = JSON.parse(
    text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, ''),
  );
  if (
    !isRecord(rows) ||
    Object.keys(rows).length !== 1 ||
    !Array.isArray(rows.dailyUsageBuckets) ||
    rows.dailyUsageBuckets.length > 366
  )
    throw new Error('report');
  const days = new Map<string, number>();
  const buckets: unknown[] = rows.dailyUsageBuckets;
  for (const row of buckets) {
    if (!isRecord(row)) throw new Error('report');
    const day = row.startDate,
      n = row.tokens;
    if (
      !validDay(day) ||
      !within(day) ||
      !natural(n) ||
      Object.keys(row).length !== 2 ||
      (days.has(day) && days.get(day) !== n)
    )
      throw new Error('report');
    days.set(day, n);
  }
  return aggregate(days, 'report', 0, 0, false);
}

// Read bounded chunks and only JSON-decode candidate usage rows. Oversized
// lines, such as encoded images or tool output, are skipped without joining.
async function readLines(file: File, accept: (line: string) => void): Promise<void> {
  const decoder = new TextDecoder(),
    line = new Uint8Array(98304);
  let used = 0,
    overflow = false,
    bytes = 0;
  function finishLine(): void {
    if (!overflow && used) {
      const header = decoder.decode(line.subarray(0, Math.min(used, 768)));
      if (/"type"\s*:\s*"(?:token_usage_record|token_count)"/.test(header)) {
        accept(used > 768 ? decoder.decode(line.subarray(0, used)) : header);
      }
    }
    used = 0;
    overflow = false;
  }
  function feed(chunk: Uint8Array): void {
    bytes += chunk.length;
    if (bytes > 2147483648) throw new Error('size');
    let start = 0;
    while (start < chunk.length) {
      const pos = chunk.indexOf(10, start),
        stop = pos < 0 ? chunk.length : pos;
      const len = stop - start;
      if (used + len > line.length) overflow = true;
      if (!overflow) {
        line.set(chunk.subarray(start, stop), used);
        used += len;
      }
      if (pos < 0) break;
      finishLine();
      start = pos + 1;
    }
  }
  const compressed = file.name.toLowerCase().endsWith('.zst');
  const z = compressed ? new fzstd.Decompress(feed) : null;
  const input = file.stream().getReader();
  try {
    while (true) {
      const { value, done } = await input.read();
      if (done) break;
      if (z) z.push(value);
      else feed(value);
    }
    if (z) z.push(new Uint8Array(0), true);
    finishLine();
  } finally {
    input.releaseLock();
  }
}

async function collect(file: File): Promise<ParsedFile> {
  let base: number | null = null;
  let baseMix: TokenMix | null = null;
  let uncertain = false,
    recordMode = false,
    hasTotals = false;
  const records: UsageEvent[] = [],
    counts: UsageEvent[] = [],
    deltas: UsageEvent[] = [];
  const occurrence = new Map<string, number>();

  function add(
    list: UsageEvent[],
    timestamp: unknown,
    tokens: number,
    key: string | null,
    mix: TokenMix | null,
  ): void {
    const day = utcDay(timestamp);
    if (!day || !natural(tokens)) {
      uncertain = true;
      return;
    }
    if (!within(day) || tokens === 0) return;
    if (!key) {
      const fallback = String(timestamp) + '|' + tokens + '|' + String(base);
      const ord = occurrence.get(fallback) ?? 0;
      occurrence.set(fallback, ord + 1);
      key = 't|' + fallback + '|' + ord;
    }
    list.push([day, tokens, key, mix]);
  }

  await readLines(file, (line) => {
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      uncertain = true;
      return;
    }
    if (!isRecord(row) || !isRecord(row.payload)) return;
    const p = row.payload;
    if (row.type === 'token_usage_record' && p.usage) {
      const n = amount(p.usage),
        id = p.response_id;
      if (!natural(n)) {
        uncertain = true;
        return;
      }
      recordMode = true;
      const key = typeof id === 'string' && id.length > 0 && id.length <= 256 ? 'r|' + id : null;
      add(records, row.timestamp, n, key, usageMix(p.usage, n));
      return;
    }
    if (row.type !== 'event_msg' || p.type !== 'token_count' || !isRecord(p.info)) return;
    const total = amount(p.info.total_token_usage),
      last = amount(p.info.last_token_usage);
    if (total !== null) {
      hasTotals = true;
      // Snapshots repeat. Raise the baseline even when the date is outside this year.
      let delta = total - (base ?? 0);
      const current = usageMix(p.info.total_token_usage, total);
      const previous: TokenMix | null = !base || delta < 0 ? [0, 0, 0] : baseMix;
      if (delta < 0) {
        delta = last === null ? 0 : Math.min(total, last);
        uncertain = true;
      }
      baseMix = current;
      base = total;
      if (delta > 0) {
        const turn = last === delta ? usageMix(p.info.last_token_usage, last) : null;
        add(counts, row.timestamp, delta, null, incrementMix(current, previous, delta, turn));
      }
    } else if (last !== null) {
      add(deltas, row.timestamp, last, null, usageMix(p.info.last_token_usage, last));
      uncertain = true;
    }
  });
  // Never add a running counter to the per-response tokens in that same log.
  return { events: recordMode ? records : hasTotals ? counts : deltas, uncertain };
}

function reply(message: ReaderReply): void {
  postMessage(message);
}

async function fromFiles(files: File[]): Promise<UsageData> {
  const days = new Map<string, number>(),
    seen = new Map<string, number>();
  const mixes: (TokenMix | null)[] = Array.from({ length: 12 }, (): TokenMix => [0, 0, 0]);
  let used = 0,
    skipped = 0,
    uncertain = false,
    lastProgress = 0;
  for (const [i, file] of files.entries()) {
    let parsed: ParsedFile;
    try {
      parsed = await collect(file);
    } catch {
      skipped++;
      continue;
    }
    uncertain ||= parsed.uncertain;
    let counted = false;
    for (const [day, n, key, mix] of parsed.events) {
      if (seen.has(key)) {
        if (seen.get(key) !== n) uncertain = true;
        continue;
      }
      seen.set(key, n);
      counted = true;
      days.set(day, safeSum(days.get(day) ?? 0, n));
      // Apply the same year, source and dedup filters as the total. A single
      // accepted increment without a complete split disables that whole month.
      const m = Number(day.slice(5, 7)) - 1;
      const monthMix = mixes[m];
      if (!mix) mixes[m] = null;
      else if (monthMix) {
        monthMix[0] = safeSum(monthMix[0], mix[0]);
        monthMix[1] = safeSum(monthMix[1], mix[1]);
        monthMix[2] = safeSum(monthMix[2], mix[2]);
      }
    }
    if (counted) used++;
    if (Date.now() - lastProgress > 120 || i === files.length - 1) {
      reply({ step: i + 1, all: files.length });
      lastProgress = Date.now();
    }
  }
  return aggregate(days, 'device', used, skipped, uncertain, mixes);
}

self.onmessage = async (event: MessageEvent<ReaderRequest>) => {
  const { files, report } = event.data;
  try {
    const result = files ? await fromFiles(files) : fromReport(report);
    reply({ result });
  } catch (error) {
    const range = error instanceof Error && error.message === 'range';
    reply({ failure: files ? (range ? 'range' : 'empty') : 'report' });
  } finally {
    self.close();
  }
};
