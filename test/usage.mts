import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// Use the same classic script order as the app, without creating a page or GL context.
const scripts = ['art', 'film', 'usageDomain']
  .map((name) => readFileSync('.build/' + name + '.js', 'utf8'))
  .join('\n');
type Range = { start: string; end: string };
type Figures = {
  total: number;
  active: number;
  reported: number;
  expected: number;
  average: number;
  peak: UsageDay | null;
  mix: TokenMix | null;
  days: UsageDay[];
  previous: number | null;
  change: number | null;
};
const {
  Usage,
  original,
}: {
  Usage: {
    range(period: string, anchor: string, custom?: Range): Range;
    prior(selection: Range): Range;
    today(zone: string, now: Date): string;
    shift(day: string, n: number): string;
    valid(value: unknown): boolean;
    validHistory(history: UsageSummary[], now: Date): boolean;
    demo(): UsageSummary;
    metrics(data: UsageSummary[], selection: Range): Figures;
    needsConfirmation(before: UsageSummary | undefined, after: UsageSummary): boolean;
    exportJSON(summary: UsageSummary): string;
  };
  original: UsageData;
} = Function(scripts + '\nreturn {Usage,original:demo()}')();

function report(start: string, tokens: number[]): UsageSummary {
  return {
    version: 1,
    year: Number(start.slice(0, 4)),
    timeZone: 'UTC',
    source: 'report',
    generatedAt: '2029-01-01T00:00:00.000Z',
    days: tokens.map((tokens, i) => ({ date: Usage.shift(start, i), tokens })),
    coverage: 'partial',
  };
}

test('calendar windows use the source clock, including leap days and daylight saving', () => {
  const instant = new Date('2027-01-01T01:23:45Z');
  assert.equal(Usage.today('America/Sao_Paulo', instant), '2026-12-31');
  assert.equal(Usage.today('Asia/Tokyo', instant), '2027-01-01');
  assert.equal(Usage.today('America/New_York', new Date('2026-03-08T04:59:59.000Z')), '2026-03-07');
  assert.equal(Usage.today('America/New_York', new Date('2026-03-09T04:00:00.000Z')), '2026-03-09');
  const end = '2028-02-29';
  assert.deepEqual(Usage.range('today', end), { start: end, end });
  assert.deepEqual(Usage.range('month', end), { start: '2028-02-01', end });
  assert.deepEqual(Usage.range('year', end), { start: '2028-01-01', end });
  const week = Usage.range('week', '2027-01-02');
  assert.deepEqual(week, { start: '2026-12-27', end: '2027-01-02' });
  assert.deepEqual(Usage.prior(week), { start: '2026-12-20', end: '2026-12-26' });
  assert.deepEqual(Usage.range('custom', end, week), week);
  assert.throws(() => Usage.range('custom', end, { start: end, end: '2028-02-27' }), RangeError);
  assert.throws(() => Usage.range('today', '2027-02-29'), RangeError);
});

test('equal windows across years compare without filling gaps or mistaking zero for an unknown day', () => {
  const first = report('2026-12-20', Array(12).fill(2));
  const second = report('2027-01-01', [0, 11]);
  const week = Usage.range('week', '2027-01-02');
  const result = Usage.metrics([second, first], week);
  assert.equal(result.total, 21);
  assert.equal(result.previous, 14);
  assert.equal(result.change, 50);
  assert.equal(result.active, 6);
  assert.equal(result.average, 3.5);
  assert.equal(result.peak?.date, '2027-01-02');
  assert.equal(result.reported, 7);
  assert.equal(result.days[0].date, week.start);
  assert.equal(result.mix, null);
  for (const altered of [
    { uncertain: true },
    { skipped: 1 },
    { timeZone: 'Europe/Paris' },
    { days: first.days.slice(1) },
  ]) {
    const m = Usage.metrics([{ ...first, ...altered }, second], week);
    assert.equal(m.previous, null);
    assert.equal(m.change, null);
  }
  const explicit = Usage.metrics([second], Usage.range('today', '2027-01-02'));
  assert.equal(explicit.previous, 0);
  assert.equal(explicit.change, null);
  second.days.shift();
  const partial = Usage.metrics([first, second], week);
  assert.equal(partial.reported, 6);
  assert.equal(partial.expected, 7);
  assert.equal(partial.previous, null);
  assert.equal(partial.change, null);
  const unknown = Usage.metrics([], week);
  assert.equal(unknown.reported, 0);
  assert.equal(unknown.peak, null);
  assert.equal(unknown.average, 0);
});

test('only complete breakdowns contribute a mix and tied peaks use the earliest day', () => {
  const sample = report('2026-03-01', [10, 0, 10]);
  const range = Usage.range('month', '2026-03-03');
  sample.days[0].mix = [2, 3, 5];
  assert.equal(Usage.metrics([sample], range).mix, null);
  sample.days[2].mix = [4, 2, 4];
  const result = Usage.metrics([sample], range);
  assert.deepEqual(result.mix, [6, 5, 9]);
  assert.equal(result.total, 20);
  assert.equal(result.peak?.date, range.start);
  assert.equal(result.active, 2);
  assert.equal(result.average, 10);
});

test('fictional day totals reconcile exactly with all twelve original months and every partition', () => {
  const sample = Usage.demo();
  assert.ok(Usage.valid(sample));
  assert.deepEqual(Usage.demo(), sample);
  assert.equal(sample.days.length, 365);
  const summary = Usage.metrics([sample], Usage.range('year', original.end));
  assert.equal(
    summary.total,
    original.months.reduce((t, m) => t + m!.total, 0),
  );
  for (let i = 0; i < 12; i++) {
    const end = new Date(Date.UTC(2026, i + 1, 0)).toISOString().slice(0, 10);
    const figures = Usage.metrics([sample], Usage.range('month', end));
    const old = original.months[i]!;
    assert.equal(figures.total, old.total);
    assert.equal(figures.active, old.active);
    assert.equal(figures.expected, old.days);
    assert.equal(figures.reported, old.days);
    assert.equal(
      figures.mix?.reduce((a, b) => a + b),
      figures.total,
    );
  }
  for (let i = 1; i < 365; i += 5) {
    const left = Usage.metrics([sample], Usage.range('year', sample.days[i - 1].date));
    const right = Usage.metrics([sample], { start: sample.days[i].date, end: original.end });
    assert.equal(left.total + right.total, summary.total);
    assert.equal(left.active + right.active, summary.active);
  }
});

test('a private compact annual transfer retains the source calendar and only date and token rows', () => {
  const year = report('2028-01-01', Array(366).fill(Math.floor(Number.MAX_SAFE_INTEGER / 366)));
  year.timeZone = 'Pacific/Auckland';
  year.source = 'device';
  year.days[0].mix = [year.days[0].tokens, 0, 0];
  year.uncertain = true;
  year.skipped = 1;
  const text = Usage.exportJSON(year);
  assert.ok(Buffer.byteLength(text) < 20000);
  assert.deepEqual(JSON.parse(text), {
    kind: 'keykin.usage',
    version: 1,
    year: 2028,
    timeZone: year.timeZone,
    generatedAt: year.generatedAt,
    coverage: 'partial',
    dailyUsageBuckets: year.days.map(({ date, tokens }) => ({ startDate: date, tokens })),
  });
});

test('the documented phone transfer survives a round trip through the actual reader in another zone', async () => {
  const example = readFileSync('docs/DATA_MODEL.md', 'utf8').split('```json\n')[1].split('```')[0];
  const worker = readFileSync('.build/reader.js', 'utf8');
  const replies: ReaderReply[] = [];
  const self = {
    close() {},
    onmessage: undefined as undefined | ((e: { data: ReaderRequest }) => Promise<void>),
  };
  runInNewContext(worker, { self, postMessage: (data: ReaderReply) => replies.push(structuredClone(data)) });
  const usage = { timeZone: 'Asia/Tokyo', generatedAt: '2027-01-01T00:00:00.000Z', includeRecap: true };
  await self.onmessage!({ data: { report: example, year: 2027, usage } });
  const result = replies[0];
  assert.ok('usage' in result);
  assert.equal(result.recap, undefined);
  assert.equal(result.usage.source, 'transfer');
  assert.equal(result.usage.timeZone, 'America/Sao_Paulo');
  assert.equal(result.usage.year, 2026);
  assert.deepEqual(JSON.parse(Usage.exportJSON(result.usage)), JSON.parse(example));
});

test('storage validation rejects unexpected fields, invalid dates, calendars, mixes and unsafe totals', () => {
  const ok = report('2026-01-01', [0, 20]);
  assert.ok(Usage.valid(ok));
  const badRecord = (entry: unknown) => ({ days: [entry] });
  for (const corrupt of [
    { version: 2 },
    { coverage: 'complete' },
    { timeZone: 'Not/A_TimeZone' },
    { generatedAt: '2025-12-31T23:59:59.000Z' },
    { path: 'sensitive' },
    { days: [] },
    { days: [ok.days[1], ok.days[1]] },
    { days: [ok.days[1], ok.days[0]] },
    { days: [{ date: '2026-01-01', tokens: Number.MAX_SAFE_INTEGER }, ok.days[1]] },
    badRecord({ ...ok.days[0], name: 'sensitive' }),
    badRecord({ ...ok.days[0], tokens: 0.1 }),
    badRecord({ ...ok.days[0], tokens: -5 }),
    badRecord({ ...ok.days[0], mix: [1, 0, 0] }),
    badRecord({ date: '2026-02-29', tokens: 2 }),
    badRecord({ date: '2027-01-01', tokens: 2 }),
  ]) {
    const invalid = { ...ok, ...corrupt };
    assert.equal(Usage.valid(invalid), false);
    assert.throws(() => Usage.exportJSON(invalid as UsageSummary));
  }
});

test('restore respects the saved source calendar even when the browser clock is fixed in another zone', () => {
  const instant = new Date('2027-01-01T01:00:00.000Z');
  const sameTime = { ...report('2027-01-01', [10]), generatedAt: instant.toISOString() };
  assert.ok(Usage.validHistory([sameTime], instant));
  assert.ok(!Usage.validHistory([{ ...sameTime, timeZone: 'America/Sao_Paulo' }], instant));
  assert.ok(!Usage.validHistory([{ ...sameTime, generatedAt: '2027-01-02T00:00:00.000Z' }], instant));
  const japan = { ...sameTime, timeZone: 'Asia/Tokyo', generatedAt: '2026-12-31T16:00:00.000Z' };
  assert.ok(Usage.validHistory([japan], new Date('2026-12-31T16:00:01.000Z')));
  assert.ok(!Usage.validHistory([japan, sameTime], instant));
});

test('cross-year windows reject unsafe token sums without rejecting unrelated years', () => {
  const now = new Date('2029-01-01T00:00:00.000Z');
  const limit = Number.MAX_SAFE_INTEGER;
  const dec = report('2026-12-31', [limit]);
  const jan = report('2027-01-01', [1]);
  assert.ok(!Usage.validHistory([dec, jan], now));
  assert.ok(!Usage.validHistory([jan, dec], now));
  assert.ok(Usage.validHistory([report('2026-12-31', [limit - 1]), jan], now));
  assert.ok(Usage.validHistory([dec, report('2028-01-01', [limit])], now));
  // 366 inclusive dates span 365 midnight boundaries. The next day falls outside.
  const start = report('2026-01-01', [limit]);
  assert.ok(!Usage.validHistory([start, jan], now));
  assert.ok(Usage.validHistory([start, report('2027-01-02', [1])], now));
  assert.ok(Usage.validHistory([report('2027-12-31', [limit]), report('2028-12-31', [1])], now));
});

test('weaker, older or incompatible updates need confirmation, exact replay or extension does not', () => {
  const first = report('2026-01-01', [1, 2]);
  assert.equal(Usage.needsConfirmation(undefined, first), false);
  assert.equal(Usage.needsConfirmation(first, structuredClone(first)), false);
  assert.equal(Usage.needsConfirmation(first, report('2026-01-01', [1, 2, 3])), false);
  for (const patch of [
    { days: first.days.slice(1) },
    { days: report('2026-01-01', [1, 1]).days },
    { source: 'transfer' as const },
    { skipped: 1 },
    { uncertain: true },
    { timeZone: 'America/Sao_Paulo' },
    { generatedAt: '2027-01-01T00:00:00.000Z' },
  ])
    assert.equal(Usage.needsConfirmation(first, { ...first, ...patch }), true);
});
