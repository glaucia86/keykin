import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { join } from 'node:path';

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

function reader(path: string) {
  const messages: ReaderReply[] = [];
  const self: WorkerStub = { close() {} };
  vm.runInNewContext(fs.readFileSync(path, 'utf8'), {
    self,
    TextDecoder,
    Date: TestDate,
    postMessage(msg: ReaderReply) {
      messages.push(structuredClone(msg));
    },
  });
  return async (data: ReaderRequest): Promise<UsageData> => {
    messages.length = 0;
    assert(self.onmessage, 'Worker did not register a message handler');
    await self.onmessage({ data });
    for (const msg of messages.slice(0, -1)) assert.deepEqual(Object.keys(msg), ['step', 'all']);
    const last = messages.at(-1);
    assert(last && 'result' in last, 'Expected a successful worker result');
    assert(!JSON.stringify(last).includes('secret'));
    return last.result;
  };
}
const now = reader(join(process.cwd(), '.build', 'reader.js'));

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
  const result = await now(data);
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
