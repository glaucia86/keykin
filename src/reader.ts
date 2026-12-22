/*
 * This code runs in a short-lived worker in an opaque sandbox. It has no
 * network access. Only totals, normalized bands, coarse habits and status messages leave.
 */
'use strict';

// The worker bootstrap injects the bundled decompressor before this script.
declare const fzstd: typeof import('fzstd');

type UsageEvent = [day: string, tokens: number, key: string, mix: TokenMix | null, time: number];
type ParsedFile = { events: UsageEvent[]; uncertain: boolean };
type ImportBudget = { bytes: number; records: number };

const MiB = 1024 * 1024;
const readLimits = {
  file: 256 * MiB,
  total: 2048 * MiB,
  window: 32 * MiB,
  ratio: 128,
  allowance: 8 * MiB,
  records: 250_000,
};
class ImportLimit extends Error {}

// A fresh worker handles exactly one selected UTC year.
let readerYear = 2026;
let endDay = '';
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

const within = (day: string): boolean => day >= readerYear + '-01-01' && day <= endDay;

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

// A daily report gives no evidence of working hours or session duration.
function activitySignals(days: Map<string, number>, periods: number[], spans: number[]): ActivitySignals {
  const dates = [...days.keys()].filter((day) => (days.get(day) ?? 0) > 0).sort();
  const dayNumber = (day: string) => Date.parse(day) / 86400000;
  const first = dayNumber(dates[0]),
    last = dayNumber(dates[dates.length - 1]);
  let weekends = 0,
    pairs = 0;
  const rhythm = new Array<number>(8).fill(0);
  for (let i = 0; i < dates.length; i++) {
    const day = dates[i],
      weekday = new Date(day).getUTCDay();
    if (weekday === 0 || weekday === 6) weekends++;
    if (i && dayNumber(day) - dayNumber(dates[i - 1]) === 1) pairs++;
    // Accumulate a repeating eight-step motif, weighted by active days.
    const slot = (dayNumber(day) - dayNumber(readerYear + '-01-01')) % 8;
    rhythm[slot]++;
  }
  const high = Math.max(...periods);
  const period =
    high > 0 && periods.indexOf(high) === periods.lastIndexOf(high) ? periods.indexOf(high) + 1 : 0;
  spans.sort((a, b) => a - b);
  const minutes = spans[Math.floor(spans.length / 2)] / 60000;
  const span = !minutes ? 0 : minutes < 15 ? 1 : minutes < 45 ? 2 : 3;
  return {
    period,
    span,
    cadence: Math.round((100 * (dates.length - 1)) / Math.max(1, last - first)),
    weekends: Math.round((100 * weekends) / dates.length),
    cluster: dates.length >= 3 && pairs * 2 >= dates.length - 1 && last - first >= dates.length * 2,
    motif: rhythm.map((n) => Math.round((6 * n) / Math.max(...rhythm))),
  };
}

function aggregate(
  days: Map<string, number>,
  kind: 'device' | 'report',
  files: number,
  skipped: number,
  uncertain: boolean,
  mixes: (TokenMix | null)[] = [],
  periods: number[] = [0, 0, 0, 0],
  spans: number[] = [],
): UsageData {
  let total = 0;
  const months = new Array<Month | null>(12).fill(null);
  for (const [key, tokens] of days) {
    const m = Number(key.slice(5, 7)) - 1,
      day = Number(key.slice(8));
    const maxDay = new Date(Date.UTC(readerYear, m + 1, 0)).getUTCDate();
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
  return {
    kind,
    months,
    end: endDay,
    files,
    skipped,
    uncertain,
    signals: activitySignals(days, periods, spans),
  };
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

// Only inspect the Zstandard envelope (RFC 8878 §3.1). fzstd 0.1.1 allocates
// its window while parsing the header, before emitting bytes. Give it one checked
// frame at a time, even if a stream chunk spans multiple frames.
async function readZstd(
  input: ReadableStreamDefaultReader<Uint8Array>,
  remaining: () => number,
  feed: (chunk: Uint8Array) => void,
): Promise<void> {
  let chunk: Uint8Array = new Uint8Array(0);
  async function more(): Promise<boolean> {
    while (!chunk.length) {
      const next = await input.read();
      if (next.done) return false;
      chunk = next.value;
    }
    return true;
  }
  // Return a view when possible, buffering at most one block and its checksum.
  async function take(size: number): Promise<Uint8Array> {
    if (chunk.length >= size) {
      const part = chunk.subarray(0, size);
      chunk = chunk.subarray(size);
      return part;
    }
    const part = new Uint8Array(size);
    for (let offset = 0; offset < size;) {
      if (!(await more())) throw new Error('truncated');
      const n = Math.min(size - offset, chunk.length);
      part.set(chunk.subarray(0, n), offset);
      chunk = chunk.subarray(n);
      offset += n;
    }
    return part;
  }
  function unsigned(bytes: Uint8Array): number {
    // Arithmetic avoids wrapping 4- and 8-byte sizes into the allowed range.
    let n = 0;
    for (let i = bytes.length - 1; i >= 0; i--) n = 256 * n + bytes[i];
    return n;
  }
  while (await more()) {
    const magic = await take(4);
    const kind = unsigned(magic);
    if (kind >= 0x184d2a50 && kind <= 0x184d2a5f) {
      let skip = unsigned(await take(4));
      while (skip) {
        if (!(await more())) throw new Error('truncated');
        const n = Math.min(skip, chunk.length);
        chunk = chunk.subarray(n);
        skip -= n;
      }
      continue;
    }
    if (kind !== 0xfd2fb528) throw new Error('format');
    const descriptor = await take(1);
    const flags = descriptor[0];
    if (flags & 8) throw new Error('format');
    const single = !!(flags & 32);
    const dictBytes = [0, 1, 2, 4][flags & 3];
    const sizeBytes = [Number(single), 2, 4, 8][flags >> 6];
    const offset = Number(!single) + dictBytes;
    const fields = await take(offset + sizeBytes);
    const declared = unsigned(fields.subarray(offset)) + (sizeBytes === 2 ? 256 : 0);
    const window = single ? declared : 2 ** (10 + (fields[0] >> 3)) * (1 + (fields[0] & 7) / 8);
    const available = remaining();
    if (window > readLimits.window || declared > available) throw new ImportLimit();

    const decoder = new fzstd.Decompress(feed);
    decoder.push(magic);
    decoder.push(descriptor);
    decoder.push(fields);
    let last: boolean;
    do {
      const header = await take(3);
      const block = unsigned(header);
      const type = (block >> 1) & 3;
      const size = block >> 3;
      last = !!(block & 1);
      if (type === 3 || size > Math.min(window, 128 * 1024)) throw new Error('format');
      // Run-length encoded blocks have one byte on the wire.
      const checksum = last && flags & 4 ? 4 : 0;
      decoder.push(header);
      decoder.push(await take((type === 1 ? 1 : size) + checksum), last);
    } while (!last);
    if (sizeBytes && available - remaining() !== declared) throw new Error('format');
  }
}

// Read bounded chunks and only JSON-decode candidate usage rows. Oversized
// lines, such as encoded images or tool output, are skipped without joining.
async function readLines(file: File, budget: ImportBudget, accept: (line: string) => void): Promise<void> {
  const compressed = file.name.toLowerCase().endsWith('.zst');
  const expansion = Math.max(readLimits.allowance, readLimits.ratio * file.size);
  let remaining = Math.min(readLimits.file, budget.bytes, compressed ? expansion : file.size);
  const decoder = new TextDecoder(),
    line = new Uint8Array(98304);
  let used = 0,
    overflow = false;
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
    if (chunk.length > remaining) throw new ImportLimit();
    remaining -= chunk.length;
    budget.bytes -= chunk.length;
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
  const input = file.stream().getReader();
  try {
    if (compressed) await readZstd(input, () => remaining, feed);
    else {
      while (true) {
        const { value, done } = await input.read();
        if (done) break;
        feed(value);
      }
    }
    finishLine();
  } catch (error) {
    // Cancellation can reject for a failed stream. Preserve the original error.
    await input.cancel().catch(() => {});
    throw error;
  } finally {
    input.releaseLock();
  }
}

async function collect(file: File, budget: ImportBudget): Promise<ParsedFile> {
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
    // Cap all candidate arrays before precedence and cross-file deduplication.
    // A timestamp with unbounded fractional digits could otherwise dominate a key.
    if (--budget.records < 0 || (!key && String(timestamp).length > 256)) throw new ImportLimit();
    if (!key) {
      const fallback = String(timestamp) + '|' + tokens + '|' + String(base);
      const ord = occurrence.get(fallback) ?? 0;
      occurrence.set(fallback, ord + 1);
      key = 't|' + fallback + '|' + ord;
    }
    list.push([day, tokens, key, mix, Date.parse(String(timestamp))]);
  }

  await readLines(file, budget, (line) => {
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
  // File sizes bound input, including skippable frames. Charge emitted bytes
  // independently, including output from files later discarded as malformed.
  let inputBytes = 0;
  for (const file of files) {
    inputBytes += file.size;
    if (file.size > readLimits.file || inputBytes > readLimits.total) throw new ImportLimit();
  }
  const budget: ImportBudget = { bytes: readLimits.total, records: readLimits.records };
  const days = new Map<string, number>(),
    seen = new Map<string, number>();
  const mixes: (TokenMix | null)[] = Array.from({ length: 12 }, (): TokenMix => [0, 0, 0]);
  const periods = [0, 0, 0, 0],
    spans: number[] = [];
  let used = 0,
    skipped = 0,
    uncertain = false,
    lastProgress = 0;
  for (const [i, file] of files.entries()) {
    let parsed: ParsedFile;
    try {
      parsed = await collect(file, budget);
    } catch (error) {
      if (error instanceof ImportLimit) throw error;
      skipped++;
      continue;
    }
    uncertain ||= parsed.uncertain;
    const times: number[] = [];
    for (const [day, n, key, mix, time] of parsed.events) {
      if (seen.has(key)) {
        if (seen.get(key) !== n) uncertain = true;
        continue;
      }
      seen.set(key, n);
      times.push(time);
      const hour = new Date(time).getHours();
      periods[hour < 5 || hour >= 22 ? 3 : hour < 11 ? 0 : hour < 17 ? 1 : 2]++;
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
    if (times.length) used++;
    times.sort((a, b) => a - b);
    let activeMs = 0;
    for (let j = 1; j < times.length; j++) {
      const gap = times[j] - times[j - 1];
      if (gap <= 30 * 60_000) activeMs += gap;
    }
    if (activeMs) spans.push(activeMs);
    if (Date.now() - lastProgress > 120 || i === files.length - 1) {
      reply({ step: i + 1, all: files.length });
      lastProgress = Date.now();
    }
  }
  return aggregate(days, 'device', used, skipped, uncertain, mixes, periods, spans);
}

self.onmessage = async (event: MessageEvent<ReaderRequest>) => {
  const {
    files,
    report,
    year = 2026,
    through = new Date(Date.now()).toISOString().slice(0, 10),
  } = event.data;
  try {
    if (!Number.isInteger(year) || year < 2026 || year > 2099 || !validDay(through)) throw new Error('range');
    readerYear = year;
    endDay = through < year + '-12-31' ? through : year + '-12-31';
    const result = files ? await fromFiles(files) : fromReport(report);
    reply({ result });
  } catch (error) {
    const range = error instanceof Error && error.message === 'range';
    if (error instanceof ImportLimit) reply({ failure: 'limit' });
    else reply({ failure: files ? (range ? 'range' : 'empty') : 'report' });
  } finally {
    self.close();
  }
};
