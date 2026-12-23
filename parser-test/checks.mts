import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';
import { Decompress } from 'fzstd';

// Include malformed counts to exercise the runtime checks on untrusted logs.
type UsageFixture = {
  input_tokens?: number;
  output_tokens?: number;
  cached_input_tokens?: unknown;
  input_tokens_details?: { cached_tokens: number };
  total_tokens?: number;
} | null;
type ReportFixture = { dailyUsageBuckets: { startDate: string; tokens: number }[] };
type LogRow = ReturnType<typeof split> | ReturnType<typeof count>;
type WorkerStub = {
  close(): void;
  onmessage?: (event: Pick<MessageEvent<ReaderRequest>, 'data'>) => Promise<void>;
};

class TestDate extends Date {
  static override now(): number {
    return Date.parse('2026-12-31T23:59:59.999Z');
  }
}

const worker = fs.readFileSync(join(process.cwd(), '.build', 'reader.js'), 'utf8');
let decoders = 0;
class TestDecoder extends Decompress {
  constructor(...args: ConstructorParameters<typeof Decompress>) {
    super(...args);
    decoders++;
  }
}
function reader(overrides: Record<string, number> = {}) {
  const messages: ReaderReply[] = [];
  let closed = false;
  const self: WorkerStub = {
    close() {
      closed = true;
    },
  };
  const context = vm.createContext({
    self,
    fzstd: { Decompress: TestDecoder },
    TextDecoder,
    Date: TestDate,
    postMessage(msg: ReaderReply) {
      messages.push(structuredClone(msg));
    },
  });
  vm.runInContext(worker, context);
  // Scale the large byte and record limits down in the isolated test context.
  // Keep the worker message contract free of test options.
  Object.assign(vm.runInContext('readLimits', context), overrides);
  return async (data: ReaderRequest) => {
    messages.length = 0;
    closed = false;
    assert(self.onmessage, 'Worker did not register a message handler');
    await self.onmessage({ data });
    assert(closed);
    for (const msg of messages.slice(0, -1)) assert.deepEqual(Object.keys(msg), ['step', 'all']);
    const last = messages.at(-1);
    assert(last && !('step' in last));
    assert(!JSON.stringify(last).includes('secret'));
    return last;
  };
}
const run = reader();
async function success(data: ReaderRequest, read = run): Promise<UsageData> {
  const last = await read(data);
  assert('result' in last, 'Expected a successful worker result');
  return last.result;
}
async function limit(files: File[], read = run) {
  assert.deepEqual(await read({ files }), { failure: 'limit' });
}

function fixtureFile(rows: LogRow[], index: number): File {
  return new File([rows.map((e) => JSON.stringify(e)).join('\n')], String(index) + '.jsonl');
}

function usage(input: number, cached: unknown, output: number): UsageFixture {
  return {
    input_tokens: input,
    cached_input_tokens: cached,
    output_tokens: output,
    total_tokens: input + output,
  };
}
function split(day: string, id: string, values: UsageFixture) {
  return {
    type: 'token_usage_record' as const,
    timestamp: day + 'T01:33:00.123Z',
    payload: { response_id: id, usage: values },
  };
}
function count(day: string, cumulative: UsageFixture, last?: UsageFixture) {
  return {
    type: 'event_msg' as const,
    timestamp: day + 'T00:01:00.000Z',
    payload: { type: 'token_count', info: { total_token_usage: cumulative, last_token_usage: last } },
  };
}
const total = (n: number): UsageFixture => ({ total_tokens: n });

let runs = 0;
async function test(...args: [rows: LogRow[][]] | [rows: null, report: ReportFixture]): Promise<UsageData> {
  const [rows, report] = args;
  const data: ReaderRequest =
    rows === null ? { report: JSON.stringify(report) } : { files: rows.map(fixtureFile) };
  const result = await success(data);
  for (const month of result.months) {
    if (!month) continue;
    assert(Object.hasOwn(month, 'mix'));
    assert(month.mix !== undefined);
    if (month.mix !== null) {
      assert.equal(month.mix.length, 3);
      assert(month.mix.every((x) => Number.isSafeInteger(x) && x >= 0));
      assert.equal(
        month.mix.reduce((sum, n) => sum + n),
        month.total,
      );
    }
  }
  runs++;
  return result;
}

// Exercise record precedence, duplicated response IDs, cross-year counters,
// counter resets and missing or conflicting cache information in one import.
const mixed = await test([
  [
    split('2026-01-02', 'secret1', usage(76, 50, 23)),
    split('2026-01-03', 'secret2', usage(100, 0, 10)),
    split('2026-02-13', 'x', usage(50, 40, 10)),
    split('2026-02-19', 'y', total(123)),
    split('2026-02-21', 'z', usage(1, 1, 0)),
    count('2026-01-02', total(1000)),
  ],
  [split('2026-01-02', 'secret1', total(99)), split('2026-01-03', 'secret2', total(112))],
  [
    count('2025-12-01', usage(100, 80, 20)),
    count('2026-03-05', usage(120, 88, 25)),
    count('2026-03-06', usage(120, 88, 25)),
    count('2026-04-09', usage(150, 110, 40)),
  ],
  [count('2026-05-10', total(11), usage(10, 2, 1)), count('2026-05-11', total(20), usage(8, 6, 1))],
  [count('2026-06-09', null, usage(1, 0, 1)), count('2026-06-11', null, usage(5, 3, 2))],
  [count('2026-07-09', usage(12, 7, 4)), count('2026-07-10', usage(3, 1, 2), usage(3, 1, 2))],
  [count('2026-08-13', usage(5, 2, 5), usage(5, 3, 5))],
  [
    split('2026-09-01', 'nine', {
      input_tokens: 20,
      input_tokens_details: { cached_tokens: 7 },
      output_tokens: 8,
    }),
  ],
  [split('2026-10-12', 'missing', { input_tokens: 20, output_tokens: 8 })],
  [
    split('2026-11-01', 'invalid', {
      input_tokens: 20,
      cached_input_tokens: 9,
      output_tokens: 8,
      total_tokens: 27,
    }),
  ],
  [split('2026-12-12', 'full', usage(333, 333, 0)), split('2027-01-01', 'future', total(19))],
]);
assert.deepEqual(
  mixed.months.map((m) => m?.mix),
  [
    [126, 50, 33],
    null,
    [12, 8, 5],
    [8, 22, 15],
    [10, 8, 2],
    [3, 3, 3],
    [7, 8, 6],
    null,
    [13, 7, 8],
    null,
    null,
    [0, 333, 0],
  ],
);
assert.equal(mixed.files, 10);

const report = await test(null, { dailyUsageBuckets: [{ startDate: '2026-07-07', tokens: 110 }] });
assert.equal(report.months[6]?.mix, null);
for (const cached of [-2, 99, 0.2, 1e17, '2', false, undefined, null]) {
  const invalid = await test([[split('2026-01-01', 'x', usage(8, cached, 2))]]);
  assert.equal(invalid.months[0]?.mix, null);
}
const sparse = await test([
  [
    count('2026-01-15', total(18)),
    count('2026-02-15', usage(20, 12, 2)),
    count('2026-03-15', usage(23, 13, 4)),
    count('2026-04-15', total(30), usage(1, 0, 2)),
  ],
]);
assert.deepEqual(
  sparse.months.slice(0, 4).map((m) => m?.mix),
  [null, null, [2, 1, 2], [1, 0, 2]],
);

// Use a fixed seed so failures in the mixed-input checks are reproducible.
let seed = 103;
function roll(n: number): number {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed % n;
}
const samples: UsageFixture[] = [
  usage(5, 2, 3),
  usage(12, 7, 3),
  usage(12, 10, 3),
  usage(17, 17, 0),
  usage(1, 2, 3),
  null,
  total(35),
  {},
  usage(7, null, 5),
  usage(9, 8, 0),
];
const dates = ['2025-12-31', '2026-01-15', '2026-02-11', '2026-11-21', '2026-07-07', '2027-01-02', 'garbage'];
const maybe = (): UsageFixture => samples[roll(samples.length)];
for (let n = 0; n < 90; n++) {
  const batch = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 17 }, () => {
      const date = dates[roll(dates.length)];
      return i < 3 ? count(date, maybe(), maybe()) : split(date, 'secret' + roll(8), maybe());
    }),
  );
  await test(batch);
}
assert.equal(runs, 101);
console.log(runs + ' mixed and legacy test cases passed.');

function compressed(bytes: Uint8Array): File {
  return new File([Uint8Array.from(bytes)], 'sample.jsonl.zst');
}

// Split every header and block across stream reads. Rejecting cancellation
// also checks that cleanup cannot replace the original limit error.
function fragmented(bytes: Uint8Array) {
  let offset = 0;
  let cancelled = false;
  const file = compressed(bytes);
  Object.defineProperty(file, 'stream', {
    value: () =>
      new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            if (offset === bytes.length) controller.close();
            else {
              controller.enqueue(bytes.subarray(offset, offset + 1));
              offset++;
            }
          },
          cancel() {
            cancelled = true;
            throw new Error('cancel');
          },
        },
        { highWaterMark: 0 },
      ),
  });
  return { file, cancelled: () => cancelled, consumed: () => offset };
}

function skippable(size: number) {
  const bytes = Buffer.alloc(size + 8);
  bytes.writeUInt32LE(0x184d2a5f);
  bytes.writeUInt32LE(size, 4);
  return bytes;
}

// Real Zstandard frames with no declared content size, a 128 KiB window
// and run-length encoded spaces. The ratio fixtures take under 66 KiB each.
function spaces(length: number): Buffer {
  const frame = [0x28, 0xb5, 0x2f, 0xfd, 0, 0x38];
  do {
    const n = Math.min(128 * 1024, length);
    length -= n;
    const header = (n << 3) | 2 | Number(length === 0);
    frame.push(header & 255, (header >> 8) & 255, header >> 16, 32);
  } while (length);
  return Buffer.from(frame);
}

const entry = split('2026-02-11', 'secret-fixture', usage(9, 4, 3));
const good = fixtureFile([entry], 0);
const jsonl = Buffer.from(
  [
    JSON.stringify(entry),
    'x'.repeat(160 * 1024),
    JSON.stringify(split('2026-03-02', 'second', total(2))),
  ].join('\n'),
);
const plain = new File([jsonl], 'sample.jsonl');
const packed = zstdCompressSync(jsonl, { params: { [constants.ZSTD_c_checksumFlag]: 1 } });
const streaming = zstdCompressSync(jsonl, { params: { [constants.ZSTD_c_contentSizeFlag]: 0 } });
const expected = await success({ files: [plain] });
assert.equal(expected.months[1]?.total, 12);
assert.equal(expected.months[2]?.total, 2);
assert.deepEqual(await success({ files: [compressed(packed)] }), expected);
assert.deepEqual(await success({ files: [fragmented(streaming).file] }), expected);
const joined = Buffer.concat([
  zstdCompressSync(jsonl.subarray(0, 15)),
  skippable(27),
  zstdCompressSync(jsonl.subarray(15)),
]);
assert.deepEqual(await success({ files: [fragmented(joined).file] }), expected);

// A truncated checksum or a broken trailing frame discards that file only.
const broken = [compressed(packed.subarray(0, -1)), compressed(Buffer.concat([packed, Buffer.of(1)]))];
const partial = await success({ files: [...broken, good] });
assert.equal(partial.skipped, 2);
assert.equal(partial.files, 1);
assert.equal(partial.months[2], null);
assert.deepEqual(await run({ files: broken }), { failure: 'empty' });

// Window and declared content checks must run before even constructing
// the decoder, including after a valid frame in the same stream chunk.
const tooWide = Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0, 0x79, 1, 0, 0]);
const tooLarge = Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x83, 0, 0, 0, 0, 0, 1, 0, 0, 16]);
const hugeSingle = Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0xe0, 1, 0, 0, 0, 1, 0, 0, 0]);
const before = decoders;
const stopped = fragmented(tooWide);
await limit([good, stopped.file]);
assert(stopped.cancelled());
assert.equal(stopped.consumed(), 6);
await limit([compressed(tooLarge)]);
await limit([compressed(hugeSingle)]);
assert.equal(decoders, before);
await limit([compressed(Buffer.concat([packed, skippable(0), tooWide]))]);
assert.equal(decoders, before + 1);

// Input and output budgets are independent and inclusive. An overrun after
// successful files still fails the entire import, including deduplicated rows.
const small = reader({ file: plain.size, total: 2 * plain.size, records: 4 });
await success({ files: [plain, compressed(packed)] }, small);
for (const file of [plain, compressed(packed)]) {
  await limit([file], reader({ file: plain.size - 1 }));
  await limit([file, file], reader({ total: 2 * plain.size - 1 }));
}
await limit([good, good], reader({ records: 1 }));
await limit([fixtureFile([entry, count('2026-02-11', total(1))], 1)], reader({ records: 1 }));
await limit([good, compressed(spaces(1024))], reader({ total: good.size + 1023 }));
await limit([compressed(spaces(1024))], reader({ file: 1023 }));
await limit([broken[1], good], reader({ total: plain.size + good.size - 1 }));

// A two-byte content size encodes the length minus 256. In a single-segment
// frame this is also the window size.
const short = Buffer.concat([Buffer.from(JSON.stringify(entry)), Buffer.alloc(256, 32)]);
const shortFile = compressed(zstdCompressSync(short));
await success({ files: [shortFile] }, reader({ window: short.length }));
await limit([shortFile], reader({ window: short.length - 1 }));

// Check both sides of the actual 8 MiB floor and the 128x expansion cap.
const floor = 8 * 1024 * 1024;
assert.equal((await success({ files: [good, compressed(spaces(floor))] })).skipped, 0);
await limit([good, compressed(spaces(floor + 1))]);
function atRatio(extra: number): File {
  const size = 65537;
  const frame = spaces(128 * size + extra);
  return compressed(Buffer.concat([skippable(size - frame.length - 8), frame]));
}
assert.equal((await success({ files: [good, atRatio(0)] })).skipped, 0);
await limit([good, atRatio(1)]);
console.log('Streaming, Zstandard and import limit checks passed.');

// Cross-year selection is explicit. The worker reports categories, never
// timestamps, response identifiers or individual session lengths.
const hourEvents = (hour: number, offsets: number[]) =>
  offsets.map((minute, i) => ({
    ...split('2027-02-12', 'secret-clock-' + i, usage(51, 9, 4)),
    timestamp: new Date(2027, 1, 12, hour, minute).toISOString(),
  }));
for (const [hour, period] of [
  [8, 1],
  [13, 2],
  [18, 3],
  [23, 4],
]) {
  const files = [fixtureFile(hourEvents(hour, [0, 20, 25, 47]), 0)];
  const later = await success({ files, year: 2027, through: '2027-03-01' });
  assert.equal(later.end, '2027-03-01');
  assert.equal(later.signals?.period, period);
  assert.equal(later.signals?.span, 3);
  assert.equal(later.signals?.motif.length, 8);
  assert(!JSON.stringify(later).includes('T00:'));
  assert.deepEqual(await run({ files }), { failure: 'empty' });
}
const idleGap = await success({
  year: 2027,
  through: '2027-03-01',
  files: [fixtureFile(hourEvents(8, [0, 90]), 0)],
});
assert.equal(idleGap.signals?.span, 0);
assert.equal(report.signals?.period, 0);
assert.equal(report.signals?.span, 0);
const daily = JSON.stringify({
  dailyUsageBuckets: [
    { startDate: '2027-01-02', tokens: 12 },
    { startDate: '2027-01-03', tokens: 42 },
  ],
});
assert.deepEqual(await run({ report: daily, year: 2026, through: '2027-01-31' }), { failure: 'report' });
const weekend = await success({ report: daily, year: 2027, through: '2027-01-31' });
assert.equal(weekend.signals?.weekends, 100);
assert.equal(weekend.signals?.cadence, 100);
assert.equal(weekend.signals?.period, 0);
assert.deepEqual(await run({ report: daily, year: 2027, through: '2027-01-02' }), { failure: 'report' });
console.log('UTC year selection, local hour bins, active duration and neutral report traits passed.');

// The dashboard shares parsing and precedence with the UTC recap. Only the
// final projection differs, so both can be generated by a single file read.
const dashboard = {
  timeZone: 'America/Sao_Paulo',
  generatedAt: '2027-01-01T02:37:00.000Z',
  includeRecap: true,
};
async function summary(data: ReaderRequest) {
  const reply = await run({ usage: dashboard, ...data });
  assert('usage' in reply, 'Expected a successful usage projection');
  return reply;
}
const monthEnd = fixtureFile(
  [
    split('2026-02-01', 'secret-midnight', usage(10, 3, 5)),
    split('2026-02-01', 'secret-evening', usage(7, 1, 3)),
    split('2026-02-02', 'secret-no-mix', total(20)),
    split('2027-01-01', 'secret-new-year', total(10)),
    split('2026-01-01', 'secret-previous-year', total(7)),
  ],
  0,
);
const projected = await summary({ files: [monthEnd] });
assert.deepEqual(projected.usage, {
  version: 1,
  source: 'device',
  timeZone: dashboard.timeZone,
  year: 2026,
  generatedAt: dashboard.generatedAt,
  coverage: 'partial',
  skipped: 0,
  uncertain: false,
  days: [
    { date: '2026-01-31', tokens: 25, mix: [13, 4, 8] },
    { date: '2026-02-01', tokens: 20, mix: null },
    { date: '2026-12-31', tokens: 10, mix: null },
  ],
});
assert.deepEqual(projected.recap, await success({ files: [monthEnd] }));
assert.equal(projected.recap?.months[1]?.total, 45);
assert.equal(projected.recap?.months[1]?.mix, null);
const dashboardOnly = { ...dashboard, includeRecap: false };
const local = await summary({ files: [monthEnd], usage: dashboardOnly });
assert.deepEqual(local, { usage: projected.usage });
assert.equal((await summary({ files: [monthEnd], through: '2026-02-01' })).usage.days.length, 2);

// One side of New Year may have data before the other. Neither calendar
// should force fabricated days or a second read.
const midnightFile = fixtureFile([split('2027-01-01', 'secret', total(10))], 0);
const beforeMidnight = await summary({ files: [midnightFile] });
assert.equal(beforeMidnight.recap, undefined);
assert.equal(beforeMidnight.usage.days[0].date, '2026-12-31');
const afterMidnight = await run({ files: [midnightFile], year: 2027, usage: dashboard });
assert('result' in afterMidnight && afterMidnight.result.months[0]?.total === 10);
const dst = await summary({
  usage: { ...dashboard, timeZone: 'America/New_York' },
  files: [
    fixtureFile(
      [
        { ...split('2026-03-08', 'secret-march', total(1)), timestamp: '2026-03-08T04:30:00Z' },
        { ...split('2026-03-09', 'secret-march2', total(2)), timestamp: '2026-03-09T04:30:00Z' },
        { ...split('2026-11-01', 'secret-nov', total(3)), timestamp: '2026-11-01T01:30:00-04:00' },
        { ...split('2026-11-01', 'secret-nov2', total(4)), timestamp: '2026-11-01T01:30:00-05:00' },
      ],
      0,
    ),
  ],
});
assert.deepEqual(
  dst.usage.days.map((d) => [d.date, d.tokens]),
  [
    ['2026-03-07', 1],
    ['2026-03-09', 2],
    ['2026-11-01', 7],
  ],
);
const east = await summary({
  year: 2027,
  usage: { ...dashboard, timeZone: 'Pacific/Kiritimati', generatedAt: '2026-12-31T12:00:00.000Z' },
  files: [
    fixtureFile(
      [
        { ...split('2026-12-31', 'secret-east', total(1)), timestamp: '2026-12-31T11:00:00Z' },
        { ...split('2027-01-01', 'secret-future', total(2)), timestamp: '2027-01-01T11:00:00Z' },
      ],
      0,
    ),
  ],
});
assert.deepEqual(east.usage.days, [{ date: '2027-01-01', tokens: 1, mix: null }]);
assert.equal(east.recap, undefined);
assert.deepEqual(
  (await summary({ files: [plain] })).usage,
  (await summary({ files: [compressed(packed)] })).usage,
);
assert.equal((await summary({ files: [...broken, good] })).usage.skipped, 2);

// A response ID seen on two dates previously moved to whichever month was
// read first. Also verify ties, conflicting counts and session ownership.
const disputed = [
  [split('2026-01-31', 'secret-copy', total(100))],
  [split('2026-02-01', 'secret-copy', total(100)), split('2026-02-01', 'secret-same', usage(7, 3, 2))],
  [split('2026-02-01', 'secret-same', usage(7, 3, 2))],
  [split('2026-02-01', 'secret-same', total(10))],
];
const utcBoth = { ...dashboard, timeZone: 'UTC' };
const original = await summary({ files: disputed.map(fixtureFile), usage: utcBoth });
assert.equal(original.usage.uncertain, true);
assert.equal(original.recap?.uncertain, true);
assert.deepEqual(original.usage.days, [
  { date: '2026-01-31', tokens: 100, mix: null },
  { date: '2026-02-01', tokens: 9, mix: [4, 3, 2] },
]);
for (let i = 0; i < 40; i++) {
  const order = disputed.slice();
  for (let j = order.length - 1; j > 0; j--) {
    const k = roll(j + 1);
    [order[j], order[k]] = [order[k], order[j]];
  }
  const files = order.map(fixtureFile);
  assert.deepEqual(await summary({ files, usage: utcBoth }), original);
  assert.deepEqual(await summary({ files: [...files, ...files], usage: utcBoth }), original);
  assert.deepEqual(await success({ files }), original.recap);
}
for (let n = 0; n < 30; n++) {
  const files = Array.from({ length: 5 }, (_, i) =>
    fixtureFile(
      Array.from({ length: 12 }, () => {
        const date = '2026-0' + (1 + roll(8)) + '-12';
        return split(date, 'secret-' + roll(15), usage(10 + roll(1000), roll(10), roll(80)));
      }),
      i,
    ),
  );
  const a = await summary({ files, usage: utcBoth });
  assert.deepEqual(await summary({ files: files.reverse(), usage: utcBoth }), a);
  const sum = a.usage.days.reduce((acc, d) => acc + d.tokens, 0);
  assert.equal(
    a.recap?.months.reduce((acc, m) => acc + (m?.total ?? 0), 0),
    sum,
  );
  for (const day of a.usage.days)
    assert.equal(
      day.mix?.reduce((acc, v) => acc + v, 0),
      day.tokens,
    );
}

// UTC legacy reports permit an explicit zero, never fill blanks or assume
// that an entire year has been reported just because a file says "complete".
const zeroRow = { startDate: '2026-01-01', tokens: 0 };
const allZero = JSON.stringify({ dailyUsageBuckets: [zeroRow] });
const zeroSummary = await summary({ report: allZero, year: 2027 });
assert.equal(zeroSummary.recap, undefined);
assert.equal(zeroSummary.usage.year, 2026);
assert.equal(zeroSummary.usage.timeZone, 'UTC');
assert.deepEqual(zeroSummary.usage.days, [{ date: '2026-01-01', tokens: 0 }]);
assert.deepEqual(
  await run({ report: allZero, year: 2027, usage: { ...dashboard, strictReportYear: true } }),
  { failure: 'report' },
);
assert.deepEqual(await run({ files: [], usage: dashboard }), { failure: 'empty' });
const capDay = { ...dashboard, generatedAt: '2026-01-02T01:00:00.000Z' };
const firstDay = {
  kind: 'keykin.usage',
  version: 1,
  year: 2026,
  timeZone: dashboard.timeZone,
  generatedAt: capDay.generatedAt,
  coverage: 'complete',
  dailyUsageBuckets: [zeroRow],
};
const transferred = await summary({
  report: JSON.stringify(firstDay),
  year: 2027,
  usage: { ...dashboard, timeZone: 'Asia/Tokyo' },
});
assert.equal(transferred.recap, undefined);
assert.equal(transferred.usage.source, 'transfer');
assert.equal(transferred.usage.generatedAt, capDay.generatedAt);
assert.equal(transferred.usage.timeZone, dashboard.timeZone);
assert.equal(transferred.usage.coverage, 'complete');
assert.equal(
  (await summary({ report: JSON.stringify({ ...firstDay, generatedAt: dashboard.generatedAt }) })).usage
    .coverage,
  'partial',
);
assert.deepEqual(await run({ report: JSON.stringify(firstDay) }), { failure: 'report' });
const leap = Array.from({ length: 366 }, (_, d) => ({
  startDate: new Date(Date.UTC(2028, 0, d + 1)).toISOString().slice(0, 10),
  tokens: Math.floor(Number.MAX_SAFE_INTEGER / 366),
}));
const leapTransfer = JSON.stringify({
  ...firstDay,
  year: 2028,
  generatedAt: '2029-01-01T04:00:00.000Z',
  dailyUsageBuckets: leap,
});
assert(Buffer.byteLength(leapTransfer) <= 20000);
const transferredLeap = await summary({
  report: leapTransfer,
  usage: { ...dashboard, generatedAt: '2029-05-01T00:00:00.000Z' },
});
assert.equal(transferredLeap.usage.days.length, 366);
assert.equal(transferredLeap.usage.days[59].date, '2028-02-29');
assert.equal(transferredLeap.usage.coverage, 'complete');

for (const patch of [
  { kind: 'keykin.private' },
  { version: 2 },
  { year: 2027 },
  { timeZone: 'Mars/Orbit' },
  { coverage: 'other' },
  { generatedAt: '2027-01-01T02:37:00.001Z' },
  { generatedAt: '2026-01-02' },
  { extra: 'secret' },
  { dailyUsageBuckets: [] },
  { dailyUsageBuckets: [{ ...zeroRow, response_id: 'secret' }] },
  { dailyUsageBuckets: [{ ...zeroRow, startDate: '2026-01-02' }] },
  { dailyUsageBuckets: [zeroRow, { ...zeroRow, tokens: 100 }] },
  { dailyUsageBuckets: [{ ...zeroRow, tokens: -1 }] },
  { dailyUsageBuckets: Array(367).fill(zeroRow) },
]) {
  assert.deepEqual(await run({ report: JSON.stringify({ ...firstDay, ...patch }), usage: dashboard }), {
    failure: 'report',
  });
}
for (const dailyUsageBuckets of [
  [{ ...zeroRow, startDate: '2026-02-29' }],
  [zeroRow, { ...zeroRow, startDate: '2027-01-01' }],
  [
    { ...zeroRow, tokens: Number.MAX_SAFE_INTEGER },
    { startDate: '2026-01-02', tokens: 1 },
  ],
]) {
  assert.deepEqual(await run({ report: JSON.stringify({ dailyUsageBuckets }), usage: dashboard }), {
    failure: 'report',
  });
}

// A replayed response across New Year cannot count once in each annual
// summary, even when the new year's folder is enumerated first.
const crossed = [
  fixtureFile([split('2026-12-31', 'secret-boundary', total(99))], 0),
  fixtureFile(
    [split('2027-01-01', 'secret-boundary', total(99)), split('2027-01-01', 'secret-fresh', total(10))],
    1,
  ),
];
const viaUtc = { ...utcBoth, generatedAt: '2027-01-02T00:00:00.000Z' };
const jan = await summary({ year: 2027, files: crossed, usage: viaUtc });
const dec = await summary({ year: 2026, files: crossed.reverse(), usage: viaUtc });
assert.equal(jan.usage.days[0].tokens, 10);
assert.equal(dec.usage.days[0].tokens, 99);
assert.equal(jan.recap?.months[0]?.total, 10);
assert.equal(dec.recap?.months[11]?.total, 99);
assert(jan.usage.uncertain && dec.usage.uncertain);
assert.deepEqual(await run({ files: [good], usage: { ...dashboard, timeZone: 'Mars/Olympus' } }), {
  failure: 'range',
});
console.log('Local days, UTC recaps, deterministic imports, zero totals and private transfers passed.');
